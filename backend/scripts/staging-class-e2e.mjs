import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { pool } from '../dist/db/pool.js';

const base = String(process.env.STAGING_API_BASE_URL || '').replace(/\/+$/, '');
const password = process.env.STAGING_ADMIN_PASSWORD;
assert.ok(base.startsWith('https://') && password);

for (const url of [`${base}/health/ready`, 'https://sts-school-staging-ai-mock.onrender.com/health']) {
  console.log(`[staging-class-e2e] waiting for ${url}`);
  let ready = false;
  let lastFailure = 'no response';
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
      lastFailure = `HTTP ${response.status}`;
      if (response.ok) {
        console.log(`[staging-class-e2e] dependency ready: ${url} (${response.status})`);
        ready = true;
        break;
      }
    } catch (error) {
      lastFailure = error instanceof Error ? error.message : String(error);
      if (attempt === 0 || (attempt + 1) % 10 === 0) {
        console.log(`[staging-class-e2e] dependency retry ${attempt + 1}/60: ${lastFailure}`);
      }
    }
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
  assert.equal(ready, true, `staging dependency did not become ready: ${new URL(url).hostname}; last result: ${lastFailure}`);
}

async function request(path, options = {}) {
  const response = await fetch(`${base}${path}`, {
    method: options.method || 'GET',
    headers: {
      ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
      ...(options.body ? { 'content-type': 'application/json' } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout(60000),
  });
  const payload = await response.json().catch(() => ({}));
  if (options.expectedStatus !== undefined) {
    assert.equal(response.status, options.expectedStatus);
    return payload;
  }
  assert.equal(response.ok, true, `${options.method || 'GET'} ${path}: ${response.status} ${JSON.stringify(payload)}`);
  return payload;
}

try {
  const db = await pool.query("SELECT current_database() AS name, to_regclass('public.app_bootstrap') IS NOT NULL AS bootstrapped");
  assert.equal(db.rows[0].name, 'sts_school_staging_db');
  assert.equal(db.rows[0].bootstrapped, true);

  const password = process.env.STAGING_ADMIN_PASSWORD;
  assert.ok(password && password.length >= 12);
  const primaryAdminRecord = await pool.query('SELECT id,role,school_code,is_active FROM users WHERE username=$1', ['staging_qa_primary_admin']);
  if (!primaryAdminRecord.rows.length) {
    const hash = await bcrypt.hash(password, 10);
    await pool.query(
      "INSERT INTO users(username,password_hash,role,school_code,full_name,must_change_pw,is_active) VALUES($1,$2,'admin','primary','STS Staging Primary QA Administrator',FALSE,TRUE)",
      ['staging_qa_primary_admin', hash],
    );
  } else {
    assert.equal(primaryAdminRecord.rows[0].role, 'admin');
    assert.equal(primaryAdminRecord.rows[0].school_code, 'primary');
    assert.equal(primaryAdminRecord.rows[0].is_active, true);
  }


  const secondaryAdminRecord = await pool.query('SELECT id,role,school_code,is_active FROM users WHERE username=$1', ['staging_qa_admin']);
  if (!secondaryAdminRecord.rows.length) {
    const hash = await bcrypt.hash(password, 10);
    await pool.query(
      "INSERT INTO users(username,password_hash,role,school_code,full_name,must_change_pw,is_active) VALUES($1,$2,'admin','secondary','STS Staging Secondary QA Administrator',FALSE,TRUE)",
      ['staging_qa_admin', hash],
    );
  } else {
    assert.equal(secondaryAdminRecord.rows[0].role, 'admin');
    assert.equal(secondaryAdminRecord.rows[0].school_code, 'secondary');
    assert.equal(secondaryAdminRecord.rows[0].is_active, true);
  }

  const fixtureClasses = [
    ...['Primary 1','Primary 2','Primary 3','Primary 4','Primary 5','Primary 6'].map(className => ({ className, school: 'primary' })),
    ...['JSS 1','JSS 2','JSS 3'].map(className => ({ className, school: 'secondary' })),
  ];
  for (const item of fixtureClasses) {
    const subject = await pool.query(
      "INSERT INTO subjects(school_code,name) VALUES($1,'STS QA Learning Fixture') ON CONFLICT(school_code,name) DO UPDATE SET name=EXCLUDED.name RETURNING id",
      [item.school],
    );
    const term = await pool.query(
      "SELECT id FROM terms WHERE school_code=$1 AND name='1st Term' AND academic_year='2026/2027' LIMIT 1",
      [item.school],
    );
    assert.ok(term.rows[0]?.id);
    const title = `STS QA-only learning fixture for ${item.className}`;
    const existingTopic = await pool.query(
      'SELECT id FROM topics WHERE school_code=$1 AND subject_id=$2 AND class_name=$3 AND title=$4 LIMIT 1',
      [item.school, subject.rows[0].id, item.className, title],
    );
    if (!existingTopic.rows.length) {
      await pool.query(
        "INSERT INTO topics(school_code,subject_id,class_name,term_id,title,description,summary,term_label,source_reference,curriculum_source) VALUES($1,$2,$3,$4,$5,$6,$7,'1st Term',$7,'LEGACY')",
        [
          item.school, subject.rows[0].id, item.className, term.rows[0].id, title,
          'Staging-only synthetic QA fixture. Not NERDC curriculum and never valid as real student content.',
          'Synthetic fixture for testing student lesson delivery, practice generation and progress persistence.',
        ],
      );
    }
  }

  const [primaryAdmin, secondaryAdmin] = await Promise.all([
    request('/auth/login', { method: 'POST', body: { username: 'staging_qa_primary_admin', password, school_code: 'primary' } }),
    request('/auth/login', { method: 'POST', body: { username: 'staging_qa_admin', password, school_code: 'secondary' } }),
  ]);
  const classes = [
    ...['Primary 1','Primary 2','Primary 3','Primary 4','Primary 5','Primary 6'].map((className, i) => ({ className, school: 'primary', index: i + 1, admin: primaryAdmin.access_token })),
    ...['JSS 1','JSS 2','JSS 3'].map((className, i) => ({ className, school: 'secondary', index: i + 7, admin: secondaryAdmin.access_token })),
  ];
  const journeys = [];
  const tokens = new Map();
  const topicIds = new Map();

  for (const item of classes) {
    const username = `staging_qa_${item.school}_${item.className.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
    const pin = String(731000 + item.index);
    const phone = `0802${String(1000000 + item.index).slice(-7)}`;
    const subject = await pool.query("SELECT id FROM subjects WHERE school_code=$1 AND name='STS QA Learning Fixture'", [item.school]);
    assert.ok(subject.rows[0]?.id);
    const title = `STS QA-only learning fixture for ${item.className}`;
    const topic = await pool.query(
      'SELECT id FROM topics WHERE school_code=$1 AND subject_id=$2 AND class_name=$3 AND title=$4 LIMIT 1',
      [item.school, subject.rows[0].id, item.className, title],
    );
    assert.ok(topic.rows[0]?.id);

    const existing = await pool.query('SELECT id,pending_admin_review FROM users WHERE username=$1', [username]);
    if (!existing.rows.length) {
      const registration = await request('/auth/self-register', {
        method: 'POST',
        body: { role: 'student', full_name: `STS QA ${item.className}`, phone, school_code: item.school, username, class_name: item.className, pin },
      });
      assert.equal(registration.approval_required, true);
    }
    const account = await pool.query('SELECT id,pending_admin_review FROM users WHERE username=$1', [username]);
    if (account.rows[0].pending_admin_review) {
      const pending = await request('/registrations/pending', { token: item.admin });
      const candidate = pending.registrations.find(row => row.username === username);
      assert.ok(candidate);
      await request(`/admin/users/${candidate.id}/approve`, { method: 'POST', token: item.admin, body: {} });
    }
    const profile = await pool.query('SELECT id,class_name,school_code FROM students WHERE user_id=$1', [account.rows[0].id]);
    assert.equal(profile.rows[0].class_name, item.className);
    assert.equal(profile.rows[0].school_code, item.school);
    const login = await request('/auth/login', { method: 'POST', body: { username, pin, school_code: item.school } });
    assert.ok(login.access_token);
    tokens.set(`${item.school}/${item.className}`, login.access_token);
    topicIds.set(`${item.school}/${item.className}`, Number(topic.rows[0].id));

    const subjects = await request('/learning/subjects', { token: login.access_token });
    assert.ok(subjects.subjects.some(row => Number(row.id) === Number(subject.rows[0].id)));
    const topicList = await request(`/learning/topics?subject_id=${subject.rows[0].id}`, { token: login.access_token });
    assert.ok(topicList.topics.some(row => Number(row.id) === Number(topic.rows[0].id)));
    assert.ok(topicList.topics.every(row => !row.class_name || row.class_name === item.className));

    const lesson = await request(`/learning/topics/${topic.rows[0].id}/lesson`, { method: 'POST', token: login.access_token, body: {} });
    assert.equal(lesson.ok, true);
    if (item.className === 'Primary 4') {
      assert.equal(lesson.lesson, undefined);
      assert.equal(lesson.practice_questions.length, 0);
      assert.ok(String(lesson.note).includes('temporarily unavailable'),
        'unverified Primary 4 source content must remain withheld rather than be taught by AI');
      journeys.push({ class: item.className, school: item.school, subjects: true, lesson: 'withheld-by-source-gate', practiceQuestions: 0, progress: false });
      continue;
    }
    assert.ok(lesson.lesson.sections.length >= 2);
    assert.ok(lesson.practice_questions.length >= 5);
    assert.ok(lesson.practice_questions.every(q => q.options.length === 4 && q.correct_keys.length && q.explanation.length >= 8));
    const progress = await request(`/learning/topics/${topic.rows[0].id}/progress`, { method: 'POST', token: login.access_token, body: {} });
    assert.equal(progress.completed, true);
    const saved = await pool.query('SELECT count(*)::int AS n FROM topic_completions WHERE student_id=$1 AND topic_id=$2', [profile.rows[0].id, topic.rows[0].id]);
    assert.equal(saved.rows[0].n, 1);
    journeys.push({ class: item.className, school: item.school, subjects: true, lesson: true, practiceQuestions: lesson.practice_questions.length, progress: true });
  }

  const wrongClass = await request(`/learning/topics/${topicIds.get('primary/Primary 2')}/lesson`, {
    method: 'POST', token: tokens.get('primary/Primary 1'), body: {}, expectedStatus: 403,
  });
  assert.ok(wrongClass.error);
  const wrongSchool = await request(`/learning/topics/${topicIds.get('primary/Primary 1')}/lesson`, {
    method: 'POST', token: tokens.get('secondary/JSS 1'), body: {}, expectedStatus: 403,
  });
  assert.ok(wrongSchool.error);


  const primary1TopicId = topicIds.get('primary/Primary 1');
  const primary1Token = tokens.get('primary/Primary 1');
  const topicAssessment = await request(`/learning/topics/${primary1TopicId}/complete`, {
    method: 'POST', token: primary1Token, body: {},
  });
  assert.equal(topicAssessment.ok, true);
  assert.ok(['open', 'submitted'].includes(topicAssessment.assessment_status), 'the topic assessment must remain available or retain its submitted state');
  assert.ok(topicAssessment.practice_questions.length >= 5);
  assert.ok(topicAssessment.practice_questions.every(q => q.explanation.length >= 8));

  const availableAssessments = await request('/learning/assessments', { token: primary1Token });
  const generatedAssessment = availableAssessments.assessments.find(a =>
    (topicAssessment.assessment_id && String(a.id) === String(topicAssessment.assessment_id)) ||
    (a.class_name === 'Primary 1' && String(a.title).includes('STS QA-only learning fixture')));
  assert.ok(generatedAssessment, 'the generated topic assessment must appear in the Primary 1 student assessment list');
  const assessmentQuestions = await request(`/learning/assessments/${generatedAssessment.id}/questions`, {
    token: primary1Token,
  });
  assert.ok(assessmentQuestions.questions.length >= 5);
  assert.ok(assessmentQuestions.questions.every(q => !Object.hasOwn(q, 'correct_keys')),
    'students must not receive answer keys before submitting');

  if (!generatedAssessment.already_submitted) {
    const answers = Object.fromEntries(assessmentQuestions.questions.map(q => [String(q.id), 'A']));
    const submitted = await request(`/learning/assessments/${generatedAssessment.id}/submit`, {
      method: 'POST', token: primary1Token, body: { answers },
    });
    assert.equal(Number(submitted.auto_score), assessmentQuestions.questions.length);
    assert.equal(Number(submitted.submission.total_score), assessmentQuestions.questions.length);
    const duplicate = await request(`/learning/assessments/${generatedAssessment.id}/submit`, {
      method: 'POST', token: primary1Token, body: { answers }, expectedStatus: 409,
    });
    assert.ok(duplicate.error);
  } else {
    assert.equal(Number(generatedAssessment.my_score), assessmentQuestions.questions.length);
  }
  const afterSubmission = await request('/learning/assessments', { token: primary1Token });
  const savedAssessment = afterSubmission.assessments.find(a => String(a.id) === String(generatedAssessment.id));
  assert.equal(savedAssessment.already_submitted, true);
  assert.equal(Number(savedAssessment.my_score), assessmentQuestions.questions.length);
  const passed = await pool.query(
    'SELECT passed,score_percent FROM topic_completions WHERE topic_id=$1 AND student_id=(SELECT id FROM students WHERE user_id=(SELECT id FROM users WHERE username=$2))',
    [primary1TopicId, 'staging_qa_primary_primary_1'],
  );
  assert.equal(passed.rows[0]?.passed, true);
  assert.equal(Number(passed.rows[0]?.score_percent), 100);


  const fixtureSubject = await pool.query(
    "SELECT id FROM subjects WHERE school_code='primary' AND name='STS QA Learning Fixture' LIMIT 1",
  );
  const firstPracticeSet = await request('/class-practice/sets', {
    method: 'POST',
    token: primary1Token,
    body: {
      topic_id: primary1TopicId,
      class_name: 'Primary 1',
      subject_id: Number(fixtureSubject.rows[0].id),
      subject_name: 'STS QA Learning Fixture',
      topic_title: 'STS QA-only learning fixture for Primary 1',
    },
  });
  assert.ok(firstPracticeSet.set?.id);
  assert.ok(firstPracticeSet.questions.length >= 3);
  assert.ok(firstPracticeSet.questions.every(q =>
    !Object.hasOwn(q, 'correct_answer') && !Object.hasOwn(q, 'explanation')),
    'practice answer keys and explanations must remain hidden before submission');
  const wrongAnswers = firstPracticeSet.questions.map(q => ({ question_id: q.id, answer: 'B' }));
  const practiceResult = await request(`/class-practice/sets/${firstPracticeSet.set.id}/submit`, {
    method: 'POST', token: primary1Token, body: { answers: wrongAnswers },
  });
  assert.equal(practiceResult.submitted, true);
  assert.equal(practiceResult.score, 0);
  assert.equal(practiceResult.percentage, 0);
  assert.ok(practiceResult.results.every(r => r.correct === false && r.explanation.length >= 8));
  const persistedPractice = await request(`/class-practice/sets/${firstPracticeSet.set.id}`, {
    token: primary1Token,
  });
  assert.equal(persistedPractice.result.submitted, true);
  assert.equal(persistedPractice.result.results.length, firstPracticeSet.questions.length);
  assert.ok(persistedPractice.result.results.every(r => typeof r.explanation === 'string' && r.explanation.length >= 8));

  const weakProgress = await request('/class-practice/progress', { token: primary1Token });
  assert.ok(weakProgress.remediation_recommendations.length > 0);
  assert.ok(weakProgress.remediation_recommendations.every(r => Number(r.accuracy) < 0.7));
  const secondPracticeSet = await request('/class-practice/sets', {
    method: 'POST',
    token: primary1Token,
    body: {
      topic_id: primary1TopicId,
      class_name: 'Primary 1',
      subject_id: Number(fixtureSubject.rows[0].id),
      subject_name: 'STS QA Learning Fixture',
      topic_title: 'STS QA-only learning fixture for Primary 1',
    },
  });
  assert.ok(secondPracticeSet.adapted_to_weak_concepts.length > 0);
  const weakConceptLabels = new Set(secondPracticeSet.adapted_to_weak_concepts.map(x => x.concept));
  const targeted = secondPracticeSet.questions.filter(q => weakConceptLabels.has(q.concept)).length;
  assert.ok(targeted >= Math.ceil(secondPracticeSet.questions.length * 0.7),
    'the next practice set must focus at least 70% of questions on weak concepts');

  console.log(JSON.stringify({ result: 'PASS', classes: journeys, crossClassDenied: true, crossSchoolDenied: true }));
} finally {
  // The parent E2E runner owns and closes the shared PostgreSQL pool.
}
