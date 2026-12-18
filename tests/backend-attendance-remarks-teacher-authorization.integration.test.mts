import 'express-async-errors';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import attendanceRouter from '../backend/src/routes/attendance.js';
import studentsRouter from '../backend/src/routes/students.js';
import academicRouter from '../backend/src/routes/academic.js';
import { signAccess } from '../backend/src/utils/jwt.js';
import { approveClassTeacher, removeFixtureClasses } from './helpers/approvedTeacherAssignments.mjs';
import { hasSavedClassProgression } from '../backend/src/utils/classProgressionGate.js';

after(async () => {
  await pool.end();
});

async function createTeacher(label: string, schoolCode: string | null, assignedClass: string | null) {
  const username = `t003a04-${label}-${randomUUID()}`;
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,assigned_class,is_active,pending_admin_review)
     VALUES($1,'test-hash','teacher',$2,$3,$4,TRUE,FALSE) RETURNING id`,
    [username, `T003A04 ${label}`, schoolCode, assignedClass],
  );
  const id = String(rows[0].id);
  return {
    id,
    token: signAccess({
      id, username, role: 'teacher', school_code: schoolCode,
      assigned_class: assignedClass, assigned_class_names: assignedClass ? [assignedClass] : [],
      assigned_subject_ids: [],
    }),
  };
}

async function createAdmin() {
  const username = `t003a04-admin-${randomUUID()}`;
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review)
     VALUES($1,'test-hash','admin','T003A04 Admin',NULL,TRUE,FALSE) RETURNING id`,
    [username],
  );
  const id = String(rows[0].id);
  return { id, token: signAccess({ id, username, role: 'admin', school_code: null, assigned_class: null, assigned_subject_ids: [] }) };
}

async function startServer(): Promise<{ server: Server; baseUrl: string; academicBaseUrl: string; studentsBaseUrl: string }> {
  const app = express();
  app.use(express.json());
  app.use('/attendance', attendanceRouter);
  app.use('/academic', academicRouter);
  app.use('/students', studentsRouter);
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' });
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { server, baseUrl: `${origin}/attendance`, academicBaseUrl: `${origin}/academic`, studentsBaseUrl: `${origin}/students` };
}

