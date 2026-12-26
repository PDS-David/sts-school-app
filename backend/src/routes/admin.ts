// Acceptance scope: teacher requests are not permissions; admin allocation is the authority source.
import { Router } from 'express';
import type { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { query, withTransaction } from '../db/pool.js';
import { requireAuth, requireRole, clearLearningAccessPolicyCache } from '../middleware/auth.js';
import { auditContextFromRequest, auditInTransaction, auditStrict, verifyAuditLogIntegrity, AuditPersistenceError } from '../utils/audit.js';
import { sendAdminLogEmail } from '../utils/email.js';
import * as XLSX from 'xlsx';
import { generateTempPassword, generateNumericPin } from '../utils/password.js';
import { PIN_HASH_VERSION, PinConfigError, checkPin, generateTemporaryPin, hashPin } from '../utils/pin.js';
import { revokeUserSessions } from '../utils/authSessions.js';
import { accountKeyFor } from '../utils/usernames.js';
import { classUsernameFromName } from '../utils/usernamePolicy.js';
import { clearAccountThrottle } from '../utils/loginThrottle.js';
import { getBackupStatus, runBackup, BackupConfigError } from '../utils/backup.js';
import { assertTeacherReadyForApproval, normalizeTeacherSubjectIds, synchronizeAdminTeacherAssignments, TeacherAssignmentValidationError, validateTeacherAssignments } from '../utils/teacherAssignments.js';
import type { AuthUser } from '../types/index.js';
import { approveRegistration, rejectRegistration } from '../utils/registrationDecisions.js';
import { resolveLearningAccessPolicy } from '../utils/learningAccessPolicy.js';
import { getStudentTermCompleteness, summarizeSessionCompleteness } from '../services/reportCompleteness.js';
import { termRank } from '../utils/terms.js';
import { sanitizeConsolidatedReportHtml } from '../utils/consolidatedReportHtml.js';

const router = Router();
router.use(requireAuth, requireRole('admin'));

class TeacherAssignmentConflictError extends Error {
  constructor(message: string) { super(message); this.name = 'TeacherAssignmentConflictError'; }
}

type AdminSchoolScope =
  | { ok: true; schoolCode: string | null }
  | { ok: false; status: 400 | 403; error: string };

// A school-bound administrator is never allowed to widen their tenant by
// supplying a query/body school_code. A global administrator (school_code NULL)
// retains the existing cross-school behavior and may optionally narrow reads.
function requireGlobalAdmin(req: Request, res: Response, next: NextFunction) {
  if (req.user?.school_code && req.user?.can_manage_all_schools !== true) {
    return res.status(403).json({ error: 'Only a global administrator can access this operation' });
  }
  next();
}

/**
 * A true global administrator (can_manage_all_schools) may create and manage
 * school-less finance_admin accounts. This must NOT be inferred from
 * req.user.school_code: for a global admin that field carries the school
 * currently selected in the switcher, which is never NULL on school-scoped routes.
 */
function canManageFinanceAdmins(user: AuthUser): boolean {
  return user.role === 'admin' && user.can_manage_all_schools === true;
}

function resolveAdminSchoolScope(
  user: AuthUser,
  requested: unknown,
): AdminSchoolScope {
  if (user.can_manage_all_schools === true && !user.school_code && (requested === undefined || requested === null || requested === '')) return { ok: false, status: 400, error: 'Select a school before accessing school records.' };
  if (user.school_code) {
    if (requested !== undefined && requested !== null && requested !== '' &&
        (typeof requested !== 'string' || requested.trim() !== user.school_code)) {
      return { ok: false, status: 403, error: "You can't access another school's records" };
    }
    return { ok: true, schoolCode: user.school_code };
  }
  if (requested === undefined || requested === null || requested === '') {
    return { ok: true, schoolCode: null };
  }
  if (typeof requested !== 'string' || !requested.trim() || requested.trim().length > 50) {
    return { ok: false, status: 400, error: 'Invalid school_code' };
  }
  return { ok: true, schoolCode: requested.trim() };
}

// ══════════════════════════════════════════
// GLOBAL ONLINE-LEARNING ACCESS POLICY
// ══════════════════════════════════════════
// This is deliberately global-admin-only: the existing free-launch and
// term/sequence gates are deployment-wide, not per-school subscription plans.
router.get('/learning-access-settings', requireGlobalAdmin, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT free_launch_mode, term_pin_enforced, curriculum_sequence_enforced,
              updated_at, updated_by
         FROM public.learning_access_settings WHERE id=1`,
    );
    if (!rows[0]) return res.status(503).json({ error: 'Learning access settings are not initialized. Apply migration 0008 first.' });
    return res.json({
      settings: rows[0],
      effective: resolveLearningAccessPolicy(rows[0]),
    });
  } catch (error: any) {
    if (error?.code === '42P01') return res.status(503).json({ error: 'Learning access settings are not installed. Apply migration 0008 first.' });
    throw error;
  }
});

router.put('/learning-access-settings', requireGlobalAdmin, async (req, res) => {
  const body = req.body ?? {};
  const keys = ['free_launch_mode', 'term_pin_enforced', 'curriculum_sequence_enforced'];
  if (keys.some(key => typeof body[key] !== 'boolean') ||
      Object.keys(body).some(key => !keys.includes(key))) {
    return res.status(400).json({
      error: 'Provide exactly three boolean settings: free_launch_mode, term_pin_enforced and curriculum_sequence_enforced.',
    });
  }

  try {
    const settings = await withTransaction(async client => {
    const { rows } = await client.query(
      `UPDATE public.learning_access_settings
          SET free_launch_mode=$1,
              term_pin_enforced=$2,
              curriculum_sequence_enforced=$3,
              updated_by=$4,
              updated_at=now()
        WHERE id=1
        RETURNING free_launch_mode, term_pin_enforced, curriculum_sequence_enforced,
                  updated_at, updated_by`,
      [body.free_launch_mode, body.term_pin_enforced, body.curriculum_sequence_enforced, req.user!.id],
    );
    if (!rows[0]) throw new Error('Global learning access settings row is missing; apply migration 0008.');
    await auditInTransaction(
      client, req.user!, 'update_learning_access_settings', 'learning_access_settings', 'global',
      'Global online-learning access policy updated',
      auditContextFromRequest(req, {
        metadata: {
          free_launch_mode: body.free_launch_mode,
          term_access_required: body.term_pin_enforced,
          sequence_gate_enabled: body.curriculum_sequence_enforced,
        },
      }),
    );
    return rows[0];
  });

    clearLearningAccessPolicyCache();
    return res.json({ settings, effective: resolveLearningAccessPolicy(settings) });
  } catch (error: any) {
    if (error?.code === '42P01') return res.status(503).json({ error: 'Learning access settings are not installed. Apply migration 0008 first.' });
    throw error;
  }
});

// ══════════════════════════════════════════
// USER MANAGEMENT
// ══════════════════════════════════════════
router.get('/users', async (req, res) => {
  const { school_code, role } = req.query as Record<string, string>;
  const scope = resolveAdminSchoolScope(req.user!, school_code);
  if (!scope.ok) return res.status(scope.status).json({ error: scope.error });
  let sql = `SELECT u.id,u.username,u.full_name,u.role,u.school_code,u.assigned_class,u.assigned_class_names,
                    u.is_active,u.must_change_pw,u.access_expires_at,u.created_at,u.revocation_reason,
                    u.phone,u.email,
                    (u.password_hash IS NULL) AS pending_activation,
                    u.pending_admin_review,
                    COALESCE(array_agg(DISTINCT ts.subject_id) FILTER (WHERE ts.subject_id IS NOT NULL), '{}') AS assigned_subject_ids,
                    COALESCE(jsonb_agg(DISTINCT jsonb_build_object('class_name', tcs_class.name, 'subject_id', tcs.subject_id, 'school_code', tcs_class.school_code))
                      FILTER (WHERE tcs.user_id IS NOT NULL), '[]'::jsonb) AS assigned_class_subjects,
                    (SELECT COALESCE(jsonb_agg(jsonb_build_object(
                       'id',ta.id,'class_name',ac.name,'role',ta.role,'subject_id',ta.subject_id,'status',ta.status,'review_note',ta.review_note
                     ) ORDER BY ac.name,ta.role,ta.subject_id), '[]'::jsonb)
                     FROM teacher_assignments ta JOIN classes ac ON ac.id=ta.class_id
                     WHERE ta.user_id=u.id AND ta.school_code=u.school_code) AS teacher_assignments
             FROM users u
             LEFT JOIN teacher_subjects ts ON ts.user_id = u.id
             LEFT JOIN teacher_class_subjects tcs ON tcs.user_id = u.id
             LEFT JOIN classes tcs_class ON tcs_class.id = tcs.class_id
             WHERE 1=1`;
  const params: unknown[] = [];
  if (scope.schoolCode) {
    // Finance admins belong to no school, so a global admin must still see them
    // whichever school is selected in the switcher.
    params.push(scope.schoolCode); const schoolParam = params.length;
    params.push(canManageFinanceAdmins(req.user!)); const financeParam = params.length;
    sql += ` AND (u.school_code=$${schoolParam} OR ($${financeParam}::boolean AND u.role='finance_admin'))`;
  }
  if (role)             { params.push(role);              sql += ` AND u.role=$${params.length}`; }
  sql += ' GROUP BY u.id ORDER BY u.role,u.full_name';
  const { rows } = await query(sql, params);
  return res.json({ users: rows });
});

// ── GET /admin/students-without-login  (helper for the "link login" picker) ──
router.get('/students-without-login', async (req, res) => {
  const { school_code, class_name } = req.query as Record<string, string>;
  const scope = resolveAdminSchoolScope(req.user!, school_code);
  if (!scope.ok) return res.status(scope.status).json({ error: scope.error });
  let sql = `SELECT id, full_name, class_name, school_code, admission_number
             FROM students WHERE user_id IS NULL`;
  const params: unknown[] = [];
  if (scope.schoolCode) { params.push(scope.schoolCode); sql += ` AND school_code=$${params.length}`; }
  if (class_name)       { params.push(class_name);        sql += ` AND class_name=$${params.length}`; }
  sql += ' ORDER BY full_name';
  const { rows } = await query(sql, params);
  return res.json({ students: rows });
});

// ── GET /admin/student-logins-without-link  (reverse of the above: student
//    accounts in Users that aren't yet attached to a students row) ──────────
router.get('/student-logins-without-link', async (req, res) => {
  const { school_code } = req.query as Record<string, string>;
  const scope = resolveAdminSchoolScope(req.user!, school_code);
  if (!scope.ok) return res.status(scope.status).json({ error: scope.error });
  let sql = `SELECT id, username, full_name, school_code FROM users
             WHERE role='student' AND NOT EXISTS (SELECT 1 FROM students st WHERE st.user_id = users.id)`;
  const params: unknown[] = [];
  if (scope.schoolCode) { params.push(scope.schoolCode); sql += ` AND school_code=$${params.length}`; }
  sql += ' ORDER BY full_name';
  const { rows } = await query(sql, params);
  return res.json({ users: rows });
});

// ── GET /admin/parent-logins  (for the "link parent" picker — any parent can
//    be linked to several children, so no "unlinked" filtering here) ────────
router.get('/parent-logins', async (req, res) => {
  const { school_code } = req.query as Record<string, string>;
  const scope = resolveAdminSchoolScope(req.user!, school_code);
  if (!scope.ok) return res.status(scope.status).json({ error: scope.error });
  let sql = `SELECT id, username, full_name, phone FROM users WHERE role='parent'`;
  const params: unknown[] = [];
  if (scope.schoolCode) { params.push(scope.schoolCode); sql += ` AND school_code=$${params.length}`; }
  sql += ' ORDER BY full_name';
  const { rows } = await query(sql, params);
  return res.json({ users: rows });
});

// Class teachers get a hard-coded, deterministic username derived from
// their assigned class — not admin-typed — per explicit school-owner
// request: e.g. 'PRY 1' -> 'pry1', 'JSS 1' -> 'jss1', 'Pre-Nursery' ->
// 'prenursery'. Lowercases and strips everything but letters/digits, so
// spacing/hyphen differences in how a class name is written never produce
// two different usernames for the same class. Deliberately scoped to
// class teachers only (role==='teacher' with a non-empty assigned_class)
// — a subject-only teacher (no assigned_class) still gets an
// admin-chosen username, same as every non-teacher role.
// The derivation itself lives in utils/usernamePolicy.ts so the self-registration
// reserved-name list and this endpoint can never disagree about it.
const classTeacherUsername = classUsernameFromName;

// Empty or whitespace-only text means "no value" for these optional columns.
// `?? null` alone does not catch it (an empty string is not null/undefined), and
// users.school_code references schools(code), so '' is never a meaningful value.
// Non-empty values are returned untouched (not trimmed).
function blankToNull<T>(v: T): T | null {
  if (v === undefined || v === null) return null;
  if (typeof v === 'string' && v.trim() === '') return null;
  return v;
}

/** Date-only admin expiries are inclusive through that UTC calendar day. */
function normalizeAccessExpiry(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw new TeacherAssignmentValidationError('Access expiry must be an ISO date or timestamp.');
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (dateOnly) {
    const year = Number(dateOnly[1]);
    const month = Number(dateOnly[2]);
    const day = Number(dateOnly[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
      throw new TeacherAssignmentValidationError('Access expiry must be a valid calendar date.');
    }
    return new Date(Date.UTC(year, month - 1, day + 1)).toISOString();
  }
  const timestamp = new Date(value);
  if (Number.isNaN(timestamp.getTime())) throw new TeacherAssignmentValidationError('Access expiry must be a valid ISO date or timestamp.');
  return timestamp.toISOString();
}

/** Teacher PINs are exactly six numeric digits. */
export const TEACHER_PIN_FORMAT_MESSAGE = 'Teacher PIN must be exactly six digits (numbers only).';

router.post('/users', async (req, res) => {
  const { username, full_name, role, school_code, assigned_class, assigned_class_names, assigned_subject_ids, assigned_class_subjects, phone, email, access_expires_at, initial_password } = req.body ?? {};
  const isFinanceAdminRole = role === 'finance_admin';
  if (isFinanceAdminRole && !canManageFinanceAdmins(req.user!)) {
    return res.status(403).json({ error: 'Only a global administrator can create a finance administrator' });
  }
  // A finance administrator belongs to no school: ignore the school selected in
  // the switcher (and any school_code in the body) and store NULL.
  const scope = isFinanceAdminRole
    ? { ok: true as const, schoolCode: null as string | null }
    : resolveAdminSchoolScope(req.user!, school_code);
  if (!scope.ok) return res.status(scope.status).json({ error: scope.error });
  const schoolCodeN = scope.schoolCode;
  const assignedClassN = blankToNull(assigned_class);
  const phoneN = blankToNull(phone);
  const emailN = blankToNull(email);

  // Class teacher: username is hard-coded from the class, ignoring
  // whatever (if anything) was typed into the Username field — see
  // classTeacherUsername() above. Subject-only teacher (no assigned_class)
  // and every non-teacher role: username comes from the admin as before.
  const isClassTeacher = role === 'teacher' && !!assigned_class;
  const uname = isClassTeacher
    ? classTeacherUsername(String(assigned_class))
    : String(username).trim().toLowerCase();

  const exists = role === 'teacher'
    ? await query('SELECT id FROM users WHERE role=\'teacher\' AND school_code=$1 AND lower(username)=lower($2)', [schoolCodeN, uname])
    : await query('SELECT id FROM users WHERE lower(username)=lower($1)', [uname]);
  if (exists.rows.length) {
    return res.status(409).json({
      error: isClassTeacher
        ? `"${assigned_class}" already has a class teacher account (username "${uname}"). Edit or delete the existing account before creating another for this class.`
        : 'Username taken',
    });
  }

  // access_expires_at only makes sense for teacher/parent credentials the admin
  // is handing out for a limited time. Admin accounts never expire this way.
  let expiresAt: string | null = null;
  if (role === 'teacher' || role === 'parent') {
    try { expiresAt = normalizeAccessExpiry(access_expires_at); }
    catch (error: any) { return res.status(400).json({ error: error.message }); }
  }

  // Teacher accounts: admin sets the initial six-digit PIN.
  // rather than self-activating via a one-time code. Deliberately scoped to
  // 'teacher' only; every other role still goes through the Task C
  // activation-code flow below unchanged.
  if (role === 'teacher') {
    // Administrator-issued six-digit teacher PIN, stored using the shared PIN hash.
    const teacherPinCheck = checkPin(initial_password);
    if (!teacherPinCheck.ok) {
      return res.status(400).json({ error: teacherPinCheck.message, code: 'TEACHER_PIN_SIX_DIGITS_REQUIRED' });
    }

    let subjectIds: number[];
    try {
      subjectIds = normalizeTeacherSubjectIds(assigned_subject_ids);
    } catch (error) {
      if (error instanceof TeacherAssignmentValidationError) {
        return res.status(400).json({ error: error.message });
      }
      throw error;
    }

    const rawClassNames = Array.isArray(assigned_class_names)
      ? assigned_class_names.map((v: unknown) => typeof v === 'string' ? v.trim() : '')
      : [];
    if (assigned_class_names !== undefined &&
        (!Array.isArray(assigned_class_names) ||
         rawClassNames.some(name => !name) ||
         new Set(rawClassNames).size !== rawClassNames.length)) {
      return res.status(400).json({ error: 'assigned_class_names must be an array of unique class names.' });
    }
    const classNames = rawClassNames.filter(name => name !== assignedClassN);
    const classSubjectGrants = Array.isArray(assigned_class_subjects) ? assigned_class_subjects : [];
    if (!Array.isArray(classSubjectGrants) || classSubjectGrants.some((grant: any) =>
      !grant || typeof grant.class_name !== 'string' || !grant.class_name.trim() ||
      !Number.isSafeInteger(grant.subject_id) || grant.subject_id <= 0 ||
      !classNames.includes(grant.class_name.trim()) || !subjectIds.includes(grant.subject_id)) ||
      new Set(classSubjectGrants.map((grant: any) => `${grant.class_name.trim()}:${grant.subject_id}`)).size !== classSubjectGrants.length) {
      return res.status(400).json({ error: 'assigned_class_subjects must contain unique valid class/subject assignments within the selected classes and subjects.' });
    }
    if (!assignedClassN && (!classSubjectGrants.length || !subjectIds.length)) {
      return res.status(400).json({ error: 'A subject teacher must have explicit class/subject pairs, at least one assigned class and one assigned subject.' });
    }

    let hash: string;
    try {
      hash = await hashPin(initial_password);
    } catch (error) {
      if (error instanceof PinConfigError) {
        return res.status(503).json({ error: 'PIN service is not configured. Contact the system administrator.' });
      }
      throw error;
    }
    let createdUser;
    try {
      createdUser = await withTransaction(async (client) => {
        await validateTeacherAssignments(client, schoolCodeN, assignedClassN, subjectIds);
        if (classNames.length) {
          const { rows: classRows } = await client.query('SELECT name FROM classes WHERE school_code=$1 AND name=ANY($2::text[])', [schoolCodeN, classNames]);
          if (classRows.length !== classNames.length) throw new TeacherAssignmentValidationError('Every additional or subject-teacher class must belong to the selected school.');
        }
        if (isClassTeacher) {
          // Primary and additional classes all receive class-teacher authority.
          // Lock their canonical rows in deterministic order before checking
          // both modern grants and legacy primary-class ownership.
          const classesToAssign = [assignedClassN!, ...classNames];
          const { rows: lockedClasses } = await client.query(
            'SELECT id FROM classes WHERE school_code=$1 AND name=ANY($2::text[]) ORDER BY id FOR UPDATE',
            [schoolCodeN, classesToAssign],
          );
          if (lockedClasses.length !== classesToAssign.length) {
            throw new TeacherAssignmentValidationError('Every selected class must belong to the selected school.');
          }
          const classIds = lockedClasses.map((row: any) => row.id);
          const { rows: grantConflicts } = await client.query(
            `SELECT 1 FROM teacher_assignments
              WHERE school_code=$1 AND class_id=ANY($2::int[])
                AND role='class_teacher' AND status='approved' LIMIT 1`,
            [schoolCodeN, classIds],
          );
          const { rows: legacyConflicts } = await client.query(
            `SELECT 1 FROM users
              WHERE role='teacher' AND school_code=$1
                AND assigned_class=ANY($2::text[]) LIMIT 1`,
            [schoolCodeN, classesToAssign],
          );
          if (grantConflicts.length || legacyConflicts.length) {
            throw new TeacherAssignmentConflictError('One or more selected classes already have a class teacher. Edit the existing class teacher assignment instead.');
          }
        }
        const { rows } = await client.query(
          `INSERT INTO users(username,password_hash,pin_hash_version,pin_set_at,role,full_name,school_code,assigned_class,assigned_class_names,
             phone,email,must_change_pw,must_set_pin,access_expires_at,activation_code)
           VALUES($1,$2,$10,clock_timestamp(),'teacher',$3,$4,$5,$6,$7,$8,FALSE,FALSE,$9,NULL) RETURNING id,username,role,school_code,access_expires_at`,
          [uname, hash, full_name, schoolCodeN, assignedClassN, classNames, phoneN, emailN, expiresAt, PIN_HASH_VERSION],
        );
        for (const sid of subjectIds) {
          await client.query(
            'INSERT INTO teacher_subjects(user_id, subject_id) VALUES($1,$2)',
            [rows[0].id, sid],
          );
        }
        for (const grant of classSubjectGrants) {
          await client.query(
            `INSERT INTO teacher_class_subjects(user_id,class_id,subject_id,created_by)
             SELECT $1,c.id,$3,$4 FROM classes c
             WHERE c.school_code=$2 AND c.name=$5`,
            [rows[0].id, schoolCodeN, grant.subject_id, req.user!.id, grant.class_name.trim()],
          );
        }
        await synchronizeAdminTeacherAssignments(client, rows[0].id, req.user!.id);
        await auditInTransaction(
          client, req.user!, 'add_user', 'user', rows[0].id,
          'teacher account created with administrator-issued six-digit PIN',
          auditContextFromRequest(req, { schoolCode: schoolCodeN, metadata: { target_user_id: rows[0].id, assigned_subject_count: subjectIds.length } }),
        );
        return rows[0];
      });
    } catch (error) {
      if (error instanceof TeacherAssignmentConflictError) {
        return res.status(409).json({ error: error.message });
      }
      if (error instanceof TeacherAssignmentValidationError) {
        return res.status(400).json({ error: error.message });
      }
      throw error;
    }

    return res.status(201).json({ user: createdUser });
  }

  // Task C: admin no longer generates a temp password to hand out — the
  // account is created with no password at all (password_hash NULL, a
  // deliberate pending-activation state — see schema.sql) plus a short
  // one-time activation code the account owner uses to set their own
  // password via POST /auth/activate. Applies to every non-teacher role;
  // accounts created before this under the old temp-password flow are
  // untouched.
  const activationCode = generateNumericPin();
  const createdUser = await withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO users(username,password_hash,role,full_name,school_code,assigned_class,
         phone,email,must_change_pw,access_expires_at,activation_code)
       VALUES($1,NULL,$2,$3,$4,$5,$6,$7,FALSE,$8,$9) RETURNING id,username,role,school_code,access_expires_at`,
      [uname, role, full_name, schoolCodeN,
       assignedClassN, phoneN, emailN, expiresAt, activationCode],
    );
    await auditInTransaction(
      client, req.user!, 'add_user', 'user', rows[0].id,
      role + ' account created pending activation',
      auditContextFromRequest(req, { schoolCode: schoolCodeN, metadata: { target_user_id: rows[0].id, target_role: role } }),
    );
    return rows[0];
  });
  return res.status(201).json({ user: { ...createdUser, activation_code: activationCode } });
});

