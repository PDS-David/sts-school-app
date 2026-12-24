import test from 'node:test';
import assert from 'node:assert/strict';
import { markCurriculumPractice } from '../../mobile/src/utils/curriculumPractice.js';
import { readFile } from 'node:fs/promises';

test('SS1 generated practice is marked against the answer key and returns explanations', () => {
  const questions = [
    { correct_keys: ['B'], explanation: 'B is correct because it matches the stated biological process.' },
    { correct_keys: ['D'], explanation: 'D is correct because it identifies the relevant structure.' },
  ];
  const results = markCurriculumPractice(questions, { 0: 'B', 1: 'A' });
  assert.deepEqual(results.map(result => result.isCorrect), [true, false]);
  assert.deepEqual(results.map(result => result.correctKeys), [['B'], ['D']]);
  assert.ok(results.every(result => result.explanation.length >= 8));
  assert.equal(results.filter(result => result.isCorrect).length, 1);
});

test('SS1 lesson screen requires answers before marking and reveals feedback after marking', async () => {
  const screen = await readFile(new URL('../../mobile/src/screens/Ss1PackageLessonScreen.tsx', import.meta.url), 'utf8');
  assert.match(screen, /setSelectedAnswers/);
  assert.match(screen, /Mark practice answers/);
  assert.match(screen, /Object\.keys\(selectedAnswers\)\.length !== generatedLesson\.practice_questions\.length/);
  assert.match(screen, /markCurriculumPractice/);
  assert.match(screen, /practiceResults\[index\]\?\.explanation/);
  assert.match(screen, /Score:/);
});
