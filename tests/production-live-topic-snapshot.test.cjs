'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function parseCsv(source) {
  const rows = [];
  let row = [];
  let value = '';
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') {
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
  return rows;
}

test('read-only production curriculum snapshot is internally consistent', () => {
  const file = path.join(
    __dirname,
    '..',
    'docs',
    'curriculum',
    'coverage',
    'PRODUCTION_LIVE_TOPIC_SNAPSHOT_20261224.csv',
  );
  const [header, ...records] = parseCsv(fs.readFileSync(file, 'utf8'));
  const rows = records.map((record) => Object.fromEntries(
    header.map((column, index) => [column, record[index]]),
  ));

  assert.equal(rows.length, 63);
  assert.deepEqual(
    Object.fromEntries(
      ['Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6']
        .map((className) => [className, rows.filter((row) => row.class_name === className).length]),
    ),
    {
      'Primary 1': 11,
      'Primary 2': 11,
      'Primary 3': 10,
      'Primary 4': 11,
      'Primary 5': 10,
      'Primary 6': 10,
    },
  );
  const sum = (column) => rows.reduce((total, row) => total + Number(row[column]), 0);
  assert.equal(sum('topic_rows'), 1408);
  assert.equal(sum('source_reference_rows'), 1408);
  assert.equal(sum('source_file_rows'), 1408);
  assert.equal(sum('nerdc_topic_rows'), 0);
  assert.ok(rows.every((row) => row.school_code === 'primary'));
});
