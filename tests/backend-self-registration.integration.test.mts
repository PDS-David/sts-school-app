import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import { claimStudentAccount, listUnclaimedStudentRoster, registerSelfServiceAccount } from '../backend/src/utils/selfRegistration.ts';

const suffix = () => randomInt(100_000_000, 999_999_999).toString();
const admission = (label: string) => `BSEC8-${label}-${suffix()}`;
const phone = () => `080${suffix().slice(0, 8)}`;

after(async () => {
  await pool.end();
});

test('concurrent self-registration cannot create two student accounts for one admission', async () => {
  const admissionNumber = admission('STUDENT-RACE');
  const usernames = [`bsec8-student-a-${suffix()}`, `bsec8-student-b-${suffix()}`];
  let studentId: string | undefined;

  try {
    const { rows } = await query(
      `INSERT INTO students(full_name,class_name,school_code,admission_number)
       VALUES($1,$2,'primary',$3) RETURNING id`,
      ['BSEC8 Student Race', 'Primary 4', admissionNumber],
    );
    studentId = rows[0].id;

    const results = await Promise.all(usernames.map(username => registerSelfServiceAccount({
      role: 'student',
      fullName: 'BSEC8 Student Race',
      phone: '08000000000',
      schoolCode: 'primary',
      username,
      passwordHash: 'test-password-hash',
      admissionNumber,
    })));

    assert.equal(results.filter(result => result.kind === 'registered').length, 1);
    assert.equal(results.filter(result => result.kind === 'student_not_found').length, 1);

    const { rows: links } = await query(
      'SELECT user_id FROM students WHERE id=$1',
      [studentId],
    );
    assert.ok(links[0].user_id);

    const { rows: accounts } = await query(
      'SELECT id FROM users WHERE username=ANY($1::text[])',
      [usernames],
    );
    assert.equal(accounts.length, 1);
    assert.equal(accounts[0].id, links[0].user_id);
  } finally {
    if (studentId) await query('DELETE FROM students WHERE id=$1', [studentId]);
    await query('DELETE FROM users WHERE username=ANY($1::text[])', [usernames]);
  }
});

test('concurrent parent self-registration with one normalized phone creates one account and one ward link', async () => {
  const admissionNumber = admission('PARENT-RACE');
  const localPhone = phone();
  const internationalPhone = `+234${localPhone.slice(1)}`;
  const usernames = [`bsec8-parent-a-${suffix()}`, `bsec8-parent-b-${suffix()}`];
  let studentId: string | undefined;

  try {
    const { rows } = await query(
      `INSERT INTO students(full_name,class_name,school_code,admission_number)
       VALUES($1,$2,'primary',$3) RETURNING id`,
      ['BSEC8 Parent Ward', 'Primary 2', admissionNumber],
    );
    studentId = rows[0].id;

    const results = await Promise.all(usernames.map((username, index) => registerSelfServiceAccount({
      role: 'parent',
      fullName: 'BSEC8 Parent',
      phone: index === 0 ? localPhone : internationalPhone,
      schoolCode: 'primary',
      username,
      passwordHash: 'test-password-hash',
      wardAdmissionNumber: admissionNumber,
    })));

    assert.equal(results.filter(result => result.kind === 'registered').length, 1);
    assert.equal(results.filter(result => result.kind === 'parent_phone_exists').length, 1);

    const { rows: parents } = await query(
      `SELECT id FROM users
       WHERE role='parent' AND right(regexp_replace(phone, '\\D', '', 'g'),10)=$1`,
      [localPhone.replace(/\D/g, '').slice(-10)],
    );
    assert.equal(parents.length, 1);

    const { rows: links } = await query(
      'SELECT parent_id FROM parent_wards WHERE student_id=$1',
      [studentId],
    );
    assert.deepEqual(links.map(row => row.parent_id), [parents[0].id]);
  } finally {
    if (studentId) await query('DELETE FROM students WHERE id=$1', [studentId]);
    await query('DELETE FROM users WHERE username=ANY($1::text[])', [usernames]);
  }
});

