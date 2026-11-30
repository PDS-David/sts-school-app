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
const A = B + 'p3-p6-archive/';
const load = p => parseCsv(readFileSync(p, 'utf8'));
const slots = load(B + 'NERDC_PRIMARY1_6_SOURCE_STATUS.csv').filter(s => ['Primary 3', 'Primary 6'].includes(s.class));
const ident = load(A + 'P3_P6_ARCHIVE_DOCUMENT_IDENTITY.csv');
const topics = load(A + 'P3_P6_ARCHIVE_TOPICS.csv');
const cross = load(A + 'P3_P6_NERDC_SLOT_ARCHIVE_CROSSWALK.csv');
const coverage = load(B + 'NERDC_PRIMARY1_6_COVERAGE_REPORT.csv');
const inventory = JSON.parse(readFileSync(B + 'PRIMARY1_6_SOURCE_INVENTORY.json', 'utf8'));

test('every Primary 3 and Primary 6 catalogue slot appears exactly once in the archive crosswalk', () => {
  assert.ok(slots.length >= 29, 'P3+P6 slots disappeared from the register');
  const k = r => [r.class, r.nerdc_subject_as_listed, r.choice_option].join('|');
  assert.deepEqual(cross.map(k).sort(), slots.map(k).sort());
  assert.equal(new Set(cross.map(k)).size, cross.length);
});

test('optional subjects stay explicit and are never promoted to required', () => {
  for (const r of cross.filter(r => /optional/i.test(r.nerdc_subject_as_listed))) {
    assert.equal(r.offering_status, 'OPTIONAL');
    assert.equal(r.status, 'NO_SOURCE_AVAILABLE_NERDC_PDF_REQUIRED');
  }
  assert.ok(cross.some(r => r.class === 'Primary 6' && /^French/.test(r.nerdc_subject_as_listed)));
  assert.ok(cross.some(r => /^Arabic/.test(r.nerdc_subject_as_listed) && r.class === 'Primary 3'));
});

test('archive documents are never recorded as NERDC-verified or approved', () => {
  for (const r of cross) assert.equal(r.nerdc_source_verified, 'NO');
  for (const d of ident) { assert.equal(d.provenance, 'SCHOOL_SUPPLIED_LEGACY_ENOTE_NOT_NERDC_PUBLISHED'); assert.equal(d.review_status, 'UNREVIEWED'); }
  for (const t of topics) { assert.equal(t.review_status, 'UNREVIEWED'); assert.equal(t.nerdc_slot_mapping, 'NOT_MAPPED'); }
});

test('slots with no legacy counterpart are never filled by substitution', () => {
  for (const s of ['Nigerian Languages', 'CRS', 'IS (For Muslim', 'Nigerian History']) {
    for (const r of cross.filter(r => r.nerdc_subject_as_listed.startsWith(s))) {
      assert.equal(r.archive_documents_usable, '0'); assert.equal(r.legacy_subject_candidates, '');
    }
  }
});

test('the NERDC coverage report still shows Primary 3 and 6 as undiscovered (archives do not change that)', () => {
  for (const r of coverage.filter(r => ['Primary 3', 'Primary 6'].includes(r.class))) {
    assert.equal(r.source_discovered, 'NO'); assert.equal(r.fingerprint_verified, 'NO'); assert.equal(r.sha256, '');
  }
});

test('each document is identified by hash, with no duplicate hash within a class', () => {
  const seen = new Set();
  for (const d of ident) {
    assert.match(d.sha256, /^[0-9a-f]{64}$/); assert.match(d.normalized_text_sha256, /^[0-9a-f]{64}$/);
    const k = d.class + d.sha256; assert.ok(!seen.has(k), 'duplicate ' + k); seen.add(k);
    assert.ok(Number(d.path_count) >= 1);
  }
  assert.equal(ident.filter(d => d.class === 'Primary 3').length, 27);
  assert.equal(ident.filter(d => d.class === 'Primary 6').length, 29);
});

test('known identity defects are detected and flagged', () => {
  const home = ident.find(d => d.sha256.startsWith('6a5c128f'));
  assert.match(home.identity_flags, /CLASS_TEXT_MISMATCH:Primary 4/); assert.match(home.identity_flags, /TERM_TEXT_3_VS_FOLDER_2/);
  const bt = ident.filter(d => d.class === 'Primary 6' && d.subject_from_filename === 'Basic Technology' && d.folder_term !== '1');
  assert.equal(bt.length, 2);
  for (const d of bt) assert.match(d.identity_flags, /TEXT_IDENTICAL_TO:Primary 6/);
});

test('class-mismatched documents are never counted toward a slot', () => {
  const bad = ident.filter(d => /CLASS_TEXT_MISMATCH/.test(d.identity_flags));
  assert.ok(bad.length >= 1);
  const mappedSubjects = new Set(cross.filter(r => r.class === 'Primary 3').flatMap(r => r.legacy_subject_candidates.split('+')));
  // the misfiled Primary Four Home Economics note sits in a subject Primary 3 does not map at all
  for (const d of bad.filter(d => d.class === 'Primary 3')) assert.ok(!mappedSubjects.has(d.subject_from_filename));
  const pv = cross.find(r => r.class === 'Primary 6' && r.nerdc_subject_as_listed === 'Pre-vocational studies');
  assert.equal(pv.archive_terms_present, '13');
});

test('topic rows trace to a registered document and keep source order', () => {
  const byDoc = new Map(ident.map(d => [d.class + d.sha256, d]));
  const last = new Map();
  for (const t of topics) {
    assert.ok(byDoc.has(t.class + t.source_sha256), 'orphan topic row');
    const k = t.class + t.source_sha256; assert.equal(Number(t.order), (last.get(k) ?? 0) + 1); last.set(k, Number(t.order));
    assert.equal(t.completeness, 'HEURISTIC_MAY_BE_PARTIAL');
  }
  for (const d of ident) assert.equal(Number(d.topics_extracted), topics.filter(t => t.class === d.class && t.source_sha256 === d.sha256).length);
});

test('archive hashes match the inventory recorded at audit time', () => {
  const txt = JSON.stringify(inventory);
  for (const h of ['cdc7c24e669cc464b8a8d37389c4f4f997df5446b0162a33f9fefbe8c22b61f3', '59d6cbebc0542f5d6edded151c18499658c101a208fc6c362bec2a2645d2a466']) assert.ok(txt.includes(h));
});
