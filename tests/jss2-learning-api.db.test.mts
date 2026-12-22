// Test-only PostgreSQL integration: verifies the existing student curriculum routes
// with an isolated disposable school. Never run against a production database.
import 'express-async-errors';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import { after, mock, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { signAccess } from '../backend/src/utils/jwt.js';

if (process.env.NODE_ENV === 'production') {
  throw new Error('Refusing to run JSS2 learning API integration tests in production.');
}
const testDatabaseUrl = process.env.JSS2_TEST_DATABASE_URL?.trim();
if (!testDatabaseUrl) {
  throw new Error('Set JSS2_TEST_DATABASE_URL to a dedicated disposable test database; DATABASE_URL is never used by this test.');
}
process.env.DATABASE_URL = testDatabaseUrl;
const { pool, query } = await import('../backend/src/db/pool.js');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const generatedInputs: Array<Record<string, unknown>> = [];
const lesson = {
  title: 'Number Bases',
  introduction: 'A number base describes the digits used to represent a number.',
  sections: [{ heading: 'Understanding bases', content: 'A base determines the place values.' }],
  summary: 'A base determines how numbers are written and interpreted.',
  practice_questions: [{
    stem: 'Which digits are used in base two?',
    options: [
      { key: 'A', text: '0 and 1' },
      { key: 'B', text: '0, 1 and 2' },
      { key: 'C', text: '1 and 2' },
      { key: 'D', text: '0 through 9' },
    ],
    correct_keys: ['A'],
    explanation: 'Base two uses only the digits zero and one.',
    marks: 1,
  }],
};

const cacheModule = pathToFileURL(path.join(root, 'backend/src/services/curriculumLessonCache.js')).href;
mock.module(cacheModule, {
  namedExports: {
    curriculumLessonCacheKey: (topicId: number, schoolCode: string, className: string) =>
      'topic:' + schoolCode + ':' + topicId + ':class:' + className.toLowerCase(),
    getOrGenerateCurriculumLesson: async (args: { input: Record<string, unknown> }) => {
      generatedInputs.push(args.input);
      return { lesson, cached: true, contextHash: 'a'.repeat(64), persisted: true };
    },
  },
});

const limiterStore = {
  init: () => undefined,
  increment: async () => ({ totalHits: 1, resetTime: new Date(Date.now() + 60_000) }),
  decrement: () => undefined,
  resetKey: () => undefined,
};
const rateLimitModule = pathToFileURL(path.join(root, 'backend/src/utils/redisRateLimitStore.js')).href;
mock.module(rateLimitModule, {
  namedExports: { createRedisRateLimitStore: () => limiterStore },
});

const { default: learningRouter } = await import('../backend/src/routes/learning.js');

after(async () => {
  await pool.end();
});

async function startServer(): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  app.use(express.json());
  app.use('/learning', learningRouter);
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' });
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  return { server, baseUrl: 'http://127.0.0.1:' + (server.address() as AddressInfo).port };
}

