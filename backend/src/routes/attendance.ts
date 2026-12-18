// Attendance and class remarks are available as soon as an approved teacher has class scope.
import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { AttendanceTermLimitError } from '../utils/attendanceWrites.js';
import { requireAuth, requirePerm, requireRole } from '../middleware/auth.js';
import { hasPerm } from '../utils/rbac.js';
import { auditContextFromRequest, auditInTransaction } from '../utils/audit.js';
import { checkTermSchoolScope, checkTransactionalStudentWriteScope } from '../utils/scope.js';
import { attendanceRequestHash, claimAttendanceIdempotency, completeAttendanceIdempotency } from '../utils/attendanceIdempotency.js';
import { isTeacherAuthorized, loadTeacherGrants, type TeacherGrants, type TeacherOperation } from '../utils/teacherAuthorization.js';
import { isIsoCalendarDate, normalizeDatabaseCalendarDate } from '../utils/attendanceCalendar.js';

const router = Router();
function lagosCalendarDate(): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const part = (type: string) => parts.find(item => item.type === type)?.value ?? '';
  return part('year') + '-' + part('month') + '-' + part('day');
}
function validateCalendarDate(value: unknown): string {
  const date = value === undefined || value === null || value === '' ? lagosCalendarDate() : value;
  if (!isIsoCalendarDate(date)) throw Object.assign(new Error('attendance_date must be a real YYYY-MM-DD date.'), { statusCode: 400 });
  return date;
}
async function assertOpenAttendanceDay(client: any, termId: number, attendanceDate: string, actorRole: string): Promise<number | null> {
  const { rows: terms } = await client.query('SELECT days_opened, school_code, start_date, end_date, is_current FROM terms WHERE id=$1 FOR SHARE', [termId]);
  const term = terms[0];
  if (!term) throw Object.assign(new Error('Term not found.'), { statusCode: 404 });
  if (actorRole === 'teacher' && term.is_current !== true) {
    throw Object.assign(new Error('Attendance can only be entered for the current term. Select the current term or contact the administrator if the term is incorrectly marked.'), { statusCode: 403, code: 'ATTENDANCE_TERM_NOT_CURRENT' });
  }
  if (attendanceDate > lagosCalendarDate()) throw Object.assign(new Error('Attendance cannot be recorded for a future date. Check the device date and try again.'), { statusCode: 400, code: 'ATTENDANCE_FUTURE_DATE' });
  const termStart = normalizeDatabaseCalendarDate(term.start_date);
  const termEnd = normalizeDatabaseCalendarDate(term.end_date);
  if ((termStart && attendanceDate < termStart) || (termEnd && attendanceDate > termEnd)) {
    throw Object.assign(new Error('Attendance date is outside the approved term dates.'), { statusCode: 409, code: 'ATTENDANCE_NON_SCHOOL_DAY' });
  }
  const { rows: days } = await client.query('SELECT day_type FROM attendance_calendar_days WHERE term_id=$1 AND school_code=$2 AND calendar_date=$3 FOR SHARE', [termId, term.school_code, attendanceDate]);
  if (!days[0]) throw Object.assign(new Error('This term has no approved opening-day entry for ' + attendanceDate + '. Ask the administrator to complete the Attendance Calendar.'), { statusCode: 409, code: 'ATTENDANCE_CALENDAR_NOT_CONFIGURED' });
  if (days[0].day_type !== 'open') {
    const label = days[0].day_type === 'holiday' ? 'holiday' : 'non-school day';
    throw Object.assign(new Error('Attendance cannot be recorded on ' + attendanceDate + ' because it is marked as a ' + label + '.'), { statusCode: 409, code: 'ATTENDANCE_NON_SCHOOL_DAY' });
  }
  const { rows: openedRows } = await client.query(
    "SELECT COUNT(*)::int AS days_opened FROM attendance_calendar_days WHERE term_id=$1 AND school_code=$2 AND day_type='open' AND calendar_date <= $3::date",
    [termId, term.school_code, attendanceDate],
  );
  return Number(openedRows[0]?.days_opened ?? 0);
}
// T-003A-04: teacher authority here comes ONLY from approved teacher_assignments (central service).
// Attendance and class-level report remarks are class-teacher operations, evaluated per class:
// a subject assignment, a pending/inactive/rejected assignment and the legacy assigned_class fields
// grant nothing. checkTeacherClassTermOperationScope validates school, active roster membership,
// term and class lock for every write.
router.use(requireAuth);

