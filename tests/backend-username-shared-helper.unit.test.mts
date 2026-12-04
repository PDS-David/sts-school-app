// Unit tests for the shared username helpers (Task 5B Stage 1):
//   backend/src/utils/usernames.ts        - the ONE normaliser
//   backend/src/utils/usernamePolicy.ts   - format + reserved-name policy built on it
// plus source guards that fail if a competing normaliser or a second copy of
// the unique-violation mapping appears. No database.
//
// Run: node --import tsx --test tests/backend-username-shared-helper.unit.test.mts
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { accountKeyFor, normalizeUsername } from '../backend/src/utils/usernames.ts';
import {
  classUsernameFromName,
  isReservedUsername,
  reservedUsernamesFromClassNames,
  validateTeacherSelfRegistrationUsername,
} from '../backend/src/utils/usernamePolicy.ts';

const root = new URL('..', import.meta.url).pathname;
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

// ── normalisation ────────────────────────────────────────────────────────────

test('normalizeUsername: strips surrounding SPACES only and lowercases (== SQL lower(btrim(x)))', () => {
  assert.equal(normalizeUsername('  Mary.Jones  '), 'mary.jones');
  assert.equal(normalizeUsername('MARY'), 'mary');
  assert.equal(normalizeUsername('a b'), 'a b', 'internal spaces are kept (validation rejects them, normalisation does not repair them)');
  assert.equal(normalizeUsername('   '), '');
  assert.equal(normalizeUsername(''), '');
  // btrim() removes spaces only. Tabs/newlines must survive so the JS value matches what SQL sees.
  assert.equal(normalizeUsername('\tmary'), '\tmary');
  assert.equal(normalizeUsername('mary\n'), 'mary\n');
  assert.equal(normalizeUsername(' \t mary'), '\t mary');
});

test('normalizeUsername: idempotent', () => {
  for (const raw of ['  Mary.Jones  ', 'ADMIN', '\tX ', '', '   ', 'a.b-c_d']) {
    const once = normalizeUsername(raw);
    assert.equal(normalizeUsername(once), once, JSON.stringify(raw));
  }
});

test('accountKeyFor: derived from the normalised username, so case/space variants share one throttle key', () => {
  const k = accountKeyFor('mary.jones');
  for (const variant of ['Mary.Jones', '  MARY.JONES ', ' mary.jones']) assert.equal(accountKeyFor(variant), k);
  assert.notEqual(accountKeyFor('mary.jones2'), k);
  assert.match(k, /^[0-9a-f]{64}$/);
});

test('the teacher policy normalises through normalizeUsername (no second rule)', () => {
  for (const raw of ['  Mary.Jones', 'MARY.JONES  ', ' mary.jones ', 'Mr_Adeyemi', 'T-1000']) {
    const r = validateTeacherSelfRegistrationUsername(raw);
    assert.equal(r.ok, true, raw);
    assert.equal((r as { ok: true; username: string }).username, normalizeUsername(raw));
  }
});

// ── policy enforcement ───────────────────────────────────────────────────────

test('policy: boundary lengths and first/last-character rules together', () => {
  const ok = (s: string) => validateTeacherSelfRegistrationUsername(s).ok;
  assert.equal(ok('abc'), true);
  assert.equal(ok('a'.repeat(30)), true);
  assert.equal(ok('a'.repeat(31)), false);
  assert.equal(ok('a.c'), true);
  assert.equal(ok('a.'), false, 'too short AND bad end');
  assert.equal(ok('.ab'), false);
  assert.equal(ok('ab-'), false);
  // length is measured AFTER normalisation: padding spaces do not count
  assert.equal(ok(`  ${'a'.repeat(30)}  `), true);
  assert.equal(ok(`  ${'a'.repeat(31)}  `), false);
  assert.equal(ok('  ab  '), false);
});

test('policy: non-ASCII, lookalike and control characters are rejected', () => {
  for (const raw of ['mаry.jones' /* Cyrillic а */, 'mary.jones\u200b', 'mary\u00a0jones', 'ＭＡＲＹ', 'mary\u0000x', 'İbrahim', 'mary.jones\r']) {
    assert.equal(validateTeacherSelfRegistrationUsername(raw).ok, false, JSON.stringify(raw));
  }
});

test('reserved: separators cannot be used to dodge a reserved word', () => {
  const none = new Set<string>();
  for (const raw of ['a.d.m.i.n', 'ad-min', 'ro_ot', 'sys.tem', 'tea-cher', 'head.master', 'finance.admin', 't.e.a.c.h.e.r.1']) {
    assert.equal(isReservedUsername(raw, none), true, raw);
  }
});

