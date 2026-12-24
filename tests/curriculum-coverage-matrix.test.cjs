const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

function parseCsv(source) {
  const records = [];
  let record = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (quoted) {
      if (character === '"' && source[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ',') {
      record.push(field);
      field = '';
    } else if (character === '\n') {
      record.push(field);
      records.push(record);
      record = [];
      field = '';
    } else if (character !== '\r') {
      field += character;
    }
  }
  if (field.length || record.length) {
    record.push(field);
    records.push(record);
  }
  const [headers, ...values] = records;
  assert.ok(headers?.length, 'coverage matrix must have a CSV header');
  return values
    .filter(value => value.length === headers.length)
    .map(value => Object.fromEntries(headers.map((header, index) => [header, value[index]])));
}

const matrixPath = path.join(
  __dirname,
  '..',
  'docs',
  'curriculum',
  'coverage',
  '12_CLASS_SUBJECT_COVERAGE_MATRIX_20261224.csv',
);

test('12-class curriculum coverage matrix accounts for every class and subject row', () => {
  const rows = parseCsv(fs.readFileSync(matrixPath, 'utf8'));
  const expectedCounts = {
    'Primary 1': 13,
    'Primary 2': 13,
    'Primary 3': 13,
    'Primary 4': 16,
    'Primary 5': 16,
    'Primary 6': 16,
    JSS1: 22,
    JSS2: 22,
    JSS3: 14,
    SS1: 35,
    SS2: 21,
    SS3: 21,
  };

  assert.equal(rows.length, 222);
  assert.ok(Object.hasOwn(rows[0], 'choice_group'));
  assert.ok(Object.hasOwn(rows[0], 'choice_option'));
  assert.deepEqual(
    Object.fromEntries(
      Object.entries(expectedCounts).map(([className, expected]) => [
        className,
        rows.filter(row => row.class === className).length,
      ]),
    ),
    expectedCounts,
  );
  assert.deepEqual(
    [...new Set(rows.map(row => row.class))].sort(),
    Object.keys(expectedCounts).sort(),
  );
});

test('coverage rows have unique class/subject identities and explicit blocker/release states', () => {
  const rows = parseCsv(fs.readFileSync(matrixPath, 'utf8'));
  const identities = rows.map(row => `${row.class}|${row.subject}|${row.choice_option || ''}`);

  assert.equal(new Set(identities).size, rows.length, 'duplicate class/subject rows must be reviewed, not silently collapsed');
  for (const row of rows) {
    assert.ok(row.source_status, `${row.class} / ${row.subject}: source status is required`);
    assert.ok(row.lesson_package, `${row.class} / ${row.subject}: lesson package status is required`);
    assert.ok(row.practice_assessment, `${row.class} / ${row.subject}: practice/assessment status is required`);
    assert.ok(row.student_delivery, `${row.class} / ${row.subject}: student-delivery state is required`);
    assert.ok(row.blocking_reason, `${row.class} / ${row.subject}: exact blocker or completion note is required`);
  }
});

test('Primary Nigerian-language choice options remain separate subject rows', () => {
  const rows = parseCsv(fs.readFileSync(matrixPath, 'utf8'));
  for (const className of ['Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6']) {
    const choices = rows.filter(row =>
      row.class === className && row.subject === 'Nigerian Languages (One Nigerian Language)',
    );
    assert.ok(choices.length > 1, `${className}: source-defined language options must remain separate`);
    assert.ok(choices.every(row => row.choice_group && row.choice_option), `${className}: every language option needs its choice metadata`);
    assert.equal(new Set(choices.map(row => row.choice_option)).size, choices.length);
  }
});

test('SS1 legacy-only packages are not counted as revised NERDC subject coverage', () => {
  const rows = parseCsv(fs.readFileSync(matrixPath, 'utf8'));
  const legacyOnly = rows.filter(row =>
    row.class === 'SS1' && row.source_status === 'LEGACY_SOURCE_REGISTERED_NOT_IN_OCT2025_MANIFEST',
  );

  assert.deepEqual(
    legacyOnly.map(row => row.subject).sort(),
    ['Bookkeeping', 'Civic Education', 'Data Processing', 'Technical Drawing', 'Yoruba'].sort(),
  );
  assert.ok(legacyOnly.every(row => row.blocking_reason.includes('Do not count as revised NERDC coverage')));
});

test('SS1 delivery rows disclose the missing exact owner-approval gate on current master', () => {
  const rows = parseCsv(fs.readFileSync(matrixPath, 'utf8'));
  const exposedCandidates = rows.filter(row =>
    row.class === 'SS1' && row.student_delivery.includes('Potentially exposed by current-master'),
  );

  assert.ok(exposedCandidates.length > 0);
  assert.ok(exposedCandidates.every(row => row.student_delivery.includes('exact owner approval is not enforced')));
});
