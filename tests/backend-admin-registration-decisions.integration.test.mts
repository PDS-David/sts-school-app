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
import { requireAuth } from '../backend/src/middleware/auth.js';
import { signAccess } from '../backend/src/utils/jwt.js';
import { loadTeacherGrants } from '../backend/src/utils/teacherAuthorization.js';

// DEF-006: database-backed tests for approving and rejecting self-registered accounts.
// Parents are used as targets because, unlike students, they are never waived by the
// free-launch setting, so requireAuth's pending check can be observed end to end.

after(async () => {
  await pool.end();
});

type Role = 'admin' | 'student' | 'parent' | 'teacher';

async function createUser(label: string, role: Role, schoolCode: string | null, opts: { pending?: boolean; active?: boolean } = {}) {
  const username = `def006-${label}-${randomUUID()}`;
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review)
     VALUES($1,'test-hash',$2,$3,$4,$5,$6) RETURNING id`,
    [username, role, `DEF006 ${label}`, schoolCode, opts.active ?? true, opts.pending ?? false],
  );
  const id = String(rows[0].id);
  return {
    id,
    username,
    token: signAccess({ id, username, role, school_code: schoolCode, assigned_class: null, assigned_subject_ids: [] }),
  };
}

async function startServer(): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  app.use(express.json());
  app.use('/admin', adminRouter);
  app.use('/registrations', registrationsRouter);
  // Minimal protected route: lets the test observe requireAuth's real decision for an account.
  app.get('/probe', requireAuth, (_req, res) => res.json({ ok: true }));
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' });
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const port = (server.address() as AddressInfo).port;
  return { server, baseUrl: `http://127.0.0.1:${port}` };
}

async function userRow(id: string) {
  const { rows } = await query(
    'SELECT is_active,pending_admin_review,revocation_reason,refresh_token FROM users WHERE id=$1', [id],
  );
  return rows[0] as { is_active: boolean; pending_admin_review: boolean; revocation_reason: string | null; refresh_token: string | null } | undefined;
}