test('reserved: role word plus digits is reserved, role word plus anything else is not', () => {
  const none = new Set<string>();
  for (const raw of ['teacher1', 'admin2', 'student007', 'parent12', 'principal9', 'finance3', 'administrator10']) {
    assert.equal(isReservedUsername(raw, none), true, raw);
  }
  for (const raw of ['teacher.sam', 'admin-mary', 'parentx', 'studentship', 'rootbeer', 'systematic', 'supportive']) {
    assert.equal(isReservedUsername(raw, none), false, raw);
  }
});

test('reserved: legacy PRY/Primary/Grade class aliases are one or two digits only', () => {
  const none = new Set<string>();
  for (const raw of ['pry1', 'pry6', 'pry12', 'primary1', 'primary6', 'grade1', 'grade10', 'pry.1', 'grade-3']) assert.equal(isReservedUsername(raw, none), true, raw);
  for (const raw of ['pry123', 'primary7', 'grade100', 'pry', 'grade', 'pryx', 'gradeA']) assert.equal(isReservedUsername(raw, none), false, raw);
});

test('reserved: class-derived names match with or without separators, across any school\'s class list', () => {
  const classes = ['JSS 1', 'Primary 4', 'Pre-Nursery', 'SS 2', 'Nursery 1', 'PRY 3'];
  const reserved = reservedUsernamesFromClassNames(classes);
  assert.deepEqual([...reserved].sort(), ['jss1', 'nursery1', 'prenursery', 'primary4', 'pry3', 'pry4', 'ss2']);
  for (const raw of ['jss1', 'jss.1', 'jss-1', 'jss_1', 'pre.nursery', 'pre_nursery', 'primary.4', 'ss-2', 'nursery.1']) {
    assert.equal(isReservedUsername(raw, reserved), true, raw);
  }
  for (const raw of ['jss10', 'jss.1x', 'mary.jss1', 'jss2']) assert.equal(isReservedUsername(raw, reserved), false, raw);
});

test('reservedUsernamesFromClassNames: ignores empty/odd names and de-duplicates', () => {
  const set = reservedUsernamesFromClassNames(['', '   ', '---', 'JSS 1', 'jss-1', 'J S S 1']);
  assert.deepEqual([...set], ['jss1']);
  assert.equal(reservedUsernamesFromClassNames([]).size, 0);
  assert.deepEqual([...reservedUsernamesFromClassNames([42 as unknown as string])], ['42']);
});

test('classUsernameFromName: exact derivation used by the admin console', () => {
  assert.equal(classUsernameFromName('JSS 1'), 'jss1');
  assert.equal(classUsernameFromName('Pre-Nursery'), 'prenursery');
  assert.equal(classUsernameFromName('  Primary   4 '), 'pry4');
  assert.equal(classUsernameFromName('---'), '');
});

test('policy: a reserved name is still FORMAT-valid, so rejection is by the reserved check, not by format', () => {
  for (const raw of ['admin', 'jss1', 'pry3', 'teacher12']) {
    assert.equal(validateTeacherSelfRegistrationUsername(raw).ok, true, raw);
  }
});

// ── single-source guards ─────────────────────────────────────────────────────

function sourceFiles(dir: string): string[] {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return sourceFiles(rel);
    return entry.name.endsWith('.ts') ? [rel] : [];
  });
}

test('guard: usernames.ts is the only normalizeUsername definition in request-serving code', () => {
  // backend/src/db/*.ts are offline operator CLIs with their own, separately
  // governed username rules (e.g. createStagingAdmin.ts) and are out of scope.
  const definers = [...sourceFiles('backend/src/routes'), ...sourceFiles('backend/src/utils'), ...sourceFiles('backend/src/middleware')]
    .filter((f) => /\bfunction\s+normalizeUsername\b|\bconst\s+normalizeUsername\s*=/.test(read(f)));
  assert.deepEqual(definers, ['backend/src/utils/usernames.ts']);
});

test('guard: policy and self-registration build on the shared helpers', () => {
  assert.match(read('backend/src/utils/usernamePolicy.ts'), /import \{ normalizeUsername \} from '\.\/usernames\.js';/);
  const reg = read('backend/src/utils/selfRegistration.ts');
  assert.match(reg, /import \{ normalizeUsername \} from '\.\/usernames\.js';/);
  assert.match(reg, /import \{ isUsernameUniqueViolation \} from '\.\/dbUniqueErrors\.js';/);
  assert.ok(!/USERNAME_UNIQUE_INDEXES/.test(reg), 'selfRegistration.ts must not keep its own copy of the username index list');
  assert.ok(!/function isUsernameUniqueViolation/.test(reg), 'selfRegistration.ts must not redefine the unique-violation check');
});

test('guard: the global error handler no longer parses "Key (column)" out of detail by regex', () => {
  const index = read('backend/src/index.ts');
  assert.match(index, /uniqueViolationMessage\(err\)/);
  const beforeForeignKeyBranch = index.slice(0, index.indexOf('foreign_key_violation'));
  assert.ok(!beforeForeignKeyBranch.includes('Key \\('), 'the fragile unique-violation regex must be gone');
});
