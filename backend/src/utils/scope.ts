import { query } from '../db/pool.js';
import type { AuthUser } from '../types/index.js';
import { assignedTeacherClasses, assignedTeacherSubjectsForClass } from './studentRosterScope.js';
import { isTeacherAuthorized, loadTeacherGrants, type TeacherGrants, type TeacherOperation } from './teacherAuthorization.js';

/**
 * Every teacher-write endpoint (scores, attendance, class-records,
 * weekly-efforts) trusted `requirePerm('X.write')` alone to gate access —
 * but that permission is the same for *every* teacher in *every* school.
 * Nothing checked that the student_id being written actually belongs to the
 * calling teacher's own school (or class, when the teacher is assigned to
 * one). In practice that meant any teacher could silently overwrite any
 * other school's students' scores/attendance/remarks just by knowing (or
 * guessing/enumerating) a student_id — found live in QA Pass 4 by using a
 * primary-school teacher's login to write a bogus score onto a secondary-
 * school student.
 *
 * `termId` is optional and, when given, also enforces class locks (see the
 * `class_locks` table / academic.ts's `/class-locks` routes): a class
 * teacher (or admin) can "close" a class's records for a term, and while
 * that lock is in place every write to that class — including by the class
 * teacher herself — is rejected until it's unlocked again. Added at the
 * school owner's request as a simpler, deliberate alternative to per-record
 * conflict detection: instead of resolving collisions after the fact, staff
 * get a way to stop new writes altogether once a class's records are final
 * for the term. Every one of this function's four call sites already has a
 * term_id in hand, so this is the one place to enforce it rather than
 * duplicating the check in each route.
 *
 * Global administrators (school_code NULL) are unrestricted and can write
 * past a lock — e.g. to make a correction the class teacher isn't available
 * to unlock for. School-bound administrators are restricted to their own
 * school, but can still write past a class lock. With one exception: a
 * soft-deleted student (see `students.deleted_at` / `deleted_by`, added
 * alongside the DELETE /students/:id soft-delete + admin-restore change) is
 * treated as not-found for every write path, including for admin. This
 * isn't a scoping gap — admin has its own dedicated restore route
 * (`POST /students/:id/restore`) precisely so a deleted record is never
 * silently written to again by accident; it must be explicitly brought back
 * first. Returns null when the write is allowed, or a {status, error} pair
 * to send back as-is when it isn't.
 */
/**
 * A student record and every academic record written for it must reference
 * a term owned by the same school. The FK on term_id alone only proves that
 * the term exists; it does not enforce tenant consistency.
 */
export async function checkTermSchoolScope(
  schoolCode: string | null,
  termId: number,
): Promise<{ status: number; error: string } | null> {
  if (!Number.isSafeInteger(termId) || termId <= 0) {
    return { status: 400, error: 'A valid term_id is required' };
  }
  if (!schoolCode) {
    return { status: 400, error: 'A school is required to validate this term' };
  }

  const { rows } = await query('SELECT school_code FROM terms WHERE id=$1', [termId]);
  if (!rows[0]) return { status: 404, error: 'Term not found' };
  if (rows[0].school_code !== schoolCode) {
    return { status: 400, error: 'The selected term belongs to a different school than the student.' };
  }
  return null;
}

export async function checkTeacherStudentScope(
  user: AuthUser,
  studentId: string,
  termId?: number,
): Promise<{ status: number; error: string } | null> {
  const { rows } = await query(
    'SELECT school_code, class_name, deleted_at FROM students WHERE id=$1', [studentId],
  );
  const student = rows[0];
  if (!student) return { status: 404, error: 'Student not found' };
  if (student.deleted_at) return { status: 404, error: 'Student not found' };

  // A school-bound admin is scoped just like other school users; only a
  // global admin (school_code NULL) bypasses the tenant check.
  if (user.role === 'admin' && user.school_code && student.school_code !== user.school_code) {
    return { status: 404, error: 'Student not found' };
  }

  if (termId !== undefined) {
    const termScopeError = await checkTermSchoolScope(student.school_code, termId);
    if (termScopeError) return termScopeError;
  }

  // Score, attendance and report mutations are only valid for physical
  // report-roster students. Online-only learning profiles have no membership.
  const { rows: rosterRows } = await query(
    `SELECT class_name FROM report_roster_memberships
     WHERE student_id=$1 AND status='active'`,
    [studentId],
  );
  const reportClassName = rosterRows[0]?.class_name as string | undefined;
  if (!reportClassName) return { status: 404, error: 'Student is not in an active physical report roster' };

  if (user.role === 'admin') return null;
  if (user.role !== 'teacher') {
    // Shouldn't happen — the routes calling this are already gated by
    // requirePerm to teacher/admin only — but fail closed just in case.
    return { status: 403, error: 'Not authorized to write records for this student' };
  }

  if (student.school_code !== user.school_code) {
    return { status: 403, error: "You can't write records for a student outside your school" };
  }
  const allowedClasses = assignedTeacherClasses(user);
  if (!user.assigned_class || !allowedClasses.length) {
    return { status: 403, error: 'This action requires an assigned physical class.' };
  }
  if (!allowedClasses.includes(reportClassName)) {
    return { status: 403, error: "You can't write report remarks outside your assigned physical classes" };
  }

  if (termId !== undefined) {
    const lockError = await classLockViolation(student.school_code, reportClassName, termId);
    if (lockError) return lockError;
  }
  return null;
}

