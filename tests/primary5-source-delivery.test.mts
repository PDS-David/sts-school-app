import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolvePrimary5SourceDelivery, resolvePrimary5SourceDeliveryAgainstRecords, safePrimary5Topic } from '../backend/src/utils/primary5Delivery.ts';

const primary5 = {
  id: 5001, school_code: 'primary', class_name: 'Primary 5',
  subject_name: 'Basic Science', term_label: '1st Term', order_index: 1,
  title: 'Living Things', source_reference: 'unverified archive extraction',
  summary: 'stale generated lesson', generated_assessment_id: 99,
};

test('Primary 5 archive integrity alone does not establish source-to-topic provenance', () => {
  const result = resolvePrimary5SourceDelivery(primary5);
  assert.equal(result?.kind, 'withheld');
  assert.match(result.reason, /source-to-topic mapping has not been verified/i);
});

test('Primary 5 unverified topics lose cached lesson and assessment references', () => {
  const result = safePrimary5Topic(primary5);
  assert.equal(result.source_reference, null);
  assert.equal(result.summary, null);
  assert.equal(result.generated_assessment_id, null);
  assert.equal(result.primary5_delivery.status, 'withheld');
});

test('Primary 4 topics are not intercepted by the Primary 5 resolver', () => {
  assert.equal(resolvePrimary5SourceDelivery({ ...primary5, class_name: 'Primary 4' }), null);
});

test('a Primary 5 topic without a stable ID remains withheld', () => {
  const result = resolvePrimary5SourceDelivery({ ...primary5, id: undefined });
  assert.equal(result?.kind, 'withheld');
  assert.match(result.reason, /stable database identity/i);
});


test('Primary 5 exact verified source identity is deliverable when every manifest field and hash matches', () => {
  const source = 'NERDC verified source extract for Primary 5 Basic Science: Living Things.';
  const sourceHash = createHash('sha256').update(source, 'utf8').digest('hex');
  const topic = { ...primary5, source_reference: source };
  const result = resolvePrimary5SourceDeliveryAgainstRecords(topic, [{
    id: 5001, subject: 'Basic Science', term: '1st Term', order_index: 1,
    title: 'Living Things', source_sha256: sourceHash, review_flag: 'APPROVED_VERIFIED',
  }]);
  assert.deepEqual(result, {
    kind: 'matched', topicId: 5001, sourceHash,
    reviewRequired: false, reviewFlag: 'APPROVED_VERIFIED',
  });
});

test('Primary 5 rejects a topic whose source bytes do not match an otherwise exact manifest record', () => {
  const approvedSource = 'Verified source bytes for Primary 5 Basic Science.';
  const approvedHash = createHash('sha256').update(approvedSource, 'utf8').digest('hex');
  const result = resolvePrimary5SourceDeliveryAgainstRecords(
    { ...primary5, source_reference: 'changed source bytes' },
    [{
      id: 5001, subject: 'Basic Science', term: '1st Term', order_index: 1,
      title: 'Living Things', source_sha256: approvedHash, review_flag: 'APPROVED_VERIFIED',
    }],
  );
  assert.equal(result?.kind, 'withheld');
  assert.match(result.reason, /fingerprint mismatch/i);
});

test('Primary 5 rejects a topic whose title or subject identity differs from the manifest', () => {
  const source = 'Verified source bytes for Primary 5 Basic Science.';
  const sourceHash = createHash('sha256').update(source, 'utf8').digest('hex');
  const result = resolvePrimary5SourceDeliveryAgainstRecords(
    { ...primary5, title: 'Non-matching topic', source_reference: source },
    [{
      id: 5001, subject: 'Basic Science', term: '1st Term', order_index: 1,
      title: 'Living Things', source_sha256: sourceHash, review_flag: 'APPROVED_VERIFIED',
    }],
  );
  assert.equal(result?.kind, 'withheld');
  assert.match(result.reason, /identity differs/i);
});

// Positive-match fixtures exercise the manifest contract without promoting unverified archive topics.

test('real Primary 5 CCA archive topic is fingerprint-matched and delivered with review gate retained', async () => {
  const source = await readFile(new URL('./fixtures/primary5/cca-arts-and-craft.source.txt', import.meta.url), 'utf8');
  const sourceHash = createHash('sha256').update(source, 'utf8').digest('hex');
  assert.equal(sourceHash, '2f413c419c9e8c3a6b5a77a5360e00de2cfb8ff44ebbc6d3030101da609b2704');
  const topic = {
    id: 144, school_code: 'primary', class_name: 'Primary 5',
    subject_name: 'Cultural & Creative Arts', term_label: '3rd Term',
    order_index: 1, title: 'Arts and craft', source_reference: source,
    summary: null, generated_assessment_id: null,
  };
  const result = resolvePrimary5SourceDelivery(topic);
  assert.deepEqual(result, {
    kind: 'matched', topicId: 144, sourceHash,
    reviewRequired: true, reviewFlag: 'CONTENT_PRESENT',
  });
  const safe = safePrimary5Topic(topic);
  assert.equal(safe.primary5_delivery.status, 'source-match');
  assert.equal(safe.primary5_delivery.review_required, true);
});


