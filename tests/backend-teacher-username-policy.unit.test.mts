// Unit tests for the teacher self-registration username policy
// (backend/src/utils/usernamePolicy.ts). Pure functions, no database.
//
// Policy under test (documented in usernamePolicy.ts):
//   * normalisation: strip leading/trailing SPACES, then lowercase — the same
//     rule as normalizeUsername() and the SQL expression lower(btrim(username));
//   * format: 3–30 characters; lowercase letters, digits, '.', '_' and '-';
//     must start and end with a letter or digit; no internal whitespace;
//   * reserved: system names and every username the admin console derives
//     from a class name (e.g. 'JSS 1' -> 'jss1'), in any school.
//
// Run: node --import tsx --test tests/backend-teacher-username-policy.unit.test.mts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizeUsername } from '../backend/src/utils/usernames.ts';
import {
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  classUsernameFromName,
  isReservedUsername,
  reservedUsernamesFromClassNames,
  validateTeacherSelfRegistrationUsername,
} from '../backend/src/utils/usernamePolicy.ts';

const ok = (raw: unknown) => {
  const result = validateTeacherSelfRegistrationUsername(raw);
  assert.equal(result.ok, true, `expected ${JSON.stringify(raw)} to be accepted: ${JSON.stringify(result)}`);
  return (result as { ok: true; username: string }).username;
};
const bad = (raw: unknown) => {
  const result = validateTeacherSelfRegistrationUsername(raw);
  assert.equal(result.ok, false, `expected ${JSON.stringify(raw)} to be rejected`);
  assert.ok(typeof (result as { ok: false; error: string }).error === 'string' && (result as { ok: false; error: string }).error.length > 0);
};

test('normalisation: surrounding spaces stripped and case folded, matching normalizeUsername()', () => {
  assert.equal(ok('  Mary.Jones  '), 'mary.jones');
  assert.equal(ok('MARY.JONES'), 'mary.jones');
  for (const raw of ['  Mary.Jones', 'Mary.Jones  ', 'MARY.JONES', ' mary.jones ']) {
    assert.equal(ok(raw), normalizeUsername(raw), `policy and normalizeUsername must agree for ${JSON.stringify(raw)}`);
  }
});

test('normalisation: case and whitespace variants collapse to one canonical value', () => {
  const variants = ['mary.jones', 'Mary.Jones', ' MARY.JONES ', '  mary.JONES'];
  assert.equal(new Set(variants.map(ok)).size, 1);
});

test('format: length limits are 3 to 30 characters inclusive', () => {
  assert.equal(USERNAME_MIN_LENGTH, 3);
  assert.equal(USERNAME_MAX_LENGTH, 30);
  bad('');
  bad('   ');
  bad('ab');
  ok('abc');
  ok('a'.repeat(30));
  bad('a'.repeat(31));
});

test('format: allowed characters are lowercase letters, digits, dot, underscore and hyphen', () => {
  ok('mr.adeyemi');
  ok('mr_adeyemi');
  ok('mr-adeyemi');
  ok('teacher2026x');
  ok('a.b.c');
  for (const raw of ['mary jones', 'mary\tjones', 'mary\njones', 'mary@school', 'mary!', "o'brien", 'mary/jones', 'mary,jones', 'mary+1', 'adéyemi', 'mary😀jones', 'ｍａｒｙｊ', 'mary jones', 'mary​jones']) {
    bad(raw);
  }
});

test('format: must start and end with a letter or digit', () => {
  for (const raw of ['.mary', 'mary.', '-mary', 'mary-', '_mary', 'mary_']) bad(raw);
  ok('m.y');
  ok('1abc');
  ok('abc1');
});

test('format: leading/trailing tab or newline is not silently trimmed to a valid name', () => {
  // SQL btrim() only strips spaces, so a name the SQL index could not see
  // identically must never be accepted by trimming other whitespace.
  bad('\tmary.jones');
  bad('mary.jones\n');
});

test('format: non-string input is rejected', () => {
  for (const raw of [undefined, null, 42, {}, [], true]) bad(raw);
});

test('reserved: system and role names are rejected after normalisation', () => {
  for (const raw of ['admin', 'Admin', ' ADMINISTRATOR ', 'root', 'system', 'support', 'teacher', 'teacher1', 'student', 'parent', 'finance', 'principal', 'davidadmin']) {
    const username = ok(raw); // format-valid on its own…
    assert.equal(isReservedUsername(username, new Set()), true, `${raw} should be reserved`);
  }
});

test('reserved: usernames derived from class names are rejected, whatever the spacing', () => {
  const classes = ['JSS 1', 'Primary 4', 'Pre-Nursery', 'SS 2', 'KG 1'];
  const reserved = reservedUsernamesFromClassNames(classes);
  for (const raw of ['jss1', 'JSS1', ' jss1 ', 'pry4', 'primary4', 'prenursery', 'ss2', 'kg1']) {
    assert.equal(isReservedUsername(ok(raw), reserved), true, `${raw} should be reserved`);
  }
  assert.equal(isReservedUsername('jss4', reserved), false, 'a class that does not exist is not reserved by the class list');
});

test('reserved: legacy PRY/Grade aliases are reserved even with no matching class row', () => {
  for (const raw of ['pry1', 'pry6', 'grade3']) assert.equal(isReservedUsername(ok(raw), new Set()), true, `${raw} should be reserved`);
});

test('reserved: ordinary names that merely resemble reserved words are allowed', () => {
  const reserved = reservedUsernamesFromClassNames(['JSS 1', 'Primary 4']);
  for (const raw of ['jss1.mary', 'mary.jss1', 'admin.mary', 'primary4', 'primary4x', 'teacher.sam', 'tup-123456789']) {
    assert.equal(isReservedUsername(ok(raw), reserved), false, `${raw} should not be reserved`);
  }
});

test('classUsernameFromName matches the admin console derivation exactly', () => {
  assert.equal(classUsernameFromName('JSS 1'), 'jss1');
  assert.equal(classUsernameFromName('PRY 1'), 'pry1');
  assert.equal(classUsernameFromName('Pre-Nursery'), 'prenursery');
  assert.equal(classUsernameFromName('  Primary   4 '), 'pry4');
  // Single source of truth (Task 5B Stage 1): admin.ts imports this derivation
  // instead of keeping a private copy, so the two can no longer drift apart.
  const adminSource = readFileSync(new URL('../backend/src/routes/admin.ts', import.meta.url), 'utf8');
  assert.match(adminSource, /import \{ classUsernameFromName \} from '\.\.\/utils\/usernamePolicy\.js';/, 'admin.ts must import classUsernameFromName');
  assert.match(adminSource, /const classTeacherUsername = classUsernameFromName;/, 'admin.ts must alias the shared derivation');
  assert.ok(!adminSource.includes("className.toLowerCase().replace(/[^a-z0-9]/g, '')"), 'admin.ts must not keep its own copy of the derivation');
  const policySource = readFileSync(new URL('../backend/src/utils/usernamePolicy.ts', import.meta.url), 'utf8');
  assert.ok(policySource.includes("className.toLowerCase().replace(/[^a-z0-9]/g, '')"), 'usernamePolicy.ts owns the derivation');
});
