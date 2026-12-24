import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import {
  canonicalClassName,
  canonicalSubjectName,
  classifyExistingPackage,
  classifyExistingStagedTopics,
  buildNerdcTopicActivationRows,
  activateStagedPackage,
  normalizeCurriculumLabel,
  parseArgs,
  readDocuments,
  schoolCodeForClass,
  sourceMaterialFor,
} from '../backend/src/db/importNerdcSourceMaterial.ts';

const sourceTopic = {
  class: 'JSS1',
  subject: 'English Studies',
  theme: 'Listening and Speaking',
  topic: 'Oral Comprehension',
  official_page: '1',
  pdf_printed_page: '2',
  pdf_page_index: 8,
  registered_learning_outcome: 'Process and convey spoken information',
  pdf_learning_outcome: 'Process, understand and convey spoken information effectively',
  source_material: 'Learning Outcome: Process, understand and convey spoken information effectively\\nOral Comprehension\\nPerformance objectives and learning activities.',
};
const document = {
  schema_version: 'nerdc-topic-source-material-v1',
  source_id: 'JSS1_ENGLISH',
  class: 'JSS1',
  subject: 'English Studies',
  source_title: 'NEW REVISED BASIC EDUCATION CURRICULUM ENGLISH STUDIES JSS 1',
  edition: 'September 2025',
  source_url: 'https://lmis.nerdcportals.com.ng/jss_1/necurrdc/1.pdf',
  binary_sha256: 'b'.repeat(64),
  topic_count: 1,
  topics: [sourceTopic],
};
const packageRow = (overrides = {}) => ({
  id: 17,
  school_code: 'secondary',
  class_name: 'JSS 1',
  subject_name: 'English Studies',
  source_id: 'JSS1_ENGLISH',
  source_title: document.source_title,
  edition: 'September 2025',
  source_url: document.source_url,
  source_sha256: document.binary_sha256,
  topic_count: 1,
  status: 'STAGED',
  ...overrides,
});
const stagedTopic = (overrides = {}) => ({
  topic_index: 1,
  title: 'Oral Comprehension',
  theme: 'Listening and Speaking',
  official_page: '1',
  pdf_printed_page: '2',
  pdf_page_index: 8,
  learning_outcome: sourceTopic.pdf_learning_outcome,
  registered_learning_outcome: sourceTopic.registered_learning_outcome,
  source_material: sourceMaterialFor(document, sourceTopic),
  topic_id: null,
  ...overrides,
});

test('curriculum labels normalize punctuation and spacing without synonym guessing', () => {
  assert.equal(normalizeCurriculumLabel('Cultural & Creative Arts'), 'cultural creative arts');
  assert.equal(normalizeCurriculumLabel('JSS1'), normalizeCurriculumLabel('JSS 1'));
  assert.notEqual(normalizeCurriculumLabel('CRS/IRS'), normalizeCurriculumLabel('Christian Religious Studies'));
});

test('source class names are mapped to the exact class labels used by the app', () => {
  assert.equal(canonicalClassName('Primary 1'), 'Primary 1');
  assert.equal(canonicalClassName('Primary 2'), 'Primary 2');
  assert.equal(canonicalClassName('Primary 4'), 'Primary 4');
  assert.equal(canonicalClassName('Primary 5'), 'Primary 5');
  assert.equal(canonicalClassName('JSS1'), 'JSS 1');
  assert.equal(canonicalClassName('JSS2'), 'JSS 2');
  assert.equal(schoolCodeForClass('Primary 2'), 'primary');
  assert.equal(schoolCodeForClass('Primary 4'), 'primary');
  assert.equal(schoolCodeForClass('Primary 5'), 'primary');
  assert.equal(schoolCodeForClass('JSS 1'), 'secondary');
  assert.throws(() => canonicalClassName('SS1'), /Unsupported NERDC class label/);
});