test('DEF-006 approval and rejection of registrations', async () => {
  const primaryAdmin = await createUser('primary-admin', 'admin', 'primary');
  const secondaryAdmin = await createUser('secondary-admin', 'admin', 'secondary');
  const teacherActor = await createUser('teacher-actor', 'teacher', 'primary');
  const studentActor = await createUser('student-actor', 'student', 'primary');
  const pendingA = await createUser('pending-a', 'parent', 'primary', { pending: true });
  const pendingOtherSchool = await createUser('pending-other-school', 'parent', 'secondary', { pending: true });
  const alreadyApproved = await createUser('already-approved', 'parent', 'primary');
  const pendingInactive = await createUser('pending-inactive', 'parent', 'primary', { pending: true, active: false });
  const allIds = [
    primaryAdmin.id, secondaryAdmin.id, teacherActor.id, studentActor.id,
    pendingA.id, pendingOtherSchool.id, alreadyApproved.id, pendingInactive.id,
  ];
  let server: Server | undefined;

  try {
    const started = await startServer();
    server = started.server;
    const call = (method: string, token: string, path: string, body?: Record<string, unknown>) => fetch(`${started.baseUrl}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const post = (token: string, path: string, body: Record<string, unknown> = {}) => call('POST', token, `/admin${path}`, body);
    const probe = async (token: string) => {
      const res = await call('GET', token, '/probe');
      return { status: res.status, body: await res.json().catch(() => ({})) as { code?: string } };
    };

    // 8. Unauthorized users (teacher, student) cannot approve or reject. Nothing changes.
    for (const actor of [teacherActor, studentActor]) {
      assert.equal((await post(actor.token, `/users/${pendingA.id}/approve`)).status, 403);
      assert.equal((await post(actor.token, `/users/${pendingA.id}/reject`, { reason: 'Not eligible' })).status, 403);
    }
    let row = await userRow(pendingA.id);
    assert.equal(row?.is_active, true);
    assert.equal(row?.pending_admin_review, true);

    // 9. School boundary: a school-bound admin cannot decide another school's registration.
    assert.equal((await post(primaryAdmin.token, `/users/${pendingOtherSchool.id}/approve`)).status, 404);
    assert.equal((await post(primaryAdmin.token, `/users/${pendingOtherSchool.id}/reject`, { reason: 'Not eligible' })).status, 404);
    row = await userRow(pendingOtherSchool.id);
    assert.equal(row?.is_active, true);
    assert.equal(row?.pending_admin_review, true);
    assert.equal(row?.revocation_reason, null);

    // 2 + 3. An approved account, and a pending-but-inactive account, cannot be approved.
    assert.equal((await post(primaryAdmin.token, `/users/${alreadyApproved.id}/approve`)).status, 409);
    assert.equal((await post(primaryAdmin.token, `/users/${pendingInactive.id}/approve`)).status, 409);
    row = await userRow(pendingInactive.id);
    assert.equal(row?.is_active, false);
    assert.equal(row?.pending_admin_review, true);
    // A non-pending account cannot be "rejected" either (would deactivate a real user).
    assert.equal((await post(primaryAdmin.token, `/users/${alreadyApproved.id}/reject`, { reason: 'Not eligible' })).status, 409);
    assert.equal((await userRow(alreadyApproved.id))?.is_active, true);

    // 4. Rejection requires a real reason.
    for (const reason of [undefined, '', '   ', 'ab', 'x'.repeat(301), 42]) {
      const res = await post(primaryAdmin.token, `/users/${pendingA.id}/reject`, reason === undefined ? {} : { reason });
      assert.equal(res.status, 400, `reason ${JSON.stringify(reason)} must be refused`);
    }
    row = await userRow(pendingA.id);
    assert.equal(row?.is_active, true);
    assert.equal(row?.pending_admin_review, true);

    // Before any decision the pending parent is refused by requireAuth.
    const before = await probe(pendingA.token);
    assert.equal(before.status, 403);
    assert.equal(before.body.code, 'PENDING_APPROVAL');

    // 6. Rejection revokes active sessions. Seed two live sessions and a legacy refresh token.
    for (let i = 0; i < 2; i += 1) {
      await query(
        `INSERT INTO auth_sessions(user_id,refresh_hash,expires_at) VALUES($1,$2,now() + interval '1 day')`,
        [pendingA.id, `def006-${randomUUID()}`],
      );
    }
    await query(`UPDATE users SET refresh_token='legacy-token' WHERE id=$1`, [pendingA.id]);

    const reason = 'Name not found on the admission list';
    const rejected = await post(primaryAdmin.token, `/users/${pendingA.id}/reject`, { reason: `  ${reason}  ` });
    assert.equal(rejected.status, 200);

    // 5. The record is preserved (deactivated, not deleted), with the reason and audit history.
    row = await userRow(pendingA.id);
    assert.ok(row, 'rejected user must not be deleted');
    assert.equal(row.is_active, false);
    assert.equal(row.pending_admin_review, true, 'a rejected account stays flagged pending');
    assert.equal(row.revocation_reason, reason);
    assert.equal(row.refresh_token, null);
    const { rows: sessions } = await query(
      'SELECT revoked_at,revoked_reason FROM auth_sessions WHERE user_id=$1', [pendingA.id],
    );
    assert.equal(sessions.length, 2, 'sessions are revoked, not deleted');
    assert.ok(sessions.every(s => s.revoked_at && s.revoked_reason === 'registration_rejected'));
    const { rows: audit } = await query(
      `SELECT actor_id,school_code,metadata FROM audit_log
        WHERE action='reject_self_registered_user' AND entity_id=$1`, [pendingA.id],
    );
    assert.equal(audit.length, 1);
    assert.equal(String(audit[0].actor_id), primaryAdmin.id);
    assert.equal(audit[0].school_code, 'primary');
    assert.equal(audit[0].metadata?.reason, reason);

    // A rejected account has no access, and cannot be rejected or approved again.
    assert.equal((await probe(pendingA.token)).status, 401);
    assert.equal((await post(primaryAdmin.token, `/users/${pendingA.id}/reject`, { reason: 'Again please' })).status, 409);
    assert.equal((await post(primaryAdmin.token, `/users/${pendingA.id}/approve`)).status, 409);

    // 7. Reactivation alone does not restore protected access: the account is still pending.
    const reactivated = await call('PUT', primaryAdmin.token, `/admin/users/${pendingA.id}`, { is_active: true });
    assert.equal(reactivated.status, 200);
    row = await userRow(pendingA.id);
    assert.equal(row?.is_active, true);
    assert.equal(row?.pending_admin_review, true);
    assert.equal(row?.revocation_reason, null);
    const afterReactivation = await probe(pendingA.token);
    assert.equal(afterReactivation.status, 403);
    assert.equal(afterReactivation.body.code, 'PENDING_APPROVAL');

    // 1 + 10. Explicit approval of a genuinely pending, active account works and grants access.
    assert.equal((await post(primaryAdmin.token, `/users/${pendingA.id}/approve`)).status, 200);
    row = await userRow(pendingA.id);
    assert.equal(row?.pending_admin_review, false);
    assert.equal(row?.is_active, true);
    assert.equal((await probe(pendingA.token)).status, 200);
    assert.equal((await post(primaryAdmin.token, `/users/${pendingA.id}/approve`)).status, 409, 'approval is not repeatable');

    // 9 (positive). The other school's own admin can decide that school's registration.
    assert.equal((await post(secondaryAdmin.token, `/users/${pendingOtherSchool.id}/reject`, { reason: 'Duplicate registration' })).status, 200);
    assert.equal((await userRow(pendingOtherSchool.id))?.is_active, false);
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    // audit_log is append-only: tagged rows are intentionally left behind, as in the other suites.
    await query('DELETE FROM users WHERE id = ANY($1::uuid[])', [allIds]);
  }
});


test('approval activates all pending self-registration teacher class/subject grants atomically', async () => {
  const admin = await createUser('allocation-admin', 'admin', 'secondary');
  const teacher = await createUser('allocation-teacher', 'teacher', 'secondary', { pending: true });
  const classNames = [`DEF006 Allocation A ${randomUUID()}`, `DEF006 Allocation B ${randomUUID()}`];
  let server: Server | undefined;
  try {
    await query(
      'INSERT INTO classes(school_code,name) VALUES($1,$2),($1,$3)',
      ['secondary', classNames[0], classNames[1]],
    );
    const { rows: classes } = await query(
      'SELECT id,name FROM classes WHERE school_code=$1 AND name=ANY($2::text[]) ORDER BY name',
      ['secondary', classNames],
    );
    const { rows: subjects } = await query(
      "SELECT id FROM subjects WHERE school_code='secondary' ORDER BY id LIMIT 2",
    );
    assert.equal(classes.length, 2, 'two secondary classes are created for the approval fixture');
    assert.equal(subjects.length, 2, 'migration 0024 supplies two canonical secondary subjects');
    for (const cls of classes) {
      for (const subject of subjects) {
        await query(
          `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin)
           VALUES($1,'secondary',$2,'subject_teacher',$3,'pending','self_registration')`,
          [teacher.id, cls.id, subject.id],
        );
      }
    }
    const started = await startServer();
    server = started.server;
    const response = await fetch(`${started.baseUrl}/admin/users/${teacher.id}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${admin.token}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(response.status, 200, await response.text());
    const { rows: assignments } = await query(
      'SELECT status,origin,decided_by,decided_at FROM teacher_assignments WHERE user_id=$1',
      [teacher.id],
    );
    assert.equal(assignments.length, 4);
    assert.ok(assignments.every(row => row.status === 'approved' && row.origin === 'self_registration'));
    assert.ok(assignments.every(row => String(row.decided_by) === admin.id && row.decided_at));
    const grants = await loadTeacherGrants({ query }, teacher.id, 'secondary');
    assert.equal(grants.classTeacherClasses.length, 0);
    assert.deepEqual(Object.keys(grants.subjectGrants).sort(), classes.map(row => String(row.name)).sort());
    assert.ok(Object.values(grants.subjectGrants).every(ids => ids.length === 2));
    const { rows: account } = await query('SELECT pending_admin_review FROM users WHERE id=$1', [teacher.id]);
    assert.equal(account[0].pending_admin_review, false);
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[admin.id, teacher.id]]);
    await query('DELETE FROM classes WHERE school_code=$1 AND name=ANY($2::text[])', ['secondary', classNames]);
  }
});