/** Class-lock safeguard shared by every teacher write guard: a locked class is frozen for the term. */
async function classLockViolation(
  schoolCode: string,
  className: string,
  termId: number,
): Promise<{ status: number; error: string } | null> {
  const { rows: lockRows } = await query(
    `SELECT cl.locked_at, u.full_name AS locked_by_name
     FROM class_locks cl LEFT JOIN users u ON u.id = cl.locked_by
     WHERE cl.school_code=$1 AND cl.class_name=$2 AND cl.term_id=$3`,
    [schoolCode, className, termId],
  );
  const lock = lockRows[0];
  if (!lock) return null;
  const who = lock.locked_by_name ?? 'a class teacher';
  const when = new Date(lock.locked_at).toLocaleDateString();
  return {
    status: 403,
    error: `${className}'s records for this term were locked by ${who} on ${when}. Ask an admin to unlock before making changes.`,
  };
}

/**
 * T-003A-04: authorise a class-teacher write (attendance or class-level report remark) for one
 * student in one term. Everything is read from the database, never from the request: the student's
 * school, soft-delete state, ACTIVE report-roster class, the term's school, and the class lock.
 * A teacher needs an APPROVED class_teacher assignment (teacher_assignments) for exactly that class
 * in their own school. Subject-only assignments, other-class assignments, pending/review_required/
 * rejected/inactive assignments and the legacy assigned_class fields all fail. Administrators keep
 * their authority (a school-bound admin is pinned to their school) and may still write past a class
 * lock, exactly as before. Pass `grants` to reuse one load across a batch.
 */


/**
 * Revalidate and lock a student write scope inside the caller's transaction.
 * Lock order is student -> active roster membership -> term -> class -> approved
 * assignment -> class lock. Roster moves, assignment revocations, term changes,
 * and class-lock changes therefore serialize with the protected write.
 */