// ── POST /admin/users/:id/reissue-activation-code — lost/expired code ───────
// Only valid for an account still pending activation (password_hash IS
// NULL) — an already-activated account has no activation step left to
// re-issue. Also clears any lockout from prior failed attempts, same as
// re-issuing a class code does for class_access_codes.
router.post('/users/:id/reissue-activation-code', async (req, res) => {
  const result = await withTransaction(async (client) => {
    const { rows: existing } = await client.query(
      `SELECT id, password_hash, school_code FROM users
        WHERE id=$1 AND ($2::text IS NULL OR school_code=$2 OR ($3::boolean AND role='finance_admin')) FOR UPDATE`,
      [req.params.id, req.user!.school_code ?? null, canManageFinanceAdmins(req.user!)],
    );
    if (!existing[0]) return { status: 404 as const };
    if (existing[0].password_hash) return { status: 400 as const };
    const activationCode = generateNumericPin();
    const { rows: updated } = await client.query(
      `UPDATE users SET activation_code=$1, activation_fail_count=0, activation_locked_until=NULL
        WHERE id=$2 AND ($3::text IS NULL OR school_code=$3 OR ($4::boolean AND role='finance_admin')) RETURNING id, school_code`,
      [activationCode, req.params.id, req.user!.school_code ?? null, canManageFinanceAdmins(req.user!)],
    );
    if (!updated[0]) return { status: 404 as const };
    await auditInTransaction(
      client, req.user!, 'reissue_activation_code', 'user', req.params.id,
      'pending account activation code reissued',
      auditContextFromRequest(req, { schoolCode: updated[0].school_code, metadata: { target_user_id: req.params.id } }),
    );
    return { status: 200 as const, activationCode };
  });
  if (result.status === 404) return res.status(404).json({ error: 'User not found' });
  if (result.status === 400) {
    return res.status(400).json({ error: 'This account has already been activated — there is no activation code to reissue.' });
  }
  return res.json({ activation_code: result.activationCode });
});