test('approval activates all pending self-registration class-teacher grants atomically', async () => {
  const admin = await createUser('class-allocation-admin', 'admin', 'primary');
  const teacher = await createUser('class-allocation-teacher', 'teacher', 'primary', { pending: true });
  const classNames = [`DEF006 Class Teacher A ${randomUUID()}`, `DEF006 Class Teacher B ${randomUUID()}`];
  let server: Server | undefined;
  try {
    await query(
      'INSERT INTO classes(school_code,name) VALUES($1,$2),($1,$3)',
      ['primary', classNames[0], classNames[1]],
    );
    const { rows: classes } = await query(
      'SELECT id,name FROM classes WHERE school_code=$1 AND name=ANY($2::text[]) ORDER BY name',
      ['primary', classNames],
    );
    assert.equal(classes.length, 2);
    for (const cls of classes) {
      await query(
        `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin)
         VALUES($1,'primary',$2,'class_teacher',NULL,'pending','self_registration')`,
        [teacher.id, cls.id],
      );
    }
    const started = await startServer();
    server = started.server;
    const response = await fetch(`${started.baseUrl}/admin/users/${teacher.id}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${admin.token}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(response.status, 200, await response.text());
    const { rows: assignments } = await query(
      'SELECT role,subject_id,status,origin,decided_by,decided_at FROM teacher_assignments WHERE user_id=$1',
      [teacher.id],
    );
    assert.equal(assignments.length, 2);
    assert.ok(assignments.every(row => row.role === 'class_teacher' && row.subject_id === null));
    assert.ok(assignments.every(row => row.status === 'approved' && row.origin === 'self_registration'));
    assert.ok(assignments.every(row => String(row.decided_by) === admin.id && row.decided_at));
    const grants = await loadTeacherGrants({ query }, teacher.id, 'primary');
    assert.deepEqual(grants.classTeacherClasses.sort(), classNames.sort());
    assert.deepEqual(grants.subjectGrants, {});
    const { rows: account } = await query('SELECT pending_admin_review FROM users WHERE id=$1', [teacher.id]);
    assert.equal(account[0].pending_admin_review, false);
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[admin.id, teacher.id]]);
    await query('DELETE FROM classes WHERE school_code=$1 AND name=ANY($2::text[])', ['secondary', classNames]);
  }
});

test('incomplete subject-teacher class/subject matrix cannot be partially approved', async () => {
  const admin = await createUser('incomplete-allocation-admin', 'admin', 'secondary');
  const teacher = await createUser('incomplete-allocation-teacher', 'teacher', 'secondary', { pending: true });
  const classNames = [`DEF006 Incomplete A ${randomUUID()}`, `DEF006 Incomplete B ${randomUUID()}`];
  let server: Server | undefined;
  try {
    await query(
      'INSERT INTO classes(school_code,name) VALUES($1,$2),($1,$3)',
      ['secondary', classNames[0], classNames[1]],
    );
    const { rows: classes } = await query(
      'SELECT id,name FROM classes WHERE school_code=$1 AND name=ANY($2::text[]) ORDER BY name',
      ['secondary', classNames],
    );
    const { rows: subjects } = await query(
      "SELECT id FROM subjects WHERE school_code='secondary' ORDER BY id LIMIT 2",
    );
    assert.equal(classes.length, 2);
    assert.equal(subjects.length, 2);
    // Deliberately omit the final class/subject pair from the required 2 x 2 matrix.
    for (const [index, cls] of classes.entries()) {
      const selected = index === 0 ? subjects : subjects.slice(0, 1);
      for (const subject of selected) {
        await query(
          `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin)
           VALUES($1,'secondary',$2,'subject_teacher',$3,'pending','self_registration')`,
          [teacher.id, cls.id, subject.id],
        );
      }
    }
    const started = await startServer();
    server = started.server;
    const response = await fetch(`${started.baseUrl}/admin/users/${teacher.id}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${admin.token}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(response.status, 400, await response.text());
    const { rows: assignments } = await query(
      'SELECT status,decided_by,decided_at FROM teacher_assignments WHERE user_id=$1',
      [teacher.id],
    );
    assert.equal(assignments.length, 3);
    assert.ok(assignments.every(row => row.status === 'pending' && row.decided_by === null && row.decided_at === null));
    const { rows: account } = await query(
      'SELECT is_active,pending_admin_review FROM users WHERE id=$1',
      [teacher.id],
    );
    assert.equal(account[0].is_active, true);
    assert.equal(account[0].pending_admin_review, true);
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[admin.id, teacher.id]]);
    await query('DELETE FROM classes WHERE school_code=$1 AND name=ANY($2::text[])', ['secondary', classNames]);
  }
});