test('approved subject nomenclature is used without rewriting the PDF source title', () => {
  assert.equal(canonicalSubjectName('P4_CRS', 'Christian Religious Studies'), 'CRS');
  assert.equal(canonicalSubjectName('P1_YORUBA', 'Nigerian Languages — Yoruba'), 'Yoruba');
  assert.equal(canonicalSubjectName('P1_IGBO', 'Nigerian Languages — Igbo'), 'Igbo');
  assert.equal(canonicalSubjectName('P2_HAUSA', 'Nigerian Languages — Hausa'), 'Hausa');
  assert.equal(canonicalSubjectName('P1_CRS', 'Christian Religious Studies'), 'CRS');
  assert.equal(canonicalSubjectName('P2_ISLAMIC_STUDIES', 'Islamic Studies (IRK)'), 'Islamic Studies');
  assert.equal(canonicalSubjectName('P1_ARABIC', 'Arabic Language (Optional)'), 'Arabic Language');
  assert.equal(canonicalSubjectName('P4_ENGLISH', 'English Studies'), 'English Studies');
  assert.equal(canonicalSubjectName('JSS1_CRS', 'CRS'), 'CRS/IRS');
  assert.equal(canonicalSubjectName('JSS1_ENGLISH', 'English Studies'), 'English Studies');
});

test('staged source material preserves official PDF provenance and extracted content', () => {
  const value = sourceMaterialFor(document, sourceTopic);
  assert.match(value, /Edition: September 2025/);
  assert.match(value, /Official TOC page: 1/);
  assert.match(value, /PDF printed page: 2/);
  assert.match(sourceMaterialFor(document, { ...sourceTopic, pdf_page_index: undefined, pdf_physical_page: 15 }), /PDF physical page index: 14/);
  assert.match(sourceMaterialFor(document, { ...sourceTopic, pdf_page_index: undefined, pdf_physical_page: 15 }), /PDF physical page index: 14/);
  assert.match(value, new RegExp(document.binary_sha256));
  assert.match(value, /Performance objectives and learning activities/);
});

test('oversized or empty source material is rejected before staging', () => {
  assert.throws(() => sourceMaterialFor(document, { ...sourceTopic, source_material: '' }), /Invalid or oversized/);
  assert.throws(() => sourceMaterialFor(document, { ...sourceTopic, source_material: 'x'.repeat(24001) }), /Invalid or oversized/);
});

test('a new fingerprinted package is ready to stage', () => {
  assert.equal(classifyExistingPackage(null, document, 'secondary', 'JSS 1', 'English Studies'), 'ready_to_stage');
});

test('a package with any unresolved topic mapping is blocked from staging', () => {
  const unresolvedDocument = {
    ...document,
    topic_count: 2,
    mapped_topic_count: 1,
    unresolved_topic_count: 1,
    unresolved_topics: [{
      source_id: 'JSS1_ENGLISH',
      topic: 'Unresolved topic',
      official_page: '2',
      match_title: 'Unresolved topic',
      reason: 'NO_EXACT_TOPIC_HEADING_MATCH',
      matching_pdf_page_count: 0,
      exact_printed_page_match_count: 0,
      previous_printed_page_match_count: 0,
      next_printed_page_match_count: 0,
    }],
  };
  assert.equal(
    classifyExistingPackage(null, unresolvedDocument, 'secondary', 'JSS 1', 'English Studies'),
    'source_mapping_unresolved',
  );
});

test('an identical staged package is idempotent; an active package is recognized', () => {
  assert.equal(classifyExistingPackage(packageRow(), document, 'secondary', 'JSS 1', 'English Studies'), 'already_staged');
  assert.equal(classifyExistingPackage(packageRow({ status: 'ACTIVE' }), document, 'secondary', 'JSS 1', 'English Studies'), 'already_active');
});

test('a different PDF fingerprint or package identity is held as a conflict', () => {
  assert.equal(classifyExistingPackage(packageRow({ source_sha256: 'c'.repeat(64) }), document, 'secondary', 'JSS 1', 'English Studies'), 'source_version_conflict');
  assert.equal(classifyExistingPackage(packageRow(), document, 'secondary', 'JSS 2', 'English Studies'), 'source_version_conflict');
});