test('T-003A-04: attendance and report remarks require approved exact-class class-teacher assignments', async () => {
  const suffix = randomUUID();
  const className = `T003A04 Class ${suffix.slice(0, 8)}`;
  const otherClass = `T003A04 Other ${suffix.slice(0, 8)}`;
  const academicYear = `T003A04/${suffix.slice(0, 8)}`;
  const classTeacher = await createTeacher('class-teacher', 'primary', className);
  const subjectTeacher = await createTeacher('subject-teacher', 'primary', className);
  const legacyOnly = await createTeacher('legacy-only', 'primary', className);
  const unassigned = await createTeacher('unassigned', 'primary', null);
  const pending = await createTeacher('pending', 'primary', className);
  const revoked = await createTeacher('revoked', 'primary', className);
  const admin = await createAdmin();
  const studentIds: string[] = [];
  const createdClassIds: number[] = [];
  let termId = 0;
  let secondaryTermId = 0;
  let pastTermId = 0;
  let subjectId = 0;
  let otherSubjectId = 0;
  let server: Server | undefined;
  const curriculumSourceIds: string[] = [];

  try {
    await query("UPDATE terms SET is_current=FALSE WHERE school_code IN ('primary','secondary')");
    await approveClassTeacher(classTeacher.id, 'primary', [className]);
    await approveClassTeacher(revoked.id, 'primary', [className]);
    await query(
      `UPDATE teacher_assignments SET status='inactive'
       WHERE user_id=$1 AND school_code='primary' AND role='class_teacher'`,
      [revoked.id],
    );

    const { rows: otherClassRows } = await query(
      'INSERT INTO classes(school_code,name) VALUES($1,$2) RETURNING id',
      ['primary', otherClass],
    );
    createdClassIds.push(Number(otherClassRows[0].id));

    const { rows: subjectRows } = await query(
      'INSERT INTO subjects(name,code,school_code) VALUES($1,$2,$3) RETURNING id',
      [`T003A04 Subject ${suffix.slice(0, 8)}`, `T003A04-${suffix.slice(0, 8)}`, 'primary'],
    );
    subjectId = Number(subjectRows[0].id);
    const { rows: otherSubjectRows } = await query(
      'INSERT INTO subjects(name,code,school_code) VALUES($1,$2,$3) RETURNING id',
      [`T003A04 Unassigned Subject ${suffix.slice(0, 8)}`, `T003A04-U-${suffix.slice(0, 8)}`, 'primary'],
    );
    otherSubjectId = Number(otherSubjectRows[0].id);
    const curriculumSourceId = `t003a04-curriculum-${suffix}`;
    curriculumSourceIds.push(curriculumSourceId);
    await query(
      `INSERT INTO nerdc_curriculum_packages(
         school_code,class_name,subject_name,source_id,source_title,edition,source_url,
         source_sha256,topic_count,status
       ) VALUES('primary',$1,$2,$3,$3,'test','https://example.invalid/t003a04',$4,1,'ACTIVE')`,
      [className, `T003A04 Subject ${suffix.slice(0, 8)}`, curriculumSourceId,
       randomUUID().replaceAll('-', '').padEnd(64, '0').slice(0, 64)],
    );
    const { rows: classRows } = await query('SELECT id FROM classes WHERE school_code=$1 AND name=$2', ['primary', className]);
    const classId = Number(classRows[0].id);
    await query(
      `INSERT INTO teacher_assignments(user_id,school_code,class_id,subject_id,role,status,origin)
       VALUES($1,'primary',$2,$3,'subject_teacher','approved','admin')`,
      [subjectTeacher.id, classId, subjectId],
    );
    await query(
      `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,status,origin)
       VALUES($1,'primary',$2,'class_teacher','pending','admin')`,
      [pending.id, classId],
    );

    const { rows: terms } = await query(
      `INSERT INTO terms(name,academic_year,school_code,days_opened,is_current)
       VALUES('1st Term',$1,'primary',30,TRUE) RETURNING id`,
      [academicYear],
    );
    termId = Number(terms[0].id);
    const { rows: secondaryTerms } = await query(
      `INSERT INTO terms(name,academic_year,school_code,days_opened,is_current)
       VALUES('1st Term',$1,'secondary',30,TRUE) RETURNING id`,
      [academicYear],
    );
    secondaryTermId = Number(secondaryTerms[0].id);
    const { rows: pastTerms } = await query(
      `INSERT INTO terms(name,academic_year,school_code,days_opened,is_current)
       VALUES('2nd Term',$1,'primary',30,FALSE) RETURNING id`,
      [academicYear],
    );
    pastTermId = Number(pastTerms[0].id);
    await query(
      `INSERT INTO attendance_calendar_days(school_code,term_id,calendar_date,day_type)
       SELECT 'primary',$1,(now() AT TIME ZONE 'Africa/Lagos')::date - gs.n,'open'
       FROM generate_series(0,29) AS gs(n)`,
      [pastTermId],
    );
    await query(
      `INSERT INTO attendance_calendar_days(school_code,term_id,calendar_date,day_type)
       SELECT 'primary',$1,(now() AT TIME ZONE 'Africa/Lagos')::date - gs.n,'open'
       FROM generate_series(0,29) AS gs(n)`,
      [termId],
    );
    await query(
      `INSERT INTO attendance_calendar_days(school_code,term_id,calendar_date,day_type)
       SELECT 'secondary',$1,(now() AT TIME ZONE 'Africa/Lagos')::date - gs.n,'open'
       FROM generate_series(0,29) AS gs(n)`,
      [secondaryTermId],
    );

    const admissions = [
      `T003A04-P-${suffix}`, `T003A04-O-${suffix}`, `T003A04-S-${suffix}`, `T003A04-NP-${suffix}`,
    ];
    const { rows: primaryStudent } = await query(
      'INSERT INTO students(full_name,class_name,school_code,admission_number) VALUES($1,$2,$3,$4) RETURNING id',
      ['T003A04 Primary', className, 'primary', admissions[0]],
    );
    const { rows: otherStudent } = await query(
      'INSERT INTO students(full_name,class_name,school_code,admission_number) VALUES($1,$2,$3,$4) RETURNING id',
      ['T003A04 Other Class', otherClass, 'primary', admissions[1]],
    );
    const { rows: secondaryStudent } = await query(
      'INSERT INTO students(full_name,class_name,school_code,admission_number) VALUES($1,$2,$3,$4) RETURNING id',
      ['T003A04 Secondary', className, 'secondary', admissions[2]],
    );
    const { rows: noProgressionStudent } = await query(
      'INSERT INTO students(full_name,class_name,school_code,admission_number) VALUES($1,$2,$3,$4) RETURNING id',
      ['T003A04 No Progression', className, 'primary', admissions[3]],
    );
    studentIds.push(String(primaryStudent[0].id), String(otherStudent[0].id), String(secondaryStudent[0].id), String(noProgressionStudent[0].id));
    await query(
      `INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status)
       VALUES($1,$2,$2,'active'),($3,$4,$4,'active'),($5,$6,$6,'active')`,
      [studentIds[0], className, studentIds[1], otherClass, studentIds[2], className],
    );
    await query(
      `INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status)
       VALUES($1,$2,$2,'active')`,
      [studentIds[3], className],
    );
    // Progression fixtures must use the current academic year for each student's school,
    // exactly as the backend's class-teacher reporting gate does.
    const { rows: primaryCurrentYearRows } = await query(
      'SELECT academic_year FROM terms WHERE school_code=$1 AND is_current=TRUE ORDER BY id DESC LIMIT 1',
      ['primary'],
    );
    const { rows: secondaryCurrentYearRows } = await query(
      'SELECT academic_year FROM terms WHERE school_code=$1 AND is_current=TRUE ORDER BY id DESC LIMIT 1',
      ['secondary'],
    );
    const primaryProgressionYear = String(primaryCurrentYearRows[0]?.academic_year ?? '(no current term)');
    const secondaryProgressionYear = String(secondaryCurrentYearRows[0]?.academic_year ?? '(no current term)');
    await query(
      `INSERT INTO report_roster_membership_events(student_id,event_type,to_class_name,details)
       VALUES
         ($1,'retained',$2,jsonb_build_object('academic_year',$7::text,'decision','retain','actor_role','teacher')),
         ($3,'retained',$4,jsonb_build_object('academic_year',$7::text,'decision','retain','actor_role','teacher')),
         ($5,'retained',$6,jsonb_build_object('academic_year',$8::text,'decision','retain','actor_role','teacher'))`,
      [studentIds[0], className, studentIds[1], otherClass, studentIds[2], className,
       primaryProgressionYear, secondaryProgressionYear],
    );

    const started = await startServer();
    server = started.server;
    const headers = (token: string) => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' });
    const get = (path: string, token: string) => fetch(`${started.baseUrl}${path}`, { headers: headers(token) });
    const getAcademic = (path: string, token: string) => fetch(`${started.academicBaseUrl}${path}`, { headers: headers(token) });
    const postStudent = (path: string, token: string, body: unknown) => fetch(`${started.studentsBaseUrl}${path}`, { method: 'POST', headers: headers(token), body: JSON.stringify(body) });
    const put = (path: string, token: string, body: unknown) => fetch(`${started.baseUrl}${path}`, {
      method: 'PUT', headers: { ...headers(token), ...(path === '/' || path === '/bulk' ? { 'Idempotency-Key': randomUUID() } : {}) }, body: JSON.stringify(body),
    });

    assert.equal((await get(`?class_name=${encodeURIComponent(className)}&term_id=${termId}`, classTeacher.token)).status, 200,
      'approved class teachers can read attendance for their exact class');
    assert.equal((await put('/', classTeacher.token, { student_id: studentIds[3], term_id: termId, days_present: 8, expected_version: 0 })).status, 200,
      'approved class teachers can enter attendance before placement confirmation');
    assert.equal(Number((await query('SELECT days_present FROM attendance WHERE student_id=$1 AND term_id=$2', [studentIds[3], termId])).rows[0]?.days_present), 8,
      'the pre-placement attendance write is persisted');
    assert.equal((await put('/bulk', classTeacher.token, { term_id: termId, entries: [{ student_id: studentIds[3], days_present: 9, expected_version: 1 }] })).status, 200,
      'bulk attendance is available before placement confirmation');
    assert.equal((await put('/class-records', classTeacher.token, { student_id: studentIds[3], term_id: termId, class_teacher_remark: 'Entered before progression' })).status, 200,
      'class-level remarks are available before placement confirmation');
    const subjectTeacherConfirmation = await postStudent('/report-roster/confirm-class', subjectTeacher.token, { class_name: className });
    assert.equal(subjectTeacherConfirmation.status, 403, 'subject teachers cannot confirm a class list');
    const confirmation = await postStudent('/report-roster/confirm-class', classTeacher.token, { class_name: className });
    const confirmationBody = await confirmation.json() as any;
    assert.equal(confirmation.status, 200, JSON.stringify(confirmationBody));
    assert.equal(confirmationBody.confirmed, 1, 'the class teacher confirms the one undecided active student');
    assert.equal(confirmationBody.already_decided, 1, 'existing decisions are preserved');
    const repeatedConfirmation = await postStudent('/report-roster/confirm-class', classTeacher.token, { class_name: className });
    assert.equal(repeatedConfirmation.status, 200, 'confirmation is idempotent');
    assert.equal((await repeatedConfirmation.json() as any).confirmed, 0, 'a repeated confirmation creates no second decision');
    assert.equal((await query(
      `SELECT COUNT(*)::int AS count FROM report_roster_membership_events
       WHERE student_id=$1 AND details->>'academic_year'=$2 AND details->>'decision'='retain'`,
      [studentIds[3], primaryProgressionYear],
    )).rows[0].count, 1, 'exactly one current-year placement decision is recorded');
    assert.equal((await put('/', classTeacher.token, { student_id: studentIds[3], term_id: termId, days_present: 8, expected_version: 2 })).status, 200,
      'approved class teachers can continue attendance after optional class-list confirmation');
    assert.equal((await put('/bulk', classTeacher.token, { term_id: termId, entries: [{ student_id: studentIds[3], days_present: 9, expected_version: 3 }] })).status, 200,
      'bulk attendance works after placement confirmation');
    assert.equal((await put('/class-records', classTeacher.token, { student_id: studentIds[3], term_id: termId, class_teacher_remark: 'Entered after progression' })).status, 200,
      'class-level remarks work after placement confirmation');
    await query('UPDATE terms SET days_opened=0 WHERE id=$1', [termId]);
    const withoutDaysOpened = await put('/', classTeacher.token, {
      student_id: studentIds[3], term_id: termId, days_present: 10, expected_version: 4,
    });
    const withoutDaysOpenedBody = await withoutDaysOpened.text();
    assert.equal(withoutDaysOpened.status, 200, withoutDaysOpenedBody);
    assert.match(withoutDaysOpenedBody, /"days_present":10/, 'attendance saves when days_opened is unset');
    const bulkWithoutDaysOpened = await put('/bulk', classTeacher.token, {
      term_id: termId, entries: [{ student_id: studentIds[3], days_present: 11, expected_version: 5 }],
    });
    assert.equal(bulkWithoutDaysOpened.status, 200, await bulkWithoutDaysOpened.text());
    await query('UPDATE terms SET days_opened=30 WHERE id=$1', [termId]);
    await query(
      `INSERT INTO report_roster_membership_events(student_id,event_type,from_class_name,to_class_name,actor_id,details)
       VALUES($1,'class_changed',$2,$2,$3,jsonb_build_object('academic_year',$4::text,'decision',NULL,'action','demote','actor_role','teacher'))`,
      [studentIds[3], className, classTeacher.id, primaryProgressionYear],
    );
    const demotionEvent = await query(
      "SELECT details->>'academic_year' AS academic_year,details->>'decision' AS decision,details->>'action' AS action FROM report_roster_membership_events WHERE student_id=$1 ORDER BY id DESC LIMIT 1",
      [studentIds[3]],
    );
    assert.deepEqual(demotionEvent.rows[0], { academic_year: primaryProgressionYear, decision: null, action: 'demote' });
    assert.equal(await hasSavedClassProgression({ query }, studentIds[3], 'primary'), true,
      'the progression history remains recorded independently of teacher record entry');
    const demotedAttendance = await put('/', classTeacher.token, { student_id: studentIds[3], term_id: termId, days_present: 10, expected_version: 6 });
    const demotedAttendanceBody = await demotedAttendance.text();
    assert.equal(demotedAttendance.status, 200, demotedAttendanceBody);
    assert.equal((await put('/class-records', classTeacher.token, { student_id: studentIds[3], term_id: termId, class_teacher_remark: 'Ready after demotion' })).status, 200,
      'class-teacher remarks proceed after a saved demotion');
    const nonCurrentWrite = await put('/', classTeacher.token, { student_id: studentIds[0], term_id: pastTermId, days_present: 1, expected_version: 0 });
    assert.equal(nonCurrentWrite.status, 403, 'teachers cannot enter attendance for a non-current term');
    assert.equal((await nonCurrentWrite.json() as any).code, 'ATTENDANCE_TERM_NOT_CURRENT');
    assert.equal((await put('/', classTeacher.token, { student_id: studentIds[0], term_id: termId, days_present: 12, expected_version: 0 })).status, 200,
      'approved class teachers can write one attendance record');
    assert.equal((await put('/bulk', classTeacher.token, { term_id: termId, entries: [{ student_id: studentIds[0], days_present: 13, expected_version: 1 }] })).status, 200,
      'approved class teachers can write bulk attendance');
    assert.equal((await put('/class-records', classTeacher.token, {
      student_id: studentIds[0], term_id: termId, class_teacher_remark: 'T003A04 approved remark',
    })).status, 200, 'report remarks use report_remarks.write and exact class-teacher scope');

    assert.equal((await get(`?class_name=${encodeURIComponent(className)}&term_id=${termId}`, subjectTeacher.token)).status, 403,
      'subject-only teachers cannot read class-wide attendance');
    assert.equal((await put('/', subjectTeacher.token, { student_id: studentIds[0], term_id: termId, days_present: 14, expected_version: 2 })).status, 403,
      'subject-only teachers cannot write single attendance');
    assert.equal((await put('/bulk', subjectTeacher.token, { term_id: termId, entries: [{ student_id: studentIds[0], days_present: 14, expected_version: 2 }] })).status, 403,
      'subject-only teachers cannot write bulk attendance');
    assert.equal((await put('/class-records', subjectTeacher.token, {
      student_id: studentIds[0], term_id: termId, class_teacher_remark: 'Not permitted',
    })).status, 403, 'subject-only teachers cannot write class-level report remarks');

    assert.equal((await get(`?class_name=${encodeURIComponent(className)}&term_id=${termId}`, legacyOnly.token)).status, 403,
      'legacy user fields and token claims alone grant no attendance access');
    assert.equal((await get(`?class_name=${encodeURIComponent(className)}&term_id=${termId}`, unassigned.token)).status, 403,
      'unassigned teachers receive no attendance access');
    assert.equal((await get(`?class_name=${encodeURIComponent(className)}&term_id=${termId}`, pending.token)).status, 403,
      'pending assignments grant no attendance access');
    assert.equal((await get(`?class_name=${encodeURIComponent(className)}&term_id=${termId}`, revoked.token)).status, 403,
      'revoked assignments (stored as inactive) grant no attendance access');

    assert.equal((await put('/', classTeacher.token, { student_id: studentIds[1], term_id: termId, days_present: 9, expected_version: 0 })).status, 403,
      'a class teacher cannot write attendance for a different class');
    assert.equal((await put('/', classTeacher.token, { student_id: studentIds[2], term_id: secondaryTermId, days_present: 9, expected_version: 0 })).status, 403,
      'a teacher cannot write attendance across school boundaries');

    await query(
      `INSERT INTO class_locks(school_code,class_name,term_id,locked_by,locked_at)
       VALUES('primary',$1,$2,$3,now())`,
      [className, termId, classTeacher.id],
    );
    assert.equal((await put('/', classTeacher.token, { student_id: studentIds[0], term_id: termId, days_present: 15, expected_version: 2 })).status, 403,
      'class locks prevent an assigned teacher from changing attendance');
    assert.equal((await put('/', admin.token, { student_id: studentIds[0], term_id: termId, days_present: 16, expected_version: 2 })).status, 200,
      'administrators retain their existing ability to correct attendance past a class lock');

    const teacherClasses = await getAcademic('/classes', classTeacher.token);
    assert.equal(teacherClasses.status, 200, 'approved class teachers can load their assigned classes');
    const teacherClassNames = ((await teacherClasses.json()) as { classes: Array<{ name: string }> }).classes.map(row => row.name);
    assert.ok(teacherClassNames.includes(className), 'the approved class-teacher class is listed');

    const subjectAttendanceClasses = await getAcademic('/classes?scope=attendance', subjectTeacher.token);
    assert.equal(subjectAttendanceClasses.status, 200);
    assert.deepEqual(((await subjectAttendanceClasses.json()) as { classes: unknown[] }).classes, [],
      'subject-only teachers do not receive class-wide attendance class options');

    const subjectClasses = await getAcademic('/classes', subjectTeacher.token);
    assert.equal(subjectClasses.status, 200, 'approved subject teachers can load classes for their exact subject assignments');
    const subjectClassNames = ((await subjectClasses.json()) as { classes: Array<{ name: string }> }).classes.map(row => row.name);
    assert.ok(subjectClassNames.includes(className), 'the subject-assigned class is listed');

    const scopedSubjects = await getAcademic(`/subjects?class_name=${encodeURIComponent(className)}`, subjectTeacher.token);
    assert.equal(scopedSubjects.status, 200, 'subject teachers can load subjects for an approved class');
    const scopedSubjectIds = ((await scopedSubjects.json()) as { subjects: Array<{ id: number }> }).subjects.map(row => Number(row.id));
    assert.ok(scopedSubjectIds.includes(subjectId), 'the approved subject is listed');
    assert.ok(!scopedSubjectIds.includes(otherSubjectId), 'unassigned subjects are not listed for a subject-only teacher');

    const legacyClasses = await getAcademic('/classes', legacyOnly.token);
    assert.equal(legacyClasses.status, 200);
    assert.deepEqual(((await legacyClasses.json()) as { classes: unknown[] }).classes, [],
      'legacy-only teacher fields do not populate the approved class list');
    const legacySubjects = await getAcademic('/subjects', legacyOnly.token);
    assert.equal(legacySubjects.status, 200);
    assert.deepEqual(((await legacySubjects.json()) as { subjects: unknown[] }).subjects, [],
      'legacy-only teacher fields do not populate the approved subject list');
  } finally {
    if (server) {
      server.closeAllConnections();
      await new Promise<void>(resolve => server!.close(() => resolve()));
    }
    if (studentIds.length) {
      // Keep the immutable progression events and their ON DELETE RESTRICT student anchors.
      // Remove operational rows and soft-delete the fixture students in the disposable DB.
      await query('DELETE FROM report_roster_memberships WHERE student_id=ANY($1::uuid[])', [studentIds]);
      await query('DELETE FROM attendance WHERE student_id=ANY($1::uuid[])', [studentIds]);
      await query('DELETE FROM class_records WHERE student_id=ANY($1::uuid[])', [studentIds]);
      await query('UPDATE students SET deleted_at=COALESCE(deleted_at,now()) WHERE id=ANY($1::uuid[])', [studentIds]);
    }
    if (termId || secondaryTermId) await query('DELETE FROM class_locks WHERE term_id=ANY($1::int[])', [[termId, secondaryTermId, pastTermId].filter(Boolean)]).catch(() => undefined);
    if (curriculumSourceIds.length) await query('DELETE FROM nerdc_curriculum_packages WHERE source_id=ANY($1::text[])', [curriculumSourceIds]).catch(() => undefined);
    if (termId) await query('DELETE FROM terms WHERE id=$1', [termId]).catch(() => undefined);
    if (secondaryTermId) await query('DELETE FROM terms WHERE id=$1', [secondaryTermId]).catch(() => undefined);
    if (pastTermId) await query('DELETE FROM terms WHERE id=$1', [pastTermId]).catch(() => undefined);
    await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[classTeacher.id, subjectTeacher.id, legacyOnly.id, unassigned.id, pending.id, revoked.id, admin.id]]).catch(() => undefined);
    if (subjectId || otherSubjectId) await query('DELETE FROM subjects WHERE id=ANY($1::int[])', [[subjectId, otherSubjectId].filter(Boolean)]).catch(() => undefined);
    await query('DELETE FROM classes WHERE id=ANY($1::int[])', [createdClassIds]).catch(() => undefined);
    await removeFixtureClasses();
  }
});