test('administrator registration review returns requested teacher allocations only within school scope', async () => {
  const primaryAdmin = await createUser('review-primary-admin', 'admin', 'primary');
  const secondaryAdmin = await createUser('review-secondary-admin', 'admin', 'secondary');
  const teacher = await createUser('review-pending-teacher', 'teacher', 'secondary', { pending: true });
  const classNames = [`DEF006 Review A ${randomUUID()}`, `DEF006 Review B ${randomUUID()}`];
  let server: Server | undefined;
  try {
    await query(
      'INSERT INTO classes(school_code,name) VALUES($1,$2),($1,$3)',
      ['secondary', classNames[0], classNames[1]],
    );
    const { rows: classes } = await query(
      'SELECT id,name FROM classes WHERE school_code=$1 AND name=ANY($2::text[]) ORDER BY name',
      ['secondary', classNames],
    );
    const { rows: subjects } = await query(
      "SELECT id,name FROM subjects WHERE school_code='secondary' ORDER BY id LIMIT 1", 
    );
    assert.equal(classes.length, 2);
    assert.equal(subjects.length, 1);
    for (const cls of classes) {
      await query(
        `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin)
         VALUES($1,'secondary',$2,'subject_teacher',$3,'pending','self_registration')`,
        [teacher.id, cls.id, subjects[0].id],
      );
    }
    const started = await startServer();
    server = started.server;
    const primaryResponse = await fetch(`${started.baseUrl}/registrations/pending`, {
      headers: { Authorization: `Bearer ${secondaryAdmin.token}` }, 
    });
    assert.equal(primaryResponse.status, 200);
    const primaryBody = await primaryResponse.json() as { registrations: Array<{ id: string; requested_teacher_assignments: Array<{ class_name: string; role: string; subject_id: number; subject_name: string; status: string }> }> };
    const registration = primaryBody.registrations.find(row => row.id === teacher.id);
    assert.ok(registration, 'the pending teacher must appear in the owning school review queue');
    assert.equal(registration.requested_teacher_assignments.length, 2);
    assert.ok(registration.requested_teacher_assignments.every(row =>
      row.role === 'subject_teacher' && row.subject_id === Number(subjects[0].id)
      && row.subject_name === subjects[0].name && row.status === 'pending',
    ));
    assert.deepEqual(
      registration.requested_teacher_assignments.map(row => row.class_name).sort(),
      classNames.sort(),
    );

    const secondaryResponse = await fetch(`${started.baseUrl}/registrations/pending`, {
      headers: { Authorization: `Bearer ${primaryAdmin.token}` }, 
    });
    assert.equal(secondaryResponse.status, 200);
    const secondaryBody = await secondaryResponse.json() as { registrations: Array<{ id: string }> };
    assert.ok(!secondaryBody.registrations.some(row => row.id === teacher.id), 'another school must not see the requested allocation');
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[primaryAdmin.id, secondaryAdmin.id, teacher.id]]);
    await query('DELETE FROM classes WHERE school_code=$1 AND name=ANY($2::text[])', ['secondary', classNames]);
  }
});

