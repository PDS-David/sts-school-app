import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSS2_SECONDARY_SUBJECTS } from '../backend/src/db/jss2SubjectCatalogue.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const intake = path.join(root, 'docs/curriculum/incoming/jss2');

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
      } else if (char === '"') {
        quoted = false;
      } else {
        value += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(value);
      value = '';
    } else if (char === '\n') {
      row.push(value.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      value = '';
    } else {
      value += char;
    }
  }
  if (value.length || row.length) {
    row.push(value.replace(/\r$/, ''));
    rows.push(row);
  }
  const headers = rows.shift() ?? [];
  return rows.filter(item => item.some(cell => cell.length)).map(item =>
    Object.fromEntries(headers.map((header, index) => [header, item[index] ?? ''])),
  );
}

const importRows = JSON.parse(readFileSync(path.join(intake, 'import_ready/JSS2_import_rows.json'), 'utf8')) as Array<Record<string, unknown>>;
const inventory = JSON.parse(readFileSync(path.join(intake, 'topic_inventory.json'), 'utf8')) as {
  class: string;
  class_slug: string;
  importer_ready_topics: number;
  held_topics: number;
  topics: Array<Record<string, unknown>>;
};
const coverage = parseCsv(readFileSync(path.join(intake, 'subject_coverage_report.csv'), 'utf8'));
const held = parseCsv(readFileSync(path.join(intake, 'import_ready/held_not_import_ready.csv'), 'utf8'));
const dryRun = parseCsv(readFileSync(path.join(intake, 'import_ready/JSS2_dryrun_inventory.csv'), 'utf8'));

test('JSS 2 legacy inventory has 14 subjects, all three term records, and the exact import baseline', () => {
  assert.equal(inventory.class, 'JSS 2');
  assert.equal(inventory.class_slug, 'jss2');
  assert.equal(inventory.importer_ready_topics, 372);
  assert.equal(inventory.held_topics, 11);
  assert.equal(inventory.topics.length, 383);
  assert.equal(importRows.length, 372);
  assert.equal(dryRun.length, 372);
  assert.equal(coverage.length, 14);

  const subjects = [...new Set(coverage.map(row => row.subject))].sort();
  assert.deepEqual(subjects, [...JSS2_SECONDARY_SUBJECTS].sort());
  assert.deepEqual(
    Object.fromEntries(['1st Term', '2nd Term', '3rd Term'].map(term => [
      term, importRows.filter(row => row.term_label === term).length,
    ])),
    { '1st Term': 114, '2nd Term': 133, '3rd Term': 125 },
  );
});

test('every subject-term count and source order matches the verified coverage inventory', () => {
  for (const row of coverage) {
    for (const [column, term] of [
      ['T1_topics', '1st Term'],
      ['T2_topics', '2nd Term'],
      ['T3_topics', '3rd Term'],
    ]) {
      const records = importRows
        .filter(item => item.subject === row.subject && item.term_label === term)
        .sort((a, b) => Number(a.order_index) - Number(b.order_index));
      assert.equal(records.length, Number(row[column]), row.subject + ' ' + term);
      assert.deepEqual(
        records.map(item => Number(item.order_index)),
        records.map((_, index) => index + 1),
        row.subject + ' ' + term + ' order',
      );
    }
  }
  assert.equal(importRows.filter(row => row.subject === 'Computer Studies' && row.term_label === '1st Term').length, 0);
});

test('held Computer Studies first-term rows remain explicit and unavailable for import', () => {
  assert.equal(held.length, 11);
  assert.ok(held.every(row => row.subject === 'Computer Studies'));
  assert.ok(held.every(row => row.term === '1st Term'));
  assert.ok(held.every(row => row.import_ready === 'no'));
  assert.ok(held.every(row => row.source_file.toLowerCase().endsWith('.pptx')));
  assert.ok(held.every(row => row.source_kind.startsWith('pptx_scheme_slide')));
  assert.ok(inventory.topics.filter(row => row.import_ready === 'no').length === 11);
});

test('all 14 subjects are canonical in the updated inventory and identifiers remain unique', () => {
  assert.ok(inventory.topics.every(row => row.subject_in_canonical_secondary_catalogue === 'yes'));
  const ids = inventory.topics.map(row => row.record_id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(inventory.topics.every(row => row.class_name === 'JSS 2' && row.class_slug === 'jss2'));
});

test('the intake manifest hashes every committed intake artifact', () => {
  const manifest = readFileSync(path.join(intake, 'manifest.sha256'), 'utf8');
  for (const line of manifest.split(/\r?\n/).filter(Boolean)) {
    const match = line.match(/^([a-f0-9]{64})\s+(.+)$/);
    assert.ok(match, 'invalid manifest line: ' + line);
    const [, expected, relative] = match;
    const actual = createHash('sha256').update(readFileSync(path.join(intake, relative))).digest('hex');
    assert.equal(actual, expected, relative);
  }
});
