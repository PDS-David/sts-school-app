import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after } from 'node:test';
import { pool, query } from '../../backend/src/db/pool.js';
import learningRouter from '../../backend/src/routes/learning.js';
import { signAccess } from '../../backend/src/utils/jwt.js';

const APPROVED_BIOLOGY_PACKAGE_COMMIT = '01219f42d126f0f0c3bfcedca4189746d568f7df';
const APPROVED_BIOLOGY_PACKAGE_BLOB = '7595aee193c4bf1d38aa276a854821cff90ea8e3';
const biologyPackageBytes = readFileSync(new URL('../../backend/src/db/ss1/subjects/biology.json', import.meta.url));
const biologyPackage = JSON.parse(biologyPackageBytes.toString('utf8'));
const actualBiologyPackageBlob = createHash('sha1')
  .update(Buffer.concat([Buffer.from('blob ' + biologyPackageBytes.length + '\0'), biologyPackageBytes]))
  .digest('hex');
const approvedLesson = biologyPackage.lessons.find((lesson: { id: string }) =>
  lesson.id === 'SUP-SS1-BIOLOGY-T1-W08-MODE-OF-NUTRITION'
);
if (!approvedLesson) throw new Error('The exact approved SS1 Biology package lesson is missing.');

after(async () => { await pool.end(); });

const fetchWithTimeout = (url: string, init?: RequestInit) =>
  fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });

async function listen(server: Server): Promise<number> {
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  return (server.address() as AddressInfo).port;
}

