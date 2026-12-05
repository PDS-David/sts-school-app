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

type Role = 'admin' | 'finance_admin' | 'student' | 'parent' | 'teacher';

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

test('administrator approval creates and promotes a pending verified subject grant', async () => {
  const suffix = randomUUID();
  const admin = await createUser('teacher-approval-admin', 'admin', 'primary');
  const teacher = await createUser('teacher-approval-target', 'teacher', 'primary', { pending: true });
  const className = `DEF006 Approval Class ${suffix}`;
  let subjectId = 0;
  let server: Server | undefined;
  try {
    await query('INSERT INTO classes(school_code,name) VALUES($1,$2)', ['primary', className]);
    const subject = await query(
      'INSERT INTO subjects(school_code,name) VALUES($1,$2) RETURNING id',
      ['primary', `DEF006 Approval Subject ${suffix}`],
    );
    subjectId = Number(subject.rows[0].id);
    await query('UPDATE users SET assigned_class_names=$1 WHERE id=$2', [[className], teacher.id]);
    await query('INSERT INTO teacher_subjects(user_id,subject_id) VALUES($1,$2)', [teacher.id, subjectId]);
    await query(
      `INSERT INTO teacher_class_subjects(user_id,class_id,subject_id,created_by)
       SELECT $1,c.id,$3,$4 FROM classes c WHERE c.school_code='primary' AND c.name=$2`,
      [teacher.id, className, subjectId, admin.id],
    );
    const started = await startServer();
    server = started.server;
    const response = await fetch(`${started.baseUrl}/admin/users/${teacher.id}/approve`, {
      method: 'POST',
      headers: { authorization: `Bearer ${admin.token}`, 'content-type': 'application/json' },
      body: '{}',
    });
    assert.equal(response.status, 200, await response.text());
    const { rows } = await query(
      `SELECT c.name AS class_name,ta.subject_id,ta.role,ta.status,ta.origin,ta.decided_by
         FROM teacher_assignments ta JOIN classes c ON c.id=ta.class_id
        WHERE ta.user_id=$1`,
      [teacher.id],
    );
    assert.deepEqual(rows.map((row: any) => ({
      class_name: row.class_name, subject_id: Number(row.subject_id), role: row.role,
      status: row.status, origin: row.origin, decided_by: String(row.decided_by),
    })), [{
      class_name: className, subject_id: subjectId, role: 'subject_teacher',
      status: 'approved', origin: 'admin', decided_by: admin.id,
    }], 'the approval transaction must reconcile the verified legacy pair as pending and then approve it');
    const { rows: userRows } = await query('SELECT pending_admin_review FROM users WHERE id=$1', [teacher.id]);
    assert.equal(userRows[0].pending_admin_review, false);
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[admin.id, teacher.id]]);
    if (subjectId) await query('DELETE FROM subjects WHERE id=$1', [subjectId]);
    await query('DELETE FROM classes WHERE school_code=$1 AND name=$2', ['primary', className]);
  }
});


