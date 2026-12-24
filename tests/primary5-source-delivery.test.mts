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
