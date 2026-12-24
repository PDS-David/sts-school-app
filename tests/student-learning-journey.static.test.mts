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
  assert.match(handler, /t\.school_code=\$1/);
  assert.match(handler, /t\.class_name IS NULL OR t\.class_name=\$2/);
  assert.match(handler, /safePrimary4Topic/);
  assert.match(handler, /listStudentSs1Lessons/);
  assert.match(handler, /listStudentSs23Subjects/);
  assert.match(route, /source_reference: _sourceReference, source_file: _sourceFile/);
  assert.match(route, /WHERE \(t\.class_name=\$1 OR t\.class_name IS NULL\) AND t\.school_code=\$2/);
  assert.match(route, /class_name=\$2 OR class_name IS NULL/);
});

test('active NERDC JSS1 packages replace legacy topic rows in the student subject and topic lists without inventing term allocation', async () => {
  const route = await readFile(new URL('../backend/src/routes/learning.ts', import.meta.url), 'utf8');
  const subjectHandler = route.slice(route.indexOf("router.get('/subjects'"), route.indexOf("router.get('/topics'"));
  const topicHandler = route.slice(route.indexOf("router.get('/topics'"), route.indexOf("router.post('/topics/:id/lesson'"));
  assert.match(subjectHandler, /t\.curriculum_source='LEGACY'/);
  assert.match(subjectHandler, /FROM nerdc_curriculum_packages active_package/);
  assert.match(subjectHandler, /active_package\.status='ACTIVE'/);
  assert.match(topicHandler, /t\.curriculum_source='LEGACY'/);
  assert.match(topicHandler, /FROM nerdc_curriculum_packages active_package/);
  assert.match(topicHandler, /active_package\.status='ACTIVE'/);
  assert.match(route, /termPinAllowsTopic\(topic\.term_label, redeemedTerms, pinEnforced, currentTermLabel/);
  assert.match(route, /termPinAllowsTopic\(group\[0\]\.term_label, redeemedTermLabels, pinEnforced, currentTermLabel/);
  assert.match(route, /SELECT name FROM terms WHERE school_code=\$1 AND is_current=true/);
  assert.match(route, /term_label IS NOT DISTINCT FROM \$3/);
  assert.match(route, /superseded_by_active_package/);
  assert.equal((route.match(/WHERE t\.id=\$1\s+AND NOT/g) ?? []).length, 2);
  assert.equal((route.match(/term_label IS NOT DISTINCT FROM \$3/g) ?? []).length, 2);
  assert.match(route, /t\.curriculum_source='LEGACY'/);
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

test('student curriculum APIs enforce authenticated school-to-roster identity, including direct progress writes', async () => {
  const route = await readFile(new URL('../backend/src/routes/learning.ts', import.meta.url), 'utf8');
  assert.match(route, /function resolveAuthenticatedStudent/);
  assert.match(route, /deleted_at IS NULL/);
  assert.match(route, /student\.school_code !== user\.school_code/);
  for (const endpoint of [
    "router.get('/topics'",
    "router.post('/topics/:id/lesson'",
    "router.post('/topics/:id/progress'",
    "router.post('/topics/:id/complete'",
  ]) {
    const start = route.indexOf(endpoint);
    assert.notEqual(start, -1, endpoint + ' exists');
    const body = route.slice(start, start + 5000);
    assert.match(body, /resolveAuthenticatedStudent/);
  }
});

test('lesson generation reports whether its cache persisted and the UI does not promise unavailable adaptive practice', async () => {
  const route = await readFile(new URL('../backend/src/routes/learning.ts', import.meta.url), 'utf8');
  const cache = await readFile(new URL('../backend/src/services/curriculumLessonCache.ts', import.meta.url), 'utf8');
  const screen = await readFile(new URL('../mobile/src/screens/TopicDetailScreen.tsx', import.meta.url), 'utf8');
  assert.match(cache, /persisted: cacheAvailable/);
  assert.match(route, /lesson_persisted: lessonPersisted/);
  assert.match(route, /practice_available: lessonPersisted/);
  assert.match(screen, /setPracticeAvailable\(data\.practice_available !== false\)/);
  assert.match(screen, /saved lesson context is not available for adaptive practice yet/);
});

test('all adaptive-practice endpoints reject a mismatched student account and roster school', async () => {
  const route = await readFile(new URL('../backend/src/routes/classPractice.ts', import.meta.url), 'utf8');
  assert.match(route, /SELECT school_code FROM students WHERE user_id=\$1 AND deleted_at IS NULL/);
  assert.match(route, /student\.school_code !== req\.user!\.school_code/);
  assert.match(route, /router\.use\(async \(req, res, next\)/);
});

test('SS1 and SS2/SS3 package lesson routes are restricted to secondary-school student accounts', async () => {
  const route = await readFile(new URL('../backend/src/routes/learning.ts', import.meta.url), 'utf8');
  const ss1 = route.slice(route.indexOf('async function ss1StudentId'), route.indexOf('async function redeemedSs1Terms'));
  const ss23 = route.slice(route.indexOf('async function ss23StudentContext'), route.indexOf('async function redeemedSs23Terms'));
  assert.match(ss1, /user\.school_code !== 'secondary'/);
  assert.match(ss23, /user\.school_code !== 'secondary'/);
  assert.match(ss1, /resolveAuthenticatedStudent/);
  assert.match(ss23, /resolveAuthenticatedStudent/);
});

test('student AI lesson and adaptive-practice requests allow realistic generation time', async () => {
  const topic = await readFile(new URL('../mobile/src/screens/TopicDetailScreen.tsx', import.meta.url), 'utf8');
  const ss1 = await readFile(new URL('../mobile/src/screens/Ss1PackageLessonScreen.tsx', import.meta.url), 'utf8');
  const ss23 = await readFile(new URL('../mobile/src/screens/Ss23PackageLessonScreen.tsx', import.meta.url), 'utf8');
  const practice = await readFile(new URL('../mobile/src/screens/student/ClassPracticeScreen.tsx', import.meta.url), 'utf8');
  assert.ok(topic.includes("api.post(`/learning/topics/${topic.id}/lesson`, undefined, { timeout: 90_000, _skipOfflineQueue: true } as any)"));
  assert.ok(ss1.includes("api.post(`/learning/ss1/lessons/${encodeURIComponent(lesson.id)}/generate`, undefined, { timeout: 90_000, _skipOfflineQueue: true } as any)"));
  assert.ok(ss23.includes("api.post(`/learning/ss23/units/${encodeURIComponent(lesson.id)}/generate`, undefined, { timeout: 90_000, _skipOfflineQueue: true } as any)"));
  assert.match(practice, /api\.post\('\/class-practice\/sets',\s*\{topic_id:Number\(requestedTopicId\),class_name:topic\.class_name\?\?null,subject_id:Number\(topic\.subject_id\),subject_name:topic\.subject_name,topic_title:topic\.title\},\s*\{timeout:90_000,_skipOfflineQueue:true\}/);
  assert.match(topic, /topics\/\$\{topic\.id\}\/lesson`, undefined, \{ timeout: 90_000, _skipOfflineQueue: true \}/);
  assert.match(topic, /topics\/\$\{topic\.id\}\/progress`, undefined, \{ _skipOfflineQueue: true \}/);
  assert.match(ss1, /\/generate`, undefined, \{ timeout: 90_000, _skipOfflineQueue: true \}/);
  assert.match(ss1, /\/progress`, undefined, \{ _skipOfflineQueue: true \}/);
  assert.match(ss23, /\/generate`, undefined, \{ timeout: 90_000, _skipOfflineQueue: true \}/);
  assert.match(ss23, /\/progress`, undefined, \{ _skipOfflineQueue: true \}/);
});



test('student home opens the verified curriculum independently of optional school resources', async () => {
  const home = await readFile(new URL('../mobile/src/screens/student/StudentHomeScreen.tsx', import.meta.url), 'utf8');
  const tabs = await readFile(new URL('../mobile/src/navigation/StudentTabs.tsx', import.meta.url), 'utf8');
  assert.ok(home.includes("api.get('/learning/subjects')"));
  assert.ok(home.includes('Your curriculum is ready to explore'));
  assert.ok(home.includes('Open my learning subjects'));
  assert.ok(home.includes("navigate('LearningTab')"));
  assert.ok(home.includes('No additional school resources have been shared yet'));
  assert.ok(tabs.includes('name="LearningHome" component={StudentLearningScreen}'));
});

test('student home recent results use online learning submissions and never the physical report roster', async () => {
  const home = await readFile(new URL('../mobile/src/screens/student/StudentHomeScreen.tsx', import.meta.url), 'utf8');
  assert.ok(home.includes("api.get('/learning/assessments')"));
  assert.ok(home.includes('already_submitted'));
  assert.ok(home.includes('assessment.my_score'));
  assert.ok(home.includes('assessment.total_marks'));
  assert.ok(home.includes('Submitted — marking pending'));
  assert.equal(home.includes('/scores/report/'), false);
  assert.equal(home.includes("api.get('/students/me')"), false);
  assert.ok(home.includes('You have not submitted an online assessment yet'));
});

test('student Results screen shows online assessment submissions without requiring physical report-roster membership', async () => {
  const screen = await readFile(new URL('../mobile/src/screens/MyResultsScreen.tsx', import.meta.url), 'utf8');
  const studentBranch = screen.slice(screen.indexOf("} else if (user?.role === 'student')"), screen.indexOf("} else if ((user?.role === 'admin' || user?.role === 'teacher')"));
  assert.ok(studentBranch.includes("api.get('/students/me')"));
  assert.ok(studentBranch.includes('has_physical_report_roster'));
  assert.ok(studentBranch.includes("api.get('/learning/assessments')"));
  assert.ok(studentBranch.includes('/scores/report/'));
  assert.ok(screen.includes('My Online Assessment Results'));
  assert.ok(screen.includes('Physical school report cards are managed separately'));
  assert.ok(screen.includes('Marking pending'));
  assert.ok(screen.includes('Go to assessments'));
});
