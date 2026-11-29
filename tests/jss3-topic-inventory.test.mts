// JSS 3 topic inventory integrity (audit artefact only).
// Run: cd backend && npx tsx --test ../tests/jss3-topic-inventory.test.mts
// Reads the committed dry-run inventory; needs no database and no source files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.resolve(here, '..', 'docs', 'curriculum', '20261129-secondary-audit');

function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(v => v !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows;
  return body.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

const inv = parseCsv(readFileSync(path.join(dir, 'JSS3_dryrun_inventory.csv'), 'utf8'));
const counts = parseCsv(readFileSync(path.join(dir, 'SECONDARY_DRYRUN_COUNTS_BY_CLASS_SUBJECT_TERM.csv'), 'utf8'));

const SUBJECTS = [
  'Agricultural Science', 'Basic Science', 'Basic Technology', 'Business Studies', 'Civic Education',
  'Cultural & Creative Arts', 'English Language', 'French', 'Home Economics', 'Mathematics', 'Music',
  'Physical & Health Education', 'Social Studies', 'Yoruba',
];

test('every row is class JSS 3 only', () => {
  assert.equal(inv.length, 305);
  for (const r of inv) {
    assert.equal(r.class_name, 'JSS 3');
    assert.ok(r.source_file.startsWith('JSS 3/'), `source outside JSS 3: ${r.source_file}`);
  }
});

test('subjects are the 14 canonical JSS 3 subjects, none from other classes', () => {
  assert.deepEqual([...new Set(inv.map(r => r.subject))].sort(), [...SUBJECTS].sort());
  assert.ok(!inv.some(r => /computer studies/i.test(r.subject)));
});

test('terms are 1st/2nd only; Third Term is redistributed and never appears', () => {
  const terms = new Set(inv.map(r => r.term));
  assert.deepEqual([...terms].sort(), ['1st Term', '2nd Term']);
  assert.equal(inv.filter(r => r.term === '1st Term').length, 143);
  assert.equal(inv.filter(r => r.term === '2nd Term').length, 162);
});

test('order_index is unique and contiguous per subject/term (week order preserved)', () => {
  const groups = new Map<string, number[]>();
  for (const r of inv) {
    const k = `${r.subject}|${r.term}`;
    groups.set(k, [...(groups.get(k) ?? []), Number(r.order_index)]);
  }
  for (const [k, idx] of groups) {
    assert.deepEqual(idx, idx.map((_, i) => i + 1), `order_index not 1..n in sequence for ${k}`);
  }
});

test('no duplicate (subject, term, source file, week, title) rows', () => {
  const seen = new Set<string>();
  for (const r of inv) {
    const k = [r.subject, r.term, r.source_file, r.source_week, r.topic_title].join('|');
    assert.ok(!seen.has(k), `duplicate row: ${k}`);
    seen.add(k);
  }
});

test('inventory matches the importer breakdown per subject and term', () => {
  const expected = counts.filter(c => c.class === 'JSS 3');
  assert.equal(expected.length, 28);
  for (const c of expected) {
    const n = inv.filter(r => r.subject === c.subject && r.term.startsWith(c.term)).length;
    assert.equal(n, Number(c.dry_run_topics), `${c.subject} term ${c.term}`);
  }
});

test('no topic rows are fabricated for the missing Music Alpha Term source', () => {
  const music1 = inv.filter(r => r.subject === 'Music' && r.term === '1st Term');
  assert.equal(music1.length, 3);
  assert.ok(music1.every(r => /3RD TERM/i.test(r.source_file)), 'First Term Music rows must come from the Third Term redistribution only');
});

test('every row has a title and a source path (traceability)', () => {
  for (const r of inv) {
    assert.ok(r.topic_title.trim().length > 0);
    assert.ok(/\.(docx?|docm)$/i.test(r.source_file));
  }
});
