// T-003A-01: the single source of teacher permissions.
//
// Teacher access derives ONLY from approved rows in teacher_assignments. The legacy
// users.assigned_class / assigned_class_names / assigned_subject_ids fields and the
// teacher_subjects / teacher_class_subjects tables are never read here.
//
// Rules:
//  - class_teacher assignment: access to that class and every subject in it.
//  - subject_teacher assignment: access to that exact (class, subject) pair only.
//  - A teacher's permissions are the union of their approved rows. Class-teacher authority
//    is never inferred from a subject assignment, and is evaluated per class.
//  - Only status = 'approved' grants anything (pending/review_required/rejected/inactive do not).
//  - Every lookup is bound to the caller's school_code.
//
// Mark-overwrite policy (Option A, live approved rows): a subject-only teacher (no approved
// class_teacher row for that class) may not overwrite a mark authored by an administrator, or
// by a user who CURRENTLY holds an approved class_teacher assignment for that exact class.
// If that assignment is later revoked the mark becomes overwritable (accepted Stage 1 limit).

export interface Queryable {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>;
}

export interface TeacherGrants {
  schoolCode: string | null;
  /** Class names where the teacher holds an approved class_teacher assignment. */
  classTeacherClasses: string[];
  /** Class name -> subject ids from approved subject_teacher assignments. */
  subjectGrants: Record<string, number[]>;
}

export const NO_TEACHER_GRANTS: TeacherGrants = { schoolCode: null, classTeacherClasses: [], subjectGrants: {} };

/** Load approved assignments for one teacher inside one school. Pass a PoolClient to read within a transaction. */
export async function loadTeacherGrants(db: Queryable, userId: string, schoolCode: string | null | undefined): Promise<TeacherGrants> {
  if (!userId || !schoolCode) return { ...NO_TEACHER_GRANTS };
  const { rows } = await db.query(
    `SELECT ta.role, ta.subject_id, c.name AS class_name
       FROM teacher_assignments ta
       JOIN classes c ON c.id = ta.class_id AND c.school_code = ta.school_code
      WHERE ta.user_id = $1 AND ta.school_code = $2 AND ta.status = 'approved'`,
    [userId, schoolCode],
  );
  const classTeacher = new Set<string>();
  const subjectGrants: Record<string, Set<number>> = {};
  for (const r of rows) {
    if (r.role === 'class_teacher') classTeacher.add(r.class_name);
    else if (r.role === 'subject_teacher' && r.subject_id != null) {
      (subjectGrants[r.class_name] ??= new Set()).add(Number(r.subject_id));
    }
  }
  return {
    schoolCode,
    classTeacherClasses: [...classTeacher],
    subjectGrants: Object.fromEntries(Object.entries(subjectGrants).map(([k, v]) => [k, [...v]])),
  };
}

export function hasApprovedAssignments(g: TeacherGrants): boolean {
  return g.classTeacherClasses.length > 0 || Object.keys(g.subjectGrants).length > 0;
}

/** Every class the teacher may see: class-teacher classes plus classes with a subject grant. */
export function accessibleClasses(g: TeacherGrants): string[] {
  return [...new Set([...g.classTeacherClasses, ...Object.keys(g.subjectGrants)])];
}

export function isClassTeacherFor(g: TeacherGrants, className: string): boolean {
  return g.classTeacherClasses.includes(className);
}

/** True when the teacher has access to the class only through subject assignments. */
export function isSubjectOnlyFor(g: TeacherGrants, className: string): boolean {
  return !isClassTeacherFor(g, className) && (g.subjectGrants[className]?.length ?? 0) > 0;
}

/** null = every subject in the class (class teacher); otherwise the exact subject ids (possibly empty). */
export function subjectScopeForClass(g: TeacherGrants, className: string): number[] | null {
  if (isClassTeacherFor(g, className)) return null;
  return g.subjectGrants[className] ?? [];
}

export function canAccessClass(g: TeacherGrants, className: string): boolean {
  return isClassTeacherFor(g, className) || (g.subjectGrants[className]?.length ?? 0) > 0;
}

export function canWriteScore(g: TeacherGrants, className: string, subjectId: number): boolean {
  if (isClassTeacherFor(g, className)) return true;
  return (g.subjectGrants[className] ?? []).includes(subjectId);
}

/**
 * Whether a mark authored by `authorId` is protected from a subject-only teacher in this class:
 * the author is an administrator, or currently holds an approved class_teacher assignment for
 * exactly this class in this school. Author role comes from users.role and teacher_assignments
 * only, never from legacy teacher fields. A missing author (NULL) is not protected.
 */
export async function isMarkAuthorProtected(
  db: Queryable,
  authorId: string | null | undefined,
  schoolCode: string,
  className: string,
): Promise<boolean> {
  if (!authorId) return false;
  const { rows } = await db.query(
    `SELECT (u.role = 'admin') AS is_admin,
            EXISTS (
              SELECT 1 FROM teacher_assignments ta
                JOIN classes c ON c.id = ta.class_id AND c.school_code = ta.school_code
               WHERE ta.user_id = u.id AND ta.school_code = $2 AND c.name = $3
                 AND ta.role = 'class_teacher' AND ta.status = 'approved'
            ) AS is_class_teacher
       FROM users u WHERE u.id = $1`,
    [authorId, schoolCode, className],
  );
  const r = rows[0];
  return !!r && (r.is_admin === true || r.is_class_teacher === true);
}