router.put('/users/:id', async (req, res) => {
  const { full_name, role, school_code, assigned_class, assigned_class_names, assigned_subject_ids, assigned_class_subjects, is_active, phone, email, access_expires_at, clear_expiry, revocation_reason } = req.body ?? {};
  const hasSchoolCode = school_code !== undefined;
  const hasPhone = phone !== undefined;
  const hasEmail = email !== undefined;
  if (hasSchoolCode && school_code !== null && typeof school_code !== 'string') {
    return res.status(400).json({ error: 'school_code must be a string or null.' });
  }
  const schoolCodeN = blankToNull(typeof school_code === 'string' ? school_code.trim() : school_code);
  const assignedClassN = blankToNull(assigned_class);
  if (phone !== undefined && phone !== null && typeof phone !== 'string') {
    return res.status(400).json({ error: 'phone must be a string or null.' });
  }
  const phoneN = blankToNull(typeof phone === 'string' ? phone.trim() : phone);
  if (phoneN !== null && (typeof phoneN !== 'string' || phoneN.replace(/\D/g, '').length < 10 || phoneN.replace(/\D/g, '').length > 15)) {
    return res.status(400).json({ error: 'Phone number must contain 10 to 15 digits, or be explicitly cleared.' });
  }
  if (email !== undefined && email !== null && typeof email !== 'string') {
    return res.status(400).json({ error: 'email must be a string or null.' });
  }
  const emailN = blankToNull(typeof email === 'string' ? email.trim() : email);
  if (emailN !== null && (typeof emailN !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailN))) {
    return res.status(400).json({ error: 'A valid email address is required, or explicitly clear the field.' });
  }
  const reactivating = is_active === true;
  const hasSubjectIds = assigned_subject_ids !== undefined;
  const hasClassNames = assigned_class_names !== undefined;
  const hasClassSubjectGrants = assigned_class_subjects !== undefined;
  // A PRESENT assigned_class (null or '') is an explicit request to clear a
  // teacher's primary class; an OMITTED one leaves it untouched.
  const hasAssignedClass = assigned_class !== undefined;
  if (req.user!.school_code && school_code != null && school_code !== '' &&
      (typeof school_code !== 'string' || school_code.trim() !== req.user!.school_code)) {
    return res.status(403).json({ error: "You can't move an account outside your school" });
  }

  let result: { user: any | null; forbidden?: boolean; conflict?: string };
  try {
    result = await withTransaction(async (client) => {
      const { rows: currentRows } = await client.query(
        `SELECT username,role,school_code,assigned_class,assigned_class_names,is_active,pending_admin_review,revocation_reason,access_expires_at FROM users
          WHERE id=$1 AND ($2::text IS NULL OR school_code=$2 OR ($3::boolean AND role='finance_admin')) FOR UPDATE`,
        [req.params.id, req.user!.school_code ?? null, canManageFinanceAdmins(req.user!)],
      );
      if (!currentRows[0]) return { user: null };

      const current = currentRows[0];
      const expiredAtReactivation = current.access_expires_at != null &&
        new Date(current.access_expires_at).getTime() <= Date.now();
      const shouldClearExpiry = !!clear_expiry || (reactivating && expiredAtReactivation);
      if (reactivating && current.role === 'teacher' && current.pending_admin_review && !current.is_active && current.revocation_reason) {
        return { user: null, conflict: 'Rejected teacher registrations must be restored to review, not reactivated as ordinary accounts.' };
      }
      const nextRole = role ?? current.role;
      if (hasSchoolCode && schoolCodeN === null && current.school_code !== null && nextRole !== 'finance_admin') {
        throw new TeacherAssignmentValidationError('A school assignment cannot be cleared for this role. Select a valid school instead.');
      }
      if (hasSchoolCode && schoolCodeN !== null) {
        const { rows: validSchools } = await client.query('SELECT code FROM schools WHERE code=$1', [schoolCodeN]);
        if (!validSchools.length) {
          throw new TeacherAssignmentValidationError('The selected school_code does not identify an existing school.');
        }
      }
      const nextSchool = nextRole === 'finance_admin'
        ? null
        : (hasSchoolCode ? schoolCodeN : current.school_code);
      const teacherClassExplicit = nextRole === 'teacher' && hasAssignedClass;
      const nextClass = (nextRole === 'admin' || nextRole === 'finance_admin')
        ? null
        : teacherClassExplicit
          ? assignedClassN
          : (assignedClassN ?? current.assigned_class);
      // Class teacher <-> subject teacher. The two roles carry different
      // authority, so nothing that belonged to the old role may be inherited.
      const convertedType = current.role === 'teacher' && nextRole === 'teacher' &&
        Boolean(current.assigned_class) !== Boolean(nextClass);
      const nextUsername = current.role === 'teacher' && nextRole === 'teacher' &&
        nextClass && nextClass !== current.assigned_class
          ? classTeacherUsername(nextClass)
          : null;
      if (nextUsername) {
        const { rows: usernameConflicts } = await client.query(
          'SELECT 1 FROM users WHERE lower(btrim(username))=lower(btrim($1)) AND id<>$2 LIMIT 1',
          [nextUsername, req.params.id],
        );
        if (usernameConflicts.length) {
          throw new TeacherAssignmentConflictError('The class-derived username is already in use. Resolve that account conflict before reassigning this class teacher.');
        }
      }

      if (req.user!.school_code) {
        const financeAllowed = canManageFinanceAdmins(req.user!);
        if (nextRole === 'finance_admin' ? !financeAllowed : nextSchool !== req.user!.school_code) {
          return { user: null, forbidden: true };
        }
      }

      let nextSubjectIds: number[] = [];
      let nextClassNames: string[] = [];
      let nextClassSubjectGrants: Array<{ class_name: string; subject_id: number }> = [];
      if (nextRole === 'teacher') {
        if (hasClassNames) {
          if (!Array.isArray(assigned_class_names) || assigned_class_names.some((v: unknown) => typeof v !== 'string' || !v.trim())) {
            throw new TeacherAssignmentValidationError('assigned_class_names must be an array of class names.');
          }
          nextClassNames = [...new Set(assigned_class_names.map((v: string) => v.trim()))].filter(name => name !== nextClass);
          const { rows: classRows } = await client.query('SELECT name FROM classes WHERE school_code=$1 AND name=ANY($2::text[])', [nextSchool, nextClassNames]);
          if (classRows.length !== nextClassNames.length) throw new TeacherAssignmentValidationError('Every additional or subject-teacher class must belong to the selected school.');
        } else {
          // On conversion, classes owned in the previous role are not carried over.
          nextClassNames = convertedType ? [] : (current.assigned_class_names ?? []);
        }
        if (hasSubjectIds) {
          nextSubjectIds = normalizeTeacherSubjectIds(assigned_subject_ids);
        } else if (convertedType) {
          nextSubjectIds = [];
        } else {
          const { rows: existingSubjects } = await client.query(
            'SELECT subject_id FROM teacher_subjects WHERE user_id=$1 ORDER BY subject_id',
            [req.params.id],
          );
          nextSubjectIds = existingSubjects.map((row) => Number(row.subject_id));
        }
        await validateTeacherAssignments(client, nextSchool, nextClass, nextSubjectIds);
        if (hasClassSubjectGrants) {
          if (!Array.isArray(assigned_class_subjects) || assigned_class_subjects.some((grant: any) =>
            !grant || typeof grant.class_name !== 'string' || !grant.class_name.trim() ||
            !Number.isSafeInteger(grant.subject_id) || grant.subject_id <= 0 ||
            !nextClassNames.includes(grant.class_name.trim()) || !nextSubjectIds.includes(grant.subject_id)) ||
            new Set(assigned_class_subjects.map((grant: any) => `${grant.class_name.trim()}:${grant.subject_id}`)).size !== assigned_class_subjects.length) {
            throw new TeacherAssignmentValidationError('assigned_class_subjects must contain unique valid class/subject assignments within the selected classes and subjects.');
          }
          nextClassSubjectGrants = assigned_class_subjects.map((grant: any) => ({
            class_name: grant.class_name.trim(),
            subject_id: grant.subject_id,
          }));
        }
        // Same minimum as POST: a subject teacher (no primary class) must end up
        // with at least one class, one subject and one class/subject grant. Only
        // enforced when this request rewrites allocations (or promotes a
        // non-teacher), so profile/status-only edits to an account created
        // before this rule are unaffected. Class teachers need no subject grants.
        const allocationsRewritten = current.role !== 'teacher' || hasClassNames || hasSubjectIds ||
          hasClassSubjectGrants || convertedType;
        if (!nextClass && allocationsRewritten && (!nextClassSubjectGrants.length || !nextSubjectIds.length)) {
          throw new TeacherAssignmentValidationError('A subject teacher must have explicit class/subject pairs, at least one assigned class and one assigned subject.');
        }
        if (nextClass) {
          const classesToAssign = [nextClass, ...nextClassNames];
          // Lock every selected class before checking ownership. This serializes
          // concurrent admin create/reassignment requests on the same class rows.
          const { rows: lockedClasses } = await client.query(
            'SELECT id FROM classes WHERE school_code=$1 AND name=ANY($2::text[]) ORDER BY id FOR UPDATE',
            [nextSchool, classesToAssign],
          );
          if (lockedClasses.length !== classesToAssign.length) {
            throw new TeacherAssignmentValidationError('Every selected class must belong to the selected school.');
          }
          const classIds = lockedClasses.map((row: any) => row.id);
          const { rows: grantConflicts } = await client.query(
            `SELECT 1 FROM teacher_assignments
              WHERE school_code=$1 AND class_id=ANY($2::int[])
                AND role='class_teacher' AND status='approved' AND user_id<>$3 LIMIT 1`,
            [nextSchool, classIds, req.params.id],
          );
          const { rows: legacyConflicts } = await client.query(
            `SELECT 1 FROM users
              WHERE role='teacher' AND school_code=$1 AND id<>$3
                AND assigned_class=ANY($2::text[]) LIMIT 1`,
            [nextSchool, classesToAssign, req.params.id],
          );
          if (grantConflicts.length || legacyConflicts.length) {
            throw new TeacherAssignmentConflictError('One or more selected classes already have a class teacher. Edit the existing class teacher assignment instead.');
          }
        }
      }

      const { rows } = await client.query(
        `UPDATE users SET full_name=COALESCE($1,full_name), role=COALESCE($2,role),
           username=COALESCE($16,username),
           can_manage_all_schools=CASE WHEN COALESCE($2,role)='admin' THEN can_manage_all_schools ELSE FALSE END,
           school_code=CASE WHEN $17 THEN $3 ELSE school_code END,
           assigned_class=CASE WHEN COALESCE($2,role) IN ('admin','finance_admin') THEN NULL
                               WHEN $15 THEN $4
                               ELSE assigned_class END,
           assigned_class_names=CASE WHEN COALESCE($2,role) IN ('admin','finance_admin') THEN '{}'::text[]
                                     WHEN $13 THEN $14::text[] ELSE assigned_class_names END,
           is_active=COALESCE($5,is_active),
           phone=CASE WHEN $18 THEN $6 ELSE phone END,
           email=CASE WHEN $19 THEN $7 ELSE email END,
           access_expires_at = CASE WHEN $9 THEN NULL ELSE COALESCE($8, access_expires_at) END,
           revocation_reason = CASE WHEN $11 THEN NULL ELSE COALESCE($12, revocation_reason) END
         WHERE id=$10 RETURNING id,username,role,is_active,access_expires_at,revocation_reason`,
        [full_name, role, nextRole === 'finance_admin' ? null : schoolCodeN, assignedClassN, is_active, phoneN, emailN,
         access_expires_at === undefined ? null : normalizeAccessExpiry(access_expires_at),
         shouldClearExpiry, req.params.id, reactivating, revocation_reason ?? null,
         hasClassNames || convertedType, nextClassNames, teacherClassExplicit, nextUsername,
         hasSchoolCode || nextRole === 'finance_admin', hasPhone, hasEmail],
      );
      if (!rows[0]) return { user: null };
      if (nextUsername && nextUsername !== current.username) {
        await clearAccountThrottle(accountKeyFor(current.username), client);
        await clearAccountThrottle(accountKeyFor(nextUsername), client);
      }

       if (nextRole !== 'teacher' || hasClassSubjectGrants || convertedType) {
         const { rows: previousPairs } = await client.query(
           `SELECT c.id AS class_id,tcs.subject_id FROM teacher_class_subjects tcs
             JOIN classes c ON c.id=tcs.class_id WHERE tcs.user_id=$1 AND c.school_code=$2`,
           [req.params.id, current.school_code],
         );
         const nextPairKeys = new Set(nextClassSubjectGrants.map(grant => `${grant.class_name}:${grant.subject_id}`));
         for (const previous of previousPairs) {
           const { rows: previousClass } = await client.query('SELECT name FROM classes WHERE id=$1', [previous.class_id]);
           if (previousClass[0] && !nextPairKeys.has(`${previousClass[0].name}:${Number(previous.subject_id)}`)) {
             await client.query(
               `UPDATE teacher_assignments SET status='inactive',decided_by=$3,decided_at=clock_timestamp(),
                       review_note='Revoked by explicit administrator allocation edit',updated_at=clock_timestamp()
                 WHERE user_id=$1 AND school_code=$2 AND class_id=$4 AND role='subject_teacher'
                   AND subject_id=$5 AND status='approved'`,
               [req.params.id, current.school_code, req.user!.id, previous.class_id, previous.subject_id],
             );
           }
         }
         if (hasAssignedClass && current.assigned_class && current.assigned_class !== nextClass) {
           await client.query(
             `UPDATE teacher_assignments ta SET status='inactive',decided_by=$3,decided_at=clock_timestamp(),
                     review_note='Revoked by explicit administrator class reassignment',updated_at=clock_timestamp()
               FROM classes c WHERE ta.user_id=$1 AND ta.school_code=$2 AND ta.class_id=c.id
                 AND c.name=$4 AND ta.role='class_teacher' AND ta.status='approved'`,
             [req.params.id, current.school_code, req.user!.id, current.assigned_class],
           );
         }
         if (convertedType) {
           const previousRole = current.assigned_class ? 'class_teacher' : 'subject_teacher';
           await client.query(
             `UPDATE teacher_assignments SET status='inactive',decided_by=$2,decided_at=clock_timestamp(),
                     review_note='Revoked on explicit class-teacher/subject-teacher role conversion',updated_at=clock_timestamp()
               WHERE user_id=$1 AND role=$3 AND status IN ('pending','approved','review_required')`,
             [req.params.id, req.user!.id, previousRole],
           );
         }
         if (hasClassNames && current.assigned_class && !convertedType) {
           await client.query(
             `UPDATE teacher_assignments ta SET status='review_required',review_note='LEGACY_ADDITIONAL_CLASS',
                     updated_at=clock_timestamp()
               FROM classes c WHERE ta.user_id=$1 AND ta.school_code=$2 AND ta.class_id=c.id
                 AND c.name=ANY($3::text[]) AND ta.role='class_teacher' AND ta.status='approved' AND ta.legacy_ref->>'explicit_admin_approval' IS DISTINCT FROM 'true'`,
             [req.params.id, current.school_code, current.assigned_class_names ?? []],
           );
         }
         if (hasClassNames && !convertedType) {
           // Withdrawn additional-class requests must not remain reviewable.
           // Keep their rows as history, but make them permanently non-granting.
           await client.query(
             `UPDATE teacher_assignments ta
                 SET status='inactive', decided_by=$2, decided_at=clock_timestamp(),
                     review_note='Teacher additional-class request withdrawn by administrator',
                     updated_at=clock_timestamp()
                FROM classes c
               WHERE ta.user_id=$1 AND ta.school_code=$3 AND ta.class_id=c.id
                 AND ta.role='class_teacher'
                 AND ta.status IN ('pending','approved','review_required')
                 AND c.name <> ALL($4::text[])
                 AND ($5::text IS NULL OR c.name <> $5::text)`,
             [req.params.id, req.user!.id, current.school_code, nextClassNames, nextClass],
           );
         }
         if (nextRole !== 'teacher') {
           await client.query(
             `UPDATE teacher_assignments SET status='inactive',decided_by=$2,decided_at=clock_timestamp(),
                     review_note='Teacher role removed by administrator',updated_at=clock_timestamp()
               WHERE user_id=$1 AND status='approved'`,
             [req.params.id, req.user!.id],
           );
         }
         await client.query('DELETE FROM teacher_class_subjects WHERE user_id=$1', [req.params.id]);
         for (const grant of nextClassSubjectGrants) {
           await client.query(
             `INSERT INTO teacher_class_subjects(user_id,class_id,subject_id,created_by)
              SELECT $1,c.id,$3,$4 FROM classes c
              WHERE c.school_code=$2 AND c.name=$5`,
             [req.params.id, nextSchool, grant.subject_id, req.user!.id, grant.class_name],
           );
         }
       }

      // Replace assignments in the same transaction as the user update.
      // Changing away from teacher always removes now-irrelevant grants.
      if (nextRole !== 'teacher' || hasSubjectIds || convertedType) {
        await client.query('DELETE FROM teacher_subjects WHERE user_id=$1', [req.params.id]);
        for (const sid of nextSubjectIds) {
          await client.query(
            'INSERT INTO teacher_subjects(user_id, subject_id) VALUES($1,$2)',
            [req.params.id, sid],
          );
        }
      }
      if (nextRole !== current.role || hasAssignedClass || hasClassNames || hasSubjectIds || hasClassSubjectGrants ||
          nextSchool !== current.school_code) {
        await synchronizeAdminTeacherAssignments(client, req.params.id, req.user!.id);
      }
      // Reconcile class-teacher grants against the final persisted allocation
      // after synchronization. This is the last write in the transaction for
      // additional-class access, so synchronization cannot restore a withdrawn
      // class later in the same save.
      if (nextRole === 'teacher' && hasClassNames) {
        await client.query(
          `UPDATE teacher_assignments ta
              SET status='inactive',decided_by=$2,decided_at=clock_timestamp(),
                  review_note='Teacher additional-class request withdrawn by administrator',
                  updated_at=clock_timestamp()
             FROM classes c
            WHERE ta.user_id=$1 AND ta.school_code=$3 AND ta.class_id=c.id
              AND ta.role='class_teacher'
              AND ta.status IN ('pending','approved','review_required')
              AND c.name <> ALL($4::text[])
              AND ($5::text IS NULL OR c.name <> $5::text)`,
          [req.params.id, req.user!.id, nextSchool, nextClassNames, nextClass],
        );
      }
      await auditInTransaction(
        client, req.user!, 'edit_user', 'user', req.params.id,
        'user account and access assignments updated',
        auditContextFromRequest(req, { schoolCode: nextSchool, metadata: { target_user_id: req.params.id, changed_fields: Object.keys(req.body ?? {}).filter(key => !/password|token|secret|pin/i.test(key)) } }),
      );

      return { user: rows[0] };
    });
  } catch (error) {
    if (error instanceof TeacherAssignmentConflictError) {
      return res.status(409).json({ error: error.message });
    }
    if (error instanceof TeacherAssignmentValidationError) {
      return res.status(400).json({ error: error.message });
    }
    throw error;
  }

  if (result.forbidden) return res.status(403).json({ error: "You can't change an account outside your school or create a global finance administrator" });
  if (result.conflict) return res.status(409).json({ error: result.conflict });
  if (!result.user) return res.status(404).json({ error: 'User not found' });
  return res.json({ user: result.user });
});

