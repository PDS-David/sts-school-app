import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import { applyPrimarySourceTextResolution, resolvePrimaryParsedTopic } from '../backend/src/db/primaryCurriculumResolutions.js';
import { parseTopics, type ParsedTopic } from '../backend/src/db/ingestTopics.js';
import {
  applyPrimary1LegacyTopicReconciliationToDisposableDb,
  planPrimary1LegacyTopicReconciliation,
  type Primary1ExistingLegacyTopic,
  type Primary1PlannedLegacyTopic,
} from '../backend/src/db/primary1/legacyTopicReconciliation.js';

after(async () => {
  await pool.end();
});

const hashes = {
  english: '59761b3ee5c29a3cb3c0331873117ee0b889e4f3df26375ecb6680e658ddb0a7',
  science: '71b8be03cc31d2af62acb9511a95e26ea9cc7a7a72dc35feb83d566be7a19219',
  cca: 'a10e6c04693f1a7a9db26634a7c6ebebb22ffc839d006bde4757574b40ddd338',
  civic: 'a88d1973976b206379b0c147e53361993bac360ed6b0af56dd8fd7abd9a455d3',
  technology: '7fd9e6b5fa0b85ceb3b8cc2df2bf8e7eff4b7d4beea86132c22d09cce318a351',
};

async function buildPlannedRows(): Promise<Primary1PlannedLegacyTopic[]> {
  const extractionPath = new URL('../artifacts/primary1-source-extraction/primary1-source-extraction.json', import.meta.url);
  const extraction = JSON.parse(await readFile(extractionPath, 'utf8')) as {
    archive_sha256: string;
    documents: Array<{ basename: string; sha256: string; text: string }>;
  };
  assert.equal(extraction.archive_sha256, 'ef1f88a36002a621357191f7a8d6a3e839c5ac4db021604bcb59f3237ce637b0');

  const sources = [
    { file: 'PRY 1 ENGLISH IST TERM(1).doc', subject: 'English Language', term: '1st Term', hash: hashes.english, count: 10 },
    { file: 'PRY 1 BASIC SCI IST TERM.doc', subject: 'Basic Science', term: '1st Term', hash: hashes.science, count: 9 },
    { file: 'PRY 1 CCA IST TERM.doc', subject: 'Cultural & Creative Arts', term: '1st Term', hash: hashes.cca, count: 5 },
    { file: 'PRY 1 Civic 3rd term.doc', subject: 'Civic Education', term: '3rd Term', hash: hashes.civic, count: 10 },
    { file: 'PRY 1 Basci tech. third term.doc', subject: 'Basic Technology', term: '3rd Term', hash: hashes.technology, count: 8 },
  ] as const;

  const planned: Primary1PlannedLegacyTopic[] = [];
  for (const source of sources) {
    const matches = extraction.documents.filter(document => document.basename === source.file);
    assert.equal(matches.length, 1, `exactly one extracted source document exists for ${source.file}`);
    const document = matches[0];
    assert.equal(document.sha256, source.hash, `original source fingerprint for ${source.file}`);
    const resolved = applyPrimarySourceTextResolution(source.file, document.text, document.sha256);
    const parsed = parseTopics(resolved)
      .map(topic => resolvePrimaryParsedTopic(source.file, topic))
      .filter((topic): topic is ParsedTopic => topic !== null);
    assert.equal(parsed.length, source.count, `separate source block count for ${source.file}`);

    parsed.forEach((topic, index) => {
      assert.ok(topic.title.trim());
      assert.ok(topic.body.trim().length > 100);
      planned.push({
        subjectName: source.subject,
        termLabel: source.term,
        sourceFile: source.file,
        sourceSha256: document.sha256,
        sequence: index + 1,
        weekLabel: topic.weekLabel,
        title: topic.title,
        sourceReference: topic.body,
      });
    });
  }
  return planned;
}

function plannedFixture(
  subjectName: string,
  termLabel: string,
  sourceFile: string,
  sourceSha256: string,
  sequence: number,
  weekLabel: string,
  title: string,
): Primary1PlannedLegacyTopic {
  return {
    subjectName, termLabel, sourceFile, sourceSha256, sequence, weekLabel, title,
    sourceReference: `${weekLabel}\nTopic: ${title}\n${'Verified source-backed lesson content. '.repeat(8)}`,
  };
}

function existingFixture(
  subjectName: string,
  termLabel: string,
  sourceFile: string,
  orderIndex: number,
  title: string,
  sourceReference: string,
): Omit<Primary1ExistingLegacyTopic, 'id'> {
  return {
    subjectName, termLabel, sourceFile, orderIndex, title, sourceReference,
    hasSummary: false, generatedAssessmentId: null, completionCount: 0, lessonCacheCount: 0,
  };
}

