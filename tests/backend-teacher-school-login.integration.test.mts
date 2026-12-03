process.env.PIN_PEPPER = 'test-pepper-0123456789-0123456789-0123456789-abcdef';
process.env.JWT_SECRET ||= 'test-jwt-secret';
process.env.JWT_REFRESH_SECRET ||= 'test-jwt-refresh-secret';

import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { randomBytes, randomInt } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after, before } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import authRouter from '../backend/src/routes/auth.js';
import { hashPin } from '../backend/src/utils/pin.js';
import { accountKeyFor } from '../backend/src/utils/usernames.js';

// Teacher usernames repeat across schools (class-teacher usernames come from the class name),
// so login must be school-specific. These tests run the real /auth router against PostgreSQL.

const sfx = () => randomInt(100_000_000, 999_999_999).toString();
const device = () => randomBytes(12).toString('hex');
const PIN_A = '482913';
const PIN_B = '907265';
const ADMIN_PASSWORD = 'LegacyPassw0rd!';

let server: Server;
let base: string;

before(async () => {
  await query(`DELETE FROM public.rate_limit_counters WHERE namespace = 'auth-login-ip'`);
  const app = express();
  app.use(express.json());
  app.use('/auth', authRouter);
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((r, j) => { server.once('listening', r); server.once('error', j); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(async () => {
  server.closeAllConnections();
  await new Promise<void>((r) => server.close(() => r()));
  await pool.end();
});

async function makePinUser(username: string, role: 'teacher' | 'student', school: string | null, pin: string): Promise<string> {
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review,pin_hash_version,must_set_pin,must_change_pw)
     VALUES($1,$2,$3,'School Login Test',$4,TRUE,FALSE,1,FALSE,FALSE) RETURNING id`,
    [username, await hashPin(pin), role, school],
  );
  return String(rows[0].id);
}
async function makeAdmin(username: string): Promise<string> {
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,is_active)
     VALUES($1,$2,'admin','School Login Admin',NULL,TRUE) RETURNING id`,
    [username, await bcrypt.hash(ADMIN_PASSWORD, 4)],
  );
  return String(rows[0].id);
}
async function login(username: string, pin: string, extra: Record<string, unknown> = {}) {
  const r = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-device-id': device() },
    body: JSON.stringify({ username, pin, ...extra }),
  });
  let json: any = null; try { json = await r.json(); } catch { /* empty */ }
  return { status: r.status, json };
}
async function attemptCount(username: string): Promise<number> {
  const { rows } = await query('SELECT count(*)::int AS n FROM auth_login_attempts WHERE account_key=$1', [accountKeyFor(username)]);
  return rows[0].n;
}
const noSession = (r: { json: any }) => {
  assert.equal(r.json?.access_token, undefined);
  assert.equal(r.json?.refresh_token, undefined);
};

test('GET /auth/login-schools is public and returns only code and name for each school', async () => {
  const r = await fetch(`${base}/auth/login-schools`);
  assert.equal(r.status, 200);
  const body: any = await r.json();
  const codes = body.schools.map((s: any) => s.code);
  assert.ok(codes.includes('primary') && codes.includes('secondary'));
  for (const s of body.schools) assert.deepEqual(Object.keys(s).sort(), ['code', 'name']);
  const { rows } = await query('SELECT count(*)::int AS n FROM schools');
  assert.equal(body.schools.length, rows[0].n);
});

test('duplicate teacher username across schools: the selected school decides the account', async () => {
  const name = `shared-${sfx()}`;
  const idPrimary = await makePinUser(name, 'teacher', 'primary', PIN_A);
  const idSecondary = await makePinUser(name, 'teacher', 'secondary', PIN_B);

  const p = await login(name, PIN_A, { school_code: 'primary' });
  assert.equal(p.status, 200);
  assert.equal(p.json.user.id, idPrimary);
  assert.equal(p.json.user.school_code, 'primary');
  assert.equal(p.json.user.role, 'teacher');

  const s = await login(name, PIN_B, { school_code: 'secondary' });
  assert.equal(s.status, 200);
  assert.equal(s.json.user.id, idSecondary);
  assert.equal(s.json.user.school_code, 'secondary');
});

