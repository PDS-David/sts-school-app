import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../docs/curriculum/nerdc-source-material/', import.meta.url);
const expected = [
  { id: 'P1_CCA', count: 16, cls: 'Primary 1', subject: 'Cultural & Creative Arts' },
  { id: 'P4_CRS', count: 11, cls: 'Primary 4', subject: 'Christian Religious Studies' },
  { id: 'JSS1_PHE', count: 18, cls: 'JSS1', subject: 'Physical & Health Education' },
  { id: 'JSS1_ENGLISH', count: 17, cls: 'JSS1', subject: 'English Studies' },
  { id: 'JSS1_SOCIAL_CITIZENSHIP', count: 29, cls: 'JSS1', subject: 'Social and Citizenship Studies' },
  { id: 'JSS2_NIGERIAN_HISTORY', count: 7, cls: 'JSS2', subject: 'Nigerian History' },
  { id: 'SS1_BIOLOGY', count: 20, cls: 'SS1', subject: 'Biology' },
];
const normalize = value => value.normalize('NFKC').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();

function containsTopicTitle(block, topic) {
  const ignored = new Set(['a', 'an', 'and', 'are', 'as', 'at', 'by', 'for', 'from', 'in', 'into', 'of', 'on', 'or', 'the', 'to', 'with']);
  const wanted = normalize(topic).split(' ').filter(word => !ignored.has(word));
  const available = normalize(block).split(' ');
  let cursor = 0;
  for (const word of wanted) {
    const found = available.indexOf(word, cursor);
    if (found < 0) return false;
    cursor = found + 1;
  }
  return wanted.length > 0;
}

test('NERDC source material audit records seven source PDFs and 118 topic blocks', () => {
  const audit = JSON.parse(readFileSync(new URL('NERDC_TOPIC_SOURCE_MATERIAL_AUDIT.json', root), 'utf8'));
  assert.equal(audit.schema_version, 'nerdc-topic-source-material-audit-v1');
  assert.equal(audit.source_count, 7);
  assert.equal(audit.topic_count, 118);
  assert.equal(audit.sources.length, 7);
});

for (const source of expected) {
  test(`${source.id} source material is correctly tied to its NERDC topics and binary hash`, () => {
    const doc = JSON.parse(readFileSync(new URL(`${source.id}.json`, root), 'utf8'));
    assert.equal(doc.schema_version, 'nerdc-topic-source-material-v1');
    assert.equal(doc.source_id, source.id);
    assert.equal(doc.class, source.cls);
    assert.equal(doc.subject, source.subject);
    assert.equal(doc.topic_count, source.count);
    assert.match(doc.binary_sha256, /^[a-f0-9]{64}$/);
    assert.match(doc.source_url, /^https:\/\/lmis\.nerdcportals\.com\.ng\//);
    assert.equal(doc.topics.length, source.count);
    for (const topic of doc.topics) {
      assert(topic.topic.length > 0);
      assert(topic.pdf_learning_outcome.length > 0);
      assert(topic.source_material.length > 500);
      assert(containsTopicTitle(topic.source_material, topic.topic));
      assert.equal(topic.class, source.cls);
      assert.equal(topic.subject, source.subject);
    }
  });
}