export async function checkTransactionalStudentWriteScope(
  client: import('pg').PoolClient,
  user: AuthUser,
  studentId: string,
  operation: 'attendance.write' | 'report_remarks.write' | 'students.edit',
  termId?: number,
): Promise<{ status: number; error: string } | null> {
  const { rows: studentRows } = await client.query(
    'SELECT id, school_code, deleted_at FROM students WHERE id=$1 FOR UPDATE',
    [studentId],
  );
  const student = studentRows[0];
  if (!student || student.deleted_at) return { status: 404, error: 'Student not found' };
  const { rows: schoolRows } = await client.query(
    'SELECT code FROM schools WHERE code=$1 FOR SHARE',
    [student.school_code],
  );
  if (!schoolRows[0]) return { status: 404, error: 'Student school not found' };
  if (user.role === 'admin' && user.school_code && student.school_code !== user.school_code) {
    return { status: 404, error: 'Student not found' };
  }

  const { rows: rosterRows } = await client.query(
    `SELECT class_name FROM report_roster_memberships
      WHERE student_id=$1 AND status='active'
      ORDER BY class_name FOR UPDATE`,
    [studentId],
  );
  const className = rosterRows[0]?.class_name as string | undefined;
  if (!className) return { status: 404, error: 'Student is not in an active physical report roster' };
  // Preserve the established teacher boundary response before resolving a class
  // in another school's catalogue (which may legitimately have a different name).
  if (user.role === 'teacher' && (!user.school_code || student.school_code !== user.school_code)) {
    return { status: 403, error: "You can't write records for a student outside your school" };
  }

  if (termId !== undefined) {
    if (!Number.isSafeInteger(termId) || termId <= 0) return { status: 400, error: 'A valid term_id is required' };
    const { rows: termRows } = await client.query(
      'SELECT school_code FROM terms WHERE id=$1 FOR SHARE', [termId],
    );
    if (!termRows[0]) return { status: 404, error: 'Term not found' };
    if (termRows[0].school_code !== student.school_code) {
      return { status: 400, error: 'The selected term belongs to a different school than the student.' };
    }
  }

  const { rows: classRows } = await client.query(
    'SELECT id FROM classes WHERE school_code=$1 AND name=$2 FOR SHARE',
    [student.school_code, className],
  );
  if (!classRows[0]) return { status: 404, error: 'Student is not in an active physical report roster' };

  if (user.role === 'admin') return null;
  if (user.role !== 'teacher') return { status: 403, error: 'Not authorized to write records for this student' };

  const { rows: assignments } = await client.query(
    `SELECT ta.id FROM teacher_assignments ta
      WHERE ta.user_id=$1 AND ta.school_code=$2 AND ta.class_id=$3
        AND ta.role='class_teacher' AND ta.status='approved'
      ORDER BY ta.id FOR SHARE`,
    [user.id, user.school_code, classRows[0].id],
  );
  if (!assignments.length) {
    const message = operation === 'attendance.write'
      ? 'Only a class teacher approved for this physical class can record its attendance.'
      : operation === 'report_remarks.write'
        ? 'Only a class teacher approved for this physical class can write its report remarks.'
        : 'Only a class teacher approved for this physical class can change this student record.';
    return { status: 403, error: message };
  }

  // Mandatory class-progression gate: a class teacher must record the student's
  // promote/retain decision for the school's current academic year before any
  // physical reporting write (attendance or class-teacher remarks). The check
  // runs in the same transaction as the attempted write.
  if (operation === 'attendance.write' || operation === 'report_remarks.write') {
    const { rows: currentTerms } = await client.query(
      'SELECT academic_year FROM terms WHERE school_code=$1 AND is_current=TRUE ORDER BY id DESC LIMIT 1 FOR SHARE',
      [student.school_code],
    );
    const academicYear = String(currentTerms[0]?.academic_year ?? '(no current term)');
    const { rows: decisions } = await client.query(
      `SELECT details->>'decision' AS decision
         FROM report_roster_membership_events
        WHERE student_id=$1 AND details->>'academic_year'=$2
        ORDER BY id DESC LIMIT 1`,
      [studentId, academicYear],
    );
    const decision = decisions[0]?.decision;
    if (!['promote', 'retain', 'promoted_in'].includes(String(decision ?? ''))) {
      return {
        status: 409,
        error: 'Class progression must be completed and saved for this student before attendance or class-teacher reporting can be recorded.',
      };
    }
  }

  if (termId !== undefined && operation !== 'students.edit') {
    const { rows: lockRows } = await client.query(
      `SELECT cl.locked_at, u.full_name AS locked_by_name
         FROM class_locks cl LEFT JOIN users u ON u.id=cl.locked_by
        WHERE cl.school_code=$1 AND cl.class_name=$2 AND cl.term_id=$3
        FOR SHARE OF cl`,
      [student.school_code, className, termId],
    );
    if (lockRows[0]) {
      const who = lockRows[0].locked_by_name ?? 'a class teacher';
      const when = new Date(lockRows[0].locked_at).toLocaleDateString();
      return { status: 403, error: `${className}'s records for this term were locked by ${who} on ${when}. Ask an admin to unlock before making changes.` };
    }
  }
  return null;
}

export async function checkTeacherClassTermOperationScope(
  user: AuthUser,
  studentId: string,
  termId: number,
  operation: Extract<TeacherOperation, 'attendance.write' | 'report_remarks.write'>,
  grants?: TeacherGrants,
): Promise<{ status: number; error: string } | null> {
  const { rows } = await query('SELECT school_code, deleted_at FROM students WHERE id=$1', [studentId]);
  const student = rows[0];
  if (!student || student.deleted_at) return { status: 404, error: 'Student not found' };
  if (user.role === 'admin' && user.school_code && student.school_code !== user.school_code) {
    return { status: 404, error: 'Student not found' };
  }
  const termScopeError = await checkTermSchoolScope(student.school_code, termId);
  if (termScopeError) return termScopeError;

  const { rows: rosterRows } = await query(
    `SELECT class_name FROM report_roster_memberships WHERE student_id=$1 AND status='active'`, [studentId],
  );
  const reportClassName = rosterRows[0]?.class_name as string | undefined;
  if (!reportClassName) return { status: 404, error: 'Student is not in an active physical report roster' };

  if (user.role === 'admin') return null;
  if (user.role !== 'teacher') return { status: 403, error: 'Not authorized to write records for this student' };
  if (!user.school_code || student.school_code !== user.school_code) {
    return { status: 403, error: "You can't write records for a student outside your school" };
  }
  const effective = grants ?? await loadTeacherGrants({ query }, user.id, user.school_code);
  if (!isTeacherAuthorized(effective, operation, reportClassName)) {
    return {
      status: 403,
      error: operation === 'attendance.write'
        ? 'Only a class teacher approved for this physical class can record its attendance.'
        : 'Only a class teacher approved for this physical class can write its report remarks.',
    };
  }
  return classLockViolation(student.school_code, reportClassName, termId);
}