test('concurrent class-code claims can link one student to only one account', async () => {
  const className = `BSEC8 Claim ${suffix()}`;
  const admissionNumber = admission('CLAIM-RACE');
  const accessCode = `claim-${suffix()}`;
  let studentId: string | undefined;
  let claimedUsername: string | undefined;
  let accessCodeId: number | undefined;

  try {
    const { rows: students } = await query(
      `INSERT INTO students(full_name,class_name,school_code,admission_number)
       VALUES($1,$2,'primary',$3) RETURNING id`,
      ['BSEC8 Claim Student', className, admissionNumber],
    );
    studentId = students[0].id;
    const { rows: codes } = await query(
      `INSERT INTO class_access_codes(school_code,class_name,code)
       VALUES('primary',$1,$2) RETURNING id`,
      [className, accessCode],
    );
    accessCodeId = codes[0].id;

    const results = await Promise.all([1, 2].map(() => claimStudentAccount({
      schoolCode: 'primary',
      className,
      studentId: studentId!,
      admissionNumber,
      accessCode,
      passwordHash: 'test-password-hash',
    })));

    assert.equal(results.filter(result => result.kind === 'claimed').length, 1);
    assert.equal(results.filter(result => result.kind === 'student_not_found').length, 1);
    const successfulClaim = results.find(result => result.kind === 'claimed');
    if (successfulClaim?.kind === 'claimed') claimedUsername = successfulClaim.username;

    const { rows: linked } = await query('SELECT user_id FROM students WHERE id=$1', [studentId]);
    assert.ok(linked[0].user_id);
    const { rows: accounts } = await query(
      `SELECT id FROM users WHERE id=$1`,
      [linked[0].user_id],
    );
    assert.equal(accounts.length, 1);
    assert.equal(accounts[0].id, linked[0].user_id);
  } finally {
    if (claimedUsername) await query('DELETE FROM users WHERE username=$1', [claimedUsername]);
    if (studentId) await query('DELETE FROM students WHERE id=$1', [studentId]);
    if (accessCodeId) await query('DELETE FROM class_access_codes WHERE id=$1', [accessCodeId]);
  }
});

test('self-claim roster requires a valid class code and returns only unclaimed minimal fields', async () => {
  const className = `BSEC8 Roster ${suffix()}`;
  const admissionNumber = admission('ROSTER');
  const accessCode = `roster-${suffix()}`;
  let studentId: string | undefined;
  let deletedStudentId: string | undefined;
  let accessCodeId: number | undefined;
  try {
    const { rows: active } = await query(
      `INSERT INTO students(full_name,class_name,school_code,admission_number) VALUES($1,$2,'primary',$3) RETURNING id`,
      ['BSEC8 Roster Student', className, admissionNumber],
    );
    studentId = active[0].id;
    const { rows: deleted } = await query(
      `INSERT INTO students(full_name,class_name,school_code,admission_number,deleted_at) VALUES($1,$2,'primary',$3,now()) RETURNING id`,
      ['BSEC8 Deleted Roster Student', className, admission('ROSTER-DELETED')],
    );
    deletedStudentId = deleted[0].id;
    const { rows: codes } = await query(
      `INSERT INTO class_access_codes(school_code,class_name,code) VALUES('primary',$1,$2) RETURNING id`,
      [className, accessCode],
    );
    accessCodeId = codes[0].id;
    const denied = await listUnclaimedStudentRoster({ schoolCode: 'primary', className, accessCode: 'wrong-code' });
    assert.deepEqual(denied, { kind: 'invalid_code' });
    const allowed = await listUnclaimedStudentRoster({ schoolCode: 'primary', className, accessCode });
    assert.equal(allowed.kind, 'listed');
    if (allowed.kind === 'listed') {
      assert.deepEqual(allowed.students, [{ id: studentId, full_name: 'BSEC8 Roster Student' }]);
      assert.equal('admission_number' in allowed.students[0], false);
      assert.equal('user_id' in allowed.students[0], false);
    }
  } finally {
    if (studentId) await query('DELETE FROM students WHERE id=$1', [studentId]);
    if (deletedStudentId) await query('DELETE FROM students WHERE id=$1', [deletedStudentId]);
    if (accessCodeId) await query('DELETE FROM class_access_codes WHERE id=$1', [accessCodeId]);
  }
});