test('a class-teacher assignment cannot be approved when another teacher already owns the class', async () => {
  const admin = await createUser('duplicate-class-admin', 'admin', 'primary');
  const existingTeacher = await createUser('existing-class-owner', 'teacher', 'primary');
  const pendingTeacher = await createUser('pending-class-owner', 'teacher', 'primary');
  const className = `Duplicate class approval ${randomUUID()}`;
  let server: Server | undefined;
  let classId = 0;
  let pendingAssignmentId = '';
  try {
    const { rows: classes } = await query(
      'INSERT INTO classes(school_code,name) VALUES($1,$2) RETURNING id',
      ['primary', className],
    );
    classId = Number(classes[0].id);
    await query('UPDATE users SET assigned_class=$1 WHERE id=$2', [className, existingTeacher.id]);
    await query(
      `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,status,origin)
       VALUES($1,'primary',$2,'class_teacher','approved','admin')`,
      [existingTeacher.id, classId],
    );
    const { rows: pending } = await query(
      `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,status,origin,review_note)
       VALUES($1,'primary',$2,'class_teacher','review_required','legacy_backfill','awaiting administrator approval')
       RETURNING id`,
      [pendingTeacher.id, classId],
    );
    pendingAssignmentId = String(pending[0].id);

    const started = await startServer();
    server = started.server;
    const response = await fetch(
      `${started.baseUrl}/admin/users/${pendingTeacher.id}/assignments/${pendingAssignmentId}/approve`,
      { method: 'POST', headers: { authorization: `Bearer ${admin.token}`, 'content-type': 'application/json' }, body: '{}' },
    );
    assert.equal(response.status, 409, await response.text());
    const { rows: retained } = await query('SELECT status FROM teacher_assignments WHERE id=$1', [pendingAssignmentId]);
    assert.equal(retained[0]?.status, 'review_required', 'conflicting approval must leave the review request unchanged');
  } finally {
    if (server) {
      server.closeAllConnections();
      await new Promise<void>(resolve => server!.close(() => resolve()));
    }
    await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[admin.id, existingTeacher.id, pendingTeacher.id]]);
    if (classId) await query('DELETE FROM classes WHERE id=$1', [classId]);
  }
});

