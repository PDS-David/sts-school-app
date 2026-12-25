import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { createServer, type Server } from 'node:http';
import express from 'express';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import learningRouter from '../backend/src/routes/learning.js';
import classPracticeRouter from '../backend/src/routes/classPractice.js';
import { signAccess } from '../backend/src/utils/jwt.js';

after(async () => {
  await pool.end();
});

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
  return { server, baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

test('authenticated Primary 1 learner journey is grounded in the original former-scheme source archive', async () => {
  const suffix = randomUUID();
  const username = `p1-source-journey-${suffix}`;
  const topicId = 900000100 + Math.floor(Math.random() * 100000);
  let studentId: string | undefined;
  let userId: string | undefined;
  let subjectId: number | undefined;
  let practiceSetId: string | undefined;
  let server: Server | undefined;
  let aiServer: Server | undefined;
  const previousAiServiceUrl = process.env.AI_AGENT_SERVICE_URL;
  let lessonGenerationCalls = 0;
  let practiceGenerationCalls = 0;
  let lessonPrompt = '';

  try {
    // This workflow runs the archive extractor before this test. Read the
    // original Word-derived text, not a hand-written or synthetic curriculum fixture.
    const extractionPath = new URL('../artifacts/primary1-source-extraction/primary1-source-extraction.json', import.meta.url);
    const extraction = JSON.parse(await readFile(extractionPath, 'utf8')) as {
      archive_sha256: string;
      documents: Array<{ basename: string; sha256: string; text: string }>;
    };
    assert.equal(extraction.archive_sha256, 'ef1f88a36002a621357191f7a8d6a3e839c5ac4db021604bcb59f3237ce637b0');
    const sourceDocument = extraction.documents.find(item => item.basename === 'PRY 1 Basci tech. third term.doc');
    assert.ok(sourceDocument, 'the original third-term Basic Technology source document is present');
    assert.equal(sourceDocument.sha256, '7fd9e6b5fa0b85ceb3b8cc2df2bf8e7eff4b7d4beea86132c22d09cce318a351');
    const weekTenStart = sourceDocument.text.search(/WEEH\s*10/i);
    assert.ok(weekTenStart >= 0, 'the original week 10 block is present');
    const sourceMaterial = sourceDocument.text.slice(weekTenStart).trim();
    for (const required of ['Generating energy', 'Chemical - Chemical energy', 'Electrical - Electrical energy', 'Nuclear -', 'Potential -']) {
      assert.ok(sourceMaterial.includes(required), `original week 10 source material includes ${required}`);
    }
    assert.ok(sourceMaterial.length > 500, 'week 10 has substantive source text');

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

    const { rows: subjectRows } = await query(
      'INSERT INTO subjects(school_code,name,code) VALUES($1,$2,$3) RETURNING id',
      ['primary', `P1 Source Journey ${suffix}`, `P1SJ-${suffix.slice(0, 8)}`],
    );
    subjectId = Number(subjectRows[0].id);

    const { rows: userRows } = await query(
      `INSERT INTO users(username,password_hash,role,full_name,school_code,assigned_class,is_active,pending_admin_review)
       VALUES($1,'test-hash','student','Primary 1 Source Journey','primary','Primary 1',TRUE,FALSE) RETURNING id`,
      [username],
    );
    userId = String(userRows[0].id);
    const token = signAccess({
      id: userId,
      username,
      role: 'student',
      school_code: 'primary',
      assigned_class: 'Primary 1',
      assigned_subject_ids: [],
    });

    const { rows: studentRows } = await query(
      `INSERT INTO students(full_name,class_name,school_code,admission_number,user_id)
       VALUES('Primary 1 Source Journey','Primary 1','primary',$1,$2) RETURNING id`,
      [`P1SJ-${suffix}`, userId],
    );
    studentId = String(studentRows[0].id);

    await query(
      `INSERT INTO topics(id,school_code,subject_id,class_name,title,term_label,source_reference,source_file)
       VALUES($1,'primary',$2,'Primary 1','Generating energy','3rd Term',$3,'PRY 1 Basci tech. third term.doc')`,
      [topicId, subjectId, sourceMaterial],
    );

    const generatedLesson = {
      title: 'Generating energy',
      introduction: 'Energy can be generated or obtained in different ways. This lesson uses the original Primary 1 source to explain several forms of energy and how they are produced.',
      sections: [
        { heading: 'Forms of energy generation', content: 'Chemical energy comes from interactions between atoms and molecules. Electrical energy is associated with the movement of electrons. Heat energy is also called thermal energy and is connected with differences in temperature.' },
        { heading: 'Other forms of energy', content: 'Gravitational energy is associated with gravity. Light energy is radiant energy, motion energy is also called kinetic energy, nuclear energy can be released by splitting atoms, and potential energy is stored energy.' },
      ],
      summary: 'Energy takes different forms. The source describes chemical, electrical, gravitational, heat, light, motion, nuclear and potential energy, with examples of how each form is generated or stored.',
      practice_questions: Array.from({ length: 5 }, (_, index) => ({
        stem: `Which statement correctly describes an energy form in question ${index + 1}?`,
        options: [
          { key: 'A', text: 'A description supported by the source lesson' },
          { key: 'B', text: 'A statement unrelated to energy' },
          { key: 'C', text: 'A description that contradicts the lesson' },
          { key: 'D', text: 'An unsupported conclusion' },
        ],
        correct_keys: ['A'],
        explanation: 'Option A is supported by the source lesson and accurately describes the energy concept.',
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
            lessonPrompt = String(payload.prompt ?? '');
            text = JSON.stringify(generatedLesson);
          } else if (payload.task === 'generate-questions') {
            practiceGenerationCalls += 1;
            const prompt = String(payload.prompt ?? '');
            const conceptsMatch = prompt.match(/Allowed concept labels \(use exact labels\):\s*(\[[\s\S]*?\])\s*Weak concepts from this student's previous practice:/);
            const targetsMatch = prompt.match(/Per-concept adaptive targets:\s*(\[[\s\S]*?\])\s*Class:/);
            if (!conceptsMatch || !targetsMatch) throw new Error('Practice prompt omitted verified concepts or adaptive targets.');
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
    const learningUrl = `${started.baseUrl}/learning`;
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const get = (url: string) => fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30_000) });
    const post = (url: string, body: unknown = {}) => fetch(url, {
      method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(30_000),
    });

    const subjectsResponse = await get(`${learningUrl}/subjects`);
    assert.equal(subjectsResponse.status, 200);
    const subjectPayload = await subjectsResponse.json() as { subjects: Array<{ id: number; name: string }> };
    assert.ok(subjectPayload.subjects.some(item => item.id === subjectId));

    const topicsResponse = await get(`${learningUrl}/topics?subject_id=${subjectId}`);
    assert.equal(topicsResponse.status, 200);
    const topicPayload = await topicsResponse.json() as { topics: Array<{ id: number; title: string; source_reference?: string }> };
    assert.deepEqual(topicPayload.topics.map(item => ({ id: item.id, title: item.title })), [{ id: topicId, title: 'Generating energy' }]);
    assert.equal('source_reference' in topicPayload.topics[0], false, 'raw source text is not exposed in the student topic list');

    const lessonResponse = await post(`${learningUrl}/topics/${topicId}/lesson`);
    assert.equal(lessonResponse.status, 200);
    const lessonPayload = await lessonResponse.json() as {
      lesson_persisted: boolean; practice_available: boolean; lesson: { title: string; sections: Array<{ content: string }> };
    };
    assert.equal(lessonPayload.lesson_persisted, true);
    assert.equal(lessonPayload.practice_available, true);
    assert.equal(lessonPayload.lesson.title, 'Generating energy');
    assert.ok(lessonPayload.lesson.sections.length >= 2);
    assert.ok(lessonPrompt.includes('APPROVED CURRICULUM SOURCE MATERIAL'));
    assert.ok(lessonPrompt.includes('Chemical - Chemical energy'));
    assert.ok(lessonPrompt.includes('Nuclear -'));
    assert.equal(lessonGenerationCalls, 1);

    const practiceResponse = await post(`${started.baseUrl}/class-practice/sets`, {
      topic_id: topicId, class_name: 'Primary 1', subject_id: subjectId,
      subject_name: `P1 Source Journey ${suffix}`, topic_title: 'Generating energy',
    });
    assert.equal(practiceResponse.status, 201);
    const practicePayload = await practiceResponse.json() as { set: { id: string }; questions: Array<{ id: string }> };
    practiceSetId = practicePayload.set.id;
    assert.equal(practicePayload.questions.length, 5);

    const submitResponse = await post(`${started.baseUrl}/class-practice/sets/${practiceSetId}/submit`, {
      answers: practicePayload.questions.map(question => ({ question_id: question.id, answer: 'A' })),
    });
    assert.equal(submitResponse.status, 200);
    const result = await submitResponse.json() as {
      submitted: boolean; score: number; total: number; percentage: number;
      results: Array<{ correct: boolean; explanation: string }>;
    };
    assert.equal(result.submitted, true);
    assert.equal(result.score, 5);
    assert.equal(result.total, 5);
    assert.equal(result.percentage, 100);
    assert.ok(result.results.every(item => item.correct && item.explanation.length > 10));
    assert.equal(practiceGenerationCalls, 1);

    const progressBeforeRestart = await get(`${started.baseUrl}/class-practice/progress`);
    assert.equal(progressBeforeRestart.status, 200);
    const progressPayload = await progressBeforeRestart.json() as {
      concept_performance: Array<{ topic_id: number; attempts: number; accuracy: number }>;
    };
    assert.ok(progressPayload.concept_performance.some(item =>
      item.topic_id === topicId && item.attempts === 5 && Number(item.accuracy) === 1));

    server.closeAllConnections();
    await new Promise<void>(resolve => server!.close(() => resolve()));
    server = undefined;
    const resumed = await startServer();
    server = resumed.server;
    const resumedProgress = await fetch(`${resumed.baseUrl}/class-practice/progress`, {
      headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30_000),
    });
    assert.equal(resumedProgress.status, 200);
    const resumedPayload = await resumedProgress.json() as {
      concept_performance: Array<{ topic_id: number; attempts: number; accuracy: number }>;
    };
    assert.ok(resumedPayload.concept_performance.some(item =>
      item.topic_id === topicId && item.attempts === 5 && Number(item.accuracy) === 1),
    'the student can resume and retrieve persisted practice history after reconnecting');

    const cachedLesson = await fetch(`${resumed.baseUrl}/learning/topics/${topicId}/lesson`, {
      method: 'POST', headers, body: JSON.stringify({}), signal: AbortSignal.timeout(30_000),
    });
    assert.equal(cachedLesson.status, 200);
    const cachedPayload = await cachedLesson.json() as { lesson_persisted: boolean; lesson: { title: string } };
    assert.equal(cachedPayload.lesson_persisted, true);
    assert.equal(cachedPayload.lesson.title, 'Generating energy');
    assert.equal(lessonGenerationCalls, 1, 'reopening the lesson uses the persisted source-context cache');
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
    if (practiceSetId) await query('DELETE FROM class_practice_sets WHERE id=$1', [practiceSetId]);
    if (studentId) {
      await query('DELETE FROM topic_completions WHERE topic_id=$1', [topicId]);
      await query('DELETE FROM curriculum_generated_lessons WHERE topic_id=$1', [topicId]);
      await query('DELETE FROM students WHERE id=$1', [studentId]);
    }
    await query('DELETE FROM topics WHERE id=$1', [topicId]);
    if (subjectId) await query('DELETE FROM subjects WHERE id=$1', [subjectId]);
    if (userId) await query('DELETE FROM users WHERE id=$1', [userId]);
  }
});
