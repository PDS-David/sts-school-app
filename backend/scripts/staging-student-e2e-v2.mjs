import assert from 'node:assert/strict';
import { pool } from '../dist/db/pool.js';
import { createStagingAdmin } from '../dist/db/createStagingAdmin.js';
import './staging-class-e2e.mjs';

const base = (process.env.STAGING_API_BASE_URL || '').replace(/\/+$/, '');
const adminPassword = process.env.STAGING_ADMIN_PASSWORD;
const databaseName = 'sts_school_staging_db';
const adminUsername = 'staging_qa_admin';
const studentUsername = 'staging_qa_student';
const studentPin = '684291';

if (!base || !adminPassword) throw new Error('STAGING_API_BASE_URL and STAGING_ADMIN_PASSWORD are required.');

async function request(path, { method = 'GET', token, body, expectedStatus } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(60_000),
  });
  const payload = await response.json().catch(() => ({}));
  if (expectedStatus !== undefined) {
    assert.equal(response.status, expectedStatus, `${method} ${path} must return HTTP ${expectedStatus}`);
    return payload;
  }
  if (!response.ok) {
    throw new Error(`${method} ${path} returned ${response.status}: ${JSON.stringify(payload)}`);
  }
  return payload;
}

async function waitForApiReady() {
  let lastStatus = 'unreachable';
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const response = await fetch(`${base}/health/ready`, { signal: AbortSignal.timeout(5_000) });
      lastStatus = String(response.status);
      if (response.ok) return;
    } catch {
      lastStatus = 'unreachable';
    }
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  throw new Error(`staging API did not become ready; last status: ${lastStatus}`);
}

