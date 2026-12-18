import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('student Learning screen loads subjects from the student-scoped learning API', async () => {
  const screen = await readFile(new URL('../mobile/src/screens/student/StudentLearningScreen.tsx', import.meta.url), 'utf8');
  const subjectTopics = await readFile(new URL('../mobile/src/screens/SubjectTopicsScreen.tsx', import.meta.url), 'utf8');
  assert.match(screen, /api\.get\('\/learning\/subjects'\)/);
  assert.doesNotMatch(screen, /api\.get\('\/academic\/subjects'\)/);
  assert.match(screen, /Could not verify your available subjects/);
  assert.match(subjectTopics, /Call it even for package-only subjects whose subjects-table ID is null/);
  assert.ok(subjectTopics.includes("api.get(`/learning/ss1/lessons?subject_name=${encodeURIComponent(subjectName)}`)"));
  assert.match(subjectTopics, /Promise\.allSettled/);
  assert.match(subjectTopics, /combinedLoadError/);
  assert.match(subjectTopics, /Retry loading lessons/);
});

test('learning subject API scopes active student, school and class before projecting verified content', async () => {
  const route = await readFile(new URL('../backend/src/routes/learning.ts', import.meta.url), 'utf8');
  const handler = route.slice(route.indexOf("router.get('/subjects'"), route.indexOf("router.get('/topics'"));
  assert.match(handler, /requireRole\('student'\)/);
  assert.match(handler, /deleted_at IS NULL/);
  assert.match(handler, /t\.school_code=\$1/);
  assert.match(handler, /t\.class_name IS NULL OR t\.class_name=\$2/);
  assert.match(handler, /safePrimary4Topic/);
  assert.match(handler, /listStudentSs1Lessons/);
  assert.match(handler, /listStudentSs23Subjects/);
  assert.match(route, /source_reference: _sourceReference, source_file: _sourceFile/);
  assert.match(route, /WHERE \(t\.class_name=\$1 OR t\.class_name IS NULL\) AND t\.school_code=\$2/);
  assert.match(route, /class_name=\$2 OR class_name IS NULL/);
});

test('adaptive practice consumes validated cached lessons and never raw imported source_reference', async () => {
  const route = await readFile(new URL('../backend/src/routes/classPractice.ts', import.meta.url), 'utf8');
  const context = await readFile(new URL('../backend/src/services/studentPracticeContext.ts', import.meta.url), 'utf8');
  assert.match(route, /FROM curriculum_generated_lessons/);
  assert.match(route, /deleted_at IS NULL/);
  assert.match(route, /student\.school_code !== req\.user!\.school_code/);
  assert.match(route, /buildStudentPracticeContext/);
  assert.doesNotMatch(route, /topic\.source_reference/);
  assert.match(context, /CURRICULUM_LESSON_CACHE_UNAVAILABLE/);
  assert.match(context, /CURRICULUM_LESSON_REQUIRED/);
});
