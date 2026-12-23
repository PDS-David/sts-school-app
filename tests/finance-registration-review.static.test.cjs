const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const screen = fs.readFileSync('mobile/src/screens/admin/RegistrationReviewScreen.tsx', 'utf8');
const tabs = fs.readFileSync('mobile/src/navigation/FinanceAdminTabs.tsx', 'utf8');
const more = fs.readFileSync('mobile/src/screens/admin/FinanceAdminMoreScreen.tsx', 'utf8');
const client = fs.readFileSync('mobile/src/api/client.ts', 'utf8');

test('DEF-009: Finance Admin has a Registrations screen reachable from More', () => {
  assert.match(tabs, /name="RegistrationReview" component=\{RegistrationReviewScreen\}/);
  assert.match(more, /navigation\.navigate\('RegistrationReview'\)/);
});

test('DEF-009: the screen uses only the narrow /registrations API, never the Operations-only /admin API', () => {
  assert.match(screen, /api\.get\('\/registrations\/pending'\)/);
  assert.match(screen, /api\.post\(`\/registrations\/\$\{u\.id\}\/approve`/);
  assert.match(screen, /api\.post\(`\/registrations\/\$\{u\.id\}\/reject`, \{ reason: text \}\)/);
  assert.doesNotMatch(screen, /['"`]\/admin\//);
});

test('DEF-009: rejection needs a written reason before the button is enabled', () => {
  assert.match(screen, /disabled=\{reason\.trim\(\)\.length < 3\}/);
});

test('DEF-009: decisions are never queued offline, so a failed decision cannot look successful', () => {
  const m = client.match(/\/\^\\\/registrations\(\?:\\\/\.\*\)\?\(\?:\\\?\|\$\)\/\.test\(url\)/);
  assert.ok(m, 'client.ts must list /registrations in the never-queue exclusions');
  const rx = /^\/registrations(?:\/.*)?(?:\?|$)/;
  for (const u of ['/registrations/pending', '/registrations/abc/approve', '/registrations/abc/reject']) assert.ok(rx.test(u), u);
  assert.match(screen, /Nothing was changed/);
});

const students = fs.readFileSync('backend/src/routes/students.ts', 'utf8');
const finance = fs.readFileSync('backend/src/routes/finance.ts', 'utf8');

test('Finance Admin student lookup returns invoice-minimum fields only', () => {
  assert.match(students, /const financeProjection = 's\.id,s\.full_name,rrm\.class_name AS class_name,s\.school_code'/);
  assert.match(students, /if \(user\.role === 'finance_admin'\)\s*\{\s*return res\.status\(403\)/);
  assert.doesNotMatch(students.match(/const financeProjection[\s\S]*?;/)?.[0] ?? '', /date_of_birth|gender|parents|phone|email/);
});

test('Finance Admin finance APIs require and enforce the selected campus', () => {
  assert.match(finance, /async function selectedFinanceSchool/);
  assert.ok(finance.includes('sql += ` AND st.school_code=$${params.length}`;'), 'invoice list must bind the selected campus as a SQL parameter');
  assert.match(finance, /student\.school_code !== selectedSchool/);
  assert.match(finance, /WHERE i\.id=\$1 AND st\.school_code=\$2/);
  assert.match(finance, /auditInTransaction/);
});

const academic = fs.readFileSync('backend/src/routes/academic.ts', 'utf8');
const financeScreen = fs.readFileSync('mobile/src/screens/FinanceScreen.tsx', 'utf8');

test('Finance Admin student and term lookups are pinned to the selected campus', () => {
  assert.match(students, /const selectedSchool = req\.header\('x-school-code'\)/);
  assert.match(students, /selectedSchool !== effectiveSchool/);
  assert.match(academic, /const selectedSchool = req\.header\('x-school-code'\)/);
  assert.match(academic, /requested !== selectedSchool/);
  assert.equal((financeScreen.match(/headers: isFinanceAdmin && schoolCode \? \{ 'x-school-code': schoolCode \} : undefined/g) ?? []).length, 2);
});