test('duplicate teacher username with the SAME PIN in both schools signs into the selected school only', async () => {
  const name = `samepin-${sfx()}`;
  const idPrimary = await makePinUser(name, 'teacher', 'primary', PIN_A);
  const idSecondary = await makePinUser(name, 'teacher', 'secondary', PIN_A);
  const p = await login(name, PIN_A, { school_code: 'primary' });
  assert.equal(p.status, 200);
  assert.equal(p.json.user.id, idPrimary);
  const s = await login(name, PIN_A, { school_code: ' secondary ' });
  assert.equal(s.status, 200);
  assert.equal(s.json.user.id, idSecondary);
});

test('missing school selection on a shared teacher username is refused before any PIN is checked', async () => {
  const name = `noschool-${sfx()}`;
  await makePinUser(name, 'teacher', 'primary', PIN_A);
  await makePinUser(name, 'teacher', 'secondary', PIN_B);
  const before = await attemptCount(name);

  for (const extra of [{}, { school_code: '' }, { school_code: '   ' }, { school_code: 42 }, { school_code: null }]) {
    // Each teacher's CORRECT PIN is refused too: the server must not pick whichever account matches.
    for (const pin of [PIN_A, PIN_B, '111112']) {
      const r = await login(name, pin, extra);
      assert.equal(r.status, 409, JSON.stringify(extra));
      assert.equal(r.json.code, 'SCHOOL_REQUIRED');
      noSession(r);
    }
  }
  assert.equal(await attemptCount(name), before, 'no credential was verified, so no attempt was recorded');
});

test('wrong-school PIN: another school\'s PIN never opens the selected school\'s account', async () => {
  const name = `wrongpin-${sfx()}`;
  await makePinUser(name, 'teacher', 'primary', PIN_A);
  await makePinUser(name, 'teacher', 'secondary', PIN_B);

  const r1 = await login(name, PIN_B, { school_code: 'primary' });   // secondary teacher's PIN, primary selected
  assert.equal(r1.status, 401);
  noSession(r1);
  const r2 = await login(name, PIN_A, { school_code: 'secondary' }); // primary teacher's PIN, secondary selected
  assert.equal(r2.status, 401);
  noSession(r2);
  const r3 = await login(name, PIN_A, { school_code: 'no-such-school' });
  assert.equal(r3.status, 401);
  noSession(r3);
  assert.ok(await attemptCount(name) >= 3, 'wrong-PIN attempts are still throttled');
});

test('a unique teacher username signs in without a school, and a mismatched school is refused', async () => {
  const name = `solo-${sfx()}`;
  const id = await makePinUser(name, 'teacher', 'primary', PIN_A);

  const none = await login(name, PIN_A);
  assert.equal(none.status, 200);
  assert.equal(none.json.user.id, id);
  const ok = await login(name, PIN_A, { school_code: 'primary' });
  assert.equal(ok.status, 200);
  const wrong = await login(name, PIN_A, { school_code: 'secondary' });
  assert.equal(wrong.status, 401);
  noSession(wrong);
});

test('non-teacher login is unchanged: students and administrators ignore the school field', async () => {
  const stu = `stu-${sfx()}`;
  const stuId = await makePinUser(stu, 'student', 'primary', PIN_A);
  for (const extra of [{}, { school_code: 'primary' }, { school_code: 'secondary' }, { school_code: 'no-such-school' }]) {
    const r = await login(stu, PIN_A, extra);
    assert.equal(r.status, 200, JSON.stringify(extra));
    assert.equal(r.json.user.id, stuId);
    assert.equal(r.json.user.role, 'student');
  }
  const bad = await login(stu, PIN_B);
  assert.equal(bad.status, 401);

  const adm = `adm-${sfx()}`;
  const admId = await makeAdmin(adm);
  for (const extra of [{}, { school_code: 'secondary' }]) {
    const r = await login(adm, ADMIN_PASSWORD, extra);
    assert.equal(r.status, 200, JSON.stringify(extra));
    assert.equal(r.json.user.id, admId);
    assert.equal(r.json.user.role, 'admin');
  }
});

test('a teacher and a non-teacher sharing a username are never tried against each other\'s credentials', async () => {
  const name = `cross-${sfx()}`;
  await makePinUser(name, 'teacher', 'primary', PIN_A);
  await makePinUser(name, 'student', 'primary', PIN_B);
  const before = await attemptCount(name);
  for (const extra of [{}, { school_code: 'primary' }]) {
    for (const pin of [PIN_A, PIN_B]) {
      const r = await login(name, pin, extra);
      assert.equal(r.status, 401, JSON.stringify(extra));
      noSession(r);
    }
  }
  assert.equal(await attemptCount(name), before, 'ambiguous accounts are refused without verifying any credential');
});
