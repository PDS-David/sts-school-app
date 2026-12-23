import { Router } from 'express';
import { resolveExistingSubject, suggestSubjects } from '../utils/subjectMatching.js';
import { query, withTransaction } from '../db/pool.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { SESSION_TERM_NAMES, isValidSessionTermName } from '../utils/terms.js';
import { audit, auditContextFromRequest, auditInTransaction } from '../utils/audit.js';
import { checkTermSchoolScope } from '../utils/scope.js';
import { accessibleClasses, hasApprovedAssignments, loadTeacherGrants, subjectScopeForClass } from '../utils/teacherAuthorization.js';
import { normalizeNextTermBegins, validateDaysOpenedValue } from '../utils/termSettings.js';
import { normalizeTermDate, validateTermDateOrder } from '../utils/termDates.js';

const router = Router();

async function refreshCalendarDaysOpened(schoolCode: string | null): Promise<void> {
  if (!schoolCode) return;
  const { rows: calendarTable } = await query("SELECT to_regclass('public.attendance_calendar_days') AS table_name");
  if (!calendarTable[0]?.table_name) return; // pre-0035 schemas can still read term metadata safely
  await query(
    `UPDATE terms t SET days_opened=(
       SELECT COUNT(*)::int FROM attendance_calendar_days d
        WHERE d.term_id=t.id AND d.day_type='open'
          AND d.calendar_date <= (now() AT TIME ZONE 'Africa/Lagos')::date
     )
     WHERE t.school_code=$1
       AND EXISTS (SELECT 1 FROM attendance_calendar_days d WHERE d.term_id=t.id)`,
    [schoolCode],
  );
}


router.use(requireAuth);

// ════════════════════════════════════════
// SCHOOLS
// ════════════════════════════════════════
router.get('/schools', async (_req, res) => {
  const { rows } = await query('SELECT * FROM schools ORDER BY id');
  return res.json({ schools: rows });
});

// ════════════════════════════════════════
// TERMS
// ════════════════════════════════════════

// Found live in Pass 10: neither POST /terms nor PUT /terms/:id validated
// `days_opened` at all. Live-verified a term's days_opened could be set to
// -20 via PUT — which then made the attendance.ts days_present validation
// (added earlier this pass) reject even a valid days_present=0, since 0 is
// not <= -20. A negative or non-integer days_opened is nonsensical on its
// own regardless of that knock-on effect, so it's rejected here directly.
function validateDaysOpened(days_opened: unknown): string | null {
  if (days_opened === undefined || days_opened === null) return null; // optional field
  return validateDaysOpenedValue(days_opened);
}
router.get('/terms', async (req, res) => {
  const requested = typeof req.query.school_code === 'string' ? req.query.school_code.trim() : undefined;
  const user = req.user!;
  let sc = user.school_code;
  // T-003A-04: reading the term list is reference data a teacher needs to record scores or attendance. It
  // requires at least one APPROVED teacher_assignments row in the teacher's own school; legacy
  // assigned_class / assigned_class_names never grant it.
  if (user.role === 'teacher') {
    const grants = user.school_code ? await loadTeacherGrants({ query }, user.id, user.school_code) : null;
    if (!grants || !hasApprovedAssignments(grants)) {
      return res.status(403).json({ error: 'Viewing terms requires an approved teacher assignment. Contact the school administrator.' });
    }
  }
  if (user.role === 'admin') {
    if (user.school_code) {
      if (requested !== undefined && requested !== user.school_code) {
        return res.status(403).json({ error: "You can't view terms outside your school" });
      }
      sc = user.school_code;
    } else {
      sc = requested ?? null;
    }
  } else if (user.role === 'finance_admin') {
    const selectedSchool = req.header('x-school-code')?.trim();
    if (!requested || !selectedSchool) {
      return res.status(400).json({ error: 'Select a school before accessing finance term options.' });
    }
    if (requested !== selectedSchool) {
      return res.status(403).json({ error: 'Term lookup must match the selected finance campus.' });
    }
    const { rows: schools } = await query('SELECT 1 FROM schools WHERE code=$1', [selectedSchool]);
    if (!schools[0]) return res.status(400).json({ error: 'Select a valid school.' });
    sc = selectedSchool;
  }
  await refreshCalendarDaysOpened(sc);
  const { rows } = await query(
    'SELECT * FROM terms WHERE school_code=$1 ORDER BY academic_year DESC, id', [sc],
  );
  return res.json({ terms: rows });
});

