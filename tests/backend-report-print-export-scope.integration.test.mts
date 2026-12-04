import 'express-async-errors';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import scoresRouter from '../backend/src/routes/scores.js';
import { signAccess } from '../backend/src/utils/jwt.js';

after(async () => {
  await pool.end();
});

async function createFixture(label: string) {
  const suffix = randomUUID();
  const academicYear = `REPORT-SCOPE-${suffix}`;
  const { rows: terms } = await query(
    `INSERT INTO terms(name,academic_year,school_code,days_opened)
     VALUES('1st Term',$1,'primary',20) RETURNING id`,
    [academicYear],
  );
  const { rows: students } = await query(
    `INSERT INTO students(full_name,class_name,school_code,admission_number)
     VALUES($1,'Primary 4','primary',$2) RETURNING id`,
    [`Report Scope ${label} ${suffix}`, `REPORT-SCOPE-${suffix}`],
  );
  const studentId = String(students[0].id);
  await query(
    `INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status)
     VALUES($1,'Primary 4','Primary 4','active')`,
    [studentId],
  );
  return { studentId, termId: Number(terms[0].id), academicYear };
}

async function startScoresServer(): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  app.use(express.json());
  app.use('/scores', scoresRouter);
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' });
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  return { server, baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}/scores` };
}

function reportPaths(studentId: string, termId: number, academicYear: string) {
  return [
    `/report/${studentId}?term_id=${termId}`,
    `/session-report/${studentId}?academic_year=${encodeURIComponent(academicYear)}`,
  ];
}

test('parent can read linked ward reports and loses both term/session reports after unlink', async () => {
  const username = `report-parent-${randomUUID()}`;
  let parentId: string | undefined;
  let fixture: Awaited<ReturnType<typeof createFixture>> | undefined;
  let server: Server | undefined;
  try {
    const { rows } = await query(
      `INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review)
       VALUES($1,'test-hash','parent','Report Scope Parent',NULL,TRUE,FALSE) RETURNING id`,
      [username],
    );
    parentId = String(rows[0].id);
    fixture = await createFixture('linked-ward');
    await query('INSERT INTO parent_wards(parent_id,student_id) VALUES($1,$2)', [parentId, fixture.studentId]);
    const token = signAccess({
      id: parentId, username, role: 'parent', school_code: null,
      assigned_class: null, assigned_subject_ids: [],
    });
    const started = await startScoresServer();
    server = started.server;
    const get = (path: string) => fetch(`${started.baseUrl}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    for (const path of reportPaths(fixture.studentId, fixture.termId, fixture.academicYear)) {
      assert.equal((await get(path)).status, 200, `linked parent should read ${path}`);
    }
    await query('DELETE FROM parent_wards WHERE parent_id=$1 AND student_id=$2', [parentId, fixture.studentId]);
    for (const path of reportPaths(fixture.studentId, fixture.termId, fixture.academicYear)) {
      const denied = await get(path);
      assert.equal(denied.status, 403, `unlinked parent must lose report access: ${path}`);
      assert.equal((await denied.json() as { error: string }).error, 'Not your ward');
    }
  } finally {
    if (server) {
      server.closeAllConnections();
      await new Promise<void>(resolve => server!.close(() => resolve()));
    }
    if (fixture) {
      await query('DELETE FROM parent_wards WHERE student_id=$1', [fixture.studentId]);
      await query('DELETE FROM report_roster_membership_events WHERE student_id=$1', [fixture.studentId]);
      await query('DELETE FROM report_roster_memberships WHERE student_id=$1', [fixture.studentId]);
      await query('DELETE FROM students WHERE id=$1', [fixture.studentId]);
      await query('DELETE FROM terms WHERE id=$1', [fixture.termId]);
    }
    if (parentId) await query('DELETE FROM users WHERE id=$1', [parentId]);
  }
});

test('global Operations Admin must select a school and cannot read reports outside the selection', async () => {
  const username = `report-global-admin-${randomUUID()}`;
  let adminId: string | undefined;
  let fixture: Awaited<ReturnType<typeof createFixture>> | undefined;
  let server: Server | undefined;
  try {
    const { rows } = await query(
      `INSERT INTO users(username,password_hash,role,full_name,school_code,can_manage_all_schools,is_active,pending_admin_review)
       VALUES($1,'test-hash','admin','Report Scope Global Admin',NULL,TRUE,TRUE,FALSE) RETURNING id`,
      [username],
    );
    adminId = String(rows[0].id);
    fixture = await createFixture('primary-student');
    const token = signAccess({
      id: adminId, username, role: 'admin', school_code: null,
      assigned_class: null, assigned_subject_ids: [],
    });
    const started = await startScoresServer();
    server = started.server;
    const paths = reportPaths(fixture.studentId, fixture.termId, fixture.academicYear);
    const get = (path: string, school?: string) => fetch(`${started.baseUrl}${path}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        ...(school ? { 'x-school-code': school } : {}),
      },
    });

    for (const path of paths) {
      assert.equal((await get(path)).status, 400, 'global Operations Admin must select a school first');
      assert.equal((await get(path, 'primary')).status, 200, 'selected Primary scope may read its own report');
      assert.equal((await get(path, 'secondary')).status, 404, 'selected Secondary scope cannot read a Primary report');
    }
  } finally {
    if (server) {
      server.closeAllConnections();
      await new Promise<void>(resolve => server!.close(() => resolve()));
    }
    if (fixture) {
      await query('DELETE FROM report_roster_membership_events WHERE student_id=$1', [fixture.studentId]);
      await query('DELETE FROM report_roster_memberships WHERE student_id=$1', [fixture.studentId]);
      await query('DELETE FROM students WHERE id=$1', [fixture.studentId]);
      await query('DELETE FROM terms WHERE id=$1', [fixture.termId]);
    }
    if (adminId) await query('DELETE FROM users WHERE id=$1', [adminId]);
  }
});
