import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSS2_NERDC_PREVIEW } from '../backend/src/data/nerdcPreviewJSS2.js';

test('JSS2 preview contains every fingerprinted NERDC subject with a verified contents page', async () => {
  const manifest = await readFile(new URL('../docs/curriculum/jss1-jss2-revised/JSS1_JSS2_CANDIDATE_SOURCE_MANIFEST.csv', import.meta.url), 'utf8');
  const register = await readFile(new URL('../docs/curriculum/jss1-jss2-revised/JSS1_JSS2_SUBJECT_REGISTER.csv', import.meta.url), 'utf8');
  const manifestRows = manifest.trim().split(/\r?\n/).slice(1).map(line => line.split(','));
  const registerRows = register.trim().split(/\r?\n/).slice(1).map(line => line.split(','));
  assert.equal(JSS2_NERDC_PREVIEW.length, 18);
  assert.equal(JSS2_NERDC_PREVIEW.filter(item => item.source_id.startsWith('JSS2_TRADE_')).length, 5);
  const ids = new Set();
  let totalTopics = 0;
  for (const item of JSS2_NERDC_PREVIEW) {
    assert.equal(item.class_name, 'JSS 2');
    assert.equal(item.edition, 'September 2025');
    assert.ok(item.topics.length > 0, item.subject_name + ' has no TOC topics');
    assert.ok(!ids.has(item.source_id), 'duplicate source id ' + item.source_id);
    ids.add(item.source_id);
    const subjectId = item.source_id.replace(/^JSS2_/, '');
    const manifestRow = manifestRows.find(row => row[0] === 'JSS2' && row[1] === subjectId);
    assert.ok(manifestRow, 'missing source manifest row for ' + subjectId);
    assert.equal(item.source_url, manifestRow[2]);
    assert.equal(item.source_sha256, manifestRow[4]);
    const registerRow = registerRows.find(row => row[0] === 'JSS2' && row[1] === subjectId);
    assert.ok(registerRow, 'missing subject register row for ' + subjectId);
    assert.equal(registerRow[5], 'SHA256_VERIFIED_TOC_ONLY');
    assert.equal(Number(registerRow[11]), item.topics.length);
    assert.ok(item.topics.every((topic, index) => topic.topic_index === index + 1 && topic.title && topic.theme && topic.official_page));
    assert.ok(item.topics.every(topic => topic.learning_outcome === null && topic.registered_learning_outcome === null), 'TOC-only preview must not invent outcomes');
    assert.ok(item.topics.every(topic => !('source_material' in topic) && !('term_allocation' in topic)));
    totalTopics += item.topics.length;
  }
  assert.equal(totalTopics, 307);
});

test('JSS2 preview is class-scoped and remains a separate reference-only catalogue', async () => {
  const route = await readFile(new URL('../backend/src/routes/nerdcPreview.ts', import.meta.url), 'utf8');
  assert.match(route, /student\.class_name === 'JSS 2' \|\| student\.class_name === 'JSS2'[\s\S]*?JSS2_NERDC_PREVIEW/);
  assert.match(route, /student\.class_name === 'JSS 2' \|\| student\.class_name === 'JSS2'\)/);
  assert.match(route, /mode: 'PREVIEW_ONLY'/);
  assert.match(route, /not the active school curriculum/);
});
