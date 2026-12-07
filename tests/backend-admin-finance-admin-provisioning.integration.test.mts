import 'express-async-errors';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import adminRouter from '../backend/src/routes/admin.js';
import { signAccess } from '../backend/src/utils/jwt.js';

after(async () => {
  await pool.end();
});

async function createAdmin(label: string, schoolCode: string | null, canManageAllSchools: boolean) {
  const username = `fin-prov-${label}-${randomUUID()}`;
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review,can_manage_all_schools)
     VALUES($1,'test-hash','admin',$2,$3,TRUE,FALSE,$4) RETURNING id`,
    [username, `Finance provisioning ${label}`, schoolCode, canManageAllSchools],
  );
  const id = String(rows[0].id);
  return {
    id,
    token: signAccess({ id, username, role: 'admin', school_code: schoolCode, assigned_class: null, assigned_subject_ids: [] }),
  };
}

async function startServer(): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  app.use(express.json());
  app.use('/admin', adminRouter);
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' });
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  return { server, baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}/admin` };
}

test('a global admin can create, list, edit, reissue and delete a school-less finance admin', async () => {
  // Global admin: no school of their own, picks Primary/Secondary in the switcher.
  const globalAdmin = await createAdmin('global', null, true);
  const primaryAdmin = await createAdmin('primary-admin', 'primary', false);
  const userIds: string[] = [globalAdmin.id, primaryAdmin.id];
  const started = await startServer();
  const call = (token: string, method: string, path: string, school: string | null, body?: Record<string, unknown>) =>
    fetch(`${started.baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...(school ? { 'x-school-code': school } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });

  try {
    // Create while a school is selected; even a school_code in the body must be ignored.
    const create = await call(globalAdmin.token, 'POST', '/users', 'primary', {
      username: `fin-prov-fa-${randomUUID()}`, full_name: 'Finance Admin Fixture',
      role: 'finance_admin', school_code: 'primary',
    });
    assert.equal(create.status, 201, 'global admin must be able to create a finance admin');
    const created = (await create.json() as { user: { id: string; school_code: string | null; activation_code: string } }).user;
    userIds.push(created.id);
    assert.equal(created.school_code, null, 'finance admin belongs to no school');
    assert.ok(created.activation_code, 'a one-time activation code is returned');
    const { rows } = await query('SELECT school_code, role FROM users WHERE id=$1', [created.id]);
    assert.equal(rows[0].school_code, null);
    assert.equal(rows[0].role, 'finance_admin');

    // Visible whichever school is selected.
    for (const school of ['primary', 'secondary']) {
      const list = await call(globalAdmin.token, 'GET', '/users', school);
      assert.equal(list.status, 200);
      const users = (await list.json() as { users: Array<{ id: string }> }).users;
      assert.ok(users.some(u => u.id === created.id), `finance admin is listed with ${school} selected`);
    }
    const onlyFinance = await call(globalAdmin.token, 'GET', '/users?role=finance_admin', 'secondary');
    assert.ok((await onlyFinance.json() as { users: Array<{ id: string }> }).users.some(u => u.id === created.id));

    // A school-bound admin neither sees nor touches it.
    const schoolList = await call(primaryAdmin.token, 'GET', '/users', null);
    assert.ok(!(await schoolList.json() as { users: Array<{ id: string }> }).users.some(u => u.id === created.id));
    assert.equal((await call(primaryAdmin.token, 'PUT', `/users/${created.id}`, null, { full_name: 'Nope' })).status, 404);
    assert.equal((await call(primaryAdmin.token, 'POST', `/users/${created.id}/reissue-activation-code`, null, {})).status, 404);
    assert.equal((await call(primaryAdmin.token, 'DELETE', `/users/${created.id}`, null)).status, 404);

    // The global admin can manage it with a school selected.
    assert.equal((await call(globalAdmin.token, 'PUT', `/users/${created.id}`, 'secondary', { full_name: 'Finance Admin Renamed', school_code: null })).status, 200);
    assert.equal((await call(globalAdmin.token, 'POST', `/users/${created.id}/reissue-activation-code`, 'secondary', {})).status, 200);
    const { rows: stillSchoolless } = await query('SELECT school_code, full_name FROM users WHERE id=$1', [created.id]);
    assert.equal(stillSchoolless[0].school_code, null);
    assert.equal(stillSchoolless[0].full_name, 'Finance Admin Renamed');
    assert.equal((await call(globalAdmin.token, 'DELETE', `/users/${created.id}`, 'primary')).status, 200);

    // School-bound admins still cannot create one.
    const denied = await call(primaryAdmin.token, 'POST', '/users', null, {
      username: `fin-prov-denied-${randomUUID()}`, full_name: 'Denied', role: 'finance_admin',
    });
    assert.equal(denied.status, 403);
  } finally {
    await new Promise<void>(resolve => started.server.close(() => resolve()));
    await query('DELETE FROM users WHERE id = ANY($1::uuid[])', [userIds]).catch(() => undefined);
  }
});
