import { Router } from 'express';
import type { Request } from 'express';
import { query, withTransaction } from '../db/pool.js';
import { auditContextFromRequest, auditInTransaction } from '../utils/audit.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { REVIEWABLE_ROLES, approveRegistration, rejectRegistration } from '../utils/registrationDecisions.js';

/**
 * Registration verification (DEF-009). Both Operations Admin and Finance Admin may verify public
 * registrations, but Finance Admin gets ONLY these three operations: it is deliberately not given
 * the Operations-only /admin router. Targets are limited to the roles that register publicly
 * (student, parent, teacher), so neither admin type can approve or reject an administrator account here.
 */
const router = Router();
router.use(requireAuth, requireRole('admin', 'finance_admin'));

type ScopeResult = { ok: true; schoolCode: string | null } | { ok: false; status: number; error: string };

/**
 * A school-bound administrator is pinned to their own school. Finance Admin and global
 * administrators have no school of their own: they may name one (x-school-code header or
 * school_code query) and otherwise see both schools.
 */
function registrationScope(req: Request): ScopeResult {
  const user = req.user!;
  const raw = req.header('x-school-code') ?? req.query.school_code;
  const requested = typeof raw === 'string' ? raw.trim() : '';
  if (raw !== undefined && typeof raw !== 'string') return { ok: false, status: 400, error: 'Invalid school_code' };
  if (user.school_code) {
    if (requested && requested !== user.school_code) {
      return { ok: false, status: 403, error: "You can't access another school's records" };
    }
    return { ok: true, schoolCode: user.school_code };
  }
  if (requested.length > 50) return { ok: false, status: 400, error: 'Invalid school_code' };
  return { ok: true, schoolCode: requested || null };
}

// Minimum fields needed to decide on a registration. No PIN, hash, token or email fields.
router.get('/pending', async (req, res) => {
  const scope = registrationScope(req);
  if (!scope.ok) return res.status(scope.status).json({ error: scope.error });
  const { rows } = await query(
    `SELECT u.id,u.username,u.full_name,u.role,u.school_code,u.phone,u.assigned_class,u.assigned_class_names,
            u.created_at,
            COALESCE((SELECT array_agg(ts.subject_id ORDER BY ts.subject_id) FROM teacher_subjects ts WHERE ts.user_id=u.id), '{}') AS assigned_subject_ids,
            COALESCE((SELECT json_agg(json_build_object('class_name', c.name, 'subject_id', tcs.subject_id) ORDER BY c.name, tcs.subject_id)
                        FROM teacher_class_subjects tcs JOIN classes c ON c.id=tcs.class_id WHERE tcs.user_id=u.id), '[]'::json) AS assigned_class_subjects,
            COALESCE((SELECT json_agg(json_build_object('class_name', c.name, 'role', ta.role, 'subject_id', ta.subject_id, 'subject_name', s.name, 'status', ta.status) ORDER BY c.name, s.name)
                        FROM teacher_assignments ta
                        JOIN classes c ON c.id=ta.class_id AND c.school_code=ta.school_code
                        LEFT JOIN subjects s ON s.id=ta.subject_id AND s.school_code=ta.school_code
                       WHERE ta.user_id=u.id AND ta.school_code=u.school_code AND ta.origin='self_registration'), '[]'::json) AS requested_teacher_assignments
       FROM users u
      WHERE u.pending_admin_review = TRUE AND u.is_active = TRUE
        AND u.role = ANY($1::text[]) AND ($2::text IS NULL OR u.school_code=$2)
      ORDER BY u.created_at, u.id`,
    [[...REVIEWABLE_ROLES], scope.schoolCode],
  );
  return res.json({ registrations: rows });
});

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
router.param('id', (_req, res, next, id) => {
  if (!UUID_RE.test(String(id))) return res.status(404).json({ error: 'User not found' });
  next();
});


/** School-scoped allocation catalogue for the administrator review screen. */
router.get('/teacher-allocation-options', async (req, res) => {
  const scope = registrationScope(req);
  if (!scope.ok) return res.status(scope.status).json({ error: scope.error });
  const schoolCode = typeof req.query.school_code === 'string' ? req.query.school_code.trim() : '';
  if (!schoolCode) return res.status(400).json({ error: 'school_code is required.' });
  if (scope.schoolCode && scope.schoolCode !== schoolCode) {
    return res.status(403).json({ error: "You can't allocate a teacher outside your school." });
  }
  const [{ rows: classes }, { rows: subjects }] = await Promise.all([
    query('SELECT id,name FROM classes WHERE school_code=$1 ORDER BY id', [schoolCode]),
    query('SELECT id,name FROM subjects WHERE school_code=$1 ORDER BY name', [schoolCode]),
  ]);
  return res.json({ classes, subjects });
});