// The central service defines no separate read operation for class records (report remarks), so
// reading them uses the same class-teacher scope as writing them.
const CLASS_RECORD_READ_OPERATION: TeacherOperation = 'report_remarks.write';

type TeacherReadScope = { grants: TeacherGrants; effectiveClass: string | undefined } | { status: number; error: string };

/** Resolve a teacher's class for a class-wide read from approved class-teacher assignments only. */
async function resolveTeacherClassRead(
  user: NonNullable<Express.Request['user']>,
  requestedClass: string | undefined,
  operation: TeacherOperation,
  denied: { noAssignment: string; wrongClass: string },
): Promise<TeacherReadScope> {
  if (!user.school_code) return { status: 403, error: 'Your teacher account is not assigned to a school.' };
  const grants = await loadTeacherGrants({ query }, user.id, user.school_code);
  if (!grants.classTeacherClasses.length) return { status: 403, error: denied.noAssignment };
  if (requestedClass && !isTeacherAuthorized(grants, operation, requestedClass)) return { status: 403, error: denied.wrongClass };
  const only = grants.classTeacherClasses.length === 1 ? grants.classTeacherClasses[0] : undefined;
  return { grants, effectiveClass: requestedClass || only };
}

// Found live in Pass 10: neither PUT /attendance nor PUT /attendance/bulk
// validated `days_present` at all — not even that it's a non-negative
// number, let alone that it fits within the term's own `days_opened`.
// Live-verified before this fix: -5 and 9999 (term's days_opened was 60)
// both saved without error, silently producing an attendance percentage
// over 100% (or negative) on every report that reads this row. This
// mirrors the same "school config caps the value" shape scores.ts already
// handles for ca1/ca2/exam — same fix pattern here, scoped to the term's
// days_opened instead of a school-level max.
function validateDaysPresent(days_present: unknown, daysOpened: number | null): string | null {
  if (typeof days_present !== 'number' || !Number.isFinite(days_present) || !Number.isInteger(days_present)) {
    return 'days_present must be a whole number';
  }
  if (days_present < 0) return 'days_present cannot be negative';
  // NULL and 0 both mean that the school has not configured a term limit.
  if (daysOpened !== null && Number.isSafeInteger(daysOpened) && daysOpened > 0 && days_present > daysOpened) {
    return `days_present (${days_present}) cannot exceed the term's days_opened (${daysOpened})`;
  }
  return null;
}

