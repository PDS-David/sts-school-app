import assert from 'node:assert/strict';
import { pool } from '../dist/db/pool.js';
import { createStagingAdmin } from '../dist/db/createStagingAdmin.js';

const base = (process.env.STAGING_API_BASE_URL || '').replace(/\/+$/, '');
const adminPassword = process.env.STAGING_ADMIN_PASSWORD;
const databaseName = 'sts_school_staging_db';
const adminUsername = 'staging_qa_admin';
const studentUsername = 'staging_qa_student';
const studentPin = '684291';

if (!base || !adminPassword) throw new Error('STAGING_API_BASE_URL and STAGING_ADMIN_PASSWORD are required.');

async function request(path, { method = 'GET', token, body } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  const payload = await response.json().catch(() => ({}));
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
  for (let wave = 0; wave < 5; wave++) {
    await Promise.all(Array.from({ length: 20 }, async (_, index) => {
      const started = performance.now();
      const path = index % 2 === 0 ? '/learning/subjects' : '/learning/ss1/lessons';
      const payload = await request(path, { token: studentLogin.access_token });
      assert.ok(Array.isArray(index % 2 === 0 ? payload.subjects : payload.lessons));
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
  assert.ok(Array.isArray(ss3Subjects.subjects) && ss3Subjects.subjects.length > 0,
    'SS3 student must discover approved SS2/SS3 package subjects');
  const ss3Preparation = await request('/learning/ss23/preparation', { token: ss3Login.access_token });
  assert.ok(Array.isArray(ss3Preparation.units) && ss3Preparation.units.length > 0,
    'SS3 student must receive examination-preparation units');
  const ss3Unit = ss3Preparation.units[0];
  const ss3Detail = await request(`/learning/ss23/units/${encodeURIComponent(ss3Unit.id)}`, {
    token: ss3Login.access_token,
  });
  assert.ok(ss3Detail.unit && typeof ss3Detail.unit.body === 'string' && ss3Detail.unit.body.length > 100,
    'SS3 preparation unit must deliver its source-backed content');
  const ss3Generated = await request(`/learning/ss23/units/${encodeURIComponent(ss3Unit.id)}/generate`, {
    method: 'POST',
    token: ss3Login.access_token,
    body: {},
  });
  assert.equal(ss3Generated.ok, true);
  assert.ok(ss3Generated.lesson.practice_questions.length >= 5);
  const ss3Progress = await request(`/learning/ss23/units/${encodeURIComponent(ss3Unit.id)}/progress`, {
    method: 'POST',
    token: ss3Login.access_token,
    body: {},
  });
  assert.equal(ss3Progress.completed, true);
  const ss3ProgressRows = await pool.query(
    'SELECT count(*)::int AS n FROM student_curriculum_lesson_progress WHERE student_id=$1',
    [ss3StudentId],
  );
  assert.ok(ss3ProgressRows.rows[0].n >= 1);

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
      '100 authenticated student-learning reads at 20 concurrent requests',
      'SS3 subject discovery and exam-preparation unit delivery',
      'SS3 AI preparation lesson generation and progress persistence',
    ],
    class: 'SS 1 and SS 3',
    ss3: { subjectCount: ss3Subjects.subjects.length, unitCount: ss3Preparation.units.length, generatedPracticeCount: ss3Generated.lesson.practice_questions.length },
    packageSubjectCount: subjects.subjects.length,
    packageLessonCount: lessonList.lessons.length,
    generatedPracticeCount: generated.lesson.practice_questions.length,
    concurrencySmoke: { requests: readLatencies.length, concurrency: 20, p95Ms: readP95Ms, maxMs: readMaxMs },
  }));
} finally {
  await pool.end();
}
