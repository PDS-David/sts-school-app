import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

function parseCsv(src) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '"' && src[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; }
    else if (c === '"' && f === '') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); if (row.some(Boolean)) rows.push(row); row = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  const [h, ...d] = rows; return d.map(r => Object.fromEntries(h.map((k, i) => [k, r[i] ?? ''])));
}
const B = 'docs/curriculum/primary1-6/';
const load = p => parseCsv(readFileSync(p, 'utf8'));
const slots = load(B + 'NERDC_PRIMARY1_6_SOURCE_STATUS.csv');
const found = load(B + 'NERDC_PRIMARY1_6_DISCOVERED_SOURCES.csv');
const report = load(B + 'NERDC_PRIMARY1_6_COVERAGE_REPORT.csv');
const fingerprints = load('docs/curriculum/NERDC_OFFICIAL_PDF_FINGERPRINTS.csv');
const CLASSES = ['Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6'];

test('every Primary class is represented in the coverage report', () => {
  for (const c of CLASSES) assert.ok(report.some(r => r.class === c), `${c} missing`);
});

test('every approved subject slot is accounted for exactly once', () => {
  assert.equal(report.length, slots.length);
  const k = r => [r.class, r.nerdc_subject_as_listed, r.choice_option].join('|');
  assert.deepEqual(report.map(k).sort(), slots.map(k).sort());
  assert.equal(new Set(report.map(k)).size, report.length, 'duplicate slot');
});

test('required Primary 1-3 and 4-6 core subjects exist for each class', () => {
  const need = ['English Studies', 'Mathematics', 'Nigerian Languages', 'Physical & Health Education', 'Nigerian History', 'Social and Citizenship Studies'];
  for (const c of CLASSES) for (const s of need) assert.ok(report.some(r => r.class === c && r.nerdc_subject_as_listed.startsWith(s.split(' (')[0])), `${c} lacks ${s}`);
  for (const c of ['Primary 4', 'Primary 5', 'Primary 6']) for (const s of ['Basic Digital Literacy', 'Pre-vocational studies']) assert.ok(report.some(r => r.class === c && r.nerdc_subject_as_listed === s), `${c} lacks ${s}`);
});

test('term allocation is never invented', () => {
  for (const r of report) assert.equal(r.term_allocation, 'NOT_SPECIFIED_BY_SOURCE');
});

test('discovered sources have traceable provenance and are cover-verified', () => {
  assert.ok(found.length > 0);
  const seen = new Set(), shas = new Set();
  for (const d of found) {
    assert.match(d.sha256, /^[0-9a-f]{64}$/, `${d.class} slot ${d.slot_number} sha`);
    assert.ok(Number(d.bytes) > 100000, 'size');
    assert.match(d.source_url, /^https:\/\/lmis\.nerdcportals\.com\.ng\/pry_\d\/necurrdc\/\d+\.pdf$/);
    assert.equal(d.cover_status, 'COVER_VERIFIED');
    assert.equal(d.class_on_cover, d.class, 'class printed on cover must equal class in URL');
    assert.ok(d.subject_on_cover);
    const key = d.class + '|' + d.subject_on_cover; assert.ok(!seen.has(key), `duplicate ${key}`); seen.add(key);
    assert.ok(!shas.has(d.sha256), `identical binary under two slots: ${key}`); shas.add(d.sha256);
  }
});

test('existing verified fingerprints agree with the discovery run', () => {
  for (const f of fingerprints.filter(f => /^Primary/.test(f.class))) {
    const d = found.find(x => x.source_url === f.source_url);
    assert.ok(d, `${f.source_id} not rediscovered`);
    assert.equal(d.sha256, f.sha256, `${f.source_id} hash changed`);
    assert.equal(d.bytes, f.bytes);
  }
});

test('missing sources are reported honestly and never filled', () => {
  for (const r of report) {
    if (r.source_discovered === 'NO') {
      assert.equal(r.fingerprint_verified, 'NO'); assert.equal(r.sha256, ''); assert.equal(r.source_url, '');
      assert.ok(r.gap_reason.length > 20, 'gap needs a reason');
    } else assert.match(r.sha256, /^[0-9a-f]{64}$/);
  }
  const missing = report.filter(r => r.source_discovered === 'NO');
  assert.ok(missing.length > 0 || report.every(r => r.fingerprint_verified === 'YES'));
});

test('nothing is marked approved or student-verified without evidence', () => {
  for (const r of report) {
    assert.equal(r.topics_reviewed_approved, 'NO');
    for (const col of ['lesson_generation_path_verified', 'assessments_verified', 'student_access_verified']) assert.equal(r[col], 'NOT_VERIFIED');
    if (r.fingerprint_verified === 'NO') assert.equal(r.topics_extracted_existing_register, '0');
  }
});

test('existing topic counts are preserved from the prior register', () => {
  for (const s of slots.filter(s => Number(s.verified_topic_count) > 0)) {
    const r = report.find(x => x.class === s.class && x.nerdc_subject_as_listed === s.nerdc_subject_as_listed && x.choice_option === s.choice_option);
    assert.equal(r.topics_extracted_existing_register, s.verified_topic_count);
  }
});

test('the four partial-source leads are fingerprint-verified but not approved', () => {
  const leads = [['Primary 1', 'Cultural & Creative Arts (CCA)'], ['Primary 4', 'English Studies'], ['Primary 4', 'Basic Digital Literacy'], ['Primary 4', 'CRS (For Christian Pupils Only)']];
  for (const [c, s] of leads) {
    const r = report.find(x => x.class === c && x.nerdc_subject_as_listed === s);
    assert.equal(r.fingerprint_verified, 'YES'); assert.equal(r.topics_reviewed_approved, 'NO');
  }
});
