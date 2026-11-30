import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../docs/curriculum/secondary/jss1/', import.meta.url);
function parseCsv(source: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let field = ''; let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) { if (ch === '"' && source[i + 1] === '"') { field += '"'; i++; } else if (ch === '"') quoted = false; else field += ch; }
    else if (ch === '"' && field.length === 0) quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field); if (row.some(value => value.length)) rows.push(row); row = []; field = ''; }
    else if (ch !== '\r') field += ch;
  }
  if (field.length || row.length) { row.push(field); if (row.some(value => value.length)) rows.push(row); }
  return rows;
}

test('JSS1 NERDC Physical & Health Education register contains all 18 official TOC topics', () => {
  const rows = parseCsv(readFileSync(new URL('NERDC_JSS1_PHE_TOC.csv', root), 'utf8'));
  const [header, ...data] = rows;
  assert.deepEqual(header, ['class','subject','theme','topic','official_page','learning_outcome','source_title','edition','source_url','extraction_status','outcome_status','binary_sha256','term_allocation']);
  assert.equal(data.length, 18);
  assert(data.every(row => row.length === header.length));
  assert(data.every(row => row[0] === 'JSS1' && row[1] === 'Physical & Health Education'));
  assert(data.every(row => row[9] === 'TOC_AND_OVERVIEW_VERIFIED'));
  assert(data.every(row => row[10] === 'CONCISE_OVERVIEW_PARAPHRASE'));
  assert(data.every(row => row[11] === 'NOT_RETRIEVED'));
  assert(data.every(row => row[12] === 'NOT_SPECIFIED'));
});


test('JSS1 NERDC Christian Religious Studies register contains all 16 official TOC topics', () => {
  const rows = parseCsv(readFileSync(new URL('NERDC_JSS1_CRS_TOC.csv', root), 'utf8'));
  const [header, ...data] = rows;
  assert.deepEqual(header, ['class','subject','theme','topic','official_page','learning_outcome','source_title','edition','source_url','extraction_status','outcome_status','binary_sha256','term_allocation']);
  assert.equal(data.length, 16);
  assert(data.every(row => row.length === header.length));
  assert(data.every(row => row[0] === 'JSS1' && row[1] === 'Christian Religious Studies'));
  assert(data.every(row => row[9] === 'TOC_AND_OVERVIEW_VERIFIED'));
  assert(data.every(row => row[10] === 'CONCISE_OVERVIEW_PARAPHRASE'));
  assert(data.every(row => row[11] === 'NOT_RETRIEVED'));
  assert(data.every(row => row[12] === 'NOT_SPECIFIED'));
});
