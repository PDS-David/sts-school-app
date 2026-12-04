import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  parseLoginSchools, loginErrorMessage, GENERIC_LOGIN_FAILURE, SCHOOL_REQUIRED_FALLBACK,
} from '../../mobile/src/api/loginForm.ts';

test('parseLoginSchools keeps well-formed schools in order and drops junk and duplicates', () => {
  assert.deepEqual(parseLoginSchools({ schools: [
    { code: 'primary', name: 'Primary School' },
    { code: ' secondary ', name: ' Secondary School ' },
    { code: 'primary', name: 'Duplicate' },
    { code: '', name: 'No code' },
    { name: 'Missing code' },
    null,
    { code: 'x' },
  ] }), [
    { code: 'primary', name: 'Primary School' },
    { code: 'secondary', name: 'Secondary School' },
    { code: 'x', name: 'x' },
  ]);
  for (const bad of [undefined, null, {}, { schools: 'nope' }, [], 'x']) assert.deepEqual(parseLoginSchools(bad), []);
});

test('loginErrorMessage: 409 SCHOOL_REQUIRED shows the school prompt; other statuses are unchanged', () => {
  const err = (status: number, data?: unknown) => ({ response: { status, data } });
  assert.equal(loginErrorMessage(err(409, { code: 'SCHOOL_REQUIRED', error: 'Pick your school.' })), 'Pick your school.');
  assert.equal(loginErrorMessage(err(409, { code: 'SCHOOL_REQUIRED' })), SCHOOL_REQUIRED_FALLBACK);
  assert.equal(loginErrorMessage(err(409, { error: 'Something else' })), GENERIC_LOGIN_FAILURE);
  assert.equal(loginErrorMessage(err(401, { error: 'x' })), GENERIC_LOGIN_FAILURE);
  assert.equal(loginErrorMessage(err(403, { error: 'Account is deactivated.' })), 'Account is deactivated.');
});

test('LoginScreen loads schools from the backend and no longer hardcodes school choices', () => {
  const src = readFileSync(resolve('mobile/src/screens/LoginScreen.tsx'), 'utf8');
  assert.match(src, /api\.get\('\/auth\/login-schools'\)/);
  assert.doesNotMatch(src, /Picker\.Item[^\n]*value="(primary|secondary)"/);
  assert.match(src, /school_code: schoolCode \|\| undefined/);
  assert.match(src, /showSchoolPicker/);
  assert.match(src, /SCHOOL_REQUIRED/);
  assert.doesNotMatch(src, /useEffect/);
});