router.get('/terms/current', async (req, res) => {
  const requested = typeof req.query.school_code === 'string' ? req.query.school_code.trim() : undefined;
  const user = req.user!;
  if (user.role === 'teacher') {
    const grants = user.school_code ? await loadTeacherGrants({ query }, user.id, user.school_code) : null;
    if (!grants || !hasApprovedAssignments(grants)) {
      return res.status(403).json({ error: 'Viewing terms requires an approved teacher assignment. Contact the school administrator.' });
    }
  }
  let sc = user.school_code;
  if (user.role === 'admin') {
    if (user.school_code) {
      if (requested !== undefined && requested !== user.school_code) {
        return res.status(403).json({ error: "You can't view terms outside your school" });
      }
      sc = user.school_code;
    } else {
      sc = requested ?? null;
    }
  }
  await refreshCalendarDaysOpened(sc);
  const { rows } = await query(
    'SELECT * FROM terms WHERE school_code=$1 AND is_current=TRUE LIMIT 1', [sc],
  );
  return res.json({ term: rows[0] ?? null });
});

router.post('/terms', requireRole('admin'), async (req, res) => {
  const { name, academic_year, school_code, start_date, end_date, days_opened, next_term_begins, is_current } = req.body ?? {};

  if (!isValidSessionTermName(name)) {
    return res.status(400).json({
      error: `Term name must be one of: ${SESSION_TERM_NAMES.join(', ')}`,
    });
  }
  if (typeof academic_year !== 'string' || !academic_year.trim() || academic_year.length > 20) {
    return res.status(400).json({ error: 'A valid academic_year is required (maximum 20 characters).' });
  }
  if (typeof school_code !== 'string' || !school_code.trim() || school_code.length > 50) {
    return res.status(400).json({ error: 'A valid school_code is required.' });
  }
  const user = req.user!;
  const schoolCode = school_code.trim();
  if (user.school_code && user.school_code !== schoolCode) {
    return res.status(403).json({ error: "You can't create a term for another school" });
  }
  const academicYear = academic_year.trim();

  if (is_current !== undefined && typeof is_current !== 'boolean') {
    return res.status(400).json({ error: 'is_current must be a boolean.' });
  }
  const parsedStartDate = normalizeTermDate(start_date, 'start_date');
  if (!parsedStartDate.ok) return res.status(400).json({ error: parsedStartDate.error });
  const parsedEndDate = normalizeTermDate(end_date, 'end_date');
  if (!parsedEndDate.ok) return res.status(400).json({ error: parsedEndDate.error });
  const dateRangeError = validateTermDateOrder(parsedStartDate.value, parsedEndDate.value);
  if (dateRangeError) return res.status(400).json({ error: dateRangeError });
  if (days_opened === undefined || days_opened === null) {
    return res.status(400).json({ error: 'days_opened is required. Enter the actual number of school days opened for this term; attendance requires at least 1 day.' });
  }
  const daysOpenedError = validateDaysOpened(days_opened);
  if (daysOpenedError) return res.status(400).json({ error: daysOpenedError });
  const createNextTerm = next_term_begins === undefined
    ? { ok: true as const, value: null }
    : normalizeNextTermBegins(next_term_begins);
  if (!createNextTerm.ok) return res.status(400).json({ error: createNextTerm.error });

  // Serialize term mutations for this school. The schema's unique constraint
  // remains the final duplicate-name guard; this lock makes the read/check/
  // write path deterministic and lets concurrent duplicates return HTTP 409.
  const result = await withTransaction(async (client) => {
    const { rows: schoolRows } = await client.query(
      'SELECT 1 FROM schools WHERE code=$1 FOR SHARE',
      [schoolCode],
    );
    if (!schoolRows[0]) {
      return { ok: false as const, status: 400, error: 'Unknown school_code.' };
    }
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('academic-terms'), hashtext($1))",
      [schoolCode],
    );
    const { rows: existingTerms } = await client.query(
      'SELECT id, name FROM terms WHERE school_code=$1 AND academic_year=$2 ORDER BY id FOR UPDATE',
      [schoolCode, academicYear],
    );
    if (existingTerms.length >= 3) {
      return {
        ok: false as const,
        status: 409,
        error: `${academicYear} for ${schoolCode} already has all 3 terms of a session (${existingTerms.map((t: any) => t.name).join(', ')}).`,
      };
    }
    if (existingTerms.some((term: any) => term.name === name)) {
      return { ok: false as const, status: 409, error: `${name} already exists for ${academicYear}.` };
    }

    if (is_current === true) {
      await client.query(
        'UPDATE terms SET is_current=FALSE WHERE school_code=$1 AND is_current=TRUE',
        [schoolCode],
      );
    }
    const { rows } = is_current === undefined
      ? await client.query(
          `INSERT INTO terms(name,academic_year,school_code,start_date,end_date,days_opened,next_term_begins)
           VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
          [name, academicYear, schoolCode, parsedStartDate.value, parsedEndDate.value,
           days_opened, createNextTerm.value],
        )
      : await client.query(
          `INSERT INTO terms(name,academic_year,school_code,start_date,end_date,days_opened,next_term_begins,is_current)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
          [name, academicYear, schoolCode, parsedStartDate.value, parsedEndDate.value,
           days_opened, createNextTerm.value, is_current],
        );
    return { ok: true as const, term: rows[0] };
  });

  if (!result.ok) return res.status(result.status).json({ error: result.error });
  return res.status(201).json({ term: result.term });
});

