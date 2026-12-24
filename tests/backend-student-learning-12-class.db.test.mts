import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { createServer, type Server } from 'node:http';
import express from 'express';
// This database fixture is serialized with neighboring learning-content integration tests
// because their authenticated students share the same school/class catalogue.
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import learningRouter from '../backend/src/routes/learning.js';
import classPracticeRouter from '../backend/src/routes/classPractice.js';
import { signAccess } from '../backend/src/utils/jwt.js';

after(async () => {
  await pool.end();
});

const CLASSES = [
  { name: 'Primary 1', school: 'primary' },
  { name: 'Primary 2', school: 'primary' },
  { name: 'Primary 3', school: 'primary' },
  { name: 'Primary 4', school: 'primary' },
  { name: 'Primary 5', school: 'primary' },
  { name: 'Primary 6', school: 'primary' },
  { name: 'JSS 1', school: 'secondary' },
  { name: 'JSS 2', school: 'secondary' },
  { name: 'JSS 3', school: 'secondary' },
  { name: 'SS 1', school: 'secondary' },
  { name: 'SS 2', school: 'secondary' },
  { name: 'SS 3', school: 'secondary' },
] as const;

async function startServer(): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  app.use(express.json());
  app.use('/learning', learningRouter);
  app.use('/class-practice', classPracticeRouter);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const port = (server.address() as AddressInfo).port;
  return { server, baseUrl: `http://127.0.0.1:${port}/learning` };
}