router.post('/users/:id/reset-password', async (req, res) => {
  let result: { credential: string; isPin: boolean } | null;
  try {
    result = await withTransaction(async (client) => {
      const { rows: existing } = await client.query(
        `SELECT id, username, role, school_code FROM users
          WHERE id=$1 AND ($2::text IS NULL OR school_code=$2 OR ($3::boolean AND role='finance_admin')) FOR UPDATE`,
        [req.params.id, req.user!.school_code ?? null, canManageFinanceAdmins(req.user!)],
      );
      if (!existing[0]) return null;

      // Teacher recovery issues a six-digit PIN and revokes all existing sessions.
      if (existing[0].role === 'teacher') {
        const code = generateTemporaryPin();
        const hash = await hashPin(code);
        await client.query(
          `UPDATE users SET password_hash=$1, pin_hash_version=$2, pin_set_at=clock_timestamp(),
                  must_set_pin=FALSE, must_change_pw=FALSE
            WHERE id=$3`,
          [hash, PIN_HASH_VERSION, req.params.id],
        );
        await revokeUserSessions(req.params.id, 'admin_teacher_password_reset', { client });
        await clearAccountThrottle(accountKeyFor(existing[0].username), client);
        await auditInTransaction(
          client, req.user!, 'reset_teacher_password', 'user', req.params.id,
          'administrator issued a new six-digit teacher PIN; all sessions revoked',
          auditContextFromRequest(req, { schoolCode: existing[0].school_code, metadata: { target_user_id: req.params.id, credential_type: 'teacher_six_digit_pin', sessions_revoked: true } }),
        );
        return { credential: code, isPin: true };
      }

      // Students and parents continue to use secure six-digit PIN recovery.
      if (['student', 'parent'].includes(existing[0].role)) {
        const pin = generateTemporaryPin();
        const hash = await hashPin(pin);
        await client.query(
          `UPDATE users SET password_hash=$1, pin_hash_version=$2, pin_set_at=clock_timestamp(),
                  must_set_pin=FALSE, must_change_pw=FALSE
            WHERE id=$3`,
          [hash, PIN_HASH_VERSION, req.params.id],
        );
        await revokeUserSessions(req.params.id, 'admin_pin_reset', { client });
        await clearAccountThrottle(accountKeyFor(existing[0].username), client);
        await auditInTransaction(
          client, req.user!, 'reset_pin', 'user', req.params.id,
          'administrator issued a temporary six-digit PIN; all sessions revoked; no forced change at next sign-in',
          auditContextFromRequest(req, { schoolCode: existing[0].school_code, metadata: { target_user_id: req.params.id, must_set_pin: false, sessions_revoked: true } }),
        );
        return { credential: pin, isPin: true };
      }

      // Administrator / Finance Administrator accounts: a temporary password
      // (separate from the six-digit PIN policy). It works as a normal
      // password: no forced change at next sign-in; the account holder may
      // change it voluntarily via POST /auth/change-password.
      const pw = generateTempPassword();
      const hash = await bcrypt.hash(pw, 10);
      await client.query(
        'UPDATE users SET password_hash=$1, must_change_pw=FALSE WHERE id=$2',
        [hash, req.params.id],
      );
      await auditInTransaction(
        client, req.user!, 'reset_password', 'user', req.params.id,
        'administrator reset user password; temporary password issued; no forced change on next login',
        auditContextFromRequest(req, { schoolCode: existing[0].school_code, metadata: { target_user_id: req.params.id, must_change_password: false } }),
      );
      return { credential: pw, isPin: false };
    });
  } catch (error) {
    if (error instanceof PinConfigError) {
      return res.status(503).json({ error: 'PIN service is not configured. Contact the system administrator.' });
    }
    throw error;
  }
  if (!result) return res.status(404).json({ error: 'User not found' });
  res.set('Cache-Control', 'no-store');
  return res.json({
    ok: true,
    ...(result.isPin ? { temporary_pin: result.credential } : { temporary_password: result.credential }),
  });
});

// Clears the pending_admin_review flag set by POST /auth/self-register —
// the account already has its own real password (unlike Task C's
// activation-code flow), so there's nothing to issue here, just a review
// gate to lift. Admin should have already checked/edited the account's
// class/subject assignment via the normal Edit Details flow before this.
router.post('/users/:id/approve', async (req, res) => {
  const r = await approveRegistration(req, req.params.id, { schoolCode: req.user!.school_code ?? null, roles: null });
  return res.status(r.status).json(r.body);
});

// Reject a pending self-registration (reason required). See registrationDecisions.ts.
router.post('/users/:id/reject', async (req, res) => {
  const r = await rejectRegistration(req, req.params.id, { schoolCode: req.user!.school_code ?? null, roles: null });
  return res.status(r.status).json(r.body);
});



