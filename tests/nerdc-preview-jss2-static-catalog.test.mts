import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSS2_NERDC_PREVIEW } from '../backend/src/data/nerdcPreviewJSS2.js';

test('JSS2 preview contains every fingerprinted NERDC subject with a verified contents page', async () => {
  const manifest = await readFile(new URL('../docs/curriculum/jss1-jss2-revised/JSS1_JSS2_CANDIDATE_SOURCE_MANIFEST.csv', import.meta.url), 'utf8');
  const register = await readFile(new URL('../docs/curriculum/jss1-jss2-revised/JSS1_JSS2_SUBJECT_REGISTER.csv', import.meta.url), 'utf8');
  const verification = await readFile(new URL('../docs/curriculum/jss1-jss2-revised/evidence/JSS2_PDF_VERIFICATION.csv', import.meta.url), 'utf8');
  const verificationRows = verification.trim().split(/\r?\n/).slice(1);
  const manifestRows = manifest.trim().split(/\r?\n/).slice(1).map(line => line.split(','));
  const registerRows = register.trim().split(/\r?\n/).slice(1).map(line => line.split(','));
  assert.equal(JSS2_NERDC_PREVIEW.length, 19);
  assert.equal(verificationRows.length, 19, 'all listed JSS2 PDFs must have a verification record');
  assert.equal(JSS2_NERDC_PREVIEW.filter(item => item.source_id.startsWith('JSS2_TRADE_')).length, 6);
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
    const verifiedPdf = verificationRows.find(line => line.includes(item.source_url) && line.includes(item.source_sha256));
    assert.ok(verifiedPdf, 'missing downloaded-PDF fingerprint verification for ' + item.source_id);
    assert.ok(verifiedPdf.includes(',MATCH,'), 'PDF bytes and recorded SHA-256 did not match for ' + item.source_id);
    assert.ok(verifiedPdf.endsWith(',NOT_APPROVED,NOT_ASSESSED'), 'source review and topic approval must remain explicit for ' + item.source_id);
    if (item.source_id.startsWith('JSS2_TRADE_')) assert.equal(manifestRow[11], 'NO', 'trade candidates must not be silently promoted to reviewer-confirmed');
    const registerRow = registerRows.find(row => row[0] === 'JSS2' && row[1] === subjectId);
    assert.ok(registerRow, 'missing subject register row for ' + subjectId);
    assert.equal(registerRow[5], 'SHA256_VERIFIED_TOC_ONLY');
    assert.equal(Number(registerRow[11]), item.topics.length);
    assert.ok(item.topics.every((topic, index) => topic.topic_index === index + 1 && topic.title && topic.theme && topic.official_page));
    assert.ok(item.topics.every(topic => topic.learning_outcome === null && topic.registered_learning_outcome === null), 'TOC-only preview must not invent outcomes');
    assert.ok(item.topics.every(topic => !('source_material' in topic) && !('term_allocation' in topic)));
    totalTopics += item.topics.length;
  }
  assert.equal(totalTopics, 322);
});