// T-003A-04: academic-term settings are ADMIN-ONLY. The central teacher-authorization policy defines no
// term-settings operation for teachers, so no teacher (class teacher, subject teacher, mixed-role,
// or legacy-field holder) may change any term field, including next_term_begins.
router.put('/terms/:id', requireRole('admin'), async (req, res) => {
  const termId = Number(req.params.id);
  if (!Number.isSafeInteger(termId) || termId <= 0 || termId > 2_147_483_647) {
    return res.status(404).json({ error: 'Term not found' });
  }
  const body = (req.body ?? {}) as Record<string, any>;
  const { name, academic_year, is_current, start_date, end_date, days_opened, next_term_begins } = body;
  const parsedStartDate = normalizeTermDate(start_date, 'start_date');
  if (!parsedStartDate.ok) return res.status(400).json({ error: parsedStartDate.error });
  const parsedEndDate = normalizeTermDate(end_date, 'end_date');
  if (!parsedEndDate.ok) return res.status(400).json({ error: parsedEndDate.error });
  const user = req.user!;


  // Only fields that are PRESENT in the body are touched. A client that sends
  // just { days_opened } cannot overwrite next_term_begins with a stale value
  // and vice versa; clearing next_term_begins is an explicit null (or blank).
  const nextTermProvided = Object.prototype.hasOwnProperty.call(body, 'next_term_begins') && next_term_begins !== undefined;
  const nextTerm = nextTermProvided ? normalizeNextTermBegins(next_term_begins) : null;
  if (nextTerm && !nextTerm.ok) return res.status(400).json({ error: nextTerm.error });
  if (days_opened === null) {
    return res.status(400).json({ error: 'days_opened cannot be cleared; omit it to leave it unchanged.' });
  }

  if (name !== undefined && !isValidSessionTermName(name)) {
    return res.status(400).json({
      error: `Term name must be one of: ${SESSION_TERM_NAMES.join(', ')}`,
    });
  }
  if (academic_year !== undefined &&
      (typeof academic_year !== 'string' || !academic_year.trim() || academic_year.length > 20)) {
    return res.status(400).json({ error: 'academic_year must be a non-empty string of at most 20 characters.' });
  }
  if (is_current !== undefined && typeof is_current !== 'boolean') {
    return res.status(400).json({ error: 'is_current must be a boolean.' });
  }
  const daysOpenedError = validateDaysOpened(days_opened);
  if (daysOpenedError) return res.status(400).json({ error: daysOpenedError });

  const result = await withTransaction(async (client) => {
    // school_code is immutable through this endpoint. Read it to select the
    // per-school advisory lock, then lock/re-read the row before authorizing
    // or writing. This lock is shared with POST /terms.
    const { rows: initialRows } = await client.query(
      'SELECT school_code FROM terms WHERE id=$1',
      [termId],
    );
    if (!initialRows[0]) return { ok: false as const, status: 404, error: 'Term not found' };
    const schoolCode = initialRows[0].school_code as string | null;
    if (!schoolCode) return { ok: false as const, status: 409, error: 'Term has no school assignment and cannot be updated.' };

    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('academic-terms'), hashtext($1))",
      [schoolCode],
    );
    const { rows: lockedRows } = await client.query(
      'SELECT * FROM terms WHERE id=$1 FOR UPDATE',
      [termId],
    );
    const term = lockedRows[0];
    if (!term) return { ok: false as const, status: 404, error: 'Term not found' };

    if (user.role === 'admin' && user.school_code && term.school_code !== user.school_code) {
      return { ok: false as const, status: 404, error: 'Term not found' };
    }

    // Serialize with calendar edits by checking the calendar only after the term row is locked.
    if (days_opened !== undefined) {
      const { rows: calendarRows } = await client.query('SELECT COUNT(*)::int AS count FROM attendance_calendar_days WHERE term_id=$1', [termId]);
      if (Number(calendarRows[0]?.count ?? 0) > 0) {
        return { ok: false as const, status: 409, error: 'Days School Opened is calculated from the approved Attendance Calendar. Edit the calendar instead of changing this number directly.' };
      }
    }

    if (start_date !== undefined || end_date !== undefined) {
      const existingStart = term.start_date == null ? null : new Date(String(term.start_date)).toISOString().slice(0, 10);
      const existingEnd = term.end_date == null ? null : new Date(String(term.end_date)).toISOString().slice(0, 10);
      const dateRangeError = validateTermDateOrder(
        parsedStartDate.value ?? existingStart,
        parsedEndDate.value ?? existingEnd,
      );
      if (dateRangeError) return { ok: false as const, status: 400, error: dateRangeError };
      const { rows: calendarBounds } = await client.query(
        'SELECT MIN(calendar_date)::text AS first_date, MAX(calendar_date)::text AS last_date FROM attendance_calendar_days WHERE term_id=$1',
        [termId],
      );
      const firstCalendarDate = calendarBounds[0]?.first_date as string | null;
      const lastCalendarDate = calendarBounds[0]?.last_date as string | null;
      const nextStart = parsedStartDate.value ?? existingStart;
      const nextEnd = parsedEndDate.value ?? existingEnd;
      if ((firstCalendarDate && nextStart && firstCalendarDate < nextStart) || (lastCalendarDate && nextEnd && lastCalendarDate > nextEnd)) {
        return { ok: false as const, status: 409, error: 'Term dates cannot exclude dates already recorded in the approved Attendance Calendar. Update the calendar first.' };
      }
    }

    // days_opened is ONE value per (school, term), shared by every class in
    // the school. Refuse to drop it below any class's already-recorded
    // days_present (all attendance rows for this term, including students who
    // are soft-deleted and could be restored), otherwise reports would show
    // attendance above 100%. Concurrent attendance saves take FOR SHARE on this
    // row, so this read cannot miss a save that is committing.
    if (days_opened !== undefined && days_opened !== term.days_opened) {
      const { rows: maxRows } = await client.query(
        'SELECT MAX(days_present) AS highest FROM attendance WHERE term_id=$1',
        [termId],
      );
      const highest = maxRows[0]?.highest === null || maxRows[0]?.highest === undefined
        ? null : Number(maxRows[0].highest);
      if (highest !== null && days_opened < highest) {
        return {
          ok: false as const, status: 409,
          error: `days_opened cannot be lowered to ${days_opened}: attendance of up to ${highest} day(s) is already recorded for this term. Correct those attendance entries first.`,
          highest_days_present: highest,
        };
      }
    }

    const targetYear = academic_year ?? term.academic_year;
    if (name !== undefined || academic_year !== undefined) {
      const { rows: clash } = await client.query(
        'SELECT id FROM terms WHERE school_code=$1 AND academic_year=$2 AND name=$3 AND id<>$4',
        [term.school_code, targetYear, name ?? term.name, termId],
      );
      if (clash.length) {
        return { ok: false as const, status: 409, error: `${name ?? term.name} already exists for ${targetYear}.` };
      }
    }

    if (is_current === true) {
      await client.query(
        'UPDATE terms SET is_current=FALSE WHERE school_code=$1 AND id<>$2',
        [term.school_code, termId],
      );
    }

    const nextTermValue = nextTerm && nextTerm.ok ? nextTerm.value : null;
    const { rows } = await client.query(
      `UPDATE terms SET name=COALESCE($1,name), academic_year=COALESCE($2,academic_year),
              is_current=COALESCE($3,is_current), start_date=COALESCE($4,start_date),
              end_date=COALESCE($5,end_date), days_opened=COALESCE($6,days_opened),
              next_term_begins=CASE WHEN $9::boolean THEN $7::text ELSE next_term_begins END
       WHERE id=$8 RETURNING *`,
      [name, academic_year?.trim(), is_current, parsedStartDate.value, parsedEndDate.value, days_opened, nextTermValue, termId, nextTermProvided],
    );
    if (!rows[0]) return { ok: false as const, status: 404, error: 'Term not found' };
    const updated = rows[0];

    // Audit every meaningful change in the same transaction, so a change can
    // never be committed without its audit record (or vice versa).
    const changes: Record<string, { from: unknown; to: unknown }> = {};
    const track = (field: string) => {
      const before = term[field] instanceof Date ? term[field].toISOString() : term[field];
      const after = updated[field] instanceof Date ? updated[field].toISOString() : updated[field];
      if (before !== after) changes[field] = { from: before ?? null, to: after ?? null };
    };
    ['name', 'academic_year', 'is_current', 'start_date', 'end_date', 'days_opened', 'next_term_begins'].forEach(track);
    const changedFields = Object.keys(changes);
    if (changedFields.length) {
      await auditInTransaction(
        client, user, 'update_term_settings', 'term', String(termId),
        `${term.name} ${term.academic_year}: changed ${changedFields.join(', ')}`,
        auditContextFromRequest(req, { schoolCode: term.school_code, metadata: { term_id: termId, changes } }),
      );
    }
    return { ok: true as const, term: updated };
  });

  if (!result.ok) {
    const extra = 'highest_days_present' in result ? { highest_days_present: result.highest_days_present } : {};
    return res.status(result.status).json({ error: result.error, ...extra });
  }
  return res.json({ term: result.term });
});

