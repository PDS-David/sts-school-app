import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { SS1_OWNER_ARCHIVE_NERDC_PREVIEW } from '../backend/src/data/nerdcPreviewSS1OwnerArchive.js';

test('SS1 owner archive adds 27 fingerprinted TOC catalogues to the read-only student preview', async () => {
  const fingerprints = await readFile(new URL('../docs/curriculum/secondary/ss1/SS1_OWNER_ARCHIVE_PDF_FINGERPRINTS.csv', import.meta.url), 'utf8');
  const rows = new Map(fingerprints.trim().split(/\r?\n/).slice(1).map(line => {
    const [klass, subject, file, pages, tocPage, bytes, sha256, archiveSha, edition] = line.split(',');
    return [subject, { klass, file, pages, tocPage, bytes, sha256, archiveSha, edition }];
  }));
  assert.equal(SS1_OWNER_ARCHIVE_NERDC_PREVIEW.length, 27);
  const ids = new Set<string>();
  let topics = 0;
  for (const item of SS1_OWNER_ARCHIVE_NERDC_PREVIEW) {
    assert.equal(item.class_name, 'SS1');
    assert.equal(item.edition, 'October 2025');
    assert.ok(!ids.has(item.source_id));
    ids.add(item.source_id);
    const source = rows.get(item.subject_name);
    assert.ok(source, 'missing fingerprint row for ' + item.subject_name);
    assert.equal(source.klass, 'SS1');
    assert.equal(source.sha256, item.source_sha256);
    assert.equal(source.edition, item.edition);
    assert.equal(item.topics.length, item.topic_count);
    item.topics.forEach((topic, index) => {
      assert.equal(topic.topic_index, index + 1);
      assert.ok(topic.title.trim().length > 0);
      assert.ok(/^\d+$/.test(topic.official_page));
      assert.ok(!('term_allocation' in topic));
      assert.ok(!('source_material' in topic));
    });
    topics += item.topics.length;
  }
  assert.equal(topics, 422);
});

test('SS1 owner archive catalogue remains preview-only and is combined with the original three bundles', async () => {
  const route = await readFile(new URL('../backend/src/routes/nerdcPreview.ts', import.meta.url), 'utf8');
  assert.match(route, /SS1_NERDC_PREVIEW, \.\.\.SS1_OWNER_ARCHIVE_NERDC_PREVIEW/);
  assert.match(route, /mode: 'PREVIEW_ONLY'/);
  assert.match(route, /active timetable and assessment sequence remain unchanged/);
});
