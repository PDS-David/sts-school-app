const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('secondary seed catalogue contains the canonical 27 distinct subjects', () => {
  const seedPath = path.join(__dirname, '..', 'backend', 'src', 'db', 'seed.ts');
  const source = fs.readFileSync(seedPath, 'utf8');
  const match = source.match(/const SECONDARY_SUBJECTS = \[([\s\S]*?)\n\];/);

  assert.ok(match, 'SECONDARY_SUBJECTS array must exist in seed.ts');
  const subjects = [...match[1].matchAll(/'([^']+)'/g)].map((entry) => entry[1]);

  assert.equal(subjects.length, 27, 'catalogue must contain exactly 27 subjects');
  assert.equal(new Set(subjects).size, 27, 'catalogue must not contain duplicate names');
  assert.deepEqual(subjects, [
    'Agricultural Science',
    'Biology',
    'Bookkeeping',
    'Business Studies',
    'Catering Craft',
    'Chemistry',
    'Civic Education',
    'Commerce',
    'Computer Studies',
    'CRS/IRS',
    'Data Processing',
    'Economics',
    'English Language',
    'Financial Accounting',
    'Food and Nutrition',
    'French',
    'Further Mathematics',
    'Geography',
    'Government',
    'History',
    'Literature-in-English',
    'Mathematics',
    'Physical & Health Education',
    'Physics',
    'Social and Citizenship Studies',
    'Technical Drawing',
    'Yoruba',
  ]);
});