/** Create a new exact approved grant, including after a historical rejected/inactive row. */
router.post('/users/:id/assignments', async (req, res) => {
  const { class_id, role, subject_id } = req.body ?? {};
  if (!Number.isSafeInteger(class_id) || class_id <= 0 || !['class_teacher', 'subject_teacher'].includes(role)) {
    return res.status(400).json({ error: 'Provide a positive class_id and role class_teacher or subject_teacher.' });
  }
  if (role === 'class_teacher' && subject_id != null) return res.status(400).json({ error: 'A class-teacher assignment cannot include a subject_id.' });
  if (role === 'subject_teacher' && (!Number.isSafeInteger(subject_id) || subject_id <= 0)) {
    return res.status(400).json({ error: 'A subject-teacher assignment requires a positive subject_id.' });
  }
  const result = await withTransaction(async (client) => {
    const { rows: users } = await client.query(
      'SELECT id,role,school_code,assigned_class,assigned_class_names,is_active,pending_admin_review FROM users WHERE id=$1 AND ($2::text IS NULL OR school_code=$2) FOR UPDATE',
      [req.params.id, req.user!.school_code ?? null],
    );
    const user = users[0];
    if (!user) return { status: 404 as const, error: 'Teacher not found' };
    if (user.role !== 'teacher' || !user.is_active || user.pending_admin_review) return { status: 409 as const, error: 'The teacher account must be active and approved before a new assignment can be granted.' };
    const conflictingRole = role === 'class_teacher' ? 'subject_teacher' : 'class_teacher';
    const { rows: conflictingAssignments } = await client.query(
      "SELECT 1 FROM teacher_assignments WHERE user_id=$1 AND role=$2 AND status IN ('pending','approved','review_required') LIMIT 1",
      [user.id, conflictingRole],
    );
    if (conflictingAssignments.length) return { status: 409 as const, error: 'A teacher account must be either a class teacher or a subject teacher, never both.' };
    const { rows: legacySubjectRows } = await client.query('SELECT 1 FROM teacher_subjects WHERE user_id=$1 LIMIT 1', [user.id]);
    const { rows: legacyPairRows } = await client.query('SELECT 1 FROM teacher_class_subjects WHERE user_id=$1 LIMIT 1', [user.id]);
    if (role === 'class_teacher' && (legacySubjectRows.length || legacyPairRows.length || (!user.assigned_class && (user.assigned_class_names ?? []).length))) {
      return { status: 409 as const, error: 'A subject-teacher account must be converted explicitly before class-teacher allocation.' };
    }
    if (role === 'subject_teacher' && user.assigned_class) {
      return { status: 409 as const, error: 'A class-teacher account must be converted explicitly before subject-teacher allocation.' };
    }
    const { rows: classes } = await client.query(
      'SELECT id,name FROM classes WHERE id=$1 AND school_code=$2 FOR UPDATE',
      [class_id, user.school_code],
    );
    if (!classes[0]) return { status: 400 as const, error: 'The selected class does not belong to the teacher school.' };
    if (role === 'class_teacher') {
      const { rows: grantConflicts } = await client.query(
        `SELECT 1 FROM teacher_assignments
          WHERE school_code=$1 AND class_id=$2 AND role='class_teacher'
            AND status='approved' AND user_id<>$3 LIMIT 1`,
        [user.school_code, class_id, user.id],
      );
      const { rows: legacyConflicts } = await client.query(
        `SELECT 1 FROM users
          WHERE role='teacher' AND school_code=$1 AND id<>$2 AND assigned_class=$3 LIMIT 1`,
        [user.school_code, user.id, classes[0].name],
      );
      if (grantConflicts.length || legacyConflicts.length) {
        return { status: 409 as const, error: 'This class already has an approved class teacher.' };
      }
    }
    if (role === 'subject_teacher') {
      const { rows: subjects } = await client.query('SELECT id FROM subjects WHERE id=$1 AND school_code=$2', [subject_id, user.school_code]);
      if (!subjects[0]) return { status: 400 as const, error: 'The selected subject does not belong to the teacher school.' };
      if (user.assigned_class) {
        const { rows: anchor } = await client.query("SELECT c.id FROM classes c JOIN teacher_assignments ta ON ta.class_id=c.id WHERE c.school_code=$1 AND c.name=$2 AND ta.user_id=$3 AND ta.role='class_teacher' AND ta.status='approved'", [user.school_code, user.assigned_class, user.id]);
        if (anchor[0] && Number(anchor[0].id) === class_id) return { status: 409 as const, error: 'The anchor class already has class-teacher authority; a duplicate subject grant is unnecessary.' };
      }
    }
    const { rows: live } = await client.query(
      "SELECT id,status FROM teacher_assignments WHERE user_id=$1 AND school_code=$2 AND class_id=$3 AND role=$4 AND subject_id IS NOT DISTINCT FROM $5::integer AND status IN ('pending','approved','review_required') FOR UPDATE",
      [user.id, user.school_code, class_id, role, role === 'subject_teacher' ? subject_id : null],
    );
    if (live[0]) return { status: 409 as const, error: 'A live assignment already exists. Approve or review that exact assignment instead.' };
    const { rows: created } = await client.query(
      "INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin,decided_by,decided_at,legacy_ref) VALUES($1,$2,$3,$4,$5,'approved','admin',$6::uuid,clock_timestamp(),jsonb_build_object('explicit_admin_approval',true,'source','explicit_admin_assignment','approved_by',($6::uuid)::text)) RETURNING *",
      [user.id, user.school_code, class_id, role, role === 'subject_teacher' ? subject_id : null, req.user!.id],
    );
    if (role === 'class_teacher') {
      if (user.assigned_class) {
        await client.query(
          "UPDATE users SET assigned_class_names=(SELECT ARRAY(SELECT DISTINCT value FROM unnest(COALESCE(assigned_class_names,ARRAY[]::text[]) || ARRAY[$2::text]) AS names(value) WHERE value<>$3 ORDER BY value)) WHERE id=$1",
          [user.id, classes[0].name, user.assigned_class],
        );
      } else {
        await client.query("UPDATE users SET assigned_class=$2,assigned_class_names='{}'::text[] WHERE id=$1", [user.id, classes[0].name]);
      }
    } else {
      await client.query('INSERT INTO teacher_subjects(user_id,subject_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [user.id, subject_id]);
      await client.query('INSERT INTO teacher_class_subjects(user_id,class_id,subject_id,created_by) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING', [user.id, class_id, subject_id, req.user!.id]);
      await client.query(
        "UPDATE users SET assigned_class_names=(SELECT ARRAY(SELECT DISTINCT value FROM unnest(COALESCE(assigned_class_names,ARRAY[]::text[]) || ARRAY[$2::text]) AS names(value) ORDER BY value)) WHERE id=$1",
        [user.id, classes[0].name],
      );
    }
    await auditInTransaction(
      client, req.user!, 'grant_teacher_assignment', 'teacher_assignment', created[0].id,
      'administrator explicitly granted one teacher assignment',
      auditContextFromRequest(req, { schoolCode: user.school_code, metadata: { target_user_id: user.id, assignment_id: created[0].id, class_id, role, subject_id: role === 'subject_teacher' ? subject_id : null } }),
    );
    return { status: 201 as const, assignment: created[0] };
  });
  if (result.status !== 201) return res.status(result.status).json({ error: result.error });
  return res.status(201).json({ assignment: result.assignment });
});

/** Explicitly approve one exact pending/review-required teacher assignment. */
router.post('/users/:id/assignments/:assignmentId/approve', async (req, res) => {
  const result = await withTransaction(async (client) => {
    const { rows: users } = await client.query(
      'SELECT id,role,school_code,is_active,pending_admin_review,assigned_class,assigned_class_names FROM users WHERE id=$1 AND ($2::text IS NULL OR school_code=$2) FOR UPDATE',
      [req.params.id, req.user!.school_code ?? null],
    );
    const user = users[0];
    if (!user) return { status: 404 as const, error: 'Teacher not found' };
    if (user.role !== 'teacher' || !user.is_active || user.pending_admin_review) return { status: 409 as const, error: 'The teacher account must be active and approved before an assignment can be approved.' };
    const { rows: assignments } = await client.query(
      'SELECT * FROM teacher_assignments WHERE id=$1 AND user_id=$2 AND school_code=$3 FOR UPDATE',
      [req.params.assignmentId, req.params.id, user.school_code],
    );
    const assignment = assignments[0];
    if (!assignment) return { status: 404 as const, error: 'Assignment not found' };
    const conflictingRole = assignment.role === 'class_teacher' ? 'subject_teacher' : 'class_teacher';
    const { rows: otherRoleGrants } = await client.query(
      "SELECT 1 FROM teacher_assignments WHERE user_id=$1 AND role=$2 AND status IN ('pending','approved','review_required') LIMIT 1",
      [user.id, conflictingRole],
    );
    if (otherRoleGrants.length) return { status: 409 as const, error: 'A teacher account cannot hold class-teacher and subject-teacher assignments at the same time.' };
    const { rows: legacySubjectRows } = await client.query('SELECT 1 FROM teacher_subjects WHERE user_id=$1 LIMIT 1', [user.id]);
    const { rows: legacyPairRows } = await client.query('SELECT 1 FROM teacher_class_subjects WHERE user_id=$1 LIMIT 1', [user.id]);
    if ((assignment.role === 'subject_teacher' && user.assigned_class) ||
        (assignment.role === 'class_teacher' && (legacySubjectRows.length || legacyPairRows.length))) {
      return { status: 409 as const, error: 'A teacher account must be either a class teacher or a subject teacher, never both.' };
    }
    if (!['pending', 'review_required'].includes(assignment.status)) return { status: 409 as const, error: 'Only a pending or review-required assignment can be approved.' };
    const { rows: classes } = await client.query('SELECT id,name FROM classes WHERE id=$1 AND school_code=$2', [assignment.class_id, user.school_code]);
    if (!classes[0]) return { status: 400 as const, error: 'The assignment class does not belong to the teacher school.' };
    if (assignment.role === 'class_teacher') {
      const stillRequested = user.assigned_class === classes[0].name ||
        (Array.isArray(user.assigned_class_names) && user.assigned_class_names.includes(classes[0].name));
      if (!stillRequested) return { status: 409 as const, error: 'This class is no longer in the teacher\'s current requested allocation. Refresh the allocation before approving.' };
    }
    if (assignment.subject_id !== null) {
      const { rows: subjects } = await client.query('SELECT id FROM subjects WHERE id=$1 AND school_code=$2', [assignment.subject_id, user.school_code]);
      if (!subjects[0]) return { status: 400 as const, error: 'The assignment subject does not belong to the teacher school.' };
      const { rows: requestedPairs } = await client.query(
        `SELECT 1
           FROM teacher_class_subjects tcs
           JOIN classes c ON c.id=tcs.class_id AND c.school_code=$3
           JOIN teacher_subjects ts ON ts.user_id=tcs.user_id AND ts.subject_id=tcs.subject_id
          WHERE tcs.user_id=$1 AND tcs.class_id=$2 AND tcs.subject_id=$4
          LIMIT 1`,
        [user.id, assignment.class_id, user.school_code, assignment.subject_id],
      );
      if (!requestedPairs[0]) return { status: 409 as const, error: 'This class/subject pair is no longer in the teacher\'s current requested allocation. Refresh the allocation before approving.' };
    }
    const { rows: updated } = await client.query(
      "UPDATE teacher_assignments SET status='approved',decided_by=$2::uuid,decided_at=clock_timestamp(),review_note=NULL,legacy_ref=COALESCE(legacy_ref,'{}'::jsonb)||jsonb_build_object('explicit_admin_approval',true,'approved_by',($2::uuid)::text,'approved_at',clock_timestamp()),updated_at=clock_timestamp() WHERE id=$1 RETURNING *",
      [assignment.id, req.user!.id],
    );
    await auditInTransaction(
      client, req.user!, 'approve_teacher_assignment', 'teacher_assignment', assignment.id,
      'administrator explicitly approved one teacher assignment',
      auditContextFromRequest(req, { schoolCode: user.school_code, metadata: { target_user_id: user.id, assignment_id: assignment.id, class_id: assignment.class_id, role: assignment.role, subject_id: assignment.subject_id } }),
    );
    return { status: 200 as const, assignment: updated[0] };
  });
  if (result.status !== 200) return res.status(result.status).json({ error: result.error ?? 'Assignment not found' });
  return res.json({ assignment: result.assignment });
});

/** Explicitly revoke one approved assignment while retaining its audit history. */
router.post('/users/:id/assignments/:assignmentId/revoke', async (req, res) => {
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  if (reason.length < 3 || reason.length > 300) return res.status(400).json({ error: 'A revocation reason (3 to 300 characters) is required.' });
  const result = await withTransaction(async (client) => {
    const { rows: users } = await client.query(
      'SELECT id,role,school_code FROM users WHERE id=$1 AND ($2::text IS NULL OR school_code=$2) FOR UPDATE',
      [req.params.id, req.user!.school_code ?? null],
    );
    const user = users[0];
    if (!user) return { status: 404 as const };
    const { rows: assignments } = await client.query(
      "SELECT * FROM teacher_assignments WHERE id=$1 AND user_id=$2 AND school_code=$3 AND status='approved' FOR UPDATE",
      [req.params.assignmentId, req.params.id, user.school_code],
    );
    if (!assignments[0]) return { status: 404 as const, error: 'Approved assignment not found' };
    const assignment = assignments[0];
    const { rows: updated } = await client.query(
      "UPDATE teacher_assignments SET status='inactive',decided_by=$2,decided_at=clock_timestamp(),review_note=$3,legacy_ref=COALESCE(legacy_ref,'{}'::jsonb)||jsonb_build_object('explicitly_revoked',true,'revoked_by',($2::uuid)::text,'revoked_at',clock_timestamp()),updated_at=clock_timestamp() WHERE id=$1 RETURNING *",
      [assignment.id, req.user!.id, reason],
    );
    // Keep compatibility allocations aligned with the revoked grant so a later
    // profile save cannot reconstruct access from stale legacy allocation rows.
    const { rows: classRows } = await client.query(
      'SELECT name FROM classes WHERE id=$1 AND school_code=$2',
      [assignment.class_id, user.school_code],
    );
    const revokedClassName = classRows[0]?.name;
    if (assignment.role === 'class_teacher' && revokedClassName) {
      await client.query(
        `UPDATE users
            SET assigned_class=CASE WHEN assigned_class=$2 THEN NULL ELSE assigned_class END,
                assigned_class_names=array_remove(COALESCE(assigned_class_names,'{}'::text[]),$2)
          WHERE id=$1`,
        [user.id, revokedClassName],
      );
    } else if (assignment.role === 'subject_teacher') {
      await client.query(
        'DELETE FROM teacher_class_subjects WHERE user_id=$1 AND class_id=$2 AND subject_id=$3',
        [user.id, assignment.class_id, assignment.subject_id],
      );
      const { rows: remainingPairsForSubject } = await client.query(
        'SELECT 1 FROM teacher_class_subjects WHERE user_id=$1 AND subject_id=$2 LIMIT 1',
        [user.id, assignment.subject_id],
      );
      if (!remainingPairsForSubject.length) {
        await client.query('DELETE FROM teacher_subjects WHERE user_id=$1 AND subject_id=$2', [user.id, assignment.subject_id]);
      }
      const { rows: remainingPairsForClass } = await client.query(
        'SELECT 1 FROM teacher_class_subjects WHERE user_id=$1 AND class_id=$2 LIMIT 1',
        [user.id, assignment.class_id],
      );
      if (!remainingPairsForClass.length && revokedClassName) {
        await client.query(
          "UPDATE users SET assigned_class_names=array_remove(COALESCE(assigned_class_names,'{}'::text[]),$2) WHERE id=$1",
          [user.id, revokedClassName],
        );
      }
    }
    await auditInTransaction(
      client, req.user!, 'revoke_teacher_assignment', 'teacher_assignment', assignment.id,
      'administrator explicitly revoked one teacher assignment',
      auditContextFromRequest(req, { schoolCode: user.school_code, metadata: { target_user_id: user.id, assignment_id: assignment.id, class_id: assignment.class_id, role: assignment.role, subject_id: assignment.subject_id, reason } }),
    );
    return { status: 200 as const, assignment: updated[0] };
  });
  if (result.status !== 200) return res.status(404).json({ error: 'Approved assignment not found' });
  return res.json({ assignment: result.assignment });
});

router.delete('/users/:id', async (req, res) => {
  if (req.params.id === req.user!.id) return res.status(400).json({ error: 'Cannot delete yourself' });
  const result = await withTransaction(async (client) => {
    const { rows: targetRows } = await client.query(
      `SELECT role, username, school_code FROM users
        WHERE id=$1 AND ($2::text IS NULL OR school_code=$2 OR ($3::boolean AND role='finance_admin')) FOR UPDATE`,
      [req.params.id, req.user!.school_code ?? null, canManageFinanceAdmins(req.user!)],
    );
    if (!targetRows[0]) return { status: 404 as const };
    if (targetRows[0].role === 'admin') return { status: 400 as const };
    const { rows } = await client.query(
      `DELETE FROM users WHERE id=$1 AND ($2::text IS NULL OR school_code=$2 OR ($3::boolean AND role='finance_admin')) RETURNING username`,
      [req.params.id, req.user!.school_code ?? null, canManageFinanceAdmins(req.user!)],
    );
    if (!rows[0]) return { status: 404 as const };
    await auditInTransaction(
      client, req.user!, 'delete_user', 'user', req.params.id,
      'administrator deleted user account ' + rows[0].username,
      auditContextFromRequest(req, { schoolCode: targetRows[0].school_code, metadata: { target_user_id: req.params.id, target_role: targetRows[0].role } }),
    );
    return { status: 200 as const };
  });
  if (result.status === 404) return res.status(404).json({ error: 'User not found' });
  if (result.status === 400) return res.status(400).json({ error: 'Admin accounts cannot be deleted' });
  return res.json({ ok: true });
});

// ══════════════════════════════════════════
// AUDIT LOG
// ══════════════════════════════════════════
router.get('/audit-log/integrity', async (req, res) => {
  const { school_code } = req.query as Record<string, string>;
  const scope = resolveAdminSchoolScope(req.user!, school_code);
  if (!scope.ok) return res.status(scope.status).json({ error: scope.error });
  const integrity = await verifyAuditLogIntegrity(scope.schoolCode ?? undefined);
  if (!integrity.valid) {
    return res.status(500).json({ error: 'Audit log integrity verification failed.', integrity });
  }
  return res.json({ integrity });
});

router.get('/audit-log', async (req, res) => {
  const { school_code, limit = '100' } = req.query as Record<string, string>;
  const scope = resolveAdminSchoolScope(req.user!, school_code);
  if (!scope.ok) return res.status(scope.status).json({ error: scope.error });
  const parsedLimit = Number(limit);
  if (!Number.isSafeInteger(parsedLimit) || parsedLimit < 1) {
    return res.status(400).json({ error: 'limit must be a positive whole number' });
  }
  let sql = `SELECT al.*,u.username AS actor_username
             FROM audit_log al LEFT JOIN users u ON u.id=al.actor_id
             WHERE 1=1`;
  const params: unknown[] = [];
  if (scope.schoolCode) { params.push(scope.schoolCode); sql += ` AND al.school_code=$${params.length}`; }
  sql += ` ORDER BY al.created_at DESC LIMIT $${params.length + 1}`;
  params.push(Math.min(parsedLimit, 500));
  const { rows } = await query(sql, params);
  return res.json({ audit_log: rows });
});

// ══════════════════════════════════════════
// EMAIL LOG TRIGGER
// ══════════════════════════════════════════
router.post('/log-email', requireGlobalAdmin, async (req, res) => {
  const { level = 'INFO', event = 'manual', payload = {} } = req.body;
  await query(
    `INSERT INTO email_log_queue(level,event,payload) VALUES($1,$2,$3)`,
    [level, event, JSON.stringify(payload)],
  );
  try {
    await sendAdminLogEmail(level, event, payload);
    await query(`UPDATE email_log_queue SET processed_at=now() WHERE processed_at IS NULL ORDER BY id DESC LIMIT 1`);
  } catch (e: any) {
    return res.status(500).json({ error: 'Email queued but failed to send: ' + e.message });
  }
  return res.json({ ok: true });
});

// ══════════════════════════════════════════
// CONSOLIDATED CLASS-TERM REPORTS
// ══════════════════════════════════════════
function classTermReportScope(req: Request, res: Response) {
  const scope = resolveAdminSchoolScope(req.user!, req.query.school_code ?? req.body?.school_code);
  if (!scope.ok) { res.status(scope.status).json({ error: scope.error }); return null; }
  if (!scope.schoolCode) { res.status(400).json({ error: 'Select a school before accessing class-term reports.' }); return null; }
  return scope.schoolCode;
}

async function getClassTermCompleteness(
  schoolCode: string,
  className: string,
  termId: number,
  daysOpened: number,
  userId: string,
) {
  const scoreStudents = await getStudentTermCompleteness({
    schoolCode, termIds: [termId], className, onlyEnteredAssessments: true,
    access: { role: 'admin', userId },
  });
  const attendanceRequired = Number(daysOpened) > 0;
  const { rows: attendanceMissing } = attendanceRequired ? await query(
    `SELECT st.id AS student_id, st.full_name AS student_name, st.admission_number
       FROM students st
       JOIN report_roster_memberships rrm ON rrm.student_id=st.id AND rrm.status='active'
       LEFT JOIN attendance a ON a.student_id=st.id AND a.term_id=$3
      WHERE st.school_code=$1 AND st.deleted_at IS NULL AND rrm.class_name=$2
        AND a.id IS NULL
      ORDER BY st.full_name, st.id`,
    [schoolCode, className, termId],
  ) : { rows: [] as any[] };
  const missingAttendanceIds = new Set(attendanceMissing.map((row: any) => String(row.student_id)));
  const students = scoreStudents.map((student: any) => {
    const attendanceMissingForStudent = attendanceRequired && missingAttendanceIds.has(String(student.student_id));
    return {
      ...student,
      attendance_recorded: !attendanceMissingForStudent,
      attendance_missing: attendanceMissingForStudent,
      is_complete: student.is_complete && !attendanceMissingForStudent,
    };
  });
  const summary = {
    student_count: students.length,
    complete_students: students.filter((item: any) => item.is_complete).length,
    incomplete_students: students.filter((item: any) => !item.is_complete).length,
    expected_subject_assessments: students.reduce((sum: number, item: any) => sum + item.expected_subject_count, 0),
    complete_subject_assessments: students.reduce((sum: number, item: any) => sum + item.complete_subject_count, 0),
    incomplete_subject_assessments: students.reduce((sum: number, item: any) => sum + item.incomplete_subject_count, 0),
    attendance_required: attendanceRequired,
    attendance_complete_students: attendanceRequired ? students.length - attendanceMissing.length : null,
    attendance_incomplete_students: attendanceRequired ? attendanceMissing.length : null,
    is_complete: students.length > 0 && students.every((item: any) => item.is_complete),
  };
  return { students, summary, attendance_missing_students: attendanceMissing };
}

router.get('/class-term-report-settings', async (req, res) => {
  const schoolCode = classTermReportScope(req, res);
  if (!schoolCode) return;
  const { rows } = await query("SELECT auto_generate,updated_at,updated_by FROM class_term_report_settings WHERE school_code=$1", [schoolCode]);
  return res.json({ school_code: schoolCode, auto_generate: rows[0]?.auto_generate ?? false, settings: rows[0] ?? null });
});

router.put('/class-term-report-settings', async (req, res) => {
  const schoolCode = classTermReportScope(req, res);
  if (!schoolCode) return;
  if (typeof req.body?.auto_generate !== 'boolean') return res.status(400).json({ error: 'auto_generate must be a boolean.' });
  const { rows } = await query(
    "INSERT INTO class_term_report_settings(school_code,auto_generate,updated_by,updated_at) VALUES($1,$2,$3,clock_timestamp()) ON CONFLICT(school_code) DO UPDATE SET auto_generate=EXCLUDED.auto_generate,updated_by=EXCLUDED.updated_by,updated_at=clock_timestamp() RETURNING auto_generate,updated_at,updated_by",
    [schoolCode, req.body.auto_generate, req.user!.id],
  );
  await auditStrict(req.user!, 'update_class_term_report_settings', 'class_term_report_settings', schoolCode,
    'administrator changed automatic consolidated class-term report generation',
    auditContextFromRequest(req, { schoolCode, metadata: { auto_generate: req.body.auto_generate } }));
  return res.json({ school_code: schoolCode, settings: rows[0] });
});

router.get('/class-term-report-completeness', async (req, res) => {
  const schoolCode = classTermReportScope(req, res);
  if (!schoolCode) return;
  const className = typeof req.query.class_name === 'string' ? req.query.class_name.trim() : '';
  const termId = Number(req.query.term_id);
  if (!className || !Number.isSafeInteger(termId) || termId <= 0) return res.status(400).json({ error: 'A class_name and valid term_id are required.' });
  const [{ rows: classes }, { rows: terms }] = await Promise.all([
    query('SELECT 1 FROM classes WHERE school_code=$1 AND name=$2', [schoolCode, className]),
    query('SELECT id,name,academic_year,days_opened FROM terms WHERE school_code=$1 AND id=$2', [schoolCode, termId]),
  ]);
  if (!classes[0] || !terms[0]) return res.status(404).json({ error: 'The selected class or reporting term does not belong to this school.' });
  const completeness = await getClassTermCompleteness(
    schoolCode, className, termId, Number(terms[0].days_opened ?? 0), req.user!.id,
  );
  const { students, summary, attendance_missing_students } = completeness;
  const { rows: existing } = await query("SELECT id,generated_at,roster_student_count FROM class_term_report_documents WHERE school_code=$1 AND class_name=$2 AND term_id=$3", [schoolCode, className, termId]);
  return res.json({ term: terms[0], class_name: className, summary, students, attendance_missing_students, document: existing[0] ?? null });
});

router.post('/class-term-reports/generate', async (req, res) => {
  const schoolCode = classTermReportScope(req, res);
  if (!schoolCode) return;
  const className = typeof req.body?.class_name === 'string' ? req.body.class_name.trim() : '';
  const termId = Number(req.body?.term_id);
  const html = req.body?.report_html;
  if (!className || !Number.isSafeInteger(termId) || termId <= 0 || typeof html !== 'string' || !html.trim() || html.length > 4_000_000) {
    return res.status(400).json({ error: 'Provide a class, valid term, and consolidated report HTML (maximum 4 MB).' });
  }
  const safeHtml = sanitizeConsolidatedReportHtml(html);
  if (!safeHtml.trim() || !/<(?:table|img|p|div|section|h[1-6]|ul|ol|blockquote)\b/i.test(safeHtml)) {
    return res.status(400).json({ error: 'The report contains no safe printable content. Review its images, tables and formatting, then try again.' });
  }
  const { rows: settings } = await query('SELECT auto_generate FROM class_term_report_settings WHERE school_code=$1', [schoolCode]);
  if (settings[0]?.auto_generate !== true) return res.status(409).json({ error: 'Automatic consolidated report generation is disabled by the administrator.' });
  const [{ rows: classes }, { rows: terms }] = await Promise.all([
    query('SELECT 1 FROM classes WHERE school_code=$1 AND name=$2', [schoolCode, className]),
    query('SELECT id,name,academic_year,days_opened FROM terms WHERE school_code=$1 AND id=$2', [schoolCode, termId]),
  ]);
  if (!classes[0] || !terms[0]) return res.status(404).json({ error: 'The selected class or reporting term does not belong to this school.' });
  const completeness = await getClassTermCompleteness(
    schoolCode, className, termId, Number(terms[0].days_opened ?? 0), req.user!.id,
  );
  const { students, summary, attendance_missing_students } = completeness;
  if (!students.length || !summary.is_complete) {
    return res.status(409).json({
      error: 'The consolidated class result cannot be generated while active students have incomplete entered assessments or required attendance records.',
      incomplete_students: students.filter(item => !item.is_complete).map(item => ({
        student_id: item.student_id, student_name: item.student_name,
        incomplete_subject_count: item.incomplete_subject_count,
        subjects: item.subjects.filter((subject: any) => !subject.is_complete),
        attendance_missing: item.attendance_missing,
      })),
      attendance_missing_students,
    });
  }
  const { rows: inserted } = await query(
    "INSERT INTO class_term_report_documents(school_code,class_name,term_id,academic_year,roster_student_count,report_html,generated_by) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(school_code,class_name,term_id) DO NOTHING RETURNING id,school_code,class_name,term_id,academic_year,roster_student_count,generated_at",
    [schoolCode, className, termId, terms[0].academic_year, students.length, safeHtml, req.user!.id],
  );
  if (inserted[0]) {
    await auditStrict(req.user!, 'generate_consolidated_class_term_report', 'class_term_report_document', inserted[0].id,
      'system generated an idempotent consolidated class-term report after completeness checks passed',
      auditContextFromRequest(req, { schoolCode, metadata: { class_name: className, term_id: termId, roster_student_count: students.length } }));
    return res.status(201).json({ created: true, document: inserted[0] });
  }
  const { rows: existing } = await query(
    'SELECT id,school_code,class_name,term_id,academic_year,roster_student_count,generated_at FROM class_term_report_documents WHERE school_code=$1 AND class_name=$2 AND term_id=$3',
    [schoolCode, className, termId],
  );
  return res.json({ created: false, document: existing[0] });
});

router.get('/class-term-reports', async (req, res) => {
  const schoolCode = classTermReportScope(req, res);
  if (!schoolCode) return;
  const termId = req.query.term_id === undefined ? null : Number(req.query.term_id);
  const className = typeof req.query.class_name === 'string' ? req.query.class_name.trim() : null;
  if (termId !== null && (!Number.isSafeInteger(termId) || termId <= 0)) return res.status(400).json({ error: 'term_id must be a positive integer.' });
  const { rows } = await query(
    'SELECT id,school_code,class_name,term_id,academic_year,roster_student_count,generated_at FROM class_term_report_documents WHERE school_code=$1 AND ($2::int IS NULL OR term_id=$2) AND ($3::text IS NULL OR class_name=$3) ORDER BY generated_at DESC,class_name',
    [schoolCode, termId, className],
  );
  return res.json({ documents: rows });
});

router.get('/class-term-reports/:id', async (req, res) => {
  const schoolCode = classTermReportScope(req, res);
  if (!schoolCode) return;
  const { rows } = await query(
    'SELECT id,school_code,class_name,term_id,academic_year,roster_student_count,report_html,generated_at FROM class_term_report_documents WHERE id=$1 AND school_code=$2',
    [req.params.id, schoolCode],
  );
  if (!rows[0]) return res.status(404).json({ error: 'Consolidated class-term report not found.' });
  // Re-sanitize legacy documents at read time as well as new writes.
  return res.json({ document: { ...rows[0], report_html: sanitizeConsolidatedReportHtml(rows[0].report_html) } });
});

// ══════════════════════════════════════════
// EXCEL EXPORT (mirrors STS export)
// ══════════════════════════════════════════
router.get('/export/excel', async (req, res) => {
  const { school_code } = req.query as { school_code?: string };
  const scope = resolveAdminSchoolScope(req.user!, school_code);
  if (!scope.ok) return res.status(scope.status).json({ error: scope.error });
  const sc = scope.schoolCode;

  // Found in QA Pass 8: admin's own `school_code` is NULL (same root cause as
  // the Pass 7 contacts bug), so hitting this route with no `?school_code=`
  // used to fall through to `WHERE school_code=NULL` on every sheet — which
  // matches nothing in Postgres, not "no restriction". That silently returned
  // a real 200 with a real .xlsx attachment, just one with header-only sheets
  // and no Scores sheet at all — live-verified indistinguishable from a
  // genuine empty school. Unlike messaging contacts, this report is
  // inherently single-school (mirrors the mobile school picker), so the fix
  // here is a real error rather than admin-sees-everything.
  if (!sc) {
    return res.status(400).json({ error: 'school_code is required (e.g. "primary" or "secondary").' });
  }
  const { rows: schoolRows } = await query('SELECT code FROM schools WHERE code=$1', [sc]);
  if (!schoolRows[0]) {
    return res.status(400).json({ error: `Unknown school_code "${sc}".` });
  }

  const wb = XLSX.utils.book_new();

  // Students sheet
  const { rows: students } = await query(
    'SELECT admission_number,full_name,class_name,gender,created_at FROM students WHERE school_code=$1 ORDER BY class_name,full_name', [sc],
  );
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(students), 'Students');

  // Subjects sheet
  const { rows: subjects } = await query(
    'SELECT name,code FROM subjects WHERE school_code=$1 ORDER BY name', [sc],
  );
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(subjects), 'Subjects');

  // Terms sheet
  const { rows: terms } = await query(
    'SELECT name,academic_year,is_current,days_opened,next_term_begins FROM terms WHERE school_code=$1 ORDER BY id', [sc],
  );
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(terms), 'Terms');

  // Scores and completeness are both derived from the selected school's records.
  const { rows: currentTerm } = await query(
    'SELECT id,name FROM terms WHERE school_code=$1 AND is_current=TRUE LIMIT 1', [sc],
  );
  const { rows: allTermRows } = await query(
    'SELECT id,name,academic_year FROM terms WHERE school_code=$1 ORDER BY id', [sc],
  );
  const termIds = allTermRows.map((term: any) => Number(term.id));
  // This is the accepted LTA3 roster/curriculum calculation. Do not reconstruct expected
  // subjects from scores or duplicate its SQL here: it retains active roster members with
  // no score rows and explicitly reports curriculum_unavailable.
  const completeness = termIds.length
    ? await getStudentTermCompleteness({
        schoolCode: sc,
        termIds,
        access: { role: 'admin', userId: req.user!.id },
      })
    : [];
  const termById = new Map<number, any>(allTermRows.map((term: any) => [Number(term.id), term]));

  if (currentTerm[0]) {
    const { rows: scores } = await query(
      `SELECT st.admission_number,st.full_name,st.class_name,
              sub.name AS subject,sc.ca1,sc.ca2,sc.exam,sc.total,sc.grade,sc.teacher_remark
       FROM scores sc
       JOIN students st ON st.id=sc.student_id
       JOIN subjects sub ON sub.id=sc.subject_id
       WHERE st.school_code=$1 AND sc.term_id=$2
       ORDER BY st.class_name,st.full_name,sub.name`,
      [sc, currentTerm[0].id],
    );
    // pg returns NUMERIC as strings; written as-is they become TEXT cells ('18.00'), which
    // Excel's SUM/AVERAGE skip, so teachers' totals silently treated real marks as zero.
    // Convert entered marks to numbers. NULL (not entered) stays null, which json_to_sheet
    // leaves as a blank cell - it must never be turned into 0.
    const asNumber = (v: unknown) => (v === null || v === undefined ? null : Number(v));
    const scoreRows = scores.map(r => ({
      ...r, ca1: asNumber(r.ca1), ca2: asNumber(r.ca2), exam: asNumber(r.exam), total: asNumber(r.total),
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(scoreRows), `Scores - ${currentTerm[0].name}`);

    // Roster-driven completeness is a separate sheet: never fabricate score rows or zeroes.
    const currentCompleteness = completeness.filter(item => item.term_id === Number(currentTerm[0].id));
    const termCompletenessRows = currentCompleteness.map(item => ({
      admission_number: item.admission_number ?? '',
      full_name: item.student_name,
      class_name: item.class_name,
      term: item.term_name,
      expected_subject_count: item.expected_subject_count,
      complete_subject_count: item.complete_subject_count,
      incomplete_subject_count: item.incomplete_subject_count,
      is_complete: item.is_complete,
      status: item.status,
      incomplete_subjects: item.subjects
        .filter(subject => !subject.is_complete)
        .map(subject => `${subject.subject_name} (${subject.status}: ${subject.missing_components.join(', ')})`)
        .join('; '),
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(termCompletenessRows), 'Term Completeness');
  }

  // Aggregate only the typed service output. This follows LTA3's session contract and does not
  // duplicate the curriculum lookup or completeness SQL.
  const sessionGroups = new Map<string, { student: any; academicYear: string; entries: Array<{ term: any; item: any }> }>();
  for (const item of completeness) {
    const term = termById.get(item.term_id);
    if (!term) continue;
    const academicYear = String(term.academic_year);
    const key = `${item.student_id}:${academicYear}`;
    if (!sessionGroups.has(key)) {
      sessionGroups.set(key, { student: item, academicYear, entries: [] });
    }
    sessionGroups.get(key)!.entries.push({ term, item });
  }

  const sessionCompletenessRows = [...sessionGroups.values()].map(group => {
    const entries = [...group.entries].sort((a, b) => termRank(String(a.term.name)) - termRank(String(b.term.name)));
    if (entries.length > 3) {
      throw new Error(`Data integrity issue: ${entries.length} terms found for ${group.academicYear} — a session must have exactly 3.`);
    }
    const expectedSubjectCount = entries[0]?.item.expected_subject_count ?? 0;
    const completeSessionSubjectCount = entries.length === 3
      ? (entries[0]?.item.subjects ?? []).filter((subject: any) =>
          entries.every(({ item }) => item.subjects.some((candidate: any) =>
            candidate.subject_id === subject.subject_id && candidate.is_complete,
          )),
        ).length
      : 0;
    const session = summarizeSessionCompleteness({
      terms: entries.map(({ term }) => ({ id: Number(term.id), name: String(term.name) })),
      expectedSubjectCount,
      completedSubjectCounts: entries.map(({ item }) => item.complete_subject_count),
      completeSessionSubjectCount,
    });
    return {
      admission_number: group.student.admission_number ?? '',
      full_name: group.student.student_name,
      class_name: group.student.class_name,
      academic_year: group.academicYear,
      terms_present: session.terms_present,
      missing_term_count: session.missing_term_count,
      expected_subject_count: session.expected_subject_count,
      complete_subject_count: session.complete_subject_count,
      incomplete_subject_count: session.incomplete_subject_count,
      expected_assessments: session.expected_assessments,
      completed_assessments: session.completed_assessments,
      incomplete_assessments: session.incomplete_assessments,
      missing_term_assessments: session.missing_term_assessments,
      is_complete_session: session.is_complete_session,
      session_status: session.session_status,
      term_statuses: session.term_completeness.map(term => `${term.term_name}: ${term.status}`).join('; '),
    };
  }).sort((a,b) =>
    a.academic_year.localeCompare(b.academic_year) ||
    a.class_name.localeCompare(b.class_name) ||
    a.full_name.localeCompare(b.full_name),
  );
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sessionCompletenessRows), 'Session Completeness');

  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', `attachment; filename="school-report-${sc}-${Date.now()}.xlsx"`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  return res.send(buf);
});