test('JSS2 missing-source register distinguishes the one unresolved trade slot from non-listed subject options', async () => {
  const csv = await readFile(new URL('../docs/curriculum/jss1-jss2-revised/MISSING_SOURCE_REGISTER.csv', import.meta.url), 'utf8');
  const rows = csv.trim().split(/\r?\n/).slice(1).map(line => line.split(','));
  const rowFor = (id: string) => rows.find(row => row[0] === 'JSS2' && row[1] === id);
  for (const id of ['TRADE_SOLAR_PV', 'TRADE_FASHION', 'TRADE_LIVESTOCK', 'TRADE_BEAUTY', 'TRADE_HORTICULTURE']) {
    assert.equal(rowFor(id)?.[8], 'CANDIDATE_TOC_EXTRACTED_REVIEW_PENDING', id);
  }
  assert.equal(rowFor('TRADE_HARDWARE_GSM')?.[8], 'CANDIDATE_TOC_EXTRACTED_REVIEW_PENDING', 'owner-supplied PDF resolves the retrieval gap; review remains pending');
  for (const id of ['IGBO', 'FRENCH', 'ARABIC']) {
    assert.equal(rowFor(id)?.[8], 'NOT_LISTED_ON_OFFICIAL_JSS2_SUBJECT_INDEX', id);
  }
  const slotFiveProbe = await readFile(new URL('../docs/curriculum/jss1-jss2-revised/extraction/trades/JSS2_TRADE_5_PROBE.txt', import.meta.url), 'utf8');
  assert.match(slotFiveProbe, /HTTP status: 200/);
  assert.match(slotFiveProbe, /no directly published PDF returned/);
  const supplied = JSS2_NERDC_PREVIEW.find(item => item.source_id === 'JSS2_TRADE_HARDWARE_GSM');
  assert.ok(supplied);
  assert.equal(supplied.topics.length, 15);
  assert.equal(supplied.source_sha256, '9d00c227b3d8cd80c91c337379deff5e5501a9f789199d58b1c298ed7c49da52');
});

test('every JSS2 preview topic is present in its fingerprint-matched source TOC evidence', async () => {
  const tradeSlots: Record<string, number> = {
    JSS2_TRADE_SOLAR_PV: 1,
    JSS2_TRADE_FASHION: 2,
    JSS2_TRADE_LIVESTOCK: 3,
    JSS2_TRADE_BEAUTY: 4,
    JSS2_TRADE_HORTICULTURE: 6,
    JSS2_TRADE_HARDWARE_GSM: 5,
  };
  const words = (value: string) => value.toLowerCase()
    .replace(/[ọ]/g, 'o').replace(/[ẹ]/g, 'e').replace(/[ṣ]/g, 's')
    .normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  for (const item of JSS2_NERDC_PREVIEW) {
    let sourcePath: string;
    if (item.source_id.startsWith('JSS2_TRADE_')) {
      const slot = tradeSlots[item.source_id];
      assert.ok(slot, 'unexpected trade source ' + item.source_id);
      sourcePath = item.source_id === 'JSS2_TRADE_HARDWARE_GSM' ? '../docs/curriculum/jss1-jss2-revised/extraction/trades/JSS2_TRADE_HARDWARE_GSM_SOURCE.txt' : '../docs/curriculum/jss1-jss2-revised/extraction/trades/JSS2_TRADE_' + slot + '_SOURCE.txt';
    } else {
      const subjectId = item.source_id.replace(/^JSS2_/, '');
      sourcePath = '../docs/curriculum/jss1-jss2-revised/extraction/raw-text/JSS2_' + subjectId + '.txt';
    }
    const evidence = await readFile(new URL(sourcePath, import.meta.url), 'utf8');
    const sourceWords = words(evidence);
    for (const topic of item.topics) {
      if (item.source_id === 'JSS2_YORUBA' && topic.title.startsWith('Ìtàkùn')) {
        assert.ok(sourceWords.join('').includes(words(topic.title).join('')), item.source_id + ' missing source topic: ' + topic.title);
        continue;
      }
      let cursor = -1;
      for (const word of words(topic.title)) {
        cursor = sourceWords.indexOf(word, cursor + 1);
        assert.notEqual(cursor, -1, item.source_id + ' missing source topic: ' + topic.title);
      }
    }
  }
});

test('JSS2 preview is class-scoped and remains a separate reference-only catalogue', async () => {
  const route = await readFile(new URL('../backend/src/routes/nerdcPreview.ts', import.meta.url), 'utf8');
  assert.match(route, /student\.class_name === 'JSS 2' \|\| student\.class_name === 'JSS2'[\s\S]*?JSS2_NERDC_PREVIEW/);
  assert.match(route, /student\.class_name === 'JSS 2' \|\| student\.class_name === 'JSS2'\)/);
  assert.match(route, /mode: 'PREVIEW_ONLY'/);
  assert.match(route, /active timetable and assessment sequence remain unchanged/);
});
