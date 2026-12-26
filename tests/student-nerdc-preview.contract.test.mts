import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const route = await readFile(new URL('../backend/src/routes/nerdcPreview.ts', import.meta.url), 'utf8');
const app = await readFile(new URL('../backend/src/index.ts', import.meta.url), 'utf8');
const preview = await readFile(new URL('../mobile/src/screens/student/NerdcPreviewScreen.tsx', import.meta.url), 'utf8');
const learning = await readFile(new URL('../mobile/src/screens/student/StudentLearningScreen.tsx', import.meta.url), 'utf8');
const tabs = await readFile(new URL('../mobile/src/navigation/StudentTabs.tsx', import.meta.url), 'utf8');

test('student NERDC catalogue is authenticated, school-scoped and class-scoped without activating terms', () => {
  const start = route.indexOf("router.get('/catalog'");
  assert.ok(start >= 0, 'dedicated NERDC preview route must be registered');
  const handler = route.slice(start);
  assert.match(route, /router\.use\(requireAuth, denyTeacherAccess\)/);
  assert.match(handler, /requirePerm\('topics\.read'\)/);
  assert.match(handler, /requireRole\('student'\)/);
  assert.match(handler, /students WHERE user_id=\$1 AND deleted_at IS NULL/);
  assert.match(handler, /student\.school_code !== req\.user\.school_code/);
  assert.match(handler, /p\.school_code=\$1/);
  assert.match(handler, /p\.class_name=\$2/);
  assert.match(handler, /p\.status=\$3/);
  assert.match(handler, /'STAGED'/, 'database-backed preview may only expose staged reference packages');
  assert.match(handler, /student\.class_name === 'Primary 2'/, 'P2 source-verified bundles remain visible without a database staging write');
  assert.match(handler, /student\.class_name === 'JSS 2' \|\| student\.class_name === 'JSS2'/, 'JSS2 source-verified bundles remain visible without a database staging write');
  assert.match(handler, /student\.class_name === 'SS1' \|\| student\.class_name === 'SS 1'/, 'SS1 source-verified bundles remain visible without a database staging write');
  assert.match(handler, /student\.class_name === 'SS2' \|\| student\.class_name === 'SS 2'/, 'SS2 source-verified bundles remain visible without a database staging write');
  assert.match(handler, /P2_NERDC_PREVIEW_A/);
  assert.match(handler, /P2_NERDC_PREVIEW_B/);
  assert.match(handler, /JSS2_NERDC_PREVIEW/);
  assert.match(handler, /SS1_NERDC_PREVIEW/);
  assert.match(handler, /SS1_OWNER_ARCHIVE_NERDC_PREVIEW/);
  assert.match(handler, /SS2_OWNER_ARCHIVE_NERDC_PREVIEW/);
  assert.match(handler, /student_curriculum_lesson_progress/);
  assert.match(handler, /completed_at, practice_attempts, weak_areas/);
  assert.match(handler, /last_practice/);
  assert.match(handler, /uniqueStaticPackages/);
  assert.match(handler, /source_sha256: item\.source_sha256/);
  assert.match(handler, /mode: 'PREVIEW_ONLY'/);
  assert.doesNotMatch(handler, /source_material\s*:/, 'raw source text must not be exposed by the catalogue endpoint');
  assert.match(app, /app\.use\('\/learning\/nerdc', nerdcPreviewRouter\)/);
});

test('NERDC reference screen supports AI lessons, marked practice and saved completion separately from active package topics', () => {
  assert.match(learning, /navigation\.navigate\(["']NerdcPreview["']\)/);
  assert.match(tabs, /name="NerdcPreview"/);
  assert.match(preview, /\/learning\/nerdc\/catalog/);
  assert.match(preview, /Official curriculum reference and AI study/);
  assert.match(preview, /\/learning\/nerdc\/topics\//);
  assert.match(preview, /Submit and mark practice/);
  assert.match(preview, /Retry missed questions/);
  assert.match(preview, /Mark lesson complete/);
  assert.doesNotMatch(preview, /\/learning\/topics\/.*\/(lesson|progress|complete)/);
});
