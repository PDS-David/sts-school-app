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

const root = new URL('../docs/curriculum/primary5/', import.meta.url);
const crosswalk = parseCsv(readFileSync(new URL('P5_LIVE_TOPIC_SOURCE_CROSSWALK_20261225.csv', root), 'utf8'));
const sources = parseCsv(readFileSync(new URL('P5_SOURCE_RECONCILIATION_20261225.csv', root), 'utf8'));
const gaps = parseCsv(readFileSync(new URL('P5_SOURCE_GAPS_20261225.csv', root), 'utf8'));
const short = parseCsv(readFileSync(new URL('P5_SHORT_SOURCE_REFERENCES_20261225.csv', root), 'utf8'));
const finding = readFileSync(new URL('../docs/curriculum/inventory-evidence/FINDING-P5-LANGUAGE-INTAKE-001.md', import.meta.url), 'utf8');

test('all 214 live P5 topics have class/subject/term and exact source hash provenance', () => {
  assert.equal(crosswalk.length, 214);
  assert.equal(new Set(crosswalk.map(row => row.id)).size, 214);
  assert.ok(crosswalk.every(row => row.class_name === 'Primary 5'));
  assert.ok(crosswalk.every(row => row.source_reference_present === 'true'));
  assert.ok(crosswalk.every(row => /^[a-f0-9]{64}$/.test(row.source_sha256)));
  assert.ok(crosswalk.every(row => row.subject_mapping === 'EXACT_SUBJECT_LABEL'));
  assert.equal(crosswalk.filter(row => row.source_file_match === 'EXACT_CLASS_TERM_FILENAME').length, 207);
  assert.equal(crosswalk.filter(row => row.source_file_match === 'EXTENSION_ALIAS_ONLY').length, 7);
});

test('the 26 live P5 source buckets reconcile to archive fingerprints and row counts', () => {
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
    assert.ok(source, 'missing canonical P5 source bucket: ' + key);
    assert.equal(Number(source.live_topic_count), count);
    assert.equal(source.disposition, 'LIVE_CANONICAL_SOURCE');
    assert.match(source.archive_member, /^BASIC FIVE\//);
  }
});

test('all seven absent P5 source cells remain explicitly empty and no other-class content is substituted', () => {
  assert.equal(gaps.length, 7);
  assert.equal(gaps.filter(row => row.subject === 'Basic Technology').length, 3);
  assert.equal(gaps.filter(row => row.subject === 'Home Economics').length, 2);
  assert.ok(!crosswalk.some(row => row.subject === 'Basic Technology'));
});

test('P5 PHE concise source references retain the grounded outline and withhold two heading-only rows', () => {
  assert.deepEqual(short.map(row => row.topic_id).sort(), ['197', '204', '205']);
  assert.equal(short.find(row => row.topic_id === '197')?.disposition, 'RETAIN — brief outline with topic-specific subtopics; adequate lesson grounding');
  assert.ok(['204', '205'].every(id => short.find(row => row.topic_id === id)?.disposition === 'WITHHOLD — heading-only source reference; no teachable body'));
});

test('P5 Yoruba/Hausa/Igbo intake remains partial and is not treated as approved student curriculum', () => {
  assert.match(finding, /PARTIAL INTAKE ONLY/);
  assert.match(finding, /PDF absent from supplied ZIP/);
  assert.match(finding, /Full ordered topic\/subtopic extraction/);
  assert.match(finding, /NOT SUBJECT COMPLETION/);
});