/**
 * Replace a teacher's requested allocations with the administrator's actual
 * allocations and approve the registration atomically. Requests never become
 * permissions by themselves; only these explicit administrator-approved rows do.
 */
router.post('/:id/allocate', async (req, res) => {
  const scope = registrationScope(req);
  if (!scope.ok) return res.status(scope.status).json({ error: scope.error });
  const raw = req.body?.assignments;
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 500) {
    return res.status(400).json({ error: 'Provide at least one actual teacher assignment.' });
  }
  const assignments = raw.map((item: any) => ({
    class_id: item?.class_id,
    role: item?.role,
    subject_id: item?.subject_id ?? null,
  }));
  if (assignments.some((a: any) =>
    !Number.isSafeInteger(a.class_id) || a.class_id <= 0 ||
    !['class_teacher', 'subject_teacher'].includes(a.role) ||
    (a.role === 'class_teacher' && a.subject_id !== null) ||
    (a.role === 'subject_teacher' && (!Number.isSafeInteger(a.subject_id) || a.subject_id <= 0)))) {
    return res.status(400).json({ error: 'Each allocation must contain a valid class and exactly one teacher role; subject teachers also require a subject.' });
  }
  const roles = [...new Set(assignments.map((a: any) => a.role))];
  if (roles.length !== 1) return res.status(400).json({ error: 'A teacher account must be either a class teacher or a subject teacher, never both.' });
  const role = roles[0] as 'class_teacher' | 'subject_teacher';
  const keys = assignments.map((a: any) => `${a.class_id}:${a.subject_id ?? 'class'}`);
  if (new Set(keys).size !== keys.length) return res.status(400).json({ error: 'Duplicate teacher allocations are not allowed.' });

  const result = await withTransaction(async (client) => {
    const { rows: users } = await client.query(
      `SELECT id,role,school_code,pending_admin_review,is_active
         FROM users WHERE id=$1 AND ($2::text IS NULL OR school_code=$2) FOR UPDATE`,
      [req.params.id, scope.schoolCode],
    );
    const user = users[0];
    if (!user) return { status: 404 as const, error: 'Registration not found.' };
    if (user.role !== 'teacher') return { status: 409 as const, error: 'Only teacher registrations require teaching allocation.' };
    if (!user.pending_admin_review || !user.is_active) {
      return { status: 409 as const, error: 'This teacher registration is no longer awaiting approval.' };
    }
    if (!user.school_code) return { status: 409 as const, error: 'The teacher must belong to a school before allocation.' };

    const classIds = [...new Set(assignments.map((a: any) => a.class_id))];
    const { rows: validClasses } = await client.query(
      'SELECT id,name FROM classes WHERE school_code=$1 AND id=ANY($2::int[]) ORDER BY id FOR UPDATE',
      [user.school_code, classIds],
    );
    if (validClasses.length !== classIds.length) {
      return { status: 400 as const, error: 'Every allocated class must belong to the teacher\'s school.' };
    }
    if (role === 'class_teacher') {
      const classNames = validClasses.map((row: any) => row.name);
      const { rows: grantConflicts } = await client.query(
        `SELECT 1 FROM teacher_assignments
          WHERE school_code=$1 AND class_id=ANY($2::int[])
            AND role='class_teacher' AND status='approved' AND user_id<>$3
          LIMIT 1`,
        [user.school_code, classIds, user.id],
      );
      const { rows: legacyConflicts } = await client.query(
        `SELECT 1 FROM users
          WHERE role='teacher' AND school_code=$1 AND assigned_class=ANY($2::text[]) AND id<>$3
          LIMIT 1`,
        [user.school_code, classNames, user.id],
      );
      if (grantConflicts.length || legacyConflicts.length) {
        return { status: 409 as const, error: 'One or more selected classes already have a class teacher. Reassign or revoke the existing class teacher first.' };
      }
    }
    const subjectIds = [...new Set(assignments.filter((a: any) => a.role === 'subject_teacher').map((a: any) => a.subject_id))];
    if (role === 'subject_teacher') {
      const { rows: validSubjects } = await client.query(
        'SELECT id FROM subjects WHERE school_code=$1 AND id=ANY($2::int[])',
        [user.school_code, subjectIds],
      );
      if (!subjectIds.length || validSubjects.length !== subjectIds.length) {
        return { status: 400 as const, error: 'A subject teacher must receive at least one valid subject in the selected school.' };
      }
    }

    // Retain request history, but ensure none of the teacher's original
    // self-selected requests can become permissions during this approval.
    await client.query(
      `UPDATE teacher_assignments
          SET status='inactive',decided_by=$2,decided_at=clock_timestamp(),
              review_note='Superseded by explicit administrator allocation',updated_at=clock_timestamp()
        WHERE user_id=$1 AND school_code=$3 AND status IN ('pending','approved','review_required')`,
      [user.id, req.user!.id, user.school_code],
    );

    await client.query(
      `INSERT INTO teacher_assignments
         (user_id,school_code,class_id,role,subject_id,status,origin,decided_by,decided_at,legacy_ref)
       SELECT $1,$2,a.class_id,a.role,a.subject_id,'approved','admin',$3,clock_timestamp(),
              jsonb_build_object('source','administrator_registration_allocation','explicit_admin_approval',true,'approved_by',($3::uuid)::text)
         FROM jsonb_to_recordset($4::jsonb) AS a(class_id integer, role text, subject_id integer)`,
      [user.id, user.school_code, req.user!.id, JSON.stringify(assignments)],
    );

    const classNames = validClasses.sort((a: any, b: any) => classIds.indexOf(Number(a.id)) - classIds.indexOf(Number(b.id))).map((row: any) => row.name);
    const anchorClass = role === 'class_teacher' ? classNames[0] : null;
    const additionalClasses = role === 'class_teacher' ? classNames.slice(1) : classNames;
    await client.query(
      'UPDATE users SET assigned_class=$2,assigned_class_names=$3,pending_admin_review=FALSE WHERE id=$1',
      [user.id, anchorClass, additionalClasses],
    );

    await client.query('DELETE FROM teacher_subjects WHERE user_id=$1', [user.id]);
    for (const subjectId of subjectIds) {
      await client.query('INSERT INTO teacher_subjects(user_id,subject_id) VALUES($1,$2)', [user.id, subjectId]);
    }
    await client.query('DELETE FROM teacher_class_subjects WHERE user_id=$1', [user.id]);
    if (role === 'subject_teacher') {
      for (const assignment of assignments) {
        await client.query(
          `INSERT INTO teacher_class_subjects(user_id,class_id,subject_id,created_by)
           VALUES($1,$2,$3,$4)`,
          [user.id, assignment.class_id, assignment.subject_id, req.user!.id],
        );
      }
    }

    await auditInTransaction(
      client, req.user!, 'allocate_and_approve_teacher_registration', 'user', user.id,
      'administrator replaced requested teacher allocations with explicit approved assignments',
      auditContextFromRequest(req, {
        schoolCode: user.school_code,
        metadata: { target_user_id: user.id, role, assignments },
      }),
    );
    const { rows: approved } = await client.query(
      `SELECT ta.id,ta.class_id,c.name AS class_name,ta.role,ta.subject_id,s.name AS subject_name,ta.status
         FROM teacher_assignments ta
         JOIN classes c ON c.id=ta.class_id AND c.school_code=ta.school_code
         LEFT JOIN subjects s ON s.id=ta.subject_id AND s.school_code=ta.school_code
        WHERE ta.user_id=$1 AND ta.school_code=$2 AND ta.origin='admin' AND ta.status='approved'
          AND ta.legacy_ref->>'source'='administrator_registration_allocation'
        ORDER BY c.name,s.name`,
      [user.id, user.school_code],
    );
    return { status: 200 as const, assignments: approved };
  });
  if (result.status !== 200) return res.status(result.status).json({ error: result.error });
  return res.json({ ok: true, assignments: result.assignments });
});

router.post('/:id/approve', async (req, res) => {
  const scope = registrationScope(req);
  if (!scope.ok) return res.status(scope.status).json({ error: scope.error });
  const { rows: target } = await query('SELECT role FROM users WHERE id=$1 AND ($2::text IS NULL OR school_code=$2)', [req.params.id, scope.schoolCode]);
  if (target[0]?.role === 'teacher') return res.status(409).json({ error: 'Teacher registrations require an explicit administrator allocation. Use the allocate action.' });
  const r = await approveRegistration(req, req.params.id, { schoolCode: scope.schoolCode, roles: REVIEWABLE_ROLES });
  return res.status(r.status).json(r.body);
});

router.post('/:id/reject', async (req, res) => {
  const scope = registrationScope(req);
  if (!scope.ok) return res.status(scope.status).json({ error: scope.error });
  const r = await rejectRegistration(req, req.params.id, { schoolCode: scope.schoolCode, roles: REVIEWABLE_ROLES });
  return res.status(r.status).json(r.body);
});

export default router;
