import { Router } from 'express';
import { query, withTransaction } from '../db/pool.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { SESSION_TERM_NAMES, isValidSessionTermName } from '../utils/terms.js';
import { audit, auditContextFromRequest, auditInTransaction } from '../utils/audit.js';
import { checkTermSchoolScope } from '../utils/scope.js';
import { accessibleClasses, hasApprovedAssignments, isClassTeacherFor, loadTeacherGrants, subjectScopeForClass } from '../utils/teacherAuthorization.js';
import { normalizeNextTermBegins, validateDaysOpenedValue } from '../utils/termSettings.js';

const router = Router();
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
  } else if (user.role === 'finance_admin' && requested) {
    sc = requested;
  }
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
  const { rows } = await query(
    'SELECT * FROM terms WHERE school_code=$1 AND is_current=TRUE LIMIT 1', [sc],
  );
  return res.json({ term: rows[0] ?? null });
});

router.post('/terms', requireRole('admin'), async (req, res) => {
  const { name, academic_year, school_code, start_date, end_date, days_opened, next_term_begins } = req.body ?? {};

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
  const daysOpenedError = validateDaysOpened(days_opened);
  if (daysOpenedError) return res.status(400).json({ error: daysOpenedError });
  const createNextTerm = next_term_begins === undefined
    ? { ok: true as const, value: null }
    : normalizeNextTermBegins(next_term_begins);
  if (!createNextTerm.ok) return res.status(400).json({ error: createNextTerm.error });

  const user = req.user!;
  const schoolCode = school_code.trim();
  if (user.school_code && user.school_code !== schoolCode) {
    return res.status(403).json({ error: "You can't create a term for another school" });
  }
  const academicYear = academic_year.trim();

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

    const { rows: currentTerms } = await client.query(
      'SELECT id FROM terms WHERE school_code=$1 AND is_current=TRUE LIMIT 1 FOR UPDATE',
      [schoolCode],
    );
    const makeCurrent = currentTerms.length === 0;
    const { rows } = await client.query(
      `INSERT INTO terms(name,academic_year,school_code,start_date,end_date,days_opened,next_term_begins,is_current)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [name, academicYear, schoolCode, start_date ?? null, end_date ?? null,
       days_opened ?? 0, createNextTerm.value, makeCurrent],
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

    if (is_current === false && term.is_current === true) {
      const { rows: otherCurrent } = await client.query(
        'SELECT id FROM terms WHERE school_code=$1 AND is_current=TRUE AND id<>$2 LIMIT 1',
        [term.school_code, termId],
      );
      if (!otherCurrent.length) {
        return { ok: false as const, status: 409, error: 'A school must always have a current academic term. Set another term as current first.' };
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
      [name, academic_year?.trim(), is_current, start_date, end_date, days_opened, nextTermValue, termId, nextTermProvided],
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

    // A teacher's subject catalogue is the ACTIVE curriculum union for their
    // approved classes, never the school's entire subject table. Subject-only
    // grants are applied per class/subject pair so a subject granted in one
    // class cannot leak into another class's curriculum.
    const scopedClasses = requestedClass ? [requestedClass] : classes;
    if (!scopedClasses.length) return res.json({ subjects: [] });
    const { rows: curriculumRows } = await query(
      `SELECT DISTINCT p.class_name AS curriculum_class_name, s.*
         FROM nerdc_curriculum_packages p
         JOIN subjects s ON s.school_code=p.school_code
                       AND lower(s.name)=lower(p.subject_name)
        WHERE p.school_code=$1 AND p.class_name=ANY($2::text[])
          AND p.status='ACTIVE'
        ORDER BY s.name, p.class_name`,
      [sc, scopedClasses],
    );
    const seenSubjectIds = new Set<number>();
    const subjects = curriculumRows
      .filter((subject: { id: number; curriculum_class_name: string }) => {
        const allowedForClass = grants.classTeacherClasses.includes(subject.curriculum_class_name) ||
          (grants.subjectGrants[subject.curriculum_class_name] ?? []).includes(Number(subject.id));
        if (!allowedForClass || seenSubjectIds.has(Number(subject.id))) return false;
        seenSubjectIds.add(Number(subject.id));
        return true;
      })
      .map(({ curriculum_class_name: _className, ...subject }: Record<string, unknown>) => subject);
    return res.json({ subjects });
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
  const subjectId = Number(req.params.id);
  if (!Number.isSafeInteger(subjectId) || subjectId <= 0 || subjectId > 2_147_483_647) {
    return res.status(404).json({ error: 'Subject not found' });
  }

  try {
    const result = await withTransaction(async client => {
      const { rows: subjects } = await client.query(
        'SELECT id FROM subjects WHERE id=$1 AND ($2::text IS NULL OR school_code=$2) FOR UPDATE',
        [subjectId, req.user!.school_code ?? null],
      );
      if (!subjects[0]) return { status: 404 as const };

      // These compatibility and audit tables have ON DELETE CASCADE foreign
      // keys. Check them explicitly so deleting a catalogue subject can never
      // erase teacher allocations or their approval/revocation history.
      const { rows: references } = await client.query(
        `SELECT
           EXISTS(SELECT 1 FROM teacher_assignments WHERE subject_id=$1) AS has_assignments,
           EXISTS(SELECT 1 FROM teacher_subjects WHERE subject_id=$1) AS has_teacher_subjects,
           EXISTS(SELECT 1 FROM teacher_class_subjects WHERE subject_id=$1) AS has_class_subjects`,
        [subjectId],
      );
      if (references[0]?.has_assignments || references[0]?.has_teacher_subjects || references[0]?.has_class_subjects) {
        return { status: 409 as const };
      }

      const { rows } = await client.query('DELETE FROM subjects WHERE id=$1 RETURNING id', [subjectId]);
      return rows[0] ? { status: 200 as const } : { status: 404 as const };
    });
    if (result.status === 404) return res.status(404).json({ error: 'Subject not found' });
    if (result.status === 409) {
      return res.status(409).json({
        error: 'This subject still has teacher allocations or approval history. Reassign or archive those records before deleting it.',
      });
    }
    return res.json({ ok: true });
  } catch (error: any) {
    // Curriculum and historical assessment tables also reference subjects.
    // Their constraints are intentionally restrictive; never cascade-delete
    // those records or leak a raw PostgreSQL constraint error.
    if (error?.code === '23503') {
      return res.status(409).json({
        error: 'This subject is still in use by curriculum or school records. Remove or migrate those references before deleting it.',
      });
    }
    throw error;
  }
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
router.get('/class-locks', async (req, res) => {
  const user = req.user!;
  if (user.role !== 'admin' && user.role !== 'teacher') {
    return res.status(403).json({ error: 'Only administrators and approved class teachers can view class locks.' });
  }
  const { class_name, term_id, school_code } = req.query as Record<string, string>;
  if (typeof class_name !== 'string' || !class_name.trim() || class_name.trim().length > 100 || !term_id) {
    return res.status(400).json({ error: 'A valid class_name and term_id are required' });
  }
  const parsedTermId = Number(term_id);
  if (!Number.isSafeInteger(parsedTermId) || parsedTermId <= 0 || parsedTermId > 2_147_483_647) {
    return res.status(400).json({ error: 'A valid term_id is required' });
  }

  const schoolCode = user.school_code ?? (typeof school_code === 'string' ? school_code.trim() : '');
  if (!schoolCode) {
    return res.status(400).json({ error: 'school_code is required for global administrators' });
  }
  if (user.school_code && school_code !== undefined && school_code !== user.school_code) {
    return res.status(403).json({ error: "You can't view class locks outside your school" });
  }

  // Authorize before checking whether the requested term or class exists. This
  // keeps unauthorized callers on a consistent 403 path and avoids scope leaks.
  if (user.role === 'teacher') {
    const grants = await loadTeacherGrants({ query }, user.id, schoolCode);
    if (!isClassTeacherFor(grants, class_name.trim())) {
      return res.status(403).json({ error: 'Only the approved class teacher can view this class lock.' });
    }
  } else if (user.role !== 'admin') {
    return res.status(403).json({ error: 'Only administrators and approved class teachers can view class locks.' });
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
router.put('/class-locks', async (req, res) => {
  const user = req.user!;
  if (user.role !== 'admin' && user.role !== 'teacher') {
    return res.status(403).json({ error: 'Only administrators and approved class teachers can change class locks.' });
  }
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
  let sc = user.school_code ?? (typeof school_code === 'string' ? school_code.trim() : '');
  if (!sc) return res.status(400).json({ error: 'school_code is required for global administrators' });
  if (user.school_code && school_code !== undefined && school_code !== user.school_code) {
    return res.status(403).json({ error: "You can't change class locks outside your school" });
  }

  // Authorize before checking whether the requested term or class exists.
  if (user.role === 'teacher') {
    const grants = await loadTeacherGrants({ query }, user.id, sc);
    if (!isClassTeacherFor(grants, className)) {
      return res.status(403).json({ error: 'Only the approved class teacher can change this class lock.' });
    }
  } else if (user.role !== 'admin') {
    return res.status(403).json({ error: 'Only administrators and approved class teachers can change class locks.' });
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
