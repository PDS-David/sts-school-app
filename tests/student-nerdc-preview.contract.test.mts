import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const route = await readFile(new URL('../backend/src/routes/learning.ts', import.meta.url), 'utf8');
const preview = await readFile(new URL('../mobile/src/screens/student/NerdcPreviewScreen.tsx', import.meta.url), 'utf8');
const learning = await readFile(new URL('../mobile/src/screens/student/StudentLearningScreen.tsx', import.meta.url), 'utf8');
const tabs = await readFile(new URL('../mobile/src/navigation/StudentTabs.tsx', import.meta.url), 'utf8');

test('student NERDC preview is authenticated, school-scoped, class-scoped and STAGED-only', () => {
  const start = route.indexOf("router.get('/nerdc/catalog'");
  const end = route.indexOf("router.get('/subjects'", start);
  assert.ok(start >= 0 && end > start, 'NERDC preview route must be registered before ordinary subject discovery');
  const handler = route.slice(start, end);
  assert.match(handler, /requirePerm\('topics\.read'\)/);
  assert.match(handler, /requireRole\('student'\)/);
  assert.match(handler, /resolveAuthenticatedStudent\(req\.user!\)/);
  assert.match(handler, /p\.school_code=\$1/);
  assert.match(handler, /p\.class_name=\$2/);
  assert.match(handler, /p\.status=\$3/);
  assert.match(handler, /'STAGED'/);
  assert.match(handler, /mode: 'PREVIEW_ONLY'/);
  assert.doesNotMatch(handler, /source_material\s*:/, 'raw source text must not be exposed by the catalogue endpoint');
});

test('NERDC preview is a separate browse-only mobile screen, not a learning-topic route', () => {
  assert.match(learning, /navigation\.navigate\(["']NerdcPreview["']\)/);
  assert.match(tabs, /name="NerdcPreview"/);
  assert.match(preview, /\/learning\/nerdc\/catalog/);
  assert.match(preview, /Reference preview only/);
  assert.doesNotMatch(preview, /\/learning\/topics\/.*\/(lesson|progress|complete)/);
});