// ════════════════════════════════════════
// SUBJECTS
// ════════════════════════════════════════
router.get('/subjects', async (req, res) => {
  const requested = typeof req.query.school_code === 'string' ? req.query.school_code.trim() : undefined;
  const user = req.user!;
  let sc = user.school_code;
  if (user.role === 'admin') {
    if (user.school_code) {
      if (requested !== undefined && requested !== user.school_code) {
        return res.status(403).json({ error: "You can't view subjects outside your school" });
      }
      sc = user.school_code;
    } else {
      sc = requested ?? null;
    }
  }
  if (user.role === 'teacher') {
    if (requested !== undefined && requested !== sc) {
      return res.status(403).json({ error: "You can't view subjects outside your school" });
    }
    if (!sc) return res.json({ subjects: [] });
    const grants = await loadTeacherGrants({ query }, user.id, sc);
    const requestedClass = typeof req.query.class_name === 'string' ? req.query.class_name.trim() : '';
    const classes = accessibleClasses(grants);
    if (requestedClass && !classes.includes(requestedClass)) {
      return res.status(403).json({ error: 'You can only load subjects for classes covered by your approved assignments.' });
    }

    // Subject visibility for teachers follows exactly two rules and nothing else
    // (in particular it does NOT depend on a curriculum package being ACTIVE):
    //  1. a class teacher sees every subject in their school and selects the
    //     appropriate ones for the class;
    //  2. a subject teacher sees only the subjects they were approved for.
    const scopedClasses = requestedClass ? [requestedClass] : classes;
    if (!scopedClasses.length) return res.json({ subjects: [] });
    const isClassTeacher = scopedClasses.some(c => grants.classTeacherClasses.includes(c));
    if (isClassTeacher) {
      const { rows: allRows } = await query(
        'SELECT * FROM subjects WHERE school_code=$1 ORDER BY name', [sc],
      );
      if (!requestedClass) return res.json({ subjects: allRows });
      // A subject is selected for physical reporting only when the class
      // teacher explicitly activates it for this class. NERDC package status
      // never silently adds or hides a school subject.
      const { rows: selectedRows } = await query(
        `SELECT s.id
           FROM teacher_class_subject_overrides o
           JOIN classes c ON c.id=o.class_id AND c.school_code=o.school_code
           JOIN subjects s ON s.id=o.subject_id AND s.school_code=o.school_code
          WHERE o.school_code=$1 AND c.name=$2 AND o.is_active=TRUE`,
        [sc, requestedClass],
      );
      const selected = new Set(selectedRows.map((r: { id: number }) => Number(r.id)));
      return res.json({
        subjects: allRows.map((r: { id: number }) => ({ ...r, selected_for_class: selected.has(Number(r.id)) })),
      });
    }
    const approvedIds = [...new Set(scopedClasses.flatMap(c => grants.subjectGrants[c] ?? []).map(Number))];
    if (!approvedIds.length) return res.json({ subjects: [] });
    const { rows: approvedRows } = await query(
      'SELECT * FROM subjects WHERE school_code=$1 AND id=ANY($2::int[]) ORDER BY name',
      [sc, approvedIds],
    );
    return res.json({ subjects: approvedRows });
  }
  const { rows } = await query(
    'SELECT * FROM subjects WHERE school_code=$1 ORDER BY name', [sc],
  );
  return res.json({ subjects: rows });
});