// ── PUT /attendance (version-checked, idempotent upsert) ──────────────────────
router.put('/', requireRole('admin', 'teacher'), async (req, res) => {
  const { student_id, term_id, days_present, expected_version, attendance_date } = req.body as { student_id: string; term_id: number; days_present: number; expected_version: number; attendance_date?: string };
  const key = req.get('Idempotency-Key')?.trim();
  if (!key || !/^[A-Za-z0-9][A-Za-z0-9._:-]{7,199}$/.test(key)) return res.status(400).json({ error: 'A valid Idempotency-Key header is required' });
  if (typeof student_id !== 'string' || !student_id || !Number.isSafeInteger(term_id) || term_id <= 0 || !Number.isSafeInteger(expected_version) || expected_version < 0 || days_present === undefined) {
    return res.status(400).json({ error: 'student_id, positive term_id, days_present and non-negative expected_version are required' });
  }
  let attendanceDate: string;
  try { attendanceDate = validateCalendarDate(attendance_date); } catch (error) { return res.status((error as any).statusCode ?? 400).json({ error: (error as Error).message }); }
  const requestHash = attendanceRequestHash('single', req.user!.school_code ?? null, { student_id, term_id, days_present, expected_version, attendance_date: attendanceDate });
  try {
    const outcome = await withTransaction(async client => {
      const violation = await checkTransactionalStudentWriteScope(client, req.user!, student_id, 'attendance.write', term_id);
      if (violation) throw Object.assign(new Error(violation.error), { statusCode: violation.status });
      const claim = await claimAttendanceIdempotency(client, req.user!.id, key, requestHash);
      if (claim.kind === 'replay') return { kind: 'response' as const, body: claim.response };
      if (claim.kind === 'mismatch') return { kind: 'mismatch' as const };
      const daysOpened = await assertOpenAttendanceDay(client, term_id, attendanceDate, req.user!.role);
      const validationError = validateDaysPresent(days_present, daysOpened);
      if (validationError) throw Object.assign(new Error(validationError), { statusCode: 400 });
      const { rows } = await client.query(
        "INSERT INTO attendance(student_id,term_id,days_present,version,last_attendance_date) SELECT $1,$2,$3,1,$5 WHERE $4=0 OR EXISTS (SELECT 1 FROM attendance WHERE student_id=$1 AND term_id=$2) " +
        "ON CONFLICT(student_id,term_id) DO UPDATE SET days_present=EXCLUDED.days_present, version=attendance.version+1, last_attendance_date=EXCLUDED.last_attendance_date " +
        "WHERE attendance.version=$4 RETURNING id,student_id,term_id,days_present,version,last_attendance_date",
        [student_id, term_id, days_present, expected_version, attendanceDate],
      );
      if (!rows[0]) throw Object.assign(new Error('Attendance was changed by another request. Reload the latest version and try again.'), { statusCode: 409, code: 'ATTENDANCE_VERSION_CONFLICT' });
      await auditInTransaction(client, req.user!, 'save_attendance', 'attendance', String(rows[0].id), undefined,
        auditContextFromRequest(req, { schoolCode: req.user!.school_code }));
      const body = { attendance: rows[0] };
      await completeAttendanceIdempotency(client, req.user!.id, key, requestHash, body);
      return { kind: 'response' as const, body };
    });
    if (outcome.kind === 'mismatch') return res.status(409).json({ error: 'Idempotency-Key was already used with a different attendance request.', code: 'IDEMPOTENCY_KEY_REUSE' });
    return res.json(outcome.body);
  } catch (error) {
    if (error instanceof AttendanceTermLimitError) return res.status(error.statusCode).json({ error: error.message });
    const statusCode = (error as { statusCode?: number }).statusCode;
    if (statusCode) {
      const code = (error as { code?: string }).code;
      return res.status(statusCode).json({ error: (error as Error).message, ...(code ? { code } : {}) });
    }
    throw error;
  }
});

// ── GET /attendance?class_name=&term_id=  (existing values, for editing) ─────
// There was previously no way to read attendance back at all — the mobile
// screen's own code had a "(In production: fetch existing attendance records
// here)" comment where this call should have been, meaning it always showed
// blank inputs even when a class/term already had data saved.
router.get('/', requirePerm('attendance.read'), async (req, res) => {
  const { class_name, term_id, school_code: requestedSchoolCode } = req.query as Record<string, string>;
  const user = req.user!;
  const parsedTermId = Number(term_id);
  let effectiveClass = class_name?.trim() || undefined;
  if (user.role === 'teacher') {
    const resolved = await resolveTeacherClassRead(user, effectiveClass, 'attendance.read', {
      noAssignment: 'Attendance access requires an approved class-teacher assignment.',
      wrongClass: 'You can only load attendance for classes where you are an approved class teacher.',
    });
    if ('error' in resolved) return res.status(resolved.status).json({ error: resolved.error });
    effectiveClass = resolved.effectiveClass;
  }
  // requireAuth hydrates school_code from the administrator's assigned
  // school, or from the explicitly selected school for a global administrator.
  // Never let a query parameter override that trusted authorization scope.
  const effectiveSchoolCode = user.school_code;
  if (user.role === 'admin' && requestedSchoolCode && requestedSchoolCode !== effectiveSchoolCode) {
    return res.status(403).json({ error: "You can't read attendance outside your selected school." });
  }

  if (!effectiveClass || !Number.isSafeInteger(parsedTermId) || parsedTermId <= 0 || parsedTermId > 2_147_483_647) {
    return res.status(400).json({ error: 'A valid class_name and positive integer term_id are required' });
  }

  if (!effectiveSchoolCode) {
    return res.status(400).json({ error: 'school_code is required to load attendance for this account' });
  }
  const termScopeError = await checkTermSchoolScope(effectiveSchoolCode, parsedTermId);
  if (termScopeError) return res.status(termScopeError.status).json({ error: termScopeError.error });

  const { rows } = await query(
    `SELECT a.student_id, a.days_present, a.version
     FROM attendance a
     JOIN students s ON s.id = a.student_id
     LEFT JOIN report_roster_memberships rrm
       ON rrm.student_id=s.id AND rrm.status='active'
     WHERE COALESCE(rrm.class_name,s.class_name) = $1 AND a.term_id = $2
       AND ($4::boolean OR s.deleted_at IS NULL)
       AND s.school_code = $3
       AND ($5::boolean = FALSE OR rrm.student_id IS NOT NULL)`,
    [effectiveClass, parsedTermId, effectiveSchoolCode, user.role === 'admin', user.role === 'teacher'],
  );
  return res.json({ attendance: rows });
});