/**
 * Student-record operations for teachers (T-003A-03) are authorised ONLY by approved
 * teacher_assignments, through checkTeacherStudentOperationScope() and checkTeacherRosterScope()
 * below. There is deliberately no teacher delete scope: permanent deletion (DELETE /students/:id) is
 * administrator-only, and class-teacher roster removal is the 'students.remove' roster operation.
 */

/**
 * Gates POST /students — creating a brand-new roster entry. Distinct from
 * checkTeacherStudentScope() above because that function looks up an
 * *existing* student row to check the requester against; a create has no
 * row to look up yet, only the target school_code/class_name the request is
 * asking to create the student in.
 *
 * Found by live-testing this route directly (not caught by any unit test or
 * type-check): POST /students had no scope check at all — gated only on
 * the generic grades.write permission every teacher has — so a teacher
 * assigned to one class could create a student in a completely different
 * class, or even in the OTHER SCHOOL entirely. Confirmed via a real request:
 * a primary-school, Grade-1-only teacher successfully created student
 * records in Grade 2 and in the secondary school, both of which returned
 * 201 before this fix. That's a direct violation of the school-isolation
 * rule this app is supposed to enforce everywhere (see scope.ts's other
 * checks, all of which already refuse cross-school access one way or
 * another) — this was simply a gap none of them covered, since none of them
 * happen to run on a create with no existing row.
 *
 * A school-bound administrator is pinned to their own school; only a global
 * administrator (school_code NULL) may create a student in either school.
 * T-003A-03: a teacher may create a student only in a class where they hold an approved
 * class_teacher assignment (teacher_assignments), in their own school. See the body.
 */
export async function checkTeacherRosterScope(
  user: AuthUser,
  target: { school_code: string; class_name: string },
): Promise<{ status: number; error: string } | null> {
  if (user.role === 'admin') {
    if (user.school_code && target.school_code !== user.school_code) {
      return { status: 403, error: "You can't create a student outside your own school" };
    }
    return null;
  }
  if (user.role !== 'teacher') {
    return { status: 403, error: 'Not authorized to create student records' };
  }
  if (!user.school_code || target.school_code !== user.school_code) {
    return { status: 403, error: "You can't create a student outside your own school" };
  }
  // T-003A-03: only an approved class_teacher assignment for exactly this class in the teacher's
  // own school permits creating a student there. Subject assignments and the legacy
  // assigned_class / assigned_class_names fields grant nothing.
  const grants = await loadTeacherGrants({ query }, user.id, user.school_code);
  if (!grants.classTeacherClasses.length) {
    return { status: 403, error: 'Creating physical report-roster students requires an approved class-teacher assignment.' };
  }
  if (!isTeacherAuthorized(grants, 'students.create', target.class_name)) {
    return { status: 403, error: "You can't create a student outside the classes you are approved to teach as a class teacher" };
  }
  return null;
}

/**
 * Authorise one teacher operation on an EXISTING student (currently 'students.edit'). The student's
 * school and ACTIVE report-roster class are read from the database - never from the request - and a
 * teacher needs an approved class_teacher assignment for exactly that class in their own school.
 * A subject-only assignment, a class-teacher assignment for a different class, a pending/inactive/
 * rejected assignment, and the legacy teacher fields all fail. Administrators keep their authority
 * (a school-bound admin is pinned to their school); a soft-deleted student or one with no active
 * roster membership is not found for anyone. Independent of checkTeacherStudentScope(), which other
 * route groups (scores, attendance) rely on and which is intentionally left unchanged.
 */
export async function checkTeacherStudentOperationScope(
  user: AuthUser,
  studentId: string,
  operation: Extract<TeacherOperation, 'students.edit'>,
): Promise<{ status: number; error: string } | null> {
  const { rows } = await query(
    'SELECT school_code, deleted_at FROM students WHERE id=$1', [studentId],
  );
  const student = rows[0];
  if (!student || student.deleted_at) return { status: 404, error: 'Student not found' };
  if (user.role === 'admin' && user.school_code && student.school_code !== user.school_code) {
    return { status: 404, error: 'Student not found' };
  }
  const { rows: rosterRows } = await query(
    `SELECT class_name FROM report_roster_memberships WHERE student_id=$1 AND status='active'`, [studentId],
  );
  const reportClassName = rosterRows[0]?.class_name as string | undefined;
  if (!reportClassName) return { status: 404, error: 'Student is not in an active physical report roster' };

  if (user.role === 'admin') return null;
  if (user.role !== 'teacher') return { status: 403, error: 'Not authorized to change this student record' };
  if (!user.school_code || student.school_code !== user.school_code) {
    return { status: 403, error: "You can't change a student outside your school" };
  }
  const grants = await loadTeacherGrants({ query }, user.id, user.school_code);
  if (!isTeacherAuthorized(grants, operation, reportClassName)) {
    return { status: 403, error: 'Only a class teacher approved for this physical class can change this student record.' };
  }
  return null;
}

