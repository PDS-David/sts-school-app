import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSS1_NERDC_PREVIEW } from '../backend/src/data/nerdcPreviewJSS1.js';

const sourcePaths = [
  '../docs/curriculum/nerdc-source-material/JSS1_ENGLISH.json',
  '../docs/curriculum/jss1-jss2-revised/extraction/JSS1_MATHEMATICS_SOURCE_MATERIAL.json',
  '../docs/curriculum/nerdc-source-material/JSS1_PHE.json',
  '../docs/curriculum/nerdc-source-material/JSS1_CRS.json',
  '../docs/curriculum/nerdc-source-material/JSS1_SOCIAL_CITIZENSHIP.json',
];

test('JSS1 NERDC preview exposes five fingerprinted reference catalogues and 104 source topics', async () => {
  assert.equal(JSS1_NERDC_PREVIEW.length, 5);
  assert.equal(JSS1_NERDC_PREVIEW.reduce((sum, item) => sum + item.topics.length, 0), 104);
  assert.deepEqual(JSS1_NERDC_PREVIEW.map(item => item.topics.length).sort((a,b)=>a-b), [16,17,18,24,29]);
  assert.ok(JSS1_NERDC_PREVIEW.every(item => item.class_name === 'JSS 1'));
  assert.equal(new Set(JSS1_NERDC_PREVIEW.map(item => item.source_id)).size, 5);
  for (let i=0;i<sourcePaths.length;i++) {
    const source = JSON.parse(await readFile(new URL(sourcePaths[i], import.meta.url), 'utf8'));
    const preview = JSS1_NERDC_PREVIEW.find(item => item.source_id === source.source_id);
    assert.ok(preview, source.source_id);
    assert.equal(preview.source_sha256, source.binary_sha256);
    assert.equal(preview.source_title, source.source_title);
    assert.equal(preview.topics.length, source.topic_count);
    assert.deepEqual(preview.topics.map(topic => topic.title), source.topics.map(topic => topic.topic));
    assert.ok(preview.topics.every(topic => topic.learning_outcome && topic.official_page));
    assert.ok(preview.topics.every(topic => !('source_material' in topic)));
    assert.ok(preview.topics.every(topic => !('term_allocation' in topic)));
  }
});

test('JSS1 preview is returned for an unstaged class and fills subjects absent from partial staging', async () => {
  const route = await readFile(new URL('../backend/src/routes/nerdcPreview.ts', import.meta.url), 'utf8');
  assert.match(route, /student\.class_name === 'JSS 1' \|\| student\.class_name === 'JSS1'[\s\S]*?JSS1_NERDC_PREVIEW/);
  assert.match(route, /if \(rows\.length === 0 && uniqueStaticPackages\.length > 0\)/);
  assert.match(route, /student\.class_name === 'Primary 4' \|\| student\.class_name === 'JSS 1' \|\| student\.class_name === 'JSS1'/);
  assert.match(route, /mode: 'PREVIEW_ONLY'/);
  assert.match(route, /do not activate packages or assign terms/);
});