test('teacher approval promotes only eligible pending grants and retains review/rejected history', async () => {
  const admin = await createUser('teacher-state-admin', 'admin', 'primary');
  const teacher = await createUser('teacher-state-target', 'teacher', 'primary', { pending: true });
  const classA = `Teacher State A ${randomUUID()}`;
  const classB = `Teacher State B ${randomUUID()}`;
  let subjectId = 0;
  try {
    const { rows: classes } = await query('INSERT INTO classes(school_code,name) VALUES($1,$2),($1,$3) RETURNING id,name', ['primary', classA, classB]);
    const idA = Number(classes.find((r: any) => r.name === classA).id);
    const idB = Number(classes.find((r: any) => r.name === classB).id);
    await query('UPDATE users SET assigned_class=$1 WHERE id=$2', [classA, teacher.id]);
    const subject = await query('INSERT INTO subjects(school_code,name) VALUES($1,$2) RETURNING id', ['primary', `Teacher State Subject ${randomUUID()}`]);
    subjectId = Number(subject.rows[0].id);
    const pending = await query("INSERT INTO teacher_assignments(user_id,school_code,class_id,role,status,origin) VALUES($1,'primary',$2,'class_teacher','pending','legacy_backfill') RETURNING id", [teacher.id, idA]);
    const review = await query("INSERT INTO teacher_assignments(user_id,school_code,class_id,role,status,origin,review_note) VALUES($1,'primary',$2,'class_teacher','review_required','legacy_backfill','manual review') RETURNING id", [teacher.id, idB]);
    const rejected = await query("INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin,review_note) VALUES($1,'primary',$2,'subject_teacher',$3,'rejected','admin','rejected history') RETURNING id", [teacher.id, idB, subjectId]);
    const started = await startServer();
    try {
      const response = await fetch(`${started.baseUrl}/admin/users/${teacher.id}/approve`, { method: 'POST', headers: { authorization: `Bearer ${admin.token}`, 'content-type': 'application/json' }, body: '{}' });
      assert.equal(response.status, 200);
      const { rows } = await query('SELECT id,status,decided_by,decided_at,review_note FROM teacher_assignments WHERE user_id=$1', [teacher.id]);
      const p = rows.find((r: any) => r.id === pending.rows[0].id);
      assert.equal(p.status, 'approved');
      assert.equal(String(p.decided_by), admin.id);
      assert.ok(p.decided_at);
      assert.equal(rows.find((r: any) => r.id === review.rows[0].id).status, 'review_required');
      const rejectedRow = rows.find((r: any) => r.id === rejected.rows[0].id);
      assert.equal(rejectedRow.status, 'rejected');
      assert.equal(rejectedRow.review_note, 'rejected history');
    } finally {
      await new Promise<void>(resolve => started.server.close(() => resolve()));
    }
  } finally {
    await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[admin.id, teacher.id]]);
    await query('DELETE FROM subjects WHERE id=$1', [subjectId]);
    await query('DELETE FROM classes WHERE school_code=$1 AND name=ANY($2::text[])', ['primary', [classA, classB]]);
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
    const response = await fetch(`${started.baseUrl}/registrations/${teacher.id}/allocate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${admin.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ assignments: classes.flatMap(cls => subjects.map(subject => ({ class_id: Number(cls.id), role: 'subject_teacher', subject_id: Number(subject.id) }))) }),
    });
    assert.equal(response.status, 200, await response.text());
    const { rows: assignments } = await query(
      'SELECT status,origin,decided_by,decided_at FROM teacher_assignments WHERE user_id=$1',
      [teacher.id],
    );
    assert.equal(assignments.length, 8, 'four historical requests and four actual administrator allocations are retained');
    const historicalRequests = assignments.filter(row => row.origin === 'self_registration');
    const actualGrants = assignments.filter(row => row.origin === 'admin');
    assert.equal(historicalRequests.length, 4);
    assert.ok(historicalRequests.every(row => row.status === 'inactive'));
    assert.equal(actualGrants.length, 4);
    assert.ok(actualGrants.every(row => row.status === 'approved'));
    assert.ok(actualGrants.every(row => String(row.decided_by) === admin.id && row.decided_at));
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


test('Finance Admin registration approval provisions the central reporting grant', async () => {
  const financeAdmin = await createUser('finance-approval-admin', 'finance_admin', 'primary');
  const teacher = await createUser('finance-approval-teacher', 'teacher', 'primary', { pending: true });
  const className = `Finance Approval Class ${randomUUID()}`;
  let server: Server | undefined;
  try {
    await query('INSERT INTO classes(school_code,name) VALUES($1,$2)', ['primary', className]);
    await query('UPDATE users SET assigned_class=$1 WHERE id=$2', [className, teacher.id]);
    const started = await startServer();
    server = started.server;
    const { rows: classRows } = await query('SELECT id FROM classes WHERE school_code=$1 AND name=$2', ['primary', className]);
    const response = await fetch(`${started.baseUrl}/registrations/${teacher.id}/allocate`, {
      method: 'POST',
      headers: { authorization: `Bearer ${financeAdmin.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ assignments: [{ class_id: Number(classRows[0].id), role: 'class_teacher', subject_id: null }] }),
    });
    assert.equal(response.status, 200, await response.text());
    const { rows } = await query(
      `SELECT c.name,ta.role,ta.status,ta.origin,ta.decided_by,ta.decided_at
         FROM teacher_assignments ta JOIN classes c ON c.id=ta.class_id
        WHERE ta.user_id=$1`,
      [teacher.id],
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].name, className);
    assert.equal(rows[0].role, 'class_teacher');
    assert.equal(rows[0].status, 'approved');
    assert.equal(String(rows[0].decided_by), financeAdmin.id);
    assert.ok(rows[0].decided_at);
    const { rows: account } = await query('SELECT pending_admin_review FROM users WHERE id=$1', [teacher.id]);
    assert.equal(account[0].pending_admin_review, false);
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[financeAdmin.id, teacher.id]]);
    await query('DELETE FROM classes WHERE school_code=$1 AND name=$2', ['primary', className]);
  }
});


