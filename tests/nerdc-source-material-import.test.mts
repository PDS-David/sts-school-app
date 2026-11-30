import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  classifySourceTopic,
  expectedSchoolCode,
  normalizeCurriculumLabel,
  sourceReferenceFor,
} from '../backend/src/db/importNerdcSourceMaterial.ts';

const document = {
  schema_version: 'nerdc-topic-source-material-v1',
  source_id: 'JSS1_ENGLISH',
  class: 'JSS1',
  subject: 'English Studies',
  source_title: 'NEW REVISED BASIC EDUCATION CURRICULUM ENGLISH STUDIES JSS 1',
  edition: 'September 2025',
  source_url: 'https://lmis.nerdcportals.com.ng/jss_1/necurrdc/1.pdf',
  binary_sha256: 'a'.repeat(64),
  topic_count: 1,
  topics: [],
};
const sourceTopic = {
  class: 'JSS1',
  subject: 'English Studies',
  theme: 'Listening and Speaking',
  topic: 'Oral Comprehension',
  official_page: '1',
  pdf_printed_page: '2',
  pdf_page_index: 3,
  registered_learning_outcome: 'Process, understand and convey spoken information effectively',
  pdf_learning_outcome: 'Process, understand and convey spoken information effectively',
  source_material: 'Learning outcome: Process, understand and convey spoken information effectively\nOral Comprehension\nPerformance objectives and learning activities.',
};
const dbRow = (overrides = {}) => ({
  id: 41,
  title: 'Oral Comprehension',
  class_name: 'JSS 1',
  subject_name: 'English Studies',
  term_label: '1st Term',
  source_reference: null,
  ...overrides,
});

test('curriculum labels normalize punctuation and spacing without synonym guessing', () => {
  assert.equal(normalizeCurriculumLabel('Cultural & Creative Arts'), 'culturalcreativearts');
  assert.equal(normalizeCurriculumLabel('JSS1'), 'jss1');
  assert.equal(normalizeCurriculumLabel('JSS1'), normalizeCurriculumLabel('JSS 1'));
  assert.notEqual(normalizeCurriculumLabel('CRS/IRS'), normalizeCurriculumLabel('Christian Religious Studies'));
});

test('school scope follows the canonical class, not a caller-provided school', () => {
  assert.equal(expectedSchoolCode('Primary 1'), 'primary');
  assert.equal(expectedSchoolCode('JSS1'), 'secondary');
  assert.equal(expectedSchoolCode('SS1'), 'secondary');
});

test('source reference preserves exact official PDF provenance and topic material', () => {
  const value = sourceReferenceFor(document, sourceTopic);
  assert.match(value, /Edition: September 2025/);
  assert.match(value, /Official NERDC TOC page: 1/);
  assert.match(value, /PDF printed page: 2/);
  assert.match(value, /PDF file page index: 3/);
  assert.match(value, new RegExp(document.binary_sha256));
  assert.match(value, /Performance objectives and learning activities/);
});

test('exact unique topic match is eligible only when the existing source is empty', () => {
  const result = classifySourceTopic(sourceTopic, [dbRow()], document);
  assert.equal(result.status, 'ready_to_import');
  assert.equal(result.candidate?.id, 41);
  assert.ok(result.sourceReference?.includes('Oral Comprehension'));
});

test('topic with no exact class, subject and title match is not guessed', () => {
  assert.equal(classifySourceTopic(sourceTopic, [dbRow({ title: 'Listening Comprehension' })], document).status, 'no_exact_database_match');
  assert.equal(classifySourceTopic(sourceTopic, [dbRow({ subject_name: 'CRS/IRS' })], document).status, 'no_exact_database_match');
});

test('duplicate topic rows across terms are held for manual disambiguation', () => {
  const result = classifySourceTopic(sourceTopic, [dbRow(), dbRow({ id: 42, term_label: '2nd Term' })], document);
  assert.equal(result.status, 'ambiguous_multiple_terms_or_duplicate_topics');
});

test('existing non-empty source material is never overwritten', () => {
  const result = classifySourceTopic(sourceTopic, [dbRow({ source_reference: 'Previously reviewed material' })], document);
  assert.equal(result.status, 'existing_source_reference_conflict');
});

test('identical previously imported source is idempotently recognized', () => {
  const existing = sourceReferenceFor(document, sourceTopic);
  const result = classifySourceTopic(sourceTopic, [dbRow({ source_reference: existing })], document);
  assert.equal(result.status, 'already_imported');
});
