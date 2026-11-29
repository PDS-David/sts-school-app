// PostgreSQL integration test for backend/src/utils/dbUniqueErrors.ts
// (Task 5B Stage 1). Provokes REAL unique violations against the real schema
// (expression indexes included) and checks that the mapper classifies them from
// the structured `constraint` field, never from the shape of `detail`.
// Also checks the JS normaliser against SQL lower(btrim(x)).
//
// Every provoking statement runs inside a transaction that is rolled back, so
// the database is left unchanged.
//
// Run: node --import tsx --test --test-concurrency=1 tests/backend-db-unique-errors.integration.test.mts
import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import test, { after } from 'node:test';
import type { PoolClient } from 'pg';
import { pool, query } from '../backend/src/db/pool.js';
import {
  isUsernameUniqueViolation,
  mapUniqueViolation,
  parseUniqueViolation,
  uniqueViolationField,
  uniqueViolationMessage,
} from '../backend/src/utils/dbUniqueErrors.ts';
import { normalizeUsername } from '../backend/src/utils/usernames.ts';

after(async () => {
  await pool.end();
});

const sfx = () => randomInt(100_000_000, 999_999_999).toString();

/** Run `fn` in a transaction that is always rolled back. */
async function rolledBack<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    return await fn(client);
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
}

/** Run a statement expected to fail; return the thrown error. */
async function expectDbError(client: PoolClient, sql: string, params: unknown[]): Promise<unknown> {
  await client.query('SAVEPOINT probe');
  try {
    await client.query(sql, params);
  } catch (error) {
    await client.query('ROLLBACK TO SAVEPOINT probe');
    return error;
  }
  throw new Error(`statement was expected to fail: ${sql}`);
}

const insertUser = (client: PoolClient, username: string, role: string, school = 'primary') =>
  client.query(`INSERT INTO users(username,password_hash,role,full_name,school_code) VALUES($1,'x',$2,'U5B Test',$3)`, [username, role, school]);

test('real expression index (non-teacher global): classified as a username duplicate; old regex would have mangled it', async () => {
  const name = `u5b-${sfx()}`;
  await rolledBack(async (client) => {
    await insertUser(client, name, 'student');
    const error = await expectDbError(client, `INSERT INTO users(username,password_hash,role,full_name,school_code) VALUES($1,'x','parent','U5B Dup','secondary')`, [name.toUpperCase()]);

    const v = parseUniqueViolation(error);
    assert.ok(v, 'must be recognised as a unique violation');
    assert.equal(v.constraint, 'users_username_global_non_teacher_uq');
    assert.equal(v.table, 'users');
    assert.ok(v.keyEntries && v.keyEntries.length === 1, `key entries: ${JSON.stringify(v.keyEntries)} from ${JSON.stringify(v.detail)}`);
    assert.match(v.keyEntries[0], /username/i);
    assert.equal(v.keyColumns, null, 'an expression index has no plain column list');

    assert.equal(isUsernameUniqueViolation(error), true);
    assert.equal(uniqueViolationField(error), 'username');
    assert.equal(uniqueViolationMessage(error), 'That username is already in use.');
    assert.equal(mapUniqueViolation(error, { users_username_global_non_teacher_uq: 'taken' }), 'taken');

    // The behaviour this replaces: the old handler's regex on the REAL detail text.
    const oldCapture = /Key \(([^)]+)\)/.exec(String((error as { detail?: string }).detail))?.[1];
    assert.notEqual(oldCapture, 'username', `old regex captured ${JSON.stringify(oldCapture)} from ${JSON.stringify((error as { detail?: string }).detail)}`);
    assert.ok(oldCapture && !oldCapture.includes(')'), 'old regex stopped at the first ")" inside the expression');
  });
});

test('real composite expression index (teacher, per school): classified by constraint, columns + expression split correctly', async () => {
  const name = `u5b-${sfx()}`;
  await rolledBack(async (client) => {
    await insertUser(client, name, 'teacher', 'primary');
    const error = await expectDbError(client, `INSERT INTO users(username,password_hash,role,full_name,school_code) VALUES($1,'x','teacher','U5B Dup','primary')`, [name]);
    const v = parseUniqueViolation(error);
    assert.ok(v);
    assert.equal(v.constraint, 'users_teacher_school_username_uq');
    assert.ok(v.keyEntries && v.keyEntries.length === 2, `key entries: ${JSON.stringify(v.keyEntries)} from ${JSON.stringify(v.detail)}`);
    assert.equal(v.keyEntries[0], 'school_code');
    assert.match(v.keyEntries[1], /username/i);
    assert.equal(v.keyColumns, null);
    assert.equal(isUsernameUniqueViolation(error), true);
    assert.equal(uniqueViolationMessage(error), 'That username is already in use.');
  });
});

