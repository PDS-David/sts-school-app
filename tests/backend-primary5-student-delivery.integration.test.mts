import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import learningRouter from '../backend/src/routes/learning.js';
import { signAccess } from '../backend/src/utils/jwt.js';

after(async () => { await pool.end(); });

const mappings = [
  { id: 1, subject: 'Cultural & Creative Arts', term: '1st Term', order: 1, title: 'TOPIC: ARTS', fixture: 'cca-arts-first-term.source.txt', verified: false },
  { id: 34, subject: 'Mathematics', term: '1st Term', order: 1, title: 'Reading and Writing numbers up to One million in words And figures', fixture: 'mathematics-reading-numbers-first-term.source.txt', verified: false },
  { id: 25, subject: 'Computer Studies', term: '1st Term', order: 1, title: 'THE COMPUTER SYSTEM', fixture: 'computer-studies-computer-system-first-term.source.txt', verified: true },
  { id: 68, subject: 'Basic Science', term: '2nd Term', order: 1, title: 'DOMESTIC ANIMALS', fixture: 'basic-science-domestic-animals-second-term.source.txt', verified: true },
  { id: 73, subject: 'Cultural & Creative Arts', term: '2nd Term', order: 1, title: 'Modelling', fixture: 'cca-modelling-second-term.source.txt', verified: true },
  { id: 80, subject: 'Computer Studies', term: '2nd Term', order: 1, title: 'Care of the computer', fixture: 'computer-studies-care-computer-second-term.source.txt', verified: true },
  { id: 144, subject: 'Cultural & Creative Arts', term: '3rd Term', order: 1, title: 'Arts and craft', fixture: 'cca-arts-and-craft.source.txt', verified: true },
  { id: 170, subject: 'Social Studies', term: '3rd Term', order: 1, title: 'HOUSING', fixture: 'social-studies-housing-third-term.source.txt', verified: true },
] as const;

