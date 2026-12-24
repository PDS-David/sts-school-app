import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { readFile } from 'node:fs/promises';
import express from 'express';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import learningRouter from '../backend/src/routes/learning.js';
import { signAccess } from '../backend/src/utils/jwt.js';

after(async () => { await pool.end(); });

async function createStudent(label: string, className: string) {
  const suffix = randomUUID();
  const username = 'p4-source-delivery-' + label + '-' + suffix;
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,assigned_class,is_active,pending_admin_review)
     VALUES($1,'test-hash','student',$2,'primary',$3,TRUE,FALSE) RETURNING id`,
    [username, 'Primary 4 provenance ' + label, className],
  );
  const id = String(rows[0].id);
  const { rows: students } = await query(
    `INSERT INTO students(full_name,class_name,school_code,admission_number,user_id)
     VALUES($1,$2,'primary',$3,$4) RETURNING id`,
    ['Primary 4 provenance ' + label, className, 'P4-' + suffix, id],
  );
  return {
    id, studentId: String(students[0].id),
    token: signAccess({ id, username, role: 'student', school_code: 'primary', assigned_class: className, assigned_subject_ids: [] }),
  };
}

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
  return { server, baseUrl: 'http://127.0.0.1:' + port + '/learning' };
}

test('authenticated Primary 4 route withholds exact source matches until owner release approval', async () => {
  await query("INSERT INTO schools(code,name) VALUES('primary','Primary') ON CONFLICT(code) DO NOTHING");
  const rateLimitTable = await query("SELECT to_regclass('public.rate_limit_counters') AS name");
  if (!rateLimitTable.rows[0]?.name) {
    await query(`CREATE TABLE public.rate_limit_counters(
      namespace TEXT NOT NULL,
      key_hash TEXT NOT NULL,
      total_hits INTEGER NOT NULL,
      reset_at TIMESTAMPTZ NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY(namespace,key_hash)
    )`);
  }
  const student = await createStudent('primary4', 'Primary 4');
  const otherClassStudent = await createStudent('other-class', 'Primary 5');
  const subjectIds: number[] = [];
  const topicIds = [337, 300];
  let server: Server | undefined;

  try {
    const { rows: basicScience } = await query(
      'INSERT INTO subjects(school_code,name,code) VALUES($1,$2,$3) RETURNING id',
      ['primary', 'Basic Science', 'P4-BS-' + randomUUID().slice(0, 8)],
    );
    subjectIds.push(Number(basicScience[0].id));
    const { rows: agriculture } = await query(
      'INSERT INTO subjects(school_code,name,code) VALUES($1,$2,$3) RETURNING id',
      ['primary', 'Agricultural Science', 'P4-AG-' + randomUUID().slice(0, 8)],
    );
    subjectIds.push(Number(agriculture[0].id));

    const verifiedSource = await readFile(new URL('./fixtures/primary4/topic-337-source-reference.txt', import.meta.url), 'utf8');
    await query(
      `INSERT INTO topics(id,school_code,subject_id,class_name,term_label,order_index,title,source_reference,source_file,summary)
       VALUES(337,'primary',$1,'Primary 4','2nd Term',1,'Composition of soil',$2,'PRY 4 Basic Science 2nd term 2.docx','old summary'),
             (300,'primary',$3,'Primary 4','1st Term',1,'THE LAND AND THE SOIL','unverified exported source','PRY 4 IST TERM AGRIC.docx','stale summary')`,
      [basicScience[0].id, verifiedSource, agriculture[0].id],
    );
    const pendingAssetBytes = Buffer.from('primary4 owner approval pending asset');
    const pendingAssetHash = createHash('sha256').update(pendingAssetBytes).digest('hex');
    const { rows: pendingAssets } = await query(
      `INSERT INTO topic_assets(topic_id,asset_key,kind,mime,sha256,caption,sort_order,displayed,bytes)
       VALUES(337,'p4-owner-pending-test-asset','image','image/png',$1,'Pending approval asset',1,TRUE,$2) RETURNING id`,
      [pendingAssetHash, pendingAssetBytes],
    );
    const pendingAssetId = Number(pendingAssets[0].id);

    const started = await startServer();
    server = started.server;
    const getTopics = (token: string) => fetch(started.baseUrl + '/topics', {
      headers: { Authorization: 'Bearer ' + token },
    });

    const response = await getTopics(student.token);
    assert.equal(response.status, 200);
    const payload = await response.json() as { topics: Array<Record<string, any>> };
    const verified = payload.topics.find(topic => Number(topic.id) === 337);
    assert.ok(verified, 'the authenticated Primary 4 student should receive the verified topic');
    assert.equal(verified.primary4_delivery?.status, 'source-export-match');
    assert.equal(verified.primary4_delivery?.source_review_required, true,
      'an exact source match does not grant owner release approval');
    assert.equal(verified.primary4_delivery?.source_review_flag, 'CONTENT_PRESENT');
    assert.equal(verified.summary, null, 'cached lesson summary remains hidden pending owner release');
    assert.equal(verified.generated_assessment_id, null, 'cached assessment reference remains hidden pending owner release');
    assert.match(String(verified.description), /awaiting owner release approval/i);
    assert.equal('source_reference' in verified, false, 'raw teacher source text is not exposed in the student projection');

    const pendingLesson = await fetch(started.baseUrl + '/topics/337/lesson', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + student.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(pendingLesson.status, 403);
    const pendingLessonBody = await pendingLesson.json() as { code?: string };
    assert.equal(pendingLessonBody.code, 'PRIMARY4_OWNER_RELEASE_REQUIRED');

    const pendingLegacyComplete = await fetch(started.baseUrl + '/topics/337/complete', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + student.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(pendingLegacyComplete.status, 403);

    const pendingProgress = await fetch(started.baseUrl + '/topics/337/progress', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + student.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(pendingProgress.status, 403);
    const pendingProgressBody = await pendingProgress.json() as { code?: string };
    assert.equal(pendingProgressBody.code, 'PRIMARY4_OWNER_RELEASE_REQUIRED');

    const pendingAssetsResponse = await fetch(started.baseUrl + '/topics/337/assets', {
      headers: { Authorization: 'Bearer ' + student.token },
    });
    assert.equal(pendingAssetsResponse.status, 200);
    assert.deepEqual((await pendingAssetsResponse.json() as { assets: unknown[] }).assets, []);
    const pendingAssetBytesResponse = await fetch(started.baseUrl + '/assets/' + pendingAssetId, {
      headers: { Authorization: 'Bearer ' + student.token },
    });
    assert.equal(pendingAssetBytesResponse.status, 404);

    const withheld = payload.topics.find(topic => Number(topic.id) === 300);
    assert.ok(withheld, 'unverified topics may remain as navigation metadata');
    assert.equal(withheld.primary4_delivery?.status, 'withheld');
    assert.equal('source_reference' in withheld, false);
    assert.equal(withheld.summary, null);
    assert.equal(withheld.generated_assessment_id, null);

    const otherClassResponse = await getTopics(otherClassStudent.token);
    assert.equal(otherClassResponse.status, 200);
    const otherClassPayload = await otherClassResponse.json() as { topics: Array<Record<string, any>> };
    assert.equal(otherClassPayload.topics.some(topic => Number(topic.id) === 337 || Number(topic.id) === 300), false,
      'a Primary 5 student must not retrieve Primary 4 topics');
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    await query('DELETE FROM topics WHERE id=ANY($1::int[])', [topicIds]);
    if (subjectIds.length) await query('DELETE FROM subjects WHERE id=ANY($1::int[])', [subjectIds]);
    for (const user of [student, otherClassStudent]) {
      await query('DELETE FROM students WHERE user_id=$1', [user.id]);
      await query('DELETE FROM users WHERE id=$1', [user.id]);
    }
  }
});
