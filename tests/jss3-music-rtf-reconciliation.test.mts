// JSS 3 Music First Term RTF reconciliation (audit artefact only; no database, no source files).
// Run: cd backend && npx tsx --test ../tests/jss3-music-rtf-reconciliation.test.mts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const audit = path.resolve(here, '..', 'docs', 'curriculum', '20261129-secondary-audit');
const music = path.join(audit, 'music');

function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []; let row: string[] = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some(v => v !== '')) rows.push(row); row = []; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  const [head, ...body] = rows;
  return body.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

const RTF_SHA = '23473ea2d27720667643842a0b5eaf9b1222aa560cce54b75b918eead58ee9e8';
const EXPECTED_DOCX_SHA = '2556cd7036933ea9e3211652c5fb75054c9fdfd9bc4ee2bf4177f764eab67c3a';
const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

const rows = parseCsv(readFileSync(path.join(music, 'JSS3_music_first_term_rtf_rows.csv'), 'utf8'));
const inv = parseCsv(readFileSync(path.join(audit, 'JSS3_dryrun_inventory.csv'), 'utf8'));

test('exactly eight Music First Term rows, weeks one to eight in order', () => {
  assert.equal(rows.length, 8);
  assert.deepEqual(rows.map(r => r.source_week), ['WEEK ONE', 'WEEK TWO', 'WEEK THREE', 'WEEK FOUR', 'WEEK FIVE', 'WEEK SIX', 'WEEK SEVEN', 'WEEK EIGHT']);
  for (const r of rows) { assert.equal(r.class_name, 'JSS 3'); assert.equal(r.subject, 'Music'); assert.equal(r.term, '1st Term'); }
});

test('both independent extractions agree on every title', () => {
  for (const r of rows) assert.equal(r.title_agrees_pandoc_vs_libreoffice, 'TRUE', r.source_week);
});

test('provenance is anchored on the RTF hash and never claims the expected DOCX hash', () => {
  for (const r of rows) { assert.equal(r.source_rtf_sha256, RTF_SHA); assert.match(r.source_file, /\.rtf$/); }
  const report = readFileSync(path.join(music, 'JSS3_MUSIC_FIRST_TERM_RECONCILIATION.md'), 'utf8');
  assert.ok(report.includes(RTF_SHA));
  assert.ok(report.includes('does not have its hash'));
  const conv = path.join(music, 'JSS3_Alpha_term_music_Enote.CONVERTED_FROM_RTF.docx');
  assert.ok(existsSync(conv));
  assert.notEqual(createHash('sha256').update(readFileSync(conv)).digest('hex'), EXPECTED_DOCX_SHA);
});

test('rows are marked not imported and are not silently added to the 305-row inventory', () => {
  for (const r of rows) assert.match(r.status, /NOT IMPORTED/);
  assert.equal(inv.length, 305);
  const alpha = inv.filter(r => /alpha term music/i.test(r.source_file));
  assert.equal(alpha.length, 0);
});

test('no Alpha title duplicates an existing JSS 3 Music First Term title; TERMS AND SIGNS vs TERMS & SIGNS stays a distinct pair', () => {
  const existing = inv.filter(r => r.subject === 'Music' && r.term === '1st Term').map(r => norm(r.topic_title));
  for (const r of rows) assert.ok(!existing.includes(norm(r.topic_title)), r.topic_title);
  assert.ok(existing.includes(norm('TERMS & SIGNS')));
  assert.ok(rows.some(r => norm(r.topic_title) === norm('TERMS AND SIGNS')));
});

test('titles are non-empty and body hashes are well-formed and unique', () => {
  const seen = new Set<string>();
  for (const r of rows) {
    assert.ok(r.topic_title.length > 3);
    assert.match(r.body_sha256_pandoc_rtf_normalized, /^[0-9a-f]{64}$/);
    assert.ok(!seen.has(r.body_sha256_pandoc_rtf_normalized)); seen.add(r.body_sha256_pandoc_rtf_normalized);
  }
});