// ── PUT /attendance/bulk (atomic version-checked, idempotent batch) ───────────
router.put('/bulk', requireRole('admin', 'teacher'), async (req, res) => {
  const { entries, term_id, attendance_date } = req.body as { term_id: number; attendance_date?: string; entries: Array<{ student_id: string; days_present: number; expected_version: number }> };
  const key = req.get('Idempotency-Key')?.trim();
  if (!key || !/^[A-Za-z0-9][A-Za-z0-9._:-]{7,199}$/.test(key)) return res.status(400).json({ error: 'A valid Idempotency-Key header is required' });
  if (!Array.isArray(entries) || !entries.length || !Number.isSafeInteger(term_id) || term_id <= 0) return res.status(400).json({ error: 'term_id and a non-empty entries array are required' });
  const seen = new Set<string>();
  for (const entry of entries) {
    if (!entry || typeof entry.student_id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(entry.student_id) ||
        !Number.isSafeInteger(entry.expected_version) || entry.expected_version < 0 || typeof entry.days_present !== 'number') {
      return res.status(400).json({ error: 'Each entry requires student_id, days_present and a non-negative expected_version' });
    }
    if (seen.has(entry.student_id)) return res.status(400).json({ error: 'A student may appear only once in an attendance batch' });
    seen.add(entry.student_id);
  }
  let attendanceDate: string;
  try { attendanceDate = validateCalendarDate(attendance_date); } catch (error) { return res.status((error as any).statusCode ?? 400).json({ error: (error as Error).message }); }
  const requestHash = attendanceRequestHash('bulk', req.user!.school_code ?? null, { term_id, attendance_date: attendanceDate, entries });
  try {
    const outcome = await withTransaction(async client => {
      const uniqueStudentIds = [...new Set(entries.map(e => e.student_id))].sort();
      for (const sid of uniqueStudentIds) {
        const violation = await checkTransactionalStudentWriteScope(client, req.user!, sid, 'attendance.write', term_id, { deferProgression: true });
        if (violation) throw Object.assign(new Error(violation.error), { statusCode: violation.status });
      }
      // Every student has passed the transactional school and class authorization check.
      const claim = await claimAttendanceIdempotency(client, req.user!.id, key, requestHash);
      if (claim.kind === 'replay') return { kind: 'response' as const, body: claim.response };
      if (claim.kind === 'mismatch') return { kind: 'mismatch' as const };
      const daysOpened = await assertOpenAttendanceDay(client, term_id, attendanceDate, req.user!.role);
      for (const entry of entries) {
        const validationError = validateDaysPresent(entry.days_present, daysOpened);
        if (validationError) throw Object.assign(new Error(validationError + ' (student ' + entry.student_id + ')'), { statusCode: 400 });
      }
      const savedRows: Array<Record<string, unknown>> = [];
      for (const entry of [...entries].sort((x, y) => x.student_id.localeCompare(y.student_id))) {
        const { rows } = await client.query(
          "INSERT INTO attendance(student_id,term_id,days_present,version,last_attendance_date) SELECT $1,$2,$3,1,$5 WHERE $4=0 OR EXISTS (SELECT 1 FROM attendance WHERE student_id=$1 AND term_id=$2) " +
          "ON CONFLICT(student_id,term_id) DO UPDATE SET days_present=EXCLUDED.days_present, version=attendance.version+1, last_attendance_date=EXCLUDED.last_attendance_date " +
          "WHERE attendance.version=$4 RETURNING id,student_id,term_id,days_present,version,last_attendance_date",
          [entry.student_id, term_id, entry.days_present, entry.expected_version, attendanceDate],
        );
        if (!rows[0]) throw Object.assign(new Error('Attendance for student ' + entry.student_id + ' was changed by another request. Reload the latest versions and try again.'), { statusCode: 409, code: 'ATTENDANCE_VERSION_CONFLICT' });
        savedRows.push(rows[0] as Record<string, unknown>);
      }
      await auditInTransaction(client, req.user!, 'save_attendance_bulk', 'attendance', undefined,
        entries.length + ' student(s), term ' + term_id, auditContextFromRequest(req, { schoolCode: req.user!.school_code }));
      const body = { saved: savedRows.length, attendance: savedRows };
      await completeAttendanceIdempotency(client, req.user!.id, key, requestHash, body);
      return { kind: 'response' as const, body };
    });
    if (outcome.kind === 'mismatch') return res.status(409).json({ error: 'Idempotency-Key was already used with a different attendance request.', code: 'IDEMPOTENCY_KEY_REUSE' });
    return res.json(outcome.body);
  } catch (error) {
    if (error instanceof AttendanceTermLimitError) return res.status(error.statusCode).json({ error: error.message });
    const statusCode = (error as { statusCode?: number }).statusCode;
    if (statusCode) {
      const code = (error as { code?: string }).code;
      return res.status(statusCode).json({ error: (error as Error).message, ...(code ? { code } : {}) });
    }
    throw error;
  }
});

