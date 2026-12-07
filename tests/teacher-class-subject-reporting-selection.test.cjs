const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (...parts) => fs.readFileSync(path.join(__dirname, '..', ...parts), 'utf8');

test('physical report subjects do not depend on ACTIVE NERDC packages', () => {
  const academic = read('backend', 'src', 'routes', 'academic.ts');
  const completeness = read('backend', 'src', 'services', 'reportCompleteness.ts');

  const classSubjectRoute = academic.slice(
    academic.indexOf("router.get('/class-subjects'"),
    academic.indexOf("router.get('/subject-suggestions'"),
  );
  assert.match(classSubjectRoute, /teacher_class_subject_overrides/);
  assert.doesNotMatch(classSubjectRoute, /nerdc_curriculum_packages|status='ACTIVE'/);

  assert.match(completeness, /teacher_class_subject_overrides/);
  assert.match(completeness, /teacher_assignments/);
  assert.match(completeness, /ta\.role='subject_teacher' AND ta\.status='approved'/);
  assert.doesNotMatch(completeness, /nerdc_curriculum_packages/);
});

test('class-teacher score entry uses only explicitly selected class subjects', () => {
  const scoreEntry = read('mobile', 'src', 'screens', 'ScoreEntryScreen.tsx');
  assert.match(scoreEntry, /hasClassSelectionFlags/);
  assert.match(scoreEntry, /filter\(\(subject: any\) => subject\.selected_for_class\)/);
  assert.match(scoreEntry, /Manage Subjects/);
});
