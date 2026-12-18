import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStudentPracticeContext } from '../backend/src/services/studentPracticeContext.ts';

const lesson = {
  title: 'Fractions',
  introduction: 'Fractions describe equal parts of a whole and help us represent quantities smaller than, or between, whole numbers.',
  sections: [
    { heading: 'Meaning of a fraction', content: 'A fraction has a numerator and denominator. The denominator tells us how many equal parts make the whole, while the numerator tells us how many of those parts are being considered.' },
    { heading: 'Equivalent fractions', content: 'Equivalent fractions represent the same value even though their numerators and denominators differ. Multiplying or dividing both terms by the same non-zero number preserves the value.' },
  ],
  summary: 'A fraction represents equal parts of a whole. Its numerator counts selected parts and its denominator states the total number of equal parts.',
  practice_questions: Array.from({ length: 5 }, (_, index) => ({
    stem: `Which fraction is equivalent to one half? Question ${index + 1}`,
    options: [
      { key: 'A', text: '2/4' }, { key: 'B', text: '1/3' },
      { key: 'C', text: '3/4' }, { key: 'D', text: '2/3' },
    ],
    correct_keys: ['A'],
    explanation: 'Two quarters simplify to one half when numerator and denominator are divided by two.',
  })),
};

const topic = {
  title: 'Fractions',
  subject_name: 'Mathematics',
  summary: null,
  description: null,
  learning_objectives: ['Identify a fraction', 'Compare simple fractions'],
};
const cachedLesson = {
  class_name: 'Primary 4',
  subject_name: 'Mathematics',
  term_label: 'First Term (2026/2027)',
  topic_title: 'Fractions',
  lesson_json: lesson,
};

test('imported topic practice uses the same validated generated lesson when summary and description are empty', () => {
  const result = buildStudentPracticeContext({
    topic,
    studentClassName: 'Primary 4',
    expectedTerm: 'First Term (2026/2027)',
    cachedLesson,
    lessonCacheAvailable: true,
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.cached, true);
  assert.match(result.lessonText, /Equivalent fractions/);
  assert.ok(result.concepts.includes('Meaning of a fraction'));
  assert.ok(result.concepts.includes('Compare simple fractions'));
});

test('a cached lesson for a different class, subject, term or topic is never reused', () => {
  for (const change of [
    { class_name: 'Primary 5' },
    { subject_name: 'Basic Science' },
    { term_label: 'Second Term (2026/2027)' },
    { topic_title: 'Decimals' },
  ]) {
    const result = buildStudentPracticeContext({
      topic,
      studentClassName: 'Primary 4',
      expectedTerm: 'First Term (2026/2027)',
      cachedLesson: { ...cachedLesson, ...change },
      lessonCacheAvailable: true,
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, 'CURRICULUM_LESSON_REQUIRED');
  }
});

test('a lesson regenerated after topic completion is not silently substituted for the lesson the student completed', () => {
  const result = buildStudentPracticeContext({
    topic,
    studentClassName: 'Primary 4',
    expectedTerm: 'First Term (2026/2027)',
    topicCompletedAt: '2026-12-18T10:00:00.000Z',
    cachedLesson: { ...cachedLesson, generated_at: '2026-12-18T11:00:00.000Z' },
    lessonCacheAvailable: true,
  });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'CURRICULUM_LESSON_REQUIRED');
});

test('malformed cached lesson JSON is rejected instead of used to ground questions', () => {
  const result = buildStudentPracticeContext({
    topic,
    studentClassName: 'Primary 4',
    expectedTerm: 'First Term (2026/2027)',
    cachedLesson: { ...cachedLesson, lesson_json: { title: 'incomplete' } },
    lessonCacheAvailable: true,
  });
  assert.equal(result.ok, false);
});

test('legacy authored topics retain the summary/description fallback', () => {
  const result = buildStudentPracticeContext({
    topic: { ...topic, summary: 'A teacher-authored approved summary for this lesson.' },
    studentClassName: 'Primary 4',
    expectedTerm: 'First Term (2026/2027)',
    lessonCacheAvailable: false,
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.cached, false);
  assert.match(result.lessonText, /teacher-authored approved summary/);
});

test('missing validated lesson storage is reported clearly for imported topics without a safe fallback', () => {
  const result = buildStudentPracticeContext({
    topic,
    studentClassName: 'Primary 4',
    expectedTerm: 'First Term (2026/2027)',
    lessonCacheAvailable: false,
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.status, 503);
    assert.equal(result.code, 'CURRICULUM_LESSON_CACHE_UNAVAILABLE');
  }
});

test('a student must open the lesson before practice when no validated lesson has been saved', () => {
  const result = buildStudentPracticeContext({
    topic,
    studentClassName: 'Primary 4',
    expectedTerm: 'First Term (2026/2027)',
    lessonCacheAvailable: true,
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.status, 409);
    assert.equal(result.code, 'CURRICULUM_LESSON_REQUIRED');
  }
});