test('staged topic rows must match every source record and preserve topic order', () => {
  assert.equal(classifyExistingStagedTopics(document, [stagedTopic()]), 'all_topics_match');
  assert.equal(classifyExistingStagedTopics(document, []), 'topic_count_conflict');
  assert.equal(classifyExistingStagedTopics(document, [stagedTopic({ title: 'Different title' })]), 'topic_content_conflict');
});

test('NERDC activation creates only source-linked NERDC rows and never overwrites or deletes legacy topics', () => {
  const source = readFileSync(new URL('../backend/src/db/importNerdcSourceMaterial.ts', import.meta.url), 'utf8');
  assert.match(source, /INSERT INTO nerdc_curriculum_packages/);
  assert.match(source, /INSERT INTO nerdc_curriculum_topics/);
  assert.match(source, /INSERT INTO\s+topics\b/i);
  assert.match(source, /curriculum_source, nerdc_package_id/i);
  assert.match(source, /UPDATE nerdc_curriculum_topics SET topic_id/i);
  assert.match(source, /UPDATE nerdc_curriculum_packages SET status='ACTIVE'/i);
  assert.doesNotMatch(source, /UPDATE\s+topics\b/i);
  assert.doesNotMatch(source, /DELETE FROM\s+topics\b/i);
  assert.match(source, /termId: null/);
  assert.match(source, /termLabel: null/);
});


test('explicit activation is limited to the three requested JSS1 packages and requires --apply', () => {
  assert.deepEqual(
    parseArgs(['--apply', '--activate-package', 'JSS1_CRS,JSS1_PHE,JSS1_SOCIAL_CITIZENSHIP']).activatePackages,
    ['JSS1_CRS', 'JSS1_PHE', 'JSS1_SOCIAL_CITIZENSHIP'],
  );
  assert.throws(() => parseArgs(['--activate-package', 'JSS1_CRS']), /requires explicit --apply/);
  assert.throws(() => parseArgs(['--apply', '--activate-package', 'P1_CCA']), /Only the requested JSS1 packages/);
  assert.equal(parseArgs([]).apply, false, 'default remains read-only');
  assert.equal(parseArgs(['--apply']).apply, true, 'staging writes still require explicit --apply');
});

test('JSS1 NERDC activation preserves unallocated term status and carries full source provenance', () => {
  const crsTopic = {
    ...sourceTopic,
    class: 'JSS1',
    subject: 'CRS',
    theme: 'God’s Call',
    topic: 'Call to Repentance',
    official_page: '13',
    pdf_printed_page: '14',
    pdf_page_index: 26,
    pdf_learning_outcome: 'Recognise the importance of obedience in Christian life',
    source_material: 'Learning Outcome: Recognise the importance of obedience in Christian life\\nCall to Repentance\\nPerformance objectives and learning activities.',
  };
  const crsDocument = {
    ...document,
    source_id: 'JSS1_CRS',
    class: 'JSS1',
    edition: 'September 2025',
    subject: 'CRS',
    source_title: 'NEW REVISED BASIC EDUCATION CURRICULUM CHRISTIAN RELIGIOUS STUDIES JSS 1',
    source_url: 'https://lmis.nerdcportals.com.ng/jss_1/necurrdc/7.pdf',
    binary_sha256: 'c'.repeat(64),
    topic_count: 1,
    topics: [crsTopic],
  };
  const [row] = buildNerdcTopicActivationRows(crsDocument as any, 42, 9);
  assert.equal(row.schoolCode, 'secondary');
  assert.equal(row.className, 'JSS 1');
  assert.equal(row.subjectName, 'CRS/IRS');
  assert.equal(row.subjectId, 9);
  assert.equal(row.termId, null);
  assert.equal(row.termLabel, null);
  assert.equal(row.orderIndex, 1);
  assert.match(row.sourceReference, /Official source URL: https:\/\/lmis\.nerdcportals\.com\.ng/);
  assert.match(row.sourceReference, new RegExp(crsDocument.binary_sha256));
  assert.match(row.sourceReference, /Call to Repentance/);
});