test('real Primary 5 candidates without exact original archive matches remain withheld', async () => {
  const candidates = [
    { id: 1, subject: 'Cultural & Creative Arts', term: '1st Term', order_index: 1, title: 'TOPIC: ARTS', hash: '32c056cd4322ed1b6cc0951606b07636af682558b9db1fa59a92817c719820f0', fixture: 'cca-arts-first-term.source.txt' },
    { id: 34, subject: 'Mathematics', term: '1st Term', order_index: 1, title: 'Reading and Writing numbers up to One million in words And figures', hash: '103da4ff12bcce4e227811da981e3583439f231d377a36df9f833baf30a8e2f5', fixture: 'mathematics-reading-numbers-first-term.source.txt' },
  ];
  for (const candidate of candidates) {
    const source = await readFile(new URL(`./fixtures/primary5/${candidate.fixture}`, import.meta.url), 'utf8');
    assert.equal(createHash('sha256').update(source, 'utf8').digest('hex'), candidate.hash);
    const topic = {
      id: candidate.id, school_code: 'primary', class_name: 'Primary 5',
      subject_name: candidate.subject, term_label: candidate.term,
      order_index: candidate.order_index, title: candidate.title,
      source_reference: source, summary: 'stale cached summary', generated_assessment_id: 99,
    };
    assert.deepEqual(resolvePrimary5SourceDelivery(topic), {
      kind: 'withheld', topicId: candidate.id,
      reason: 'Primary 5 source-to-topic mapping has not been verified',
    });
    const safe = safePrimary5Topic(topic);
    assert.equal(safe.primary5_delivery.status, 'withheld');
    assert.equal(safe.summary, null);
    assert.equal(safe.generated_assessment_id, null);
  }
});

const realPrimary5Mappings = [
  { id: 25, subject: 'Computer Studies', term: '1st Term', order_index: 1, title: 'THE COMPUTER SYSTEM', source_sha256: '3cf77fcf12fbac65e4ef950fdcbe19d9fe46ba7e452545ac208cef8888181c3e', fixture: 'computer-studies-computer-system-first-term.source.txt' },
  { id: 68, subject: 'Basic Science', term: '2nd Term', order_index: 1, title: 'DOMESTIC ANIMALS', source_sha256: '9ff068035c61403fea9a05d967143da2318fd4549b04e4f15ab83356607859e7', fixture: 'basic-science-domestic-animals-second-term.source.txt' },
  { id: 73, subject: 'Cultural & Creative Arts', term: '2nd Term', order_index: 1, title: 'Modelling', source_sha256: '06af3c29fd8ac25f11908d819cad44e45c58298728aa15ddf65a3884bddea6a1', fixture: 'cca-modelling-second-term.source.txt' },
  { id: 80, subject: 'Computer Studies', term: '2nd Term', order_index: 1, title: 'Care of the computer', source_sha256: '9df8c375ee78d96103a6b714b135d963e74b3bb1293bb2831d53eb5d1b45884d', fixture: 'computer-studies-care-computer-second-term.source.txt' },
  { id: 170, subject: 'Social Studies', term: '3rd Term', order_index: 1, title: 'HOUSING', source_sha256: '57f0a95b95e2b1e25b3dd1464b8e461bca796db571e4805b75e2d18ea001312c', fixture: 'social-studies-housing-third-term.source.txt' },
] as const;

for (const mapping of realPrimary5Mappings) {
  test(`real Primary 5 ${mapping.subject} / ${mapping.term} topic ${mapping.id} matches its original source fingerprint`, async () => {
    const source = await readFile(new URL(`./fixtures/primary5/${mapping.fixture}`, import.meta.url), 'utf8');
    const sourceHash = createHash('sha256').update(source, 'utf8').digest('hex');
    assert.equal(sourceHash, mapping.source_sha256);
    const topic = {
      id: mapping.id, school_code: 'primary', class_name: 'Primary 5',
      subject_name: mapping.subject, term_label: mapping.term,
      order_index: mapping.order_index, title: mapping.title,
      source_reference: source, summary: 'stale cached summary', generated_assessment_id: 99,
    };
    const result = resolvePrimary5SourceDelivery(topic);
    assert.deepEqual(result, {
      kind: 'matched', topicId: mapping.id, sourceHash,
      reviewRequired: true, reviewFlag: 'CONTENT_PRESENT',
    });
    const safe = safePrimary5Topic(topic);
    assert.equal(safe.primary5_delivery.status, 'source-match');
    assert.equal(safe.primary5_delivery.review_required, true);
    assert.equal(safe.summary, 'stale cached summary');
    assert.equal(safe.generated_assessment_id, 99);
  });
}


test('Primary 5 identity normalization collapses spaces, tabs and line breaks without weakening exact matching', () => {
  const source = 'Verified source bytes for Primary 5 Basic Science.';
  const sourceHash = createHash('sha256').update(source, 'utf8').digest('hex');
  const result = resolvePrimary5SourceDeliveryAgainstRecords({
    ...primary5,
    class_name: 'Primary\\t\\n5',
    subject_name: 'Basic\\tScience',
    term_label: '1st\\nTerm',
    title: 'Living\\t\\nThings',
    source_reference: source,
  }, [{
    id: 5001, subject: 'Basic Science', term: '1st Term', order_index: 1,
    title: 'Living Things', source_sha256: sourceHash, review_flag: 'CONTENT_PRESENT',
  }]);
  assert.equal(result?.kind, 'matched');
});

test('Primary 5 rows missing either required school or class identity fail closed', () => {
  const missingClass = safePrimary5Topic({ ...primary5, class_name: undefined });
  assert.equal(missingClass.primary5_delivery.status, 'withheld');
  assert.equal(missingClass.summary, null);
  const missingSchool = safePrimary5Topic({ ...primary5, school_code: undefined });
  assert.equal(missingSchool.primary5_delivery.status, 'withheld');
  assert.equal(missingSchool.summary, null);
});

test('explicitly non-Primary-5 classes remain outside the Primary 5 delivery gate', () => {
  const topic = { ...primary5, class_name: 'Primary 4' };
  assert.equal(resolvePrimary5SourceDelivery(topic), null);
  assert.equal(safePrimary5Topic(topic).summary, 'stale generated lesson');
});