router.post('/subjects', requireRole('admin'), async (req, res) => {
  const { name, code, school_code } = req.body ?? {};
  const user = req.user!;
  let sc = user.school_code;
  if (user.role === 'admin') {
    const requested = typeof school_code === 'string' ? school_code.trim() : '';
    if (user.school_code) {
      if (school_code !== undefined && requested !== user.school_code) {
        return res.status(403).json({ error: "You can't create a subject for another school" });
      }
      sc = user.school_code;
    } else {
      if (!requested || requested.length > 50) {
        return res.status(400).json({ error: 'school_code is required for global administrators' });
      }
      sc = requested;
    }
  }
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 120) {
    return res.status(400).json({ error: 'A valid subject name is required' });
  }
  const { rows } = await query(
    `INSERT INTO subjects(name,code,school_code) VALUES($1,$2,$3)
     ON CONFLICT(school_code,name) DO UPDATE SET code=$2 RETURNING *`,
    [name.trim(), typeof code === 'string' && code.trim() ? code.trim() : null, sc],
  );
  return res.json({ subject: rows[0] });
});

router.delete('/subjects/:id', requireRole('admin'), async (req, res) => {
  const { rows } = await query(
    'DELETE FROM subjects WHERE id=$1 AND ($2::text IS NULL OR school_code=$2) RETURNING id',
    [req.params.id, req.user!.school_code ?? null],
  );
  if (!rows[0]) return res.status(404).json({ error: 'Subject not found' });
  return res.json({ ok: true });
});
/**
 * Class-scoped subject list and mutations for class teachers. Subject removal
 * is a soft deactivation override: the subject row and every historical mark
 * remain in place, and the subject can be reactivated later.
 */
