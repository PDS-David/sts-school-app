import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import { buildPrimary1PlannedLegacyTopics, type Primary1ArchiveExtraction } from '../backend/src/db/primary1/legacySourceManifest.js';
import learningRouter from '../backend/src/routes/learning.js';
import { signAccess } from '../backend/src/utils/jwt.js';

after(async () => {
  await pool.end();
});

test('all 42 fingerprinted Primary 1 legacy source blocks are discoverable by an authenticated learner', async () => {
  const suffix = randomUUID();
  const username = `p1-all-source-blocks-${suffix}`;
  const schoolCode = 'primary';
  const className = 'Primary 1';
  const plannedRows = buildPrimary1PlannedLegacyTopics(
    JSON.parse(await readFile(
      new URL('../artifacts/primary1-source-extraction/primary1-source-extraction.json', import.meta.url),
      'utf8',
    )) as Primary1ArchiveExtraction,
  );
  assert.equal(plannedRows.length, 42);

  const subjectIdByName = new Map<string, number>();
  const createdSubjectIds: number[] = [];
  const createdTopicIds: number[] = [];
  let userId: string | undefined;
  let studentId: string | undefined;
  let server: Server | undefined;

  try {
    const subjectNames = [...new Set(plannedRows.map(row => row.subjectName))];
    for (const [index, subjectName] of subjectNames.entries()) {
      const { rows: found } = await query(
        'SELECT id FROM subjects WHERE school_code=$1 AND lower(name)=lower($2) ORDER BY id LIMIT 1',
        [schoolCode, subjectName],
      );
      if (found[0]) {
        subjectIdByName.set(subjectName, Number(found[0].id));
        continue;
      }
      const { rows: created } = await query(
        'INSERT INTO subjects(school_code,name,code) VALUES($1,$2,$3) RETURNING id',
        [schoolCode, subjectName, `P1SRC-${suffix.slice(0,8)}-${index}`],
      );
      const id = Number(created[0].id);
      subjectIdByName.set(subjectName, id);
      createdSubjectIds.push(id);
    }
    assert.equal(subjectIdByName.size, 5);

    const { rows: userRows } = await query(
      `INSERT INTO users(username,password_hash,role,full_name,school_code,assigned_class,is_active,pending_admin_review)
       VALUES($1,'test-hash','student','Primary 1 Source Discovery','primary','Primary 1',TRUE,FALSE)
       RETURNING id`,
      [username],
    );
    userId = String(userRows[0].id);
    const token = signAccess({
      id: userId,
      username,
      role: 'student',
      school_code: schoolCode,
      assigned_class: className,
      assigned_subject_ids: [],
    });
    const { rows: studentRows } = await query(
      `INSERT INTO students(full_name,class_name,school_code,admission_number,user_id)
       VALUES('Primary 1 Source Discovery',$1,$2,$3,$4) RETURNING id`,
      [className,schoolCode,`P1SD-${suffix}`,userId],
    );
    studentId = String(studentRows[0].id);

    const expectedBySubject = new Map<string, Array<{ id: number; title: string }>>();
    for (const row of plannedRows) {
      const { rows } = await query(
        `INSERT INTO topics(
           school_code,subject_id,class_name,term_label,title,
           source_reference,order_index,source_file,created_by
         ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,NULL) RETURNING id`,
        [
          schoolCode,
          subjectIdByName.get(row.subjectName),
          className,
          row.termLabel,
          row.title,
          row.sourceReference,
          1000 + row.sequence,
          row.sourceFile,
        ],
      );
      const id = Number(rows[0].id);
      createdTopicIds.push(id);
      const list = expectedBySubject.get(row.subjectName) ?? [];
      list.push({ id, title: row.title });
      expectedBySubject.set(row.subjectName, list);
    }

    const app = express();
    app.use(express.json());
    app.use('/learning', learningRouter);
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve, reject) => {
      server!.once('listening', resolve);
      server!.once('error', reject);
    });
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const headers = { Authorization: `Bearer ${token}` };
    const subjectsResponse = await fetch(`${baseUrl}/learning/subjects`, { headers });
    assert.equal(subjectsResponse.status, 200);
    const subjectPayload = await subjectsResponse.json() as { subjects: Array<{ id: number; name: string }> };

    let discovered = 0;
    for (const [subjectName, expected] of expectedBySubject) {
      const subjectId = subjectIdByName.get(subjectName)!;
      assert.ok(subjectPayload.subjects.some(item => item.id === subjectId && item.name === subjectName));
      const response = await fetch(`${baseUrl}/learning/topics?subject_id=${subjectId}`, { headers });
      assert.equal(response.status, 200, `student can retrieve topics for ${subjectName}`);
      const payload = await response.json() as { topics: Array<{ id: number; title: string; source_reference?: string }> };
      const visible = payload.topics.filter(item => createdTopicIds.includes(item.id));
      const actual = visible.map(item => ({ id: item.id, title: item.title }));
      assert.deepEqual(actual, expected, `all source blocks are separately learner-addressable in ${subjectName}`);
      assert.ok(visible.every(item => !('source_reference' in item)), 'raw source text is not exposed in learner topic listings');
      discovered += visible.length;
    }
    assert.equal(discovered, 42, 'the authenticated learner can discover all 42 source-backed lesson blocks');
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    if (createdTopicIds.length) {
      await query('DELETE FROM topics WHERE id = ANY($1::int[])', [createdTopicIds]);
    }
    if (studentId) await query('DELETE FROM students WHERE id=$1', [studentId]);
    if (userId) await query('DELETE FROM users WHERE id=$1', [userId]);
    if (createdSubjectIds.length) await query('DELETE FROM subjects WHERE id = ANY($1::int[])', [createdSubjectIds]);
  }
});
