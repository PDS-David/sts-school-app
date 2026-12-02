// T-003A-01A: central teacher authorisation service (teacher_assignments is the only source).
//
// Covers the ten required cases (numbered in the subtest names) plus mark-author protection,
// operation-level decisions and ID-based authorisation of client-supplied class/subject IDs.
// Legacy fixtures are real legacy data: users.assigned_class / assigned_class_names and the
// teacher_subjects / teacher_class_subjects tables (the source of the derived `assigned_subject_ids`).
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import type { TeacherOperation } from '../backend/src/utils/teacherAuthorization.js';
import {
  accessibleClasses, authorizeTeacherOperation, canAccessClass, canWriteScore, hasApprovedAssignments,
  isClassTeacherFor, isKnownTeacherOperation, isMarkAuthorProtected, isSubjectOnlyFor, isTeacherAuthorized, listTeacherAccess,
  loadTeacherGrants, subjectScopeForClass,
} from '../backend/src/utils/teacherAuthorization.js';

after(async () => { await pool.end(); });

const sfx = randomUUID().slice(0, 8);
const cleanupUsers: string[] = [];
const cleanupSubjects: number[] = [];

// Class-teacher-only operations: each is an explicit entry, none is implied by another.
// T-003A-03 policy: demote and reinstate are class-teacher operations in the teacher's approved class
// (reinstate is distinct from undo_remove); permanent deletion is the only administrator-only student operation.
const PROGRESSION_OPS = ['students.promote', 'students.demote', 'students.retain', 'students.remove', 'students.undo_remove', 'students.reinstate'] as const;
const STUDENT_RECORD_OPS = ['students.create', 'students.edit'] as const;
const CLASS_TEACHER_OPS: readonly TeacherOperation[] = [
  'attendance.read', 'attendance.write', 'report_remarks.write', 'parents.contact', ...PROGRESSION_OPS, ...STUDENT_RECORD_OPS,
];
const SUBJECT_OPS: readonly TeacherOperation[] = ['scores.read', 'scores.write', 'subject_remarks.write'];
const ADMIN_ONLY_OPS: readonly TeacherOperation[] = ['students.delete'];
const ALL_OPS: readonly TeacherOperation[] = ['class.view', ...SUBJECT_OPS, ...CLASS_TEACHER_OPS, ...ADMIN_ONLY_OPS];

