import 'express-async-errors';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import reportSubmissionsRouter from '../backend/src/routes/reportSubmissions.js';
import { signAccess } from '../backend/src/utils/jwt.js';

after(async () => { await pool.end(); });

test('teacher report PDFs upload with assignment scope, persist offline-created files, and enter admin review', async () => {
  const suffix = randomUUID();
  const schoolCode = 'trsub_' + suffix.slice(0, 8);
  const className = 'Report Submission ' + suffix.slice(0, 8);
  const year = 'TRSUB-' + suffix.slice(0, 8);
  const ids = { classId: 0, termId: 0, subjectId: 0, adminId: '', globalAdminId: '', unscopedAdminId: '', classTeacherId: '', subjectTeacherId: '', outsiderId: '', pendingTeacherId: '', inactiveTeacherId: '', reviewRequiredTeacherId: '', mixedTeacherId: '' };
  const studentIds: string[] = [];
  let server: Server | undefined;
  try {
    await query('INSERT INTO schools(code,name) VALUES($1,$2)', [schoolCode, 'Teacher Report Submission Test ' + suffix]);
    const { rows: classes } = await query(
      'INSERT INTO classes(school_code,name) VALUES($1,$2) RETURNING id', [schoolCode, className],
    );
    ids.classId = Number(classes[0].id);
    const { rows: terms } = await query(
      "INSERT INTO terms(name,academic_year,school_code,days_opened) VALUES('1st Term',$1,$2,20) RETURNING id",
      [year, schoolCode],
    );
    ids.termId = Number(terms[0].id);
    const { rows: subjects } = await query(
      'INSERT INTO subjects(school_code,name,code) VALUES($1,$2,$3) RETURNING id',
      [schoolCode, 'Report Submission Subject', 'TRSUB-' + suffix.slice(0, 8)],
    );
    ids.subjectId = Number(subjects[0].id);

    const makeUser = async (label: string, role: string) => {
      const { rows } = await query(
        "INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review) VALUES($1,'test-hash',$2,$3,$4,TRUE,FALSE) RETURNING id,username",
        ['trsub-' + label + '-' + suffix, role, 'Report Submission ' + label, schoolCode],
      );
      return { id: String(rows[0].id), username: String(rows[0].username) };
    };
    const admin = await makeUser('admin', 'admin'); ids.adminId = admin.id;
    const { rows: globalAdmins } = await query(
      "INSERT INTO users(username,password_hash,role,full_name,school_code,can_manage_all_schools,is_active,pending_admin_review) VALUES($1,'test-hash','admin',$2,NULL,TRUE,TRUE,FALSE) RETURNING id,username",
      ['trsub-global-admin-' + suffix, 'Report Submission Global Admin'],
    );
    const globalAdmin = { id: String(globalAdmins[0].id), username: String(globalAdmins[0].username) };
    ids.globalAdminId = globalAdmin.id;
    const { rows: unscopedAdmins } = await query(
      "INSERT INTO users(username,password_hash,role,full_name,school_code,can_manage_all_schools,is_active,pending_admin_review) VALUES($1,'test-hash','admin',$2,NULL,FALSE,TRUE,FALSE) RETURNING id,username",
      ['trsub-unscoped-admin-' + suffix, 'Report Submission Unscoped Admin'],
    );
    const unscopedAdmin = { id: String(unscopedAdmins[0].id), username: String(unscopedAdmins[0].username) };
    ids.unscopedAdminId = unscopedAdmin.id;
    const classTeacher = await makeUser('class', 'teacher'); ids.classTeacherId = classTeacher.id;
    const subjectTeacher = await makeUser('subject', 'teacher'); ids.subjectTeacherId = subjectTeacher.id;
    const outsider = await makeUser('outsider', 'teacher'); ids.outsiderId = outsider.id;
    const pendingTeacher = await makeUser('pending', 'teacher'); ids.pendingTeacherId = pendingTeacher.id;
    const inactiveTeacher = await makeUser('inactive', 'teacher'); ids.inactiveTeacherId = inactiveTeacher.id;
    const reviewRequiredTeacher = await makeUser('review-required', 'teacher'); ids.reviewRequiredTeacherId = reviewRequiredTeacher.id;
    const mixedTeacher = await makeUser('mixed', 'teacher'); ids.mixedTeacherId = mixedTeacher.id;

    await query(
      "INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin,review_note) VALUES($1,$3,$4,'class_teacher',NULL,'approved','admin',NULL),($2,$3,$4,'subject_teacher',$5,'approved','admin',NULL),($6,$3,$4,'class_teacher',NULL,'pending','admin',NULL),($7,$3,$4,'class_teacher',NULL,'inactive','admin',NULL),($8,$3,$4,'class_teacher',NULL,'review_required','admin','Allocation needs administrator review'),($9,$3,$4,'class_teacher',NULL,'approved','admin',NULL),($9,$3,$4,'subject_teacher',$5,'approved','admin',NULL)",
      [classTeacher.id, subjectTeacher.id, schoolCode, ids.classId, ids.subjectId,
       pendingTeacher.id, inactiveTeacher.id, reviewRequiredTeacher.id, mixedTeacher.id],
    );

    const { rows: students } = await query(
      'INSERT INTO students(full_name,class_name,school_code,admission_number) VALUES($1,$2,$3,$4) RETURNING id',
      ['Submission Test Student', className, schoolCode, 'TRSUB-' + suffix],
    );
    studentIds.push(String(students[0].id));
    await query(
      "INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status) VALUES($1,$2,$2,'active')",
      [studentIds[0], className],
    );

    const tokenFor = (user: { id: string; username: string }, role: string) => signAccess({
      id: user.id, username: user.username, role, school_code: schoolCode,
      assigned_class: null, assigned_subject_ids: [],
    });
    const classToken = tokenFor(classTeacher, 'teacher');
    const subjectToken = tokenFor(subjectTeacher, 'teacher');
    const outsiderToken = tokenFor(outsider, 'teacher');
    const pendingToken = tokenFor(pendingTeacher, 'teacher');
    const inactiveToken = tokenFor(inactiveTeacher, 'teacher');
    const reviewRequiredToken = tokenFor(reviewRequiredTeacher, 'teacher');
    const mixedToken = tokenFor(mixedTeacher, 'teacher');
    const adminToken = tokenFor(admin, 'admin');
    const globalAdminToken = signAccess({
      id: globalAdmin.id, username: globalAdmin.username, role: 'admin', school_code: null,
      assigned_class: null, assigned_subject_ids: [],
    });
    const unscopedAdminToken = signAccess({
      id: unscopedAdmin.id, username: unscopedAdmin.username, role: 'admin', school_code: null,
      assigned_class: null, assigned_subject_ids: [],
    });

    const app = express();
    app.use(express.json({ limit: '5mb' }));
    app.use('/report-submissions', reportSubmissionsRouter);
    app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) =>
      res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' }));
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve, reject) => {
      server!.once('listening', resolve);
      server!.once('error', reject);
    });

    const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;

    // Administrator-owned reporting accountability includes approved allocations
    // that have not submitted; unapproved allocation states are not counted.
    const scheduleBefore = await fetch(base + '/report-submissions/schedule?school_code=' + schoolCode + '&term_id=' + ids.termId, {
      headers: { Authorization: 'Bearer ' + adminToken },
    });
    assert.equal(scheduleBefore.status, 200);
    const scheduleBeforeBody = await scheduleBefore.json() as any;
    assert.equal(scheduleBeforeBody.summary.expected, 3);
    assert.equal(scheduleBeforeBody.summary.outstanding, 3);
    assert.equal(scheduleBeforeBody.assignments.some((item: any) => item.teacher_id === classTeacher.id && item.class_name === className), true);

    const deadlineSave = await fetch(base + '/report-submissions/schedule', {
      method: 'PUT',
      headers: { Authorization: 'Bearer ' + adminToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({ school_code: schoolCode, term_id: ids.termId, due_at: '2026-12-18' }),
    });
    assert.equal(deadlineSave.status, 200);
    const teacherDeadline = await fetch(base + '/report-submissions/mine/schedule?class_name=' + encodeURIComponent(className) + '&term_id=' + ids.termId, {
      headers: { Authorization: 'Bearer ' + classToken },
    });
    assert.equal(teacherDeadline.status, 200);
    assert.match(String((await teacherDeadline.json() as any).schedule.due_at), /^2026-12-18/);
    const outsiderDeadline = await fetch(base + '/report-submissions/mine/schedule?class_name=' + encodeURIComponent(className) + '&term_id=' + ids.termId, {
      headers: { Authorization: 'Bearer ' + outsiderToken },
    });
    assert.equal(outsiderDeadline.status, 403);
    const pdf = Buffer.from('%PDF-1.4\nSTS teacher report submission test\n%%EOF\n', 'ascii');
    const post = async (token: string, reportScope: string, key: string, bytes = pdf, supersedes?: string, reportYear = year) => {
      const form = new FormData();
      form.set('class_name', className);
      form.set('term_id', String(ids.termId));
      form.set('academic_year', reportYear);
      form.set('report_scope', reportScope);
      form.set('roster_student_count', '1');
      form.set('submission_key', key);
      if (supersedes) form.set('supersedes_submission_id', supersedes);
      form.set('report', new Blob([bytes.toString('ascii')], { type: 'application/pdf' }), 'class-report.pdf');
      return fetch(base + '/report-submissions', {
        method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: form,
      });
    };

    assert.equal((await post(outsiderToken, 'class_teacher', 'outsider-' + suffix)).status, 403);
    assert.equal((await post(pendingToken, 'class_teacher', 'pending-' + suffix)).status, 403,
      'pending teacher assignments cannot submit reports');
    assert.equal((await post(inactiveToken, 'class_teacher', 'inactive-' + suffix)).status, 403,
      'inactive teacher assignments cannot submit reports');
    assert.equal((await post(reviewRequiredToken, 'class_teacher', 'review-required-' + suffix)).status, 403,
      'review_required teacher assignments cannot submit reports');
    assert.equal((await post(mixedToken, 'class_teacher', 'mixed-class-' + suffix)).status, 403,
      'a teacher with both approved roles for the same class cannot submit either scope');
    assert.equal((await post(mixedToken, 'subject_only', 'mixed-subject-' + suffix)).status, 403,
      'report submission requires exactly one approved assignment role for the class');
    assert.equal((await post(classToken, 'subject_only', 'wrong-scope-' + suffix)).status, 403);
    assert.equal((await post(classToken, 'class_teacher', 'invalid-pdf-' + suffix, Buffer.from('not a PDF'))).status, 400);
    assert.equal((await post(classToken, 'class_teacher', 'wrong-year-' + suffix, pdf, undefined, 'WRONG-ACADEMIC-YEAR')).status, 400,
      'submission term and academic year must match');

    const submitted = await post(classToken, 'class_teacher', 'class-report-' + suffix);
    assert.equal(submitted.status, 201);
    const submittedBody = await submitted.json() as any;
    assert.equal(submittedBody.submission.status, 'submitted');
    assert.equal(submittedBody.submission.roster_student_count, 1);
    const submissionId = String(submittedBody.submission.id);

    const duplicate = await post(classToken, 'class_teacher', 'class-report-' + suffix);
    assert.equal(duplicate.status, 200, 'same submission key is idempotent');
    assert.equal((await duplicate.json() as any).submission.id, submissionId);

    // The report was prepared for one active student. A roster addition after preparation
    // must reject the stale PDF with an actionable 409, without weakening the live count check.
    const { rows: addedStudents } = await query(
      'INSERT INTO students(full_name,class_name,school_code,admission_number) VALUES($1,$2,$3,$4) RETURNING id',
      ['Roster Changed Student', className, schoolCode, 'TRSUB-CHANGED-' + suffix],
    );
    const addedStudentId = String(addedStudents[0].id);
    studentIds.push(addedStudentId);
    await query(
      "INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status) VALUES($1,$2,$2,'active')",
      [addedStudentId, className],
    );
    const staleRosterSubmission = await post(classToken, 'class_teacher', 'stale-roster-' + suffix);
    assert.equal(staleRosterSubmission.status, 409);
    assert.match((await staleRosterSubmission.json() as any).error, /Prepare the report again/);
    await query('DELETE FROM report_roster_memberships WHERE student_id=$1', [addedStudentId]);
    await query('DELETE FROM students WHERE id=$1', [addedStudentId]);
    studentIds.pop();

    const teacherHistory = await fetch(base + '/report-submissions/mine', { headers: { Authorization: 'Bearer ' + classToken } });
    assert.equal(teacherHistory.status, 200);
    assert.equal(((await teacherHistory.json() as any).submissions).length, 1);
    assert.equal((await fetch(base + '/report-submissions?school_code=' + schoolCode, {
      headers: { Authorization: 'Bearer ' + classToken },
    })).status, 403);

    const inbox = await fetch(base + '/report-submissions?school_code=' + schoolCode, {
      headers: { Authorization: 'Bearer ' + adminToken },
    });
    assert.equal(inbox.status, 200);
    const inboxRows = (await inbox.json() as any).submissions;
    assert.equal(inboxRows.length, 1);
    assert.equal(inboxRows[0].teacher_name, 'Report Submission class');
    assert.equal(inboxRows[0].status, 'submitted');

    const teacherDownload = await fetch(base + '/report-submissions/' + submissionId + '/file', {
      headers: { Authorization: 'Bearer ' + classToken },
    });
    assert.equal(teacherDownload.status, 403, 'teachers can view report records but cannot download submitted PDFs');

    const download = await fetch(base + '/report-submissions/' + submissionId + '/file', {
      headers: { Authorization: 'Bearer ' + adminToken },
    });
    assert.equal(download.status, 200);
    assert.equal(download.headers.get('content-type'), 'application/pdf');
    assert.equal(download.headers.get('x-content-type-options'), 'nosniff');
    assert.deepEqual(Buffer.from(await download.arrayBuffer()), pdf);
    const missingGlobalSchool = await fetch(base + '/report-submissions/' + submissionId + '/file', {
      headers: { Authorization: 'Bearer ' + globalAdminToken },
    });
    assert.equal(missingGlobalSchool.status, 400, 'global administrators must select a school before downloading');
    const unscopedInbox = await fetch(base + '/report-submissions?school_code=' + schoolCode, {
      headers: { Authorization: 'Bearer ' + unscopedAdminToken },
    });
    assert.equal(unscopedInbox.status, 400, 'an unbound admin without all-schools permission cannot select a tenant');
    const unscopedDownload = await fetch(base + '/report-submissions/' + submissionId + '/file?school_code=' + schoolCode, {
      headers: { Authorization: 'Bearer ' + unscopedAdminToken },
    });
    assert.equal(unscopedDownload.status, 400, 'an unbound admin without all-schools permission cannot download tenant files');
    const globalDownload = await fetch(base + '/report-submissions/' + submissionId + '/file?school_code=' + schoolCode, {
      headers: { Authorization: 'Bearer ' + globalAdminToken, 'x-school-code': schoolCode },
    });
    assert.equal(globalDownload.status, 200, 'global administrators can download within the selected school');
    assert.deepEqual(Buffer.from(await globalDownload.arrayBuffer()), pdf);
    const wrongSchoolDownload = await fetch(base + '/report-submissions/' + submissionId + '/file?school_code=another-school', {
      headers: { Authorization: 'Bearer ' + globalAdminToken, 'x-school-code': schoolCode },
    });
    assert.equal(wrongSchoolDownload.status, 404, 'a selected different school cannot retrieve this PDF');
    const widenedBoundAdminDownload = await fetch(base + '/report-submissions/' + submissionId + '/file?school_code=another-school', {
      headers: { Authorization: 'Bearer ' + adminToken },
    });
    assert.equal(widenedBoundAdminDownload.status, 400, 'a school-bound administrator cannot widen the selected school');

    const unscopedReview = await fetch(base + '/report-submissions/' + submissionId + '/review', {
      method: 'PATCH',
      headers: { Authorization: 'Bearer ' + unscopedAdminToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({ school_code: schoolCode, status: 'accepted', review_note: 'Must not be allowed.' }),
    });
    assert.equal(unscopedReview.status, 400, 'an unbound admin without all-schools permission cannot review tenant submissions');

    const returned = await fetch(base + '/report-submissions/' + submissionId + '/review', {
      method: 'PATCH',
      headers: { Authorization: 'Bearer ' + adminToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({ school_code: schoolCode, status: 'returned', review_note: 'Please correct the class remarks.' }),
    });
    assert.equal(returned.status, 200);
    assert.equal((await returned.json() as any).submission.status, 'returned');
    const outstandingAfterReturn = await fetch(base + '/report-submissions?school_code=' + schoolCode, {
      headers: { Authorization: 'Bearer ' + adminToken },
    });
    assert.equal(((await outstandingAfterReturn.json() as any).submissions).length, 0, 'returned versions do not clutter the outstanding inbox');
    const returnedInbox = await fetch(base + '/report-submissions?school_code=' + schoolCode + '&status=returned', {
      headers: { Authorization: 'Bearer ' + adminToken },
    });
    assert.equal(((await returnedInbox.json() as any).submissions).length, 1);
    const historyAfterReturn = await fetch(base + '/report-submissions/mine', { headers: { Authorization: 'Bearer ' + classToken } });
    assert.equal(((await historyAfterReturn.json() as any).submissions)[0].review_note, 'Please correct the class remarks.');

    const corrected = await post(classToken, 'class_teacher', 'corrected-report-' + suffix, pdf, submissionId);
    assert.equal(corrected.status, 201, 'a returned report can be corrected and resubmitted');
    const correctedBody = await corrected.json() as any;
    assert.equal(correctedBody.submission.supersedes_submission_id, submissionId);
    const correctedInbox = await fetch(base + '/report-submissions?school_code=' + schoolCode, {
      headers: { Authorization: 'Bearer ' + adminToken },
    });
    const correctedRows = (await correctedInbox.json() as any).submissions;
    assert.equal(correctedRows.length, 1);
    assert.equal(correctedRows[0].id, correctedBody.submission.id);
    const historyWithCorrection = await fetch(base + '/report-submissions/mine', { headers: { Authorization: 'Bearer ' + classToken } });
    const historyRows = (await historyWithCorrection.json() as any).submissions;
    assert.equal(historyRows.length, 2);
    assert.equal(historyRows.find((row: any) => row.id === submissionId).superseded_by_submission_id, correctedBody.submission.id);
    assert.equal((await post(classToken, 'class_teacher', 'duplicate-correction-' + suffix, pdf, submissionId)).status, 409,
      'one returned version cannot be corrected twice');

    assert.equal((await post(subjectToken, 'class_teacher', 'subject-wrong-' + suffix)).status, 403);
    const subjectSubmitted = await post(subjectToken, 'subject_only', 'subject-report-' + suffix);
    assert.equal(subjectSubmitted.status, 201, 'subject teachers can submit only their subject-scoped reports');
    const subjectSubmissionId = String((await subjectSubmitted.json() as any).submission.id);
    const accepted = await fetch(base + '/report-submissions/' + subjectSubmissionId + '/review', {
      method: 'PATCH',
      headers: { Authorization: 'Bearer ' + adminToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({ school_code: schoolCode, status: 'accepted', review_note: 'Checked.' }),
    });
    assert.equal(accepted.status, 200);
    assert.equal((await accepted.json() as any).submission.status, 'accepted');

    const largePdf = Buffer.concat([Buffer.from('%PDF-1.7\\n'), Buffer.alloc(8 * 1024 * 1024, 0x20), Buffer.from('\\n%%EOF')]);
    const largeSubmission = await post(classToken, 'class_teacher', 'large-report-' + suffix, largePdf);
    assert.equal(largeSubmission.status, 201, 'large valid PDFs below the configured 12 MB limit are accepted');
    const largeId = String((await largeSubmission.json() as any).submission.id);
    const largeDownload = await fetch(base + '/report-submissions/' + largeId + '/file', { headers: { Authorization: 'Bearer ' + adminToken } });
    assert.equal(largeDownload.status, 200);
    assert.equal(Number(largeDownload.headers.get('content-length')), largePdf.length);
    assert.deepEqual(Buffer.from(await largeDownload.arrayBuffer()), largePdf);
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    await query('DELETE FROM teacher_report_submissions WHERE school_code=$1', [schoolCode]).catch(() => undefined);
    const teacherIds = [ids.classTeacherId, ids.subjectTeacherId, ids.outsiderId, ids.pendingTeacherId, ids.inactiveTeacherId, ids.reviewRequiredTeacherId, ids.mixedTeacherId].filter(Boolean);
    if (teacherIds.length) await query('DELETE FROM teacher_assignments WHERE user_id=ANY($1::uuid[])', [teacherIds]).catch(() => undefined);
    if (studentIds.length) {
      // Roster history is append-only and its student FK is RESTRICT. Keep
      // these isolated test students as soft-deleted tombstones; never delete
      // or rewrite historical membership events to make test cleanup pass.
      await query(
        `UPDATE report_roster_memberships
            SET status='removed', removed_at=COALESCE(removed_at, clock_timestamp()), updated_at=clock_timestamp()
          WHERE student_id=ANY($1::uuid[])`,
        [studentIds],
      ).catch(() => undefined);
      await query(
        'UPDATE students SET deleted_at=COALESCE(deleted_at, clock_timestamp()) WHERE id=ANY($1::uuid[])',
        [studentIds],
      ).catch(() => undefined);
    }
    const userIds = [ids.adminId, ids.globalAdminId, ids.unscopedAdminId, ...teacherIds].filter(Boolean);
    if (userIds.length) await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [userIds]).catch(() => undefined);
    if (ids.termId) await query('DELETE FROM terms WHERE id=$1', [ids.termId]).catch(() => undefined);
    if (ids.subjectId) await query('DELETE FROM subjects WHERE id=$1', [ids.subjectId]).catch(() => undefined);
    if (ids.classId) await query('DELETE FROM classes WHERE id=$1', [ids.classId]).catch(() => undefined);
    await query('DELETE FROM schools WHERE code=$1', [schoolCode]).catch(() => undefined);
  }
});
