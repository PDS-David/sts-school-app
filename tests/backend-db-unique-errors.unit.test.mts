// Unit tests for backend/src/utils/dbUniqueErrors.ts (Task 5B Stage 1).
// Pure functions, no database. Error objects mirror what the `pg` driver
// produces; backend-db-unique-errors.integration.test.mts proves the same
// shapes against a real PostgreSQL server.
//
// Run: node --import tsx --test tests/backend-db-unique-errors.unit.test.mts
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  USERNAME_UNIQUE_CONSTRAINTS,
  isUniqueViolation,
  isUniqueViolationOf,
  isUsernameUniqueViolation,
  mapUniqueViolation,
  parseKeyEntries,
  parseUniqueViolation,
  uniqueViolationField,
  uniqueViolationMessage,
} from '../backend/src/utils/dbUniqueErrors.ts';

const pgError = (over: Record<string, unknown> = {}) =>
  Object.assign(new Error('duplicate key value violates unique constraint'), {
    code: '23505',
    schema: 'public',
    table: 'users',
    constraint: 'users_username_global_non_teacher_uq',
    detail: 'Key (lower(username::text))=(mary) already exists.',
    ...over,
  });

// ── parsing the Key (...) list ───────────────────────────────────────────────

test('parseKeyEntries: plain column, composite, and quoted identifiers', () => {
  assert.deepEqual(parseKeyEntries('Key (admission_number)=(A-1) already exists.'), ['admission_number']);
  assert.deepEqual(parseKeyEntries('Key (school_code, name)=(primary, JSS 1) already exists.'), ['school_code', 'name']);
  assert.deepEqual(parseKeyEntries('Key ("Weird Col")=(x) already exists.'), ['"Weird Col"']);
});

test('parseKeyEntries: expression keys stay one entry (the case the old /Key \\(([^)]+)\\)/ regex broke)', () => {
  assert.deepEqual(parseKeyEntries('Key (lower((username)::text))=(mary) already exists.'), ['lower((username)::text)']);
  assert.deepEqual(parseKeyEntries('Key (lower(btrim((username)::text)))=(mary) already exists.'), ['lower(btrim((username)::text))']);
  // composite: plain column + expression, comma inside the expression is not a split point
  assert.deepEqual(
    parseKeyEntries('Key (school_code, lower((username)::text))=(primary, mary) already exists.'),
    ['school_code', 'lower((username)::text)'],
  );
  assert.deepEqual(parseKeyEntries('Key (coalesce(a, b), c)=(1, 2) already exists.'), ['coalesce(a, b)', 'c']);
});

test('parseKeyEntries: values containing ")=(" or parentheses do not confuse the key list', () => {
  assert.deepEqual(parseKeyEntries('Key (lower((username)::text))=(a)=(b) already exists.'), ['lower((username)::text)']);
  assert.deepEqual(parseKeyEntries('Key (name)=(Mary (Jr)) already exists.'), ['name']);
});

test('parseKeyEntries: absent, localised or malformed detail returns null and never throws', () => {
  for (const detail of [null, '', 'La clave (username)=(mary) ya existe.', 'Key ', 'Key (', 'Key ()=(x)', 'Key (a b', 'something else']) {
    assert.equal(parseKeyEntries(detail), null, JSON.stringify(detail));
  }
});

// ── parseUniqueViolation ─────────────────────────────────────────────────────

test('parseUniqueViolation: structured fields, plain columns vs expressions', () => {
  const plain = parseUniqueViolation(pgError({ constraint: 'students_admission_number_key', table: 'students', detail: 'Key (admission_number)=(A-1) already exists.' }));
  assert.deepEqual(plain, {
    constraint: 'students_admission_number_key', table: 'students', schema: 'public',
    detail: 'Key (admission_number)=(A-1) already exists.', keyEntries: ['admission_number'], keyColumns: ['admission_number'],
  });
  const expr = parseUniqueViolation(pgError());
  assert.deepEqual(expr?.keyEntries, ['lower(username::text)']);
  assert.equal(expr?.keyColumns, null, 'an expression is not a plain column list');
});

test('parseUniqueViolation: quoted identifiers are unquoted in keyColumns', () => {
  const v = parseUniqueViolation(pgError({ detail: 'Key ("Weird ""Col""")=(x) already exists.' }));
  assert.deepEqual(v?.keyColumns, ['Weird "Col"']);
});