test('JSS1 package activation atomically links exact source blocks without assigning a school term', async () => {
  const crsTopic = {
    ...sourceTopic,
    class: 'JSS1',
    subject: 'CRS',
    theme: 'God’s Call',
    topic: 'Call to Repentance',
    official_page: '13',
    pdf_printed_page: '14',
    pdf_page_index: 26,
    pdf_learning_outcome: 'Recognise the importance of obedience in Christian life',
    source_material: 'Learning Outcome: Recognise the importance of obedience in Christian life\\nCall to Repentance\\nPerformance objectives and learning activities.',
  };
  const crsDocument = {
    ...document,
    source_id: 'JSS1_CRS',
    class: 'JSS1',
    edition: 'September 2025',
    subject: 'CRS',
    source_title: 'NEW REVISED BASIC EDUCATION CURRICULUM CHRISTIAN RELIGIOUS STUDIES JSS 1',
    source_url: 'https://lmis.nerdcportals.com.ng/jss_1/necurrdc/7.pdf',
    binary_sha256: 'c'.repeat(64),
    topic_count: 1,
    topics: [crsTopic],
  };
  const expectedSource = sourceMaterialFor(crsDocument as any, crsTopic as any);
  const calls: Array<{ sql: string; params: unknown[] }> = [];
  const client = {
    query: async (sql: string, params: unknown[] = []) => {
      calls.push({ sql, params });
      if (sql.includes('WHERE source_id=$1 AND source_sha256=$2')) return { rows: [{
        id: 42, school_code: 'secondary', class_name: 'JSS 1', subject_name: 'CRS/IRS',
        source_id: 'JSS1_CRS', source_title: crsDocument.source_title, edition: 'September 2025',
        source_url: crsDocument.source_url, source_sha256: crsDocument.binary_sha256,
        topic_count: 1, status: 'STAGED',
      }] };
      if (sql.includes('SELECT id FROM subjects')) return { rows: [{ id: 9 }] };
      if (sql.includes('pg_advisory_xact_lock')) return { rows: [] };
      if (sql.includes("status='ACTIVE' AND id<>$4")) return { rows: [] };
      if (sql.includes('FROM nerdc_curriculum_topics WHERE package_id=$1')) return { rows: [{
        id: 77, topic_index: 1, title: crsTopic.topic, theme: crsTopic.theme,
        official_page: crsTopic.official_page, pdf_printed_page: crsTopic.pdf_printed_page,
        pdf_page_index: crsTopic.pdf_page_index, learning_outcome: crsTopic.pdf_learning_outcome,
        registered_learning_outcome: crsTopic.registered_learning_outcome, source_material: expectedSource,
        topic_id: null,
      }] };
      if (sql.includes('FROM topics') && sql.includes('nerdc_package_id=$1')) return { rows: [] };
      if (sql.includes('INSERT INTO topics')) return { rows: [{ id: 501 }] };
      if (sql.includes('UPDATE nerdc_curriculum_topics SET topic_id')) return { rows: [{ id: 77 }] };
      if (sql.includes("UPDATE nerdc_curriculum_packages SET status='ACTIVE'")) return { rows: [{ id: 42 }] };
      throw new Error('Unexpected activation SQL: ' + sql);
    },
  };
  const result = await activateStagedPackage(client, crsDocument as any);
  assert.deepEqual(result, {
    source_id: 'JSS1_CRS',
    package_id: 42,
    status: 'ACTIVE',
    linked_topic_count: 1,
    term_allocation: 'UNSPECIFIED — term_id and term_label remain NULL',
  });
  const insert = calls.find(call => call.sql.includes('INSERT INTO topics'));
  assert(insert);
  assert.match(insert.sql, /term_id, term_label, order_index/);
  assert.match(insert.sql, /NULL,NULL/);
  assert.match(insert.sql, /curriculum_source, nerdc_package_id/);
  assert.equal(insert.params[0], 'secondary');
  assert.equal(insert.params[2], 'JSS 1');
  assert.equal(insert.params[4], 'Call to Repentance');
  assert.equal(insert.params[6], expectedSource);
  assert.equal(calls.some(call => /UPDATE\s+topics\b|DELETE FROM\s+topics\b/i.test(call.sql)), false);
});