function buildExistingFixtures(): Omit<Primary1ExistingLegacyTopic, 'id'>[] {
  const rows = [
    existingFixture('English Language','1st Term','PRY 1 ENGLISH IST TERM(1).doc',1,'Phonemic awareness 2','Week: 2\nTopic: Phonemic awareness 2'),
    existingFixture('English Language','1st Term','PRY 1 ENGLISH IST TERM(1).doc',2,'Phonics 4','Week: 7\nTopic: Phonics 4'),
    existingFixture('Basic Science','1st Term','PRY 1 BASIC SCI IST TERM.doc',1,'Observe and identify things in and around the home.','Week: 3\nTopic: Observation and identification of things in and around the home.'),
    existingFixture('Basic Science','1st Term','PRY 1 BASIC SCI IST TERM.doc',2,'Recognise soil as part of our environment','Week: 8\nTopic: Soil as part of our surrounding'),
    existingFixture('Cultural & Creative Arts','1st Term','PRY 1 CCA IST TERM.doc',1,'Functional arts','Week: 2/3\nTopic: Functional arts'),
    ...Array.from({length:8},(_,index)=>existingFixture(
      'Civic Education','3rd Term','PRY 1 Civic 3rd term.doc',index+1,
      ['why study civic education Duration: 40 minutes','Civic Responsibilities Duration: 40 minutes','How to nurture and sustain democracy Duration: 40 minutes','Define Ruling parties','Importance of Civic Education','importance of civic education Duration: 40 minutes','public health enlightenment Duration: 40 minutes','why study civic education Duration: 40 minutes'][index],
      `Week ${['Three','Four','Five','Six','Seven','Eight','Nine','Ten'][index]}\nSource lesson body. ${'Evidence. '.repeat(20)}`,
    )),
    ...[1,2,3,5,6,8,9].map((week,index)=>existingFixture(
      'Basic Technology','3rd Term','PRY 1 Basci tech. third term.doc',index+1,
      ['ENERGY','ENERGY','ENERGY','USES OF LIGHT ENERGY','ENERGY','THINGS THAT PRODUCES ENERGY','SOUND ENERGY'][index],
      `Week ${week}\nSource lesson body. ${'Evidence. '.repeat(20)}`,
    )),
  ];
  return rows;
}

test('Primary 1 legacy source split applies atomically on a disposable database only', async () => {
  const className = `Primary 1 Reconciliation Test ${randomUUID()}`;
  const schoolCode = 'primary';
  const plannedRows = await buildPlannedRows();
  const fixtures = buildExistingFixtures();
  const subjectNames = [...new Set(fixtures.map(row => row.subjectName))];
  const subjectIdByName = new Map<string, number>();
  const createdSubjectIds: number[] = [];
  const insertedExistingIds: number[] = [];
  let client: Awaited<ReturnType<typeof pool.connect>> | undefined;
  try {
    for (const [index, subjectName] of subjectNames.entries()) {
      const { rows: found } = await query(
        'SELECT id FROM subjects WHERE school_code=$1 AND lower(name)=lower($2) ORDER BY id LIMIT 1',
        [schoolCode, subjectName],
      );
      if (found[0]) {
        subjectIdByName.set(subjectName, Number(found[0].id));
      } else {
        const { rows: created } = await query(
          'INSERT INTO subjects(school_code,name,code) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id',
          [schoolCode, subjectName, `P1REC-${suffix.slice(0,8)}-${index}`],
        );
        if (created[0]) {
          const id = Number(created[0].id);
          subjectIdByName.set(subjectName, id);
          createdSubjectIds.push(id);
        } else {
          const { rows: raced } = await query(
            'SELECT id FROM subjects WHERE school_code=$1 AND lower(name)=lower($2) ORDER BY id LIMIT 1',
            [schoolCode, subjectName],
          );
          if (!raced[0]) throw new Error(`Unable to resolve disposable subject ${subjectName} after concurrent setup.`);
          subjectIdByName.set(subjectName, Number(raced[0].id));
        }
      }
    }
    assert.equal(subjectIdByName.size, 5, 'all five source subjects are available in the disposable school fixture');

    const { rows: lessonCacheTable } = await query('SELECT to_regclass($1) AS existing', ['public.curriculum_generated_lessons']);
    if (!lessonCacheTable[0]?.existing) {
      const migration = await import('node:fs/promises').then(fs => fs.readFile(new URL('../backend/migrations/0007_curriculum_generated_lessons.sql', import.meta.url), 'utf8'));
      await query(migration);
    }

    const existingRows: Primary1ExistingLegacyTopic[] = [];
    for (const row of fixtures) {
      const { rows } = await query(
        `INSERT INTO topics(
           school_code,subject_id,class_name,term_label,title,
           source_reference,order_index,source_file,created_by
         )
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,NULL)
         RETURNING id`,
        [schoolCode,subjectIdByName.get(row.subjectName),className,row.termLabel,row.title,row.sourceReference,row.orderIndex,row.sourceFile],
      );
      const id = Number(rows[0].id);
      insertedExistingIds.push(id);
      existingRows.push({ ...row, id });
    }

    const plan = planPrimary1LegacyTopicReconciliation(existingRows, plannedRows);
    client = await pool.connect();
    const result = await applyPrimary1LegacyTopicReconciliationToDisposableDb(client, plan, {
      authorization: 'DISPOSABLE_TEST_DB_ONLY',
      schoolCode,
      className,
    });
    assert.equal(result.updatedIds.length, 20);
    assert.equal(result.insertedIds.length, 22);

    const { rows: totals } = await query(
      'SELECT count(*)::int AS count FROM topics WHERE school_code=$1 AND class_name=$2',
      [schoolCode,className],
    );
    assert.equal(Number(totals[0].count), 42);

    const { rows: preserved } = await query(
      'SELECT id,title,order_index FROM topics WHERE id = ANY($1::int[]) ORDER BY id',
      [insertedExistingIds],
    );
    assert.equal(preserved.length, 20);
    assert.ok(preserved.some((row: any) => Number(row.id) === insertedExistingIds[3] && row.title === 'Recognise soil as part of our environment' && Number(row.order_index) === 7));
    assert.ok(preserved.some((row: any) => Number(row.id) === insertedExistingIds[8] && row.title === 'Define Ruling parties' && Number(row.order_index) === 6));
  } finally {
    client?.release();
    await query('DELETE FROM topics WHERE school_code=$1 AND class_name=$2',[schoolCode,className]);
    if (createdSubjectIds.length) await query('DELETE FROM subjects WHERE id = ANY($1::int[])',[createdSubjectIds]);
  }
});
