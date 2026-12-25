import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

function csv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], value = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { value += '"'; i++; }
      else if (c === '"') quoted = false;
      else value += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(value); value = ''; }
    else if (c === '\n') { row.push(value.replace(/\r$/, '')); rows.push(row); row = []; value = ''; }
    else value += c;
  }
  if (value || row.length) { row.push(value.replace(/\r$/, '')); rows.push(row); }
  return rows;
}

const root = new URL('../docs/curriculum/primary2/', import.meta.url);
const reconciliation = csv(readFileSync(new URL('P2_LEGACY_SOURCE_RECONCILIATION_20261225.csv', root), 'utf8'));
const gaps = csv(readFileSync(new URL('P2_LEGACY_SOURCE_GAPS_20261225.csv', root), 'utf8'));

test('P2 legacy archive source members reconcile to the published source crosswalk', () => {
  const header = reconciliation[0];
  const col = (name: string) => header.indexOf(name);
  const rows = reconciliation.slice(1);
  assert.equal(rows.length, 49);
  const live = rows.filter(r => r[col('source_disposition')] === 'LIVE_CANONICAL_SOURCE');
  const aliases = rows.filter(r => r[col('source_disposition')] === 'DUPLICATE_IDENTICAL_ARCHIVE_MEMBER');
  const excluded = rows.filter(r => r[col('source_disposition')] === 'EXCLUDED_SOURCE');
  assert.equal(live.length, 30);
  assert.equal(aliases.length, 17);
  assert.equal(excluded.length, 2);
  assert.equal(rows.filter(r => r[col('source_disposition')] === 'NOT_IN_LIVE_CROSSWALK').length, 0);
  assert.equal(live.reduce((sum, r) => sum + Number(r[col('live_topic_count')]), 0), 261);
  assert.ok(rows.every(r => /^[a-f0-9]{64}$/.test(r[col('sha256')])));
});

test('P2 missing source cells remain explicit and are never fabricated', () => {
  assert.equal(gaps.length - 1, 4);
  const cells = gaps.slice(1).map(r => `${r[1]} / ${r[2]}`).sort();
  assert.deepEqual(cells, [
    'Agricultural Science / 1st Term',
    'Agricultural Science / 2nd Term',
    'Basic Technology / 2nd Term',
    'Home Economics / 3rd Term',
  ]);
  assert.ok(gaps.slice(1).every(r => r[5].includes('Recover an authoritative source')));
});