test('self-claim roster applies the five-attempt class-code lockout before listing names', async () => {
  const className = `BSEC8 Lockout ${suffix()}`;
  const accessCode = `lockout-${suffix()}`;
  let accessCodeId: number | undefined;
  try {
    const { rows } = await query(
      `INSERT INTO class_access_codes(school_code,class_name,code) VALUES('primary',$1,$2) RETURNING id`,
      [className, accessCode],
    );
    accessCodeId = rows[0].id;
    for (let attempt = 0; attempt < 5; attempt++) {
      const result = await listUnclaimedStudentRoster({ schoolCode: 'primary', className, accessCode: 'wrong-code' });
      assert.deepEqual(result, { kind: 'invalid_code' });
    }
    const locked = await listUnclaimedStudentRoster({ schoolCode: 'primary', className, accessCode });
    assert.equal(locked.kind, 'locked');
    if (locked.kind === 'locked') assert.ok(locked.retryAfterMinutes >= 1);
  } finally {
    if (accessCodeId) await query('DELETE FROM class_access_codes WHERE id=$1', [accessCodeId]);
  }
});
test('soft-deleted enrollment records cannot be claimed through public self-registration', async () => {
  const admissionNumber = admission('DELETED');
  const username = `bsec8-deleted-${suffix()}`;
  let studentId: string | undefined;

  try {
    const { rows } = await query(
      `INSERT INTO students(full_name,class_name,school_code,admission_number,deleted_at)
       VALUES($1,$2,'primary',$3,now()) RETURNING id`,
      ['BSEC8 Deleted Student', 'Primary 1', admissionNumber],
    );
    studentId = rows[0].id;

    const result = await registerSelfServiceAccount({
      role: 'student',
      fullName: 'BSEC8 Deleted Student',
      phone: '08000000000',
      schoolCode: 'primary',
      username,
      passwordHash: 'test-password-hash',
      admissionNumber,
    });
    assert.deepEqual(result, { kind: 'student_not_found' });

    const { rows: accounts } = await query('SELECT id FROM users WHERE username=$1', [username]);
    assert.equal(accounts.length, 0);
  } finally {
    if (studentId) await query('DELETE FROM students WHERE id=$1', [studentId]);
    await query('DELETE FROM users WHERE username=$1', [username]);
  }
});

test('failed student-link write rolls back the newly inserted self-registration account', async () => {
  const admissionNumber = admission('ROLLBACK');
  const username = `bsec8-rollback-${suffix()}`;
  const triggerName = `bsec8_fail_link_${suffix()}`;
  const functionName = `bsec8_fail_link_fn_${suffix()}`;
  let studentId: string | undefined;

  try {
    const { rows } = await query(
      `INSERT INTO students(full_name,class_name,school_code,admission_number)
       VALUES($1,$2,'primary',$3) RETURNING id`,
      ['BSEC8 Rollback Student', 'Primary 3', admissionNumber],
    );
    studentId = rows[0].id;

    await query(`CREATE FUNCTION public.${functionName}() RETURNS trigger
      LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.id = '${studentId}'::uuid THEN
          RAISE EXCEPTION 'simulated student-link failure';
        END IF;
        RETURN NEW;
      END;
      $$`);
    await query(`CREATE TRIGGER ${triggerName}
      BEFORE UPDATE OF user_id ON public.students
      FOR EACH ROW EXECUTE FUNCTION public.${functionName}()`);

    await assert.rejects(registerSelfServiceAccount({
      role: 'student',
      fullName: 'BSEC8 Rollback Student',
      phone: '08000000000',
      schoolCode: 'primary',
      username,
      passwordHash: 'test-password-hash',
      admissionNumber,
    }), /simulated student-link failure/);

    const { rows: accounts } = await query('SELECT id FROM users WHERE username=$1', [username]);
    assert.equal(accounts.length, 0, 'account insert must roll back with the failed student link');
    const { rows: studentRows } = await query('SELECT user_id FROM students WHERE id=$1', [studentId]);
    assert.equal(studentRows[0].user_id, null);
  } finally {
    await query(`DROP TRIGGER IF EXISTS ${triggerName} ON public.students`);
    await query(`DROP FUNCTION IF EXISTS public.${functionName}()`);
    if (studentId) await query('DELETE FROM students WHERE id=$1', [studentId]);
    await query('DELETE FROM users WHERE username=$1', [username]);
  }
});


test('student self-registration can create an online-only profile without an admission number or physical roster membership', async () => {
  const username = `bsec8-online-${suffix()}`;
  let userId: string | undefined;
  let onlineStudentId: string | undefined;
  try {
    const result = await registerSelfServiceAccount({
      role: 'student',
      fullName: 'BSEC8 Online Learner',
      phone: '08000000001',
      schoolCode: 'primary',
      username,
      passwordHash: 'test-password-hash',
      className: 'Primary 4',
    });
    assert.deepEqual(result, { kind: 'registered', username });

    const { rows: users } = await query('SELECT id, pending_admin_review FROM users WHERE username=$1', [username]);
    userId = String(users[0].id);
    assert.equal(users[0].pending_admin_review, true, 'stored review state remains available if free launch ends');

    const { rows: students } = await query(
      'SELECT id, admission_number, class_name FROM students WHERE user_id=$1',
      [userId],
    );
    assert.equal(students.length, 1);
    onlineStudentId = String(students[0].id);
    assert.equal(students[0].admission_number, null);
    assert.equal(students[0].class_name, 'Primary 4');

    const { rows: memberships } = await query(
      'SELECT count(*)::int AS count FROM report_roster_memberships WHERE student_id=$1',
      [onlineStudentId],
    );
    assert.equal(memberships[0].count, 0, 'online-only profile must not become a physical report-roster member');

    const { rows: auditRows } = await query(
      "SELECT event_hash FROM audit_log WHERE action='self_register' AND entity_id=$1 ORDER BY id DESC LIMIT 1",
      [userId],
    );
    assert.ok(auditRows[0]?.event_hash, 'self-registration security event must be hash-chained');
  } finally {
    if (onlineStudentId) await query('DELETE FROM students WHERE id=$1', [onlineStudentId]);
    if (userId) await query('DELETE FROM users WHERE id=$1', [userId]);
  }
});


