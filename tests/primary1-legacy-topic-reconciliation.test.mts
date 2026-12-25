import assert from 'node:assert/strict';
import test from 'node:test';
import { PRIMARY_SOURCE_TEXT_OVERRIDES } from '../backend/src/db/primarySourceTextOverrides.js';
import { applyPrimarySourceTextResolution, resolvePrimaryParsedTopic } from '../backend/src/db/primaryCurriculumResolutions.js';
import { parseTopics, type ParsedTopic } from '../backend/src/db/ingestTopics.js';
import {
  planPrimary1LegacyTopicReconciliation,
  type Primary1ExistingLegacyTopic,
  type Primary1PlannedLegacyTopic,
} from '../backend/src/db/primary1/legacyTopicReconciliation.js';

const hashes = {
  english: '59761b3ee5c29a3cb3c0331873117ee0b889e4f3df26375ecb6680e658ddb0a7',
  science: '71b8be03cc31d2af62acb9511a95e26ea9cc7a7a72dc35feb83d566be7a19219',
  cca: 'a10e6c04693f1a7a9db26634a7c6ebebb22ffc839d006bde4757574b40ddd338',
  civic: 'a88d1973976b206379b0c147e53361993bac360ed6b0af56dd8fd7abd9a455d3',
  technology: '7fd9e6b5fa0b85ceb3b8cc2df2bf8e7eff4b7d4beea86132c22d09cce318a351',
};

function overrideRows(file: string, subjectName: string, hash: string): Primary1PlannedLegacyTopic[] {
  const override = PRIMARY_SOURCE_TEXT_OVERRIDES.get(file);
  assert.ok(override);
  const source = applyPrimarySourceTextResolution(file, '', override.sourceSha256);
  const parsed = parseTopics(source)
    .map(topic => resolvePrimaryParsedTopic(file, topic))
    .filter((topic): topic is ParsedTopic => topic !== null);
  return parsed.map((topic, index) => ({
    subjectName,
    termLabel: '1st Term',
    sourceFile: file,
    sourceSha256: hash,
    sequence: index + 1,
    weekLabel: topic.weekLabel,
    title: topic.title,
    sourceReference: topic.body,
  }));
}

function fixtureTopic(
  subjectName: string,
  termLabel: string,
  sourceFile: string,
  sourceSha256: string,
  sequence: number,
  weekLabel: string,
  title: string,
): Primary1PlannedLegacyTopic {
  return {
    subjectName,
    termLabel,
    sourceFile,
    sourceSha256,
    sequence,
    weekLabel,
    title,
    sourceReference: `${weekLabel}\nTopic: ${title}\n${'Verified source-backed lesson content. '.repeat(8)}`,
  };
}

function existing(
  id: number,
  subjectName: string,
  termLabel: string,
  sourceFile: string,
  orderIndex: number,
  title: string,
  sourceReference: string,
): Primary1ExistingLegacyTopic {
  return {
    id, subjectName, termLabel, sourceFile, orderIndex, title, sourceReference,
    hasSummary: false,
    generatedAssessmentId: null,
    completionCount: 0,
    lessonCacheCount: 0,
    practiceSetCount: 0,
    practiceAttemptCount: 0,
    conceptPerformanceCount: 0,
    remediationCount: 0,
    topicAssetCount: 0,
    questionBankCount: 0,
    sequenceAuditCount: 0,
    nerdcTopicCount: 0,
  };
}

function buildPlanInputs() {
  const planned: Primary1PlannedLegacyTopic[] = [
    ...overrideRows('PRY 1 ENGLISH IST TERM(1).doc', 'English Language', hashes.english),
    ...overrideRows('PRY 1 BASIC SCI IST TERM.doc', 'Basic Science', hashes.science),
    ...overrideRows('PRY 1 CCA IST TERM.doc', 'Cultural & Creative Arts', hashes.cca),
  ];

  const civicTitles = [
    'Why study Civic Education',
    'Democratic Rights',
    'why study civic education Duration: 40 minutes',
    'Civic Responsibilities Duration: 40 minutes',
    'How to nurture and sustain democracy Duration: 40 minutes',
    'Ruling parties in Nigeria',
    'Importance of Civic Education',
    'importance of civic education Duration: 40 minutes',
    'public health enlightenment Duration: 40 minutes',
    'why study civic education Duration: 40 minutes',
  ];
  civicTitles.forEach((title, index) => planned.push(fixtureTopic(
    'Civic Education', '3rd Term', 'PRY 1 Civic 3rd term.doc', hashes.civic,
    index + 1, `Week ${index + 1}`, title,
  )));

  const technologyWeeks = [1, 2, 3, 5, 6, 8, 9, 10];
  const technologyTitles = [
    'ENERGY', 'ENERGY', 'ENERGY', 'USES OF LIGHT ENERGY',
    'ENERGY', 'THINGS THAT PRODUCES ENERGY', 'SOUND ENERGY', 'Generating energy',
  ];
  technologyWeeks.forEach((week, index) => planned.push(fixtureTopic(
    'Basic Technology', '3rd Term', 'PRY 1 Basci tech. third term.doc', hashes.technology,
    index + 1, `Week ${week}`, technologyTitles[index],
  )));

  const current: Primary1ExistingLegacyTopic[] = [
    existing(504, 'English Language', '1st Term', 'PRY 1 ENGLISH IST TERM(1).doc', 1, 'Phonemic awareness 2', 'Week: 2\nTopic: Phonemic awareness 2'),
    existing(505, 'English Language', '1st Term', 'PRY 1 ENGLISH IST TERM(1).doc', 2, 'Phonics 4', 'Week: 7\nTopic: Phonics 4'),
    existing(482, 'Basic Science', '1st Term', 'PRY 1 BASIC SCI IST TERM.doc', 1, 'Observe and identify things in and around the home.', 'Week: 3\nTopic: Observation and identification of things in and around the home.'),
    existing(483, 'Basic Science', '1st Term', 'PRY 1 BASIC SCI IST TERM.doc', 2, 'Recognise soil as part of our environment', 'Week: 8\nTopic: Soil as part of our surrounding'),
    existing(494, 'Cultural & Creative Arts', '1st Term', 'PRY 1 CCA IST TERM.doc', 1, 'Functional arts', 'Week: 2/3\nTopic: Functional arts'),
    ...Array.from({ length: 8 }, (_, index) => existing(
      653 + index, 'Civic Education', '3rd Term', 'PRY 1 Civic 3rd term.doc',
      index + 1,
      ['why study civic education Duration: 40 minutes','Civic Responsibilities Duration: 40 minutes','How to nurture and sustain democracy Duration: 40 minutes','Define Ruling parties','Importance of Civic Education','importance of civic education Duration: 40 minutes','public health enlightenment Duration: 40 minutes','why study civic education Duration: 40 minutes'][index],
      `Week ${['Three','Four','Five','Six','Seven','Eight','Nine','Ten'][index]}\nSource lesson body. ${'Evidence. '.repeat(20)}`,
    )),
    ...[1, 2, 3, 5, 6, 8, 9].map((week, index) => existing(
      636 + index, 'Basic Technology', '3rd Term', 'PRY 1 Basci tech. third term.doc',
      index + 1,
      ['ENERGY','ENERGY','ENERGY','USES OF LIGHT ENERGY','ENERGY','THINGS THAT PRODUCES ENERGY','SOUND ENERGY'][index],
      `Week ${week}\nSource lesson body. ${'Evidence. '.repeat(20)}`,
    )),
  ];
  return { planned, current };
}

