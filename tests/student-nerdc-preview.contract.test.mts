import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const route = await readFile(new URL('../backend/src/routes/nerdcPreview.ts', import.meta.url), 'utf8');
const app = await readFile(new URL('../backend/src/index.ts', import.meta.url), 'utf8');
const preview = await readFile(new URL('../mobile/src/screens/student/NerdcPreviewScreen.tsx', import.meta.url), 'utf8');
const learning = await readFile(new URL('../mobile/src/screens/student/StudentLearningScreen.tsx', import.meta.url), 'utf8');
const tabs = await readFile(new URL('../mobile/src/navigation/StudentTabs.tsx', import.meta.url), 'utf8');

test('student NERDC preview is authenticated, school-scoped, class-scoped and reference-only', () => {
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
  assert.match(handler, /P2_NERDC_PREVIEW_A/);
  assert.match(handler, /P2_NERDC_PREVIEW_B/);
  assert.match(handler, /JSS2_NERDC_PREVIEW/);
  assert.match(handler, /SS1_NERDC_PREVIEW/);
  assert.match(handler, /source_sha256: item\.source_sha256/);
  assert.match(handler, /mode: 'PREVIEW_ONLY'/);
  assert.doesNotMatch(handler, /source_material\s*:/, 'raw source text must not be exposed by the catalogue endpoint');
  assert.match(app, /app\.use\('\/learning\/nerdc', nerdcPreviewRouter\)/);
});

test('NERDC preview is a separate browse-only mobile screen, not a learning-topic route', () => {
  assert.match(learning, /navigation\.navigate\(["']NerdcPreview["']\)/);
  assert.match(tabs, /name="NerdcPreview"/);
  assert.match(preview, /\/learning\/nerdc\/catalog/);
  assert.match(preview, /Reference preview only/);
  assert.doesNotMatch(preview, /\/learning\/topics\/.*\/(lesson|progress|complete)/);
});