test('parseUniqueViolation: only a top-level 23505 matches; other codes and non-errors give null', () => {
  assert.equal(parseUniqueViolation(pgError({ code: '23503' })), null, 'foreign_key_violation');
  assert.equal(parseUniqueViolation(pgError({ code: '23502' })), null, 'not_null_violation');
  assert.equal(parseUniqueViolation(pgError({ code: 23505 })), null, 'code must be the string 23505');
  for (const v of [null, undefined, 0, 'string', true, [], {}, new Error('boom')]) {
    assert.equal(parseUniqueViolation(v), null, String(v));
    assert.equal(isUniqueViolation(v), false);
  }
});

test('parseUniqueViolation: a wrapped driver error (cause) is NOT unwrapped (existing behaviour preserved)', () => {
  const wrapped = Object.assign(new Error('wrapper'), { cause: pgError() });
  assert.equal(parseUniqueViolation(wrapped), null);
});

test('parseUniqueViolation: missing/empty/non-string fields become null, never throw', () => {
  const v = parseUniqueViolation({ code: '23505', constraint: 42, table: '', detail: { not: 'a string' } });
  assert.deepEqual(v, { constraint: null, table: null, schema: null, detail: null, keyEntries: null, keyColumns: null });
});

// ── mapUniqueViolation / isUniqueViolationOf ─────────────────────────────────

test('mapUniqueViolation: classifies by constraint name for column AND expression indexes', () => {
  const rules = { students_admission_number_key: 'admission', users_username_global_non_teacher_uq: 'username' } as const;
  assert.equal(mapUniqueViolation(pgError(), rules), 'username');
  assert.equal(mapUniqueViolation(pgError({ constraint: 'students_admission_number_key', detail: 'Key (admission_number)=(1) already exists.' }), rules), 'admission');
});

test('mapUniqueViolation: classification does not depend on detail at all (localised server, no Key text)', () => {
  const rules = { users_username_global_non_teacher_uq: 'username' } as const;
  assert.equal(mapUniqueViolation(pgError({ detail: 'La clave (lower(username::text))=(mary) ya existe.' }), rules), 'username');
  assert.equal(mapUniqueViolation(pgError({ detail: undefined }), rules), 'username');
});

test('mapUniqueViolation: unknown constraint -> fallback result or null; non-unique errors -> null', () => {
  const rules = { known_uq: 'known' } as const;
  assert.equal(mapUniqueViolation(pgError({ constraint: 'other_uq' }), rules), null);
  assert.equal(mapUniqueViolation(pgError({ constraint: 'other_uq' }), rules, (v) => (v.table === 'users' ? 'users-fallback' : null)), 'users-fallback');
  assert.equal(mapUniqueViolation(pgError({ constraint: undefined }), rules), null);
  assert.equal(mapUniqueViolation(new Error('x'), rules, () => 'never'), null, 'fallback is not consulted for non-unique errors');
  assert.equal(mapUniqueViolation(pgError({ code: '23503' }), rules), null);
});

test('mapUniqueViolation: constraint names that collide with Object.prototype members never match', () => {
  const rules: Record<string, string> = { real_uq: 'real' };
  for (const name of ['constructor', 'toString', 'hasOwnProperty', '__proto__', 'valueOf']) {
    assert.equal(mapUniqueViolation(pgError({ constraint: name }), rules), null, name);
  }
});

test('isUniqueViolationOf: exact constraint name only', () => {
  assert.equal(isUniqueViolationOf(pgError({ constraint: 'students_user_id_key' }), 'students_user_id_key'), true);
  assert.equal(isUniqueViolationOf(pgError({ constraint: 'students_user_id_key' }), 'students_user_id_key2'), false);
  assert.equal(isUniqueViolationOf(pgError({ code: '23503', constraint: 'students_user_id_key' }), 'students_user_id_key'), false);
  assert.equal(isUniqueViolationOf(null, 'x'), false);
});

// ── usernames ────────────────────────────────────────────────────────────────

test('isUsernameUniqueViolation: every known username index, whatever the detail says', () => {
  assert.ok(USERNAME_UNIQUE_CONSTRAINTS.includes('users_username_global_non_teacher_uq'));
  assert.ok(USERNAME_UNIQUE_CONSTRAINTS.includes('users_teacher_school_username_uq'));
  for (const constraint of USERNAME_UNIQUE_CONSTRAINTS) {
    assert.equal(isUsernameUniqueViolation(pgError({ constraint, detail: undefined })), true, constraint);
    assert.equal(isUsernameUniqueViolation(pgError({ constraint, detail: 'Key (zzz)=(1) already exists.' })), true, constraint);
  }
});