test('authenticated student subject and topic journey is class-isolated across all 12 classes', async () => {
  const suffix = randomUUID();
  const users: Array<{ id: string; token: string }> = [];
  const studentIds: string[] = [];
  const subjectIds: number[] = [];
  const topicIds: number[] = [];
  let server: Server | undefined;
  let aiServer: Server | undefined;
  const previousAiServiceUrl = process.env.AI_AGENT_SERVICE_URL;
  let lessonGenerationCalls = 0;
  let practiceGenerationCalls = 0;

  try {
    // The clean CI bootstrap intentionally creates the baseline schema only.
    // Install the additive student-learning tables this integration journey exercises.
    const requiredTestMigrations = [
      { relation: 'public.rate_limit_counters', file: '../backend/migrations/0003_rate_limit_counters.sql' },
      { relation: 'public.curriculum_generated_lessons', file: '../backend/migrations/0007_curriculum_generated_lessons.sql' },
      { relation: 'public.class_practice_sets', file: '../backend/migrations/0013_ai_class_practice.sql' },
    ];
    for (const migration of requiredTestMigrations) {
      const { rows } = await query('SELECT to_regclass($1) AS existing', [migration.relation]);
      if (!rows[0]?.existing) {
        const sql = await readFile(new URL(migration.file, import.meta.url), 'utf8');
        await query(sql);
      }
    }

    const subjectsBySchool = new Map<string, number>();
    for (const school of ['primary', 'secondary'] as const) {
      const { rows } = await query(
        'INSERT INTO subjects(school_code,name,code) VALUES($1,$2,$3) RETURNING id',
        [school, `Journey 12 ${school} ${suffix}`, `J12-${school}-${suffix.slice(0, 8)}`],
      );
      const subjectId = Number(rows[0].id);
      subjectIds.push(subjectId);
      subjectsBySchool.set(school, subjectId);
    }

    const students: Array<{ className: string; school: string; token: string; topicId: number; subjectId: number; subjectName: string }> = [];
    for (const [index, item] of CLASSES.entries()) {
      const username = `journey12-${index}-${suffix}`;
      const { rows: userRows } = await query(
        `INSERT INTO users(username,password_hash,role,full_name,school_code,assigned_class,is_active,pending_admin_review)
         VALUES($1,'test-hash','student',$2,$3,$4,TRUE,FALSE) RETURNING id`,
        [username, `Journey Matrix ${item.name}`, item.school, item.name],
      );
      const userId = String(userRows[0].id);
      const token = signAccess({
        id: userId,
        username,
        role: 'student',
        school_code: item.school,
        assigned_class: item.name,
        assigned_subject_ids: [],
      });
      users.push({ id: userId, token });

      const { rows: studentRows } = await query(
        `INSERT INTO students(full_name,class_name,school_code,admission_number,user_id)
         VALUES($1,$2,$3,$4,$5) RETURNING id`,
        [`Journey Matrix ${item.name}`, item.name, item.school, `J12-${index}-${suffix}`, userId],
      );
      studentIds.push(String(studentRows[0].id));

      const subjectId = subjectsBySchool.get(item.school)!;
      const subjectName = `Journey 12 ${item.school} ${suffix}`;
      const { rows: topicRows } = await query(
        `INSERT INTO topics(id,school_code,subject_id,class_name,title,summary,source_reference,source_file)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [900000000 + index, item.school, subjectId, item.name, `Journey topic ${item.name}`,
          `Verified test lesson summary for ${item.name}.`,
          `INTERNAL TEST SOURCE — ${item.name}`, 'internal-test-source.pdf'],
      );
      const topicId = Number(topicRows[0].id);
      topicIds.push(topicId);
      students.push({ className: item.name, school: item.school, token, topicId, subjectId, subjectName });
    }

    const generatedLesson = {
      title: 'Verified student lesson',
      introduction: 'This introduction provides a clear context for the approved topic and explains why the key ideas matter in the learner’s class and everyday study.',
      sections: [
        { heading: 'Understand the core idea', content: 'The core idea is explained step by step with accurate definitions, a clear relationship between the main concepts, and an example that stays within the approved topic.' },
        { heading: 'Apply the idea', content: 'A learner can apply the idea by identifying the relevant information, following the stated reasoning, and checking that the conclusion matches the lesson evidence.' },
      ],
      summary: 'The lesson develops the approved topic through a clear explanation, a worked application and a short recap of the main idea.',
      practice_questions: Array.from({ length: 5 }, (_, index) => ({
        stem: `Which statement best reflects the lesson idea in question ${index + 1}?`,
        options: [
          { key: 'A', text: 'The statement supported by the lesson' },
          { key: 'B', text: 'A statement that changes the topic' },
          { key: 'C', text: 'A conclusion not supported by the lesson' },
          { key: 'D', text: 'An unrelated statement' },
        ],
        correct_keys: ['A'],
        explanation: 'Option A is supported by the lesson explanation and its worked application.',
      })),
    };
    aiServer = createServer((request, response) => {
      let raw = '';
      request.on('data', chunk => { raw += chunk; });
      request.on('end', () => {
        try {
          const payload = JSON.parse(raw) as { prompt?: string; task?: string };
          let text: string;
          if (payload.task === 'curriculum-lesson') {
            lessonGenerationCalls += 1;
            text = JSON.stringify(generatedLesson);
          } else if (payload.task === 'generate-questions') {
            practiceGenerationCalls += 1;
            const prompt = String(payload.prompt ?? '');
            const conceptsMatch = prompt.match(/Allowed concept labels \(use exact labels\):\s*(\[[\s\S]*?\])\s*Weak concepts from this student's previous practice:/);
            const targetsMatch = prompt.match(/Per-concept adaptive targets:\s*(\[[\s\S]*?\])\s*Class:/);
            if (!conceptsMatch || !targetsMatch) throw new Error('Practice prompt omitted its verified concepts or adaptive targets.');
            const concepts = JSON.parse(conceptsMatch[1]) as string[];
            const targets = JSON.parse(targetsMatch[1]) as Array<{ concept: string; difficulty: string; focus: boolean }>;
            const target = targets.find(item => item.focus) ?? targets[0];
            if (!target || !concepts.includes(target.concept)) throw new Error('No verified adaptive concept was supplied.');
            text = JSON.stringify({
              questions: Array.from({ length: 5 }, (_, index) => ({
                concept: target.concept,
                difficulty: target.difficulty,
                question: `Which choice correctly applies ${target.concept} in practice question ${index + 1}?`,
                options: [
                  { key: 'A', text: 'The lesson-supported application' },
                  { key: 'B', text: 'An unrelated application' },
                  { key: 'C', text: 'A contradiction of the lesson' },
                  { key: 'D', text: 'An unsupported conclusion' },
                ],
                correct_answer: 'A',
                explanation: 'The first option follows the lesson evidence and correctly applies the named concept.',
                marks: 1,
              })),
            });
          } else {
            throw new Error(`Unexpected AI task: ${String(payload.task)}`);
          }
          response.writeHead(200, { 'Content-Type': 'application/json' });
          response.end(JSON.stringify({ text }));
        } catch (error) {
          response.writeHead(500, { 'Content-Type': 'application/json' });
          response.end(JSON.stringify({ error: error instanceof Error ? error.message : 'Mock AI failure' }));
        }
      });
    });
    await new Promise<void>((resolve, reject) => {
      aiServer!.once('listening', resolve);
      aiServer!.once('error', reject);
      aiServer!.listen(0, '127.0.0.1');
    });
    process.env.AI_AGENT_SERVICE_URL = `http://127.0.0.1:${(aiServer.address() as AddressInfo).port}`;

    const started = await startServer();
    server = started.server;
    const origin = started.baseUrl.slice(0, -'/learning'.length);
    const get = (path: string, token: string) => fetch(`${started.baseUrl}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(30_000),
    });
    const post = (path: string, token: string) => fetch(`${started.baseUrl}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(30_000),
    });

    for (const student of students) {
      const subjectsResponse = await get('/subjects', student.token);
      assert.equal(subjectsResponse.status, 200, `${student.className}: subject discovery`);
      const subjectPayload = await subjectsResponse.json() as { subjects: Array<{ id: number; name: string }> };
      assert.ok(subjectPayload.subjects.some(subject => subject.id === student.subjectId),
        `${student.className}: its current class subject is discoverable`);
      // Shared-class (class_name NULL) topics and approved package-only subjects
      // are valid additions; reject catalogue entries that have no student-visible
      // topic delivery for this learner.
      for (const subject of subjectPayload.subjects) {
        if (subject.id === null) continue;
        const available = await get(`/topics?subject_id=${subject.id}`, student.token);
        assert.equal(available.status, 200, `${student.className}: listed subject ${subject.name} is queryable`);
        const availablePayload = await available.json() as { topics: Array<{ class_name?: string | null }> };
        assert.ok(availablePayload.topics.length > 0,
          `${student.className}: listed subject ${subject.name} has student-visible topic delivery`);
        assert.ok(availablePayload.topics.every(topic => topic.class_name == null || topic.class_name === student.className),
          `${student.className}: listed subject ${subject.name} does not leak another class topic`);
      }

      const topicsResponse = await get(`/topics?subject_id=${student.subjectId}`, student.token);
      assert.equal(topicsResponse.status, 200, `${student.className}: topic discovery`);
      const topicPayload = await topicsResponse.json() as { topics: Array<{ id: number; title: string; source_reference?: string; source_file?: string }> };
      assert.deepEqual(topicPayload.topics.map(topic => topic.id), [student.topicId],
        `${student.className}: only the current class topic is visible`);
      assert.equal('source_reference' in topicPayload.topics[0], false,
        `${student.className}: raw source and teacher-only material must not reach the student`);
      assert.equal('source_file' in topicPayload.topics[0], false,
        `${student.className}: internal source filenames must not reach the student`);

      const lessonResponse = await post(`/topics/${student.topicId}/lesson`, student.token);
      if (student.className === 'Primary 4') {
        assert.equal(lessonResponse.status, 200,
          'Primary 4 returns a safe withheld notice rather than generating from an unverified source');
        const blockedLesson = await lessonResponse.json() as {
          delivery_correction?: { status?: string };
          practice_questions?: unknown[];
          lesson?: unknown;
        };
        assert.equal(blockedLesson.delivery_correction?.status, 'withheld');
        assert.deepEqual(blockedLesson.practice_questions, []);
        assert.equal(blockedLesson.lesson, undefined,
          'Primary 4 must not receive an AI lesson generated from the unverified test source');
        const blockedProgress = await post(`/topics/${student.topicId}/progress`, student.token);
        assert.equal(blockedProgress.status, 403,
          'Primary 4 progress remains blocked until source mapping and owner release approval');
        const blocked = await blockedProgress.json() as { code?: string };
        assert.equal(blocked.code, 'PRIMARY4_OWNER_RELEASE_REQUIRED');
      } else {
        assert.equal(lessonResponse.status, 200, `${student.className}: AI lesson generation`);
        const lessonPayload = await lessonResponse.json() as {
          lesson_persisted: boolean;
          practice_available: boolean;
          lesson: { title: string; sections: Array<{ heading: string }> };
        };
        assert.equal(lessonPayload.lesson_persisted, true,
          `${student.className}: generated lesson is persisted for subsequent practice`);
        assert.equal(lessonPayload.practice_available, true,
          `${student.className}: adaptive practice is available after lesson generation`);
        assert.equal(lessonPayload.lesson.sections.length, 2,
          `${student.className}: validated teaching sections are returned`);

        const ownProgress = await post(`/topics/${student.topicId}/progress`, student.token);
        assert.equal(ownProgress.status, 200, `${student.className}: own-topic progress can be recorded`);

        const practiceResponse = await fetch(`${origin}/class-practice/sets`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${student.token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic_id: student.topicId,
            class_name: student.className,
            subject_id: student.subjectId,
            subject_name: student.subjectName,
            topic_title: `Journey topic ${student.className}`,
          }),
          signal: AbortSignal.timeout(30_000),
        });
        assert.equal(practiceResponse.status, 201, `${student.className}: adaptive practice set generation`);
        const practicePayload = await practiceResponse.json() as {
          set: { id: string };
          questions: Array<{ id: string }>;
        };
        assert.equal(practicePayload.questions.length, 5,
          `${student.className}: five lesson-grounded practice questions are delivered`);

        const submitResponse = await fetch(`${origin}/class-practice/sets/${practicePayload.set.id}/submit`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${student.token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            answers: practicePayload.questions.map(question => ({ question_id: question.id, answer: 'A' })),
          }),
          signal: AbortSignal.timeout(30_000),
        });
        assert.equal(submitResponse.status, 200, `${student.className}: practice answers are marked`);
        const result = await submitResponse.json() as {
          submitted: boolean; score: number; total: number; percentage: number;
          results: Array<{ correct: boolean; explanation: string }>;
        };
        assert.equal(result.submitted, true);
        assert.equal(result.score, 5);
        assert.equal(result.total, 5);
        assert.equal(result.percentage, 100);
        assert.equal(result.results.length, 5);
        assert.ok(result.results.every(item => item.correct && item.explanation.length > 10),
          `${student.className}: marking returns correct explanations`);

        const practiceProgress = await fetch(`${origin}/class-practice/progress`, {
          headers: { Authorization: `Bearer ${student.token}` },
          signal: AbortSignal.timeout(30_000),
        });
        assert.equal(practiceProgress.status, 200);
        const progressPayload = await practiceProgress.json() as {
          concept_performance: Array<{ topic_id: number; attempts: number; accuracy: number }>;
        };
        assert.ok(progressPayload.concept_performance.some(item =>
          item.topic_id === student.topicId && item.attempts === 5 && Number(item.accuracy) === 1),
        `${student.className}: practice history and concept mastery are persisted`);
      }
    }

    assert.equal(lessonGenerationCalls, 11, 'all non-withheld classes receive a generated lesson');
    assert.equal(practiceGenerationCalls, 11, 'all non-withheld classes receive AI-generated adaptive practice');

    for (const [index, student] of students.entries()) {
      const foreign = students[(index + 1) % students.length];
      const foreignProgress = await post(`/topics/${foreign.topicId}/progress`, student.token);
      assert.equal(foreignProgress.status, 403,
        `${student.className}: cannot record progress against ${foreign.className} topic`);
    }
  } finally {
    if (server) {
      server.closeAllConnections();
      await new Promise<void>(resolve => server!.close(() => resolve()));
    }
    if (aiServer) {
      aiServer.closeAllConnections();
      await new Promise<void>(resolve => aiServer!.close(() => resolve()));
    }
    if (previousAiServiceUrl === undefined) delete process.env.AI_AGENT_SERVICE_URL;
    else process.env.AI_AGENT_SERVICE_URL = previousAiServiceUrl;
    if (topicIds.length) {
      await query('DELETE FROM topic_completions WHERE topic_id=ANY($1::int[])', [topicIds]);
      await query('DELETE FROM topics WHERE id=ANY($1::int[])', [topicIds]);
    }
    if (studentIds.length) await query('DELETE FROM students WHERE id=ANY($1::uuid[])', [studentIds]);
    if (subjectIds.length) await query('DELETE FROM subjects WHERE id=ANY($1::int[])', [subjectIds]);
    if (users.length) await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [users.map(user => user.id)]);
  }
});