test('the same username for teachers in DIFFERENT schools is allowed by the database (no violation to map)', async () => {
  const name = `u5b-${sfx()}`;
  await rolledBack(async (client) => {
    await insertUser(client, name, 'teacher', 'primary');
    await insertUser(client, name, 'teacher', 'secondary'); // must not throw
  });
});

test('real plain-column unique constraint: not a username violation, field name unchanged', async () => {
  await rolledBack(async (client) => {
    const { rows } = await client.query(`INSERT INTO users(username,password_hash,role,full_name,school_code) VALUES($1,'x','student','U5B Stu','primary') RETURNING id`, [`u5b-${sfx()}`]);
    const adm = () => `U5B-${sfx()}`;
    await client.query(`INSERT INTO students(full_name,class_name,school_code,admission_number,user_id) VALUES('U5B A','Primary 4','primary',$1,$2)`, [adm(), rows[0].id]);
    const error = await expectDbError(client, `INSERT INTO students(full_name,class_name,school_code,admission_number,user_id) VALUES('U5B B','Primary 4','primary',$1,$2)`, [adm(), rows[0].id]);

    const v = parseUniqueViolation(error);
    assert.ok(v);
    assert.equal(v.constraint, 'students_user_id_key');
    assert.deepEqual(v.keyColumns, ['user_id']);
    assert.equal(isUsernameUniqueViolation(error), false);
    assert.equal(uniqueViolationField(error), 'user_id');
    assert.equal(uniqueViolationMessage(error), 'That user id is already in use.');
  });
});

test('a duplicate username is never confused with an unrelated unique violation on users (email)', async () => {
  const email = `u5b-${sfx()}@example.test`;
  await rolledBack(async (client) => {
    await client.query(`INSERT INTO users(username,password_hash,role,full_name,school_code,email) VALUES($1,'x','parent','U5B E1','primary',$2)`, [`u5b-${sfx()}`, email]);
    const error = await expectDbError(client, `INSERT INTO users(username,password_hash,role,full_name,school_code,email) VALUES($1,'x','parent','U5B E2','primary',$2)`, [`u5b-${sfx()}`, email]);
    const v = parseUniqueViolation(error);
    assert.ok(v, 'must be a unique violation');
    assert.equal(v.constraint, 'users_email_key');
    assert.equal(v.table, 'users');
    assert.deepEqual(v.keyColumns, ['email']);
    assert.equal(isUsernameUniqueViolation(error), false, 'same table, but not a username duplicate');
    assert.equal(uniqueViolationMessage(error), 'That email is already in use.');
  });
});

test('non-unique database errors are not mapped (foreign key violation)', async () => {
  await rolledBack(async (client) => {
    const error = await expectDbError(client, `INSERT INTO users(username,password_hash,role,full_name,school_code) VALUES($1,'x','student','U5B FK','no-such-school')`, [`u5b-${sfx()}`]);
    assert.equal((error as { code?: string }).code, '23503');
    assert.equal(parseUniqueViolation(error), null);
    assert.equal(isUsernameUniqueViolation(error), false);
    assert.equal(uniqueViolationMessage(error), null);
    assert.equal(mapUniqueViolation(error, { users_school_code_fkey: 'x' }, () => 'fallback'), null);
  });
});

test('normalizeUsername matches SQL lower(btrim(x)) for spaces, tabs, newlines and case (ASCII)', async () => {
  const samples = [
    'mary.jones', 'Mary.Jones', '  Mary.Jones  ', ' MARY ', 'a b', '   ', '', '\tmary', 'mary\t', 'mary\n', ' \t mary', 'MiXeD-Case_09',
    '  ADMIN', 'jss 1 ', '\u00a0mary',
  ];
  for (const raw of samples) {
    const { rows } = await query('SELECT lower(btrim($1::text)) AS n', [raw]);
    assert.equal(normalizeUsername(raw), rows[0].n, `JS vs SQL for ${JSON.stringify(raw)}`);
  }
});