// Finance (fee items, invoices, invoice status) has moved to routes/finance.ts
// entirely, gated by requireRole('finance_admin') — not this router's
// requireRole('admin'). Operations Admin (this file) has no finance access
// at all now; see finance.ts for why that's enforced explicitly rather than
// through the '*' permission wildcard this role otherwise has.

// ══════════════════════════════════════════
// TERM-ACCESS PINS (Feature A — see schema.sql's "Term-PIN gating" section
// for the locked product decisions this implements)
// ══════════════════════════════════════════
const TERM_LABELS = ['1st Term', '2nd Term', '3rd Term'];

// ── POST /admin/term-pins — generate (or re-issue) a PIN ───────────────────────
router.post('/term-pins', async (req, res) => {
  const { student_id, term_label } = req.body as { student_id?: string; term_label?: string };
  if (typeof student_id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(student_id) || !term_label) {
    return res.status(400).json({ error: 'A valid student_id and term_label are required' });
  }
  if (!TERM_LABELS.includes(term_label)) {
    return res.status(400).json({ error: `term_label must be one of: ${TERM_LABELS.join(', ')}` });
  }

  const pin = generateNumericPin();
  const result = await withTransaction(async (client) => {
    const { rows: stRows } = await client.query(
      'SELECT id FROM students WHERE id=$1 AND ($2::text IS NULL OR school_code=$2) FOR SHARE',
      [student_id, req.user!.school_code ?? null],
    );
    if (!stRows[0]) return { ok: false as const };
    const { rows } = await client.query(
      `INSERT INTO term_access_pins(student_id, term_label, pin, created_by)
       VALUES($1,$2,$3,$4)
       ON CONFLICT (student_id, term_label)
       DO UPDATE SET pin=EXCLUDED.pin, redeemed_at=NULL, created_by=EXCLUDED.created_by, created_at=now()
       RETURNING *`,
      [student_id, term_label, pin, req.user!.id],
    );
    return { ok: true as const, termPin: rows[0] };
  });
  if (!result.ok) return res.status(404).json({ error: 'Student not found' });
  return res.status(201).json({ term_pin: result.termPin });
});