router.get('/class-subjects', async (req, res) => {
  const className = typeof req.query.class_name === 'string' ? req.query.class_name.trim() : '';
  const user = req.user!;
  const schoolCode = user.school_code ??
    (typeof req.query.school_code === 'string' ? req.query.school_code.trim() : '');
  if (!className || !schoolCode) return res.status(400).json({ error: 'class_name and school_code are required.' });
  if (user.school_code && schoolCode !== user.school_code) return res.status(403).json({ error: "You can't view another school's subjects." });
  if (user.role === 'teacher') {
    const grants = await loadTeacherGrants({ query }, user.id, schoolCode);
    if (!grants.classTeacherClasses.includes(className)) {
      return res.status(403).json({ error: 'Only the approved class teacher can manage this class curriculum.' });
    }
  }
  const { rows: classes } = await query('SELECT id FROM classes WHERE school_code=$1 AND name=$2', [schoolCode, className]);
  if (!classes[0]) return res.status(404).json({ error: 'Class not found.' });
  // A class teacher's selected subjects are the source of truth for the
  // physical report roster. NERDC lesson-package publication/activation is
  // unrelated to whether a school teaches a subject in its physical classes.
  const { rows } = await query(
    `SELECT s.id, s.name, s.code
       FROM teacher_class_subject_overrides o
       JOIN subjects s ON s.id=o.subject_id AND s.school_code=o.school_code
      WHERE o.school_code=$1 AND o.class_id=$2 AND o.is_active=TRUE
      ORDER BY s.name`,
    [schoolCode, classes[0].id],
  );
  return res.json({ subjects: rows });
});

/**
 * Subject-name intelligence: given what a teacher typed, rank the school's
 * existing subjects so a wording mismatch ("Maths", "Eng Lang") resolves to the
 * real subject instead of creating a duplicate.
 */
router.get('/subject-suggestions', async (req, res) => {
  const user = req.user!;
  const typed = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const schoolCode = user.school_code ??
    (typeof req.query.school_code === 'string' ? req.query.school_code.trim() : '');
  if (!schoolCode) return res.status(400).json({ error: 'school_code is required.' });
  if (user.school_code && schoolCode !== user.school_code) return res.status(403).json({ error: "You can't view another school's subjects." });
  if (user.role !== 'teacher' && user.role !== 'admin') return res.status(403).json({ error: 'Not allowed.' });
  if (typed.length < 2) return res.json({ suggestions: [] });
  const { rows } = await query('SELECT id,name,code FROM subjects WHERE school_code=$1', [schoolCode]);
  return res.json({ suggestions: suggestSubjects(typed.slice(0, 120), rows) });
});

router.post('/class-subjects', async (req, res) => {
  const body = req.body ?? {};
  const className = typeof body.class_name === 'string' ? body.class_name.trim() : '';
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const code = typeof body.code === 'string' ? body.code.trim() : '';
  const user = req.user!;
  const schoolCode = user.school_code ??
    (typeof body.school_code === 'string' ? body.school_code.trim() : '');
  if (!className || !name || name.length > 120 || !schoolCode) {
    return res.status(400).json({ error: 'class_name, school_code and a subject name (max 120 characters) are required.' });
  }
  if (user.school_code && schoolCode !== user.school_code) return res.status(403).json({ error: "You can't change another school's curriculum." });
  const { rows: classes } = await query('SELECT id FROM classes WHERE school_code=$1 AND name=$2', [schoolCode, className]);
  if (!classes[0]) return res.status(404).json({ error: 'Class not found.' });
  if (user.role === 'teacher') {
    const grants = await loadTeacherGrants({ query }, user.id, schoolCode);
    if (!grants.classTeacherClasses.includes(className)) return res.status(403).json({ error: 'Only the approved class teacher can add subjects to this class.' });
  } else if (user.role !== 'admin') {
    return res.status(403).json({ error: 'Only class teachers and administrators can manage class subjects.' });
  }
  const result = await withTransaction(async client => {
    // Resolve wording mismatches to an existing school subject before creating a new one.
    const { rows: existing } = await client.query('SELECT id,name,code FROM subjects WHERE school_code=$1', [schoolCode]);
    const match = resolveExistingSubject(name, existing);
    const { rows: subjectRows } = match
      ? { rows: existing.filter((e: { id: number }) => Number(e.id) === match.id) }
      : await client.query(
        `INSERT INTO subjects(name,code,school_code) VALUES($1,$2,$3)
         ON CONFLICT(school_code,name) DO UPDATE SET code=COALESCE(EXCLUDED.code,subjects.code)
         RETURNING id,name,code`,
        [name, code || null, schoolCode],
      );
    const { rows } = await client.query(
      `INSERT INTO teacher_class_subject_overrides
         (school_code,class_id,subject_id,is_active,created_by,updated_by)
       VALUES($1,$2,$3,TRUE,$4,$4)
       ON CONFLICT(class_id,subject_id) DO UPDATE
         SET is_active=TRUE,updated_by=EXCLUDED.updated_by,updated_at=now()
       RETURNING id`,
      [schoolCode, classes[0].id, subjectRows[0].id, user.id],
    );
    await auditInTransaction(client, user, 'activate_class_subject', 'class_subject',
      String(subjectRows[0].id), 'subject activated for class',
      auditContextFromRequest(req, { schoolCode, metadata: { class_name: className, subject_name: name } }));
    return { subject: subjectRows[0], override_id: rows[0].id };
  });
  return res.status(201).json(result);
});

