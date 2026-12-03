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