/**
 * Gates POST /learning/materials, /learning/questions, and
 * /learning/assessments. Previously these only checked `materials.write` /
 * `questions.write` / `assessments.create` — permissions every teacher has
 * regardless of which class or subject they're actually assigned to — so any
 * teacher in a school could publish a material or schedule an assessment for
 * any class, in any subject, whether or not they teach it.
 *
 * A class teacher may publish for any subject in their assigned class(es).
 * A subject-only teacher must have an explicit teacher_class_subjects grant
 * for the exact target class and subject. A subject assignment in one class
 * never grants access to the same subject in another class. Subject-only
 * teachers cannot create classless subject content because no class-specific
 * grant can authorise that target. Unassigned teachers fail closed.
 *
 * Deliberately kept separate from checkTeacherStudentScope() (and its
 * checkTeacherDeleteScope alias above) rather than merged into it: that
 * function gates writes against a specific *student* (class-only match,
 * plus the Pass 16 soft-delete check and the Pass 12 class-lock check) —
 * a fundamentally different relationship than "may this teacher publish
 * content for this class/subject", which has no student, no soft-delete
 * concept, and no class-lock concept at all. Keeping them apart avoids
 * either function accidentally picking up checks that don't apply to it.
 */
export async function checkTeacherContentScope(
  user: AuthUser,
  target: { class_name?: string | null; subject_id?: number | string | null },
): Promise<{ status: number; error: string } | null> {
  if (user.role === 'admin') return null;
  if (user.role !== 'teacher') {
    return { status: 403, error: 'Not authorized to create content for this class or subject' };
  }
  const classMatches = !!target.class_name && !!user.assigned_class && assignedTeacherClasses(user).includes(target.class_name);
  const subjectMatches = !!target.class_name && target.subject_id != null &&
    assignedTeacherSubjectsForClass(user, target.class_name).some(id => String(id) === String(target.subject_id));

  if (classMatches || subjectMatches) return null;

  return {
    status: 403,
    error: "You can only create content for your assigned class, or a subject assigned to that exact class",
  };
}

/**
 * Found live in QA Pass 6: GET /learning/materials and GET /learning/assessments
 * scoped results to the caller's school_code only — class_name was an *optional*
 * query filter, never enforced. A student or parent could simply omit it (which
 * every screen that calls these routes does) and see every class's materials
 * and assessments for the whole school, including other classes' exam titles
 * while still in 'draft' status. Live-verified: a JSS1 student's account saw a
 * material explicitly uploaded for SS3 only, and the title of an unpublished
 * SS3-only assessment.
 *
 * This resolves which class_name(s) a student or parent is allowed to see.
 * Returns:
 *   - null      → caller is unrestricted (admin, teacher — matches the
 *                 existing read-side behaviour for those roles; only the
 *                 write-side scope above was previously tightened)
 *   - string[]  → caller may only see rows whose class_name is one of these,
 *                 OR whose class_name is NULL (a NULL class_name is treated
 *                 as a school-wide resource meant for every class, e.g. a
 *                 general school-notice PDF)
 * A parent with multiple wards in different classes gets every ward's class
 * in the list — matches how WardContext lets them switch between children
 * without re-querying.
 */
export async function resolveViewerClassNames(user: AuthUser): Promise<string[] | null> {
  if (user.role === 'admin' || user.role === 'teacher') return null;

  if (user.role === 'student') {
    const { rows } = await query(
      'SELECT class_name FROM students WHERE user_id=$1 AND deleted_at IS NULL', [user.id],
    );
    return rows.map(r => r.class_name).filter(Boolean);
  }

  if (user.role === 'parent') {
    const { rows } = await query(
      `SELECT DISTINCT s.class_name FROM students s
       JOIN parent_wards pw ON pw.student_id = s.id
       WHERE pw.parent_id = $1 AND s.deleted_at IS NULL`,
      [user.id],
    );
    return rows.map(r => r.class_name).filter(Boolean);
  }

  return [];
}

export interface MessageableUser {
  id: string;
  /** Null for administrator contacts shown to non-admin viewers: an admin's login name is not needed to message them. */
  username: string | null;
  full_name: string;
  role: string;
}