// ── GET /class-records/:student_id/:term_id  (single record) ─────────────────
// NOTE: deliberately NOT gated by requirePerm('classRecord.read') — that
// permission also guards the *bulk* whole-class listing below, which must
// stay teacher/admin-only. Granting it to student/parent would leak every
// other student's remarks via that route. Instead this route does its own
// per-request ownership check, mirroring GET /scores/report/:student_id:
// student sees only their own record, parent only a linked ward's, teacher
// only their own school, admin sees all.
router.get('/class-records/:student_id/:term_id', async (req, res) => {
  const { student_id, term_id } = req.params;
  const user = req.user!;

  const { rows: stRows } = await query('SELECT * FROM students WHERE id=$1', [student_id]);
  const student = stRows[0];
  if (!student || (user.role !== 'admin' && student.deleted_at)) return res.status(404).json({ error: 'Student not found' });
  if (user.role === 'admin' && user.school_code && student.school_code !== user.school_code) {
    return res.status(404).json({ error: 'Student not found' });
  }

  if (user.role === 'student') {
    if (student.user_id !== user.id) return res.status(403).json({ error: 'Access denied' });
  } else if (user.role === 'parent') {
    const { rows: pw } = await query(
      'SELECT 1 FROM parent_wards WHERE parent_id=$1 AND student_id=$2', [user.id, student.id],
    );
    if (!pw.length) return res.status(403).json({ error: 'Not your ward' });
  } else if (user.role === 'teacher') {
    if (!hasPerm(user.role, 'classRecord.read')) return res.status(403).json({ error: 'Permission denied: classRecord.read' });
    if (!user.school_code || student.school_code !== user.school_code) {
      return res.status(404).json({ error: 'Class record not found' });
    }
    const grants = await loadTeacherGrants({ query }, user.id, user.school_code);
    if (!grants.classTeacherClasses.length) return res.status(404).json({ error: 'Class record not found' });
    const { rows: membershipRows } = await query(
      `SELECT class_name FROM report_roster_memberships
       WHERE student_id=$1 AND status='active'`,
      [student_id],
    );
    const rosterClass = membershipRows[0]?.class_name as string | undefined;
    if (!rosterClass || !isTeacherAuthorized(grants, CLASS_RECORD_READ_OPERATION, rosterClass)) {
      return res.status(404).json({ error: 'Class record not found' });
    }
  } else if (user.role !== 'admin') {
    return res.status(403).json({ error: 'Access denied' });
  }

  const parsedTermId = Number(term_id);
  const termScopeError = await checkTermSchoolScope(student.school_code, parsedTermId);
  if (termScopeError) return res.status(termScopeError.status).json({ error: termScopeError.error });

  const { rows } = await query(
    `SELECT * FROM class_records WHERE student_id=$1 AND term_id=$2`,
    [student_id, parsedTermId],
  );
  return res.json({ class_record: rows[0] ?? null });
});