async function user(label: string, role = 'teacher', school: string | null = 'primary', legacyClass: string | null = null) {
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,assigned_class,assigned_class_names,is_active,pending_admin_review)
     VALUES($1,'x',$2,$1,$3,$4,$5::text[],TRUE,FALSE) RETURNING id`,
    [`t3a-${label}-${sfx}`, role, school, legacyClass, legacyClass ? [legacyClass] : []],
  );
  cleanupUsers.push(rows[0].id);
  return String(rows[0].id);
}
async function cls(name: string, school = 'primary') {
  const { rows } = await query('SELECT id FROM classes WHERE school_code=$1 AND name=$2', [school, name]);
  assert.ok(rows[0], `seeded class ${name} missing`);
  return Number(rows[0].id);
}
async function subj(label: string, school = 'primary') {
  const { rows } = await query('INSERT INTO subjects(school_code,name,code) VALUES($1,$2,$3) RETURNING id',
    [school, `T3A ${label} ${sfx}`, `T3A-${label}-${sfx}`.slice(0, 20)]);
  cleanupSubjects.push(Number(rows[0].id));
  return Number(rows[0].id);
}
async function assign(userId: string, classId: number, role: 'class_teacher' | 'subject_teacher', subjectId: number | null = null,
  status = 'approved', school = 'primary') {
  await query(
    `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin,review_note)
     VALUES($1,$2,$3,$4,$5,$6,'admin',$7)`,
    [userId, school, classId, role, subjectId, status, status === 'review_required' ? 'test' : null]);
}
/** Legacy per-class subject grant, exactly as the pre-0026 admin screens wrote it. */
async function legacyGrant(userId: string, classId: number, subjectId: number, createdBy: string) {
  await query('INSERT INTO teacher_subjects(user_id,subject_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [userId, subjectId]);
  await query('INSERT INTO teacher_class_subjects(user_id,class_id,subject_id,created_by) VALUES($1,$2,$3,$4)', [userId, classId, subjectId, createdBy]);
}

test('teacher authorisation service', async (t) => {
  const p4 = await cls('Primary 4'); const p5 = await cls('Primary 5'); const jss1 = await cls('JSS 1', 'secondary');
  const sA = await subj('A'); const sB = await subj('B'); const sSec = await subj('Sec', 'secondary');

  try {
    await t.test('1. approved class-teacher assignment grants class-level access', async () => {
      const u = await user('ct'); await assign(u, p4, 'class_teacher');
      const g = await loadTeacherGrants(pool, u, 'primary');
      assert.deepEqual(g.classTeacherClasses, ['Primary 4']);
      assert.ok(isClassTeacherFor(g, 'Primary 4') && canAccessClass(g, 'Primary 4'));
      assert.ok(canWriteScore(g, 'Primary 4', sA) && canWriteScore(g, 'Primary 4', sB), 'every subject in the class');
      assert.equal(subjectScopeForClass(g, 'Primary 4'), null);
      for (const op of CLASS_TEACHER_OPS) assert.ok(isTeacherAuthorized(g, op, 'Primary 4'), op);
      assert.ok(isTeacherAuthorized(g, 'class.view', 'Primary 4'));
      assert.ok(isTeacherAuthorized(g, 'scores.write', 'Primary 4', sA));
      assert.ok(!canAccessClass(g, 'Primary 5') && !canWriteScore(g, 'Primary 5', sA), 'no other class');
      assert.deepEqual(await listTeacherAccess(pool, u, 'primary'), [{ classId: p4, className: 'Primary 4', classTeacher: true, subjectIds: null }]);
    });

    await t.test('2. approved subject-teacher assignment grants only its exact class-and-subject access', async () => {
      const u = await user('st'); await assign(u, p4, 'subject_teacher', sA);
      const g = await loadTeacherGrants(pool, u, 'primary');
      assert.ok(canWriteScore(g, 'Primary 4', sA));
      assert.ok(!canWriteScore(g, 'Primary 4', sB), 'other subject, same class');
      assert.ok(!canWriteScore(g, 'Primary 5', sA), 'same subject, other class');
      assert.ok(!isClassTeacherFor(g, 'Primary 4') && isSubjectOnlyFor(g, 'Primary 4'));
      assert.deepEqual(subjectScopeForClass(g, 'Primary 4'), [sA]);
      assert.deepEqual(accessibleClasses(g), ['Primary 4']);
      assert.ok(isTeacherAuthorized(g, 'class.view', 'Primary 4'), 'can see the class roster to enter marks');
      assert.ok(isTeacherAuthorized(g, 'scores.read', 'Primary 4', sA) && isTeacherAuthorized(g, 'scores.write', 'Primary 4', sA));
      assert.ok(!isTeacherAuthorized(g, 'scores.write', 'Primary 4', sB));
      assert.ok(!isTeacherAuthorized(g, 'scores.write', 'Primary 4'), 'a score operation without a subject is refused');
      for (const op of CLASS_TEACHER_OPS) assert.ok(!isTeacherAuthorized(g, op, 'Primary 4'), `${op} is class-teacher only`);
      assert.ok(isTeacherAuthorized(g, 'subject_remarks.write', 'Primary 4', sA), 'subject remark inside the approved subject');
      assert.ok(!isTeacherAuthorized(g, 'subject_remarks.write', 'Primary 4', sB));
      assert.deepEqual(await listTeacherAccess(pool, u, 'primary'), [{ classId: p4, className: 'Primary 4', classTeacher: false, subjectIds: [sA] }]);
    });

    await t.test('3. mixed-role teacher: union of approved rows, class-teacher authority never inferred', async () => {
      const u = await user('mixed'); await assign(u, p4, 'class_teacher'); await assign(u, p5, 'subject_teacher', sA);
      const g = await loadTeacherGrants(pool, u, 'primary');
      assert.ok(canWriteScore(g, 'Primary 4', sB), 'class teacher of P4: any subject');
      assert.ok(canWriteScore(g, 'Primary 5', sA));
      assert.ok(!canWriteScore(g, 'Primary 5', sB), 'a subject grant in P5 does not make them P5 class teacher');
      assert.ok(!isTeacherAuthorized(g, 'attendance.write', 'Primary 5'));
      assert.ok(isTeacherAuthorized(g, 'attendance.write', 'Primary 4'));
      assert.ok(isSubjectOnlyFor(g, 'Primary 5') && !isSubjectOnlyFor(g, 'Primary 4'));
      assert.deepEqual(accessibleClasses(g).sort(), ['Primary 4', 'Primary 5']);
      const access = await listTeacherAccess(pool, u, 'primary');
      assert.deepEqual(access.map((a) => [a.className, a.classTeacher, a.subjectIds]), [['Primary 4', true, null], ['Primary 5', false, [sA]]]);
    });

    await t.test('4. pending assignment grants no access', async () => {
      const u = await user('pending'); await assign(u, p4, 'class_teacher', null, 'pending'); await assign(u, p5, 'subject_teacher', sA, 'pending');
      const g = await loadTeacherGrants(pool, u, 'primary');
      assert.ok(!hasApprovedAssignments(g) && !canAccessClass(g, 'Primary 4') && !canWriteScore(g, 'Primary 5', sA));
      assert.deepEqual(await listTeacherAccess(pool, u, 'primary'), []);
    });

    await t.test('5. inactive assignment grants no access (rejected and review_required likewise)', async () => {
      const u = await user('inactive'); await assign(u, p4, 'class_teacher', null, 'inactive'); await assign(u, p5, 'subject_teacher', sA, 'inactive');
      const g = await loadTeacherGrants(pool, u, 'primary');
      assert.ok(!hasApprovedAssignments(g) && !canAccessClass(g, 'Primary 4') && !canWriteScore(g, 'Primary 5', sA));
      const other = await user('otherstatus');
      await assign(other, p4, 'class_teacher', null, 'rejected'); await assign(other, p5, 'class_teacher', null, 'review_required');
      assert.ok(!hasApprovedAssignments(await loadTeacherGrants(pool, other, 'primary')));
      assert.deepEqual(await listTeacherAccess(pool, u, 'primary'), []);
    });

    await t.test('6. teacher with no assignments receives no protected access', async () => {
      const u = await user('none');
      const g = await loadTeacherGrants(pool, u, 'primary');
      assert.ok(!hasApprovedAssignments(g));
      assert.deepEqual(accessibleClasses(g), []);
      for (const op of ALL_OPS) assert.ok(!isTeacherAuthorized(g, op, 'Primary 4', sA), op);
      const d = await authorizeTeacherOperation(pool, { id: u, role: 'teacher', school_code: 'primary' }, { operation: 'class.view', classId: p4 });
      assert.deepEqual(d, { allowed: false, reason: 'not_assigned' });
    });

    await t.test('7. legacy users.assigned_class cannot grant access', async () => {
      const u = await user('legacy-class', 'teacher', 'primary', 'Primary 4');
      const g = await loadTeacherGrants(pool, u, 'primary');
      assert.ok(!hasApprovedAssignments(g) && !canAccessClass(g, 'Primary 4') && !canWriteScore(g, 'Primary 4', sA));
      const d = await authorizeTeacherOperation(pool, { id: u, role: 'teacher', school_code: 'primary' }, { operation: 'attendance.write', classId: p4 });
      assert.equal(d.allowed, false);
    });

    await t.test('8. legacy users.assigned_class_names cannot grant access', async () => {
      const u = await user('legacy-names');
      await query('UPDATE users SET assigned_class_names=$2::text[] WHERE id=$1', [u, ['Primary 4', 'Primary 5']]);
      const g = await loadTeacherGrants(pool, u, 'primary');
      assert.ok(!hasApprovedAssignments(g) && !canAccessClass(g, 'Primary 4') && !canAccessClass(g, 'Primary 5'));
      for (const classId of [p4, p5]) {
        const d = await authorizeTeacherOperation(pool, { id: u, role: 'teacher', school_code: 'primary' }, { operation: 'class.view', classId });
        assert.equal(d.allowed, false);
      }
    });

    await t.test('9. legacy assigned_subject_ids (teacher_subjects / teacher_class_subjects) cannot grant access', async () => {
      const adm = await user('adm9', 'admin', null);
      const u = await user('legacy-subjects');
      await legacyGrant(u, p4, sA, adm); // an explicit, admin-created legacy grant (created_by set)
      const g = await loadTeacherGrants(pool, u, 'primary');
      assert.ok(!hasApprovedAssignments(g) && !canWriteScore(g, 'Primary 4', sA));
      const d = await authorizeTeacherOperation(pool, { id: u, role: 'teacher', school_code: 'primary' },
        { operation: 'scores.write', classId: p4, subjectId: sA });
      assert.deepEqual(d, { allowed: false, reason: 'not_assigned' });
      // and the legacy rows do not widen an approved assignment either
      await assign(u, p4, 'subject_teacher', sB);
      const g2 = await loadTeacherGrants(pool, u, 'primary');
      assert.ok(canWriteScore(g2, 'Primary 4', sB) && !canWriteScore(g2, 'Primary 4', sA));
    });

    await t.test('10. cross-school class or subject access is denied', async () => {
      const u = await user('xschool'); await assign(u, p4, 'subject_teacher', sA);
      const actor = { id: u, role: 'teacher', school_code: 'primary' };
      // class from another school, supplied by the client
      assert.deepEqual(await authorizeTeacherOperation(pool, actor, { operation: 'class.view', classId: jss1 }), { allowed: false, reason: 'class_not_in_school' });
      // subject from another school against a valid class
      assert.deepEqual(await authorizeTeacherOperation(pool, actor, { operation: 'scores.write', classId: p4, subjectId: sSec }), { allowed: false, reason: 'subject_not_in_school' });
      // the legitimately assigned pair still works
      const ok = await authorizeTeacherOperation(pool, actor, { operation: 'scores.write', classId: p4, subjectId: sA });
      assert.deepEqual(ok, { allowed: true, className: 'Primary 4', subjectId: sA, via: 'subject_teacher' });

      // a teacher approved in the secondary school gets nothing when resolved against primary
      const sec = await user('xschool-sec', 'teacher', 'secondary'); await assign(sec, jss1, 'subject_teacher', sSec, 'approved', 'secondary');
      assert.ok(canWriteScore(await loadTeacherGrants(pool, sec, 'secondary'), 'JSS 1', sSec));
      assert.ok(!hasApprovedAssignments(await loadTeacherGrants(pool, sec, 'primary')));
      assert.ok(!hasApprovedAssignments(await loadTeacherGrants(pool, sec, null)));
      assert.deepEqual(await listTeacherAccess(pool, sec, 'primary'), []);
      assert.equal((await authorizeTeacherOperation(pool, { id: sec, role: 'teacher', school_code: 'primary' }, { operation: 'class.view', classId: jss1 })).allowed, false);
      // the schema itself refuses a class/school mismatch
      await assert.rejects(() => assign(sec, p4, 'class_teacher', null, 'approved', 'secondary'));
    });

    await t.test('ID-based authorisation: client IDs are validated, admin authority is preserved', async () => {
      const ct = await user('idct'); await assign(ct, p4, 'class_teacher');
      const actor = { id: ct, role: 'teacher', school_code: 'primary' };
      assert.deepEqual(await authorizeTeacherOperation(pool, actor, { operation: 'scores.write', classId: String(p4), subjectId: String(sB) }),
        { allowed: true, className: 'Primary 4', subjectId: sB, via: 'class_teacher' }, 'numeric strings from the client are accepted');
      for (const bad of [0, -1, 1.5, 'abc', '1; DROP TABLE users', NaN, {}, []]) {
        assert.deepEqual(await authorizeTeacherOperation(pool, actor, { operation: 'class.view', classId: bad }), { allowed: false, reason: 'invalid_ids' });
      }
      assert.deepEqual(await authorizeTeacherOperation(pool, actor, { operation: 'scores.write', classId: p4, subjectId: 'x' }), { allowed: false, reason: 'invalid_ids' });
      assert.deepEqual(await authorizeTeacherOperation(pool, actor, { operation: 'class.view', classId: 2_000_000_000 }), { allowed: false, reason: 'class_not_in_school' });
      assert.deepEqual(await authorizeTeacherOperation(pool, { ...actor, school_code: null }, { operation: 'class.view', classId: p4 }), { allowed: false, reason: 'no_school' });
      assert.deepEqual(await authorizeTeacherOperation(pool, { id: ct, role: 'teacher', school_code: 'secondary' }, { operation: 'class.view', classId: p4 }),
        { allowed: false, reason: 'class_not_in_school' }, 'the school comes from the actor, not the client');

      // admin: not assignment-gated, still school-bound; every other role is refused
      const adm = await user('idadm', 'admin', null);
      const admin = { id: adm, role: 'admin', school_code: 'primary' };
      assert.deepEqual(await authorizeTeacherOperation(pool, admin, { operation: 'attendance.write', classId: p5 }), { allowed: true, className: 'Primary 5', subjectId: null, via: 'admin' });
      assert.deepEqual(await authorizeTeacherOperation(pool, admin, { operation: 'scores.write', classId: p5, subjectId: sA }), { allowed: true, className: 'Primary 5', subjectId: sA, via: 'admin' });
      assert.deepEqual(await authorizeTeacherOperation(pool, admin, { operation: 'class.view', classId: jss1 }), { allowed: false, reason: 'class_not_in_school' });
      for (const role of ['student', 'parent', 'finance_admin']) {
        assert.deepEqual(await authorizeTeacherOperation(pool, { id: adm, role, school_code: 'primary' }, { operation: 'class.view', classId: p4 }), { allowed: false, reason: 'role_not_permitted' }, role);
      }
    });

    await t.test('mark author protection: admin and current class teacher of that exact class only', async () => {
      const adm = await user('adm', 'admin', null);
      const ctP4 = await user('ctp4'); await assign(ctP4, p4, 'class_teacher');
      const ctRevoked = await user('ctrev'); await assign(ctRevoked, p4, 'class_teacher', null, 'inactive');
      const ctPending = await user('ctpend'); await assign(ctPending, p4, 'class_teacher', null, 'pending');
      const stOnly = await user('stonly'); await assign(stOnly, p4, 'subject_teacher', sA);
      const plain = await user('plain', 'teacher', 'primary', 'Primary 4'); // legacy class only
      assert.equal(await isMarkAuthorProtected(pool, adm, 'primary', 'Primary 4'), true);
      assert.equal(await isMarkAuthorProtected(pool, ctP4, 'primary', 'Primary 4'), true);
      assert.equal(await isMarkAuthorProtected(pool, ctP4, 'primary', 'Primary 5'), false, 'different class');
      assert.equal(await isMarkAuthorProtected(pool, ctP4, 'secondary', 'Primary 4'), false, 'different school');
      assert.equal(await isMarkAuthorProtected(pool, ctRevoked, 'primary', 'Primary 4'), false, 'revoked: Option A makes the mark overwritable');
      assert.equal(await isMarkAuthorProtected(pool, ctPending, 'primary', 'Primary 4'), false, 'not approved');
      assert.equal(await isMarkAuthorProtected(pool, stOnly, 'primary', 'Primary 4'), false);
      assert.equal(await isMarkAuthorProtected(pool, plain, 'primary', 'Primary 4'), false, 'legacy assigned_class is ignored');
      assert.equal(await isMarkAuthorProtected(pool, null, 'primary', 'Primary 4'), false);
    });
    // ── T-003A-01B: refined operation boundaries ─────────────────────────────────────────
    const asTeacher = (id: string, school = 'primary') => ({ id, role: 'teacher', school_code: school });
    const decide = (id: string, operation: TeacherOperation, classId: number, subjectId?: number, school = 'primary') =>
      authorizeTeacherOperation(pool, asTeacher(id, school), { operation, classId, subjectId });

    await t.test('B1. class teacher manages progression in their approved class', async () => {
      const u = await user('b1'); await assign(u, p4, 'class_teacher');
      const g = await loadTeacherGrants(pool, u, 'primary');
      for (const op of PROGRESSION_OPS) {
        assert.ok(isTeacherAuthorized(g, op, 'Primary 4'), op);
        assert.deepEqual(await decide(u, op, p4), { allowed: true, className: 'Primary 4', subjectId: null, via: 'class_teacher' }, op);
      }
    });

    await t.test('B2. subject-only teacher cannot manage progression (incl. demote/reinstate) nor permanently delete', async () => {
      const u = await user('b2'); await assign(u, p4, 'subject_teacher', sA);
      for (const op of [...PROGRESSION_OPS, ...ADMIN_ONLY_OPS]) {
        assert.deepEqual(await decide(u, op, p4), { allowed: false, reason: ADMIN_ONLY_OPS.includes(op) ? 'admin_only' : 'not_assigned' }, op);
      }
    });

    await t.test('B3. class teacher cannot manage progression in another class', async () => {
      const u = await user('b3'); await assign(u, p4, 'class_teacher'); await assign(u, p5, 'subject_teacher', sA);
      for (const op of PROGRESSION_OPS) {
        assert.deepEqual(await decide(u, op, p5), { allowed: false, reason: 'not_assigned' }, `${op} in P5 (subject grant only)`);
      }
      const other = await user('b3-other'); await assign(other, p4, 'class_teacher');
      for (const op of PROGRESSION_OPS) assert.equal((await decide(other, op, p5)).allowed, false, `${op} in unassigned P5`);
    });

    await t.test('B4. class teacher has no unrestricted student CRUD: no umbrella permission, each operation exact-class only', async () => {
      const u = await user('b4'); await assign(u, p4, 'class_teacher');
      const g = await loadTeacherGrants(pool, u, 'primary');
      // the retired umbrella token and wildcard-style tokens are not operations at all
      for (const bogus of ['students.manage', 'students.*', 'students', '*', 'students.write', '', null, undefined, {}]) {
        assert.equal(isKnownTeacherOperation(bogus), false, String(bogus));
        assert.equal(isTeacherAuthorized(g, bogus as never, 'Primary 4'), false, `unknown op ${String(bogus)} must be denied`);
        assert.deepEqual(await authorizeTeacherOperation(pool, asTeacher(u), { operation: bogus as never, classId: p4 }), { allowed: false, reason: 'not_assigned' });
      }
      for (const op of STUDENT_RECORD_OPS) {
        assert.equal((await decide(u, op, p4)).allowed, true, `${op} in own class`);
        assert.equal((await decide(u, op, p5)).allowed, false, `${op} in another class`);
        assert.equal((await decide(u, op, jss1, undefined, 'primary')).allowed, false, `${op} in another school's class`);
      }
      // permanent deletion is administrator-only and never reachable through class-teacher authority
      for (const op of ADMIN_ONLY_OPS) assert.deepEqual(await decide(u, op, p4), { allowed: false, reason: 'admin_only' }, op);
      // admin keeps full authority within the school
      const adm = await user('b4adm', 'admin', null);
      for (const op of [...STUDENT_RECORD_OPS, ...ADMIN_ONLY_OPS]) {
        const d = await authorizeTeacherOperation(pool, { id: adm, role: 'admin', school_code: 'primary' }, { operation: op, classId: p5 });
        assert.equal(d.allowed, true, `admin ${op}`);
      }
    });

    await t.test('B5. subject teacher may write subject records and remarks inside the approved class/subject', async () => {
      const u = await user('b5'); await assign(u, p4, 'subject_teacher', sA);
      for (const op of SUBJECT_OPS) {
        assert.deepEqual(await decide(u, op, p4, sA), { allowed: true, className: 'Primary 4', subjectId: sA, via: 'subject_teacher' }, op);
      }
      assert.equal((await decide(u, 'class.view', p4)).allowed, true);
    });

    await t.test('B6. subject teacher is refused those operations in an unassigned subject or class', async () => {
      const u = await user('b6'); await assign(u, p4, 'subject_teacher', sA);
      for (const op of SUBJECT_OPS) {
        assert.deepEqual(await decide(u, op, p4, sB), { allowed: false, reason: 'not_assigned' }, `${op} other subject`);
        assert.deepEqual(await decide(u, op, p5, sA), { allowed: false, reason: 'not_assigned' }, `${op} other class`);
        assert.deepEqual(await decide(u, op, p4), { allowed: false, reason: 'not_assigned' }, `${op} without a subject`);
      }
      assert.equal((await decide(u, 'class.view', p5)).allowed, false);
    });

    await t.test('B7. mixed-role teacher: union of the two scopes with no cross-class leakage (parents.contact stays class-teacher only)', async () => {
      const u = await user('b7'); await assign(u, p4, 'class_teacher'); await assign(u, p5, 'subject_teacher', sA);
      for (const op of CLASS_TEACHER_OPS) {
        assert.equal((await decide(u, op, p4)).allowed, true, `${op} in P4 (class teacher)`);
        assert.equal((await decide(u, op, p5)).allowed, false, `${op} in P5 (subject grant must not leak class-teacher authority)`);
      }
      for (const op of SUBJECT_OPS) {
        assert.equal((await decide(u, op, p4, sB)).allowed, true, `${op} P4 any subject`);
        assert.equal((await decide(u, op, p5, sA)).allowed, true, `${op} P5 granted subject`);
        assert.equal((await decide(u, op, p5, sB)).allowed, false, `${op} P5 other subject`);
      }
      // a subject teacher in P4 plus class teacher in P5 is the mirror image
      const m = await user('b7m'); await assign(m, p5, 'class_teacher'); await assign(m, p4, 'subject_teacher', sB);
      assert.equal((await decide(m, 'students.promote', p4)).allowed, false);
      assert.equal((await decide(m, 'students.promote', p5)).allowed, true);
      assert.equal((await decide(m, 'subject_remarks.write', p4, sA)).allowed, false);
    });

    await t.test('B8. pending, inactive, review_required, rejected and unassigned grants give no access to any operation', async () => {
      const none = await user('b8none');
      const bad = await user('b8bad');
      let i = 0;
      for (const status of ['pending', 'inactive', 'rejected', 'review_required']) {
        const c = [p4, p5][i++ % 2];
        await assign(bad, c, 'class_teacher', null, status);
      }
      await assign(bad, p4, 'subject_teacher', sA, 'pending'); await assign(bad, p5, 'subject_teacher', sB, 'inactive');
      for (const id of [none, bad]) for (const cid of [p4, p5]) for (const op of ALL_OPS) {
        assert.equal((await decide(id, op, cid, sA)).allowed, false, `${op} class ${cid}`);
        assert.equal((await decide(id, op, cid, sB)).allowed, false, `${op} class ${cid} subject B`);
      }
    });

    await t.test('B9. legacy fields cannot authorise any operation', async () => {
      const adm = await user('b9adm', 'admin', null);
      const u = await user('b9', 'teacher', 'primary', 'Primary 4');
      await query('UPDATE users SET assigned_class_names=$2::text[] WHERE id=$1', [u, ['Primary 4', 'Primary 5']]);
      await legacyGrant(u, p4, sA, adm); await legacyGrant(u, p5, sB, adm);
      for (const cid of [p4, p5]) for (const op of ALL_OPS) {
        assert.equal((await decide(u, op, cid, sA)).allowed, false, `${op} class ${cid} subject A`);
        assert.equal((await decide(u, op, cid, sB)).allowed, false, `${op} class ${cid} subject B`);
      }
    });

    await t.test('B10. cross-school access is denied for every operation', async () => {
      const u = await user('b10'); await assign(u, p4, 'class_teacher');
      for (const op of ALL_OPS) {
        assert.equal((await decide(u, op, jss1, sSec)).allowed, false, `${op} secondary class from a primary teacher`);
      }
      assert.deepEqual(await decide(u, 'scores.write', p4, sSec), { allowed: false, reason: 'subject_not_in_school' });
      const sec = await user('b10sec', 'teacher', 'secondary'); await assign(sec, jss1, 'class_teacher', null, 'approved', 'secondary');
      assert.equal((await decide(sec, 'students.promote', jss1, undefined, 'secondary')).allowed, true);
      for (const op of ALL_OPS) {
        assert.equal((await decide(sec, op, p4, sA, 'primary')).allowed, false, `${op} secondary teacher evaluated in primary`);
        assert.equal((await decide(sec, op, jss1, sSec, 'primary')).allowed, false, `${op} secondary class evaluated in primary`);
      }
    });

  } finally {
    await query('DELETE FROM users WHERE id = ANY($1::uuid[])', [cleanupUsers]);
    await query('DELETE FROM subjects WHERE id = ANY($1::int[])', [cleanupSubjects]);
  }
});
