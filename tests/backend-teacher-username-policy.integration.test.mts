// PostgreSQL + HTTP integration tests for teacher self-registration username
// safety (POST /auth/self-register) against the real schema.
//
// Covered:
//   * 400 for invalid-format and reserved (system / class-derived) usernames,
//     with no account created;
//   * 409 for a username that already exists — exact, case/whitespace variant,
//     legacy stored with spaces/capitals, another school, or another role;
//   * concurrent registrations (HTTP, mixed case/whitespace, two schools) and
//     teacher self-registration racing a student self-claim: never two
//     accounts that the login lookup lower(btrim(username)) cannot tell apart;
//   * existing teacher login unchanged;
//   * student, parent and administrator registration / login unchanged.
//
// Global uniqueness model asserted here is the APPLICATION rule for
// self-registration (any role, any school). It is NOT a database constraint:
// see docs/auth/TEACHER_USERNAME_CONCURRENCY.md.
//
// Run: node --import tsx --test --test-concurrency=1 tests/backend-teacher-username-policy.integration.test.mts
process.env.PIN_PEPPER ||= 'test-pepper-0123456789-0123456789-0123456789-abcdef';
process.env.JWT_SECRET ||= 'test-jwt-secret';
process.env.JWT_REFRESH_SECRET ||= 'test-jwt-refresh-secret';

import 'express-async-errors';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { randomBytes, randomInt } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after, before } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import authRouter from '../backend/src/routes/auth.js';
import { hashPin, PIN_HASH_VERSION } from '../backend/src/utils/pin.js';
import { claimStudentAccount, registerSelfServiceAccount } from '../backend/src/utils/selfRegistration.ts';

const sfx = () => randomInt(100_000_000, 999_999_999).toString();
const letters = (n = 8) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz'[randomInt(26)]).join('');
const device = () => randomBytes(12).toString('hex');
const phone = () => `080${sfx().slice(0, 8)}`;
const PIN = '482916';

let server: Server;
let base = '';
const createdUserIds: string[] = [];
const createdStudentIds: string[] = [];
const createdClassNames: string[] = [];
const usernamePrefixes = new Set<string>();

/** Every username this file creates starts with a prefix we can sweep afterwards. */
const unique = (label: string) => {
  const prefix = `tup-${label}`;
  usernamePrefixes.add(prefix);
  return `${prefix}-${sfx()}`;
};

before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/auth', authRouter);
  app.use((error: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) return next(error);
    console.error(error);
    return res.status(500).json({ error: 'Internal server error' });
  });
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  // Self-contained prerequisites (idempotent; only rows this file adds are removed).
  await query(`INSERT INTO classes(school_code,name) VALUES('primary','Primary 4') ON CONFLICT DO NOTHING`);
});

after(async () => {
  if (server) {
    server.closeAllConnections();
    await new Promise<void>((r) => server.close(() => r()));
  }
  const prefixes = [...usernamePrefixes].map((p) => `${p}%`);
  const { rows: swept } = prefixes.length
    ? await query(`SELECT id FROM users WHERE username ILIKE ANY($1::text[]) OR btrim(username) ILIKE ANY($1::text[])`, [prefixes])
    : { rows: [] as Array<{ id: string }> };
  const userIds = [...new Set([...createdUserIds, ...swept.map((r: any) => String(r.id))])];
  if (userIds.length) {
    await query('DELETE FROM students WHERE user_id = ANY($1::uuid[]) AND admission_number IS NULL', [userIds]);
    await query('UPDATE students SET user_id=NULL WHERE user_id = ANY($1::uuid[])', [userIds]);
    await query('DELETE FROM parent_wards WHERE parent_id = ANY($1::uuid[])', [userIds]);
    await query('DELETE FROM auth_sessions WHERE user_id = ANY($1::uuid[])', [userIds]);
    await query('DELETE FROM users WHERE id = ANY($1::uuid[])', [userIds]);
  }
  if (createdStudentIds.length) await query('DELETE FROM students WHERE id = ANY($1::uuid[])', [createdStudentIds]);
  if (createdClassNames.length) await query("DELETE FROM classes WHERE name = ANY($1::text[])", [createdClassNames]);
  await pool.end();
});

