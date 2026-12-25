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

test('authenticated Primary 1 learner journey for live topic 636 is grounded in the original former-scheme source archive', async () => {
  const suffix = randomUUID();
  const username = `p1-source-journey-${suffix}`;
  const liveTopicId = 636; // Existing live-register row: Primary 1 Basic Technology, third-term ENERGY.
  const topicId = 2_000_000_000 + Math.floor(Math.random() * 100_000); // Isolated disposable-DB key.
  let studentId: string | undefined;
  let userId: string | undefined;
  let subjectId: number | undefined;
  let createdSubject = false;
  let practiceSetId: string | undefined;
  const practiceSetIds: string[] = [];
  let server: Server | undefined;
  let aiServer: Server | undefined;
  const previousAiServiceUrl = process.env.AI_AGENT_SERVICE_URL;
  let lessonGenerationCalls = 0;
  let practiceGenerationCalls = 0;
  const practicePrompts: string[] = [];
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
    const liveRegister = await readFile(new URL('../docs/curriculum/primary1-completion/ALTERNATIVE_SCHEME_PRIMARY1_LIVE_TOPIC_REGISTER.csv', import.meta.url), 'utf8');
    const liveRegisterRow = liveRegister.split(/\r?\n/).find(line => line.startsWith(`${liveTopicId},`));
    assert.ok(liveRegisterRow, 'live topic 636 is present in the authoritative Primary 1 source register');
    const [registeredId, registeredClass, registeredSubject, registeredTerm, registeredOrder, registeredTitle, registeredSourceFile, , registeredSourceSha] = liveRegisterRow.split(',');
    assert.deepEqual(
      [registeredId, registeredClass, registeredSubject, registeredTerm, registeredOrder, registeredTitle, registeredSourceFile, registeredSourceSha],
      ['636', 'Primary 1', 'Basic Technology', '3rd Term', '1', 'ENERGY', 'PRY 1 Basci tech. third term.doc', sourceDocument.sha256],
    );
    const weekTwoStart = sourceDocument.text.search(/WEEK\s*2/i);
    assert.ok(weekTwoStart > 0, 'the original week 2 boundary is present');
    const sourceMaterial = sourceDocument.text.slice(0, weekTwoStart).trim();
    for (const required of ['FORMS OF ENERGY', 'Energy is the ability to do work', 'heat energy', 'light energy', 'sound energy']) {
      assert.ok(sourceMaterial.includes(required), `original live week 1 source material includes ${required}`);
    }
    assert.ok(sourceMaterial.length > 500, 'week 1 has substantive source text');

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

    const { rows: existingSubjects } = await query(
      `SELECT id FROM subjects WHERE school_code=$1 AND lower(name)=lower($2) ORDER BY id LIMIT 1`,
      ['primary', registeredSubject],
    );
    if (existingSubjects[0]) {
      subjectId = Number(existingSubjects[0].id);
    } else {
      const { rows: subjectRows } = await query(
        'INSERT INTO subjects(school_code,name,code) VALUES($1,$2,$3) RETURNING id',
        ['primary', registeredSubject, `P1BT-${suffix.slice(0, 8)}`],
      );
      subjectId = Number(subjectRows[0].id);
      createdSubject = true;
    }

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
      `INSERT INTO topics(id,school_code,subject_id,class_name,title,term_label,order_index,source_reference,source_file)
       VALUES($1,'primary',$2,'Primary 1',$4,$5,$6,$3,$7)`,
      [topicId, subjectId, sourceMaterial, registeredTitle, registeredTerm, Number(registeredOrder), registeredSourceFile],
    );

    const generatedLesson = {
      title: 'Energy and its forms',
      introduction: 'Energy is the ability to do work. This lesson uses the original Primary 1 source to explain forms of energy and how they are used in everyday life.',
      sections: [
        { heading: 'Forms of energy', content: 'The source explains that energy is the ability to do work and describes heat energy, light energy and sound energy as forms of energy. Learners connect these forms to everyday activities and familiar examples.' }, 
        { heading: 'Sources of energy', content: 'The source identifies the Sun as a source of light and heat energy, food as the source of energy for people and animals, gasoline as a vehicle fuel, batteries as a source of electrical energy, wind and gravity as other sources, and heat energy for cooking.' }, 
      ],
      summary: 'Energy is the ability to do work. The lesson introduces forms of energy and uses the source examples of the Sun, food, gasoline, batteries, wind, gravity and heat.',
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
            practicePrompts.push(prompt);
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
    assert.ok(subjectPayload.subjects.some(item => item.id === subjectId && item.name === registeredSubject));

    const topicsResponse = await get(`${learningUrl}/topics?subject_id=${subjectId}`);
    assert.equal(topicsResponse.status, 200);
    const topicPayload = await topicsResponse.json() as { topics: Array<{ id: number; title: string; source_reference?: string }> };
    assert.deepEqual(topicPayload.topics.map(item => ({ id: item.id, title: item.title })), [{ id: topicId, title: registeredTitle }]);
    assert.equal('source_reference' in topicPayload.topics[0], false, 'raw source text is not exposed in the student topic list');

    const lessonResponse = await post(`${learningUrl}/topics/${topicId}/lesson`);
    assert.equal(lessonResponse.status, 200);
    const lessonPayload = await lessonResponse.json() as {
      lesson_persisted: boolean; practice_available: boolean; lesson: { title: string; sections: Array<{ content: string }> };
    };
    assert.equal(lessonPayload.lesson_persisted, true);
    assert.equal(lessonPayload.practice_available, true);
    assert.equal(lessonPayload.lesson.title, 'Energy and its forms');
    assert.ok(lessonPayload.lesson.sections.length >= 2);
    assert.ok(lessonPrompt.includes('APPROVED CURRICULUM SOURCE MATERIAL'));
    assert.ok(lessonPrompt.includes('Energy is the ability to do work'));
    assert.ok(lessonPrompt.includes('FORMS OF ENERGY'));
    assert.equal(lessonGenerationCalls, 1);

    const completionResponse = await post(`${learningUrl}/topics/${topicId}/progress`);
    assert.equal(completionResponse.status, 200, 'the authenticated learner can record completion of the source-backed live topic');
    const completionRows = await query('SELECT id FROM topic_completions WHERE topic_id=$1 AND student_id=$2', [topicId, studentId]);
    assert.equal(completionRows.rows.length, 1, 'topic completion is persisted for the authenticated Primary 1 learner');

    const practiceResponse = await post(`${started.baseUrl}/class-practice/sets`, {
      topic_id: topicId, class_name: 'Primary 1', subject_id: subjectId,
      subject_name: registeredSubject, topic_title: registeredTitle,
    });
    assert.equal(practiceResponse.status, 201);
    const practicePayload = await practiceResponse.json() as { set: { id: string }; questions: Array<{ id: string; concept: string }> };
    practiceSetId = practicePayload.set.id;
    practiceSetIds.push(practiceSetId);
    assert.equal(practicePayload.questions.length, 5);

    const submitResponse = await post(`${started.baseUrl}/class-practice/sets/${practiceSetId}/submit`, {
      answers: practicePayload.questions.map((question, index) => ({ question_id: question.id, answer: index < 3 ? 'A' : 'B' })), 
    });
    assert.equal(submitResponse.status, 200);
    const firstResult = await submitResponse.json() as {
      submitted: boolean; score: number; total: number; percentage: number;
      results: Array<{ correct: boolean; explanation: string }>;
    };
    assert.equal(firstResult.submitted, true);
    assert.equal(firstResult.score, 3);
    assert.equal(firstResult.total, 5);
    assert.equal(firstResult.percentage, 60);
    assert.equal(firstResult.results.filter(item => item.correct).length, 3);
    assert.ok(firstResult.results.every(item => item.explanation.length > 10));
    assert.equal(practiceGenerationCalls, 1);
    const weakConcept = practicePayload.questions[0].concept;
    assert.ok(weakConcept);
    const { rows: openRemediationRows } = await query(
      `SELECT status,accuracy FROM class_practice_remediation_recommendations
        WHERE student_id=$1 AND topic_id=$2 AND concept=$3`,
      [studentId, topicId, weakConcept],
    );
    assert.equal(openRemediationRows[0]?.status, 'open', 'a 60% concept result creates an open remediation recommendation');
    assert.equal(Number(openRemediationRows[0]?.accuracy), 0.6);

    const secondPracticeResponse = await post(`${started.baseUrl}/class-practice/sets`, {
      topic_id: topicId, class_name: 'Primary 1', subject_id: subjectId,
      subject_name: registeredSubject, topic_title: registeredTitle,
    });
    assert.equal(secondPracticeResponse.status, 201);
    const secondPracticePayload = await secondPracticeResponse.json() as {
      set: { id: string };
      adapted_to_weak_concepts: Array<{ concept: string; accuracy: number; attempts: number }>;
      questions: Array<{ id: string; concept: string }>;
    };
    const weakTarget = secondPracticePayload.adapted_to_weak_concepts.find(item => item.concept === weakConcept);
    assert.ok(weakTarget, 'the next practice set explicitly targets the learner weak concept');
    assert.equal(Number(weakTarget.accuracy), 0.6);
    assert.equal(weakTarget.attempts, 5);
    assert.ok(secondPracticePayload.questions.every(item => item.concept === weakConcept));
    assert.ok(practicePrompts[1].includes(weakConcept), 'weak-area context is included in the next generation prompt');
    practiceSetId = secondPracticePayload.set.id;
    practiceSetIds.push(practiceSetId);
    const secondSubmitResponse = await post(`${started.baseUrl}/class-practice/sets/${practiceSetId}/submit`, {
      answers: secondPracticePayload.questions.map(question => ({ question_id: question.id, answer: 'A' })),
    });
    assert.equal(secondSubmitResponse.status, 200);
    const secondResult = await secondSubmitResponse.json() as { submitted: boolean; score: number; total: number; percentage: number };
    assert.equal(secondResult.submitted, true);
    assert.equal(secondResult.score, 5);
    assert.equal(secondResult.total, 5);
    assert.equal(secondResult.percentage, 100);
    assert.equal(practiceGenerationCalls, 2);

    const progressBeforeRestart = await get(`${started.baseUrl}/class-practice/progress`);
    assert.equal(progressBeforeRestart.status, 200);
    const progressPayload = await progressBeforeRestart.json() as {
      concept_performance: Array<{ topic_id: number; attempts: number; accuracy: number }>;
      remediation_recommendations: Array<{ topic_id: number; concept: string; status: string; accuracy: number }>;
    };
    assert.ok(progressPayload.concept_performance.some(item =>
      item.topic_id === topicId && item.attempts === 10 && Number(item.accuracy) === 0.8));
    assert.equal(
      progressPayload.remediation_recommendations.some(item => item.topic_id === topicId && item.concept === weakConcept),
      false,
      'resolved remediation recommendations are intentionally omitted from the learner progress response',
    );
    const { rows: resolvedRemediationRows } = await query(
      `SELECT status,accuracy FROM class_practice_remediation_recommendations
        WHERE student_id=$1 AND topic_id=$2 AND concept=$3`,
      [studentId, topicId, weakConcept],
    );
    assert.equal(resolvedRemediationRows[0]?.status, 'resolved', '100% follow-up practice resolves the persisted recommendation');
    assert.equal(Number(resolvedRemediationRows[0]?.accuracy), 0.8, 'combined 8/10 accuracy is above the 70% remediation threshold');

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
      remediation_recommendations: Array<{ topic_id: number; concept: string; status: string; accuracy: number }>;
    };
    assert.ok(resumedPayload.concept_performance.some(item =>
      item.topic_id === topicId && item.attempts === 10 && Number(item.accuracy) === 0.8),
    'the student can resume and retrieve persisted practice history after reconnecting');

    const cachedLesson = await fetch(`${resumed.baseUrl}/learning/topics/${topicId}/lesson`, {
      method: 'POST', headers, body: JSON.stringify({}), signal: AbortSignal.timeout(30_000),
    });
    assert.equal(cachedLesson.status, 200);
    const cachedPayload = await cachedLesson.json() as { lesson_persisted: boolean; lesson: { title: string } };
    assert.equal(cachedPayload.lesson_persisted, true);
    assert.equal(cachedPayload.lesson.title, 'Energy and its forms');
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
    for (const setId of practiceSetIds) await query('DELETE FROM class_practice_sets WHERE id=$1', [setId]);
    if (studentId) {
      await query('DELETE FROM topic_completions WHERE topic_id=$1', [topicId]);
      await query('DELETE FROM curriculum_generated_lessons WHERE topic_id=$1', [topicId]);
      await query('DELETE FROM students WHERE id=$1', [studentId]);
    }
    await query('DELETE FROM topics WHERE id=$1', [topicId]);
    if (createdSubject && subjectId) await query('DELETE FROM subjects WHERE id=$1', [subjectId]);
    if (userId) await query('DELETE FROM users WHERE id=$1', [userId]);
  }
});
