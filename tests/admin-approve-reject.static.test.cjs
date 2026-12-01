const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const admin = fs.readFileSync('backend/src/routes/admin.ts', 'utf8');
const screen = fs.readFileSync('mobile/src/screens/AdminUsersScreen.tsx', 'utf8');
const section = (start, end) => admin.slice(admin.indexOf(start), admin.indexOf(end));

test('DEF-006: approve only accepts a genuinely pending, active account', () => {
  const approve = section("router.post('/users/:id/approve'", "router.post('/users/:id/reject'");
  assert.match(approve, /if \(!target\.pending_admin_review\) return \{ conflict:/);
  assert.match(approve, /if \(!target\.is_active\) return \{ conflict:/);
  assert.match(approve, /res\.status\(409\)/);
  assert.match(approve, /\(\$2::text IS NULL OR school_code=\$2\)/); // school scope kept
});

test('DEF-006: reject is school-scoped, pending-only, non-destructive, audited and revokes sessions', () => {
  const reject = section("router.post('/users/:id/reject'", "router.delete('/users/:id'");
  assert.match(reject, /\(\$2::text IS NULL OR school_code=\$2\)/);
  assert.match(reject, /if \(!target\.pending_admin_review\)/);
  assert.match(reject, /is_active=FALSE/);
  assert.doesNotMatch(reject, /DELETE FROM/);
  assert.match(reject, /revokeUserSessions\(/);
  assert.match(reject, /reject_self_registered_user/);
});

test('DEF-006: admin Users screen offers a confirmed Reject action for pending accounts only', () => {
  assert.match(screen, /\/admin\/users\/\$\{u\.id\}\/reject/);
  assert.match(screen, /actionsUser\?\.pending_admin_review && actionsUser\?\.is_active && \(\s*<TouchableOpacity[\s\S]{0,300}handleReject/);
  assert.match(screen, /title: 'Reject Registration'/);
});
