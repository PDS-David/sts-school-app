// CI validation only: verify variable-size roster parsing and duplicate identity guards on current master.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { parseStudentClassListWorkbook } from '../backend/src/db/studentClassListWorkbook.ts';

const workbook = readFileSync(new URL('../backend/Student_Class_List.xlsx', import.meta.url));

test('approved physical class list contains exactly 104 correctly mapped students', () => {
  const entries = parseStudentClassListWorkbook(workbook);
  assert.equal(entries.length, 104);
  assert.equal(entries.filter(entry => entry.schoolCode === 'primary').length, 57);
  assert.equal(entries.filter(entry => entry.schoolCode === 'secondary').length, 47);

  const counts = Object.fromEntries(
    [...new Set(entries.map(entry => entry.className))].sort().map(className => [
      className, entries.filter(entry => entry.className === className).length,
    ]),
  );
  assert.deepEqual(counts, {
    'JSS 1': 8,
    'JSS 2': 14,
    'JSS 3': 5,
    'Primary 1': 8,
    'Primary 2': 15,
    'Primary 3': 9,
    'Primary 4': 16,
    'Primary 5': 9,
    'SS 1': 13,
    'SS 2': 7,
  });
});

test('parser rejects a workbook with a missing required worksheet', async () => {
  const XLSX = await import('xlsx');
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['S/N', 'Student Name', 'Class', 'Section']]), 'Students');
  const invalid = XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  assert.throws(() => parseStudentClassListWorkbook(invalid), /Students and Summary worksheets/);
});


test('same-name students are retained and flagged for administrator review when identifiers are absent', async () => {
  const XLSX = await import('xlsx');
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    ['S/N', 'Student Name', 'Class', 'Section'],
    [1, 'Ada Okafor', 'Grade 1', 'Primary'], [2, 'Ada Okafor', 'Grade 2', 'Primary'],
  ]), 'Students');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    ['Class', 'Number of Students'], ['Grade 1', 1], ['Grade 2', 1], ['Total', 2],
  ]), 'Summary');
  const entries = parseStudentClassListWorkbook(XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer);
  assert.equal(entries.length, 2);
  assert.deepEqual(entries.map(entry => entry.ambiguousDuplicateName), [true, true]);
});

test('stable identifiers distinguish same-name students and protect against duplicated identities', async () => {
  const XLSX = await import('xlsx');
  const make = (second: string) => {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
      ['S/N', 'Student Name', 'Class', 'Section', 'Admission Number'],
      [1, 'Ada Okafor', 'Grade 1', 'Primary', 'ADM-001'],
      [2, 'Ada Okafor', 'Grade 1', 'Primary', second],
    ]), 'Students');
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
      ['Class', 'Number of Students'], ['Grade 1', 2], ['Total', 2],
    ]), 'Summary');
    return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  };
  const entries = parseStudentClassListWorkbook(make('ADM-002'));
  assert.equal(entries.length, 2);
  assert.ok(entries.every(entry => !entry.ambiguousDuplicateName));
  assert.throws(() => parseStudentClassListWorkbook(make('ADM-001')), /duplicate student identifier/);
});

test('variable roster sizes are accepted and summary totals are derived from actual rows', async () => {
  const XLSX = await import('xlsx');
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    ['S/N', 'Student Name', 'Class', 'Section'],
    [1, 'Student One', 'Grade 1', 'Primary'], [2, 'Student Two', 'Grade 1', 'Primary'],
    [3, 'Student Three', 'JSS1', 'Secondary'],
  ]), 'Students');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    ['Class', 'Number of Students'], ['Grade 1', 2], ['JSS1', 1], ['Total', 3],
  ]), 'Summary');
  const entries = parseStudentClassListWorkbook(XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer);
  assert.equal(entries.length, 3);
  assert.equal(entries.filter(entry => entry.schoolCode === 'primary').length, 2);
  assert.equal(entries.filter(entry => entry.schoolCode === 'secondary').length, 1);
});