// ── GET /admin/term-pins?student_id=&term_label= — view issued/redeemed status ──
// Note: this deliberately returns the live `pin` value too (not just
// redemption status) — an admin re-checking what they handed a student
// needs to be able to read it back, same as `POST /admin/users`'s
// `temporary_password` being visible to admin, not just the recipient.
router.get('/term-pins', async (req, res) => {
  const { student_id, term_label, school_code } = req.query as Record<string, string>;
  const scope = resolveAdminSchoolScope(req.user!, school_code);
  if (!scope.ok) return res.status(scope.status).json({ error: scope.error });
  if (student_id && (typeof student_id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(student_id))) {
    return res.status(400).json({ error: 'Invalid student_id' });
  }
  if (term_label && !TERM_LABELS.includes(term_label)) {
    return res.status(400).json({ error: 'Invalid term_label' });
  }
  let sql = `SELECT tp.*, st.full_name AS student_name, st.class_name
             FROM term_access_pins tp JOIN students st ON st.id=tp.student_id WHERE 1=1`;
  const params: unknown[] = [];
  if (scope.schoolCode) { params.push(scope.schoolCode); sql += ` AND st.school_code=$${params.length}`; }
  if (student_id) { params.push(student_id); sql += ` AND tp.student_id=$${params.length}`; }
  if (term_label) { params.push(term_label); sql += ` AND tp.term_label=$${params.length}`; }
  sql += ' ORDER BY st.full_name, tp.term_label';
  const { rows } = await query(sql, params);
  return res.json({ term_pins: rows });
});

// ── POST /admin/class-codes — generate (or re-issue) a class's code ────────────
router.post('/class-codes', async (req, res) => {
  const { school_code, class_name } = req.body as { school_code?: string; class_name?: string };
  const scope = resolveAdminSchoolScope(req.user!, school_code);
  if (!scope.ok) return res.status(scope.status).json({ error: scope.error });
  const sc = scope.schoolCode;
  if (!sc) return res.status(400).json({ error: 'school_code is required for global administrators' });
  if (typeof class_name !== 'string' || !class_name.trim() || class_name.trim().length > 100) {
    return res.status(400).json({ error: 'A valid class_name is required' });
  }
  const { rows: classes } = await query(
    'SELECT 1 FROM classes WHERE school_code=$1 AND name=$2',
    [sc, class_name.trim()],
  );
  if (!classes[0]) return res.status(400).json({ error: 'Unknown class for this school' });

  const code = generateNumericPin();
  // Upsert on (school_code, class_name): re-issuing (the code leaked, or a
  // fresh term) replaces the existing code and clears any lockout state,
  // rather than erroring or accumulating rows — see schema.sql's comment on
  // this table for why. Does NOT touch students.user_id for anyone who
  // already self-claimed with the old code — re-issuing only affects
  // students who haven't claimed yet.
  const { rows } = await query(
    `INSERT INTO class_access_codes(school_code, class_name, code, created_by)
     VALUES($1,$2,$3,$4)
     ON CONFLICT (school_code, class_name)
     DO UPDATE SET code=EXCLUDED.code, fail_count=0, locked_until=NULL, created_by=EXCLUDED.created_by, created_at=now()
     RETURNING *`,
    [sc, class_name.trim(), code, req.user!.id],
  );
  return res.status(201).json({ class_code: rows[0] });
});