test('teacher with pending self-registration allocations cannot be moved to another school', async () => {
  const globalAdmin = await createUser('school-change-admin', 'admin', null);
  const teacher = await createUser('school-change-teacher', 'teacher', 'secondary', { pending: true });
  const className = `DEF006 School Change ${randomUUID()}`;
  let server: Server | undefined;
  try {
    await query('INSERT INTO classes(school_code,name) VALUES($1,$2)', ['secondary', className]);
    const { rows: classes } = await query(
      'SELECT id FROM classes WHERE school_code=$1 AND name=$2',
      ['secondary', className],
    );
    await query(
      `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin)
       VALUES($1,'secondary',$2,'class_teacher',NULL,'pending','self_registration')`,
      [teacher.id, classes[0].id],
    );
    const started = await startServer();
    server = started.server;
    const response = await fetch(`${started.baseUrl}/admin/users/${teacher.id}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${globalAdmin.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ school_code: 'primary' }),
    });
    assert.equal(response.status, 400, await response.text());
    const { rows: account } = await query('SELECT school_code,pending_admin_review FROM users WHERE id=$1', [teacher.id]);
    assert.equal(account[0].school_code, 'secondary');
    assert.equal(account[0].pending_admin_review, true);
    const { rows: assignments } = await query(
      'SELECT school_code,status FROM teacher_assignments WHERE user_id=$1',
      [teacher.id],
    );
    assert.equal(assignments.length, 1);
    assert.equal(assignments[0].school_code, 'secondary');
    assert.equal(assignments[0].status, 'pending');
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[globalAdmin.id, teacher.id]]);
    await query('DELETE FROM classes WHERE school_code=$1 AND name=$2', ['secondary', className]);
  }
});
