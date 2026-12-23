import 'express-async-errors';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import testRunner, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import attendanceRouter from '../backend/src/routes/attendance.js';
import calendarRouter from '../backend/src/routes/attendanceCalendar.js';
import { signAccess } from '../backend/src/utils/jwt.js';

after(async () => { await pool.end(); });

function lagosDate(offsetDays = 0): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const part = (type: string) => parts.find(item => item.type === type)?.value ?? '';
  return new Date(Date.UTC(Number(part('year')), Number(part('month')) - 1, Number(part('day')) + offsetDays)).toISOString().slice(0, 10);
}

testRunner('administrator calendar configuration drives attendance dates and preserves historical calendar entries', async () => {
  const suffix = randomUUID();
  const pastOpenDay = lagosDate(-2);
  const futureOpenDay = lagosDate(3);
  const missingDate = lagosDate(1);
  const pastHoliday = lagosDate(-3);
  const futureHoliday = lagosDate(4);
  const pastClosed = lagosDate(-4);
  const futureClosed = lagosDate(5);
  const termStart = lagosDate(-30);
  const termEnd = lagosDate(30);
  const username = 'acal-a-' + suffix.slice(0, 10);
  const admission = 'ACAL-' + suffix;
  const { rows: users } = await query(
    "INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review) VALUES($1,'test-hash','admin','Calendar Admin','primary',TRUE,FALSE) RETURNING id",
    [username],
  );
  const adminId = String(users[0].id);
  const token = signAccess({ id: adminId, username, role: 'admin', school_code: 'primary', assigned_class: null, assigned_subject_ids: [] });
  const secondaryUsername = 'acal-s-' + suffix.slice(0, 10);
  const { rows: secondaryUsers } = await query(
    "INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review) VALUES($1,'test-hash','admin','Secondary Calendar Admin','secondary',TRUE,FALSE) RETURNING id",
    [secondaryUsername],
  );
  const secondaryAdminId = String(secondaryUsers[0].id);
  const secondaryToken = signAccess({ id: secondaryAdminId, username: secondaryUsername, role: 'admin', school_code: 'secondary', assigned_class: null, assigned_subject_ids: [] });
  const teacherUsername = 'acal-t-' + suffix.slice(0, 10);
  const { rows: teachers } = await query(
    "INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review) VALUES($1,'test-hash','teacher','Calendar Teacher','primary',TRUE,FALSE) RETURNING id",
    [teacherUsername],
  );
  const teacherId = String(teachers[0].id);
  const teacherToken = signAccess({ id: teacherId, username: teacherUsername, role: 'teacher', school_code: 'primary', assigned_class: null, assigned_subject_ids: [] });
  const { rows: terms } = await query(
    "INSERT INTO terms(name,academic_year,school_code,start_date,end_date,days_opened,is_current) VALUES('1st Term',$1,'primary',$2,$3,0,FALSE) RETURNING id",
    ['ACAL/' + suffix.slice(0, 10), termStart, termEnd],
  );
  const termId = Number(terms[0].id);
  const { rows: secondaryTerms } = await query(
    "INSERT INTO terms(name,academic_year,school_code,start_date,end_date,days_opened,is_current) VALUES('1st Term',$1,'secondary',$2,$3,0,FALSE) RETURNING id",
    ['ACAL-SEC/' + suffix.slice(0, 8), termStart, termEnd],
  );
  const secondaryTermId = Number(secondaryTerms[0].id);
  const primaryClassName = 'Calendar Primary Class ' + suffix.slice(0, 8);
  const { rows: primaryClasses } = await query("INSERT INTO classes(school_code,name) VALUES('primary',$1) RETURNING id", [primaryClassName]);
  const primaryClassId = Number(primaryClasses[0].id);
  const { rows: students } = await query(
    "INSERT INTO students(full_name,class_name,school_code,admission_number) VALUES('Calendar Test Student',$1,'primary',$2) RETURNING id",
    [primaryClassName, admission],
  );
  const studentId = String(students[0].id);
  await query("INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status) VALUES($1,$2,$2,'active')", [studentId, primaryClassName]);
  const secondaryClassName = 'Calendar Secondary Class ' + suffix.slice(0, 8);
  const { rows: secondaryClasses } = await query("INSERT INTO classes(school_code,name) VALUES('secondary',$1) RETURNING id", [secondaryClassName]);
  const secondaryClassId = Number(secondaryClasses[0].id);
  const { rows: secondaryStudents } = await query(
    "INSERT INTO students(full_name,class_name,school_code,admission_number) VALUES('Secondary Calendar Test Student',$1,'secondary',$2) RETURNING id",
    [secondaryClassName, 'ACAL-SEC-' + suffix],
  );
  const secondaryStudentId = String(secondaryStudents[0].id);
  await query("INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status) VALUES($1,$2,$2,'active')", [secondaryStudentId, secondaryClassName]);

  let server: Server | undefined;
  try {
    const app = express();
    app.use(express.json());
    app.use('/attendance-calendar', calendarRouter);
    app.use('/attendance', attendanceRouter);
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve, reject) => { server!.once('listening', resolve); server!.once('error', reject); });
    const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
    const headers = (key?: string) => ({ authorization: 'Bearer ' + token, 'content-type': 'application/json', ...(key ? { 'Idempotency-Key': key } : {}) });

    const configured = await fetch(base + '/attendance-calendar', {
      method: 'PUT', headers: headers(),
      body: JSON.stringify({ school_code: 'primary', term_id: termId, open_days: [pastOpenDay, futureOpenDay], holidays: [pastHoliday, futureHoliday], closed_days: [pastClosed, futureClosed] }),
    });
    assert.equal(configured.status, 200, await configured.clone().text());
    assert.equal((await configured.json() as any).days_opened, 1);
    const calendarView = await fetch(base + '/attendance-calendar?school_code=primary&term_id=' + termId, { headers: headers() });
    const calendarViewBody = await calendarView.json() as any;
    assert.equal(calendarViewBody.summary.days_opened, 1, 'only the past opening date counts as days already opened');
    assert.equal(calendarViewBody.summary.scheduled_open_days, 1, 'future opening dates remain scheduled, not already opened');
    const teacherRead = await fetch(base + '/attendance-calendar?school_code=primary&term_id=' + termId, { headers: { authorization: 'Bearer ' + teacherToken } });
    assert.equal(teacherRead.status, 403, 'teachers cannot read or administer school calendars');
    const teacherWrite = await fetch(base + '/attendance-calendar', {
      method: 'PUT', headers: { authorization: 'Bearer ' + teacherToken, 'content-type': 'application/json' },
      body: JSON.stringify({ school_code: 'primary', term_id: termId, open_days: [futureOpenDay], holidays: [] }),
    });
    assert.equal(teacherWrite.status, 403, 'teachers cannot change the approved calendar');
    const crossSchool = await fetch(base + '/attendance-calendar', {
      method: 'PUT', headers: headers(),
      body: JSON.stringify({ school_code: 'secondary', term_id: secondaryTermId, open_days: [pastOpenDay], holidays: [] }),
    });
    assert.equal(crossSchool.status, 403, 'a school-bound Primary administrator cannot configure Secondary');
    const secondaryConfigured = await fetch(base + '/attendance-calendar', {
      method: 'PUT',
      headers: { authorization: 'Bearer ' + secondaryToken, 'content-type': 'application/json' },
      body: JSON.stringify({ school_code: 'secondary', term_id: secondaryTermId, open_days: [pastOpenDay], holidays: [futureHoliday] }),
    });
    assert.equal(secondaryConfigured.status, 200, await secondaryConfigured.clone().text());
    assert.equal((await secondaryConfigured.json() as any).days_opened, 1);
    const secondaryAttendance = await fetch(base + '/attendance', {
      method: 'PUT',
      headers: { authorization: 'Bearer ' + secondaryToken, 'content-type': 'application/json', 'Idempotency-Key': 'secondary-attendance-0001' },
      body: JSON.stringify({ student_id: secondaryStudentId, term_id: secondaryTermId, days_present: 1, expected_version: 0, attendance_date: pastOpenDay }),
    });
    assert.equal(secondaryAttendance.status, 200, await secondaryAttendance.clone().text());
    assert.equal(String((await secondaryAttendance.json() as any).attendance.last_attendance_date).slice(0, 10), pastOpenDay);
    const crossSchoolRead = await fetch(base + '/attendance-calendar?school_code=secondary&term_id=' + secondaryTermId, { headers: headers() });
    assert.equal(crossSchoolRead.status, 400, 'a Primary administrator cannot read Secondary calendar data');
    const secondaryDayCount = await query('SELECT days_opened FROM terms WHERE id=$1', [secondaryTermId]);
    assert.equal(Number(secondaryDayCount.rows[0].days_opened), 1, 'a cross-school read cannot mutate the Secondary term');
    const { rows: termRows } = await query('SELECT days_opened FROM terms WHERE id=$1', [termId]);
    assert.equal(Number(termRows[0].days_opened), 1);

    const missing = await fetch(base + '/attendance', {
      method: 'PUT', headers: headers('calendar-missing-0001'),
      body: JSON.stringify({ student_id: studentId, term_id: termId, days_present: 1, expected_version: 0, attendance_date: missingDate }),
    });
    assert.equal(missing.status, 409);
    assert.equal((await missing.json() as any).code, 'ATTENDANCE_CALENDAR_NOT_CONFIGURED');

    const holiday = await fetch(base + '/attendance', {
      method: 'PUT', headers: headers('calendar-holiday-0001'),
      body: JSON.stringify({ student_id: studentId, term_id: termId, days_present: 1, expected_version: 0, attendance_date: pastHoliday }),
    });
    assert.equal(holiday.status, 409);
    assert.equal((await holiday.json() as any).code, 'ATTENDANCE_NON_SCHOOL_DAY');
    const closedDay = await fetch(base + '/attendance', {
      method: 'PUT', headers: headers('calendar-closed-0001'),
      body: JSON.stringify({ student_id: studentId, term_id: termId, days_present: 1, expected_version: 0, attendance_date: pastClosed }),
    });
    assert.equal(closedDay.status, 409);
    assert.equal((await closedDay.json() as any).code, 'ATTENDANCE_NON_SCHOOL_DAY');

    const accepted = await fetch(base + '/attendance', {
      method: 'PUT', headers: headers('calendar-open-day-0001'),
      body: JSON.stringify({ student_id: studentId, term_id: termId, days_present: 1, expected_version: 0, attendance_date: pastOpenDay }),
    });
    assert.equal(accepted.status, 200, await accepted.clone().text());
    const acceptedBody = await accepted.json() as any;
    assert.equal(String(acceptedBody.attendance.last_attendance_date).slice(0, 10), pastOpenDay);

    const replay = await fetch(base + '/attendance', {
      method: 'PUT', headers: headers('calendar-open-day-0001'),
      body: JSON.stringify({ student_id: studentId, term_id: termId, days_present: 1, expected_version: 0, attendance_date: pastOpenDay }),
    });
    assert.equal(replay.status, 200);
    assert.deepEqual(await replay.json(), acceptedBody);

    const historicalMetadataBefore = await query('SELECT created_at, created_by FROM attendance_calendar_days WHERE term_id=$1 AND calendar_date=$2', [termId, pastOpenDay]);
    const futureEdit = await fetch(base + '/attendance-calendar', {
      method: 'PUT', headers: headers(),
      body: JSON.stringify({ school_code: 'primary', term_id: termId, open_days: [pastOpenDay, futureOpenDay], holidays: [pastHoliday, futureHoliday], closed_days: [pastClosed, futureClosed] }),
    });
    assert.equal(futureEdit.status, 200, await futureEdit.clone().text());
    const historicalMetadataAfter = await query('SELECT created_at, created_by FROM attendance_calendar_days WHERE term_id=$1 AND calendar_date=$2', [termId, pastOpenDay]);
    assert.deepEqual(historicalMetadataAfter.rows[0], historicalMetadataBefore.rows[0], 'future calendar edits do not rewrite historical calendar metadata');

    const historicalEdit = await fetch(base + '/attendance-calendar', {
      method: 'PUT', headers: headers(),
      body: JSON.stringify({ school_code: 'primary', term_id: termId, open_days: [], holidays: [pastOpenDay, futureHoliday], closed_days: [futureClosed] }),
    });
    assert.equal(historicalEdit.status, 409, await historicalEdit.clone().text());
    const preserved = await query('SELECT calendar_date::text AS date, day_type FROM attendance_calendar_days WHERE term_id=$1 AND calendar_date=$2', [termId, pastOpenDay]);
    assert.equal(preserved.rows[0]?.day_type, 'open');
  } finally {
    if (server) { server.closeAllConnections(); await new Promise<void>(resolve => server!.close(() => resolve())); }
    // Immutable audit history is retained; test actors are deactivated below.
    await query('DELETE FROM attendance_idempotency_keys WHERE actor_id=ANY($1::uuid[])', [[adminId, secondaryAdminId]]).catch(() => undefined);
    await query('DELETE FROM attendance WHERE student_id=ANY($1::uuid[])', [[studentId, secondaryStudentId]]).catch(() => undefined);
    await query('DELETE FROM report_roster_memberships WHERE student_id=ANY($1::uuid[])', [[studentId, secondaryStudentId]]).catch(() => undefined);
    await query('DELETE FROM students WHERE id=ANY($1::uuid[])', [[studentId, secondaryStudentId]]).catch(() => undefined);
    await query('DELETE FROM classes WHERE id=ANY($1::int[])', [[primaryClassId, secondaryClassId]]).catch(() => undefined);
    await query('DELETE FROM terms WHERE id=$1', [termId]).catch(() => undefined);
    await query('UPDATE users SET is_active=FALSE WHERE id=ANY($1::uuid[])', [[adminId, secondaryAdminId, teacherId]]).catch(() => undefined);
    await query('DELETE FROM terms WHERE id=$1', [secondaryTermId]).catch(() => undefined);
  }
});