/**
 * Found live in QA Pass 7: `GET /messages/contacts` (what the Chats/Messages
 * UI actually shows and lets the user tap) was properly scoped per role, but
 * `POST /messages` never checked `recipient_id` against that same scope for
 * anyone except `student` — `parent` and `admin` sends only
 * checked `messages.write`, a permission every account of that role has
 * regardless of school. Live-verified: a `secondary`-school parent
 * (`secparent1`, whose own contacts list correctly showed only their ward's
 * class teacher) successfully sent a message directly to a `primary`-school
 * student they have no relationship to whatsoever, just by knowing/guessing
 * a user id — the exact "student/parent messaging someone they shouldn't"
 * case this pass's plan called out. A `secondary` teacher could do the same
 * to a `primary` parent before the report-only teacher policy was enforced. This helper is now the single source of truth for
 * "who may X message", used to build the contacts list *and* to enforce
 * `POST /messages` — closing the gap without duplicating the scoping logic
 * (mirrors `resolveViewerClassNames` above).
 *
 * Per-role scope (unchanged from the pre-existing GET /contacts behaviour —
 * this fix enforces it, it doesn't expand or narrow it, except for `admin`;
 * see below):
 *   - student → their class teacher, any subject teacher, any school admin,
 *     their own linked parent(s), AND their classmates (other students with
 *     a login, in the same class, same school). Added per product request —
 *     deliberately scoped to same-class-same-school rather than "any student
 *     anywhere": this is a minors-only app, so classmate messaging mirrors
 *     who a student already sits next to at school, not an open student
 *     directory. Cross-class or cross-school student messaging is out of
 *     scope unless explicitly asked for later.
 *   - parent  → their ward(s)' class teacher(s), any subject teacher, and
 *     any school admin — NOT the ward's other linked parent (that was never
 *     actually implemented on either branch this was reconciled from;
 *     corrected here after a Pass 19 audit — an earlier changelog entry for
 *     this file incorrectly claimed it was "already true"). Reconciled from
 *     a separate branch that widened parent reach independently of the
 *     classmate-messaging branch above. This was previously narrower (class
 *     teacher only, flagged in CHANGELOG as an open product question) but
 *     was widened per an explicit product decision to let parents reach
 *     subject teachers and admin directly instead of only relaying through
 *     the class teacher — see CHANGELOG Pass 18 for how these two
 *     independently-developed branches (student classmate messaging +
 *     parent subject-teacher/admin reach) were reconciled into a single
 *     build.
 *   - teacher → no messaging contacts. Teacher accounts are report-generation-only.
 *   - admin   → every other active user, in every school. This is a genuine
 *     behaviour change: admin's `school_code` is `NULL`, so the old
 *     `WHERE school_code=$1` contacts query matched nothing and
 *     `GET /messages/contacts` silently returned an empty list for every
 *     admin account, ever — the Admin "Messages" screen has been unusable
 *     since it was built. Global reach for admin matches `permissions.admin
 *     = ['*']` used everywhere else in the app.
 *
 * Pass 19 audit fixes (student, parent, AND teacher branches below):
 *   - All three had some form of the same NULL-comparison bug: admin rows
 *     have `school_code = NULL`, so any condition of the shape
 *     `u.school_code = <something> AND (... OR u.role = 'admin')` (or, in
 *     the teacher branch, a plain `WHERE school_code = $1`) can never
 *     actually match an admin row — `NULL = anything` is never true in
 *     SQL. In practice this meant no student, parent, or teacher could
 *     ever see an admin in their contacts, despite this doc, the
 *     `RECIPIENT_ERROR` copy in messages.ts, and the screens all promising
 *     it. Fixed in each branch by checking `role = 'admin'` as an
 *     alternative to the school_code match rather than ANDed inside it.
 *   - Neither branch filtered on `students.deleted_at` (see Pass 16's
 *     soft-delete change), so a soft-deleted student's own login could
 *     still see, and still appear as, a contact. Added `st.deleted_at IS
 *     NULL` (and `st2.deleted_at IS NULL` on the classmate subquery in the
 *     student branch) to both. Flagged as a follow-up in Pass 16 and Pass
 *     18's changelog entries; fixed here.
 *
 * Pass 20 audit fix (teacher and admin branches below):
 *   - Pass 19 only added `deleted_at` filtering to the student and parent
 *     branches above (the two that already joined `students` directly) —
 *     the teacher and admin branches select straight from `users` with no
 *     join back to `students` at all, so a soft-deleted student's login
 *     still showed up as a contact to every teacher and admin even after
 *     Pass 19. Added a `LEFT JOIN students s ON s.user_id = u.id` and an
 *     `(u.role <> 'student' OR s.deleted_at IS NULL)` condition to both —
 *     the LEFT JOIN (not a plain JOIN) matters here since these two
 *     branches list every role, not just students, and a plain JOIN would
 *     have dropped every non-student row (they have no matching `students`
 *     record to join to at all). Also added `DISTINCT` to both — `students
 *     .user_id` has no unique constraint in the schema, so if a single user
 *     were ever linked to more than one (e.g. non-deleted) students row,
 *     this LEFT JOIN would fan out and list that contact twice; the
 *     student/parent branches above already had `DISTINCT` for the same
 *     reason, these two just hadn't needed a join back to `students` before
 *     now.
 *
 * Pass 21 audit fix (parent branch below):
 *   - Found live: a parent account with ZERO linked wards got ZERO contacts
 *     back, including admin — the query started from `students st JOIN
 *     parent_wards pw ON pw.student_id=st.id AND pw.parent_id=$1`, so with
 *     no ward to join from, even the "admin is always reachable" OR-branch
 *     inside that same query was unreachable: there were no rows for it to
 *     apply to in the first place. This silently contradicted RECIPIENT
 *     _ERROR.parent (in messages.ts), which explicitly promises a parent
 *     may always reach admin regardless of ward status. Rewritten to select
 *     from `users` directly so admin is unconditionally reachable; the
 *     ward-linked teacher lookup now lives in a subquery that only
 *     contributes teacher rows and can never gate the admin branch.
 */
