import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import attendanceRouter from '../backend/src/routes/attendance.js';
import { signAccess } from '../backend/src/utils/jwt.js';
import { approveClassTeacher, removeFixtureClasses } from './helpers/approvedTeacherAssignments.mjs';

after(async () => {
  await pool.end();
});

async function createUser(label: string, schoolCode: string | null, assignedClass: string | null, assignedClassNames: string[] = []) {
  const username = `bsec18-${label}-${randomUUID()}`;
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,assigned_class,assigned_class_names,is_active,pending_admin_review)
     VALUES($1,'test-hash','teacher',$2,$3,$4,$5::text[],TRUE,FALSE) RETURNING id`,
    [username, `BSEC18 ${label}`, schoolCode, assignedClass, assignedClassNames],
  );
  const id = String(rows[0].id);
  // T-003A-04: class authority comes only from approved class_teacher assignments.
  if (schoolCode && assignedClass) await approveClassTeacher(id, schoolCode, [assignedClass, ...assignedClassNames]);
  return {
    id,
    token: signAccess({
      id,
      username,
      role: 'teacher',
      school_code: schoolCode,
      assigned_class: assignedClass,
      assigned_class_names: assignedClassNames,
      assigned_subject_ids: [],
    }),
  };
}

async function createSchoolAdmin(schoolCode: string) {
  const username = `bsec18-school-admin-${randomUUID()}`;
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review)
     VALUES($1,'test-hash','admin','BSEC18 School Admin',$2,TRUE,FALSE) RETURNING id`,
    [username, schoolCode],
  );
  const id = String(rows[0].id);
  return {
    id,
    token: signAccess({
      id,
      username,
      role: 'admin',
      school_code: schoolCode,
      assigned_class: null,
      assigned_subject_ids: [],
    }),
  };
}

async function createAdmin() {
  const username = `bsec18-admin-${randomUUID()}`;
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review)
     VALUES($1,'test-hash','admin','BSEC18 Admin',NULL,TRUE,FALSE) RETURNING id`,
    [username],
  );
  const id = String(rows[0].id);
  return {
    id,
    token: signAccess({
      id,
      username,
      role: 'admin',
      school_code: null,
      assigned_class: null,
      assigned_subject_ids: [],
    }),
  };
}

async function startServer(): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  app.use(express.json());
  app.use('/attendance', attendanceRouter);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const port = (server.address() as AddressInfo).port;
  return { server, baseUrl: `http://127.0.0.1:${port}/attendance` };
}

