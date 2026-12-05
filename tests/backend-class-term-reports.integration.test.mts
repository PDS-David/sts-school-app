// CI validation only: verify sanitized consolidated report persistence on current master.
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

after(async () => { await pool.end(); });

test('class-term report generation is administrator-controlled, checks active students, and is idempotent', async () => {
  const suffix = randomUUID();
  const schoolCode = 'ctr_' + suffix.slice(0, 10);
  const className = 'Class Term ' + suffix;
  const year = 'CTR-' + suffix.slice(0, 8);
  const username = 'ctr-admin-' + suffix;
  let adminId = '';
  let classId = 0;
  let subjectId = 0;
  let termId = 0;
  let packageId = 0;
  const studentIds: string[] = [];
  let server: Server | undefined;
  try {
    await query('INSERT INTO schools(code,name) VALUES($1,$2)', [schoolCode, 'Class Term Report Test ' + suffix]);
    const { rows: classes } = await query('INSERT INTO classes(school_code,name) VALUES($1,$2) RETURNING id', [schoolCode, className]);
    classId = Number(classes[0].id);
    const { rows: subjects } = await query('INSERT INTO subjects(school_code,name) VALUES($1,$2) RETURNING id', [schoolCode, 'Mathematics']);
    subjectId = Number(subjects[0].id);
    const { rows: terms } = await query(
      "INSERT INTO terms(name,academic_year,school_code,days_opened) VALUES('1st Term',$1,$2,20) RETURNING id",
      [year, schoolCode],
    );
    termId = Number(terms[0].id);
    const fingerprint = randomUUID().replaceAll('-', '').padEnd(64, '0');
    const { rows: packages } = await query(
      "INSERT INTO nerdc_curriculum_packages(school_code,class_name,subject_name,source_id,source_title,edition,source_url,source_sha256,topic_count,status) VALUES($1,$2,'Mathematics',$3,'Class term report test','2026','https://example.test/ctr',$4,1,'ACTIVE') RETURNING id",
      [schoolCode, className, 'ctr-' + suffix, fingerprint],
    );
    packageId = Number(packages[0].id);

    for (const label of ['Partial', 'NoRecord']) {
      const { rows } = await query(
        'INSERT INTO students(full_name,class_name,school_code,admission_number) VALUES($1,$2,$3,$4) RETURNING id',
        [label + ' Student', className, schoolCode, 'CTR-' + label + '-' + suffix],
      );
      const studentId = String(rows[0].id);
      studentIds.push(studentId);
      await query(
        "INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status) VALUES($1,$2,$2,'active')",
        [studentId, className],
      );
    }

    // Zero is an entered mark. This partial record must block generation;
    // the student with no assessment record is not treated as outstanding.
    await query(
      'INSERT INTO scores(student_id,subject_id,term_id,ca1) VALUES($1,$2,$3,0)',
      [studentIds[0], subjectId, termId],
    );
    const { rows: users } = await query(
      "INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review) VALUES($1,'test-hash','admin','CTR Admin',$2,TRUE,FALSE) RETURNING id",
      [username, schoolCode],
    );
    adminId = String(users[0].id);
    const token = signAccess({
      id: adminId, username, role: 'admin', school_code: schoolCode,
      assigned_class: null, assigned_subject_ids: [],
    });

    const app = express();
    app.use(express.json({ limit: '5mb' }));
    app.use('/admin', adminRouter);
    app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) =>
      res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' }));
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve, reject) => {
      server!.once('listening', resolve);
      server!.once('error', reject);
    });
    const baseUrl = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
    const call = (method: string, path: string, body?: Record<string, unknown>) => fetch(baseUrl + path, {
      method,
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const queryParams = '?school_code=' + schoolCode + '&class_name=' + encodeURIComponent(className) + '&term_id=' + termId;
    const html = '<!doctype html><html><body><h1>Consolidated class report</h1></body></html>';

    await query(
      'INSERT INTO attendance(student_id,term_id,days_present,version) VALUES($1,$3,0,1),($2,$3,0,1)',
      [studentIds[0], studentIds[1], termId],
    );

    const defaultSetting = await call('GET', '/admin/class-term-report-settings?school_code=' + schoolCode);
    assert.equal(defaultSetting.status, 200);
    assert.equal((await defaultSetting.json() as any).auto_generate, false);

    const disabledAttempt = await call('POST', '/admin/class-term-reports/generate', {
      school_code: schoolCode, class_name: className, term_id: termId, report_html: html,
    });
    assert.equal(disabledAttempt.status, 409, 'the administrator setting must gate automatic generation');

    const enabled = await call('PUT', '/admin/class-term-report-settings', { school_code: schoolCode, auto_generate: true });
    assert.equal(enabled.status, 200);

    await query('DELETE FROM attendance WHERE student_id=$1 AND term_id=$2', [studentIds[1], termId]);
    const missingAttendance = await call('GET', '/admin/class-term-report-completeness' + queryParams);
    const missingAttendanceBody = await missingAttendance.json() as any;
    assert.equal(missingAttendanceBody.summary.attendance_required, true);
    assert.equal(missingAttendanceBody.summary.attendance_incomplete_students, 1);
    assert.equal(missingAttendanceBody.summary.incomplete_students, 2, 'partial marks and missing required attendance both make the class incomplete');
    assert.equal(missingAttendanceBody.students.find((item: any) => item.student_id === studentIds[1]).attendance_missing, true);
    assert.equal(missingAttendanceBody.students.find((item: any) => item.student_id === studentIds[1]).incomplete_subject_count, 0);
    const attendanceBlocked = await call('POST', '/admin/class-term-reports/generate', {
      school_code: schoolCode, class_name: className, term_id: termId, report_html: html,
    });
    assert.equal(attendanceBlocked.status, 409, 'missing required attendance blocks the consolidated report');

    await query('INSERT INTO attendance(student_id,term_id,days_present,version) VALUES($1,$2,0,1)', [studentIds[1], termId]);
    const incomplete = await call('GET', '/admin/class-term-report-completeness' + queryParams);
    assert.equal(incomplete.status, 200);
    const incompleteBody = await incomplete.json() as any;
    assert.equal(incompleteBody.summary.student_count, 2);
    assert.equal(incompleteBody.summary.incomplete_students, 1);
    assert.equal(incompleteBody.summary.complete_students, 1);
    assert.equal(incompleteBody.summary.attendance_incomplete_students, 0);
    assert.equal(incompleteBody.students.find((item: any) => item.student_id === studentIds[1]).is_complete, true);

    const blocked = await call('POST', '/admin/class-term-reports/generate', {
      school_code: schoolCode, class_name: className, term_id: termId, report_html: html,
    });
    assert.equal(blocked.status, 409, 'one partial entered assessment blocks the consolidated report');

    await query('UPDATE scores SET ca2=0,exam=0 WHERE student_id=$1 AND subject_id=$2 AND term_id=$3', [studentIds[0], subjectId, termId]);
    const complete = await call('GET', '/admin/class-term-report-completeness' + queryParams);
    const completeBody = await complete.json() as any;
    assert.equal(completeBody.summary.is_complete, true);
    assert.equal(completeBody.summary.student_count, 2);

    const created = await call('POST', '/admin/class-term-reports/generate', {
      school_code: schoolCode, class_name: className, term_id: termId, report_html: html,
    });
    assert.equal(created.status, 201);
    const createdBody = await created.json() as any;
    assert.equal(createdBody.created, true);
    assert.equal(createdBody.document.roster_student_count, 2);

    const duplicate = await call('POST', '/admin/class-term-reports/generate', {
      school_code: schoolCode, class_name: className, term_id: termId, report_html: html + '<p>duplicate</p>',
    });
    assert.equal(duplicate.status, 200);
    const duplicateBody = await duplicate.json() as any;
    assert.equal(duplicateBody.created, false);
    assert.equal(duplicateBody.document.id, createdBody.document.id);

    const detail = await call('GET', '/admin/class-term-reports/' + createdBody.document.id + '?school_code=' + schoolCode);
    assert.equal(detail.status, 200);
    const detailBody = await detail.json() as any;
    assert.equal(detailBody.document.report_html, html.replace(/^<!doctype html>/i, ''),
      'the saved report omits the doctype after the HTML sanitizer allowlists the document structure');
    const { rows: count } = await query(
      'SELECT count(*)::int AS n FROM class_term_report_documents WHERE school_code=$1 AND class_name=$2 AND term_id=$3',
      [schoolCode, className, termId],
    );
    assert.equal(count[0].n, 1);
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    if (adminId) await query('DELETE FROM users WHERE id=$1', [adminId]);
    await query('DELETE FROM class_term_report_documents WHERE school_code=$1', [schoolCode]);
    await query('DELETE FROM class_term_report_settings WHERE school_code=$1', [schoolCode]);
    if (studentIds.length) {
      await query('DELETE FROM attendance WHERE student_id=ANY($1::uuid[])', [studentIds]);
      await query('DELETE FROM scores WHERE student_id=ANY($1::uuid[])', [studentIds]);
      await query('DELETE FROM report_roster_memberships WHERE student_id=ANY($1::uuid[])', [studentIds]);
      await query('DELETE FROM students WHERE id=ANY($1::uuid[])', [studentIds]);
    }
    if (packageId) await query('DELETE FROM nerdc_curriculum_packages WHERE id=$1', [packageId]);
    if (termId) await query('DELETE FROM terms WHERE id=$1', [termId]);
    if (classId) await query('DELETE FROM classes WHERE id=$1', [classId]);
    if (subjectId) await query('DELETE FROM subjects WHERE id=$1', [subjectId]);
    await query('DELETE FROM schools WHERE code=$1', [schoolCode]);
  }
});