router.delete('/class-subjects/:subjectId', async (req, res) => {
  const subjectId = Number(req.params.subjectId);
  const className = typeof req.query.class_name === 'string' ? req.query.class_name.trim() : '';
  const user = req.user!;
  const schoolCode = user.school_code ??
    (typeof req.query.school_code === 'string' ? req.query.school_code.trim() : '');
  if (!Number.isSafeInteger(subjectId) || subjectId <= 0 || !className || !schoolCode) {
    return res.status(400).json({ error: 'A valid subject, class_name and school_code are required.' });
  }
  if (user.school_code && schoolCode !== user.school_code) return res.status(403).json({ error: "You can't change another school's curriculum." });
  const { rows: classes } = await query('SELECT id FROM classes WHERE school_code=$1 AND name=$2', [schoolCode, className]);
  const { rows: subjects } = await query('SELECT id FROM subjects WHERE id=$1 AND school_code=$2', [subjectId, schoolCode]);
  if (!classes[0] || !subjects[0]) return res.status(404).json({ error: 'Class or subject not found.' });
  if (user.role === 'teacher') {
    const grants = await loadTeacherGrants({ query }, user.id, schoolCode);
    if (!grants.classTeacherClasses.includes(className)) return res.status(403).json({ error: 'Only the approved class teacher can remove subjects from this class.' });
  } else if (user.role !== 'admin') {
    return res.status(403).json({ error: 'Only class teachers and administrators can manage class subjects.' });
  }
  await withTransaction(async client => {
    await client.query('SELECT id FROM classes WHERE id=$1 FOR UPDATE', [classes[0].id]);
    await client.query(
      `INSERT INTO teacher_class_subject_overrides
         (school_code,class_id,subject_id,is_active,created_by,updated_by)
       VALUES($1,$2,$3,FALSE,$4,$4)
       ON CONFLICT(class_id,subject_id) DO UPDATE
         SET is_active=FALSE,updated_by=EXCLUDED.updated_by,updated_at=now()`,
      [schoolCode, classes[0].id, subjectId, user.id],
    );
    await auditInTransaction(client, user, 'deactivate_class_subject', 'class_subject',
      String(subjectId), 'subject deactivated for class; academic history retained',
      auditContextFromRequest(req, { schoolCode, metadata: { class_name: className, subject_id: subjectId } }));
  });
  return res.json({ ok: true, history_preserved: true });
});


// ════════════════════════════════════════
// CLASSES
// ════════════════════════════════════════
router.get('/classes', async (req, res) => {
  const requested = typeof req.query.school_code === 'string' ? req.query.school_code.trim() : undefined;
  const user = req.user!;
  let sc = user.school_code;
  if (user.role === 'admin') {
    if (user.school_code) {
      if (requested !== undefined && requested !== user.school_code) {
        return res.status(403).json({ error: "You can't view classes outside your school" });
      }
      sc = user.school_code;
    } else {
      sc = requested ?? null;
    }
  }
  if (user.role === 'teacher') {
    if (requested !== undefined && requested !== sc) {
      return res.status(403).json({ error: "You can't view classes outside your school" });
    }
    if (!sc) return res.json({ classes: [] });
    const grants = await loadTeacherGrants({ query }, user.id, sc);
    // Attendance requires class-teacher authority; other class pickers (for example
    // score entry) may list subject-assigned classes as well.
    const names = req.query.scope === 'attendance'
      ? grants.classTeacherClasses
      : accessibleClasses(grants);
    if (!names.length) return res.json({ classes: [] });
    const { rows } = await query(
      'SELECT * FROM classes WHERE school_code=$1 AND name=ANY($2::text[]) ORDER BY id',
      [sc, names],
    );
    return res.json({ classes: rows });
  }
  const { rows } = await query(
    'SELECT * FROM classes WHERE school_code=$1 ORDER BY id', [sc],
  );
  return res.json({ classes: rows });
});

