import test from 'node:test';
import assert from 'node:assert/strict';
import { SS2_OWNER_ARCHIVE_NERDC_PREVIEW } from '../backend/src/data/nerdcPreviewSS2OwnerArchive.js';

test('SS2 owner archive includes 28 fingerprinted subject TOCs and 548 topics', () => {
  assert.equal(SS2_OWNER_ARCHIVE_NERDC_PREVIEW.length, 28);
  assert.equal(SS2_OWNER_ARCHIVE_NERDC_PREVIEW.reduce((sum, item) => sum + item.topics.length, 0), 548);
  assert.equal(new Set(SS2_OWNER_ARCHIVE_NERDC_PREVIEW.map(item => item.subject_name.toLocaleLowerCase('en'))).size, 28);
  assert.equal(SS2_OWNER_ARCHIVE_NERDC_PREVIEW.some(item => item.subject_name === 'Visual Arts'), false);
  for (const item of SS2_OWNER_ARCHIVE_NERDC_PREVIEW) {
    assert.equal(item.class_name, 'SS2');
    assert.match(item.source_sha256, /^[a-f0-9]{64}$/i);
    assert.equal(item.topic_count, item.topics.length);
    assert.ok(item.topics.every(topic => topic.title.trim() && topic.topic_index > 0));
  }
});
