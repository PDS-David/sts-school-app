process.env.PIN_PEPPER = 'test-pepper-0123456789-0123456789-0123456789-abcdef';
process.env.JWT_SECRET ||= 'test-jwt-secret';
process.env.JWT_REFRESH_SECRET ||= 'test-jwt-refresh-secret';

import assert from 'node:assert/strict';
import { randomBytes, randomInt } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import authRouter from '../backend/src/routes/auth.js';
import adminRouter from '../backend/src/routes/admin.js';
import registrationsRouter from '../backend/src/routes/registrations.js';
import { requireAuth } from '../backend/src/middleware/auth.js';
import { signAccess } from '../backend/src/utils/jwt.js';
import { PENDING_APPROVAL_MESSAGE } from '../backend/src/utils/authMessages.js';

// DEF-004b: a student who self-claims an account (class code + admission number) must stay
// pending until an Operations Admin or Finance Admin approves. Everything here goes through the
// real HTTP routes against PostgreSQL.

const sfx = () => randomInt(100_000_000, 999_999_999).toString();
const GOOD_PIN = '482913';

after(async () => { await pool.end(); });

async function startServer(): Promise<{ server: Server; base: string }> {
  await query(`DELETE FROM public.rate_limit_counters WHERE namespace = 'auth-login-ip'`);
  const app = express();
  app.use(express.json());
  app.use('/auth', authRouter);
  app.use('/admin', adminRouter);
  app.use('/registrations', registrationsRouter);
  app.get('/protected', requireAuth, (_req, res) => res.json({ ok: true }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((r, j) => { server.once('listening', r); server.once('error', j); });
  return { server, base: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

async function call(base: string, method: string, path: string, token?: string | null, body?: unknown, headers: Record<string, string> = {}) {
  const r = await fetch(`${base}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json: any = null; try { json = await r.json(); } catch { /* empty */ }
  return { status: r.status, json };
}

async function makeAdmin(label: string, role: 'admin' | 'finance_admin', school: string | null) {
  const username = `def004b-${label}-${sfx()}`;
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review)
     VALUES($1,'test-hash',$2,$3,$4,TRUE,FALSE) RETURNING id`,
    [username, role, `DEF004B ${label}`, school],
  );
  const id = String(rows[0].id);
  return { id, username, token: signAccess({ id, username, role, school_code: school, assigned_class: null, assigned_subject_ids: [] }) };
}

async function makeRosterStudent(school: string, className: string, fullName: string) {
  const admission = `D4B-${sfx()}`;
  const { rows } = await query(
    `INSERT INTO students(full_name,class_name,school_code,admission_number) VALUES($1,$2,$3,$4) RETURNING id`,
    [fullName, className, school, admission],
  );
  return { id: String(rows[0].id), admission };
}

const claim = (base: string, o: { school: string; className: string; studentId: string; code: string; admission: string }) =>
  call(base, 'POST', '/auth/self-claim', null, {
    school_code: o.school, class_name: o.className, student_id: o.studentId, code: o.code,
    admission_number: o.admission, new_pin: GOOD_PIN,
  });
const login = (base: string, username: string) =>
  call(base, 'POST', '/auth/login', null, { username, pin: GOOD_PIN }, { 'x-device-id': randomBytes(12).toString('hex') });
const userState = async (username: string) => (await query(
  'SELECT id,role,school_code,is_active,pending_admin_review FROM users WHERE username=$1', [username],
)).rows[0] as { id: string; role: string; school_code: string; is_active: boolean; pending_admin_review: boolean } | undefined;

async function withFixture(freeLaunch: 'true' | 'false', body: (f: Fixture) => Promise<void>) {
  const prior = process.env.FREE_LAUNCH_MODE;
  process.env.FREE_LAUNCH_MODE = freeLaunch;
  const tag = sfx();
  const className = `D4B Class ${tag}`;
  const code = `d4b-${tag}`;
  const nameBase = `Zxq${tag}`;
  const ops = await makeAdmin('ops-primary', 'admin', 'primary');
  const opsOther = await makeAdmin('ops-secondary', 'admin', 'secondary');
  const finance = await makeAdmin('finance', 'finance_admin', null);
  const studentA = await makeRosterStudent('primary', className, `${nameBase} Alpha`);
  const studentB = await makeRosterStudent('primary', className, `${nameBase} Bravo`);
  const { rows: codes } = await query(
    `INSERT INTO class_access_codes(school_code,class_name,code) VALUES('primary',$1,$2) RETURNING id`, [className, code],
  );
  const { server, base } = await startServer();
  try {
    await body({ base, className, code, nameBase, ops, opsOther, finance, studentA, studentB });
  } finally {
    await new Promise<void>((r) => { server.closeAllConnections(); server.close(() => r()); });
    if (prior === undefined) delete process.env.FREE_LAUNCH_MODE; else process.env.FREE_LAUNCH_MODE = prior;
    await query(`DELETE FROM users WHERE full_name LIKE $1 OR id = ANY($2::uuid[])`, [`${nameBase}%`, [ops.id, opsOther.id, finance.id]]);
    await query('DELETE FROM students WHERE id = ANY($1::uuid[])', [[studentA.id, studentB.id]]);
    await query('DELETE FROM class_access_codes WHERE id=$1', [codes[0].id]);
  }
}
type Fixture = {
  base: string; className: string; code: string; nameBase: string;
  ops: Awaited<ReturnType<typeof makeAdmin>>; opsOther: Awaited<ReturnType<typeof makeAdmin>>; finance: Awaited<ReturnType<typeof makeAdmin>>;
  studentA: { id: string; admission: string }; studentB: { id: string; admission: string };
};

test('DEF-004b: a self-claimed student is pending and must be approved by Operations or Finance Admin', async () => {
  // Free-launch OFF; the free-launch ON case is covered by the DEF-004 test below.
  await withFixture('false', async ({ base, className, code, nameBase, ops, opsOther, finance, studentA, studentB }) => {
    const ok = { school: 'primary', className, code };

    // Invalid class code / admission number / school context still fail safely and create nothing.
    assert.equal((await claim(base, { ...ok, code: 'wrong-code', studentId: studentA.id, admission: studentA.admission })).status, 401);
    assert.equal((await claim(base, { ...ok, studentId: studentA.id, admission: 'D4B-WRONG' })).status, 404);
    assert.equal((await claim(base, { ...ok, school: 'secondary', studentId: studentA.id, admission: studentA.admission })).status, 401,
      'a class code is only valid in its own school');
    assert.equal((await claim(base, { ...ok, studentId: studentB.id, admission: studentA.admission })).status, 404,
      "another student's admission number does not match");
    const { rows: none } = await query('SELECT count(*)::int AS n FROM users WHERE full_name LIKE $1', [`${nameBase}%`]);
    assert.equal(none[0].n, 0);
    const { rows: unlinked } = await query('SELECT count(*)::int AS n FROM students WHERE id = ANY($1::uuid[]) AND user_id IS NULL', [[studentA.id, studentB.id]]);
    assert.equal(unlinked[0].n, 2);

    // A valid claim creates exactly one account, linked to the roster student, and it is pending.
    const claimed = await claim(base, { ...ok, studentId: studentA.id, admission: studentA.admission });
    assert.equal(claimed.status, 201);
    assert.equal(claimed.json.approval_required, true);
    const username = claimed.json.username as string;
    const row = await userState(username);
    assert.ok(row);
    assert.equal(row.role, 'student');
    assert.equal(row.school_code, 'primary');
    assert.equal(row.is_active, true);
    assert.equal(row.pending_admin_review, true);
    const { rows: link } = await query('SELECT user_id FROM students WHERE id=$1', [studentA.id]);
    assert.equal(String(link[0].user_id), row.id);

    // Repeating the claim neither creates a second account nor changes the pending state.
    assert.equal((await claim(base, { ...ok, studentId: studentA.id, admission: studentA.admission })).status, 404);
    const { rows: count } = await query('SELECT count(*)::int AS n FROM users WHERE full_name = $1', [`${nameBase} Alpha`]);
    assert.equal(count[0].n, 1);
    assert.equal((await userState(username))?.pending_admin_review, true);

    // Before approval: login reports pending, protected routes are refused, /auth/me still works.
    const l1 = await login(base, username);
    assert.equal(l1.status, 200);
    assert.equal(l1.json.pending_admin_review, true);
    assert.equal(l1.json.message, PENDING_APPROVAL_MESSAGE);
    const refused = await call(base, 'GET', '/protected', l1.json.access_token);
    assert.equal(refused.status, 403);
    assert.equal(refused.json.code, 'PENDING_APPROVAL');
    assert.equal(refused.json.error, PENDING_APPROVAL_MESSAGE);
    const me = await call(base, 'GET', '/auth/me', l1.json.access_token);
    assert.equal(me.status, 200);
    assert.equal(me.json.pending_admin_review, true);

    // A school-bound administrator of another school cannot see or approve this student.
    const otherList = await call(base, 'GET', '/registrations/pending', opsOther.token);
    assert.equal(otherList.status, 200);
    assert.ok(!otherList.json.registrations.some((r: { id: string }) => r.id === row.id));
    assert.equal((await call(base, 'POST', `/admin/users/${row.id}/approve`, opsOther.token, {})).status, 404);
    assert.equal((await call(base, 'POST', `/registrations/${row.id}/approve`, opsOther.token, {})).status, 404);
    assert.equal((await userState(username))?.pending_admin_review, true);

    // The student shows up for the Operations Admin of their school and can be approved there.
    const opsList = await call(base, 'GET', '/registrations/pending', ops.token);
    assert.ok(opsList.json.registrations.some((r: { id: string; role: string }) => r.id === row.id && r.role === 'student'));
    assert.equal((await call(base, 'POST', `/admin/users/${row.id}/approve`, ops.token, {})).status, 200);
    assert.equal((await userState(username))?.pending_admin_review, false);
    const l2 = await login(base, username);
    assert.equal(l2.json.pending_admin_review, false);
    assert.equal((await call(base, 'GET', '/protected', l2.json.access_token)).status, 200);
    assert.equal((await call(base, 'POST', `/admin/users/${row.id}/approve`, ops.token, {})).status, 409, 'not approvable twice');

    // Finance Admin approves a second claimed student through the narrow /registrations route only.
    const claimedB = await claim(base, { ...ok, studentId: studentB.id, admission: studentB.admission });
    assert.equal(claimedB.status, 201);
    const rowB = (await userState(claimedB.json.username))!;
    assert.equal(rowB.pending_admin_review, true);
    assert.equal((await call(base, 'POST', `/admin/users/${rowB.id}/approve`, finance.token, {})).status, 403, '/admin stays Operations-only');
    assert.equal((await call(base, 'POST', `/registrations/${rowB.id}/approve`, finance.token, {})).status, 200);
    const lB = await login(base, claimedB.json.username);
    assert.equal(lB.json.pending_admin_review, false);
    assert.equal((await call(base, 'GET', '/protected', lB.json.access_token)).status, 200);
  });
});

// DEF-004: free-launch mode must never waive student approval. With free launch ON a self-claimed
// student is still pending: login reports pending, protected routes return PENDING_APPROVAL,
// /auth/me still identifies the pending state, and approval restores normal access.
test('DEF-004: free-launch mode does not grant a pending claimed student access', async () => {
  await withFixture('true', async ({ base, className, code, ops, studentA }) => {
    const claimed = await claim(base, { school: 'primary', className, code, studentId: studentA.id, admission: studentA.admission });
    assert.equal(claimed.status, 201);
    assert.equal(claimed.json.approval_required, true, 'free-launch mode must not hide the approval requirement');
    const l = await login(base, claimed.json.username);
    assert.equal(l.status, 200);
    assert.equal(l.json.pending_admin_review, true);
    assert.equal(l.json.message, PENDING_APPROVAL_MESSAGE);
    const refused = await call(base, 'GET', '/protected', l.json.access_token);
    assert.equal(refused.status, 403);
    assert.equal(refused.json.code, 'PENDING_APPROVAL');
    assert.equal(refused.json.error, PENDING_APPROVAL_MESSAGE);
    const me = await call(base, 'GET', '/auth/me', l.json.access_token);
    assert.equal(me.status, 200);
    assert.equal(me.json.pending_admin_review, true);
    assert.equal(me.json.message, PENDING_APPROVAL_MESSAGE);
    const row = (await userState(claimed.json.username))!;
    assert.equal((await call(base, 'POST', `/admin/users/${row.id}/approve`, ops.token, {})).status, 200);
    const l2 = await login(base, claimed.json.username);
    assert.equal(l2.json.pending_admin_review, false);
    assert.equal((await call(base, 'GET', '/protected', l2.json.access_token)).status, 200, 'an approved student is not blocked in free-launch mode');
  });
});
