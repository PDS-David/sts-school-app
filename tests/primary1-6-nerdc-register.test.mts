import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

function parseCsv(source: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { field += '"'; i++; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && field.length === 0) quoted = true;
    else if (char === ',') { row.push(field); field = ''; }
    else if (char === '\n') {
      row.push(field);
      if (row.some(value => value.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else if (char !== '\r') field += char;
  }
  assert.equal(quoted, false, 'CSV must not end inside a quoted field');
  if (row.length || field.length) { row.push(field); if (row.some(value => value.length > 0)) rows.push(row); }
  return rows;
}

const root = new URL('../docs/curriculum/primary1-6/', import.meta.url);

test('Primary 4 NERDC Basic Digital Literacy TOC register is structurally valid and remains TOC-only', () => {
  const rows = parseCsv(readFileSync(new URL('NERDC_PRIMARY4_BASIC_DIGITAL_LITERACY_TOC.csv', root), 'utf8'));
  const [header, ...data] = rows;
  assert.deepEqual(header, ['class','subject','theme','topic','official_page','source_title','edition','source_url','topic_status','outcome_status','binary_sha256','term_allocation']);
  assert.equal(data.length, 23);
  assert(data.every(row => row.length === header.length), 'every CSV row must match the header width');
  assert(data.every(row => row[0] === 'Primary 4' && row[1] === 'Basic Digital Literacy'));
  assert.equal(new Set(data.map(row => row[4])).size, 23, 'TOC page references must be unique');
  assert(data.every(row => row[8] === 'TOC_VERIFIED'));
  assert(data.every(row => row[9] === 'NOT_YET_EXTRACTED'));
  assert(data.every(row => row[10] === 'NOT_RETRIEVED'));
  assert(data.every(row => row[11] === 'NOT_SPECIFIED'));
});

test('Primary 4 NERDC CRS register contains all 11 official topics and grouped outcomes', () => {
  const rows = parseCsv(readFileSync(new URL('NERDC_PRIMARY4_CRS_TOPICS_OUTCOMES.csv', root), 'utf8'));
  const [header, ...data] = rows;
  assert.deepEqual(header, ['class','subject','theme','topic','official_page','learning_outcome','performance_objectives_summary','source_title','edition','source_url','extraction_status','binary_sha256','term_allocation']);
  assert.equal(data.length, 11);
  assert(data.every(row => row.length === header.length), 'every CSV row must match the header width');
  assert(data.every(row => row[0] === 'Primary 4' && row[1] === 'Christian Religious Studies'));
  assert.equal(new Set(data.map(row => row[4])).size, 11, 'topic page references must be unique');
  assert(data.every(row => row[5].length > 0 && row[6].length > 0));
  assert(data.every(row => row[10] === 'TOPIC_AND_OUTCOME_VERIFIED'));
  assert(data.every(row => row[11] === 'NOT_RETRIEVED'));
  assert(data.every(row => row[12] === 'NOT_SPECIFIED'));
});
