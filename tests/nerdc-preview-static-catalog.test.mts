import test from 'node:test';
import assert from 'node:assert/strict';
import { P2_NERDC_PREVIEW_A } from '../backend/src/data/nerdcPreviewP2A.js';
import { P2_NERDC_PREVIEW_B } from '../backend/src/data/nerdcPreviewP2B.js';

const packages = [...P2_NERDC_PREVIEW_A, ...P2_NERDC_PREVIEW_B];

test('P2 NERDC preview bundles expose all 11 verified sources and 165 topics without term allocation', () => {
  assert.equal(packages.length, 11);
  assert.equal(packages.reduce((sum, item) => sum + item.topics.length, 0), 165);
  assert.ok(packages.every(item => item.class_name === 'Primary 2'));
  assert.equal(new Set(packages.map(item => item.source_id)).size, 11);
  for (const item of packages) {
    assert.match(item.source_sha256, /^[a-f0-9]{64}$/);
    assert.ok(item.topics.every(topic => topic.title && topic.official_page && topic.learning_outcome));
    assert.ok(item.topics.every(topic => !('term_allocation' in topic)));
  }
});


test('Primary 4 static NERDC preview has three fingerprinted read-only catalogues', async () => {
  const { P4_NERDC_PREVIEW } = await import('../backend/src/data/nerdcPreviewP4.js');
  assert.equal(P4_NERDC_PREVIEW.length, 3);
  assert.deepEqual(P4_NERDC_PREVIEW.map(item => item.subject_name).sort(), ['Christian Religious Studies', 'English Studies', 'Mathematics']);
  assert.deepEqual(P4_NERDC_PREVIEW.map(item => item.topics.length).sort((a,b) => a-b), [11,19,22]);
  assert.equal(P4_NERDC_PREVIEW.reduce((sum,item) => sum + item.topics.length, 0), 52);
  for (const item of P4_NERDC_PREVIEW) {
    assert.equal(item.class_name, 'Primary 4');
    assert.match(item.source_sha256, /^[a-f0-9]{64}$/);
    assert.ok(item.source_url);
    assert.ok(item.topics.every(topic => topic.title && topic.official_page && topic.learning_outcome));
    assert.ok(item.topics.every(topic => !('source_material' in topic)), 'raw source tables must not be exposed in the preview');
  }
});
