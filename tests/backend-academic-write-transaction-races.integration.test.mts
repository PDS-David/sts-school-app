import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import attendanceRouter from '../backend/src/routes/attendance.js';
import studentsRouter from '../backend/src/routes/students.js';
import { signAccess } from '../backend/src/utils/jwt.js';

after(async () => { await pool.end(); });

async function waitForLockWait(blockerQueryFragment: string, earlyResult?: () => string | undefined): Promise<void> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    // Row-level conflicts are exposed as transactionid waits in pg_locks;
    // inspect the blocking backend's query rather than the waiter's query.
    const { rows } = await query(
      `SELECT 1
         FROM pg_stat_activity waiting
         JOIN LATERAL unnest(pg_blocking_pids(waiting.pid)) AS blocker_pid(pid) ON TRUE
         JOIN pg_stat_activity blocker ON blocker.pid=blocker_pid.pid
        WHERE waiting.wait_event_type='Lock'
          AND blocker.query ILIKE $1
        LIMIT 1`,
      [`%${blockerQueryFragment}%`],
    );
    if (rows.length) return;
    const completed = earlyResult?.();
    if (completed) throw new Error(`Request completed before expected lock wait (${blockerQueryFragment}): ${completed}`);
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  const { rows: activity } = await query(
    `SELECT pid, state, wait_event_type, wait_event, left(query, 300) AS query
       FROM pg_stat_activity WHERE datname=current_database() AND pid <> pg_backend_pid()
       ORDER BY query_start DESC NULLS LAST LIMIT 12`,
  );
  throw new Error(`Timed out waiting for PostgreSQL lock held by: ${blockerQueryFragment}; activity=${JSON.stringify(activity)}`);
}