test('Primary 1 source reconciliation plans 22 inserts and 20 safe row updates', () => {
  const { planned, current } = buildPlanInputs();
  const plan = planPrimary1LegacyTopicReconciliation(current, planned);

  assert.equal(plan.existingCount, 20);
  assert.equal(plan.plannedCount, 42);
  assert.equal(plan.updates.length, 20);
  assert.equal(plan.inserts.length, 22);
  assert.equal(plan.resultingCount, 42);
  assert.equal(new Set(plan.updates.map(row => row.temporaryOrderIndex)).size, 20);
  assert.ok(plan.updates.every(row => row.preservedTitle.length > 0 && row.sourceReference.length > 100));

  const scienceHome = plan.updates.find(row => row.id === 482);
  const scienceSoil = plan.updates.find(row => row.id === 483);
  assert.equal(scienceHome?.orderIndex, 3);
  assert.equal(scienceSoil?.orderIndex, 7);
  assert.equal(scienceSoil?.preservedTitle, 'Recognise soil as part of our environment');

  const englishPhonemic = plan.updates.find(row => row.id === 504);
  const englishPhonics = plan.updates.find(row => row.id === 505);
  assert.equal(englishPhonemic?.orderIndex, 3);
  assert.equal(englishPhonics?.orderIndex, 8);

  const civicRulingParties = plan.updates.find(row => row.id === 656);
  assert.equal(civicRulingParties?.orderIndex, 6);
  assert.equal(civicRulingParties?.preservedTitle, 'Define Ruling parties');

  const newCca = plan.inserts.filter(row => row.sourceFile === 'PRY 1 CCA IST TERM.doc');
  assert.deepEqual(newCca.map(row => row.title), [
    'Introduction of art',
    'Meaning of craft',
    'Types of craft',
    'Drawing of different craft items',
  ]);
  const newScience = plan.inserts.filter(row => row.sourceFile === 'PRY 1 BASIC SCI IST TERM.doc');
  assert.deepEqual(newScience.map(row => row.orderIndex), [1, 2, 4, 5, 6, 8, 9]);
});

test('Primary 1 reconciliation refuses topics with any learner history, assets or curriculum links', () => {
  const unsafeFields = [
    'hasSummary',
    'generatedAssessmentId',
    'completionCount',
    'lessonCacheCount',
    'practiceSetCount',
    'practiceAttemptCount',
    'conceptPerformanceCount',
    'remediationCount',
    'topicAssetCount',
    'questionBankCount',
    'sequenceAuditCount',
    'nerdcTopicCount',
  ] as const;

  for (const field of unsafeFields) {
    const { planned, current } = buildPlanInputs();
    if (field === 'hasSummary') current[0][field] = true;
    else if (field === 'generatedAssessmentId') current[0][field] = 'assessment-1';
    else current[0][field] = 1;
    assert.throws(
      () => planPrimary1LegacyTopicReconciliation(current, planned),
      /learner history or cached delivery/,
      `the planner must refuse ${field}`,
    );
  }
});

test('Primary 1 reconciliation refuses a wrong source fingerprint or incomplete source sequence', () => {
  const wrongHash = buildPlanInputs();
  wrongHash.planned[0].sourceSha256 = '0'.repeat(64);
  assert.throws(() => planPrimary1LegacyTopicReconciliation(wrongHash.current, wrongHash.planned), /Source fingerprint mismatch/);

  const missingBlock = buildPlanInputs();
  missingBlock.planned = missingBlock.planned.filter(row => !(row.sourceFile === 'PRY 1 CCA IST TERM.doc' && row.sequence === 5));
  assert.throws(() => planPrimary1LegacyTopicReconciliation(missingBlock.current, missingBlock.planned), /Expected 5 parsed source blocks/);
});
