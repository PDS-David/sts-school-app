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