test('teacher registration requires administrator-selected allocations before access is approved', async () => {
  const suffix = randomUUID();
  const admin = await createUser('allocation-admin', 'admin', 'primary');
  const teacher = await createUser('allocation-teacher', 'teacher', 'primary', { pending: true });
  const classA = 'DEF006 Allocation A ' + suffix;
  const classB = 'DEF006 Allocation B ' + suffix;
  let subjectId = 0;
  let classIds: number[] = [];
  let server: Server | undefined;
  try {
    const classRows = await query(
      'INSERT INTO classes(school_code,name) VALUES($1,$2),($1,$3) RETURNING id,name',
      ['primary', classA, classB],
    );
    classIds = classRows.rows.map(row => Number(row.id));
    const subject = await query(
      'INSERT INTO subjects(school_code,name) VALUES($1,$2) RETURNING id',
      ['primary', 'DEF006 Allocation Mathematics ' + suffix],
    );
    subjectId = Number(subject.rows[0].id);

    // The teacher requested both pairs. They are explicitly pending and must
    // not become authority merely because an administrator presses Approve.
    await query(
      `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin)
       VALUES($1,'primary',$2,'subject_teacher',$4,'pending','self_registration'),
             ($1,'primary',$3,'subject_teacher',$4,'pending','self_registration')`,
      [teacher.id, classIds[0], classIds[1], subjectId],
    );

    const started = await startServer();
    server = started.server;
    const call = (method: string, token: string, path: string, body?: Record<string, unknown>) => fetch(started.baseUrl + path, {
      method,
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });

    const genericApproval = await call('POST', admin.token, '/registrations/' + teacher.id + '/approve', {});
    assert.equal(genericApproval.status, 409, 'generic approval must not promote teacher requests');

    const allocated = await call('POST', admin.token, '/registrations/' + teacher.id + '/allocate', {
      assignments: [
        { class_id: classIds[0], role: 'subject_teacher', subject_id: subjectId },
        { class_id: classIds[1], role: 'subject_teacher', subject_id: subjectId },
      ],
    });
    assert.equal(allocated.status, 200);
    const body = await allocated.json() as { assignments: Array<{ class_name: string; role: string; subject_id: number; status: string }> };
    assert.deepEqual(body.assignments.map(item => [item.class_name, item.role, Number(item.subject_id), item.status]).sort(),
      [[classA, 'subject_teacher', subjectId, 'approved'], [classB, 'subject_teacher', subjectId, 'approved']].sort());

    const { rows: account } = await query(
      'SELECT pending_admin_review,is_active,assigned_class,assigned_class_names FROM users WHERE id=$1',
      [teacher.id],
    );
    assert.equal(account[0].pending_admin_review, false);
    assert.equal(account[0].is_active, true);
    assert.equal(account[0].assigned_class, null);
    assert.deepEqual(account[0].assigned_class_names.sort(), [classA, classB].sort());

    const { rows: requests } = await query(
      `SELECT status FROM teacher_assignments
        WHERE user_id=$1 AND origin='self_registration'`,
      [teacher.id],
    );
    assert.equal(requests.length, 2);
    assert.ok(requests.every(row => row.status === 'inactive'), 'original requests remain historical but inactive');

    const { rows: approved } = await query(
      `SELECT count(*)::int AS n FROM teacher_assignments
        WHERE user_id=$1 AND origin='admin' AND status='approved'
          AND legacy_ref->>'source'='administrator_registration_allocation'`,
      [teacher.id],
    );
    assert.equal(approved[0].n, 2);

    const grants = await loadTeacherGrants({ query }, teacher.id, 'primary');
    assert.deepEqual(grants.classTeacherClasses, []);
    assert.deepEqual(grants.subjectGrants[classA], [subjectId]);
    assert.deepEqual(grants.subjectGrants[classB], [subjectId]);

    const mixedRole = await call('POST', admin.token, '/registrations/' + teacher.id + '/allocate', {
      assignments: [
        { class_id: classIds[0], role: 'class_teacher', subject_id: null },
        { class_id: classIds[1], role: 'subject_teacher', subject_id: subjectId },
      ],
    });
    assert.equal(mixedRole.status, 400, 'one teacher account cannot receive both teacher categories');
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    await query('DELETE FROM users WHERE id=$1', [teacher.id]);
    await query('DELETE FROM users WHERE id=$1', [admin.id]);
    if (classIds.length) await query('DELETE FROM classes WHERE id=ANY($1::int[])', [classIds]);
    if (subjectId) await query('DELETE FROM subjects WHERE id=$1', [subjectId]);
  }
});
