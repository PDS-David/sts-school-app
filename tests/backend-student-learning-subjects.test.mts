import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStudentLearningSubjects } from '../backend/src/services/studentLearningSubjects.ts';

test('student subject discovery includes only topic subjects already scoped to the student class', () => {
  const subjects = buildStudentLearningSubjects({
    topicSubjects: [{ id: 4, name: 'Mathematics' }, { id: 7, name: 'Basic Science' }],
    ss1Lessons: [],
    ss23Subjects: [],
  });
  assert.deepEqual(subjects, [
    { id: 7, name: 'Basic Science' },
    { id: 4, name: 'Mathematics' },
  ]);
});

test('verified SS1 and SS2/SS3 package subjects remain available without invented database IDs', () => {
  const subjects = buildStudentLearningSubjects({
    topicSubjects: [],
    ss1Lessons: [{ canonical_subject: 'French', subject_slug: 'french', class_name: 'SS 1' }],
    ss23Subjects: [{ canonical_subject: 'Further Mathematics', subject_slug: 'further-mathematics', class_name: 'SS 2', delivery_mode: 'INSTRUCTIONAL' }],
  });
  assert.deepEqual(subjects, [
    { id: null, name: 'French', subject_slug: 'french', class_name: 'SS 1', delivery_mode: 'SS1_PACKAGE' },
    { id: null, name: 'Further Mathematics', subject_slug: 'further-mathematics', class_name: 'SS 2', delivery_mode: 'INSTRUCTIONAL' },
  ]);
});

test('database topics take precedence over duplicate package names and duplicates are case-insensitive', () => {
  const subjects = buildStudentLearningSubjects({
    topicSubjects: [{ id: 4, name: 'Mathematics' }],
    ss1Lessons: [{ canonical_subject: ' mathematics ', subject_slug: 'mathematics', class_name: 'SS 1' }],
    ss23Subjects: [{ canonical_subject: 'MATHEMATICS', subject_slug: 'mathematics', class_name: 'SS 2', delivery_mode: 'INSTRUCTIONAL' }],
  });
  assert.deepEqual(subjects, [{ id: 4, name: 'Mathematics' }]);
});

test('no school-wide catalogue or unverified package data can create an available subject', () => {
  assert.deepEqual(buildStudentLearningSubjects({
    topicSubjects: [],
    ss1Lessons: [],
    ss23Subjects: [],
  }), []);
});
