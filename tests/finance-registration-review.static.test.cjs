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
