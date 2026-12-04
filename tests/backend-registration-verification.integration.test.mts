import 'express-async-errors';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import adminRouter from '../backend/src/routes/admin.js';
import registrationsRouter from '../backend/src/routes/registrations.js';
import { signAccess } from '../backend/src/utils/jwt.js';

// DEF-009: Finance Admin must be able to verify (view / approve / reject) registrations, and must
// NOT gain any other Operations Admin capability. Enforced and tested at the API, not the UI.

after(async () => {
  await pool.end();
});

type Role = 'admin' | 'finance_admin' | 'student' | 'parent' | 'teacher';

async function createUser(label: string, role: Role, schoolCode: string | null, pending = false) {
  const username = `def009-${label}-${randomUUID()}`;
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review)
     VALUES($1,'test-hash',$2,$3,$4,TRUE,$5) RETURNING id`,
    [username, role, `DEF009 ${label}`, schoolCode, pending],
  );
  const id = String(rows[0].id);
  return { id, username, token: signAccess({ id, username, role, school_code: schoolCode, assigned_class: null, assigned_subject_ids: [] }) };
}

async function startServer() {
  const app = express();
  app.use(express.json());
  app.use('/admin', adminRouter);
  app.use('/registrations', registrationsRouter);
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' });
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  return { server, baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

async function state(id: string) {
  const { rows } = await query('SELECT is_active,pending_admin_review,revocation_reason FROM users WHERE id=$1', [id]);
  return rows[0] as { is_active: boolean; pending_admin_review: boolean; revocation_reason: string | null };
}

test('DEF-009 Finance Admin can verify registrations but nothing else in /admin', async () => {
  const finance = await createUser('finance', 'finance_admin', null);
  const opsPrimary = await createUser('ops-primary', 'admin', 'primary');
  const teacher = await createUser('teacher', 'teacher', 'primary');
  const student = await createUser('student-actor', 'student', 'primary');
  const parentActor = await createUser('parent-actor', 'parent', 'primary');
  const pPrimary = await createUser('pending-primary', 'parent', 'primary', true);
  const pPrimary2 = await createUser('pending-primary-2', 'parent', 'primary', true);
  const pSecondary = await createUser('pending-secondary', 'parent', 'secondary', true);
  const pStudent = await createUser('pending-student', 'student', 'secondary', true);
  const pTeacher = await createUser('pending-teacher-no-allocation', 'teacher', 'primary', true);
  const pendingAdminAccount = await createUser('pending-admin-account', 'admin', 'primary', true);
  const pendingFinanceAccount = await createUser('pending-finance-account', 'finance_admin', null, true);
  const all = [finance, opsPrimary, teacher, student, parentActor, pPrimary, pPrimary2, pSecondary, pStudent, pTeacher, pendingAdminAccount, pendingFinanceAccount];
  let server: Server | undefined;
  try {
    const started = await startServer();
    server = started.server;
    const call = (method: string, token: string | null, path: string, body?: Record<string, unknown>, headers: Record<string, string> = {}) =>
      fetch(`${started.baseUrl}${path}`, {
        method,
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json', ...headers },
        body: body ? JSON.stringify(body) : undefined,
      });
    const pending = async (token: string, headers: Record<string, string> = {}) => {
      const res = await call('GET', token, '/registrations/pending', undefined, headers);
      return { status: res.status, rows: ((await res.json()) as { registrations?: Array<Record<string, unknown>> }).registrations ?? [] };
    };

    // ── Allowed: Finance Admin lists registrations awaiting verification, both schools by default ──
    const listed = await pending(finance.token);
    assert.equal(listed.status, 200);
    const ids = new Set(listed.rows.map(r => String(r.id)));
    for (const u of [pPrimary, pPrimary2, pSecondary, pStudent, pTeacher]) assert.ok(ids.has(u.id), `${u.username} should be listed`);
    // Administrator accounts are never reviewable through this route, even if flagged pending.
    assert.ok(!ids.has(pendingAdminAccount.id) && !ids.has(pendingFinanceAccount.id));
    assert.ok(listed.rows.every(r => ['student', 'parent', 'teacher'].includes(String(r.role))));
    // No credential material is exposed.
    for (const r of listed.rows) {
      for (const k of ['password_hash', 'refresh_token', 'email', 'pin_hash_version']) assert.ok(!(k in r), `${k} must not be returned`);
    }
    // Finance Admin may narrow to one school.
    const onlySecondary = await pending(finance.token, { 'x-school-code': 'secondary' });
    assert.ok(onlySecondary.rows.length > 0 && onlySecondary.rows.every(r => r.school_code === 'secondary'));

    // ── Allowed: approve, and reject with a reason ──
    assert.equal((await call('POST', finance.token, `/registrations/${pPrimary.id}/approve`, {})).status, 200);
    assert.equal((await state(pPrimary.id)).pending_admin_review, false);
    assert.equal((await call('POST', finance.token, `/registrations/${pPrimary.id}/approve`, {})).status, 409);
    assert.equal((await call('POST', finance.token, `/registrations/${pPrimary2.id}/reject`, {})).status, 400, 'reason required');
    assert.equal((await call('POST', finance.token, `/registrations/${pPrimary2.id}/reject`, { reason: 'Not on admission list' })).status, 200);
    const rejected = await state(pPrimary2.id);
    assert.equal(rejected.is_active, false);
    assert.equal(rejected.pending_admin_review, true);
    assert.equal(rejected.revocation_reason, 'Not on admission list');
    // The audit record names the Finance Admin as the actor.
    const { rows: audit } = await query(
      `SELECT actor_role FROM audit_log WHERE entity_id=$1 AND action IN ('approve_self_registered_user','reject_self_registered_user')`,
      [pPrimary.id],
    );
    assert.equal(audit.length, 1);
    assert.equal(audit[0].actor_role, 'finance_admin');
    // A teacher request cannot be approved until the administrator makes an actual allocation.
    assert.equal((await call('POST', finance.token, `/registrations/${pTeacher.id}/approve`, {})).status, 409);
    assert.equal((await state(pTeacher.id)).pending_admin_review, true);
    // A pending student can be approved by Finance Admin (both admin types verify).
    assert.equal((await call('POST', finance.token, `/registrations/${pStudent.id}/approve`, {}, { 'x-school-code': 'secondary' })).status, 200);

    // ── Prohibited: Finance Admin cannot decide on administrator accounts ──
    for (const target of [pendingAdminAccount, pendingFinanceAccount]) {
      assert.equal((await call('POST', finance.token, `/registrations/${target.id}/approve`, {})).status, 404);
      assert.equal((await call('POST', finance.token, `/registrations/${target.id}/reject`, { reason: 'Not eligible' })).status, 404);
      const s = await state(target.id);
      assert.equal(s.is_active, true);
      assert.equal(s.pending_admin_review, true);
    }
    assert.equal((await call('POST', finance.token, '/registrations/not-a-uuid/approve', {})).status, 404);

    // ── Prohibited: Operations-only /admin stays closed to Finance Admin ──
    const forbidden: Array<[string, string, Record<string, unknown>?]> = [
      ['GET', '/admin/users'],
      ['POST', '/admin/users', { username: 'x', role: 'parent', full_name: 'X' }],
      ['PUT', `/admin/users/${pSecondary.id}`, { is_active: false }],
      ['DELETE', `/admin/users/${pSecondary.id}`],
      ['POST', `/admin/users/${pSecondary.id}/approve`, {}],
      ['POST', `/admin/users/${pSecondary.id}/reject`, { reason: 'Not eligible' }],
      ['POST', `/admin/users/${pSecondary.id}/reset-password`, {}],
    ];
    for (const [method, path, body] of forbidden) {
      assert.equal((await call(method, finance.token, path, body)).status, 403, `${method} ${path} must stay Operations-only`);
    }
    const untouched = await state(pSecondary.id);
    assert.equal(untouched.is_active, true);
    assert.equal(untouched.pending_admin_review, true);

    // ── Prohibited: other roles and anonymous callers ──
    for (const actor of [teacher, student, parentActor]) {
      assert.equal((await call('GET', actor.token, '/registrations/pending')).status, 403);
      assert.equal((await call('POST', actor.token, `/registrations/${pSecondary.id}/approve`, {})).status, 403);
      assert.equal((await call('POST', actor.token, `/registrations/${pSecondary.id}/reject`, { reason: 'Not eligible' })).status, 403);
    }
    assert.equal((await call('GET', null, '/registrations/pending')).status, 401);

    // ── Operations Admin: still verifies, and a school-bound admin stays inside its school ──
    const opsList = await pending(opsPrimary.token);
    assert.equal(opsList.status, 200);
    assert.ok(opsList.rows.every(r => r.school_code === 'primary'));
    assert.equal((await pending(opsPrimary.token, { 'x-school-code': 'secondary' })).status, 403);
    assert.equal((await call('POST', opsPrimary.token, `/registrations/${pSecondary.id}/approve`, {})).status, 404);
    assert.equal((await call('POST', opsPrimary.token, `/registrations/${pSecondary.id}/reject`, { reason: 'Not eligible' })).status, 404);
    assert.equal((await state(pSecondary.id)).pending_admin_review, true);
    assert.equal((await call('POST', opsPrimary.token, `/admin/users/${pSecondary.id}/approve`, {})).status, 404);
    // Finance Admin, with no school of its own, can still decide the secondary-school registration.
    assert.equal((await call('POST', finance.token, `/registrations/${pSecondary.id}/approve`, {})).status, 200);
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    // audit_log is append-only: tagged rows are intentionally left behind, as in the other suites.
    await query('DELETE FROM users WHERE id = ANY($1::uuid[])', [all.map(u => u.id)]);
  }
});

test('DEF-009 Finance Admin rejection: audited with reason, sessions revoked, record kept, no re-decisions, reactivation grants nothing', async () => {
  const finance = await createUser('finance-reject', 'finance_admin', null);
  const ops = await createUser('ops-reactivate', 'admin', 'primary');
  const target = await createUser('reject-target', 'parent', 'primary', true);
  const inactivePending = await createUser('inactive-pending', 'student', 'primary', true);
  const approved = await createUser('already-approved', 'parent', 'primary', false);
  const all = [finance, ops, target, inactivePending, approved];
  let server: Server | undefined;
  try {
    await query('UPDATE users SET is_active=FALSE WHERE id=$1', [inactivePending.id]);
    await query(`INSERT INTO auth_sessions(user_id, refresh_hash, expires_at) VALUES($1,$2, now() + interval '1 day')`, [target.id, randomUUID()]);
    const started = await startServer();
    server = started.server;
    const call = (method: string, token: string, path: string, body?: Record<string, unknown>) =>
      fetch(`${started.baseUrl}${path}`, {
        method,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });

    // Reason is mandatory and bounded; nothing changes without a valid one.
    for (const body of [{}, { reason: '' }, { reason: '  ' }, { reason: 'ab' }, { reason: 'x'.repeat(301) }, { reason: 7 }]) {
      assert.equal((await call('POST', finance.token, `/registrations/${target.id}/reject`, body as Record<string, unknown>)).status, 400);
    }
    assert.equal((await state(target.id)).is_active, true);

    assert.equal((await call('POST', finance.token, `/registrations/${target.id}/reject`, { reason: 'Not a parent here' })).status, 200);
    const s = await state(target.id);
    assert.deepEqual({ active: s.is_active, pending: s.pending_admin_review }, { active: false, pending: true });
    assert.equal((await query('SELECT count(*)::int AS n FROM users WHERE id=$1', [target.id])).rows[0].n, 1, 'record preserved');

    const { rows: audit } = await query(
      `SELECT actor_role, detail FROM audit_log WHERE entity_id=$1 AND action='reject_self_registered_user'`, [target.id]);
    assert.equal(audit.length, 1);
    assert.equal(audit[0].actor_role, 'finance_admin');
    const { rows: sessions } = await query('SELECT revoked_at FROM auth_sessions WHERE user_id=$1', [target.id]);
    assert.ok(sessions.length === 1 && sessions[0].revoked_at, 'sessions revoked');

    // No repeat or cross-state decisions.
    assert.equal((await call('POST', finance.token, `/registrations/${target.id}/reject`, { reason: 'Again please' })).status, 409);
    assert.equal((await call('POST', finance.token, `/registrations/${target.id}/approve`, {})).status, 409, 'rejected (inactive) account is not approvable');
    assert.equal((await call('POST', finance.token, `/registrations/${inactivePending.id}/approve`, {})).status, 409, 'inactive pending account');
    assert.equal((await call('POST', finance.token, `/registrations/${approved.id}/approve`, {})).status, 409, 'already approved');
    assert.equal((await call('POST', finance.token, `/registrations/${approved.id}/reject`, { reason: 'Should not work' })).status, 409, 'cannot reject an approved account');
    assert.equal((await state(inactivePending.id)).pending_admin_review, true);

    // Finance Admin cannot reactivate; Operations can, and that alone does not clear the approval gate.
    assert.equal((await call('PUT', finance.token, `/admin/users/${target.id}`, { is_active: true })).status, 403);
    assert.equal((await call('PUT', ops.token, `/admin/users/${target.id}`, { is_active: true })).status, 200);
    const after = await state(target.id);
    assert.deepEqual({ active: after.is_active, pending: after.pending_admin_review }, { active: true, pending: true });
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    await query('DELETE FROM users WHERE id = ANY($1::uuid[])', [all.map(u => u.id)]);
  }
});


test('Rejected teacher restoration returns the account to review without approving or changing its requested Primary 2 allocation', async () => {
  const admin = await createUser('restore-ops', 'admin', 'primary');
  const teacher = await createUser('restore-teacher', 'teacher', 'primary', true);
  const className = 'Primary 2';
  let classId = 0;
  let createdClass = false;
  let server: Server | undefined;
  try {
    const existingClass = await query(
      'SELECT id FROM classes WHERE school_code=$1 AND name=$2 ORDER BY id LIMIT 1',
      ['primary', className],
    );
    if (existingClass.rows[0]) {
      classId = Number(existingClass.rows[0].id);
    } else {
      const created = await query(
        'INSERT INTO classes(school_code,name) VALUES($1,$2) RETURNING id',
        ['primary', className],
      );
      classId = Number(created.rows[0].id);
      createdClass = true;
    }
    await query(
      `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin)
       VALUES($1,'primary',$2,'class_teacher',NULL,'pending','self_registration')`,
      [teacher.id, classId],
    );
    await query(
      'UPDATE users SET is_active=FALSE,revocation_reason=$2 WHERE id=$1',
      [teacher.id, 'Initial registration rejected; review requested again'],
    );

    const started = await startServer();
    server = started.server;
    const call = (method: string, token: string, path: string, body?: Record<string, unknown>) =>
      fetch(`${started.baseUrl}${path}`, {
        method,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });

    const before = await call('GET', admin.token, '/admin/users');
    assert.equal(before.status, 200);
    const beforeRows = (await before.json() as { users: Array<Record<string, unknown>> }).users;
    const hiddenTeacher = beforeRows.find(row => row.id === teacher.id);
    assert.ok(hiddenTeacher, 'inactive rejected teacher remains in the admin user register');
    assert.equal(hiddenTeacher.is_active, false);
    assert.equal(hiddenTeacher.pending_admin_review, true);
    assert.equal(hiddenTeacher.revocation_reason, 'Initial registration rejected; review requested again');

    // Ordinary reactivation is blocked for rejected teachers; the explicit,
    // audited restore action is the only route back into the review queue.
    const genericReactivate = await call('PUT', admin.token, `/admin/users/${teacher.id}`, { is_active: true });
    assert.equal(genericReactivate.status, 409);

    const restored = await call('POST', admin.token, `/admin/users/${teacher.id}/restore-registration`, {});
    assert.equal(restored.status, 200);
    assert.deepEqual(await restored.json(), { ok: true, pending_admin_review: true, login_allowed: true, teacher_dashboard_access_granted: false });

    const account = await state(teacher.id);
    assert.deepEqual(
      { active: account.is_active, pending: account.pending_admin_review, reason: account.revocation_reason },
      { active: true, pending: true, reason: null },
    );

    const { rows: allocation } = await query(
      `SELECT class_id,status,origin,role FROM teacher_assignments WHERE user_id=$1`,
      [teacher.id],
    );
    assert.deepEqual(allocation.map(row => [Number(row.class_id), row.status, row.origin, row.role]),
      [[classId, 'pending', 'self_registration', 'class_teacher']],
      'the original Primary 2 request remains pending and unchanged',
    );

    const pendingResponse = await call('GET', admin.token, '/registrations/pending');
    assert.equal(pendingResponse.status, 200);
    const pendingRows = (await pendingResponse.json() as { registrations: Array<Record<string, unknown>> }).registrations;
    const visibleAgain = pendingRows.find(row => row.id === teacher.id);
    assert.ok(visibleAgain, 'restored teacher reappears in the registration review queue');
    const requests = visibleAgain.requested_teacher_assignments as Array<Record<string, unknown>>;
    assert.ok(requests.some(row => row.class_name === className && row.status === 'pending'));

    const genericApproval = await call('POST', admin.token, `/registrations/${teacher.id}/approve`, {});
    assert.equal(genericApproval.status, 409, 'teacher must receive a fresh explicit allocation before approval');

    const { rows: audit } = await query(
      `SELECT actor_role,detail FROM audit_log
        WHERE entity_id=$1 AND action='restore_rejected_teacher_registration_for_review'`,
      [teacher.id],
    );
    assert.equal(audit.length, 1);
    assert.equal(audit[0].actor_role, 'admin');
    assert.match(audit[0].detail, /fresh review/i);
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    await query('DELETE FROM users WHERE id = ANY($1::uuid[])', [[admin.id, teacher.id]]);
    if (createdClass && classId) await query('DELETE FROM classes WHERE id=$1', [classId]);
  }
});