test('whole-class attendance and class-record reads enforce school and term ownership', async () => {
  const suffix = randomUUID();
  const year = `BSEC18/${suffix}`;
  const classTeacher = await createUser('class-teacher', 'primary', 'Shared Class', ['Second Class']);
  const subjectTeacher = await createUser('subject-teacher', 'primary', null);
  const unassignedTeacher = await createUser('unassigned-teacher', null, null);
  const admin = await createAdmin();
  const schoolAdmin = await createSchoolAdmin('primary');
  let primaryTermId: number | undefined;
  let secondaryTermId: number | undefined;
  const studentIds: string[] = [];
  let server: Server | undefined;

  try {
    await query("UPDATE terms SET is_current=FALSE WHERE school_code IN ('primary','secondary')");
    const { rows: primaryTerms } = await query(
      `INSERT INTO terms(name,academic_year,school_code,days_opened,is_current)
       VALUES('1st Term',$1,'primary',20,TRUE) RETURNING id`,
      [year],
    );
    primaryTermId = Number(primaryTerms[0].id);
    await query("INSERT INTO attendance_calendar_days(school_code,term_id,calendar_date,day_type) SELECT 'primary',$1,DATE '2026-12-18' - gs.n,'open' FROM generate_series(0,19) AS gs(n)", [primaryTermId]);
    const { rows: secondaryTerms } = await query(
      `INSERT INTO terms(name,academic_year,school_code,days_opened,is_current)
       VALUES('1st Term',$1,'secondary',20,TRUE) RETURNING id`,
      [year],
    );
    secondaryTermId = Number(secondaryTerms[0].id);
    await query("INSERT INTO attendance_calendar_days(school_code,term_id,calendar_date,day_type) SELECT 'secondary',$1,DATE '2026-12-18' - gs.n,'open' FROM generate_series(0,19) AS gs(n)", [secondaryTermId]);

    const { rows: primaryStudents } = await query(
      `INSERT INTO students(full_name,class_name,school_code,admission_number)
       VALUES('BSEC18 Primary','Shared Class','primary',$1) RETURNING id`,
      [`BSEC18-P-${suffix}`],
    );
    const { rows: secondaryStudents } = await query(
      `INSERT INTO students(full_name,class_name,school_code,admission_number)
       VALUES('BSEC18 Secondary','Shared Class','secondary',$1) RETURNING id`,
      [`BSEC18-S-${suffix}`],
    );
    const { rows: deletedStudents } = await query(
      `INSERT INTO students(full_name,class_name,school_code,admission_number,deleted_at)
       VALUES('BSEC18 Deleted','Shared Class','primary',$1,now()) RETURNING id`,
      [`BSEC18-D-${suffix}`],
    );
    studentIds.push(String(primaryStudents[0].id), String(secondaryStudents[0].id), String(deletedStudents[0].id));
    await query(
      `INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status)
       VALUES($1,'Shared Class','Shared Class','active')`,
      [studentIds[0]],
    );
    const { rows: secondClassStudents } = await query(
      `INSERT INTO students(full_name,class_name,school_code,admission_number)
       VALUES('BSEC18 Second Class','Second Class','primary',$1) RETURNING id`,
      [`BSEC18-2C-${suffix}`],
    );
    studentIds.push(String(secondClassStudents[0].id));
    await query(
      `INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status)
       VALUES($1,'Second Class','Second Class','active')`,
      [studentIds[3]],
    );

    // Match the same current academic year used by the backend progression gate.
    // The clean bootstrap already creates a current term for each school.
    const { rows: currentYearRows } = await query(
      'SELECT academic_year FROM terms WHERE school_code=$1 AND is_current=TRUE ORDER BY id DESC LIMIT 1',
      ['primary'],
    );
    const progressionAcademicYear = String(currentYearRows[0]?.academic_year ?? '(no current term)');
    await query(
      `INSERT INTO report_roster_membership_events(student_id,event_type,to_class_name,details)
       VALUES
         ($1,'retained','Shared Class',jsonb_build_object('academic_year',$3::text,'decision','retain','actor_role','teacher')),
         ($2,'retained','Second Class',jsonb_build_object('academic_year',$3::text,'decision','retain','actor_role','teacher'))`,
      [studentIds[0], studentIds[3], progressionAcademicYear],
    );

    await query(
      'INSERT INTO attendance(student_id,term_id,days_present) VALUES($1,$2,12),($3,$4,8),($5,$2,3)',
      [studentIds[0], primaryTermId, studentIds[1], secondaryTermId, studentIds[2]],
    );
    await query(
      `INSERT INTO class_records(student_id,term_id,class_teacher_remark)
       VALUES($1,$2,'Primary record'),($3,$4,'Secondary record'),($5,$2,'Deleted record')`,
      [studentIds[0], primaryTermId, studentIds[1], secondaryTermId, studentIds[2]],
    );
    await query(
      'INSERT INTO attendance(student_id,term_id,days_present) VALUES($1,$2,11)',
      [studentIds[3], primaryTermId],
    );
    await query(
      `INSERT INTO class_records(student_id,term_id,class_teacher_remark)
       VALUES($1,$2,'Second class record')`,
      [studentIds[3], primaryTermId],
    );

    const started = await startServer();
    server = started.server;
    const get = (path: string, token: string) => fetch(`${started.baseUrl}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const primaryAttendance = await get(
      `?class_name=Shared%20Class&term_id=${primaryTermId}`,
      classTeacher.token,
    );
    assert.equal(primaryAttendance.status, 200, 'assigned teachers can read their physical-class attendance');
    const primaryAttendanceBody = await primaryAttendance.json() as { attendance: Array<{ student_id: string; days_present: number; version: number }> };
    assert.deepEqual(primaryAttendanceBody.attendance, [{ student_id: studentIds[0], days_present: 12, version: 1 }]);
    const secondClassAttendance = await get(
      `?class_name=Second%20Class&term_id=${primaryTermId}`,
      classTeacher.token,
    );
    assert.equal(secondClassAttendance.status, 200, 'a class teacher can read attendance for an additional assigned class');
    const secondClassAttendanceBody = await secondClassAttendance.json() as { attendance: Array<{ student_id: string; days_present: number; version: number }> };
    assert.deepEqual(secondClassAttendanceBody.attendance, [{ student_id: studentIds[3], days_present: 11, version: 1 }]);

    const primaryRecords = await get(
      `/class-records?class_name=Shared%20Class&term_id=${primaryTermId}`,
      classTeacher.token,
    );
    assert.equal(primaryRecords.status, 200, 'assigned teachers can read their physical-class report remarks');
    const primaryRecordsBody = await primaryRecords.json() as { class_records: Array<{ student_id: string; class_teacher_remark: string }> };
    assert.deepEqual(primaryRecordsBody.class_records.map(row => row.student_id), [studentIds[0]]);
    const secondClassRecords = await get(
      `/class-records?class_name=Second%20Class&term_id=${primaryTermId}`,
      classTeacher.token,
    );
    assert.equal(secondClassRecords.status, 200, 'a class teacher can read report remarks for an additional assigned class');
    const secondClassRecordsBody = await secondClassRecords.json() as { class_records: Array<{ student_id: string }> };
    assert.deepEqual(secondClassRecordsBody.class_records.map(row => row.student_id), [studentIds[3]]);

    const saveAttendance = await fetch(`${started.baseUrl}/bulk`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${classTeacher.token}`, 'Content-Type': 'application/json', 'Idempotency-Key': 'report-scope-save-0001' },
      body: JSON.stringify({ term_id: primaryTermId, attendance_date: '2026-12-18', entries: [{ student_id: studentIds[0], days_present: 15, expected_version: 1 }] }),
    });
    assert.equal(saveAttendance.status, 200, 'assigned teachers can enter and correct physical-class attendance');
    const saveSecondClassAttendance = await fetch(`${started.baseUrl}/bulk`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${classTeacher.token}`, 'Content-Type': 'application/json', 'Idempotency-Key': 'report-scope-save-0002' },
      body: JSON.stringify({ term_id: primaryTermId, attendance_date: '2026-12-18', entries: [{ student_id: studentIds[3], days_present: 16, expected_version: 1 }] }),
    });
    assert.equal(saveSecondClassAttendance.status, 200, 'a class teacher can enter attendance for an additional assigned class');
    const saveRemarks = await fetch(`${started.baseUrl}/class-records`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${classTeacher.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_id: studentIds[0], term_id: primaryTermId,
        class_teacher_remark: 'Excellent progress',
      }),
    });
    assert.equal(saveRemarks.status, 200, 'assigned teachers can edit the class-teacher remark');
    const saveSecondClassRemarks = await fetch(`${started.baseUrl}/class-records`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${classTeacher.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_id: studentIds[3], term_id: primaryTermId,
        class_teacher_remark: 'Second class teacher remark',
      }),
    });
    assert.equal(saveSecondClassRemarks.status, 200, 'a class teacher can edit remarks for an additional assigned class');
    const teacherPrincipalRemark = await fetch(`${started.baseUrl}/class-records`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${classTeacher.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_id: studentIds[0], term_id: primaryTermId,
        admin_remark: 'Teacher must not change the principal remark',
      }),
    });
    assert.equal(teacherPrincipalRemark.status, 403, 'teachers cannot edit the principal / head teacher remark');
    const adminPrincipalRemark = await fetch(`${started.baseUrl}/class-records`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${admin.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_id: studentIds[0], term_id: primaryTermId,
        admin_remark: 'Promoted to the next class',
      }),
    });
    assert.equal(adminPrincipalRemark.status, 200, 'administrators can edit the principal remark');
    const { rows: savedAttendance } = await query(
      'SELECT days_present FROM attendance WHERE student_id=$1 AND term_id=$2',
      [studentIds[0], primaryTermId],
    );
    assert.equal(savedAttendance[0]?.days_present, 15);
    const { rows: savedRemarks } = await query(
      'SELECT class_teacher_remark,admin_remark FROM class_records WHERE student_id=$1 AND term_id=$2',
      [studentIds[0], primaryTermId],
    );
    assert.equal(savedRemarks[0]?.class_teacher_remark, 'Excellent progress');
    assert.equal(savedRemarks[0]?.admin_remark, 'Promoted to the next class');

    const schoolAdminForeignAttendance = await get(
      `?class_name=Shared%20Class&term_id=${secondaryTermId}&school_code=secondary`,
      schoolAdmin.token,
    );
    assert.equal(schoolAdminForeignAttendance.status, 403,
      'school-bound administrators cannot override their assigned school with an attendance query parameter');

    const schoolAdminForeignClassRecord = await get(
      `/class-records/${studentIds[1]}/${secondaryTermId}`,
      schoolAdmin.token,
    );
    assert.equal(schoolAdminForeignClassRecord.status, 404,
      'school-bound administrators cannot read an individual class record from another school');

    const foreignAttendanceTerm = await get(
      `?class_name=Shared%20Class&term_id=${secondaryTermId}`,
      classTeacher.token,
    );
    assert.equal(foreignAttendanceTerm.status, 400, 'a teacher cannot read attendance for another school\'s term');
    const foreignClassRecordTerm = await get(
      `/class-records?class_name=Shared%20Class&term_id=${secondaryTermId}`,
      classTeacher.token,
    );
    assert.equal(foreignClassRecordTerm.status, 400, 'a teacher cannot read report remarks for another school\'s term');

    assert.equal((await get(`?class_name=Shared%20Class&term_id=${primaryTermId}`, subjectTeacher.token)).status, 403);
    assert.equal((await get(`?term_id=${primaryTermId}`, subjectTeacher.token)).status, 403);
    assert.equal((await get(`?class_name=Shared%20Class&term_id=${primaryTermId}`, unassignedTeacher.token)).status, 403,
      'teacher without a school must fail closed');
    assert.equal((await get(`/class-records?class_name=Shared%20Class&term_id=${primaryTermId}`, unassignedTeacher.token)).status, 403);

    const adminSecondaryRecords = await get(
      `/class-records?class_name=Shared%20Class&term_id=${secondaryTermId}`,
      admin.token,
    );
    assert.equal(adminSecondaryRecords.status, 200);
    const adminRows = await adminSecondaryRecords.json() as { class_records: Array<{ student_id: string }> };
    assert.deepEqual(adminRows.class_records.map(row => row.student_id), [studentIds[1]],
      'global administrator retains cross-school read access');
    const adminPrimaryRecords = await get(
      `/class-records?class_name=Shared%20Class&term_id=${primaryTermId}`,
      admin.token,
    );
    const adminPrimaryRows = await adminPrimaryRecords.json() as { class_records: Array<{ student_id: string }> };
    assert.deepEqual(new Set(adminPrimaryRows.class_records.map(row => row.student_id)), new Set([studentIds[0], studentIds[2]]),
      'administrator retains access to archived student history');
  } finally {
    if (server) {
      server.closeAllConnections();
      await new Promise<void>(resolve => server!.close(() => resolve()));
    }
    if (studentIds.length) {
      // Progression events are an append-only audit trail with ON DELETE RESTRICT
      // student references. Keep their student anchors in the disposable test DB;
      // removing the event or deleting the student would corrupt valid history.
      await query('DELETE FROM report_roster_memberships WHERE student_id=ANY($1::uuid[])', [studentIds]);
      await query('DELETE FROM attendance WHERE student_id=ANY($1::uuid[])', [studentIds]);
      await query('DELETE FROM class_records WHERE student_id=ANY($1::uuid[])', [studentIds]);
      await query('UPDATE students SET deleted_at=COALESCE(deleted_at,now()) WHERE id=ANY($1::uuid[])', [studentIds]);
    }
    if (primaryTermId) await query('DELETE FROM terms WHERE id=$1', [primaryTermId]);
    if (secondaryTermId) await query('DELETE FROM terms WHERE id=$1', [secondaryTermId]);
    await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[classTeacher.id, subjectTeacher.id, unassignedTeacher.id, admin.id, schoolAdmin.id]]);
    await removeFixtureClasses();
  }
});