// ── Operation-level authorisation ────────────────────────────────────────────────────────
//
// Operations map to the policy in docs/audits/T-003-teacher-role-permissions-audit.md §2/§9:
//  - class.view / scores.read / scores.write: class teacher (every subject in the class) or a
//    subject teacher for the exact (class, subject) pair. class.view needs ANY approved access to
//    the class (a subject teacher needs the class roster to enter marks); scores.* need a subject.
//  - class-teacher functions (attendance, remarks, student/roster management, parent contact):
//    approved class_teacher assignment for that exact class ONLY. A subject assignment never
//    grants them.

export type TeacherOperation =
  | 'class.view'
  | 'scores.read'
  | 'scores.write'
  | 'attendance.read'
  | 'attendance.write'
  | 'students.manage'
  | 'remarks.write'
  | 'parents.contact';

const CLASS_TEACHER_ONLY: ReadonlySet<TeacherOperation> = new Set<TeacherOperation>([
  'attendance.read', 'attendance.write', 'students.manage', 'remarks.write', 'parents.contact',
]);

/** Pure decision over already-loaded grants. Unknown operations are denied. */
export function isTeacherAuthorized(
  g: TeacherGrants,
  operation: TeacherOperation,
  className: string,
  subjectId?: number | null,
): boolean {
  if (CLASS_TEACHER_ONLY.has(operation)) return isClassTeacherFor(g, className);
  switch (operation) {
    case 'class.view':
      return canAccessClass(g, className);
    case 'scores.read':
    case 'scores.write':
      return typeof subjectId === 'number' && Number.isSafeInteger(subjectId) && canWriteScore(g, className, subjectId);
    default:
      return false;
  }
}

export interface AuthorizationActor {
  id: string;
  role: string;
  /** The school the request operates in: the teacher's own school, or an admin's effective school. */
  school_code: string | null | undefined;
}

export type AuthorizationDecision =
  | { allowed: true; className: string; subjectId: number | null; via: 'admin' | 'class_teacher' | 'subject_teacher' }
  | { allowed: false; reason: 'no_school' | 'invalid_ids' | 'class_not_in_school' | 'subject_not_in_school' | 'role_not_permitted' | 'not_assigned' };

function positiveInt(v: unknown): number | null {
  const n = typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : v;
  return typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? n : null;
}

/**
 * Authorise an operation on class/subject IDs supplied by a client. The IDs are never trusted:
 * the class (and subject) are re-read from the database bound to the actor's school, and a teacher
 * additionally needs an approved assignment (teacher_assignments) covering them.
 *
 * Administrators keep their existing authority (they are not assignment-gated) but are still held
 * to the school boundary: a class or subject outside the effective school is refused for everyone.
 * Any other role is refused.
 */
export async function authorizeTeacherOperation(
  db: Queryable,
  actor: AuthorizationActor,
  req: { operation: TeacherOperation; classId: unknown; subjectId?: unknown },
): Promise<AuthorizationDecision> {
  const school = typeof actor.school_code === 'string' && actor.school_code ? actor.school_code : null;
  if (!school) return { allowed: false, reason: 'no_school' };
  if (actor.role !== 'teacher' && actor.role !== 'admin') return { allowed: false, reason: 'role_not_permitted' };

  const classId = positiveInt(req.classId);
  const wantsSubject = req.subjectId !== undefined && req.subjectId !== null;
  const subjectId = wantsSubject ? positiveInt(req.subjectId) : null;
  if (classId === null || (wantsSubject && subjectId === null)) return { allowed: false, reason: 'invalid_ids' };

  const { rows: classRows } = await db.query('SELECT name FROM classes WHERE id = $1 AND school_code = $2', [classId, school]);
  if (!classRows[0]) return { allowed: false, reason: 'class_not_in_school' };
  const className = String(classRows[0].name);

  if (subjectId !== null) {
    const { rows } = await db.query('SELECT 1 FROM subjects WHERE id = $1 AND school_code = $2', [subjectId, school]);
    if (!rows[0]) return { allowed: false, reason: 'subject_not_in_school' };
  }

  if (actor.role === 'admin') return { allowed: true, className, subjectId, via: 'admin' };

  const grants = await loadTeacherGrants(db, actor.id, school);
  if (!isTeacherAuthorized(grants, req.operation, className, subjectId)) return { allowed: false, reason: 'not_assigned' };
  return { allowed: true, className, subjectId, via: isClassTeacherFor(grants, className) ? 'class_teacher' : 'subject_teacher' };
}

export interface TeacherClassAccess {
  classId: number;
  className: string;
  classTeacher: boolean;
  /** null = every subject in the class (class teacher); otherwise the exact approved subject ids. */
  subjectIds: number[] | null;
}

/** Which classes (and subjects within them) a teacher may access, by approved assignments in their school. */
export async function listTeacherAccess(db: Queryable, userId: string, schoolCode: string | null | undefined): Promise<TeacherClassAccess[]> {
  if (!userId || !schoolCode) return [];
  const { rows } = await db.query(
    `SELECT ta.class_id, c.name AS class_name, ta.role, ta.subject_id
       FROM teacher_assignments ta
       JOIN classes c ON c.id = ta.class_id AND c.school_code = ta.school_code
      WHERE ta.user_id = $1 AND ta.school_code = $2 AND ta.status = 'approved'
      ORDER BY c.name, ta.subject_id NULLS FIRST`,
    [userId, schoolCode],
  );
  const byClass = new Map<number, TeacherClassAccess>();
  for (const r of rows) {
    const id = Number(r.class_id);
    const entry = byClass.get(id) ?? { classId: id, className: String(r.class_name), classTeacher: false, subjectIds: [] as number[] | null };
    if (r.role === 'class_teacher') { entry.classTeacher = true; entry.subjectIds = null; }
    else if (r.role === 'subject_teacher' && r.subject_id != null && entry.subjectIds) entry.subjectIds.push(Number(r.subject_id));
    byClass.set(id, entry);
  }
  return [...byClass.values()];
}