// ── GET /admin/class-codes?school_code=&class_name= — view issued codes ────────
// Also returns claimed/unclaimed counts per class so admin can see progress
// without cross-referencing the Users list separately.
router.get('/class-codes', async (req, res) => {
  const { school_code, class_name } = req.query as Record<string, string>;
  const scope = resolveAdminSchoolScope(req.user!, school_code);
  if (!scope.ok) return res.status(scope.status).json({ error: scope.error });
  if (class_name && (typeof class_name !== 'string' || class_name.trim().length > 100)) {
    return res.status(400).json({ error: 'Invalid class_name' });
  }
  let sql = `SELECT cc.*,
                    (SELECT COUNT(*) FROM students st WHERE st.school_code=cc.school_code AND st.class_name=cc.class_name AND st.user_id IS NOT NULL) AS claimed_count,
                    (SELECT COUNT(*) FROM students st WHERE st.school_code=cc.school_code AND st.class_name=cc.class_name AND st.user_id IS NULL) AS unclaimed_count
             FROM class_access_codes cc WHERE 1=1`;
  const params: unknown[] = [];
  if (scope.schoolCode) { params.push(scope.schoolCode); sql += ` AND cc.school_code=$${params.length}`; }
  if (class_name)       { params.push(class_name);        sql += ` AND cc.class_name=$${params.length}`; }
  sql += ' ORDER BY cc.school_code, cc.class_name';
  const { rows } = await query(sql, params);
  return res.json({ class_codes: rows });
});

// ══════════════════════════════════════════
// DATABASE BACKUP (encrypted, emailed to ADMIN_LOG_RECIPIENTS)
// ══════════════════════════════════════════
router.get('/backups/status', requireGlobalAdmin, async (_req, res) => {
  return res.json(await getBackupStatus());
});

let backupRunning = false;
router.post('/backups/run', requireGlobalAdmin, async (req, res) => {
  if (backupRunning) return res.status(409).json({ error: 'A backup is already running.' });
  backupRunning = true;
  try {
    const context = auditContextFromRequest(req, { metadata: { backup_requested_by: req.user?.username ?? 'admin' } });
    await auditStrict(req.user ?? null, 'BACKUP_STARTED', 'database', undefined, 'database backup started', context);
    const r = await runBackup(req.user?.username ?? 'admin');
    await auditStrict(
      req.user ?? null, 'BACKUP_RUN', 'database', undefined,
      `${r.status}; ${r.tables} tables; ${r.rows} rows; ${r.size_bytes} bytes`,
      auditContextFromRequest(req, {
        outcome: 'success',
        metadata: { tables: r.tables, rows: r.rows, size_bytes: r.size_bytes, backup_status: r.status },
      }),
    );
    return res.json({ ...r, ...(await getBackupStatus()) });
  } catch (e: any) {
    if (e instanceof AuditPersistenceError) throw e;
    try {
      await auditStrict(
        req.user ?? null, 'BACKUP_RUN', 'database', undefined, 'database backup failed',
        auditContextFromRequest(req, { outcome: 'failure', metadata: { error_code: e?.code ?? null, error_type: e?.name ?? 'Error' } }),
      );
    } catch (auditError) {
      console.error('[audit] unable to record backup failure', auditError);
    }
    if (e instanceof BackupConfigError) return res.status(503).json({ error: e.message });
    return res.status(500).json({ error: 'Backup failed. See server logs.' });
  } finally {
    backupRunning = false;
  }
});


/**
 * Restore a rejected teacher registration to a fresh administrator review.
 * This deliberately does NOT approve the account or alter any requested
 * teacher_assignments. The pending_admin_review gate remains in place:
 * sign-in reaches only the pending-review experience, and teaching access
 * stays blocked until a separate allocation/approval.
 */
router.post('/users/:id/restore-registration', async (req, res) => {
  const result = await withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT id,username,role,school_code,is_active,pending_admin_review,revocation_reason
         FROM users WHERE id=$1 AND ($2::text IS NULL OR school_code=$2) FOR UPDATE`,
      [req.params.id, req.user!.school_code ?? null],
    );
    const target = rows[0];
    if (!target) return { status: 404 as const, error: 'User not found.' };
    if (target.role !== 'teacher') return { status: 409 as const, error: 'Only rejected teacher registrations can be restored through this action.' };
    if (target.is_active || !target.pending_admin_review || !target.revocation_reason) {
      return { status: 409 as const, error: 'Only a rejected, inactive teacher registration awaiting review can be restored.' };
    }

    await client.query(
      `UPDATE users SET is_active=TRUE,revocation_reason=NULL
        WHERE id=$1 AND pending_admin_review=TRUE`,
      [target.id],
    );
    // Remove stale login lockouts without reviving any session revoked at rejection time.
    await clearAccountThrottle(accountKeyFor(target.username), client);
    await auditInTransaction(
      client, req.user!, 'restore_rejected_teacher_registration_for_review', 'user', target.id,
      'administrator restored rejected teacher registration to fresh review; account remains unapproved and requested allocations remain unchanged',
      auditContextFromRequest(req, {
        schoolCode: target.school_code,
        metadata: {
          target_user_id: target.id,
          previous_rejection_reason: target.revocation_reason,
          pending_admin_review_retained: true,
          teacher_assignments_changed: false,
          login_throttle_cleared: true,
        },
      }),
    );
    return { status: 200 as const };
  });

  if (result.status !== 200) return res.status(result.status).json({ error: result.error });
  return res.json({ ok: true, pending_admin_review: true, login_allowed: true, teacher_dashboard_access_granted: false });
});


// ── SCHOOL-SPECIFIC EXAMINATION JURISDICTION ──────────────────────────────────
// State registration is stored per school. Submission is pending by default;
// only a global administrator can verify it. No state is inferred from address.
router.get('/school-jurisdiction', requireGlobalAdmin, async (req, res) => {
  const requestedSchool = typeof req.query.school_code === 'string' ? req.query.school_code.trim() : undefined;
  const scope = resolveAdminSchoolScope(req.user!, requestedSchool);
  if (!scope.ok) return res.status(scope.status).json({ error: scope.error });
  if (!req.user?.school_code || !scope.schoolCode) return res.status(400).json({ error: 'Select a school before accessing jurisdiction records.' });
  const schoolCode = scope.schoolCode;
  try {
    const { rows } = await query(
      `SELECT s.code AS school_code, s.name AS school_name, j.country_code, j.state_code,
              j.verification_status, j.source_reference, j.verified_by, j.verified_at,
              j.created_at, j.updated_at
         FROM public.schools s
         LEFT JOIN public.school_state_jurisdictions j ON j.school_code=s.code
        WHERE s.code=$1`,
      [schoolCode],
    );
    if (!rows[0]) return res.status(404).json({ error: 'School not found.' });
    return res.json({ jurisdiction: rows[0] });
  } catch (error: any) {
    if (error?.code === '42P01') return res.status(503).json({ error: 'School jurisdiction storage is not installed. Apply migration 0036.' });
    throw error;
  }
});

router.put('/school-jurisdiction', requireGlobalAdmin, async (req, res) => {
  const body = req.body ?? {};
  const requestedSchool = typeof body.school_code === 'string' ? body.school_code.trim() : undefined;
  const scope = resolveAdminSchoolScope(req.user!, requestedSchool);
  if (!scope.ok) return res.status(scope.status).json({ error: scope.error });
  if (!req.user?.school_code || !scope.schoolCode) return res.status(400).json({ error: 'Select a school before managing jurisdiction records.' });
  const schoolCode = scope.schoolCode;
  const stateCode = typeof body.state_code === 'string' ? body.state_code.trim().toUpperCase() : '';
  const sourceReference = typeof body.source_reference === 'string' ? body.source_reference.trim() : '';
  const supportedStates = new Set(["NG-AB","NG-AD","NG-AK","NG-AN","NG-BA","NG-BY","NG-BE","NG-BO","NG-CR","NG-DE","NG-EB","NG-ED","NG-EK","NG-EN","NG-FC","NG-GO","NG-IM","NG-JI","NG-KD","NG-KN","NG-KT","NG-KE","NG-KO","NG-KW","NG-LA","NG-NA","NG-NI","NG-OG","NG-ON","NG-OS","NG-OY","NG-PL","NG-RI","NG-SO","NG-TA","NG-YO","NG-ZA"]);
  if (!requestedSchool || !supportedStates.has(stateCode) ||
      Object.keys(body).some(key => !['school_code', 'state_code', 'source_reference'].includes(key)) ||
      sourceReference.length > 1000) {
    return res.status(400).json({ error: 'Provide the selected school_code, a supported Nigerian state_code, and an optional source_reference.' });
  }
  try {
    const result = await withTransaction(async client => {
      const { rows: schoolRows } = await client.query('SELECT code FROM public.schools WHERE code=$1 FOR UPDATE', [schoolCode]);
      if (!schoolRows[0]) return { status: 404 as const };
      const { rows } = await client.query(
        `INSERT INTO public.school_state_jurisdictions
           (school_code, country_code, state_code, verification_status, source_reference, verified_by, verified_at, updated_at)
         VALUES ($1, 'NG', $2, 'PENDING', NULLIF($3,''), NULL, NULL, now())
         ON CONFLICT (school_code) DO UPDATE
           SET state_code=EXCLUDED.state_code, verification_status='PENDING',
               source_reference=EXCLUDED.source_reference, verified_by=NULL, verified_at=NULL, updated_at=now()
         RETURNING school_code, country_code, state_code, verification_status, source_reference, verified_by, verified_at`,
        [schoolCode, stateCode, sourceReference],
      );
      await auditInTransaction(
        client, req.user!, 'submit_school_examination_jurisdiction', 'school_state_jurisdiction', schoolCode,
        'school state jurisdiction submitted for independent verification',
        auditContextFromRequest(req, { schoolCode, metadata: { state_code: stateCode, verification_status: 'PENDING' } }),
      );
      return { status: 200 as const, jurisdiction: rows[0] };
    });
    if (result.status === 404) return res.status(404).json({ error: 'School not found.' });
    return res.json({ jurisdiction: result.jurisdiction });
  } catch (error: any) {
    if (error?.code === '42P01') return res.status(503).json({ error: 'School jurisdiction storage is not installed. Apply migration 0036.' });
    throw error;
  }
});

router.post('/school-jurisdiction/verify', requireGlobalAdmin, async (req, res) => {
  const body = req.body ?? {};
  const requestedSchool = typeof body.school_code === 'string' ? body.school_code.trim() : undefined;
  const scope = resolveAdminSchoolScope(req.user!, requestedSchool);
  if (!scope.ok) return res.status(scope.status).json({ error: scope.error });
  if (!req.user?.school_code || !scope.schoolCode) return res.status(400).json({ error: 'Select a school before verifying jurisdiction records.' });
  const schoolCode = scope.schoolCode;
  if (!requestedSchool || Object.keys(body).some(key => key !== 'school_code')) {
    return res.status(400).json({ error: 'Provide only the selected school_code.' });
  }
  try {
    const result = await withTransaction(async client => {
      const { rows } = await client.query(
        `SELECT school_code, state_code, verification_status, source_reference
           FROM public.school_state_jurisdictions WHERE school_code=$1 FOR UPDATE`,
        [schoolCode],
      );
      const current = rows[0];
      if (!current) return { status: 404 as const };
      if (!current.source_reference) return { status: 409 as const };
      const { rows: updated } = await client.query(
        `UPDATE public.school_state_jurisdictions
            SET verification_status='VERIFIED', verified_by=$2, verified_at=now(), updated_at=now()
          WHERE school_code=$1
          RETURNING school_code, country_code, state_code, verification_status, source_reference, verified_by, verified_at`,
        [schoolCode, req.user!.id],
      );
      await auditInTransaction(
        client, req.user!, 'verify_school_examination_jurisdiction', 'school_state_jurisdiction', schoolCode,
        'school state jurisdiction independently verified',
        auditContextFromRequest(req, { schoolCode, metadata: { state_code: current.state_code, verification_status: 'VERIFIED' } }),
      );
      return { status: 200 as const, jurisdiction: updated[0] };
    });
    if (result.status === 404) return res.status(404).json({ error: 'School jurisdiction not found.' });
    if (result.status === 409) return res.status(409).json({ error: 'A source reference is required before jurisdiction verification.' });
    return res.json({ jurisdiction: result.jurisdiction });
  } catch (error: any) {
    if (error?.code === '42P01') return res.status(503).json({ error: 'School jurisdiction storage is not installed. Apply migration 0036.' });
    throw error;
  }
});

export default router;
