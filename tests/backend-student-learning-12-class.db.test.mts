import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
// This database fixture is serialized with neighboring learning-content integration tests
// because their authenticated students share the same school/class catalogue.
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import learningRouter from '../backend/src/routes/learning.js';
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

  try {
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

    const students: Array<{ className: string; school: string; token: string; topicId: number; subjectId: number }> = [];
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
      const { rows: topicRows } = await query(
        `INSERT INTO topics(id,school_code,subject_id,class_name,title,summary,source_reference,source_file)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [900000000 + index, item.school, subjectId, item.name, `Journey topic ${item.name}`,
          `Verified test lesson summary for ${item.name}.`,
          `INTERNAL TEST SOURCE — ${item.name}`, 'internal-test-source.pdf'],
      );
      const topicId = Number(topicRows[0].id);
      topicIds.push(topicId);
      students.push({ className: item.name, school: item.school, token, topicId, subjectId });
    }

    const started = await startServer();
    server = started.server;
    const get = (path: string, token: string) => fetch(`${started.baseUrl}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const post = (path: string, token: string) => fetch(`${started.baseUrl}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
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

      const ownProgress = await post(`/topics/${student.topicId}/progress`, student.token);
      if (student.className === 'Primary 4') {
        assert.equal(ownProgress.status, 403,
          'Primary 4 progress remains blocked until source mapping and owner release approval');
        const blocked = await ownProgress.json() as { code?: string };
        assert.equal(blocked.code, 'PRIMARY4_OWNER_RELEASE_REQUIRED');
      } else {
        assert.equal(ownProgress.status, 200, `${student.className}: own-topic progress can be recorded`);
      }
    }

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
    if (topicIds.length) {
      await query('DELETE FROM topic_completions WHERE topic_id=ANY($1::int[])', [topicIds]);
      await query('DELETE FROM topics WHERE id=ANY($1::int[])', [topicIds]);
    }
    if (studentIds.length) await query('DELETE FROM students WHERE id=ANY($1::uuid[])', [studentIds]);
    if (subjectIds.length) await query('DELETE FROM subjects WHERE id=ANY($1::int[])', [subjectIds]);
    if (users.length) await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [users.map(user => user.id)]);
  }
});
