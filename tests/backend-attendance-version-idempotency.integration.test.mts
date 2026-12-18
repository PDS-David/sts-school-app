import 'express-async-errors';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import attendanceRouter from '../backend/src/routes/attendance.js';
import { signAccess } from '../backend/src/utils/jwt.js';

after(async () => { await pool.end(); });

async function startServer(): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  app.use(express.json());
  app.use('/attendance', attendanceRouter);
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' });
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  return { server, baseUrl: 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/attendance' };
}

test('attendance versions, stale conflicts, atomic bulk writes and durable idempotency', async () => {
  const suffix = randomUUID();
  const username = 'attendance-version-' + suffix;
  const admissions = ['AV-A-' + suffix, 'AV-B-' + suffix];
  const { rows: users } = await query(
    "INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review) " +
    "VALUES($1,'test-hash','teacher','Attendance Version Teacher','primary',TRUE,FALSE) RETURNING id",
    [username],
  );
  const actorId = String(users[0].id);
  const { rows: classes } = await query("SELECT id FROM classes WHERE school_code='primary' AND name='Primary 1'");
  assert.ok(classes[0], 'seeded Primary 1 class exists');
  const { rows: assignments } = await query(
    "INSERT INTO teacher_assignments(user_id,school_code,class_id,role,status,origin) " +
    "VALUES($1,'primary',$2,'class_teacher','approved','admin') RETURNING id",
    [actorId, classes[0].id],
  );
  const { rows: currentTerms } = await query(
    "SELECT academic_year FROM terms WHERE school_code='primary' AND is_current=TRUE ORDER BY id DESC LIMIT 1",
  );
  assert.ok(currentTerms[0], 'seeded current primary-school term exists');
  const progressionYear = String(currentTerms[0].academic_year);
  await query("UPDATE terms SET is_current=FALSE WHERE school_code='primary'");
  const { rows: terms } = await query(
    "INSERT INTO terms(name,academic_year,school_code,days_opened,is_current) VALUES('1st Term',$1,'primary',100,TRUE) RETURNING id,academic_year",
    ['AV/' + suffix.slice(0, 12)],
  );
  const termId = Number(terms[0].id);
  await query("INSERT INTO attendance_calendar_days(school_code,term_id,calendar_date,day_type) SELECT 'primary',$1,DATE '2026-12-18' - gs.n,'open' FROM generate_series(0,99) AS gs(n)", [termId]);
  const { rows: students } = await query(
    "INSERT INTO students(full_name,class_name,school_code,admission_number) " +
    "VALUES('Attendance Version A','Primary 1','primary',$1),('Attendance Version B','Primary 1','primary',$2) " +
    "RETURNING id,admission_number",
    admissions,
  );
  const studentA = String(students.find((row: any) => row.admission_number === admissions[0]).id);
  const studentB = String(students.find((row: any) => row.admission_number === admissions[1]).id);
  await query(
    "INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status,joined_at,changed_by) " +
    "VALUES($1,'Primary 1','Primary 1','active',now(),$3),($2,'Primary 1','Primary 1','active',now(),$3)",
    [studentA, studentB, actorId],
  );
  for (const studentId of [studentA, studentB]) {
    await query(
      `INSERT INTO report_roster_membership_events(student_id,event_type,to_class_name,actor_id,details)
       VALUES($1,'retained','Primary 1',$2,jsonb_build_object('academic_year',$3::text,'decision','retain','actor_role','teacher'))`,
      [studentId, actorId, progressionYear],
    );
  }

  const token = signAccess({
    id: actorId, username, role: 'teacher', school_code: 'primary',
    assigned_class: null, assigned_class_names: [], assigned_subject_ids: [],
  });
  const headers = (key: string) => ({
    authorization: 'Bearer ' + token,
    'content-type': 'application/json',
    'Idempotency-Key': key,
  });
  let server: Server | undefined;
  let baseUrl = '';
  const start = async () => {
    const started = await startServer();
    server = started.server;
    baseUrl = started.baseUrl;
  };
  const stop = async () => {
    if (!server) return;
    server.closeAllConnections();
    await new Promise<void>(resolve => server!.close(() => resolve()));
    server = undefined;
  };
  const single = (studentId: string, days: number, expectedVersion: number, key: string) =>
    fetch(baseUrl, {
      method: 'PUT', headers: headers(key),
      body: JSON.stringify({ student_id: studentId, term_id: termId, days_present: days, expected_version: expectedVersion, attendance_date: '2026-12-18' }),
    });
  const bulk = (entries: Array<{ student_id: string; days_present: number; expected_version: number }>, key: string) =>
    fetch(baseUrl + '/bulk', {
      method: 'PUT', headers: headers(key), body: JSON.stringify({ term_id: termId, attendance_date: '2026-12-18', entries }),
    });
  const state = async (studentId: string) => {
    const { rows } = await query(
      'SELECT days_present,version FROM attendance WHERE student_id=$1 AND term_id=$2',
      [studentId, termId],
    );
    return rows[0] ?? null;
  };
  const auditCount = async () => {
    const { rows } = await query(
      "SELECT count(*)::int AS count FROM audit_log WHERE actor_id=$1 AND action IN ('save_attendance','save_attendance_bulk')",
      [actorId],
    );
    return Number(rows[0].count);
  };

  try {
    await start();
    const initialGet = await fetch(baseUrl + '?class_name=Primary%201&term_id=' + termId, {
      headers: { authorization: 'Bearer ' + token },
    });
    assert.equal(initialGet.status, 200);
    assert.deepEqual((await initialGet.json() as any).attendance, []);

    const firstA = await single(studentA, 10, 0, 'single-a-initial-0001');
    assert.equal(firstA.status, 200);
    const firstABody = await firstA.json() as any;
    assert.equal(firstABody.attendance.version, 1);
    assert.equal(firstABody.attendance.days_present, 10);

    const firstB = await single(studentB, 20, 0, 'single-b-initial-0001');
    assert.equal(firstB.status, 200);
    assert.equal((await firstB.json() as any).attendance.version, 1);

    const loaded = await fetch(baseUrl + '?class_name=Primary%201&term_id=' + termId, {
      headers: { authorization: 'Bearer ' + token },
    });
    const loadedRows = (await loaded.json() as any).attendance;
    assert.deepEqual(
      Object.fromEntries(loadedRows.map((row: any) => [row.student_id, row.version])),
      { [studentA]: 1, [studentB]: 1 },
    );

    const beforeStaleAudit = await auditCount();
    const staleSingle = await single(studentA, 99, 0, 'single-a-stale-0001');
    assert.equal(staleSingle.status, 409);
    assert.deepEqual(await state(studentA), { days_present: 10, version: 1 });
    assert.equal(await auditCount(), beforeStaleAudit);

    const replay = await single(studentA, 10, 0, 'single-a-initial-0001');
    assert.equal(replay.status, 200);
    assert.deepEqual(await replay.json(), firstABody);
    assert.deepEqual(await state(studentA), { days_present: 10, version: 1 });
    assert.equal(await auditCount(), beforeStaleAudit);

    const mismatchedReplay = await single(studentA, 11, 0, 'single-a-initial-0001');
    assert.equal(mismatchedReplay.status, 409);
    assert.deepEqual(await state(studentA), { days_present: 10, version: 1 });

    const [firstId, secondId] = [studentA, studentB].sort();
    const beforeBulkAudit = await auditCount();
    const failedBulk = await bulk([
      { student_id: firstId, days_present: 30, expected_version: 1 },
      { student_id: secondId, days_present: 40, expected_version: 0 },
    ], 'bulk-partial-rollback-0001');
    assert.equal(failedBulk.status, 409);
    assert.deepEqual(await state(studentA), { days_present: 10, version: 1 });
    assert.deepEqual(await state(studentB), { days_present: 20, version: 1 });
    assert.equal(await auditCount(), beforeBulkAudit);

    const validBulkEntries = [
      { student_id: studentA, days_present: 31, expected_version: 1 },
      { student_id: studentB, days_present: 41, expected_version: 1 },
    ];
    const validBulk = await bulk(validBulkEntries, 'bulk-success-replay-0001');
    assert.equal(validBulk.status, 200, await validBulk.clone().text());
    const validBulkBody = await validBulk.json() as any;
    assert.equal(validBulkBody.saved, 2);
    assert.deepEqual(
      Object.fromEntries(validBulkBody.attendance.map((row: any) => [row.student_id, row.version])),
      { [studentA]: 2, [studentB]: 2 },
    );

    await stop();
    await start();
    const afterRestartReplay = await bulk(validBulkEntries, 'bulk-success-replay-0001');
    assert.equal(afterRestartReplay.status, 200);
    assert.deepEqual(await afterRestartReplay.json(), validBulkBody);
    assert.deepEqual(await state(studentA), { days_present: 31, version: 2 });
    const afterRestartMismatch = await bulk([
      { student_id: studentA, days_present: 32, expected_version: 1 },
      { student_id: studentB, days_present: 41, expected_version: 1 },
    ], 'bulk-success-replay-0001');
    assert.equal(afterRestartMismatch.status, 409);

    const concurrentEntries = [{ student_id: studentA, days_present: 50, expected_version: 2 }];
    const concurrentKey = 'bulk-concurrent-same-key-0001';
    const [concurrentOne, concurrentTwo] = await Promise.all([
      bulk(concurrentEntries, concurrentKey),
      bulk(concurrentEntries, concurrentKey),
    ]);
    assert.equal(concurrentOne.status, 200);
    assert.equal(concurrentTwo.status, 200);
    const [bodyOne, bodyTwo] = await Promise.all([concurrentOne.json(), concurrentTwo.json()]);
    assert.deepEqual(bodyOne, bodyTwo);
    assert.deepEqual(await state(studentA), { days_present: 50, version: 3 });

    const [raceOne, raceTwo] = await Promise.all([
      single(studentA, 60, 3, 'single-race-key-one-0001'),
      single(studentA, 70, 3, 'single-race-key-two-0001'),
    ]);
    assert.deepEqual([raceOne.status, raceTwo.status].sort(), [200, 409]);
    const finalState = await state(studentA);
    assert.equal(finalState.version, 4);
    assert.ok([60, 70].includes(finalState.days_present));

    const persisted = await query(
      "SELECT request_hash,response_body FROM attendance_idempotency_keys WHERE actor_id=$1 AND idempotency_key=$2",
      [actorId, 'bulk-success-replay-0001'],
    );
    assert.equal(persisted.rows.length, 1);
    assert.deepEqual(persisted.rows[0].response_body, validBulkBody);
  } finally {
    await stop();
    await query('DELETE FROM audit_log WHERE actor_id=$1', [actorId]).catch(() => undefined);
    await query('DELETE FROM attendance_idempotency_keys WHERE actor_id=$1', [actorId]).catch(() => undefined);
    await query('DELETE FROM attendance WHERE student_id=ANY($1::uuid[])', [[studentA, studentB]]).catch(() => undefined);
    await query('DELETE FROM report_roster_memberships WHERE student_id=ANY($1::uuid[])', [[studentA, studentB]]).catch(() => undefined);
    await query('UPDATE students SET deleted_at=COALESCE(deleted_at,now()),user_id=NULL WHERE id=ANY($1::uuid[])', [[studentA, studentB]]).catch(() => undefined);
    await query('DELETE FROM teacher_assignments WHERE id=$1', [assignments[0].id]).catch(() => undefined);
    await query('DELETE FROM users WHERE id=$1', [actorId]).catch(() => undefined);
    await query('DELETE FROM terms WHERE id=$1', [termId]).catch(() => undefined);
  }
});
