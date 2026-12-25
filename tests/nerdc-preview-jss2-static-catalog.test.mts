import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSS2_NERDC_PREVIEW } from '../backend/src/data/nerdcPreviewJSS2.js';

test('JSS2 NERDC preview exposes only the seven fingerprinted Nigerian History topics', async () => {
  const source = JSON.parse(await readFile(new URL('../docs/curriculum/nerdc-source-material/JSS2_NIGERIAN_HISTORY.json', import.meta.url), 'utf8'));
  assert.equal(JSS2_NERDC_PREVIEW.length, 1);
  const preview = JSS2_NERDC_PREVIEW[0];
  assert.equal(preview.class_name, 'JSS 2');
  assert.equal(preview.subject_name, 'Nigerian History');
  assert.equal(preview.source_id, source.source_id);
  assert.equal(preview.source_sha256, source.binary_sha256);
  assert.equal(preview.source_title, source.source_title);
  assert.equal(preview.topics.length, source.topic_count);
  assert.deepEqual(preview.topics.map(topic => topic.title), source.topics.map(topic => topic.topic));
  assert.deepEqual(preview.topics.map(topic => topic.learning_outcome), source.topics.map(topic => topic.pdf_learning_outcome));
  assert.ok(preview.topics.every(topic => topic.official_page));
  assert.ok(preview.topics.every(topic => !('source_material' in topic)));
  assert.ok(preview.topics.every(topic => !('term_allocation' in topic)));
});

test('JSS2 preview is class-scoped and remains a separate reference-only catalogue', async () => {
  const route = await readFile(new URL('../backend/src/routes/nerdcPreview.ts', import.meta.url), 'utf8');
  assert.match(route, /student\.class_name === 'JSS 2' \|\| student\.class_name === 'JSS2'[\s\S]*?JSS2_NERDC_PREVIEW/);
  assert.match(route, /student\.class_name === 'JSS 2' \|\| student\.class_name === 'JSS2'\)/);
  assert.match(route, /mode: 'PREVIEW_ONLY'/);
  assert.match(route, /not the active school curriculum/);
});
