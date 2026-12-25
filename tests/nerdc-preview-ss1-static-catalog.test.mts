import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { SS1_NERDC_PREVIEW } from '../backend/src/data/nerdcPreviewSS1.js';

test('SS1 read-only preview exposes every topic from the three fingerprint-verified official source bundles', async () => {
  const fingerprints = await readFile(new URL('../docs/curriculum/NERDC_OFFICIAL_PDF_FINGERPRINTS.csv', import.meta.url), 'utf8');
  const fingerprintRows = fingerprints.trim().split(/\\r?\\n/).slice(1).map(line => line.split(','));
  const sourcePaths = {
    SS1_ENGLISH: '../docs/curriculum/nerdc-source-material/SS1_ENGLISH.json',
    SS1_BIOLOGY: '../docs/curriculum/nerdc-source-material/SS1_BIOLOGY.json',
    SS1_DIGITAL_TECHNOLOGIES: '../docs/curriculum/nerdc-source-material/SS1_DIGITAL_TECHNOLOGIES.json',
  } as const;
  assert.equal(SS1_NERDC_PREVIEW.length, 3);
  const ids = new Set<string>();
  let total = 0;
  for (const item of SS1_NERDC_PREVIEW) {
    assert.equal(item.class_name, 'SS1');
    assert.equal(item.edition, 'October 2025');
    assert.ok(!ids.has(item.source_id), 'duplicate SS1 source id ' + item.source_id);
    ids.add(item.source_id);
    const path = sourcePaths[item.source_id as keyof typeof sourcePaths];
    assert.ok(path, 'unexpected SS1 source id ' + item.source_id);
    const source = JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
    assert.equal(item.subject_name, source.subject);
    assert.equal(item.source_title, source.source_title);
    assert.equal(item.source_url, source.source_url);
    assert.equal(item.source_sha256, source.binary_sha256);
    const fingerprint = fingerprintRows.find(row => row[0] === item.source_id);
    assert.ok(fingerprint, 'missing official PDF fingerprint record for ' + item.source_id);
    assert.equal(item.source_url, fingerprint[3]);
    assert.equal(item.source_sha256, fingerprint[5]);
    assert.equal(item.topics.length, source.topic_count);
    for (const [index, topic] of item.topics.entries()) {
      const original = source.topics[index];
      assert.equal(topic.topic_index, index + 1);
      assert.equal(topic.title, original.topic);
      assert.equal(topic.theme, original.theme);
      assert.equal(topic.official_page, String(original.official_page));
      assert.equal(topic.learning_outcome, original.pdf_learning_outcome ?? null);
      assert.equal(topic.registered_learning_outcome, original.registered_learning_outcome ?? null);
      assert.ok(!('source_material' in topic));
      assert.ok(!('term_allocation' in topic));
    }
    total += item.topics.length;
  }
  assert.equal(total, 77);
  assert.deepEqual([...ids].sort(), ['SS1_BIOLOGY','SS1_DIGITAL_TECHNOLOGIES','SS1_ENGLISH'].sort());
});

test('SS1 catalogue stays a class-scoped reference-only feature', async () => {
  const route = await readFile(new URL('../backend/src/routes/nerdcPreview.ts', import.meta.url), 'utf8');
  assert.match(route, /student\.class_name === 'SS1' \|\| student\.class_name === 'SS 1'[\s\S]*?SS1_NERDC_PREVIEW/);
  assert.match(route, /student\.class_name === 'SS1' \|\| student\.class_name === 'SS 1'\)/);
  assert.match(route, /mode: 'PREVIEW_ONLY'/);
  assert.match(route, /not the active school curriculum/);
});