test('isUsernameUniqueViolation: unknown index on users whose key (column or expression) mentions username', () => {
  const v = (detail: string) => pgError({ constraint: 'some_future_uq', detail });
  assert.equal(isUsernameUniqueViolation(v('Key (username)=(mary) already exists.')), true);
  assert.equal(isUsernameUniqueViolation(v('Key (lower((username)::text))=(mary) already exists.')), true);
  assert.equal(isUsernameUniqueViolation(v('Key (lower(btrim((username)::text)))=(mary) already exists.')), true);
  assert.equal(isUsernameUniqueViolation(v('Key (school_code, lower((username)::text))=(primary, mary) already exists.')), true);
  assert.equal(isUsernameUniqueViolation(pgError({ constraint: undefined, detail: 'Key (lower((username)::text))=(mary) already exists.' })), true, 'constraint stripped by a proxy');
});

test('isUsernameUniqueViolation: conservative - never guesses from a value, another table, or an unreadable key', () => {
  // "username" appears only in the VALUE, not the key
  assert.equal(isUsernameUniqueViolation(pgError({ constraint: 'users_phone_key', detail: 'Key (phone)=(username) already exists.' })), false);
  // another table with a column called username-ish
  assert.equal(isUsernameUniqueViolation(pgError({ constraint: 'x_uq', table: 'staging_users', detail: 'Key (username)=(a) already exists.' })), false);
  assert.equal(isUsernameUniqueViolation(pgError({ constraint: 'students_user_id_key', table: 'students', detail: 'Key (user_id)=(1) already exists.' })), false);
  // unknown index on users and the detail could not be read: cannot tell, so false
  assert.equal(isUsernameUniqueViolation(pgError({ constraint: 'some_future_uq', detail: 'La clave (username)=(mary) ya existe.' })), false);
  assert.equal(isUsernameUniqueViolation(pgError({ constraint: 'some_future_uq', detail: undefined })), false);
  // a word that merely contains "username"
  assert.equal(isUsernameUniqueViolation(pgError({ constraint: 'u_uq', detail: 'Key (usernames_count)=(1) already exists.' })), false);
  // not a unique violation at all
  assert.equal(isUsernameUniqueViolation(pgError({ code: '23503' })), false);
  assert.equal(isUsernameUniqueViolation(new Error('x')), false);
  assert.equal(isUsernameUniqueViolation(null), false);
});

// ── field name / HTTP message ────────────────────────────────────────────────

test('uniqueViolationField / uniqueViolationMessage: username expression index is reported as "username", not a regex fragment', () => {
  const e = pgError();
  assert.equal(uniqueViolationField(e), 'username');
  assert.equal(uniqueViolationMessage(e), 'That username is already in use.');
  // what the OLD handler produced for this exact error, kept here as the regression being fixed
  const oldField = /Key \(([^)]+)\)/.exec(e.detail)?.[1];
  assert.equal(oldField, 'lower(username::text', 'the old regex truncated the expression');
  assert.notEqual(`That ${oldField} is already in use.`, uniqueViolationMessage(e));
});

test('uniqueViolationMessage: plain-column wording is unchanged from the previous handler', () => {
  assert.equal(
    uniqueViolationMessage(pgError({ constraint: 'students_admission_number_key', table: 'students', detail: 'Key (admission_number)=(A-1) already exists.' })),
    'That admission number is already in use.',
  );
  assert.equal(
    uniqueViolationMessage(pgError({ constraint: 'classes_school_code_name_key', table: 'classes', detail: 'Key (school_code, name)=(primary, JSS 1) already exists.' })),
    'That school code, name is already in use.',
  );
});

test('uniqueViolationMessage: unreadable or unrecognised expression key falls back to "value"; non-unique errors give null', () => {
  assert.equal(uniqueViolationMessage(pgError({ constraint: 'x_uq', table: 'things', detail: 'Key (lower((name)::text))=(a) already exists.' })), 'That value is already in use.');
  assert.equal(uniqueViolationMessage(pgError({ constraint: 'x_uq', table: 'things', detail: undefined })), 'That value is already in use.');
  assert.equal(uniqueViolationMessage(pgError({ constraint: 'x_uq', table: 'things', detail: 'La clave (name)=(a) ya existe.' })), 'That value is already in use.');
  assert.equal(uniqueViolationMessage(pgError({ code: '23503' })), null);
  assert.equal(uniqueViolationMessage(new Error('x')), null);
  assert.equal(uniqueViolationMessage(undefined), null);
});
