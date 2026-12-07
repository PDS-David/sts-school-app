// Teacher remarks workflow regression tests (subject-teacher and class-teacher remarks).
// Authority comes ONLY from approved teacher_assignments (PR #1143 central service). Requires DATABASE_URL.
import 'express-async-errors';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import attendanceRouter from '../backend/src/routes/attendance.js';
import scoresRouter from '../backend/src/routes/scores.js';
import { signAccess } from '../backend/src/utils/jwt.js';
import { approveClassTeacher, removeFixtureClasses } from './helpers/approvedTeacherAssignments.mjs';

after(async () => { await pool.end(); });

type Actor = { id: string; token: string };

async function createUser(label: string, role: 'teacher' | 'admin' | 'student' | 'parent', schoolCode: string | null, assignedClass: string | null = null): Promise<Actor> {
  const username = `rmk-${label}-${randomUUID()}`;
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,assigned_class,is_active,pending_admin_review)
     VALUES($1,'test-hash',$2,$3,$4,$5,TRUE,FALSE) RETURNING id`,
    [username, role, `RMK ${label}`, schoolCode, assignedClass],
  );
  const id = String(rows[0].id);
  return {
    id,
    token: signAccess({
      id, username, role, school_code: schoolCode, assigned_class: assignedClass,
      assigned_class_names: assignedClass ? [assignedClass] : [], assigned_subject_ids: [],
    }),
  };
}

async function startServer(): Promise<{ server: Server; origin: string }> {
  const app = express();
  app.use(express.json());
  app.use('/attendance', attendanceRouter);
  app.use('/scores', scoresRouter);
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' });
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  return { server, origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

test('class-teacher remark: approved class teacher only, correct student/term association, isolation, report display', async () => {
  const s = randomUUID().slice(0, 8);
  const classA = `RMK A ${s}`;
  const classB = `RMK B ${s}`;
  const year = `RMK/${s}`;
  const classTeacher = await createUser('ct', 'teacher', 'primary', classA);
  const otherClassTeacher = await createUser('ct-b', 'teacher', 'primary', classB);
  const subjectOnly = await createUser('subj', 'teacher', 'primary', classA);
  const legacyOnly = await createUser('legacy', 'teacher', 'primary', classA);
  const admin = await createUser('admin', 'admin', null);
  const studentA = await createUser('stu-a', 'student', 'primary');
  const studentA2 = await createUser('stu-a2', 'student', 'primary');
  const parentA = await createUser('par-a', 'parent', 'primary');
  const parentOther = await createUser('par-x', 'parent', 'primary');
  const studentIds: string[] = [];
  const classIds: number[] = [];
  const termIds: number[] = [];
  const subjectIds: number[] = [];
  let server: Server | undefined;
  try {
    await approveClassTeacher(classTeacher.id, 'primary', [classA]);
    await approveClassTeacher(otherClassTeacher.id, 'primary', [classB]);
    const { rows: cA } = await query('SELECT id FROM classes WHERE school_code=$1 AND name=$2', ['primary', classA]);
    const { rows: sub } = await query('INSERT INTO subjects(name,code,school_code) VALUES($1,$2,$3) RETURNING id', [`RMK Subj ${s}`, `RMK-${s}`, 'primary']);
    subjectIds.push(Number(sub[0].id));
    await query(
      `INSERT INTO teacher_assignments(user_id,school_code,class_id,subject_id,role,status,origin)
       VALUES($1,'primary',$2,$3,'subject_teacher','approved','admin')`,
      [subjectOnly.id, cA[0].id, subjectIds[0]],
    );
    const { rows: t1 } = await query(`INSERT INTO terms(name,academic_year,school_code,days_opened) VALUES('1st Term',$1,'primary',30) RETURNING id`, [year]);
    const { rows: t2 } = await query(`INSERT INTO terms(name,academic_year,school_code,days_opened) VALUES('2nd Term',$1,'primary',30) RETURNING id`, [year]);
    const { rows: tSec } = await query(`INSERT INTO terms(name,academic_year,school_code,days_opened) VALUES('1st Term',$1,'secondary',30) RETURNING id`, [year]);
    termIds.push(Number(t1[0].id), Number(t2[0].id), Number(tSec[0].id));
    const [term1, term2, secondaryTerm] = termIds;

    const mk = async (name: string, cls: string, user: string | null, school = 'primary') => {
      const { rows } = await query(
        'INSERT INTO students(full_name,class_name,school_code,admission_number,user_id) VALUES($1,$2,$3,$4,$5) RETURNING id',
        [name, cls, school, `RMK-${name}-${s}`, user],
      );
      await query(`INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status) VALUES($1,$2,$2,'active')`, [rows[0].id, cls]);
      const { rows: currentTerms } = await query(
        'SELECT academic_year FROM terms WHERE school_code=$1 AND is_current=TRUE ORDER BY id DESC LIMIT 1',
        [school],
      );
      const progressionYear = String(currentTerms[0]?.academic_year ?? '(no current term)');
      await query(
        `INSERT INTO report_roster_membership_events(student_id,event_type,to_class_name,details)
         VALUES($1,'retained',$2,jsonb_build_object('academic_year',$3::text,'decision','retain','actor_role','teacher'))`,
        [rows[0].id, cls, progressionYear],
      );
      studentIds.push(String(rows[0].id));
      return String(rows[0].id);
    };
    const idA = await mk('A', classA, studentA.id);
    const idA2 = await mk('A2', classA, studentA2.id);
    const idB = await mk('B', classB, null);
    await query('INSERT INTO parent_wards(parent_id,student_id) VALUES($1,$2)', [parentA.id, idA]);

    const started = await startServer();
    server = started.server;
    const call = (method: string, path: string, token: string, body?: unknown) => fetch(`${started.origin}${path}`, {
      method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const putRemark = (token: string, student_id: string, term_id: number, extra: Record<string, unknown> = { class_teacher_remark: 'Diligent and polite.' }) =>
      call('PUT', '/attendance/class-records', token, { student_id, term_id, ...extra });
    const getRecord = (token: string, student_id: string, term_id: number) => call('GET', `/attendance/class-records/${student_id}/${term_id}`, token);

    // Entry + save by the approved class teacher.
    assert.equal((await putRemark(classTeacher.token, idA, term1)).status, 200);
    // Retrieval returns it for the right student and term only.
    const mine = await (await getRecord(classTeacher.token, idA, term1)).json() as { class_record: { class_teacher_remark: string } | null };
    assert.equal(mine.class_record?.class_teacher_remark, 'Diligent and polite.');
    const otherTerm = await (await getRecord(classTeacher.token, idA, term2)).json() as { class_record: unknown };
    assert.equal(otherTerm.class_record, null, 'a remark saved for term 1 is not returned for term 2');
    const otherStudent = await (await getRecord(classTeacher.token, idA2, term1)).json() as { class_record: unknown };
    assert.equal(otherStudent.class_record, null, 'a remark saved for student A is not returned for student A2');

    // Editing replaces the remark; clearing with an empty string clears it.
    assert.equal((await putRemark(classTeacher.token, idA, term1, { class_teacher_remark: 'Edited remark.' })).status, 200);
    assert.equal(((await (await getRecord(classTeacher.token, idA, term1)).json()) as any).class_record.class_teacher_remark, 'Edited remark.');
    assert.equal((await putRemark(admin.token, idA, term1, { admin_remark: 'Principal note.' })).status, 200);
    assert.equal((await putRemark(classTeacher.token, idA, term1, { class_teacher_remark: '' })).status, 200);
    const cleared = ((await (await getRecord(classTeacher.token, idA, term1)).json()) as any).class_record;
    assert.equal(cleared.class_teacher_remark, '', 'an empty string clears the class-teacher remark');
    assert.equal(cleared.admin_remark, 'Principal note.', 'a class-teacher save never alters the principal remark');
    assert.equal((await putRemark(classTeacher.token, idA, term1, { class_teacher_remark: 'Final remark.' })).status, 200);

    // Class-wide listing is scoped to the class and term.
    const list = await (await call('GET', `/attendance/class-records?class_name=${encodeURIComponent(classA)}&term_id=${term1}`, classTeacher.token)).json() as { class_records: Array<{ student_id: string }> };
    assert.deepEqual(list.class_records.map(r => r.student_id), [idA]);

    // Permissions: only an approved class teacher of the exact class.
    assert.equal((await putRemark(classTeacher.token, idA, term1, { class_teacher_remark: 'x', admin_remark: 'y' })).status, 403, 'teachers cannot write the principal remark');
    assert.equal((await putRemark(classTeacher.token, idB, term1)).status, 403, 'class teacher cannot write another class');
    assert.equal((await putRemark(otherClassTeacher.token, idA, term1)).status, 403, 'other-class class teacher cannot write this class');
    assert.equal((await putRemark(subjectOnly.token, idA, term1)).status, 403, 'subject-only teacher cannot write class remarks');
    assert.equal((await putRemark(legacyOnly.token, idA, term1)).status, 403, 'legacy assigned_class grants nothing');
    assert.equal((await putRemark(classTeacher.token, idA, secondaryTerm)).status, 400, 'a term from another school is refused');
    assert.equal((await putRemark(studentA.token, idA, term1)).status, 403, 'students cannot write remarks');
    assert.equal((await putRemark(parentA.token, idA, term1)).status, 403, 'parents cannot write remarks');
    assert.equal((await getRecord(subjectOnly.token, idA, term1)).status, 404, 'subject-only teacher cannot read class remarks');
    assert.equal((await getRecord(otherClassTeacher.token, idA, term1)).status, 404, 'other-class teacher cannot read class remarks');
    assert.equal((await getRecord(legacyOnly.token, idA, term1)).status, 404, 'legacy-only teacher cannot read class remarks');
    assert.equal((await call('GET', `/attendance/class-records?class_name=${encodeURIComponent(classA)}&term_id=${term1}`, otherClassTeacher.token)).status, 403);

    // Student and parent isolation.
    assert.equal((await getRecord(studentA.token, idA, term1)).status, 200, 'student reads own remark');
    assert.equal((await getRecord(studentA.token, idA2, term1)).status, 403, 'student cannot read a classmate remark');
    assert.equal((await getRecord(parentA.token, idA, term1)).status, 200, 'parent reads ward remark');
    assert.equal((await getRecord(parentA.token, idA2, term1)).status, 403, 'parent cannot read a non-ward remark');
    assert.equal((await getRecord(parentOther.token, idA, term1)).status, 403, 'unlinked parent cannot read the remark');
    assert.equal((await call('GET', `/attendance/class-records?class_name=${encodeURIComponent(classA)}&term_id=${term1}`, studentA.token)).status, 403, 'students cannot list class records');

    // Display in the student report: right remark for the right term; subject-only teacher gets none.
    const report = async (token: string, student: string, term: number) => (await call('GET', `/scores/report/${student}?term_id=${term}`, token));
    const own = await (await report(studentA.token, idA, term1)).json() as { class_record: { class_teacher_remark?: string } };
    assert.equal(own.class_record.class_teacher_remark, 'Final remark.');
    const ownT2 = await (await report(studentA.token, idA, term2)).json() as { class_record: Record<string, unknown> };
    assert.deepEqual(ownT2.class_record, {}, 'term 2 report carries no term 1 remark');
    const ctReport = await (await report(classTeacher.token, idA, term1)).json() as { class_record: { class_teacher_remark?: string } };
    assert.equal(ctReport.class_record.class_teacher_remark, 'Final remark.');
    const subjReport = await (await report(subjectOnly.token, idA, term1)).json() as { class_record: Record<string, unknown> };
    assert.deepEqual(subjReport.class_record, {}, 'subject-only teacher receives no class-level remark');
    assert.equal((await report(studentA.token, idA2, term1)).status, 403, 'student cannot open a classmate report');

    // Class lock blocks the teacher but not the administrator.
    await query(`INSERT INTO class_locks(school_code,class_name,term_id,locked_by) VALUES('primary',$1,$2,$3)`, [classA, term1, classTeacher.id]);
    assert.equal((await putRemark(classTeacher.token, idA, term1, { class_teacher_remark: 'locked' })).status, 403);
    assert.equal((await putRemark(admin.token, idA, term1, { class_teacher_remark: 'admin override' })).status, 200);
  } finally {
    if (server) { server.closeAllConnections(); await new Promise<void>(r => server!.close(() => r())); }
    if (termIds.length) await query('DELETE FROM class_locks WHERE term_id=ANY($1::int[])', [termIds]).catch(() => undefined);
    if (studentIds.length) {
      // Retain immutable progression events and their student anchors; soft-delete fixtures.
      await query('DELETE FROM class_records WHERE student_id=ANY($1::uuid[])', [studentIds]).catch(() => undefined);
      await query('DELETE FROM parent_wards WHERE student_id=ANY($1::uuid[])', [studentIds]).catch(() => undefined);
      await query('DELETE FROM report_roster_memberships WHERE student_id=ANY($1::uuid[])', [studentIds]).catch(() => undefined);
      await query('UPDATE students SET deleted_at=COALESCE(deleted_at,now()), user_id=NULL WHERE id=ANY($1::uuid[])', [studentIds]).catch(() => undefined);
    }
    if (termIds.length) await query('DELETE FROM terms WHERE id=ANY($1::int[])', [termIds]).catch(() => undefined);
    await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[classTeacher, otherClassTeacher, subjectOnly, legacyOnly, admin, studentA, studentA2, parentA, parentOther].map(u => u.id)]).catch(() => undefined);
    if (subjectIds.length) await query('DELETE FROM subjects WHERE id=ANY($1::int[])', [subjectIds]).catch(() => undefined);
    await removeFixtureClasses();
    void classIds;
  }
});

test('subject remark (PUT /scores/remarks): exact approved subject/class only, never touches marks, correct association and isolation', async () => {
  const s = randomUUID().slice(0, 8);
  const classA = `RMKS A ${s}`;
  const classB = `RMKS B ${s}`;
  const year = `RMKS/${s}`;
  const subjectTeacher = await createUser('subj', 'teacher', 'primary', null);
  const mathsAndOther = await createUser('subj2', 'teacher', 'primary', null);
  const classTeacher = await createUser('ct', 'teacher', 'primary', classA);
  const wrongClassSubject = await createUser('subj-b', 'teacher', 'primary', null);
  const pending = await createUser('pending', 'teacher', 'primary', null);
  const legacyOnly = await createUser('legacy', 'teacher', 'primary', classA);
  const otherSchoolTeacher = await createUser('sec', 'teacher', 'secondary', null);
  const admin = await createUser('admin', 'admin', null);
  const studentUser = await createUser('stu', 'student', 'primary');
  const otherStudentUser = await createUser('stu2', 'student', 'primary');
  const parent = await createUser('par', 'parent', 'primary');
  const studentIds: string[] = [];
  const termIds: number[] = [];
  const subjectIds: number[] = [];
  const classIds: number[] = [];
  let server: Server | undefined;
  try {
    await approveClassTeacher(classTeacher.id, 'primary', [classA]);
    const { rows: cA } = await query('SELECT id FROM classes WHERE school_code=$1 AND name=$2', ['primary', classA]);
    const { rows: cBRows } = await query('INSERT INTO classes(school_code,name) VALUES($1,$2) RETURNING id', ['primary', classB]);
    classIds.push(Number(cBRows[0].id));
    const addSubject = async (name: string, school = 'primary') => {
      const { rows } = await query('INSERT INTO subjects(name,code,school_code) VALUES($1,$2,$3) RETURNING id', [`${name} ${s}`, `${name.slice(0, 3)}-${s}`, school]);
      subjectIds.push(Number(rows[0].id));
      return Number(rows[0].id);
    };
    const maths = await addSubject('RMKS Maths');
    const english = await addSubject('RMKS English');
    const secondarySubject = await addSubject('RMKS SecSubj', 'secondary');
    const assign = (userId: string, classId: number, subjectId: number, status = 'approved') => query(
      `INSERT INTO teacher_assignments(user_id,school_code,class_id,subject_id,role,status,origin)
       VALUES($1,'primary',$2,$3,'subject_teacher',$4,'admin')`, [userId, classId, subjectId, status]);
    await assign(subjectTeacher.id, Number(cA[0].id), maths);
    await assign(mathsAndOther.id, Number(cA[0].id), english);
    await assign(wrongClassSubject.id, Number(cBRows[0].id), maths);
    await assign(pending.id, Number(cA[0].id), maths, 'pending');

    const { rows: t1 } = await query(`INSERT INTO terms(name,academic_year,school_code,days_opened) VALUES('1st Term',$1,'primary',30) RETURNING id`, [year]);
    const { rows: t2 } = await query(`INSERT INTO terms(name,academic_year,school_code,days_opened) VALUES('2nd Term',$1,'primary',30) RETURNING id`, [year]);
    const { rows: tSec } = await query(`INSERT INTO terms(name,academic_year,school_code,days_opened) VALUES('1st Term',$1,'secondary',30) RETURNING id`, [year]);
    termIds.push(Number(t1[0].id), Number(t2[0].id), Number(tSec[0].id));
    const [term1, term2, secondaryTerm] = termIds;

    const mk = async (name: string, cls: string, user: string | null) => {
      const { rows } = await query(
        'INSERT INTO students(full_name,class_name,school_code,admission_number,user_id) VALUES($1,$2,$3,$4,$5) RETURNING id',
        [name, cls, 'primary', `RMKS-${name}-${s}`, user],
      );
      await query(`INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status) VALUES($1,$2,$2,'active')`, [rows[0].id, cls]);
      const { rows: currentTerms } = await query(
        'SELECT academic_year FROM terms WHERE school_code=$1 AND is_current=TRUE ORDER BY id DESC LIMIT 1',
        ['primary'],
      );
      const progressionYear = String(currentTerms[0]?.academic_year ?? '(no current term)');
      await query(
        `INSERT INTO report_roster_membership_events(student_id,event_type,to_class_name,details)
         VALUES($1,'retained',$2,jsonb_build_object('academic_year',$3::text,'decision','retain','actor_role','teacher'))`,
        [rows[0].id, cls, progressionYear],
      );
      studentIds.push(String(rows[0].id));
      return String(rows[0].id);
    };
    const idA = await mk('A', classA, studentUser.id);
    const idA2 = await mk('A2', classA, otherStudentUser.id);
    const idB = await mk('B', classB, null);
    await query('INSERT INTO parent_wards(parent_id,student_id) VALUES($1,$2)', [parent.id, idA]);

    // Marks exist for A (maths + english, term 1) and B (maths). Student A2 has no marks.
    const mark = (student: string, subject: number, term: number, cls: string) => query(
      `INSERT INTO scores(student_id,subject_id,term_id,ca1,ca2,exam,grade,teacher_remark,entered_by,class_name)
       VALUES($1,$2,$3,10,12,40,'B','original',$4,$5)`, [student, subject, term, admin.id, cls]);
    await mark(idA, maths, term1, classA);
    await mark(idA, english, term1, classA);
    await mark(idB, maths, term1, classB);

    const started = await startServer();
    server = started.server;
    const call = (method: string, path: string, token: string, body?: unknown) => fetch(`${started.origin}${path}`, {
      method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const put = (token: string, student_id: string, subject_id: number, term_id: number, teacher_remark = 'Good progress in algebra.') =>
      call('PUT', '/scores/remarks', token, { student_id, subject_id, term_id, teacher_remark });
    const getRemarks = (token: string, className: string, subject_id: number, term_id: number) =>
      call('GET', `/scores/remarks?class_name=${encodeURIComponent(className)}&subject_id=${subject_id}&term_id=${term_id}`, token);
    const row = async (student: string, subject: number, term: number) => (await query(
      'SELECT ca1,ca2,exam,total,grade,teacher_remark,entered_by FROM scores WHERE student_id=$1 AND subject_id=$2 AND term_id=$3', [student, subject, term])).rows[0];

    // Entry/save by the approved subject teacher; marks and author are untouched.
    const before = await row(idA, maths, term1);
    assert.equal((await put(subjectTeacher.token, idA, maths, term1)).status, 200);
    const after1 = await row(idA, maths, term1);
    assert.equal(after1.teacher_remark, 'Good progress in algebra.');
    assert.deepEqual({ ...after1, teacher_remark: null }, { ...before, teacher_remark: null }, 'marks, grade and author are unchanged by a remark edit');

    // Edit and clear.
    assert.equal((await put(subjectTeacher.token, idA, maths, term1, 'Edited remark.')).status, 200);
    assert.equal((await row(idA, maths, term1)).teacher_remark, 'Edited remark.');
    assert.equal((await put(subjectTeacher.token, idA, maths, term1, '   ')).status, 200);
    assert.equal((await row(idA, maths, term1)).teacher_remark, null, 'a blank remark clears it');
    assert.equal((await put(subjectTeacher.token, idA, maths, term1, 'Final maths remark.')).status, 200);
    assert.equal((await call('PUT', '/scores/remarks', subjectTeacher.token, { student_id: idA, subject_id: maths, term_id: term1, teacher_remark: 'x'.repeat(3001) })).status, 400, 'over-long remarks are refused');

    // Association: only the addressed (student, subject, term) row changed.
    assert.equal((await row(idA, english, term1)).teacher_remark, 'original', 'another subject for the same student is untouched');
    assert.equal((await row(idB, maths, term1)).teacher_remark, 'original', 'another student is untouched');

    // Retrieval for the subject teacher (own subject only) and display in student/parent reports.
    const listed = await (await call('GET', `/scores?term_id=${term1}&class_name=${encodeURIComponent(classA)}`, subjectTeacher.token)).json() as { scores: Array<{ subject_id: number; teacher_remark: string | null }> };
    assert.deepEqual(listed.scores.map(r => [r.subject_id, r.teacher_remark]), [[maths, 'Final maths remark.']], 'subject teacher sees only own subject remark');
    const studentReport = await (await call('GET', `/scores/report/${idA}?term_id=${term1}`, studentUser.token)).json() as { scores: Array<{ subject_id: number; teacher_remark: string | null }> };
    const remarks = Object.fromEntries(studentReport.scores.map(r => [r.subject_id, r.teacher_remark]));
    assert.equal(remarks[maths], 'Final maths remark.');
    assert.equal(remarks[english], 'original');
    const parentReport = await (await call('GET', `/scores/report/${idA}?term_id=${term1}`, parent.token)).json() as { scores: Array<{ subject_id: number; teacher_remark: string | null }> };
    assert.equal(parentReport.scores.find(r => r.subject_id === maths)?.teacher_remark, 'Final maths remark.');
    const subjReport = await (await call('GET', `/scores/report/${idA}?term_id=${term1}`, subjectTeacher.token)).json() as { scores: Array<{ subject_id: number }> };
    assert.deepEqual(subjReport.scores.map(r => r.subject_id), [maths], 'subject-teacher report exposes only the approved subject');
    assert.equal((await call('GET', `/scores/report/${idA}?term_id=${term2}`, studentUser.token)).status, 200);
    const t2Report = await (await call('GET', `/scores/report/${idA}?term_id=${term2}`, studentUser.token)).json() as {
      scores: Array<{ id: number | null; teacher_remark: string | null; ca1: number | null; ca2: number | null; exam: number | null }>;
    };
    assert.ok(t2Report.scores.length > 0, 'term 2 still lists the approved reporting subjects even before marks are entered');
    assert.ok(t2Report.scores.every(row => row.id === null && row.ca1 === null && row.ca2 === null && row.exam === null),
      'term 2 expected-subject placeholders contain no invented marks');
    assert.ok(t2Report.scores.every(row => row.teacher_remark === null),
      'a term 1 remark never appears in the term 2 report');
    assert.equal((await call('GET', `/scores/report/${idA}?term_id=${term1}`, otherStudentUser.token)).status, 403, 'a classmate cannot open the report');

    // Permissions.
    assert.equal((await put(subjectTeacher.token, idA, english, term1)).status, 403, 'subject teacher cannot remark an unassigned subject');
    assert.equal((await put(mathsAndOther.token, idA, maths, term1)).status, 403, 'a teacher of another subject cannot remark maths');
    assert.equal((await put(subjectTeacher.token, idB, maths, term1)).status, 403, 'subject teacher cannot remark a student in another class');
    assert.equal((await put(wrongClassSubject.token, idA, maths, term1)).status, 403, 'a maths grant in another class does not cover this class');
    assert.equal((await put(pending.token, idA, maths, term1)).status, 403, 'pending assignments grant nothing');
    assert.equal((await put(legacyOnly.token, idA, maths, term1)).status, 403, 'legacy assigned_class grants nothing');
    assert.equal((await put(otherSchoolTeacher.token, idA, maths, term1)).status, 403, 'teachers of another school are refused');
    assert.equal((await put(studentUser.token, idA, maths, term1)).status, 403, 'students cannot write subject remarks');
    assert.equal((await put(parent.token, idA, maths, term1)).status, 403, 'parents cannot write subject remarks');
    assert.equal((await put(classTeacher.token, idA, english, term1, 'Class teacher remark on English.')).status, 200, 'the approved class teacher may remark any subject in the class');
    assert.equal((await row(idA, english, term1)).teacher_remark, 'Class teacher remark on English.');

    // Cross-school / missing references.
    assert.equal((await put(admin.token, idA, secondarySubject, term1)).status, 400, 'a subject from another school is refused');
    assert.equal((await put(admin.token, idA, maths, secondaryTerm)).status, 400, 'a term from another school is refused');
    assert.equal((await put(subjectTeacher.token, idA2, maths, term1)).status, 404, 'no mark recorded: 404');
    assert.equal((await put(subjectTeacher.token, idA, maths, term2)).status, 404, 'no mark in that term: 404');
    const { rows: created } = await query('SELECT 1 FROM scores WHERE student_id=ANY($1::uuid[]) AND (student_id=$2 OR term_id=$3) AND teacher_remark IS NOT NULL AND ca1=0 AND ca2=0 AND exam=0', [studentIds, idA2, term2]);
    assert.equal(created.length, 0, 'a remark never creates a score row');

    // Historical association: after promotion the remark follows the row class, not the new class.
    await query(`UPDATE report_roster_memberships SET class_name=$2 WHERE student_id=$1`, [idA, classB]);
    assert.equal((await put(subjectTeacher.token, idA, maths, term1, 'Late correction.')).status, 200, 'authority follows the class recorded on the term row');
    assert.equal((await put(wrongClassSubject.token, idA, maths, term1)).status, 403, 'the new class subject teacher cannot edit a past-class term row');
    const historicalRows = await (await getRemarks(subjectTeacher.token, classA, maths, term1)).json() as { scores: Array<{ student_id: string; teacher_remark: string | null }> };
    assert.deepEqual(historicalRows.scores.map(row => [row.student_id, row.teacher_remark]), [[idA, 'Late correction.']],
      'the original class teacher can retrieve the historical remark row after promotion');
    const newClassRows = await (await getRemarks(wrongClassSubject.token, classB, maths, term1)).json() as { scores: Array<{ student_id: string }> };
    assert.deepEqual(newClassRows.scores.map(row => row.student_id), [idB], 'the new class teacher sees only the genuine class B row, not the promoted class A student');
    await query(`UPDATE report_roster_memberships SET class_name=$2 WHERE student_id=$1`, [idA, classA]);

    // Class lock blocks teachers, not the administrator.
    await query(`INSERT INTO class_locks(school_code,class_name,term_id,locked_by) VALUES('primary',$1,$2,$3)`, [classA, term1, classTeacher.id]);
    assert.equal((await put(subjectTeacher.token, idA, maths, term1, 'locked')).status, 403);
    assert.equal((await put(classTeacher.token, idA, maths, term1, 'locked')).status, 403);
    assert.equal((await put(admin.token, idA, maths, term1, 'admin override')).status, 200);
    assert.equal((await row(idA, maths, term1)).teacher_remark, 'admin override');
  } finally {
    if (server) { server.closeAllConnections(); await new Promise<void>(r => server!.close(() => r())); }
    if (termIds.length) await query('DELETE FROM class_locks WHERE term_id=ANY($1::int[])', [termIds]).catch(() => undefined);
    if (studentIds.length) {
      // Retain immutable progression events and their student anchors; soft-delete fixtures.
      await query('DELETE FROM scores WHERE student_id=ANY($1::uuid[])', [studentIds]).catch(() => undefined);
      await query('DELETE FROM parent_wards WHERE student_id=ANY($1::uuid[])', [studentIds]).catch(() => undefined);
      await query('DELETE FROM report_roster_memberships WHERE student_id=ANY($1::uuid[])', [studentIds]).catch(() => undefined);
      await query('UPDATE students SET deleted_at=COALESCE(deleted_at,now()), user_id=NULL WHERE id=ANY($1::uuid[])', [studentIds]).catch(() => undefined);
    }
    if (termIds.length) await query('DELETE FROM terms WHERE id=ANY($1::int[])', [termIds]).catch(() => undefined);
    await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[subjectTeacher, mathsAndOther, classTeacher, wrongClassSubject, pending, legacyOnly, otherSchoolTeacher, admin, studentUser, otherStudentUser, parent].map(u => u.id)]).catch(() => undefined);
    if (subjectIds.length) await query('DELETE FROM subjects WHERE id=ANY($1::int[])', [subjectIds]).catch(() => undefined);
    if (classIds.length) await query('DELETE FROM classes WHERE id=ANY($1::int[])', [classIds]).catch(() => undefined);
    await removeFixtureClasses();
  }
});