async function createUser(label: string, role: 'admin' | 'student', className: string | null) {
  const suffix = randomUUID();
  const username = 'ss1-biology-assessment-' + label + '-' + suffix;
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,assigned_class,is_active,pending_admin_review)
     VALUES($1,'test-hash',$2,$3,'secondary',$4,TRUE,FALSE) RETURNING id`,
    [username, role, 'SS1 Biology assessment ' + label, className],
  );
  const id = String(rows[0].id);
  let studentId: string | null = null;
  if (role === 'student') {
    const { rows: studentRows } = await query(
      `INSERT INTO students(full_name,class_name,school_code,admission_number,user_id)
       VALUES($1,$2,'secondary',$3,$4) RETURNING id`,
      ['SS1 Biology assessment ' + label, className, 'BIO-' + suffix, id],
    );
    studentId = String(studentRows[0].id);
  }
  return {
    id, studentId, username,
    token: signAccess({
      id, username, role, school_code: 'secondary',
      assigned_class: className, assigned_subject_ids: [],
    }),
  };
}

test('SS1 Biology formal assessment is created from the exact approved package, submitted, server-graded, reviewed and isolated', async () => {
  assert.equal(APPROVED_BIOLOGY_PACKAGE_COMMIT, '01219f42d126f0f0c3bfcedca4189746d568f7df');
  assert.equal(actualBiologyPackageBlob, APPROVED_BIOLOGY_PACKAGE_BLOB,
    'formal assessment test must use the exact owner-approved Biology package blob');
  await query("INSERT INTO schools(code,name) VALUES('secondary','Secondary') ON CONFLICT(code) DO NOTHING");
  const admin = await createUser('admin', 'admin', null);
  const student = await createUser('student', 'student', 'SS1');
  const secondStudent = await createUser('second-student', 'student', 'SS1');
  const otherClassStudent = await createUser('other-class', 'student', 'SS2');

  let subjectId: number | undefined;
  let topicId: number | undefined;
  let mcqId: number | undefined;
  let essayId: number | undefined;
  let assessmentId: string | undefined;
  let submissionId: string | undefined;
  let apiServer: Server | undefined;
  let providerServer: Server | undefined;
  const providerRequests: Array<{ task?: string; prompt?: string }> = [];
  const usageLogs: Array<Record<string, unknown>> = [];
  const originalLog = console.log;
  const previousAgentUrl = process.env.AI_AGENT_SERVICE_URL;
  const previousAgentKey = process.env.AI_AGENT_SERVICE_KEY;
  const previousGeminiKey = process.env.GEMINI_API_KEY;

  try {
    const { rows: subjects } = await query(
      `WITH inserted AS (
         INSERT INTO subjects(school_code,name,code) VALUES($1,$2,$3)
         ON CONFLICT (school_code,name) DO NOTHING
         RETURNING id
       )
       SELECT id FROM inserted
       UNION ALL
       SELECT id FROM subjects WHERE school_code=$1 AND name=$2
       LIMIT 1`,
      ['secondary', 'Biology', 'SS1-BIO-' + randomUUID().slice(0, 8)],
    );
    assert.ok(subjects[0]?.id, 'Biology subject must exist after bootstrap or fixture insertion');
    subjectId = Number(subjects[0].id);

    const { rows: topics } = await query(
      `INSERT INTO topics(school_code,subject_id,class_name,term_label,order_index,title,source_reference,summary)
       VALUES('secondary',$1,'SS1',$2,1,$3,$4,$5)
       RETURNING id`,
      [subjectId, '1st Term', approvedLesson.title, approvedLesson.body, approvedLesson.objectives.join(' ')],
    );
    topicId = Number(topics[0].id);

    const app = express();
    app.use(express.json());
    app.use('/learning', learningRouter);
    apiServer = app.listen(0, '127.0.0.1');
    const apiPort = await listen(apiServer);
    const baseUrl = 'http://127.0.0.1:' + apiPort + '/learning';

    const mcqResponse = await fetchWithTimeout(baseUrl + '/questions', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + admin.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        school_code: 'secondary', subject_id: subjectId, class_name: 'SS1',
        type: 'mcq', stem: 'Which mode of nutrition obtains nutrients from dead or decaying organic material?',
        options: [{ key: 'A', text: 'Saprotrophic nutrition' }, { key: 'B', text: 'Parasitic nutrition' }],
        correct_keys: ['A'], marks: 1,
      }),
    });
    assert.equal(mcqResponse.status, 201);
    mcqId = Number(((await mcqResponse.json()) as { question: { id: number } }).question.id);

    const essayResponse = await fetchWithTimeout(baseUrl + '/questions', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + admin.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        school_code: 'secondary', subject_id: subjectId, class_name: 'SS1',
        type: 'essay', stem: 'Explain how a saprotroph obtains nutrients from dead organic material.', marks: 5,
      }),
    });
    assert.equal(essayResponse.status, 201);
    essayId = Number(((await essayResponse.json()) as { question: { id: number } }).question.id);

    const createAssessment = await fetchWithTimeout(baseUrl + '/assessments', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + admin.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        school_code: 'secondary', subject_id: subjectId, class_name: 'SS1',
        title: 'SS1 Biology — Modes of Nutrition Formal Assessment',
        question_ids: [{ id: mcqId, points: 1 }, { id: essayId, points: 5 }],
      }),
    });
    assert.equal(createAssessment.status, 201);
    const assessment = ((await createAssessment.json()) as { assessment: { id: string; total_marks: number; status: string } }).assessment;
    assessmentId = assessment.id;
    assert.equal(Number(assessment.total_marks), 6);
    assert.equal(assessment.status, 'draft');

    const publish = await fetchWithTimeout(baseUrl + '/assessments/' + assessmentId + '/status', {
      method: 'PUT',
      headers: { Authorization: 'Bearer ' + admin.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'open' }),
    });
    assert.equal(publish.status, 200);

    await query('UPDATE topics SET generated_assessment_id=$1 WHERE id=$2', [assessmentId, topicId]);

    const providerPayload = JSON.stringify({
      points: 3,
      feedback: 'You correctly explained that a saprotroph digests dead material externally and absorbs soluble nutrients.',
    });
    providerServer = createServer((req, res) => {
      let body = '';
      req.on('data', chunk => { body += chunk.toString(); });
      req.on('end', () => {
        providerRequests.push(JSON.parse(body));
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ text: providerPayload }));
      });
    });
    providerServer.listen(0, '127.0.0.1');
    const providerPort = await listen(providerServer);
    process.env.AI_AGENT_SERVICE_URL = 'http://127.0.0.1:' + providerPort;
    process.env.AI_AGENT_SERVICE_KEY = 'deterministic-ss1-test-adapter';
    delete process.env.GEMINI_API_KEY;
    console.log = (...args: unknown[]) => {
      if (args[0] === '[AI Usage]' && typeof args[1] === 'string') {
        try { usageLogs.push(JSON.parse(args[1]) as Record<string, unknown>); } catch { /* retain original log only */ }
      }
      originalLog(...args);
    };

    const studentQuestions = await fetchWithTimeout(baseUrl + '/assessments/' + assessmentId + '/questions', {
      headers: { Authorization: 'Bearer ' + student.token },
    });
    assert.equal(studentQuestions.status, 200);
    const studentQuestionPayload = await studentQuestions.json() as { questions: Array<Record<string, unknown>> };
    assert.equal(studentQuestionPayload.questions.length, 2);
    assert.equal(studentQuestionPayload.questions.some(question => 'correct_keys' in question), false,
      'correct answer keys must never be sent to students');

    const unauthorizedQuestions = await fetchWithTimeout(baseUrl + '/assessments/' + assessmentId + '/questions', {
      headers: { Authorization: 'Bearer ' + otherClassStudent.token },
    });
    assert.equal(unauthorizedQuestions.status, 404, 'a student in another class must not access SS1 assessment content');

    const submit = await fetchWithTimeout(baseUrl + '/assessments/' + assessmentId + '/submit', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + student.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers: {
        [mcqId]: 'A',
        [essayId]: 'A saprotroph releases digestive enzymes onto dead organic material, digests it externally and absorbs soluble products.',
      } }),
    });
    assert.equal(submit.status, 200);
    const submitted = await submit.json() as { submission: { id: string; auto_score: number; total_score: number; fully_graded: boolean }; auto_score: number };
    submissionId = submitted.submission.id;
    assert.equal(Number(submitted.auto_score), 1);
    assert.equal(Number(submitted.submission.total_score), 4);
    assert.equal(submitted.submission.fully_graded, false, 'AI essay marks remain provisional until admin review');

    const duplicateSubmit = await fetchWithTimeout(baseUrl + '/assessments/' + assessmentId + '/submit', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + student.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers: { [mcqId]: 'A', [essayId]: 'repeat' } }),
    });
    assert.equal(duplicateSubmit.status, 409, 'a duplicate submission must preserve the original result');

    const studentPendingAnswers = await fetchWithTimeout(baseUrl + '/submissions/' + submissionId + '/answers', {
      headers: { Authorization: 'Bearer ' + student.token },
    });
    assert.equal(studentPendingAnswers.status, 200);
    const pendingPayload = await studentPendingAnswers.json() as { answers: Array<Record<string, any>> };
    const pendingEssay = pendingPayload.answers.find(answer => answer.question_id === essayId);
    assert.ok(pendingEssay);
    assert.equal(pendingEssay.pending_review, true);
    assert.equal(pendingEssay.awarded_points, null);
    assert.equal(pendingEssay.ai_feedback, null, 'students must not see provisional AI marks or feedback before review');

    const crossStudentAnswers = await fetchWithTimeout(baseUrl + '/submissions/' + submissionId + '/answers', {
      headers: { Authorization: 'Bearer ' + secondStudent.token },
    });
    assert.equal(crossStudentAnswers.status, 403, 'a student cannot retrieve another student’s assessment result');

    const adminAnswersResponse = await fetchWithTimeout(baseUrl + '/submissions/' + submissionId + '/answers', {
      headers: { Authorization: 'Bearer ' + admin.token },
    });
    assert.equal(adminAnswersResponse.status, 200);
    const adminAnswers = await adminAnswersResponse.json() as { answers: Array<Record<string, any>> };
    const aiEssay = adminAnswers.answers.find(answer => answer.question_id === essayId);
    assert.ok(aiEssay);
    assert.equal(aiEssay.grading_status, 'ai_graded');
    assert.equal(Number(aiEssay.ai_suggested_points), 3);
    assert.match(aiEssay.ai_feedback, /saprotroph digests dead material externally/i);

    assert.equal(providerRequests.length, 1, 'one essay-mark request must reach the configured provider adapter');
    assert.equal(providerRequests[0].task, 'essay-mark');
    assert.equal(usageLogs.some(log => log.provider === 'shared-agent-service' && log.feature === 'essay-mark'), true);
    originalLog('[PROVIDER_EVIDENCE]', JSON.stringify({
      provider: 'shared-agent-service',
      adapter: 'deterministic local HTTP integration adapter',
      requests: providerRequests.length,
      task: providerRequests[0].task,
      liveGemini: false,
    }));

    const essayAnswerId = Number(aiEssay.id);
    const review = await fetchWithTimeout(baseUrl + '/submissions/' + submissionId + '/answers/' + essayAnswerId + '/review', {
      method: 'PUT',
      headers: { Authorization: 'Bearer ' + admin.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ awarded_points: 3 }),
    });
    assert.equal(review.status, 200);

    const finalStudentAnswers = await fetchWithTimeout(baseUrl + '/submissions/' + submissionId + '/answers', {
      headers: { Authorization: 'Bearer ' + student.token },
    });
    assert.equal(finalStudentAnswers.status, 200);
    const finalAnswers = await finalStudentAnswers.json() as { answers: Array<Record<string, any>> };
    const finalEssay = finalAnswers.answers.find(answer => answer.question_id === essayId);
    assert.ok(finalEssay);
    assert.equal(finalEssay.grading_status, 'teacher_reviewed');
    assert.equal(Number(finalEssay.awarded_points), 3);
    assert.match(finalEssay.ai_feedback, /saprotroph digests dead material externally/i);

    const studentAssessmentList = await fetchWithTimeout(baseUrl + '/assessments', {
      headers: { Authorization: 'Bearer ' + student.token },
    });
    assert.equal(studentAssessmentList.status, 200);
    const assessmentList = await studentAssessmentList.json() as { assessments: Array<Record<string, any>> };
    const listed = assessmentList.assessments.find(item => item.id === assessmentId);
    assert.ok(listed);
    assert.equal(listed.already_submitted, true);
    assert.equal(Number(listed.my_score), 4);

    const adminResults = await fetchWithTimeout(baseUrl + '/assessments/' + assessmentId + '/results', {
      headers: { Authorization: 'Bearer ' + admin.token },
    });
    assert.equal(adminResults.status, 200);
    const results = await adminResults.json() as { results: Array<Record<string, any>> };
    assert.equal(results.results.length, 1);
    assert.equal(Number(results.results[0].total_score), 4);
    assert.equal(results.results[0].fully_graded, true);
    assert.equal(Number(results.results[0].pending_review_count), 0);

    const progress = await query(
      'SELECT passed,score_percent FROM topic_completions WHERE topic_id=$1 AND student_id=$2',
      [topicId, student.studentId],
    );
    assert.equal(progress.rows.length, 1);
    assert.equal(progress.rows[0].passed, true);
    assert.equal(Number(progress.rows[0].score_percent), 66.67);

    const studentTopics = await fetchWithTimeout(baseUrl + '/topics?class_name=SS1', {
      headers: { Authorization: 'Bearer ' + student.token },
    });
    assert.equal(studentTopics.status, 200);
    const studentTopicPayload = await studentTopics.json() as { topics: Array<Record<string, any>> };
    const completedTopic = studentTopicPayload.topics.find(topic => Number(topic.id) === topicId);
    assert.ok(completedTopic);
    assert.equal(completedTopic.completed, true);

    const secondStudentTopics = await fetchWithTimeout(baseUrl + '/topics?class_name=SS1', {
      headers: { Authorization: 'Bearer ' + secondStudent.token },
    });
    assert.equal(secondStudentTopics.status, 200);
    const secondTopicPayload = await secondStudentTopics.json() as { topics: Array<Record<string, any>> };
    const otherProgress = secondTopicPayload.topics.find(topic => Number(topic.id) === topicId);
    assert.ok(otherProgress);
    assert.equal(otherProgress.completed, false, 'one student’s progress must not appear in another student’s topic list');

    const studentResultsDenied = await fetchWithTimeout(baseUrl + '/assessments/' + assessmentId + '/results', {
      headers: { Authorization: 'Bearer ' + student.token },
    });
    assert.equal(studentResultsDenied.status, 403, 'students cannot access the class-wide results endpoint');
  } finally {
    console.log = originalLog;
    if (previousAgentUrl === undefined) delete process.env.AI_AGENT_SERVICE_URL; else process.env.AI_AGENT_SERVICE_URL = previousAgentUrl;
    if (previousAgentKey === undefined) delete process.env.AI_AGENT_SERVICE_KEY; else process.env.AI_AGENT_SERVICE_KEY = previousAgentKey;
    if (previousGeminiKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = previousGeminiKey;
    if (apiServer) await new Promise<void>(resolve => apiServer!.close(() => resolve()));
    if (providerServer) await new Promise<void>(resolve => providerServer!.close(() => resolve()));
    if (topicId) await query('DELETE FROM topics WHERE id=$1', [topicId]);
    if (assessmentId) await query('DELETE FROM assessments WHERE id=$1', [assessmentId]);
    if (mcqId || essayId) await query('DELETE FROM questions WHERE id=ANY($1::int[])', [[mcqId, essayId].filter(Boolean)]);
    if (subjectId) await query('DELETE FROM subjects WHERE id=$1', [subjectId]);
    for (const user of [student, secondStudent, otherClassStudent, admin]) {
      if (user.studentId) await query('DELETE FROM students WHERE id=$1', [user.studentId]);
      await query('DELETE FROM users WHERE id=$1', [user.id]);
    }
  }
});
