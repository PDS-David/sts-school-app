import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStudentLearningSubjects } from '../../mobile/src/api/studentLearningSubjects.ts';

test('school catalogue subjects are shown only when the authenticated class has an available topic', () => {
  const subjects = buildStudentLearningSubjects({
    schoolSubjects: [
      { id: 1, name: 'Mathematics' },
      { id: 2, name: 'Biology' },
      { id: 3, name: 'History' },
    ],
    availableTopics: [{ subject_id: 1 }, { subject_id: '1' }],
    ss1Lessons: [],
    ss23Subjects: [],
  });
  assert.deepEqual(subjects.map(item => item.name), ['Mathematics']);
  assert.equal(subjects[0].id, 1);
});

test('verified SS1 package subjects remain available even without a database topic row', () => {
  const subjects = buildStudentLearningSubjects({
    schoolSubjects: [{ id: 8, name: 'Agricultural Science' }],
    availableTopics: [],
    ss1Lessons: [{ canonical_subject: 'Agricultural Science', subject_slug: 'agricultural-science' }],
    ss23Subjects: [],
  });
  assert.equal(subjects.length, 1);
  assert.equal(subjects[0].id, 8);
  assert.equal(subjects[0].name, 'Agricultural Science');
});

test('package-only SS1 and SS2/SS3 subjects are represented without inventing database IDs', () => {
  const subjects = buildStudentLearningSubjects({
    schoolSubjects: [],
    availableTopics: [],
    ss1Lessons: [{ canonical_subject: 'French', subject_slug: 'french' }],
    ss23Subjects: [{ canonical_subject: 'Further Mathematics', subject_slug: 'further-mathematics', class_name: 'SS 2', delivery_mode: 'INSTRUCTIONAL' }],
  });
  assert.deepEqual(subjects, [
    { id: null, name: 'French', subject_slug: 'french', class_name: 'SS 1', delivery_mode: 'SS1_PACKAGE' },
    { id: null, name: 'Further Mathematics', subject_slug: 'further-mathematics', class_name: 'SS 2', delivery_mode: 'INSTRUCTIONAL' },
  ]);
});

test('subjects with no topics or verified package lessons are not presented as available learning', () => {
  assert.deepEqual(buildStudentLearningSubjects({
    schoolSubjects: [{ id: 1, name: 'Mathematics' }, { id: 2, name: 'Biology' }],
    availableTopics: [],
    ss1Lessons: [],
    ss23Subjects: [],
  }), []);
});

test('subject names from catalogue and package sources are deduplicated case-insensitively', () => {
  const subjects = buildStudentLearningSubjects({
    schoolSubjects: [{ id: 1, name: '  Mathematics  ' }],
    availableTopics: [{ subject_id: 1 }],
    ss1Lessons: [{ canonical_subject: 'mathematics', subject_slug: 'mathematics' }],
    ss23Subjects: [{ canonical_subject: 'MATHEMATICS', subject_slug: 'mathematics', class_name: 'SS 2', delivery_mode: 'INSTRUCTIONAL' }],
  });
  assert.deepEqual(subjects.map(item => item.name), ['Mathematics']);
  assert.equal(subjects[0].id, 1);
});
