import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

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
      if (row.some(v => v !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); if (row.some(v => v !== '')) rows.push(row); }
  const header = rows.shift()!.map(h => h.replace(/^\uFEFF/, ''));
  return rows.map(r => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

const root = new URL('../docs/curriculum/primary2/', import.meta.url);
const crosswalk = parseCsv(readFileSync(new URL('P2_LIVE_TOPIC_SOURCE_CROSSWALK_20261225.csv', root), 'utf8'));
const reconciliation = parseCsv(readFileSync(new URL('P2_LEGACY_SOURCE_RECONCILIATION_20261225.csv', root), 'utf8'));
const gaps = parseCsv(readFileSync(new URL('P2_LEGACY_SOURCE_GAPS_20261225.csv', root), 'utf8'));
const shortSourceReferences = parseCsv(readFileSync(new URL('P2_SHORT_SOURCE_REFERENCES_20261225.csv', root), 'utf8'));
const sourceInventory = JSON.parse(readFileSync(new URL('../primary1-6/PRIMARY1_6_SOURCE_INVENTORY.json', root), 'utf8')) as { crossClassDuplicateGroups: Array<{ status: string; files: Array<{ class: string }> }> };

test('P2 published live topics have exact source-file and subject mappings', () => {
  assert.equal(crosswalk.length, 261);
  assert.ok(crosswalk.every(row => row.class_name === 'Primary 2'));
  assert.equal(new Set(crosswalk.map(row => row.live_topic_id)).size, 261);
  assert.ok(crosswalk.every(row => row.source_file_match === 'EXACT_CLASS_TERM_FILENAME'));
  assert.ok(crosswalk.every(row => row.subject_mapping === 'EXACT_SUBJECT_LABEL'));
  assert.ok(crosswalk.every(row => row.source_reference_present === 'true'));
  assert.ok(crosswalk.every(row => Number(row.source_reference_characters) > 0));
  assert.ok(crosswalk.every(row => row.normalized_term_fk_present === 'false'));
  assert.ok(crosswalk.every(row => row.description_present === 'false' && row.summary_present === 'false'));
  const shortRows = crosswalk.filter(row => Number(row.source_reference_characters) < 60);
  assert.equal(shortRows.length, 15);
  assert.deepEqual(shortSourceReferences, shortRows, 'the short-source review register must exactly match the live crosswalk');
  const p6LabelledSocialRows = shortRows
    .filter(row => row.live_subject === 'Social Studies' && row.live_source_file === 'SOS PRIMARY 2 THIRD TERM.docx')
    .map(row => row.topic_title);
  assert.deepEqual(p6LabelledSocialRows, [
    'PRIMARY 6 – Revision on Week 1 and Week 2',
    'PRIMARY 6 – Revision on Week 3 and Week 4',
    'PRIMARY 6 – Revision Week 5 and Week 6',
    'Lagos state universal basic education.',
  ]);

  const byTerm = new Map<string, number>();
  for (const row of crosswalk) byTerm.set(row.term_label, (byTerm.get(row.term_label) ?? 0) + 1);
  assert.deepEqual(Object.fromEntries([...byTerm].sort()), {
    '1st Term': 92,
    '2nd Term': 79,
    '3rd Term': 90,
  });
});

test('all 30 P2 live source buckets reconcile to one canonical fingerprinted archive member', () => {
  const canonical = reconciliation.filter(row => row.source_disposition === 'LIVE_CANONICAL_SOURCE');
  assert.equal(canonical.length, 30);
  const bucketCounts = new Map<string, number>();
  for (const row of crosswalk) {
    const key = [row.live_subject, row.term_label, row.live_source_file, row.master_manifest_source_sha256].join('|');
    bucketCounts.set(key, (bucketCounts.get(key) ?? 0) + 1);
  }
  assert.equal(bucketCounts.size, 30);
  for (const [key, count] of bucketCounts) {
    const [subject, term, basename, sha256] = key.split('|');
    const source = canonical.find(row =>
      row.subject === subject && row.term === term && row.basename === basename && row.sha256 === sha256
    );
    assert.ok(source, 'no canonical source record for ' + key);
    assert.equal(Number(source.live_topic_count), count, 'source bucket topic count differs for ' + key);
  }
  assert.equal(crosswalk.length, 261);
});

test('P2 cross-class duplicate source decisions remain explicit owner blockers', () => {
  const ownerDecisionGroups = sourceInventory.crossClassDuplicateGroups.filter(group =>
    group.status === 'OWNER_DECISION_REQUIRED' && group.files.some(file => file.class === 'Primary 2')
  );
  assert.equal(ownerDecisionGroups.length, 2);
});

test('four missing P2 source cells stay explicit blockers, not fabricated curriculum', () => {
  assert.equal(gaps.length, 4);
  assert.deepEqual(
    gaps.map(row => [row.subject, row.term]).sort((a, b) => a.join('|').localeCompare(b.join('|'))),
    [
      ['Agricultural Science', '1st Term'],
      ['Agricultural Science', '2nd Term'],
      ['Basic Technology', '2nd Term'],
      ['Home Economics', '3rd Term'],
    ],
  );
});


test('Primary 2 production verifier is read-only and refuses the wrong production database', () => {
  const source = readFileSync(new URL('../backend/src/db/primary2/verifyLegacyCurriculum.ts', import.meta.url), 'utf8');
  assert.match(source, /BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY/);
  assert.match(source, /sts_school_db_2/);
  assert.match(source, /productionWrites: false/);
  assert.doesNotMatch(source, /INSERT INTO\s+topics\b/i);
  assert.doesNotMatch(source, /UPDATE\s+topics\b/i);
  assert.doesNotMatch(source, /DELETE FROM\s+topics\b/i);
});