async function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  const r = await fetch(`${base}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  let json: any = null; try { json = await r.json(); } catch { /* empty */ }
  return { status: r.status, json };
}
const login = (username: string, secret: string) => post('/auth/login', { username, pin: secret }, { 'x-device-id': device() });

const registerTeacher = async (username: string, schoolCode = 'primary', extra: Record<string, unknown> = {}) => {
  const className = schoolCode === 'primary' ? 'Primary 4' : 'TUP Secondary Test Class';
  if (schoolCode !== 'primary') {
    await query(
      'INSERT INTO classes(school_code,name) VALUES($1,$2) ON CONFLICT DO NOTHING',
      [schoolCode, className],
    );
    if (!createdClassNames.includes(className)) createdClassNames.push(className);
  }
  return post('/auth/self-register', {
    role: 'teacher', full_name: 'TUP Teacher', phone: phone(), school_code: schoolCode,
    username, pin: PIN, teacher_type: 'class_teacher', teacher_class_names: [className],
    teacher_subject_ids: [], ...extra,
  });
};

const countNormalized = async (username: string) =>
  Number((await query(`SELECT count(*)::int AS n FROM users WHERE lower(btrim(username))=$1`, [username.replace(/^ +| +$/g, '').toLowerCase()])).rows[0].n);

async function track(username: string) {
  const { rows } = await query(`SELECT id FROM users WHERE lower(btrim(username))=$1`, [username.replace(/^ +| +$/g, '').toLowerCase()]);
  for (const r of rows) createdUserIds.push(String(r.id));
}

// ── 400: invalid or reserved ─────────────────────────────────────────────────

test('teacher self-registration: invalid username formats return 400 and create nothing', async () => {
  const invalid = ['ab', 'a'.repeat(31), 'mary jones', 'mary@school', '.mary.jones', 'mary.jones.', 'mary!!', `tup-${'x'.repeat(40)}`];
  for (const username of invalid) {
    const before = await countNormalized(username);
    const r = await registerTeacher(username);
    assert.equal(r.status, 400, `${JSON.stringify(username)} -> ${r.status} ${JSON.stringify(r.json)}`);
    assert.ok(typeof r.json?.error === 'string' && r.json.error.length > 0);
    assert.equal(await countNormalized(username), before, `no account may be created for ${JSON.stringify(username)}`);
  }
});

test('teacher self-registration rejects malformed teacher_type values with 400', async () => {
  const username = unique('badtype');
  const response = await registerTeacher(username, 'primary', { teacher_type: ['class_teacher'] });
  assert.equal(response.status, 400, JSON.stringify(response.json));
  assert.equal(await countNormalized(username), 0);
});

test('teacher self-registration: reserved system and class-derived usernames return 400', async () => {
  const className = `Zeta Form ${randomInt(10, 99)}`;
  await query(`INSERT INTO classes(school_code,name) VALUES('secondary',$1) ON CONFLICT DO NOTHING`, [className]);
  createdClassNames.push(className);
  const classUsername = className.toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const username of ['admin', 'Administrator', 'teacher1', 'pry1', classUsername, ` ${classUsername.toUpperCase()} `]) {
    const r = await registerTeacher(username);
    assert.equal(r.status, 400, `${JSON.stringify(username)} -> ${r.status} ${JSON.stringify(r.json)}`);
    assert.match(String(r.json?.error ?? ''), /reserved|not available|can't be used|cannot be used/i);
  }
  assert.equal(await countNormalized(classUsername), 0, 'a class-derived username must not be creatable by self-registration');
  const adminBefore = await countNormalized('admin');
  assert.equal((await registerTeacher('admin')).status, 400);
  assert.equal(await countNormalized('admin'), adminBefore, 'no extra account may be created for a system name');
});

test('teacher self-registration: a reserved name stays a 400 even when that username already exists', async () => {
  // Reserved is evaluated before duplicate, so the response does not reveal
  // whether the admin console has already issued the class-teacher username.
  const r = await registerTeacher('admin');
  assert.equal(r.status, 400);
});

// ── 201 / normalisation ──────────────────────────────────────────────────────

test('teacher self-registration: valid username is stored normalised and the teacher can log in', async () => {
  const username = unique('ok');
  const r = await registerTeacher(`  ${username.toUpperCase()}  `);
  assert.equal(r.status, 201, JSON.stringify(r.json));
  assert.equal(r.json.username, username);
  assert.equal(r.json.approval_required, true);
  await track(username);
  const { rows } = await query('SELECT username, role, school_code, pending_admin_review FROM users WHERE username=$1', [username]);
  assert.equal(rows.length, 1);
  assert.deepEqual({ ...rows[0] }, { username, role: 'teacher', school_code: 'primary', pending_admin_review: true });

  // Existing teacher login is untouched, for the stored name and for a differently typed one.
  for (const typed of [username, username.toUpperCase(), `  ${username} `]) {
    const l = await login(typed, PIN);
    assert.equal(l.status, 200, `${JSON.stringify(typed)} -> ${l.status} ${JSON.stringify(l.json)}`);
  }
});

// ── 409: duplicates ──────────────────────────────────────────────────────────

test('teacher self-registration: an existing username returns 409 for case and whitespace variants', async () => {
  const username = unique('dup');
  assert.equal((await registerTeacher(username)).status, 201);
  await track(username);
  for (const variant of [username, username.toUpperCase(), `  ${username}`, `${username}  `, ` ${username.toUpperCase()} `]) {
    const r = await registerTeacher(variant);
    assert.equal(r.status, 409, `${JSON.stringify(variant)} -> ${r.status} ${JSON.stringify(r.json)}`);
  }
  assert.equal(await countNormalized(username), 1);
});

test('teacher self-registration: 409 against an account in another school or with another role', async () => {
  const taughtElsewhere = unique('xsch');
  assert.equal((await registerTeacher(taughtElsewhere, 'primary')).status, 201);
  assert.equal((await registerTeacher(taughtElsewhere, 'secondary')).status, 409, 'teacher in another school');

  const studentName = unique('xrole');
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code) VALUES($1,'x','student','TUP Student','primary') RETURNING id`, [studentName]);
  createdUserIds.push(String(rows[0].id));
  assert.equal((await registerTeacher(studentName, 'secondary')).status, 409, 'student with that username');
  await track(taughtElsewhere);
});

