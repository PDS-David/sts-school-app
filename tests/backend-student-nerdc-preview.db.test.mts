import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import nerdcPreviewRouter from '../backend/src/routes/nerdcPreview.js';
import { signAccess } from '../backend/src/utils/jwt.js';

after(async () => {
  await pool.end();
});

test('student NERDC preview returns only staged packages for the authenticated school and class', async () => {
  const suffix = randomUUID();
  const username = `nerdc-preview-${suffix}`;
  const schoolCode = 'primary';
  const className = 'Primary 1';
  const sourceIds = [
    `P1_PREVIEW_STAGED_${suffix}`,
    `P1_PREVIEW_ACTIVE_${suffix}`,
    `P2_PREVIEW_STAGED_${suffix}`,
    `SECONDARY_PREVIEW_STAGED_${suffix}`,
  ];
  const packageIds: number[] = [];
  let userId: string | undefined;
  let studentId: string | undefined;
  let server: Server | undefined;

  try {
    const { rows: userRows } = await query(
      `INSERT INTO users(username,password_hash,role,full_name,school_code,assigned_class,is_active,pending_admin_review)
       VALUES($1,'test-hash','student','NERDC Preview Student',$2,$3,TRUE,FALSE)
       RETURNING id`,
      [username, schoolCode, className],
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
       VALUES('NERDC Preview Student',$1,$2,$3,$4) RETURNING id`,
      [className, schoolCode, `NERDCP-${suffix}`, userId],
    );
    studentId = String(studentRows[0].id);

    const fixtures = [
      { sourceId: sourceIds[0], school: 'primary', className: 'Primary 1', status: 'STAGED', title: 'NERDC Preview Topic One' },
      { sourceId: sourceIds[1], school: 'primary', className: 'Primary 1', status: 'ACTIVE', title: 'Active NERDC Topic Must Stay Outside Preview' },
      { sourceId: sourceIds[2], school: 'primary', className: 'Primary 2', status: 'STAGED', title: 'Other Class Topic Must Stay Outside Preview' },
      { sourceId: sourceIds[3], school: 'secondary', className: 'Primary 1', status: 'STAGED', title: 'Other School Topic Must Stay Outside Preview' },
    ];

    for (const [index, fixture] of fixtures.entries()) {
      const digest = createHash('sha256').update(fixture.sourceId).digest('hex');
      const { rows } = await query(
        `INSERT INTO nerdc_curriculum_packages(
           school_code,class_name,subject_name,source_id,source_title,edition,
           source_url,source_sha256,topic_count,status
         ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,1,$9) RETURNING id`,
        [
          fixture.school,
          fixture.className,
          index === 2 ? 'Mathematics' : 'English Language',
          fixture.sourceId,
          `Verified NERDC source ${index + 1}`,
          'NERDC 2025',
          'https://nerdc.gov.ng/',
          digest,
          fixture.status,
        ],
      );
      const packageId = Number(rows[0].id);
      packageIds.push(packageId);
      await query(
        `INSERT INTO nerdc_curriculum_topics(
           package_id,topic_index,title,theme,official_page,pdf_printed_page,
           learning_outcome,registered_learning_outcome,source_material
         ) VALUES($1,1,$2,'Preview theme','12','12','Learner can identify the topic.','Learner can identify the topic.',$3)`,
        [packageId, fixture.title, `PRIVATE_SOURCE_MATERIAL_${index}`],
      );
    }

    const app = express();
    app.use(express.json());
    app.use('/learning/nerdc', nerdcPreviewRouter);
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve, reject) => {
      server!.once('listening', resolve);
      server!.once('error', reject);
    });
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const response = await fetch(`${baseUrl}/learning/nerdc/catalog`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control') ?? '', /no-store/);
    const payload = await response.json() as {
      mode: string;
      class_name: string;
      notice: string;
      subjects: Array<{
        package_id: number;
        subject_name: string;
        topics: Array<{ title: string; learning_outcome: string; official_page: string }>;
      }>;
    };
    assert.equal(payload.mode, 'PREVIEW_ONLY');
    assert.equal(payload.class_name, className);
    assert.match(payload.notice, /active timetable and assessment sequence remain unchanged/i);
    assert.equal(payload.subjects.length, 1, 'active packages and other classes/schools must not leak into the preview');
    assert.equal(payload.subjects[0].package_id, packageIds[0]);
    assert.equal(payload.subjects[0].subject_name, 'English Language');
    assert.deepEqual(payload.subjects[0].topics, [{
      topic_index: 1,
      title: 'NERDC Preview Topic One',
      theme: 'Preview theme',
      official_page: '12',
      pdf_printed_page: '12',
      learning_outcome: 'Learner can identify the topic.',
      registered_learning_outcome: 'Learner can identify the topic.',
    }]);
    const serialized = JSON.stringify(payload);
    assert.doesNotMatch(serialized, /PRIVATE_SOURCE_MATERIAL/, 'preview response must not expose raw source material');
    assert.doesNotMatch(serialized, /Active NERDC Topic|Other Class Topic|Other School Topic/);
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    if (packageIds.length) await query('DELETE FROM nerdc_curriculum_packages WHERE id = ANY($1::int[])', [packageIds]);
    if (studentId) await query('DELETE FROM students WHERE id=$1', [studentId]);
    if (userId) await query('DELETE FROM users WHERE id=$1', [userId]);
  }
});


test('Primary 2 NERDC preview exposes the 40 verified CCA and Social/Citizenship topics only as staged reference material', async () => {
  const suffix = randomUUID();
  const username = `nerdc-p2-preview-${suffix}`;
  const schoolCode = 'primary';
  const className = 'Primary 2';
  const sourceDocuments = [
    JSON.parse(readFileSync(new URL('../docs/curriculum/nerdc-source-material/P2_CCA.json', import.meta.url), 'utf8')),
    JSON.parse(readFileSync(new URL('../docs/curriculum/nerdc-source-material/P2_SOCIAL_CITIZENSHIP.json', import.meta.url), 'utf8')),
  ] as Array<{
    source_id: string;
    class: string;
    subject: string;
    source_title: string;
    edition: string;
    source_url: string;
    binary_sha256: string;
    topic_count: number;
    topics: Array<{
      topic: string;
      theme?: string;
      official_page: string;
      pdf_printed_page?: string | null;
      pdf_learning_outcome: string;
      registered_learning_outcome?: string;
      source_material: string;
    }>;
  }>;
  const canonicalSubjects = ['Cultural & Creative Arts', 'Social and Citizenship Studies'];
  const packageIds: number[] = [];
  let userId: string | undefined;
  let studentId: string | undefined;
  let server: Server | undefined;

  try {
    const { rows: userRows } = await query(
      `INSERT INTO users(username,password_hash,role,full_name,school_code,assigned_class,is_active,pending_admin_review)
       VALUES($1,'test-hash','student','NERDC P2 Preview Student',$2,$3,TRUE,FALSE)
       RETURNING id`,
      [username, schoolCode, className],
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
       VALUES('NERDC P2 Preview Student',$1,$2,$3,$4) RETURNING id`,
      [className, schoolCode, `NERDCP2-${suffix}`, userId],
    );
    studentId = String(studentRows[0].id);

    for (const [docIndex, document] of sourceDocuments.entries()) {
      assert.equal(document.class, className);
      const { rows } = await query(
        `INSERT INTO nerdc_curriculum_packages(
           school_code,class_name,subject_name,source_id,source_title,edition,
           source_url,source_sha256,topic_count,status
         ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'STAGED') RETURNING id`,
        [
          schoolCode, className, canonicalSubjects[docIndex],
          `${document.source_id}_TEST_${suffix}`, document.source_title,
          document.edition, document.source_url, document.binary_sha256, document.topic_count,
        ],
      );
      const packageId = Number(rows[0].id);
      packageIds.push(packageId);
      for (const [topicIndex, topic] of document.topics.entries()) {
        await query(
          `INSERT INTO nerdc_curriculum_topics(
             package_id,topic_index,title,theme,official_page,pdf_printed_page,
             learning_outcome,registered_learning_outcome,source_material
           ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [
            packageId, topicIndex + 1, topic.topic, topic.theme || null,
            String(topic.official_page), topic.pdf_printed_page || null,
            topic.pdf_learning_outcome, topic.registered_learning_outcome || null,
            topic.source_material,
          ],
        );
      }
    }

    const app = express();
    app.use(express.json());
    app.use('/learning/nerdc', nerdcPreviewRouter);
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve, reject) => {
      server!.once('listening', resolve);
      server!.once('error', reject);
    });
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const response = await fetch(`${baseUrl}/learning/nerdc/catalog`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    assert.equal(response.status, 200);
    const payload = await response.json() as {
      mode: string;
      class_name: string;
      notice: string;
      subjects: Array<{
        package_id: number;
        subject_name: string;
        source_id: string;
        topics: Array<{ title: string; learning_outcome: string; official_page: string }>;
      }>;
    };
    assert.equal(payload.mode, 'PREVIEW_ONLY');
    assert.equal(payload.class_name, className);
    assert.match(payload.notice, /active timetable and assessment sequence remain unchanged/i);
    assert.deepEqual(
      payload.subjects.map(subject => [subject.subject_name, subject.topics.length]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
      [['Cultural & Creative Arts', 18], ['Social and Citizenship Studies', 22]],
    );
    for (const [index, document] of sourceDocuments.entries()) {
      const subject = payload.subjects.find(item => item.subject_name === canonicalSubjects[index]);
      assert.ok(subject);
      assert.equal(subject.topics[0].title, document.topics[0].topic);
      assert.equal(subject.topics[subject.topics.length - 1]?.title, document.topics[document.topics.length - 1]?.topic);
      assert.equal(subject.topics.length, document.topic_count);
      assert.ok(!JSON.stringify(payload).includes(document.topics[0].source_material.slice(0, 80)),
        'student preview must not expose the raw extracted PDF source material');
    }
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    if (packageIds.length) await query('DELETE FROM nerdc_curriculum_packages WHERE id = ANY($1::int[])', [packageIds]);
    if (studentId) await query('DELETE FROM students WHERE id=$1', [studentId]);
    if (userId) await query('DELETE FROM users WHERE id=$1', [userId]);
  }
});
