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
    ],
    class: 'SS 1',
    packageSubjectCount: subjects.subjects.length,
    packageLessonCount: lessonList.lessons.length,
    generatedPracticeCount: generated.lesson.practice_questions.length,
    concurrencySmoke: { requests: readLatencies.length, concurrency: 20, p95Ms: readP95Ms, maxMs: readMaxMs },
  }));
} finally {
  await pool.end();
}
