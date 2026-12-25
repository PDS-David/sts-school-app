import { readFile } from 'node:fs/promises';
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
  const sourceFiles = [
    '../docs/curriculum/nerdc-source-material/P4_CRS.json',
    '../docs/curriculum/nerdc-source-material/P4_ENGLISH.json',
    '../docs/curriculum/nerdc-source-material/P4_MATHEMATICS.json',
  ];
  const sourceBundles = await Promise.all(sourceFiles.map(async path =>
    JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'))
  ));
  assert.equal(P4_NERDC_PREVIEW.length, 3);
  assert.deepEqual(P4_NERDC_PREVIEW.map(item => item.subject_name).sort(), ['Christian Religious Studies', 'English Studies', 'Mathematics']);
  assert.deepEqual(P4_NERDC_PREVIEW.map(item => item.topics.length).sort((a,b) => a-b), [11,19,22]);
  assert.equal(P4_NERDC_PREVIEW.reduce((sum,item) => sum + item.topics.length, 0), 52);
  for (const item of P4_NERDC_PREVIEW) {
    const source = sourceBundles.find(bundle => bundle.source_id === item.source_id);
    assert.ok(source, 'static preview must correspond to a committed P4 source bundle');
    assert.equal(item.class_name, 'Primary 4');
    assert.equal(item.source_sha256, source.binary_sha256, 'static preview must retain the source PDF fingerprint');
    assert.equal(item.source_title, source.source_title);
    assert.equal(item.source_url, source.source_url);
    assert.equal(item.topics.length, source.topic_count);
    assert.deepEqual(item.topics.map(topic => topic.title), source.topics.map(topic => topic.topic));
    assert.match(item.source_sha256, /^[a-f0-9]{64}$/);
    assert.ok(item.topics.every(topic => topic.title && topic.official_page && topic.learning_outcome));
    assert.ok(item.topics.every(topic => !('source_material' in topic)), 'raw source tables must not be exposed in the preview');
  }
});

test('Primary 4 preview route serves static bundles when unstaged and fills subjects missing from partial staging', async () => {
  const route = await readFile(new URL('../backend/src/routes/nerdcPreview.ts', import.meta.url), 'utf8');
  assert.match(route, /student\.class_name === 'Primary 4'[\s\S]*?P4_NERDC_PREVIEW/);
  assert.match(route, /if \(rows\.length === 0 && staticPackages\.length > 0\)/);
  assert.match(route, /if \(student\.class_name === 'Primary 4' \|\| student\.class_name === 'JSS 1' \|\| student\.class_name === 'JSS1'\)[\s\S]*?subjects\.some/);
  assert.match(route, /mode: 'PREVIEW_ONLY'/);
  assert.match(route, /do not affect lessons, assessments or progress/);
});
