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
import { getGrade } from '../backend/src/utils/grades.js';

after(async () => {
  await pool.end();
});

test('teacher report collation is per-student and follows approved class/subject assignments', async () => {
  const suffix = randomUUID();
  const schoolCode = `trc_${suffix.slice(0, 12)}`;
  const foreignSchoolCode = `trf_${suffix.slice(0, 12)}`;
  const year = `T003A06-${suffix.slice(0, 8)}`;
  const classA = 'Primary 4';
  const classB = 'Primary 5';
  const classUnassigned = 'Primary 6';
  const users: Array<{ id: string; username: string; token: string }> = [];
  const studentIds: string[] = [];
  const classIds: number[] = [];
  const subjectIds: number[] = [];
  const packageIds: number[] = [];
  const termIds: number[] = [];
  let server: Server | undefined;

  try {
    await query('INSERT INTO schools(code,name) VALUES($1,$2),($3,$4)', [
      schoolCode, `T003A06 Test School ${suffix}`, foreignSchoolCode, `T003A06 Foreign School ${suffix}`,
    ]);
    const { rows: classes } = await query(
      'INSERT INTO classes(school_code,name) VALUES($1,$2),($1,$3),($1,$4),($5,$2) RETURNING id,school_code,name',
      [schoolCode, classA, classB, classUnassigned, foreignSchoolCode],
    );
    const classId = (school: string, name: string) => Number(classes.find(row => row.school_code === school && row.name === name)?.id);
    classIds.push(...classes.map(row => Number(row.id)));

    const { rows: subjects } = await query(
      'INSERT INTO subjects(school_code,name) VALUES($1,$2),($1,$3) RETURNING id,name',
      [schoolCode, 'Mathematics', 'English Language'],
    );
    const mathId = Number(subjects.find(row => row.name === 'Mathematics')!.id);
    const englishId = Number(subjects.find(row => row.name === 'English Language')!.id);
    subjectIds.push(mathId, englishId);

    // T-007 report totals/rankings are certified only against an ACTIVE curriculum.
    for (const className of [classA, classB]) {
      for (const [subjectName] of [['Mathematics'], ['English Language']] as const) {
        const fingerprint = randomUUID().replaceAll('-', '').padEnd(64, '0');
        const { rows: packages } = await query(
          `INSERT INTO nerdc_curriculum_packages
            (school_code,class_name,subject_name,source_id,source_title,edition,source_url,source_sha256,topic_count,status)
           VALUES($1,$2,$3,$4,'Teacher report collation test curriculum','2026','https://example.test/curriculum',$5,1,'ACTIVE')
           RETURNING id`,
          [schoolCode, className, subjectName, `t003a06-${className}-${subjectName}-${suffix}`, fingerprint],
        );
        packageIds.push(Number(packages[0].id));
      }
    }

    const { rows: terms } = await query(
      `INSERT INTO terms(name,academic_year,school_code,days_opened,is_current)
       VALUES('1st Term',$1,$2,20,TRUE),('1st Term',$1,$3,20,TRUE) RETURNING id,school_code`,
      [year, schoolCode, foreignSchoolCode],
    );
    const termId = Number(terms.find(row => row.school_code === schoolCode)!.id);
    const foreignTermId = Number(terms.find(row => row.school_code === foreignSchoolCode)!.id);
    termIds.push(termId, foreignTermId);

    async function makeTeacher(label: string): Promise<{ id: string; username: string; token: string }> {
      const username = `t003a06-${label}-${suffix}`;
      const { rows } = await query(
        `INSERT INTO users(username,password_hash,role,full_name,school_code,assigned_class,assigned_class_names,is_active,pending_admin_review)
         VALUES($1,'test-hash','teacher',$2,$3,NULL,'{}',TRUE,FALSE) RETURNING id`,
        [username, `T003A06 ${label}`, schoolCode],
      );
      const id = String(rows[0].id);
      const token = signAccess({
        id, username, role: 'teacher', school_code: schoolCode,
        assigned_class: null, assigned_class_names: [], assigned_subject_ids: [],
      });
      const user = { id, username, token };
      users.push(user);
      return user;
    }

    const multiClassTeacher = await makeTeacher('multi-class');
    const mixedRoleTeacher = await makeTeacher('mixed-role');
    const subjectTeacher = await makeTeacher('subject-only');

    // Authority comes exclusively from approved assignments. All three users
    // deliberately have empty legacy class/subject fields and claims.
    for (const name of [classA, classB]) {
      await query(
        `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,status,origin)
         VALUES($1,$2,$3,'class_teacher','approved','admin')`,
        [multiClassTeacher.id, schoolCode, classId(schoolCode, name)],
      );
    }
    await query(
      `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,status,origin)
       VALUES($1,$2,$3,'class_teacher','approved','admin')`,
      [mixedRoleTeacher.id, schoolCode, classId(schoolCode, classA)],
    );
    await query(
      `INSERT INTO teacher_assignments(user_id,school_code,class_id,subject_id,role,status,origin)
       VALUES($1,$2,$3,$4,'subject_teacher','approved','admin')`,
      [mixedRoleTeacher.id, schoolCode, classId(schoolCode, classB), englishId],
    );
    await query(
      `INSERT INTO teacher_assignments(user_id,school_code,class_id,subject_id,role,status,origin)
       VALUES($1,$2,$3,$4,'subject_teacher','approved','admin')`,
      [subjectTeacher.id, schoolCode, classId(schoolCode, classA), mathId],
    );

    async function makeStudent(label: string, className: string, school = schoolCode): Promise<string> {
      const admission = `T003A06-${label}-${suffix}`;
      const { rows } = await query(
        `INSERT INTO students(full_name,class_name,school_code,admission_number)
         VALUES($1,$2,$3,$4) RETURNING id`,
        [`T003A06 ${label}`, className, school, admission],
      );
      const id = String(rows[0].id);
      studentIds.push(id);
      await query(
        `INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status)
         VALUES($1,$2,$2,'active')`,
        [id, className],
      );
      return id;
    }

    const studentA1 = await makeStudent('A1', classA);
    const studentA2 = await makeStudent('A2', classA);
    const studentB1 = await makeStudent('B1', classB);
    const studentUnassigned = await makeStudent('unassigned', classUnassigned);
    const foreignStudent = await makeStudent('foreign', classA, foreignSchoolCode);

    async function saveMarks(studentId: string, className: string, math: number, english: number) {
      await query(
        `INSERT INTO scores(student_id,subject_id,term_id,ca1,ca2,exam,grade,teacher_remark,entered_by,class_name)
         VALUES($1,$2,$3,$4,5,10,$5,$6,$7,$8),($1,$9,$3,$10,5,10,$11,$12,$7,$8)`,
        [studentId, mathId, termId, math, getGrade(math + 15), `Math remark ${studentId}`, multiClassTeacher.id, className,
          englishId, english, getGrade(english + 15), `English remark ${studentId}`],
      );
    }
    await saveMarks(studentA1, classA, 10, 20);
    await saveMarks(studentA2, classA, 15, 25);
    await saveMarks(studentB1, classB, 30, 35);
    await saveMarks(studentUnassigned, classUnassigned, 40, 45);
    await query(
      `INSERT INTO scores(student_id,subject_id,term_id,ca1,ca2,exam,grade,teacher_remark,entered_by,class_name)
       VALUES($1,$2,$3,5,5,10,'C','Foreign remark',$4,$5)`,
      [foreignStudent, mathId, foreignTermId, multiClassTeacher.id, classA],
    );

    await query(
      'INSERT INTO attendance(student_id,term_id,days_present) VALUES($1,$2,15),($3,$2,12),($4,$2,13)',
      [studentA1, termId, studentA2, studentB1],
    );
    await query(
      `INSERT INTO class_records(student_id,term_id,class_teacher_remark)
       VALUES($1,$2,'Class remark A1'),($3,$2,'Class remark A2'),($4,$2,'Class remark B1')`,
      [studentA1, termId, studentA2, studentB1],
    );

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
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/scores`;
    const report = async (studentId: string, actor: { token: string }) => {
      const response = await fetch(`${baseUrl}/report/${studentId}?term_id=${termId}`, {
        headers: { Authorization: `Bearer ${actor.token}` },
      });
      return { status: response.status, body: await response.json() as any };
    };
    const sessionReport = async (studentId: string, actor: { token: string }) => {
      const response = await fetch(`${baseUrl}/session-report/${studentId}?academic_year=${encodeURIComponent(year)}`, {
        headers: { Authorization: `Bearer ${actor.token}` },
      });
      return { status: response.status, body: await response.json() as any };
    };

    const classTeacherA1 = await report(studentA1, multiClassTeacher);
    assert.equal(classTeacherA1.status, 200);
    assert.equal(classTeacherA1.body.report_scope, 'class_teacher');
    assert.deepEqual(classTeacherA1.body.scores.map((row: any) => Number(row.subject_id)).sort(), [mathId, englishId].sort());
    assert.equal(classTeacherA1.body.attendance.days_present, 15);
    assert.equal(classTeacherA1.body.class_record.class_teacher_remark, 'Class remark A1');
    assert.ok(classTeacherA1.body.scores.some((row: any) => row.teacher_remark === `Math remark ${studentA1}`),
      "the report includes the correct student's subject-teacher remark");
    assert.equal(classTeacherA1.body.summary.total_score, 60);
    assert.equal(classTeacherA1.body.summary.average, 30);
    assert.ok(classTeacherA1.body.scores.every((row: any) => row.student_id === studentA1));
    assert.ok(classTeacherA1.body.scores.every((row: any) => row.grade === getGrade(Number(row.total))),
      'each displayed subject grade matches the stored total under the existing school grading scale');

    const classTeacherA2 = await report(studentA2, multiClassTeacher);
    assert.equal(classTeacherA2.status, 200);
    assert.equal(classTeacherA2.body.attendance.days_present, 12);
    assert.equal(classTeacherA2.body.class_record.class_teacher_remark, 'Class remark A2');
    assert.ok(classTeacherA2.body.scores.every((row: any) => row.student_id === studentA2));
    assert.ok(classTeacherA2.body.scores.every((row: any) => !row.teacher_remark.includes(studentA1)));

    const subjectReport = await report(studentA1, subjectTeacher);
    assert.equal(subjectReport.status, 200);
    assert.equal(subjectReport.body.report_scope, 'subject_only');
    assert.deepEqual(subjectReport.body.scores.map((row: any) => Number(row.subject_id)), [mathId]);
    assert.equal(subjectReport.body.scores[0].teacher_remark, `Math remark ${studentA1}`);
    assert.equal(subjectReport.body.attendance.days_present, null);
    assert.equal(subjectReport.body.attendance.days_opened, 20, 'shared term metadata must not be used by mobile to infer class-teacher scope');
    assert.deepEqual(subjectReport.body.class_record, {});
    assert.equal(subjectReport.body.summary.overall_position, null);
    assert.equal(subjectReport.body.summary.class_size, null);

    const mixedClassTeacherReport = await report(studentA1, mixedRoleTeacher);
    assert.equal(mixedClassTeacherReport.status, 200);
    assert.equal(mixedClassTeacherReport.body.report_scope, 'class_teacher');
    assert.equal(mixedClassTeacherReport.body.scores.length, 2);
    assert.equal(mixedClassTeacherReport.body.attendance.days_present, 15);
    const mixedSubjectReport = await report(studentB1, mixedRoleTeacher);
    assert.equal(mixedSubjectReport.status, 200);
    assert.equal(mixedSubjectReport.body.report_scope, 'subject_only');
    assert.deepEqual(mixedSubjectReport.body.scores.map((row: any) => Number(row.subject_id)), [englishId]);
    assert.equal(mixedSubjectReport.body.attendance.days_present, null);
    assert.deepEqual(mixedSubjectReport.body.class_record, {});

    const classTeacherSession = await sessionReport(studentA1, multiClassTeacher);
    assert.equal(classTeacherSession.status, 200);
    assert.equal(classTeacherSession.body.report_scope, 'class_teacher');
    assert.equal(classTeacherSession.body.attendance.days_opened, 20);
    const subjectTeacherSession = await sessionReport(studentA1, subjectTeacher);
    assert.equal(subjectTeacherSession.status, 200);
    assert.equal(subjectTeacherSession.body.report_scope, 'subject_only');
    assert.equal(subjectTeacherSession.body.attendance.days_opened, null);

    const multiClassB = await report(studentB1, multiClassTeacher);
    assert.equal(multiClassB.status, 200, 'a class teacher can read every class in their approved assignment set');
    assert.equal(multiClassB.body.attendance.days_present, 13);
    assert.deepEqual(multiClassB.body.scores.map((row: any) => Number(row.subject_id)).sort(), [mathId, englishId].sort());

    assert.equal((await report(studentUnassigned, multiClassTeacher)).status, 404, 'an unassigned class remains inaccessible');
    assert.equal((await report(studentB1, subjectTeacher)).status, 404, 'a subject teacher cannot read a different class');
    assert.equal((await report(foreignStudent, multiClassTeacher)).status, 404, 'another school remains invisible');
  } finally {
    if (server) {
      server.closeAllConnections();
      await new Promise<void>(resolve => server!.close(() => resolve()));
    }
    if (studentIds.length) {
      await query('DELETE FROM scores WHERE student_id=ANY($1::uuid[])', [studentIds]).catch(() => undefined);
      await query('DELETE FROM attendance WHERE student_id=ANY($1::uuid[])', [studentIds]).catch(() => undefined);
      await query('DELETE FROM class_records WHERE student_id=ANY($1::uuid[])', [studentIds]).catch(() => undefined);
      await query('DELETE FROM report_roster_membership_events WHERE student_id=ANY($1::uuid[])', [studentIds]).catch(() => undefined);
      await query('DELETE FROM report_roster_memberships WHERE student_id=ANY($1::uuid[])', [studentIds]).catch(() => undefined);
      await query('DELETE FROM students WHERE id=ANY($1::uuid[])', [studentIds]).catch(() => undefined);
    }
    if (users.length) await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [users.map(user => user.id)]).catch(() => undefined);
    if (termIds.length) await query('DELETE FROM terms WHERE id=ANY($1::int[])', [termIds]).catch(() => undefined);
    if (packageIds.length) await query('DELETE FROM nerdc_curriculum_packages WHERE id=ANY($1::int[])', [packageIds]).catch(() => undefined);
    if (subjectIds.length) await query('DELETE FROM subjects WHERE id=ANY($1::int[])', [subjectIds]).catch(() => undefined);
    if (classIds.length) await query('DELETE FROM classes WHERE id=ANY($1::int[])', [classIds]).catch(() => undefined);
    await query('DELETE FROM schools WHERE code=ANY($1::text[])', [[schoolCode, foreignSchoolCode]]).catch(() => undefined);
  }
});