test('teacher self-registration stores multiple requested class-teacher allocations as pending', async () => {
  const username = `bsec8-teacher-class-${suffix()}`;
  let userId: string | undefined;
  try {
    const { rows: classes } = await query(
      "SELECT name FROM classes WHERE school_code='primary' ORDER BY id LIMIT 2",
    );
    assert.equal(classes.length, 2, 'fixture requires two primary-school classes');
    const classNames = classes.map(row => String(row.name));
    const result = await registerSelfServiceAccount({
      role: 'teacher',
      fullName: 'BSEC8 Class Teacher',
      phone: phone(),
      schoolCode: 'primary',
      username,
      passwordHash: 'test-password-hash',
      teacherType: 'class_teacher',
      teacherClassNames: classNames,
      teacherSubjectIds: [],
    });
    assert.deepEqual(result, { kind: 'registered', username });
    const { rows: users } = await query(
      'SELECT id, pending_admin_review FROM users WHERE username=$1',
      [username],
    );
    userId = String(users[0].id);
    assert.equal(users[0].pending_admin_review, true);
    const { rows: assignments } = await query(
      'SELECT role,status,origin FROM teacher_assignments WHERE user_id=$1 ORDER BY id',
      [userId],
    );
    assert.equal(assignments.length, 2);
    assert.ok(assignments.every(row => row.role === 'class_teacher' && row.status === 'pending' && row.origin === 'self_registration'));
  } finally {
    if (userId) await query('DELETE FROM users WHERE id=$1', [userId]);
    else await query('DELETE FROM users WHERE username=$1', [username]);
  }
});

test('teacher self-registration stores subject-by-class choices as pending exact grants', async () => {
  const username = `bsec8-teacher-subject-${suffix()}`;
  let userId: string | undefined;
  const classNames = [`BSEC8 Subject Class A ${suffix()}`, `BSEC8 Subject Class B ${suffix()}`];
  try {
    await query(
      'INSERT INTO classes(school_code,name) VALUES($1,$2),($1,$3)',
      ['secondary', classNames[0], classNames[1]],
    );
    const { rows: subjects } = await query(
      "SELECT id FROM subjects WHERE school_code='secondary' ORDER BY id LIMIT 2",
    );
    assert.equal(subjects.length, 2, 'migration 0024 supplies two canonical secondary-school subjects');
    const subjectIds = subjects.map(row => Number(row.id));
    await assert.rejects(
      registerSelfServiceAccount({
        role: 'teacher',
        fullName: 'BSEC8 Subject Teacher',
        phone: phone(),
        schoolCode: 'secondary',
        username,
        passwordHash: 'test-password-hash',
        teacherType: 'subject_teacher',
        teacherClassNames: classNames,
        teacherSubjectIds: [...subjectIds, subjectIds[0]],
      }),
      /Teaching subjects must be unique/,
    );
    const result = await registerSelfServiceAccount({
      role: 'teacher',
      fullName: 'BSEC8 Subject Teacher',
      phone: phone(),
      schoolCode: 'secondary',
      username,
      passwordHash: 'test-password-hash',
      teacherType: 'subject_teacher',
      teacherClassNames: classNames,
      teacherSubjectIds: subjectIds,
    });
    assert.deepEqual(result, { kind: 'registered', username });
    const { rows: users } = await query('SELECT id FROM users WHERE username=$1', [username]);
    userId = String(users[0].id);
    const { rows: assignments } = await query(
      'SELECT role,status,origin,subject_id FROM teacher_assignments WHERE user_id=$1',
      [userId],
    );
    assert.equal(assignments.length, 4);
    assert.ok(assignments.every(row => row.role === 'subject_teacher' && row.status === 'pending' && row.origin === 'self_registration'));
    assert.deepEqual(new Set(assignments.map(row => Number(row.subject_id))), new Set(subjectIds));
  } finally {
    if (userId) await query('DELETE FROM users WHERE id=$1', [userId]);
    else await query('DELETE FROM users WHERE username=$1', [username]);
    await query('DELETE FROM classes WHERE school_code=$1 AND name=ANY($2::text[])', ['secondary', classNames]);
  }
});