/**
 * Contact policy (PR #1063 follow-up). One relation drives BOTH directions, so
 * "A may message B" is true exactly when "B may message A", and every message
 * a user can legitimately receive comes from someone they can also reply to.
 * Sending (POST /messages) and the chat list (GET /messages/contacts) both use
 * this function, so they cannot drift apart.
 *
 * "Class" below always means the student's ACTIVE physical roster class
 * (report_roster_memberships.status='active'), never students.class_name,
 * which goes stale after promotion, retention or removal. A student with no
 * active roster row (online-only learner, removed student) has no teacher or
 * classmate contacts: the policy fails closed.
 *
 *   class teacher (approved teacher_assignments rows) <-> students AND parents
 *     on those active roster classes
 *   subject-only teacher (approved subject_teacher rows) <-> students on the
 *     assigned class rosters, NEVER parents
 *   teacher <-> other active teachers whose approved class/subject assignment
 *     overlaps the viewer's approved scope
 *   teacher/student/parent <-> admins of the same school, plus unscoped admins
 *     (school_code NULL: global / legacy accounts that administer every school).
 *     Admins bound to ANOTHER school are never contacts.
 *   student <-> classmates on the same active roster; student <-> own parents
 */
const ACTIVE_ROSTER_CLASS = (studentAlias: string) =>
  `(SELECT rm.class_name FROM report_roster_memberships rm WHERE rm.student_id = ${studentAlias}.id AND rm.status = 'active')`;

/** SQL predicate: admin account `a` administers school `schoolExpr`. */
const adminOfSchool = (a: string, schoolExpr: string) =>
  `(${a}.role = 'admin' AND (${a}.school_code = ${schoolExpr} OR ${a}.school_code IS NULL))`;

/** SQL predicate: teacher `t` has any approved assignment for the exact active roster class. */
const teacherOfClass = (t: string, classExpr: string, schoolExpr: string) =>
  `(${t}.role = 'teacher' AND ${t}.school_code = ${schoolExpr} AND EXISTS (
      SELECT 1 FROM teacher_assignments ta
      JOIN classes c ON c.id=ta.class_id AND c.school_code=ta.school_code
      WHERE ta.user_id=${t}.id AND ta.school_code=${schoolExpr}
        AND ta.status='approved' AND c.name=${classExpr}
    ))`;

/** SQL predicate: teacher `t` is an approved class teacher for the exact active roster class. */
const classTeacherOfClass = (t: string, classExpr: string, schoolExpr: string) =>
  `(${t}.role = 'teacher' AND ${t}.school_code = ${schoolExpr} AND EXISTS (
      SELECT 1 FROM teacher_assignments ta
      JOIN classes c ON c.id=ta.class_id AND c.school_code=ta.school_code
      WHERE ta.user_id=${t}.id AND ta.school_code=${schoolExpr}
        AND ta.role='class_teacher' AND ta.status='approved' AND c.name=${classExpr}
    ))`;

/** Admin login names are not needed to message an admin, so they are only returned to admins themselves. */
const CONTACT_COLUMNS = (viewerRole: string) =>
  `u.id, ${viewerRole === 'admin' ? 'u.username' : "CASE WHEN u.role = 'admin' THEN NULL ELSE u.username END"} AS username, u.full_name, u.role`;

