import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const jss2 = path.join(root, 'docs/curriculum/secondary/jss2');
const sourceDir = path.join(root, 'docs/curriculum/nerdc-source-material');

function parseCsv(input: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let quoted = false;
  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    if (quoted) {
      if (char === '"' && input[index + 1] === '"') {
        value += '"';
        index += 1;
      } else if (char === '"') quoted = false;
      else value += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(value); value = '';
    } else if (char === '\n') {
      row.push(value.replace(/\r$/, '')); rows.push(row); row = []; value = '';
    } else value += char;
  }
  if (value.length || row.length) {
    row.push(value.replace(/\r$/, '')); rows.push(row);
  }
  const headers = rows.shift() ?? [];
  return rows.filter(item => item.some(cell => cell.length)).map(item =>
    Object.fromEntries(headers.map((header, index) => [header, item[index] ?? ''])),
  );
}

const english = parseCsv(readFileSync(path.join(jss2, 'NERDC_JSS2_ENGLISH_STUDIES_TOC.csv'), 'utf8'));
const history = parseCsv(readFileSync(path.join(jss2, 'NERDC_JSS2_NIGERIAN_HISTORY_TOC.csv'), 'utf8'));
const fingerprints = parseCsv(readFileSync(path.join(root, 'docs/curriculum/NERDC_OFFICIAL_PDF_FINGERPRINTS.csv'), 'utf8'));
const historyBundle = JSON.parse(readFileSync(path.join(sourceDir, 'JSS2_NIGERIAN_HISTORY.json'), 'utf8'));
const ownerUploads = parseCsv(readFileSync(path.join(jss2, 'JSS2_NERDC_OWNER_UPLOAD_RECONCILIATION.csv'), 'utf8'));

test('JSS 2 English Studies TOC preserves all 20 source topics and outcomes', () => {
  assert.equal(english.length, 20);
  assert.deepEqual(english.map(row => Number(row.official_page)), Array.from({ length: 20 }, (_, index) => index + 1));
  assert.ok(english.every(row => row.class === 'JSS2' && row.subject === 'English Studies'));
  assert.ok(english.every(row => row.learning_outcome.trim().length > 0));
  assert.ok(english.every(row => row.extraction_status === 'TOC_VERIFIED' && row.outcome_status === 'TOPIC_OUTCOME_VERIFIED'));
  assert.ok(english.every(row => row.term_allocation === 'NOT_SPECIFIED'));
  const page18 = english.find(row => Number(row.official_page) === 18);
  assert.ok(page18);
  assert.equal(page18.topic, 'Reading and Appreciation of short plays');
  const source = fingerprints.find(row => row.source_id === 'JSS2_ENGLISH');
  assert.ok(source);
  assert.equal(source.sha256, english[0].binary_sha256);
  assert.equal(source.bytes, '1495911');
  assert.equal(source.source_url, english[0].source_url);
  const builder = readFileSync(path.join(root, 'scripts/build-nerdc-topic-source-material.mjs'), 'utf8');
  assert.match(builder, /JSS2_ENGLISH/);
  assert.match(builder, /officialPage === ['"]18['"]/);
  assert.match(builder, /Reading and Appreciating class-appropriate plays/);
});

test('JSS 2 Nigerian History bundle matches its seven-row TOC, order, outcomes, and PDF hash', () => {
  assert.equal(history.length, 7);
  assert.equal(historyBundle.source_id, 'JSS2_NIGERIAN_HISTORY');
  assert.equal(historyBundle.class, 'JSS2');
  assert.equal(historyBundle.subject, 'Nigerian History');
  assert.equal(historyBundle.edition, 'September 2025');
  assert.equal(historyBundle.topics.length, 7);
  assert.equal(historyBundle.binary_sha256, history[0].binary_sha256);
  const source = fingerprints.find(row => row.source_id === 'JSS2_NIGERIAN_HISTORY');
  assert.ok(source);
  assert.equal(source.sha256, historyBundle.binary_sha256);
  assert.equal(source.bytes, '790589');
  for (let index = 0; index < history.length; index += 1) {
    const toc = history[index];
    const bundle = historyBundle.topics[index];
    assert.equal(bundle.topic, toc.topic);
    assert.equal(bundle.official_page, toc.official_page);
    assert.equal(bundle.registered_learning_outcome.trim().toLocaleLowerCase('en'), toc.learning_outcome.trim().toLocaleLowerCase('en'));
    assert.equal(bundle.pdf_learning_outcome.trim().toLocaleLowerCase('en'), toc.learning_outcome.trim().toLocaleLowerCase('en'));
    assert.ok(bundle.source_material.trim().length > 0, toc.topic);
  }
});

test('English Studies source bundle is either generated and verified or explicitly held as a build gap', () => {
  const bundlePath = path.join(sourceDir, 'JSS2_ENGLISH.json');
  if (existsSync(bundlePath)) {
    const bundle = JSON.parse(readFileSync(bundlePath, 'utf8'));
    assert.equal(bundle.source_id, 'JSS2_ENGLISH');
    assert.equal(bundle.topic_count, 20);
    assert.equal(bundle.topics.length, 20);
    assert.equal(bundle.binary_sha256, fingerprints.find(row => row.source_id === 'JSS2_ENGLISH')?.sha256);
    assert.ok(bundle.topics.every(topic => topic.source_material.trim().length > 500));
  } else {
    const report = readFileSync(path.join(jss2, 'JSS2_NERDC_OWNER_UPLOAD_RECONCILIATION.md'), 'utf8');
    assert.match(report, /JSS2_ENGLISH_STUDIES\.json/);
    assert.match(report, /extraction\/build gap/);
  }
});

test('owner-uploaded revised NERDC PDFs retain fingerprint and approval boundaries', () => {
  assert.equal(ownerUploads.length, 18);
  assert.ok(ownerUploads.every(row => row.class_on_cover === 'JSS 2'));
  assert.ok(ownerUploads.every(row => row.edition_on_cover === 'September 2025'));
  assert.ok(ownerUploads.every(row => /^[a-f0-9]{64}$/.test(row.sha256)));
  assert.equal(ownerUploads.filter(row => row.prior_candidate_fingerprint_match === 'YES').length, 17);
  assert.equal(ownerUploads.filter(row => row.official_fingerprint_manifest_match === 'YES').length, 1);
  assert.ok(ownerUploads.every(row => row.approval_status === 'NO'));
  const tradeFive = ownerUploads.find(row => row.subject_on_cover === 'Computer Hardware and GSM Repairs');
  assert.ok(tradeFive);
  assert.equal(tradeFive.prior_lmis_candidate_url, '');
  assert.equal(tradeFive.bundle_status, 'OWNER_SUPPLIED_UNLISTED_PDF_NOT_APPROVED');
  const historyPdf = ownerUploads.find(row => row.subject_on_cover === 'Nigerian History');
  assert.ok(historyPdf);
  assert.equal(historyPdf.bundle_status, 'SOURCE_BUNDLE_PRESENT_NOT_RELEASED');
});
