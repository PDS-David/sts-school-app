// T-003A-01 checkpoint A: central teacher authorisation service (teacher_assignments only).
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import {
  accessibleClasses, canAccessClass, canWriteScore, hasApprovedAssignments, isClassTeacherFor,
  isMarkAuthorProtected, isSubjectOnlyFor, loadTeacherGrants, subjectScopeForClass,
} from '../backend/src/utils/teacherAuthorization.js';

after(async () => { await pool.end(); });

const sfx = randomUUID().slice(0, 8);
const cleanupUsers: string[] = [];
const cleanupSubjects: number[] = [];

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
    `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin)
     VALUES($1,$2,$3,$4,$5,$6,'admin')`, [userId, school, classId, role, subjectId, status]);
}

test('teacher authorisation service', async (t) => {
  const p4 = await cls('Primary 4'); const p5 = await cls('Primary 5'); const jss1 = await cls('JSS 1', 'secondary');
  const sA = await subj('A'); const sB = await subj('B'); const sSec = await subj('Sec', 'secondary');

  try {
    await t.test('class teacher: own class, every subject, nothing else', async () => {
      const u = await user('ct'); await assign(u, p4, 'class_teacher');
      const g = await loadTeacherGrants(pool, u, 'primary');
      assert.deepEqual(g.classTeacherClasses, ['Primary 4']);
      assert.ok(isClassTeacherFor(g, 'Primary 4'));
      assert.ok(canWriteScore(g, 'Primary 4', sA) && canWriteScore(g, 'Primary 4', sB));
      assert.equal(subjectScopeForClass(g, 'Primary 4'), null);
      assert.ok(!canAccessClass(g, 'Primary 5'));
      assert.ok(!canWriteScore(g, 'Primary 5', sA));
    });

    await t.test('subject teacher: only the approved class+subject pair, never class-teacher authority', async () => {
      const u = await user('st'); await assign(u, p4, 'subject_teacher', sA);
      const g = await loadTeacherGrants(pool, u, 'primary');
      assert.ok(canWriteScore(g, 'Primary 4', sA));
      assert.ok(!canWriteScore(g, 'Primary 4', sB), 'other subject, same class');
      assert.ok(!canWriteScore(g, 'Primary 5', sA), 'same subject, other class');
      assert.ok(!isClassTeacherFor(g, 'Primary 4'));
      assert.ok(isSubjectOnlyFor(g, 'Primary 4'));
      assert.deepEqual(subjectScopeForClass(g, 'Primary 4'), [sA]);
      assert.deepEqual(accessibleClasses(g), ['Primary 4']);
    });

    await t.test('mixed-role teacher: union of approved rows, per-class authority only', async () => {
      const u = await user('mixed'); await assign(u, p4, 'class_teacher'); await assign(u, p5, 'subject_teacher', sA);
      const g = await loadTeacherGrants(pool, u, 'primary');
      assert.ok(canWriteScore(g, 'Primary 4', sB), 'class teacher of P4: any subject');
      assert.ok(canWriteScore(g, 'Primary 5', sA));
      assert.ok(!canWriteScore(g, 'Primary 5', sB), 'subject grant in P5 does not make them P5 class teacher');
      assert.ok(isSubjectOnlyFor(g, 'Primary 5') && !isSubjectOnlyFor(g, 'Primary 4'));
      assert.deepEqual(accessibleClasses(g).sort(), ['Primary 4', 'Primary 5']);
    });

    await t.test('unassigned teacher (valid account) has no grants; legacy fields grant nothing', async () => {
      const u = await user('none', 'teacher', 'primary', 'Primary 4'); // legacy assigned_class set, no rows
      const g = await loadTeacherGrants(pool, u, 'primary');
      assert.ok(!hasApprovedAssignments(g));
      assert.deepEqual(accessibleClasses(g), []);
      assert.ok(!canAccessClass(g, 'Primary 4') && !canWriteScore(g, 'Primary 4', sA));
    });

    await t.test('only approved rows count', async () => {
      const u = await user('status');
      for (const [i, status] of (['pending', 'review_required', 'rejected', 'inactive'] as const).entries()) {
        const c = [p4, p5][i % 2];
        // review_required needs a note
        await query(
          `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin,review_note)
           VALUES($1,'primary',$2,'class_teacher',NULL,$3,'admin',$4)
           ON CONFLICT DO NOTHING`, [u, c, status, status === 'review_required' ? 'n' : null]);
      }
      const g = await loadTeacherGrants(pool, u, 'primary');
      assert.ok(!hasApprovedAssignments(g));
    });

    await t.test('school boundary: other-school lookups and rows are invisible', async () => {
      const u = await user('xschool', 'teacher', 'secondary'); await assign(u, jss1, 'subject_teacher', sSec, 'approved', 'secondary');
      assert.ok(canWriteScore(await loadTeacherGrants(pool, u, 'secondary'), 'JSS 1', sSec));
      const wrong = await loadTeacherGrants(pool, u, 'primary');
      assert.ok(!hasApprovedAssignments(wrong));
      assert.ok(!hasApprovedAssignments(await loadTeacherGrants(pool, u, null)));
      // the schema itself refuses a class/school mismatch
      await assert.rejects(() => assign(u, p4, 'class_teacher', null, 'approved', 'secondary'));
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
      assert.equal(await isMarkAuthorProtected(pool, ctRevoked, 'primary', 'Primary 4'), false, 'revoked');
      assert.equal(await isMarkAuthorProtected(pool, ctPending, 'primary', 'Primary 4'), false, 'not approved');
      assert.equal(await isMarkAuthorProtected(pool, stOnly, 'primary', 'Primary 4'), false);
      assert.equal(await isMarkAuthorProtected(pool, plain, 'primary', 'Primary 4'), false, 'legacy assigned_class is ignored');
      assert.equal(await isMarkAuthorProtected(pool, null, 'primary', 'Primary 4'), false);
    });
  } finally {
    await query('DELETE FROM users WHERE id = ANY($1::uuid[])', [cleanupUsers]);
    await query('DELETE FROM subjects WHERE id = ANY($1::int[])', [cleanupSubjects]);
  }
});