export async function getMessageableUsers(user: AuthUser): Promise<MessageableUser[]> {
  if (user.role === 'teacher') {
    if (!user.school_code) return [];
    // The central assignment table is the only source of teacher class scope.
    // A teacher without an approved grant may still contact school administrators
    // (the existing approval/help channel), but receives no class, parent, student
    // or teacher-peer contacts.
    const grants = await loadTeacherGrants({ query }, user.id, user.school_code);
    const studentClasses = [...new Set([...grants.classTeacherClasses, ...Object.keys(grants.subjectGrants)])];
    const parentClasses = grants.classTeacherClasses;
    const subjectPairs = Object.entries(grants.subjectGrants).flatMap(([class_name, subjectIds]) =>
      subjectIds.map(subject_id => ({ class_name, subject_id })),
    );
    const { rows } = await query(
      `SELECT DISTINCT ${CONTACT_COLUMNS('teacher')}
       FROM users u
       WHERE u.is_active = TRUE AND u.id <> $2
         AND (
           ${adminOfSchool('u', '$1')}
           OR (u.role = 'teacher' AND u.school_code = $1 AND EXISTS (
             SELECT 1 FROM teacher_assignments ta
             JOIN classes tc ON tc.id=ta.class_id AND tc.school_code=ta.school_code
             WHERE ta.user_id=u.id AND ta.school_code=$1 AND ta.status='approved'
               AND (
                 -- A class-teacher grant covers every approved teacher in that exact class.
                 (tc.name = ANY($6::text[]))
                 -- A subject grant covers that class's class teacher and only peers
                 -- holding the exact same approved class/subject assignment.
                 OR EXISTS (
                   SELECT 1
                   FROM jsonb_to_recordset($5::jsonb) AS sg(class_name text, subject_id integer)
                   WHERE sg.class_name=tc.name
                     AND (
                       ta.role='class_teacher'
                       OR (ta.role='subject_teacher' AND ta.subject_id=sg.subject_id)
                     )
                 )
               )
           ))
           OR (u.role = 'student' AND EXISTS (
             SELECT 1 FROM students st
             WHERE st.user_id = u.id AND st.deleted_at IS NULL AND st.school_code = $1
               AND ${ACTIVE_ROSTER_CLASS('st')} = ANY($3::text[])
           ))
           OR (u.role = 'parent' AND EXISTS (
             SELECT 1 FROM parent_wards pw JOIN students st ON st.id = pw.student_id
             WHERE pw.parent_id = u.id AND st.deleted_at IS NULL AND st.school_code = $1
               AND ${ACTIVE_ROSTER_CLASS('st')} = ANY($4::text[])
           ))
         )
       ORDER BY u.full_name`,
      [user.school_code, user.id, studentClasses, parentClasses, JSON.stringify(subjectPairs), grants.classTeacherClasses],
    );
    return rows;
  }

  if (user.role === 'student') {
    const { rows } = await query(
      `SELECT DISTINCT ${CONTACT_COLUMNS('student')}
       FROM students st
       JOIN users u ON u.is_active = TRUE AND u.id <> st.user_id
         AND (
           ${adminOfSchool('u', 'st.school_code')}
           OR ${teacherOfClass('u', ACTIVE_ROSTER_CLASS('st'), 'st.school_code')}
           OR (u.role = 'parent' AND u.id IN (SELECT pw.parent_id FROM parent_wards pw WHERE pw.student_id = st.id))
           OR (u.role = 'student' AND EXISTS (
             SELECT 1 FROM students st2
             WHERE st2.user_id = u.id AND st2.deleted_at IS NULL AND st2.school_code = st.school_code
               AND ${ACTIVE_ROSTER_CLASS('st2')} = ${ACTIVE_ROSTER_CLASS('st')}
           ))
         )
       WHERE st.user_id = $1 AND st.deleted_at IS NULL
       ORDER BY u.full_name`,
      [user.id],
    );
    return rows;
  }

  if (user.role === 'parent') {
    // Parents can reach only the approved class teacher(s) for their ward's
    // current active roster, never a subject-only or legacy-field teacher.
    const { rows } = await query(
      `SELECT DISTINCT ${CONTACT_COLUMNS('parent')}
       FROM parent_wards pw
       JOIN students st ON st.id = pw.student_id AND st.deleted_at IS NULL
       JOIN users u ON u.is_active = TRUE
         AND (
           ${adminOfSchool('u', 'st.school_code')}
           OR ${classTeacherOfClass('u', ACTIVE_ROSTER_CLASS('st'), 'st.school_code')}
         )
       WHERE pw.parent_id = $1
       ORDER BY u.full_name`,
      [user.id],
    );
    return rows;
  }

  if (user.role === 'admin') {
    // Preserve administrator discovery and school selection behavior.
    const global = !user.school_code;
    const { rows } = await query(
      `SELECT DISTINCT ${CONTACT_COLUMNS('admin')}
       FROM users u
       LEFT JOIN students s ON s.user_id = u.id
       WHERE u.is_active = TRUE AND u.id <> $1
         AND (u.role <> 'student' OR s.deleted_at IS NULL)
         AND (
           $2::boolean
           OR (u.role = 'admin' AND (u.school_code = $3 OR u.school_code IS NULL))
           OR (u.role IN ('teacher','student') AND COALESCE(s.school_code, u.school_code) = $3)
           OR (u.role = 'parent' AND EXISTS (
                 SELECT 1 FROM parent_wards pw JOIN students ws ON ws.id = pw.student_id
                 WHERE pw.parent_id = u.id AND ws.deleted_at IS NULL AND ws.school_code = $3))
         )
       ORDER BY u.full_name`,
      [user.id, global, user.school_code ?? null],
    );
    return rows;
  }

  return [];
}