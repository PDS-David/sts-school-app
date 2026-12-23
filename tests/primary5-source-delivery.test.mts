import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolvePrimary5SourceDelivery, safePrimary5Topic } from '../backend/src/utils/primary5Delivery.ts';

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
