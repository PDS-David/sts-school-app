import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(value => value !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); if (row.some(value => value !== '')) rows.push(row); }
  const header = rows.shift()!.map(value => value.replace(/^\uFEFF/, ''));
  return rows.map(values => Object.fromEntries(header.map((name, index) => [name, values[index] ?? ''])));
}

const root = new URL('../docs/curriculum/primary3/', import.meta.url);
const crosswalk = parseCsv(readFileSync(new URL('P3_LIVE_TOPIC_SOURCE_CROSSWALK_20261225.csv', root), 'utf8'));
const sources = parseCsv(readFileSync(new URL('P3_SOURCE_RECONCILIATION_20261225.csv', root), 'utf8'));
const short = parseCsv(readFileSync(new URL('P3_SHORT_SOURCE_REFERENCES_20261225.csv', root), 'utf8'));
const exclusions = parseCsv(readFileSync(new URL('P3_SOURCE_EXCLUSIONS_20261225.csv', root), 'utf8'));

test('all live P3 topics map to exact class/subject/term/source filename and archive fingerprint', () => {
  assert.equal(crosswalk.length, 226);
  assert.equal(new Set(crosswalk.map(row => row.id)).size, 226);
  assert.ok(crosswalk.every(row => row.class_name === 'Primary 3'));
  assert.ok(crosswalk.every(row => row.source_reference_present === 'true'));
  assert.ok(crosswalk.every(row => row.source_file_match === 'EXACT_CLASS_TERM_FILENAME_AND_HASH'));
  assert.ok(crosswalk.every(row => /^[a-f0-9]{64}$/.test(row.source_sha256)));
  assert.equal(new Set(crosswalk.map(row => row.subject)).size, 10);
  const terms = new Map<string, number>();
  for (const row of crosswalk) terms.set(row.term_label, (terms.get(row.term_label) ?? 0) + 1);
  assert.deepEqual(Object.fromEntries([...terms].sort()), { '1st Term': 76, '2nd Term': 72, '3rd Term': 78 });
});

test('all 26 live P3 source buckets reconcile to the committed archive hash register', () => {
  assert.equal(sources.length, 26);
  const counts = new Map<string, number>();
  for (const row of crosswalk) {
    const key = [row.subject, row.term_label, row.source_file, row.source_sha256].join('|');
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  assert.equal(counts.size, 26);
  for (const [key, count] of counts) {
    const [subject, term, basename, sha] = key.split('|');
    const source = sources.find(row => row.subject === subject && row.term === term && row.basename === basename && row.sha256 === sha);
    assert.ok(source, 'missing canonical P3 source bucket: ' + key);
    assert.equal(Number(source.live_topic_count), count);
    assert.equal(source.disposition, 'LIVE_CANONICAL_SOURCE');
  }
});

test('the two P3 short source references are explicitly dispositioned, without fabricated material', () => {
  assert.equal(short.length, 2);
  const floppy = short.find(row => row.title === 'Floppy Disk/Diskette');
  const revision = short.find(row => row.title === 'Revision');
  assert.ok(floppy);
  assert.ok(revision);
  assert.equal(floppy.subject, 'Computer Studies');
  assert.equal(floppy.source_reference_characters, '9');
  assert.equal(revision.subject, 'Basic Technology');
  assert.equal(revision.source_reference_characters, '25');
});

test('misfiled Primary 3 Home Economics duplicate sources are excluded and never feed live topics', () => {
  assert.equal(exclusions.length, 2);
  assert.ok(exclusions.every(row => row.subject === 'Home Economics' && row.disposition === 'EXCLUDED_CROSS_CLASS_DUPLICATE'));
  assert.ok(!crosswalk.some(row => row.subject === 'Home Economics'));
});