test('attendance, bulk attendance, class remarks and student edits serialize authorization, mutation and audit', async () => {
  const suffix = randomUUID();
  const username = `race-teacher-${suffix}`;
  const admission = `RACE-${suffix}`;
  const admission2 = `RACE2-${suffix}`;
  const { rows: userRows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review)
     VALUES($1,'test-hash','teacher','Race Teacher','primary',TRUE,FALSE) RETURNING id`,
    [username],
  );
  const teacherId = String(userRows[0].id);
  const { rows: classRows } = await query(
    `SELECT id,name FROM classes WHERE school_code='primary' AND name IN ('Primary 1','Primary 2')`,
  );
  const classA = classRows.find((row: any) => row.name === 'Primary 1');
  const classB = classRows.find((row: any) => row.name === 'Primary 2');
  assert.ok(classA && classB, 'seeded physical classes exist');
  const { rows: assignmentRows } = await query(
    `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,status,origin)
     VALUES($1,'primary',$2,'class_teacher','approved','admin') RETURNING id`,
    [teacherId, classA.id],
  );
  const assignmentId = String(assignmentRows[0].id);
  const { rows: termRows } = await query(
    `INSERT INTO terms(name,academic_year,school_code,days_opened)
     VALUES('1st Term',$1,'primary',100) RETURNING id`,
    [`RACE/${suffix}`.slice(0, 20)],
  );
  const termId = Number(termRows[0].id);
  const { rows: studentRows } = await query(
    `INSERT INTO students(full_name,class_name,school_code,admission_number)
     VALUES('Race Student','Primary 1','primary',$1),
           ('Race Student Two','Primary 1','primary',$2) RETURNING id,admission_number`,
    [admission, admission2],
  );
  const studentId = String(studentRows.find((row: any) => row.admission_number === admission).id);
  const studentId2 = String(studentRows.find((row: any) => row.admission_number === admission2).id);
  await query(
    `INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status,joined_at,changed_by)
     VALUES($1,'Primary 1','Primary 1','active',now(),$3),($2,'Primary 1','Primary 1','active',now(),$3)`,
    [studentId, studentId2, teacherId],
  );

  const token = signAccess({
    id: teacherId, username, role: 'teacher', school_code: 'primary',
    assigned_class: null, assigned_class_names: [], assigned_subject_ids: [],
  });
  const app = express();
  app.use(express.json());
  app.use('/attendance', attendanceRouter);
  app.use('/students', studentsRouter);
  const server: Server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
  const auditCount = async (action: string, entityId?: string) => {
    const { rows } = await query(
      `SELECT count(*)::int AS count FROM audit_log
        WHERE actor_id=$1 AND action=$2 AND ($3::text IS NULL OR entity_id=$3)`,
      [teacherId, action, entityId ?? null],
    );
    return Number(rows[0].count);
  };

  try {
    // Hold the approved assignment row. The API must wait at its in-transaction
    // FOR SHARE check; after revocation commits, it must deny without writing.
    const revoke = await pool.connect();
    let attendanceRequest: Promise<Response> | undefined;
    try {
      await revoke.query('BEGIN');
      await revoke.query('SELECT id FROM teacher_assignments WHERE id=$1 FOR UPDATE', [assignmentId]);
      let earlyAttendanceResponse: Response | undefined;
      let earlyAttendanceResult = '';
      attendanceRequest = fetch(`${base}/attendance`, {
        method: 'PUT', headers: { ...headers, 'Idempotency-Key': 'race-assignment-revoke-0001' },
        body: JSON.stringify({ student_id: studentId, term_id: termId, days_present: 8, expected_version: 0 }),
      }).then(async response => { earlyAttendanceResponse = response; earlyAttendanceResult = `HTTP ${response.status} ${await response.clone().text()}`; return response; });
      await waitForLockWait('teacher_assignments', () => earlyAttendanceResponse ? earlyAttendanceResult : undefined);
      await revoke.query(`UPDATE teacher_assignments SET status='inactive' WHERE id=$1`, [assignmentId]);
      await revoke.query('COMMIT');
    } catch (error) {
      await revoke.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      revoke.release();
    }
    assert.ok(attendanceRequest);
    assert.equal((await attendanceRequest).status, 403, 'revocation committed before the write obtains its assignment lock');
    assert.equal((await query('SELECT 1 FROM attendance WHERE student_id=$1 AND term_id=$2', [studentId, termId])).rows.length, 0);
    assert.equal(await auditCount('save_attendance'), 0, 'denied attendance has no audit success event');

    // A mixed bulk batch must be all-or-nothing when any student is out of scope.
    await query(`UPDATE teacher_assignments SET status='approved' WHERE id=$1`, [assignmentId]);
    await query(`UPDATE report_roster_memberships SET class_name='Primary 2' WHERE student_id=$1`, [studentId2]);
    const bulk = await fetch(`${base}/attendance/bulk`, {
      method: 'PUT', headers: { ...headers, 'Idempotency-Key': 'race-bulk-denied-0001' },
      body: JSON.stringify({ term_id: termId, entries: [
        { student_id: studentId, days_present: 7, expected_version: 0 }, { student_id: studentId2, days_present: 6, expected_version: 0 },
      ] }),
    });
    assert.equal(bulk.status, 403);
    assert.equal((await query('SELECT 1 FROM attendance WHERE student_id=ANY($1::uuid[]) AND term_id=$2', [[studentId, studentId2], termId])).rows.length, 0,
      'a rejected bulk batch writes no earlier authorized student');
    assert.equal(await auditCount('save_attendance_bulk'), 0);

    // Class remarks use the same transactional scope and audit boundary.
    const remark = await fetch(`${base}/attendance/class-records`, {
      method: 'PUT', headers,
      body: JSON.stringify({ student_id: studentId2, term_id: termId, class_teacher_remark: 'must not persist' }),
    });
    assert.equal(remark.status, 403);
    assert.equal((await query('SELECT 1 FROM class_records WHERE student_id=$1 AND term_id=$2', [studentId2, termId])).rows.length, 0);
    assert.equal(await auditCount('save_class_record'), 0);

    // Hold the active membership row while a student edit starts. Moving the
    // membership outside the approved class before releasing the lock must
    // cause the edit to re-evaluate the new class and reject.
    const move = await pool.connect();
    let editRequest: Promise<Response> | undefined;
    try {
      await move.query('BEGIN');
      await move.query(`SELECT student_id FROM report_roster_memberships WHERE student_id=$1 AND status='active' FOR UPDATE`, [studentId]);
      editRequest = fetch(`${base}/students/${studentId}`, {
        method: 'PUT', headers, body: JSON.stringify({ full_name: 'Should Not Change' }),
      });
      await waitForLockWait('report_roster_memberships');
      await move.query(`UPDATE report_roster_memberships SET class_name='Primary 2' WHERE student_id=$1`, [studentId]);
      await move.query('COMMIT');
    } catch (error) {
      await move.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      move.release();
    }
    assert.ok(editRequest);
    assert.equal((await editRequest).status, 403, 'student edit sees the committed roster move');
    const { rows: afterMove } = await query('SELECT full_name FROM students WHERE id=$1', [studentId]);
    assert.equal(afterMove[0].full_name, 'Race Student');
    assert.equal(await auditCount('edit_student', studentId), 0, 'denied student edit has no audit event');
  } finally {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
    await query('DELETE FROM audit_log WHERE actor_id=$1', [teacherId]).catch(() => undefined);
    await query('DELETE FROM report_roster_memberships WHERE student_id=ANY($1::uuid[])', [[studentId, studentId2]]).catch(() => undefined);
    await query('DELETE FROM students WHERE id=ANY($1::uuid[])', [[studentId, studentId2]]).catch(() => undefined);
    await query('DELETE FROM teacher_assignments WHERE id=$1', [assignmentId]).catch(() => undefined);
    await query('DELETE FROM users WHERE id=$1', [teacherId]).catch(() => undefined);
    await query('DELETE FROM terms WHERE id=$1', [termId]).catch(() => undefined);
  }
});