async function createStudent(label: string, className: string) {
  const suffix = randomUUID();
  const username = 'p5-delivery-' + label + '-' + suffix;
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,assigned_class,is_active,pending_admin_review)
     VALUES($1,'test-hash','student',$2,'primary',$3,TRUE,FALSE) RETURNING id`,
    [username, 'Primary 5 delivery ' + label, className],
  );
  const id = String(rows[0].id);
  const { rows: students } = await query(
    `INSERT INTO students(full_name,class_name,school_code,admission_number,user_id)
     VALUES($1,$2,'primary',$3,$4) RETURNING id`,
    ['Primary 5 delivery ' + label, className, 'P5-' + suffix, id],
  );
  return {
    id,
    studentId: String(students[0].id),
    token: signAccess({
      id, username, role: 'student', school_code: 'primary',
      assigned_class: className, assigned_subject_ids: [],
    }),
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

test('authenticated Primary 5 students receive only exact source-matched topics across subjects and terms', async () => {
  const suffix = randomUUID();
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
  const student = await createStudent('p5', 'Primary 5');
  const otherClassStudent = await createStudent('other-class', 'Primary 4');
  const subjectIds = new Map<string, number>();
  let server: Server | undefined;
  const topicIds: number[] = [];
  const subjectRows: number[] = [];
  let pendingAssetId: number | undefined;

  try {
    for (const subject of [...new Set(mappings.map(item => item.subject))]) {
      const { rows } = await query(
        'INSERT INTO subjects(school_code,name,code) VALUES($1,$2,$3) RETURNING id',
        ['primary', subject, 'P5-' + suffix.slice(0, 8) + '-' + subject.replace(/[^A-Z]/gi, '').slice(0, 8)],
      );
      const id = Number(rows[0].id);
      subjectIds.set(subject, id);
      subjectRows.push(id);
    }

    for (const mapping of mappings) {
      const source = await readFile(new URL('./fixtures/primary5/' + mapping.fixture, import.meta.url), 'utf8');
      await query(
        `INSERT INTO topics(id,school_code,subject_id,class_name,term_label,order_index,title,source_reference,summary)
         VALUES($1,'primary',$2,'Primary 5',$3,$4,$5,$6,'stale generated summary')`,
        [mapping.id, subjectIds.get(mapping.subject), mapping.term, mapping.order, mapping.title, source],
      );
      topicIds.push(mapping.id);
    }

    // A mapped but unapproved topic may not expose cached lesson content or attached assets.
    const pendingAssetBytes = Buffer.from('primary5 owner approval pending asset');
    const pendingAssetHash = createHash('sha256').update(pendingAssetBytes).digest('hex');
    const { rows: pendingAssets } = await query(
      `INSERT INTO topic_assets(topic_id,asset_key,kind,mime,sha256,caption,sort_order,displayed,bytes)
       VALUES($1,$2,'image','image/png',$3,'Pending approval asset',1,TRUE,$4) RETURNING id`,
      [73, 'p5-owner-pending-test-asset', pendingAssetHash, pendingAssetBytes],
    );
    pendingAssetId = Number(pendingAssets[0].id);

    // An unregistered topic remains withheld; a registered topic is also
    // tested after its title is deliberately changed below.
    const unmappedId = 900001;
    await query(
      `INSERT INTO topics(id,school_code,subject_id,class_name,term_label,order_index,title,source_reference,summary)
       VALUES($1,'primary',$2,'Primary 5','1st Term',99,'Unverified topic','unverified source bytes','stale generated summary')`,
      [unmappedId, subjectIds.get('Cultural & Creative Arts')],
    );
    topicIds.push(unmappedId);

    const started = await startServer();
    server = started.server;
    const getTopics = (token: string) => fetch(started.baseUrl + '/topics', {
      headers: { Authorization: 'Bearer ' + token },
    });

    const response = await getTopics(student.token);
    assert.equal(response.status, 200);
    const payload = await response.json() as { topics: Array<Record<string, any>> };

    const pendingAssetList = await fetch(started.baseUrl + '/topics/73/assets', {
      headers: { Authorization: 'Bearer ' + student.token },
    });
    assert.equal(pendingAssetList.status, 200);
    assert.deepEqual((await pendingAssetList.json() as { assets: unknown[] }).assets, [],
      'unapproved Primary 5 topic assets must not be listed');
    assert.ok(pendingAssetId);
    const pendingAssetBytesResponse = await fetch(started.baseUrl + '/assets/' + pendingAssetId, {
      headers: { Authorization: 'Bearer ' + student.token },
    });
    assert.equal(pendingAssetBytesResponse.status, 404,
      'unapproved Primary 5 topic asset bytes must not be retrievable');
    const byId = new Map(payload.topics.map(topic => [Number(topic.id), topic]));

    for (const mapping of mappings) {
      const topic = byId.get(mapping.id);
      assert.ok(topic, 'authenticated student did not receive mapped or withheld topic ' + mapping.id);
      assert.equal(topic.primary5_delivery?.status, mapping.verified ? 'source-match' : 'withheld', mapping.title);
      if (mapping.verified) {
        assert.equal(topic.primary5_delivery?.review_required, true, 'CONTENT_PRESENT must not be promoted to owner approval');
        assert.equal(topic.primary5_delivery?.review_flag, 'CONTENT_PRESENT');
        assert.equal(topic.summary, null, 'cached lesson summaries must remain hidden before owner release approval');
        assert.equal(topic.generated_assessment_id, null, 'cached assessment references must remain hidden before owner release approval');
        assert.match(String(topic.description), /awaiting owner release approval/i);
      } else {
        assert.equal(topic.summary, null, 'unverified archive source must not expose stale generated content');
        assert.equal(topic.generated_assessment_id, null);
      }
      assert.equal('source_reference' in topic, false, 'raw teacher source text must not be returned to students');
      assert.equal('source_file' in topic, false, 'internal source member path must not be returned to students');
    }

    for (const id of [unmappedId]) {
      const topic = byId.get(id);
      assert.ok(topic, 'withheld topic should remain visible as unavailable navigation metadata');
      assert.equal(topic.primary5_delivery?.status, 'withheld');
      assert.equal('source_reference' in topic, false);
      assert.equal(topic.summary, null);
    }

    const verifiedMapping = mappings.find(mapping => mapping.verified);
    assert.ok(verifiedMapping);

    // CONTENT_PRESENT proves source identity only. It must not open lesson generation
    // through either the current route or the legacy compatibility route.
    const pendingLesson = await fetch(started.baseUrl + '/topics/' + verifiedMapping.id + '/lesson', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + student.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(pendingLesson.status, 403);
    const pendingLessonBody = await pendingLesson.json() as { code?: string };
    assert.equal(pendingLessonBody.code, 'PRIMARY5_OWNER_RELEASE_REQUIRED');

    const pendingLegacyComplete = await fetch(started.baseUrl + '/topics/' + verifiedMapping.id + '/complete', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + student.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(pendingLegacyComplete.status, 403);

    const pendingProgress = await fetch(started.baseUrl + '/topics/' + verifiedMapping.id + '/progress', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + student.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(pendingProgress.status, 403);
    const pendingProgressBody = await pendingProgress.json() as { code?: string };
    assert.equal(pendingProgressBody.code, 'PRIMARY5_OWNER_RELEASE_REQUIRED');
    const completion = await query(
      'SELECT COUNT(*)::int AS count FROM topic_completions WHERE topic_id=$1 AND student_id=$2',
      [verifiedMapping.id, student.studentId],
    );
    assert.equal(completion.rows[0].count, 0, 'unapproved Primary 5 topics cannot create learner progress');

    await query("UPDATE topics SET title='Tampered title' WHERE id=$1", [verifiedMapping.id]);
    const mismatchedResponse = await getTopics(student.token);
    assert.equal(mismatchedResponse.status, 200);
    const mismatchedPayload = await mismatchedResponse.json() as { topics: Array<Record<string, any>> };
    const tampered = mismatchedPayload.topics.find(topic => Number(topic.id) === verifiedMapping.id);
    assert.ok(tampered);
    assert.equal(tampered.primary5_delivery?.status, 'withheld');
    assert.equal(tampered.summary, null);
    assert.equal(tampered.generated_assessment_id, null);

    const otherClassResponse = await getTopics(otherClassStudent.token);
    assert.equal(otherClassResponse.status, 200);
    const otherClassPayload = await otherClassResponse.json() as { topics: Array<Record<string, any>> };
    assert.equal(otherClassPayload.topics.some(topic => topic.class_name === 'Primary 5'), false,
      'a Primary 4 student must not retrieve Primary 5 curriculum content');
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    if (topicIds.length) await query('DELETE FROM topics WHERE id=ANY($1::int[])', [topicIds]);
    if (subjectRows.length) await query('DELETE FROM subjects WHERE id=ANY($1::int[])', [subjectRows]);
    for (const userId of [student.id, otherClassStudent.id]) {
      await query('DELETE FROM students WHERE user_id=$1', [userId]);
      await query('DELETE FROM users WHERE id=$1', [userId]);
    }
  }
});