test('teacher self-registration: 409 against a legacy account stored with spaces and capitals', async () => {
  const legacy = unique('legacy');
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code) VALUES($1,'x','parent','TUP Legacy','primary') RETURNING id`,
    [` ${legacy.toUpperCase()} `]);
  createdUserIds.push(String(rows[0].id));
  const r = await registerTeacher(legacy);
  assert.equal(r.status, 409, `${r.status} ${JSON.stringify(r.json)}`);
  assert.equal(await countNormalized(legacy), 1, 'login lookup lower(btrim(username)) must still resolve to exactly one account');
});

// ── concurrency ──────────────────────────────────────────────────────────────

test('concurrent teacher self-registrations of one username (case/space variants, two schools): exactly one wins', async () => {
  const username = unique('race');
  const variants = [username, username.toUpperCase(), ` ${username}`, `${username} `, ` ${username.toUpperCase()} `, username, username.toUpperCase(), ` ${username} `];
  const results = await Promise.all(variants.map((v, i) => registerTeacher(v, i % 2 ? 'secondary' : 'primary')));
  const statuses = results.map((r) => r.status).sort();
  assert.equal(results.filter((r) => r.status === 201).length, 1, JSON.stringify(statuses));
  assert.equal(results.filter((r) => r.status === 409).length, variants.length - 1, JSON.stringify(statuses));
  assert.ok(results.every((r) => r.status !== 500), `no raw database errors: ${JSON.stringify(statuses)}`);
  assert.equal(await countNormalized(username), 1);
  await track(username);
});

test('teacher self-registration racing a student self-claim never yields two accounts for one username', async () => {
  const trials = 12;
  let duplicates = 0;
  const raceClass = `TUP Secondary Race Class ${sfx()}`;
  await query('INSERT INTO classes(school_code,name) VALUES(\'secondary\',$1)', [raceClass]);
  createdClassNames.push(raceClass);
  for (let i = 0; i < trials; i++) {
    const first = letters(7), last = letters(7);
    const fullName = `${first[0].toUpperCase()}${first.slice(1)} ${last[0].toUpperCase()}${last.slice(1)}`;
    const claimBase = `${first}.${last}`; // what claimStudentAccount() generates for this name
    usernamePrefixes.add(`${first}.`);
    const admission = `TUP-${sfx()}`;
    const code = `TUPCODE${sfx()}`;
    const { rows: s } = await query(
      `INSERT INTO students(full_name,class_name,school_code,admission_number) VALUES($1,'Primary 4','primary',$2) RETURNING id`, [fullName, admission]);
    createdStudentIds.push(String(s[0].id));
    await query(
      `INSERT INTO class_access_codes(school_code,class_name,code) VALUES('primary','Primary 4',$1)
       ON CONFLICT (school_code,class_name) DO UPDATE SET code=$1, fail_count=0, locked_until=NULL`, [code]);
    const [teacherOutcome] = await Promise.all([
      registerSelfServiceAccount({ role: 'teacher', fullName: 'TUP Race Teacher', phone: phone(), schoolCode: 'secondary', username: claimBase, passwordHash: 'x', teacherType: 'class_teacher', teacherClassNames: [raceClass], teacherSubjectIds: [] }),
      claimStudentAccount({ schoolCode: 'primary', className: 'Primary 4', studentId: String(s[0].id), admissionNumber: admission, accessCode: code, passwordHash: 'x' }),
    ]);
    assert.ok(
      teacherOutcome.kind === 'registered' || teacherOutcome.kind === 'username_taken',
      `teacher race must reach the username decision, got ${teacherOutcome.kind}`,
    );
    if (await countNormalized(claimBase) > 1) duplicates++;
    await track(claimBase);
    const { rows: claimed } = await query('SELECT user_id FROM students WHERE id=$1', [s[0].id]);
    if (claimed[0]?.user_id) createdUserIds.push(String(claimed[0].user_id));
  }
  assert.equal(duplicates, 0, `${duplicates}/${trials} trials produced two accounts with one username`);
});

test('a unique-index loss to an unlocked path (e.g. admin-created teacher) is a clean 409-style result, not a raw database error', async () => {
  // Simulates a path that does not take the self-registration lock: another
  // transaction holds an uncommitted same-school teacher row with this name.
  // The self-registration INSERT then waits on the unique index and, once the
  // other transaction commits, fails with 23505. That must surface as
  // username_taken (HTTP 409), never as an unhandled exception (HTTP 500).
  const username = unique('idx');
  const holder = await pool.connect();
  try {
    await holder.query('BEGIN');
    await holder.query(
      `INSERT INTO users(username,password_hash,role,full_name,school_code) VALUES($1,'x','teacher','TUP Holder','primary')`, [username]);
    const pending = registerSelfServiceAccount({ role: 'teacher', fullName: 'TUP Loser', phone: phone(), schoolCode: 'primary', username, passwordHash: 'x', teacherType: 'class_teacher', teacherClassNames: ['Primary 4'], teacherSubjectIds: [] })
      .then((value) => ({ value }), (error: unknown) => ({ error }));
    await new Promise((r) => setTimeout(r, 400));
    await holder.query('COMMIT');
    const outcome: any = await pending;
    assert.equal(outcome.error, undefined, `unexpected throw: ${outcome.error?.code ?? outcome.error}`);
    assert.deepEqual(outcome.value, { kind: 'username_taken' });
  } finally {
    holder.release();
    await track(username);
  }
  assert.equal(await countNormalized(username), 1);
});

// ── unchanged flows ──────────────────────────────────────────────────────────

test('student self-registration and login are unchanged (policy is teacher-only)', async () => {
  const username = unique('stu');
  const r = await post('/auth/self-register', {
    role: 'student', full_name: 'TUP Student', phone: phone(), school_code: 'primary', username: ` ${username.toUpperCase()} `, pin: PIN, class_name: 'Primary 4',
  });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  assert.equal(r.json.username, username);
  await track(username);
  assert.equal((await login(username, PIN)).status, 200);
  // Scope guard: the stricter teacher format is deliberately NOT applied here.
  const short = `z${randomInt(10, 99)}`;
  const s = await post('/auth/self-register', { role: 'student', full_name: 'TUP Student Two', phone: phone(), school_code: 'primary', username: short, pin: PIN, class_name: 'Primary 4' });
  assert.equal(s.status, 201, JSON.stringify(s.json));
  await track(short);
});

test('parent self-registration and login are unchanged', async () => {
  const username = unique('par');
  const admission = `TUP-${sfx()}`;
  const { rows } = await query(
    `INSERT INTO students(full_name,class_name,school_code,admission_number) VALUES('TUP Ward','Primary 2','primary',$1) RETURNING id`, [admission]);
  createdStudentIds.push(String(rows[0].id));
  const r = await post('/auth/self-register', {
    role: 'parent', full_name: 'TUP Parent', phone: `081${sfx().slice(0, 8)}`, school_code: 'primary', username, pin: PIN, ward_admission_number: admission,
  });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  assert.equal(r.json.username, username);
  await track(username);
  assert.equal((await login(username, PIN)).status, 200);
});

test('existing teacher (admin-issued PIN) and administrator logins are unchanged', async () => {
  const teacher = unique('tch');
  const t = await query(
    `INSERT INTO users(username,password_hash,pin_hash_version,pin_set_at,role,full_name,school_code,is_active,must_set_pin,must_change_pw)
     VALUES($1,$2,$3,now(),'teacher','TUP Existing Teacher','primary',TRUE,FALSE,FALSE) RETURNING id`,
    [teacher, await hashPin(PIN), PIN_HASH_VERSION]);
  createdUserIds.push(String(t.rows[0].id));
  assert.equal((await login(teacher, PIN)).status, 200);
  assert.equal((await login(teacher, '000000')).status, 401);

  const adminName = unique('adm');
  const adminPassword = 'Admin-Strong-Passw0rd!';
  const a = await query(
    `INSERT INTO users(username,password_hash,role,full_name,is_active) VALUES($1,$2,'admin','TUP Admin',TRUE) RETURNING id`,
    [adminName, await bcrypt.hash(adminPassword, 4)]);
  createdUserIds.push(String(a.rows[0].id));
  assert.equal((await login(adminName, adminPassword)).status, 200);
});
