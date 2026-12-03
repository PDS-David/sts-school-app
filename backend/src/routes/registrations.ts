import { Router } from 'express';
import type { Request } from 'express';
import { query } from '../db/pool.js';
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

router.post('/:id/approve', async (req, res) => {
  const scope = registrationScope(req);
  if (!scope.ok) return res.status(scope.status).json({ error: scope.error });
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