// ════════════════════════════════════════
// CLASS LOCKS
// ════════════════════════════════════════
// Added at the school owner's explicit request as a deliberate, simpler
// alternative to per-record conflict detection: a class teacher can "close"
// her own class's records for a term (e.g. once report cards are being
// finalized), which then blocks every write to that class's scores,
// attendance, class-record remarks, and weekly efforts — including her own
// — until she (or an admin) unlocks it again. See utils/scope.ts →
// checkTeacherStudentScope(), which is the single place the lock is
// actually enforced; these two routes just manage the class_locks row.
//
// GET  /academic/class-locks?class_name=&term_id=&school_code=
router.get('/class-locks', requireRole('admin'), async (req, res) => {
  const { class_name, term_id, school_code } = req.query as Record<string, string>;
  if (typeof class_name !== 'string' || !class_name.trim() || class_name.trim().length > 100 || !term_id) {
    return res.status(400).json({ error: 'A valid class_name and term_id are required' });
  }
  const parsedTermId = Number(term_id);
  if (!Number.isSafeInteger(parsedTermId) || parsedTermId <= 0 || parsedTermId > 2_147_483_647) {
    return res.status(400).json({ error: 'A valid term_id is required' });
  }

  const user = req.user!;
  const schoolCode = user.school_code ?? (typeof school_code === 'string' ? school_code.trim() : '');
  if (!schoolCode) {
    return res.status(400).json({ error: 'school_code is required for global administrators' });
  }
  if (user.school_code && school_code !== undefined && school_code !== user.school_code) {
    return res.status(403).json({ error: "You can't view class locks outside your school" });
  }

  const termScopeError = await checkTermSchoolScope(schoolCode, parsedTermId);
  if (termScopeError) return res.status(termScopeError.status).json({ error: termScopeError.error });

  const { rows: classRows } = await query(
    'SELECT 1 FROM classes WHERE school_code=$1 AND name=$2',
    [schoolCode, class_name.trim()],
  );
  if (!classRows[0]) return res.status(400).json({ error: 'Unknown class for this school' });

  const { rows } = await query(
    `SELECT cl.*, u.full_name AS locked_by_name
     FROM class_locks cl LEFT JOIN users u ON u.id = cl.locked_by
     WHERE cl.school_code=$1 AND cl.class_name=$2 AND cl.term_id=$3`,
    [schoolCode, class_name.trim(), parsedTermId],
  );
  return res.json({ lock: rows[0] ?? null });
});

// PUT  /academic/class-locks   body: { class_name, term_id, school_code?, locked }
router.put('/class-locks', requireRole('admin'), async (req, res) => {
  const { class_name, term_id, school_code, locked } = req.body as {
    class_name?: string; term_id?: number; school_code?: string; locked?: boolean;
  };
  const parsedTermId = Number(term_id);
  if (typeof class_name !== 'string' || !class_name.trim() || class_name.trim().length > 100 ||
      !Number.isSafeInteger(parsedTermId) || parsedTermId <= 0 || parsedTermId > 2_147_483_647 ||
      typeof locked !== 'boolean') {
    return res.status(400).json({ error: 'A valid class_name, positive term_id, and locked (boolean) are required' });
  }
  const className = class_name.trim();
  const user = req.user!;
  let sc = user.school_code ?? (typeof school_code === 'string' ? school_code.trim() : '');
  if (!sc) return res.status(400).json({ error: 'school_code is required for global administrators' });
  if (user.school_code && school_code !== undefined && school_code !== user.school_code) {
    return res.status(403).json({ error: "You can't change class locks outside your school" });
  }

  const termScopeError = await checkTermSchoolScope(sc, parsedTermId);
  if (termScopeError) return res.status(termScopeError.status).json({ error: termScopeError.error });

  const { rows: classRows } = await query(
    'SELECT 1 FROM classes WHERE school_code=$1 AND name=$2',
    [sc, className],
  );
  if (!classRows[0]) return res.status(400).json({ error: 'Unknown class for this school' });

  if (locked) {
    const { rows } = await query(
      `INSERT INTO class_locks(school_code, class_name, term_id, locked_by)
       VALUES($1,$2,$3,$4)
       ON CONFLICT(school_code, class_name, term_id) DO NOTHING
       RETURNING *`,
      [sc, className, parsedTermId, user.id],
    );
    // Locking an already-locked class (re-tap, or someone else beat them to
    // it) is a no-op, not an error — just report whichever lock exists.
    const lock = rows[0] ?? (await query(
      'SELECT * FROM class_locks WHERE school_code=$1 AND class_name=$2 AND term_id=$3',
      [sc, className, parsedTermId],
    )).rows[0];
    if (rows[0]) {
      await audit(user, 'lock_class', 'class_lock', String(lock.id), `${className} — term ${parsedTermId}`);
    }
    return res.json({ lock });
  } else {
    const { rows } = await query(
      'DELETE FROM class_locks WHERE school_code=$1 AND class_name=$2 AND term_id=$3 RETURNING id',
      [sc, className, parsedTermId],
    );
    if (rows[0]) {
      await audit(user, 'unlock_class', 'class_lock', String(rows[0].id), `${className} — term ${parsedTermId}`);
    }
    return res.json({ lock: null });
  }
});

export default router;