test('JSS 2 student can discover topics, open a lesson with practice, and complete it through existing routes', async () => {
  const suffix = randomUUID().replaceAll('-', '').slice(0, 10);
  const schoolCode = 'zz_jss2_' + suffix;
  const username = 'jss2-api-' + suffix;
  const admission = 'JSS2-' + suffix;
  let userId: string | undefined;
  let studentId: string | undefined;
  let subjectId: number | undefined;
  let termId: number | undefined;
  let topicId: number | undefined;
  let server: Server | undefined;

  try {
    await query('INSERT INTO schools(code,name) VALUES($1,$2)', [schoolCode, 'JSS2 API Test ' + suffix]);
    await query(
      'INSERT INTO classes(school_code,name) VALUES($1,$2) ON CONFLICT (school_code,name) DO NOTHING',
      [schoolCode, 'JSS 2'],
    );
    const users = await query(
      'INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review) ' +
      'VALUES($1,\'test-hash\',\'student\',\'JSS2 API Student\',$2,TRUE,FALSE) RETURNING id',
      [username, schoolCode],
    );
    userId = String(users.rows[0].id);
    const students = await query(
      'INSERT INTO students(full_name,class_name,school_code,admission_number,user_id) ' +
      'VALUES(\'JSS2 API Student\',\'JSS 2\',$1,$2,$3) RETURNING id',
      [schoolCode, admission, userId],
    );
    studentId = String(students.rows[0].id);

    const subjects = await query(
      'INSERT INTO subjects(school_code,name,code) VALUES($1,$2,$3) RETURNING id',
      [schoolCode, 'Mathematics', 'JSS2-' + suffix],
    );
    subjectId = Number(subjects.rows[0].id);
    const terms = await query(
      'INSERT INTO terms(name,academic_year,school_code,is_current) VALUES(\'1st Term\',$1,$2,TRUE) RETURNING id',
      ['JSS2-API/' + suffix, schoolCode],
    );
    termId = Number(terms.rows[0].id);
    const topics = await query(
      'INSERT INTO topics ' +
      '(school_code,subject_id,class_name,term_id,title,description,term_label,order_index,source_reference,source_file,created_by) ' +
      'VALUES($1,$2,\'JSS 2\',$3,\'Number Bases\',\'Verified JSS2 source material for number bases\',\'1st Term\',1,' +
      '\'Verified JSS2 source material for number bases.\',\'JSS2 1ST TERM/MATHEMATICS.docx\',$4) RETURNING id',
      [schoolCode, subjectId, termId, userId],
    );
    topicId = Number(topics.rows[0].id);

    const token = signAccess({
      id: userId,
      username,
      role: 'student',
      school_code: schoolCode,
      assigned_class: 'JSS 2',
      assigned_class_names: ['JSS 2'],
      assigned_subject_ids: [],
    });
    const started = await startServer();
    server = started.server;
    const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };

    const subjectsResponse = await fetch(started.baseUrl + '/learning/subjects', { headers });
    assert.equal(subjectsResponse.status, 200, await subjectsResponse.clone().text());
    const subjectPayload = await subjectsResponse.json() as { subjects: Array<{ id: number; name: string }> };
    assert.ok(subjectPayload.subjects.some(item => item.id === subjectId && item.name === 'Mathematics'));

    const topicsResponse = await fetch(started.baseUrl + '/learning/topics?subject_id=' + subjectId + '&term_label=1st%20Term', { headers });
    assert.equal(topicsResponse.status, 200, await topicsResponse.clone().text());
    const topicPayload = await topicsResponse.json() as { topics: Array<Record<string, unknown>> };
    const visibleTopic = topicPayload.topics.find(item => Number(item.id) === topicId);
    assert.ok(visibleTopic, 'JSS 2 topic must be returned to its linked student');
    assert.equal(visibleTopic.class_name, 'JSS 2');
    assert.equal(visibleTopic.term_label, '1st Term');
    assert.equal(visibleTopic.source_reference, undefined, 'student topic list must not expose raw source material');
    assert.equal(visibleTopic.source_file, undefined, 'student topic list must not expose internal source filenames');

    const lessonResponse = await fetch(started.baseUrl + '/learning/topics/' + topicId + '/lesson', {
      method: 'POST', headers, body: JSON.stringify({}),
    });
    assert.equal(lessonResponse.status, 200, await lessonResponse.clone().text());
    const lessonPayload = await lessonResponse.json() as {
      ok: boolean; lesson: { title: string }; lesson_persisted: boolean;
      practice_available: boolean; practice_questions: Array<{ stem: string; options: Array<{ key: string; text: string }> }>;
    };
    assert.equal(lessonPayload.ok, true);
    assert.equal(lessonPayload.lesson.title, 'Number Bases');
    assert.equal(lessonPayload.lesson_persisted, true);
    assert.equal(lessonPayload.practice_available, true);
    assert.equal(lessonPayload.practice_questions[0]?.stem, 'Which digits are used in base two?');
    assert.equal(lessonPayload.practice_questions[0]?.options.length, 4);
    assert.equal(generatedInputs[0]?.className, 'JSS 2');
    assert.equal(generatedInputs[0]?.subject, 'Mathematics');
    assert.equal(generatedInputs[0]?.topic, 'Number Bases');
    assert.match(String(generatedInputs[0]?.sourceMaterial), /Verified JSS2 source material/);

    const progressResponse = await fetch(started.baseUrl + '/learning/topics/' + topicId + '/progress', {
      method: 'POST', headers, body: JSON.stringify({}),
    });
    assert.equal(progressResponse.status, 200, await progressResponse.clone().text());
    assert.deepEqual(await progressResponse.json(), { ok: true, completed: true });

    const completedResponse = await fetch(started.baseUrl + '/learning/topics?subject_id=' + subjectId, { headers });
    assert.equal(completedResponse.status, 200);
    const completedPayload = await completedResponse.json() as { topics: Array<Record<string, unknown>> };
    assert.equal(completedPayload.topics.find(item => Number(item.id) === topicId)?.completed, true);
  } finally {
    if (server) await new Promise<void>(resolve => server.close(() => resolve()));
    if (topicId !== undefined) {
      await query('DELETE FROM topic_completions WHERE topic_id=$1', [topicId]);
      await query('DELETE FROM topics WHERE id=$1', [topicId]);
    }
    if (studentId) await query('DELETE FROM students WHERE id=$1', [studentId]);
    if (userId) await query('DELETE FROM users WHERE id=$1', [userId]);
    if (subjectId !== undefined) await query('DELETE FROM subjects WHERE id=$1', [subjectId]);
    if (termId !== undefined) await query('DELETE FROM terms WHERE id=$1', [termId]);
    await query('DELETE FROM classes WHERE school_code=$1', [schoolCode]);
    await query('DELETE FROM schools WHERE code=$1', [schoolCode]);
  }
});
