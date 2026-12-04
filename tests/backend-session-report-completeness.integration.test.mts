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
import { getStudentTermCompleteness } from '../backend/src/services/reportCompleteness.js';

after(async () => {
  await pool.end();
});

test('session report completeness includes subjects with no marks in any term', async () => {
  const suffix = randomUUID();
  const schoolCode = `session_${suffix.slice(0, 12)}`;
  const academicYear = `QA-${suffix.slice(0, 8)}`;
  const username = `session-teacher-${suffix}`;
  const admission = `SESSION-${suffix}`;
  let userId: string | undefined;
  let subjectTeacherId: string | undefined;
  let studentId: string | undefined;
  let missingTermStudentId: string | undefined;
  const missingTermIds: number[] = [];
  const termIds: number[] = [];
  const subjectIds: number[] = [];
  let server: Server | undefined;

  try {
    await query(
      'INSERT INTO schools(code,name) VALUES($1,$2)',
      [schoolCode, `Session Report Test School ${suffix}`],
    );
    await query(
      'INSERT INTO classes(school_code,name) VALUES($1,$2)',
      [schoolCode, 'Primary 1'],
    );
    const { rows: users } = await query(
      `INSERT INTO users(username,password_hash,role,full_name,school_code,assigned_class,is_active,pending_admin_review)
       VALUES($1,'test-hash','teacher','Session Report Teacher',$2,'Primary 1',TRUE,FALSE)
       RETURNING id`,
      [username, schoolCode],
    );
    userId = String(users[0].id);
    const { rows: subjectTeacherRows } = await query(
      `INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review)
       VALUES($1,'test-hash','teacher','Subject Scope Teacher',$2,TRUE,FALSE) RETURNING id`,
      [`session-subject-teacher-${suffix}`, schoolCode],
    );
    subjectTeacherId = String(subjectTeacherRows[0].id);
    // T-003A-02: score-route authority comes only from an approved teacher_assignments row.
    await query(
      `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,status,origin)
       SELECT $1,$2,c.id,'class_teacher','approved','admin' FROM classes c WHERE c.school_code=$2 AND c.name='Primary 1'`,
      [userId, schoolCode],
    );
    const token = signAccess({
      id: userId,
      username,
      role: 'teacher',
      school_code: schoolCode,
      assigned_class: 'Primary 1',
      assigned_subject_ids: [],
    });

    for (const name of ['1st Term', '2nd Term', '3rd Term']) {
      const { rows } = await query(
        `INSERT INTO terms(name,academic_year,school_code,days_opened)
         VALUES($1,$2,$3,20) RETURNING id`,
        [name, academicYear, schoolCode],
      );
      termIds.push(Number(rows[0].id));
    }
    for (const name of ['English Language', 'Mathematics']) {
      const { rows } = await query(
        'INSERT INTO subjects(school_code,name) VALUES($1,$2) RETURNING id',
        [schoolCode, name],
      );
      subjectIds.push(Number(rows[0].id));
    }
    for (const [index, name] of ['English Language', 'Mathematics'].entries()) {
      const hash = randomUUID().replaceAll('-', '').padEnd(64, '0').slice(0, 64);
      await query(
        `INSERT INTO nerdc_curriculum_packages
          (school_code,class_name,subject_name,source_id,source_title,edition,source_url,source_sha256,topic_count,status)
         VALUES($1,'Primary 1',$2,$3,'Session test curriculum','2026','https://example.test/curriculum',$4,1,'ACTIVE')`,
        [schoolCode, name, `session-${index}-${suffix}`, hash],
      );
    }
    const { rows: students } = await query(
      `INSERT INTO students(full_name,class_name,school_code,admission_number)
       VALUES($1,'Primary 1',$2,$3) RETURNING id`,
      [`Session Report Student ${suffix}`, schoolCode, admission],
    );
    studentId = String(students[0].id);
    await query(
      `INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status)
       VALUES($1,'Primary 1','Primary 1','active')`,
      [studentId],
    );

    await query(
      `INSERT INTO teacher_assignments(user_id,school_code,class_id,subject_id,role,status,origin)
       SELECT $1,$2,c.id,$3,'subject_teacher','approved','admin' FROM classes c WHERE c.school_code=$2 AND c.name='Primary 1'`,
      [subjectTeacherId, schoolCode, subjectIds[0]],
    );
    const serviceScope = await getStudentTermCompleteness({
      schoolCode, termIds: [termIds[0]], className: 'Primary 1', onlyEnteredAssessments: true,
      access: { role: 'teacher', userId: subjectTeacherId! },
    });
    assert.equal(serviceScope.length, 1);
    assert.deepEqual(serviceScope[0].subjects, [],
      'curriculum subjects with no teacher-entered values are not required assessments');
    assert.equal(serviceScope[0].is_complete, true,
      'zero entered assessments do not block the term completeness gate');
    const attemptedClassEscape = await getStudentTermCompleteness({
      schoolCode, termIds: [termIds[0]], className: 'Primary 2',
      access: { role: 'teacher', userId },
    });
    assert.deepEqual(attemptedClassEscape, [], 'teacher-supplied class names cannot widen approved class scope');
    const attemptedSchoolEscape = await getStudentTermCompleteness({
      schoolCode: `${schoolCode}_other`, termIds: [termIds[0]],
      access: { role: 'teacher', userId: subjectTeacherId! },
    });
    assert.deepEqual(attemptedSchoolEscape, [], 'teacher grants from one school cannot be reused against another school');

    // English is complete in every term; Mathematics is absent in two terms and partial in one.
    for (const termId of termIds) {
      await query(
        `INSERT INTO scores(student_id,subject_id,term_id,ca1,ca2,exam,grade,entered_by)
         VALUES($1,$2,$3,10,10,50,'A',$4)`,
        [studentId, subjectIds[0], termId, userId],
      );
    }
    await query(
      `INSERT INTO scores(student_id,subject_id,term_id,ca1,ca2,exam,grade,entered_by)
       VALUES($1,$2,$3,0,NULL,NULL,NULL,$4)`,
      [studentId, subjectIds[1], termIds[1], userId],
    );

    const enteredScope = await getStudentTermCompleteness({
      schoolCode, termIds: [termIds[1]], className: 'Primary 1', onlyEnteredAssessments: true,
      access: { role: 'teacher', userId: subjectTeacherId! },
    });
    assert.deepEqual(enteredScope[0].subjects.map(subject => subject.subject_id), [subjectIds[0]],
      'subject teachers see only entered assessments inside their approved subject grant');
    const classScope = await getStudentTermCompleteness({
      schoolCode, termIds: [termIds[1]], className: 'Primary 1', onlyEnteredAssessments: true,
      access: { role: 'teacher', userId },
    });
    assert.deepEqual(classScope[0].subjects.map(subject => [subject.subject_name, subject.status]),
      [['English Language', 'complete'], ['Mathematics', 'partial']],
      'explicit zero starts a required assessment, while all-unentered subjects are excluded');

    const app = express();
    app.use(express.json());
    app.use('/scores', scoresRouter);
    app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' });
    });
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve, reject) => {
      server!.once('listening', resolve);
      server!.once('error', reject);
    });
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/scores/session-report/${studentId}`;
    const getReport = () => fetch(`${baseUrl}?academic_year=${encodeURIComponent(academicYear)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    const incompleteResponse = await getReport();
    assert.equal(incompleteResponse.status, 200);
    const incomplete = await incompleteResponse.json() as {
      terms_present: number;
      is_complete_session: boolean;
      session_status: string;
      missing_term_count: number;
      term_completeness: Array<{ expected_subject_count: number; completed_subject_count: number; incomplete_subject_count: number; status: string }>;
      assessment_completeness: { expected_assessments: number; completed_assessments: number; incomplete_assessments: number; missing_term_assessments: number };
      subjects: Array<{ subject_name: string; terms_recorded: number; session_total: number | null }>;
      summary: { subject_count: number; expected_subject_count: number; grand_total: number | null; grand_average: number | null };
      attendance: { days_present: number | null; terms_recorded: number; terms_expected: number };
    };
    assert.equal(incomplete.terms_present, 3);
    assert.equal(incomplete.missing_term_count, 0);
    assert.equal(incomplete.session_status, 'incomplete_assessments');
    assert.deepEqual(incomplete.term_completeness.map(t => [t.expected_subject_count, t.completed_subject_count, t.incomplete_subject_count, t.status]),
      [[2,1,1,'incomplete'],[2,1,1,'incomplete'],[2,1,1,'incomplete']]);
    assert.deepEqual(incomplete.assessment_completeness, {
      expected_assessments: 6, completed_assessments: 3,
      incomplete_assessments: 3, missing_term_assessments: 0,
      expected_subject_count: 2, complete_subject_count: 1, incomplete_subject_count: 1,
      status: 'incomplete_assessments',
    });
    assert.equal(incomplete.is_complete_session, false,
      'a subject with no scores must prevent the session from being marked complete');
    assert.equal(incomplete.subjects.length, 2,
      'the session report must show every expected school subject, including unmarked subjects');
    const missingMath = incomplete.subjects.find(subject => subject.subject_name === 'Mathematics');
    assert.equal(missingMath?.terms_recorded, 0);
    assert.equal(missingMath?.term_scores[1].status, 'partial');
    assert.deepEqual(missingMath?.term_scores[1].missing_components, ['ca2', 'exam']);
    assert.equal(missingMath?.session_total, null);
    assert.equal(incomplete.summary.subject_count, 1);
    assert.equal(incomplete.summary.expected_subject_count, 2);
    assert.equal(incomplete.summary.grand_total, 210, 'session grand total reflects only the marked subject');
    assert.equal(incomplete.summary.grand_average, 70);
    assert.equal(incomplete.attendance.days_present, null, 'unentered attendance must not be reported as zero days present');
    assert.equal(incomplete.attendance.terms_recorded, 0);
    assert.equal(incomplete.attendance.terms_expected, 3);

    for (const termId of termIds) {
      await query(
        `INSERT INTO scores(student_id,subject_id,term_id,ca1,ca2,exam,grade,entered_by)
         VALUES($1,$2,$3,10,10,50,'A',$4)
         ON CONFLICT(student_id,subject_id,term_id)
         DO UPDATE SET ca1=EXCLUDED.ca1,ca2=EXCLUDED.ca2,exam=EXCLUDED.exam,grade=EXCLUDED.grade`,
        [studentId, subjectIds[1], termId, userId],
      );
    }
    const completeResponse = await getReport();
    assert.equal(completeResponse.status, 200);
    const complete = await completeResponse.json() as { is_complete_session: boolean; summary: { subject_count: number; expected_subject_count: number; complete_subject_count: number; incomplete_subject_count: number } };
    assert.equal(complete.is_complete_session, true);
    assert.equal(complete.summary.subject_count, 2);
    assert.equal(complete.summary.expected_subject_count, 2);
    assert.equal(complete.summary.complete_subject_count, 2);
    assert.equal(complete.summary.incomplete_subject_count, 0);

    // A session with only two terms is missing terms, even when every assessment in those
    // available terms is complete; this must not be conflated with partial marks.
    const missingYear = `QA-MISSING-${suffix.slice(0, 6)}`;
    for (const name of ['1st Term', '2nd Term']) {
      const { rows } = await query(
        `INSERT INTO terms(name,academic_year,school_code,days_opened) VALUES($1,$2,$3,20) RETURNING id`,
        [name, missingYear, schoolCode],
      );
      missingTermIds.push(Number(rows[0].id));
    }
    const { rows: secondStudent } = await query(
      `INSERT INTO students(full_name,class_name,school_code,admission_number)
       VALUES($1,'Primary 1',$2,$3) RETURNING id`,
      [`Missing term student ${suffix}`, schoolCode, `MISSING-${suffix}`],
    );
    missingTermStudentId = String(secondStudent[0].id);
    await query(
      `INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status)
       VALUES($1,'Primary 1','Primary 1','active')`,
      [missingTermStudentId],
    );
    for (const termId of missingTermIds) for (const subjectId of subjectIds) {
      await query(
        `INSERT INTO scores(student_id,subject_id,term_id,ca1,ca2,exam,grade,entered_by)
         VALUES($1,$2,$3,10,10,50,'A',$4)`,
        [missingTermStudentId, subjectId, termId, userId],
      );
    }
    const missingTermResponse = await fetch(
      `http://127.0.0.1:${(server.address() as AddressInfo).port}/scores/session-report/${missingTermStudentId}?academic_year=${encodeURIComponent(missingYear)}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    assert.equal(missingTermResponse.status, 200);
    const missingTermReport = await missingTermResponse.json() as any;
    assert.equal(missingTermReport.is_complete_session, false);
    assert.equal(missingTermReport.session_status, 'missing_terms');
    assert.equal(missingTermReport.missing_term_count, 1);
    assert.equal(missingTermReport.assessment_completeness.incomplete_assessments, 0);
    assert.equal(missingTermReport.assessment_completeness.missing_term_assessments, 2);
  } finally {
    if (server) {
      server.closeAllConnections();
      await new Promise<void>(resolve => server!.close(() => resolve()));
    }
    const cleanupStudents = [studentId, missingTermStudentId].filter(Boolean);
    if (cleanupStudents.length) {
      await query('DELETE FROM scores WHERE student_id=ANY($1::uuid[])', [cleanupStudents]);
      await query('DELETE FROM report_roster_membership_events WHERE student_id=ANY($1::uuid[])', [cleanupStudents]);
      await query('DELETE FROM report_roster_memberships WHERE student_id=ANY($1::uuid[])', [cleanupStudents]);
      await query('DELETE FROM students WHERE id=ANY($1::uuid[])', [cleanupStudents]);
    }
    const cleanupUsers = [userId, subjectTeacherId].filter(Boolean);
    if (cleanupUsers.length) await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [cleanupUsers]);
    if (missingTermIds.length) await query('DELETE FROM terms WHERE id=ANY($1::int[])', [missingTermIds]);
    if (termIds.length) await query('DELETE FROM terms WHERE id=ANY($1::int[])', [termIds]);
    if (subjectIds.length) await query('DELETE FROM subjects WHERE id=ANY($1::int[])', [subjectIds]);
    await query('DELETE FROM classes WHERE school_code=$1', [schoolCode]);
    await query('DELETE FROM schools WHERE code=$1', [schoolCode]);
  }
});