// ── GET /class-records?class_name=&term_id=  (whole class, for teacher/admin review) ─
router.get('/class-records', requirePerm('classRecord.read'), async (req, res) => {
  const { class_name, term_id } = req.query as Record<string, string>;
  const user = req.user!;
  const parsedTermId = Number(term_id);
  let effectiveClass = class_name?.trim() || undefined;
  if (user.role === 'teacher') {
    const resolved = await resolveTeacherClassRead(user, effectiveClass, CLASS_RECORD_READ_OPERATION, {
      noAssignment: 'Class-record access requires an approved class-teacher assignment.',
      wrongClass: 'You can only load class records for classes where you are an approved class teacher.',
    });
    if ('error' in resolved) return res.status(resolved.status).json({ error: resolved.error });
    effectiveClass = resolved.effectiveClass;
  }

  if (!effectiveClass || !Number.isSafeInteger(parsedTermId) || parsedTermId <= 0 || parsedTermId > 2_147_483_647) {
    return res.status(400).json({ error: 'A valid class_name and positive integer term_id are required' });
  }

  if (user.school_code) {
    const termScopeError = await checkTermSchoolScope(user.school_code, parsedTermId);
    if (termScopeError) return res.status(termScopeError.status).json({ error: termScopeError.error });
  } else {
    const { rows: termRows } = await query('SELECT 1 FROM terms WHERE id=$1', [parsedTermId]);
    if (!termRows[0]) return res.status(404).json({ error: 'Term not found' });
  }

  const { rows } = await query(
    `SELECT cr.*, s.full_name, COALESCE(rrm.class_name,s.class_name) AS class_name
     FROM class_records cr
     JOIN students s ON s.id = cr.student_id
     LEFT JOIN report_roster_memberships rrm
       ON rrm.student_id=s.id AND rrm.status='active'
     WHERE COALESCE(rrm.class_name,s.class_name) = $1 AND cr.term_id = $2
       AND ($4::boolean OR s.deleted_at IS NULL)
       AND ($3::text IS NULL OR s.school_code = $3)
       AND ($5::boolean = FALSE OR rrm.student_id IS NOT NULL)
     ORDER BY s.full_name`,
    [effectiveClass, parsedTermId, user.school_code ?? null, user.role === 'admin', user.role === 'teacher'],
  );
  return res.json({ class_records: rows });
});

// ── PUT /class-records  (teacher/admin remarks) ───────────────────────────────
router.put('/class-records', requirePerm('classRecord.write'), async (req, res) => {
  const schema = z.object({
    student_id: z.string().uuid(),
    term_id: z.number().int().positive(),
    class_teacher_remark: z.string().max(3000).optional(),
    admin_remark: z.string().max(3000).optional(),
  }).refine(d => d.class_teacher_remark !== undefined || d.admin_remark !== undefined,
    'At least one report remark must be supplied');
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { student_id, term_id, class_teacher_remark, admin_remark } = parsed.data;
  if (req.user!.role === 'teacher' && admin_remark !== undefined) {
    return res.status(403).json({ error: 'Only administrators can edit the principal / head teacher remark.' });
  }
  // Teachers may edit only the class-teacher remark, and only for a class where they hold an
  // approved class_teacher assignment (a subject-only teacher cannot write class-level remarks).
  const outcome = await withTransaction(async client => {
    const violation = await checkTransactionalStudentWriteScope(client, req.user!, student_id, 'report_remarks.write', term_id);
    if (violation) return { ok: false as const, violation };
    const { rows } = await client.query(
      `INSERT INTO class_records(student_id,term_id,class_teacher_remark,admin_remark,updated_at)
       VALUES($1,$2,$3,$4,now())
       ON CONFLICT(student_id,term_id)
       DO UPDATE SET class_teacher_remark=COALESCE($3,class_records.class_teacher_remark),
                     admin_remark=COALESCE($4,class_records.admin_remark),
                     updated_at=now()
       RETURNING *`,
      [student_id, term_id, class_teacher_remark ?? null, admin_remark ?? null],
    );
    await auditInTransaction(client, req.user!, 'save_class_record', 'class_record', String(rows[0].id),
      undefined, auditContextFromRequest(req, { schoolCode: req.user!.school_code }));
    return { ok: true as const, record: rows[0] };
  });
  if (!outcome.ok) return res.status(outcome.violation.status).json({ error: outcome.violation.error });
  return res.json({ class_record: outcome.record });
});

export default router;
