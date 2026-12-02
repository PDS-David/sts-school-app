const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const admin = fs.readFileSync('backend/src/routes/admin.ts', 'utf8');
const decisions = fs.readFileSync('backend/src/utils/registrationDecisions.ts', 'utf8');
const screen = fs.readFileSync('mobile/src/screens/AdminUsersScreen.tsx', 'utf8');
const section = (start, end) => admin.slice(admin.indexOf(start), admin.indexOf(end));

test('DEF-006: approve only accepts a genuinely pending, active account', () => {
  const approve = decisions.slice(decisions.indexOf('export async function approveRegistration'), decisions.indexOf('export async function rejectRegistration'));
  assert.match(approve, /if \(!target\.pending_admin_review\) return \{ conflict:/);
  assert.match(approve, /if \(!target\.is_active\) return \{ conflict:/);
  assert.match(approve, /status: 409/);
  assert.match(approve, /\(\$2::text IS NULL OR school_code=\$2\)/); // school scope kept
});

test('DEF-006: reject is school-scoped, pending-only, non-destructive, audited and revokes sessions', () => {
  const reject = decisions.slice(decisions.indexOf('export async function rejectRegistration'));
  assert.match(reject, /\(\$2::text IS NULL OR school_code=\$2\)/);
  assert.match(reject, /if \(!target\.pending_admin_review\)/);
  assert.match(reject, /is_active=FALSE/);
  assert.doesNotMatch(reject, /DELETE FROM/);
  assert.match(reject, /revokeUserSessions\(/);
  assert.match(reject, /reject_self_registered_user/);
  assert.ok(reject.indexOf('reason.length < 3') < reject.indexOf('withTransaction'));
});

test('DEF-006: the /admin routes delegate to the shared decision logic', () => {
  assert.match(admin, /router\.post\('\/users\/:id\/approve'[\s\S]{0,200}approveRegistration\(/);
  assert.match(admin, /router\.post\('\/users\/:id\/reject'[\s\S]{0,200}rejectRegistration\(/);
});

test('DEF-006: admin Users screen offers a Reject action for pending accounts only and requires a reason', () => {
  assert.match(screen, /\/admin\/users\/\$\{rejectTarget\.id\}\/reject/);
  assert.match(screen, /\{ reason: rejectReason\.trim\(\) \}/);
  assert.match(screen, /actionsUser\?\.pending_admin_review && actionsUser\?\.is_active && \(\s*<TouchableOpacity[\s\S]{0,300}handleReject/);
  assert.match(screen, /Reject Registration/);
  assert.match(screen, /disabled=\{rejectReason\.trim\(\)\.length < 3\}/);
});