try {
  await waitForApiReady();
  const existingAdmin = await pool.query(
    'SELECT id, role, is_active FROM users WHERE username=$1',
    [adminUsername],
  );
  if (existingAdmin.rows.length === 0) {
    const client = await pool.connect();
    try {
      const created = await createStagingAdmin(client, {
        username: adminUsername,
        schoolCode: 'secondary',
        fullName: 'STS Staging QA Administrator',
        password: adminPassword,
        apply: true,
        acknowledgedStaging: true,
        confirmDatabase: databaseName,
      });
      assert.equal(created.mode, 'applied');
    } finally {
      client.release();
    }
  } else {
    assert.equal(existingAdmin.rows[0].role, 'admin');
    assert.equal(existingAdmin.rows[0].is_active, true);
  }

  const adminLogin = await request('/auth/login', {
    method: 'POST',
    body: { username: adminUsername, password: adminPassword, school_code: 'secondary' },
  });
  assert.ok(adminLogin.access_token, 'staging admin login must issue an access token');

  const primaryAdminLogin = await request('/auth/login', {
    method: 'POST',
    body: { username: 'staging_qa_primary_admin', password: adminPassword, school_code: 'primary' },
  });
  assert.ok(primaryAdminLogin.access_token);

  const existingStudent = await pool.query(
    'SELECT id, pending_admin_review FROM users WHERE username=$1',
    [studentUsername],
  );
  if (existingStudent.rows.length === 0) {
    const registered = await request('/auth/self-register', {
      method: 'POST',
      body: {
        role: 'student',
        full_name: 'STS Staging QA Learner',
        phone: '08012345678',
        school_code: 'secondary',
        username: studentUsername,
        class_name: 'SS 1',
        pin: studentPin,
      },
    });
    assert.equal(registered.approval_required, true);
  }

  const studentAccount = await pool.query(
    'SELECT id, pending_admin_review FROM users WHERE username=$1',
    [studentUsername],
  );
  assert.equal(studentAccount.rows.length, 1);
  if (studentAccount.rows[0].pending_admin_review) {
    const pending = await request('/registrations/pending', { token: adminLogin.access_token });
    const target = pending.registrations.find((row) => row.username === studentUsername);
    assert.ok(target, 'new student must appear in the school-scoped admin approval inbox');
    await request(`/admin/users/${target.id}/approve`, {
      method: 'POST',
      token: adminLogin.access_token,
      body: {},
    });
  }

  const student = await pool.query('SELECT id FROM students WHERE user_id=$1', [studentAccount.rows[0].id]);
  const studentId = student.rows[0]?.id;
  assert.ok(studentId, 'online-only student account must have its linked student profile');

  const studentLogin = await request('/auth/login', {
    method: 'POST',
    body: { username: studentUsername, pin: studentPin, school_code: 'secondary' },
  });
  assert.ok(studentLogin.access_token, 'approved student login must issue an access token');
  assert.equal(studentLogin.pending_admin_review, false);

  const subjects = await request('/learning/subjects', { token: studentLogin.access_token });
  assert.ok(subjects.subjects.some((subject) => subject.class_name === 'SS 1' || subject.delivery_mode === 'SS1_PACKAGE'),
    'SS1 package subjects must be discoverable by an authenticated SS1 student');

  const readLatencies = [];
  for (let wave = 0; wave < 20; wave++) {
    await Promise.all(Array.from({ length: 5 }, async () => {
      const started = performance.now();
      const payload = await request('/learning/subjects', { token: studentLogin.access_token });
      assert.ok(Array.isArray(payload.subjects));
      readLatencies.push(performance.now() - started);
    }));
  }
  const sortedLatencies = [...readLatencies].sort((a, b) => a - b);
  const readP95Ms = Math.round(sortedLatencies[Math.ceil(sortedLatencies.length * 0.95) - 1]);
  const readMaxMs = Math.round(sortedLatencies[sortedLatencies.length - 1]);

  const lessonList = await request('/learning/ss1/lessons', { token: studentLogin.access_token });
  assert.ok(Array.isArray(lessonList.lessons) && lessonList.lessons.length > 0,
    'SS1 student must receive at least one approved package lesson');
  const lesson = lessonList.lessons[0];

  const lessonDetail = await request(`/learning/ss1/lessons/${encodeURIComponent(lesson.id)}`, {
    token: studentLogin.access_token,
  });
  assert.ok(lessonDetail.lesson && typeof lessonDetail.lesson.body === 'string' && lessonDetail.lesson.body.length > 100,
    'student lesson detail must include source-backed teaching content');

  const generated = await request(`/learning/ss1/lessons/${encodeURIComponent(lesson.id)}/generate`, {
    method: 'POST',
    token: studentLogin.access_token,
    body: {},
  });
  assert.equal(generated.ok, true);
  assert.ok(generated.lesson.sections.length >= 2);
  assert.ok(generated.lesson.practice_questions.length >= 5);
  assert.ok(generated.lesson.practice_questions.every((q) =>
    q.options.length === 4 && q.correct_keys.length >= 1 && q.explanation.length >= 8),
  'generated lesson must include answerable, explained practice questions');

  const progress = await request(`/learning/ss1/lessons/${encodeURIComponent(lesson.id)}/progress`, {
    method: 'POST',
    token: studentLogin.access_token,
    body: {},
  });
  assert.equal(progress.completed, true);

  const persisted = await pool.query(
    'SELECT count(*)::int AS n FROM student_curriculum_lesson_progress WHERE student_id=$1',
    [studentId],
  );
  assert.ok(persisted.rows[0].n >= 1, 'student lesson progress must persist in PostgreSQL');

  const ss3Username = 'staging_qa_ss3';
  const ss3Pin = '739154';
  const existingSs3 = await pool.query(
    'SELECT id, pending_admin_review FROM users WHERE username=$1',
    [ss3Username],
  );
  if (existingSs3.rows.length === 0) {
    const ss3Registration = await request('/auth/self-register', {
      method: 'POST',
      body: {
        role: 'student',
        full_name: 'STS Staging QA SS3 Learner',
        phone: '08012345679',
        school_code: 'secondary',
        username: ss3Username,
        class_name: 'SS 3',
        pin: ss3Pin,
      },
    });
    assert.equal(ss3Registration.approval_required, true);
  }
  const ss3Account = await pool.query(
    'SELECT id, pending_admin_review FROM users WHERE username=$1',
    [ss3Username],
  );
  assert.equal(ss3Account.rows.length, 1);
  if (ss3Account.rows[0].pending_admin_review) {
    const pendingSs3 = await request('/registrations/pending', { token: adminLogin.access_token });
    const targetSs3 = pendingSs3.registrations.find((row) => row.username === ss3Username);
    assert.ok(targetSs3, 'SS3 student must appear in the school-scoped approval inbox');
    await request(`/admin/users/${targetSs3.id}/approve`, {
      method: 'POST',
      token: adminLogin.access_token,
      body: {},
    });
  }
  const ss3Student = await pool.query('SELECT id FROM students WHERE user_id=$1', [ss3Account.rows[0].id]);
  const ss3StudentId = ss3Student.rows[0]?.id;
  assert.ok(ss3StudentId, 'SS3 student must have a linked student profile');
  const ss3Login = await request('/auth/login', {
    method: 'POST',
    body: { username: ss3Username, pin: ss3Pin, school_code: 'secondary' },
  });
  assert.ok(ss3Login.access_token);
  assert.equal(ss3Login.pending_admin_review, false);
  const ss3Subjects = await request('/learning/ss23/subjects', { token: ss3Login.access_token });
  assert.deepEqual(ss3Subjects.subjects, [],
    'SS3 subject tiles must remain hidden while every SS3 package is pending source/rights verification');
  const ss3Preparation = await request('/learning/ss23/preparation', { token: ss3Login.access_token });
  assert.deepEqual(ss3Preparation.units, [],
    'SS3 exam-preparation units must remain unavailable until source packages pass delivery gates');
  const ss3Lessons = await request('/learning/ss23/lessons', { token: ss3Login.access_token });
  assert.deepEqual(ss3Lessons.units, [],
    'SS3 students must not receive SS2 instructional package lessons');
  const blockedSs3Unit = await request('/learning/ss23/units/PREP-SS3-AGRICULTURAL-SCIENCE-T1-W1', {
    token: ss3Login.access_token,
    expectedStatus: 404,
  });
  assert.equal(blockedSs3Unit.error, 'Unit not found');

  const ss2Username = 'staging_qa_ss2';
  const ss2Pin = '739155';
  const existingSs2 = await pool.query(
    'SELECT id, pending_admin_review FROM users WHERE username=$1',
    [ss2Username],
  );
  if (existingSs2.rows.length === 0) {
    const ss2Registration = await request('/auth/self-register', {
      method: 'POST',
      body: {
        role: 'student',
        full_name: 'STS Staging QA SS2 Learner',
        phone: '08012345680',
        school_code: 'secondary',
        username: ss2Username,
        class_name: 'SS 2',
        pin: ss2Pin,
      },
    });
    assert.equal(ss2Registration.approval_required, true);
  }
  const ss2Account = await pool.query(
    'SELECT id, pending_admin_review FROM users WHERE username=$1',
    [ss2Username],
  );
  assert.equal(ss2Account.rows.length, 1);
  if (ss2Account.rows[0].pending_admin_review) {
    const pendingSs2 = await request('/registrations/pending', { token: adminLogin.access_token });
    const targetSs2 = pendingSs2.registrations.find((row) => row.username === ss2Username);
    assert.ok(targetSs2, 'SS2 student must appear in the school-scoped approval inbox');
    await request(`/admin/users/${targetSs2.id}/approve`, {
      method: 'POST',
      token: adminLogin.access_token,
      body: {},
    });
  }
  const ss2Login = await request('/auth/login', {
    method: 'POST',
    body: { username: ss2Username, pin: ss2Pin, school_code: 'secondary' },
  });
  assert.ok(ss2Login.access_token);
  assert.equal(ss2Login.pending_admin_review, false);
  const ss2Subjects = await request('/learning/ss23/subjects', { token: ss2Login.access_token });
  assert.deepEqual(ss2Subjects.subjects, [],
    'SS2 subject tiles must remain hidden while all SS2 packages are pending source/rights verification');
  const ss2Lessons = await request('/learning/ss23/lessons', { token: ss2Login.access_token });
  assert.deepEqual(ss2Lessons.units, [],
    'SS2 instructional units must remain unavailable until packages pass delivery gates');
  const ss2Preparation = await request('/learning/ss23/preparation', { token: ss2Login.access_token });
  assert.deepEqual(ss2Preparation.units, [],
    'SS2 students must not receive SS3 exam-preparation units');
  const blockedSs2Unit = await request('/learning/ss23/units/SUP-SS2-AGRICULTURAL-SCIENCE-T1-W01-SOIL', {
    token: ss2Login.access_token,
    expectedStatus: 404,
  });
  assert.equal(blockedSs2Unit.error, 'Unit not found');

  console.log(JSON.stringify({
    result: 'PASS',
    checks: [
      'first-admin bootstrap on isolated staging database',
      'student self-registration',
      'school-scoped admin approval',
      'approved student sign-in',
      'SS1 subject discovery',
      'SS1 source-backed lesson retrieval',
      'AI adapter contract and lesson schema validation (synthetic mock)',
      'five explained practice questions',
      'student progress persistence',
      '100 authenticated student-learning reads at 5 concurrent requests',
      'SS2 registration, approval and authenticated sign-in',
      'SS2 pending source/rights package delivery gate',
      'SS2 cannot access pending units or SS3 preparation content',
      'SS3 registration, approval and authenticated sign-in',
      'SS3 pending source/rights package delivery gate',
      'SS3 cannot access SS2 lessons or bypass blocked package delivery',
    ],
    class: 'SS 1, SS 2 and SS 3',
    ss2: { subjectTiles: ss2Subjects.subjects.length, deliverableLessons: ss2Lessons.units.length, blockedPendingPackages: true },
    ss3: { subjectTiles: ss3Subjects.subjects.length, deliverablePreparationUnits: ss3Preparation.units.length, blockedPendingPackages: true },
    packageSubjectCount: subjects.subjects.length,
    packageLessonCount: lessonList.lessons.length,
    generatedPracticeCount: generated.lesson.practice_questions.length,
    concurrencySmoke: { requests: readLatencies.length, concurrency: 5, endpoint: '/learning/subjects', p95Ms: readP95Ms, maxMs: readMaxMs },
  }));
} finally {
  await pool.end();
}
