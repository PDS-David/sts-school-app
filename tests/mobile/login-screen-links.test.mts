import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const login = readFileSync('mobile/src/screens/LoginScreen.tsx', 'utf8');
const adminUsers = readFileSync('mobile/src/screens/AdminUsersScreen.tsx', 'utf8');

test('the login screen offers only "New here? Create an account" for new users', () => {
  for (const removed of [
    'Choose school (only if your username is shared)',
    'Forgot admin password?',
    "Student, and don't have a login yet? Set up your account",
    'Staff, and have an activation code? Activate your account',
  ]) assert.ok(!login.includes(removed), `"${removed}" is gone`);
  for (const route of ['ForgotPassword', 'StudentSelfClaim', 'ActivateAccount']) {
    assert.ok(!login.includes(`navigate('${route}')`), `no link to ${route}`);
  }
  assert.match(login, /navigation\.navigate\('SelfRegister'\)/);
  assert.match(login, /New here\? Create an account/);
});

test('a shared username still gets the school picker when the server asks for it', () => {
  assert.match(login, /SCHOOL_REQUIRED/);
  assert.match(login, /setShowSchoolPicker\(true\)/);
});

test('admin user screens never point to the removed activation link', () => {
  assert.ok(!adminUsers.includes('"Activate your account"'), 'no instructions to use a link that no longer exists');
  assert.ok(!adminUsers.includes('reissue-activation-code'), 'pending accounts get a sign-in PIN instead');
  assert.match(adminUsers, /Issue Sign-in PIN/);
});