test('JSS1 subject catalogue migrations support CRS/IRS and Social and Citizenship Studies activation', () => {
  const seed = readFileSync(new URL('../backend/src/db/seed.ts', import.meta.url), 'utf8');
  const socialMigration = readFileSync(new URL('../backend/migrations/0037_seed_jss1_social_and_citizenship_studies.sql', import.meta.url), 'utf8');
  const crsMigration = readFileSync(new URL('../backend/migrations/0038_canonicalize_staged_jss1_crs_package_subject.sql', import.meta.url), 'utf8');
  assert.match(seed, /'Social and Citizenship Studies'/);
  assert.match(socialMigration, /INSERT INTO subjects \(school_code, name\)/);
  assert.match(socialMigration, /'secondary', 'Social and Citizenship Studies'/);
  assert.match(crsMigration, /subject_name='CRS\/IRS'/);
  assert.match(crsMigration, /status='STAGED'/);
  assert.doesNotMatch(crsMigration, /status='ACTIVE'/, 'migration must not rewrite an already-active package');
});

test('the staging importer loads every committed Primary 1-2, Primary 4 and JSS bundle', async () => {
  const sourceDir = fileURLToPath(new URL('../docs/curriculum/nerdc-source-material/', import.meta.url));
  const documents = await readDocuments(sourceDir);
  assert.deepEqual(documents.map(item => item.source_id), [
    'P1_CCA',
    'P1_ENGLISH',
    'P1_MATHEMATICS',
    'P1_YORUBA',
    'P1_IGBO',
    'P1_HAUSA',
    'P1_BASIC_SCIENCE',
    'P1_PHYSICAL_HEALTH_EDUCATION',
    'P1_CRS',
    'P1_ISLAMIC_STUDIES',
    'P1_ARABIC',
    'P1_SOCIAL_CITIZENSHIP_STUDIES',
    'P1_NIGERIAN_HISTORY',
    'P2_ENGLISH',
    'P2_MATHEMATICS',
    'P2_YORUBA',
    'P2_HAUSA',
    'P2_NIGERIAN_HISTORY',
    'P2_ISLAMIC_STUDIES',
    'P2_CRS',
    'P2_PHE',
    'P2_BASIC_SCIENCE',
    'P4_CRS',
    'P4_ENGLISH',
    'P4_MATHEMATICS',
    'JSS1_PHE',
    'JSS1_CRS',
    'JSS1_ENGLISH',
    'JSS1_SOCIAL_CITIZENSHIP',
    'JSS2_NIGERIAN_HISTORY'
  ]);
  assert.equal(documents.length, 30);
  assert.equal(documents.reduce((sum, item) => sum + item.topic_count, 0), 442);
  const targetedJss1 = await readDocuments(sourceDir, ['JSS1_CRS', 'JSS1_PHE', 'JSS1_SOCIAL_CITIZENSHIP']);
  assert.deepEqual(targetedJss1.map(item => item.source_id), ['JSS1_PHE', 'JSS1_CRS', 'JSS1_SOCIAL_CITIZENSHIP']);
  await assert.rejects(readDocuments(sourceDir, ['SS1_ENGLISH']), /not in the committed source allowlist/);
  const jss1Crs = documents.find(item => item.source_id === 'JSS1_CRS');
  assert.equal(jss1Crs?.topic_count, 16);
  assert.equal(jss1Crs?.topics.find(topic => topic.topic === 'Call to Repentance')?.official_page, '13');
  const p4English = documents.find(item => item.source_id === 'P4_ENGLISH');
  assert.equal(p4English?.topic_count, 19);
  assert.equal(p4English?.topics[0].topic, 'Simple Conversations/dialogues using appropriate modal auxiliaries');
  assert.match(p4English?.topics[0].source_material ?? '', /PERFORMANCE/);
  const p4Mathematics = documents.find(item => item.source_id === 'P4_MATHEMATICS');
  assert.equal(p4Mathematics?.topic_count, 22);
  assert.equal(p4Mathematics?.topics[0].topic, 'Whole Numbers');
  assert.match(p4Mathematics?.topics[0].source_material ?? '', /Counting to million/);
  assert.equal(p4Mathematics?.topics[0].pdf_printed_page, '1');
});
