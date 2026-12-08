import 'express-async-errors';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import scoresRouter from '../backend/src/routes/scores.js';
import academicRouter from '../backend/src/routes/academic.js';
import { signAccess } from '../backend/src/utils/jwt.js';

after(async () => {
  await pool.end();
});

async function createUser(
  label: string,
  role: 'admin' | 'teacher' | 'student',
  schoolCode: string | null,
  assignedClass: string | null = null,
  assignedClassNames: string[] = [],
) {
  const username = `bsec20-${label}-${randomUUID()}`;
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,assigned_class,assigned_class_names,is_active,pending_admin_review)
     VALUES($1,'test-hash',$2,$3,$4,$5,$6::text[],TRUE,FALSE) RETURNING id`,
    [username, role, `BSEC20 ${label}`, schoolCode, assignedClass, assignedClassNames],
  );
  const id = String(rows[0].id);
  return {
    id,
    token: signAccess({
      id,
      username,
      role,
      school_code: schoolCode,
      assigned_class: assignedClass,
      assigned_class_names: assignedClassNames,
      assigned_subject_ids: [],
    }),
  };
}

async function startServer(): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  app.use(express.json());
  app.use('/scores', scoresRouter);
  app.use('/academic', academicRouter);
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' });
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const port = (server.address() as AddressInfo).port;
  return { server, baseUrl: `http://127.0.0.1:${port}/scores` };
}

test('score writes enforce subject ownership and bulk upserts roll back atomically', async () => {
  const suffix = randomUUID();
  const year = `BSEC20/${suffix.slice(0, 8)}`;
  const subjectTeacher = await createUser('subject-teacher', 'teacher', 'primary');
  const classTeacher = await createUser('class-teacher', 'teacher', 'primary', 'Primary 4');
  const multiClassTeacher = await createUser('multi-class-teacher', 'teacher', 'primary', 'Primary 6', ['Primary 5']);
  const admin = await createUser('admin', 'admin', null);
  const studentUser = await createUser('student', 'student', 'primary');
  const subjectIds: number[] = [];
  const termIds: number[] = [];
  const previousCurrentTermIds: number[] = [];
  const studentIds: string[] = [];
  const rollbackIds: string[] = [];
  let subjectGateStudentId = '';
  let server: Server | undefined;
  let triggerCreated = false;

  try {
    for (const [school, label] of [['primary', 'Subject A'], ['primary', 'Subject B'], ['secondary', 'Subject C']] as const) {
      const { rows } = await query(
        'INSERT INTO subjects(school_code,name,code) VALUES($1,$2,$3) RETURNING id',
        [school, `BSEC20 ${label} ${suffix}`, `B20-${label.replaceAll(' ', '')}-${suffix.slice(0, 6)}`],
      );
      subjectIds.push(Number(rows[0].id));
    }

    // Reporting subject availability must not depend on any NERDC lesson package.
    // The class teacher's explicit selections and the subject teacher's approved
    // allocations below are the only reporting-subject sources.

    for (const school of ['primary', 'secondary']) {
      const { rows } = await query(
        `INSERT INTO terms(name,academic_year,school_code) VALUES('1st Term',$1,$2) RETURNING id`,
        [year, school],
      );
      termIds.push(Number(rows[0].id));
    }

    await query("UPDATE users SET assigned_class_names=ARRAY['Primary 4','Primary 5']::text[] WHERE id=$1", [subjectTeacher.id]);
    await query('INSERT INTO teacher_subjects(user_id,subject_id) VALUES($1,$2),($1,$3)', [subjectTeacher.id, subjectIds[0], subjectIds[1]]);
    await query(
      `INSERT INTO teacher_class_subjects(user_id,class_id,subject_id)
       SELECT $1,c.id,v.subject_id FROM classes c
       JOIN (VALUES ('Primary 4',$2::int),('Primary 5',$3::int)) AS v(class_name,subject_id)
         ON v.class_name=c.name
       WHERE c.school_code='primary'`,
      [subjectTeacher.id, subjectIds[0], subjectIds[1]],
    );

    // T-003A-02: teacher authority for score routes comes only from approved teacher_assignments.
    // The legacy rows above are kept (other routes still read them) and mirrored here.
    const approve = (userId: string, className: string, role: 'class_teacher' | 'subject_teacher', subjectId: number | null = null) => query(
      `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin)
       SELECT $1,'primary',c.id,$3,$4,'approved','admin' FROM classes c WHERE c.school_code='primary' AND c.name=$2`,
      [userId, className, role, subjectId],
    );
    await approve(subjectTeacher.id, 'Primary 4', 'subject_teacher', subjectIds[0]);
    await approve(subjectTeacher.id, 'Primary 5', 'subject_teacher', subjectIds[1]);
    await approve(classTeacher.id, 'Primary 4', 'class_teacher');
    await approve(multiClassTeacher.id, 'Primary 5', 'class_teacher');
    await approve(multiClassTeacher.id, 'Primary 6', 'class_teacher');

    // Simulate the class teacher selecting the applicable school subjects.
    // The subject-teacher assignments remain independent and exact-class scoped.
    await query(
      `INSERT INTO teacher_class_subject_overrides
         (school_code,class_id,subject_id,is_active,created_by,updated_by)
       SELECT 'primary',c.id,v.subject_id,TRUE,$1,$1
         FROM classes c
         JOIN (VALUES ('Primary 4',$2::int),('Primary 4',$3::int),('Primary 5',$3::int)) AS v(class_name,subject_id)
           ON v.class_name=c.name
        WHERE c.school_code='primary'`,
      [classTeacher.id, subjectIds[0], subjectIds[1]],
    );

    const studentRows = await Promise.all([
      query(
        `INSERT INTO students(full_name,class_name,school_code,admission_number,user_id)
         VALUES('BSEC20 Primary Four','Primary 4','primary',$1,$2) RETURNING id`,
        [`BSEC20-P4-${suffix}`, studentUser.id],
      ),
      query(
        `INSERT INTO students(full_name,class_name,school_code,admission_number)
         VALUES('BSEC20 Primary Five','Primary 5','primary',$1) RETURNING id`,
        [`BSEC20-P5-${suffix}`],
      ),
      query(
        `INSERT INTO students(full_name,class_name,school_code,admission_number)
         VALUES('BSEC20 Secondary Four','Primary 4','secondary',$1) RETURNING id`,
        [`BSEC20-S4-${suffix}`],
      ),
      query(
        `INSERT INTO students(full_name,class_name,school_code,admission_number)
         VALUES('BSEC20 Rollback One','Primary 5','primary',$1) RETURNING id`,
        [`BSEC20-R1-${suffix}`],
      ),
      query(
        `INSERT INTO students(full_name,class_name,school_code,admission_number)
         VALUES('BSEC20 Rollback Two','Primary 5','primary',$1) RETURNING id`,
        [`BSEC20-R2-${suffix}`],
      ),
      query(
        `INSERT INTO students(full_name,class_name,school_code,admission_number)
         VALUES('BSEC20 Progression Gated','Primary 4','primary',$1) RETURNING id`,
        [`BSEC20-GATED-${suffix}`],
      ),
    ]);
    studentIds.push(...studentRows.slice(0, 3).map(result => String(result.rows[0].id)));
    rollbackIds.push(...studentRows.slice(3, 5).map(result => String(result.rows[0].id)));
    subjectGateStudentId = String(studentRows[5].rows[0].id);

    for (const [index, className] of ['Primary 4', 'Primary 5', 'Primary 4'].entries()) {
      await query(
        `INSERT INTO report_roster_memberships
           (student_id,class_name,source_class_name,status)
         VALUES($1,$2,$2,'active')`,
        [studentIds[index], className],
      );
    }
    for (const studentId of rollbackIds) {
      await query(
        `INSERT INTO report_roster_memberships
           (student_id,class_name,source_class_name,status)
         VALUES($1,'Primary 5','Primary 5','active')`,
        [studentId],
      );
    }
    await query(
      `INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status)
       VALUES($1,'Primary 4','Primary 4','active')`,
      [subjectGateStudentId],
    );

    // Retain explicit progression history for the after-progression regression below; a separate
    // student fixture remains deliberately progression-free for the pre-progression write proof.
    const { rows: currentYearRows } = await query(
      'SELECT id FROM terms WHERE school_code=$1 AND is_current=TRUE ORDER BY id DESC',
      ['primary'],
    );
    previousCurrentTermIds.push(...currentYearRows.map((row: any) => Number(row.id)));
    await query('UPDATE terms SET is_current=FALSE WHERE school_code=$1 AND is_current=TRUE', ['primary']);
    await query('UPDATE terms SET is_current=TRUE WHERE id=$1', [termIds[0]]);
    const progressionAcademicYear = year;
    await query(
      `INSERT INTO report_roster_membership_events(student_id,event_type,to_class_name,details)
       VALUES
         ($1,'retained','Primary 4',jsonb_build_object('academic_year',$3::text,'decision','retain','actor_role','teacher')),
         ($2,'retained','Primary 5',jsonb_build_object('academic_year',$3::text,'decision','retain','actor_role','teacher'))`,
      [studentIds[0], studentIds[1], progressionAcademicYear],
    );

    const { rows: onlineOnlyRows } = await query(
      `INSERT INTO students(full_name,class_name,school_code,admission_number)
       VALUES('BSEC20 Online Only Learner','Primary 4','primary',$1) RETURNING id`,
      [`BSEC20-ONLINE-${suffix}`],
    );
    const onlineOnlyStudentId = String(onlineOnlyRows[0].id);

    const started = await startServer();
    server = started.server;
    const headers = (token: string) => ({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    });
    const post = (path: string, body: unknown, token: string) => fetch(
      `${started.baseUrl}${path}`,
      { method: 'POST', headers: headers(token), body: JSON.stringify(body) },
    );
    const get = (path: string, token: string) => fetch(
      `${started.baseUrl}${path}`,
      { method: 'GET', headers: headers(token) },
    );
    const score = (studentId: string, subjectId: number, termId: number) => ({
      student_id: studentId, subject_id: subjectId, term_id: termId, ca1: 10, ca2: 10, exam: 30,
    });
    const partialScore = (studentId: string, subjectId: number, termId: number) => ({
      student_id: studentId, subject_id: subjectId, term_id: termId, ca1: 0, ca2: null, exam: null,
    });

    const academicBase = started.baseUrl.replace('/scores','/academic');
    const p4Subjects = await fetch(`${academicBase}/subjects?class_name=Primary%204`, {
      headers: headers(subjectTeacher.token),
    });
    assert.equal(p4Subjects.status, 200);
    const p4SubjectPayload = await p4Subjects.json() as { subjects: Array<{ id: number }> };
    assert.deepEqual(p4SubjectPayload.subjects.map(item => Number(item.id)), [subjectIds[0]],
      'subject teachers see only subjects granted to Primary 4');
    const p5Subjects = await fetch(`${academicBase}/subjects?class_name=Primary%205`, {
      headers: headers(subjectTeacher.token),
    });
    assert.equal(p5Subjects.status, 200);
    const p5SubjectPayload = await p5Subjects.json() as { subjects: Array<{ id: number }> };
    assert.deepEqual(p5SubjectPayload.subjects.map(item => Number(item.id)), [subjectIds[1]],
      'subject teachers see only subjects granted to Primary 5');
    const unassignedClassSubjects = await fetch(`${academicBase}/subjects?class_name=Primary%206`, {
      headers: headers(subjectTeacher.token),
    });
    assert.equal(unassignedClassSubjects.status, 403, 'subject teachers cannot load subjects for an unassigned class');

    const allowedSubject = await post('/', score(studentIds[0], subjectIds[0], termIds[0]), subjectTeacher.token);
    assert.equal(allowedSubject.status, 200, 'subject teachers can enter marks for their assigned subject in an assigned class');

    const deniedSubject = await post('/', score(studentIds[0], subjectIds[1], termIds[0]), subjectTeacher.token);
    assert.equal(deniedSubject.status, 403, 'subject teachers cannot enter marks for unassigned subjects');

    const foreignSubject = await post('/', score(studentIds[0], subjectIds[2], termIds[0]), subjectTeacher.token);
    assert.equal(foreignSubject.status, 400, 'student, subject and term must belong to the same school');

    const foreignTerm = await post('/', score(studentIds[0], subjectIds[0], termIds[1]), subjectTeacher.token);
    assert.equal(foreignTerm.status, 400, 'teacher score entry rejects a term owned by another school');

    const subjectTeacherWrongPair = await post('/', score(studentIds[1], subjectIds[0], termIds[0]), subjectTeacher.token);
    assert.equal(subjectTeacherWrongPair.status, 403, 'a subject grant in Primary 4 does not grant the same subject in Primary 5');
    const subjectTeacherCorrectPair = await post('/', score(studentIds[1], subjectIds[1], termIds[0]), subjectTeacher.token);
    assert.equal(subjectTeacherCorrectPair.status, 200, 'the same teacher may have a different subject grant in Primary 5');

    // Prove the progression prerequisite is present for this exact student and current
    // school academic year before testing the real authenticated score-write route.
    const { rows: savedProgression } = await query(
      `SELECT details->>'decision' AS decision, details->>'academic_year' AS academic_year
         FROM report_roster_membership_events
        WHERE student_id=$1 AND details->>'academic_year'=$2
        ORDER BY id DESC LIMIT 1`,
      [studentIds[0], progressionAcademicYear],
    );
    assert.equal(savedProgression[0]?.decision, 'retain', 'progression decision was saved before score entry');
    assert.equal(savedProgression[0]?.academic_year, progressionAcademicYear,
      'saved progression decision matches the backend current-year gate');

    // This teacher has only an approved class_teacher assignment for Primary 4;
    // Subject B is deliberately not separately allocated to this teacher.
    const classTeacherSubject = await post('/', score(studentIds[0], subjectIds[1], termIds[0]), classTeacher.token);
    assert.equal(classTeacherSubject.status, 200,
      'authorized class teacher score POST returns HTTP 200 after saved progression, for a report subject they do not separately teach');
    const { rows: classTeacherSavedScore } = await query(
      `SELECT entered_by, class_name, ca1, ca2, exam, total
         FROM scores WHERE student_id=$1 AND subject_id=$2 AND term_id=$3`,
      [studentIds[0], subjectIds[1], termIds[0]],
    );
    assert.equal(classTeacherSavedScore.length, 1, 'class-teacher score row is persisted');
    assert.equal(classTeacherSavedScore[0].entered_by, classTeacher.id, 'score is attributed to the authenticated class teacher');
    assert.equal(classTeacherSavedScore[0].class_name, 'Primary 4', 'score is recorded against the assigned physical class');
    assert.equal(Number(classTeacherSavedScore[0].total), 50, 'server-calculated score total is persisted');

    const partialSubjectA = await post('/', partialScore(studentIds[0], subjectIds[0], termIds[0]), subjectTeacher.token);
    assert.equal(partialSubjectA.status, 200, 'subject teacher can save an explicitly partial mark in the approved subject');
    const partialSubjectB = await post('/', partialScore(studentIds[0], subjectIds[1], termIds[0]), classTeacher.token);
    assert.equal(partialSubjectB.status, 200, 'class teacher can save an explicitly partial mark in another report subject');

    const completeness = await get('/teacher/overview?class_name=Primary%204', classTeacher.token);
    assert.equal(completeness.status, 200, 'class teacher can review class reporting completeness');
    const completenessBody = await completeness.json() as any;
    assert.ok(Array.isArray(completenessBody.pending_students));
    const subjectAName = String((await query('SELECT name FROM subjects WHERE id=$1', [subjectIds[0]])).rows[0].name);
    const subjectBName = String((await query('SELECT name FROM subjects WHERE id=$1', [subjectIds[1]])).rows[0].name);
    const pendingStudent = completenessBody.pending_students.find((row: any) => row.student_id === studentIds[0]);
    assert.deepEqual(pendingStudent?.pending_subjects, [subjectAName, subjectBName].sort(),
      'class teacher sees each partially entered subject for the student in the approved class');
    assert.ok(!completenessBody.pending_students.some((row: any) => row.student_id === subjectGateStudentId),
      'a completely unentered assessment is not marked outstanding merely because no score row exists');

    const subjectCompleteness = await get('/teacher/overview?class_name=Primary%204', subjectTeacher.token);
    assert.equal(subjectCompleteness.status, 200);
    const subjectCompletenessBody = await subjectCompleteness.json() as any;
    const subjectPendingStudent = subjectCompletenessBody.pending_students.find((row: any) => row.student_id === studentIds[0]);
    assert.deepEqual(subjectPendingStudent?.pending_subjects, [subjectAName],
      'subject teacher sees only the partial subject within their approved class/subject pair');

    const classTeacherBeforeProgression = await post('/', score(subjectGateStudentId, subjectIds[1], termIds[0]), classTeacher.token);
    assert.equal(classTeacherBeforeProgression.status, 200,
      'an authorized class teacher may record marks before a progression decision');

    const subjectTeacherBeforeProgression = await post('/', score(subjectGateStudentId, subjectIds[0], termIds[0]), subjectTeacher.token);
    assert.equal(subjectTeacherBeforeProgression.status, 200,
      'an authorized subject teacher may record marks before a progression decision');
    const bulkBeforeProgression = await post('/bulk', {
      scores: [score(subjectGateStudentId, subjectIds[1], termIds[0])],
    }, classTeacher.token);
    assert.equal(bulkBeforeProgression.status, 200,
      'an authorized class teacher may submit a bulk mark before a progression decision');
    const { rows: bulkSavedBeforeProgression } = await query(
      'SELECT entered_by,total FROM scores WHERE student_id=$1 AND subject_id=$2 AND term_id=$3',
      [subjectGateStudentId, subjectIds[1], termIds[0]],
    );
    assert.equal(bulkSavedBeforeProgression.length, 1, 'the pre-progression bulk mark is persisted');
    assert.equal(bulkSavedBeforeProgression[0].entered_by, classTeacher.id);
    await query(
      `INSERT INTO report_roster_membership_events(student_id,event_type,to_class_name,actor_id,details)
       VALUES($1,'retained','Primary 4',$2,jsonb_build_object('academic_year',$3::text,'decision','retain','actor_role','teacher'))`,
      [subjectGateStudentId, classTeacher.id, progressionAcademicYear],
    );
    const classTeacherAfterProgression = await post('/', score(subjectGateStudentId, subjectIds[1], termIds[0]), classTeacher.token);
    assert.equal(classTeacherAfterProgression.status, 200,
      'the authorized class teacher can save marks after placement is confirmed');
    const subjectTeacherAfterProgression = await post('/', score(subjectGateStudentId, subjectIds[0], termIds[0]), subjectTeacher.token);
    assert.equal(subjectTeacherAfterProgression.status, 200,
      'the authorized subject teacher can enter the exact approved subject after placement is confirmed');
    const { rows: subjectTeacherSavedScore } = await query(
      'SELECT entered_by,total FROM scores WHERE student_id=$1 AND subject_id=$2 AND term_id=$3',
      [subjectGateStudentId, subjectIds[0], termIds[0]],
    );
    assert.equal(subjectTeacherSavedScore.length, 1, 'subject-teacher score is persisted after progression');
    assert.equal(subjectTeacherSavedScore[0].entered_by, subjectTeacher.id);

    await query(
      'INSERT INTO class_locks(school_code,class_name,term_id,locked_by) VALUES($1,$2,$3,$4)',
      ['primary', 'Primary 4', termIds[0], classTeacher.id],
    );
    const lockedClassTeacherMark = await post('/', score(studentIds[0], subjectIds[1], termIds[0]), classTeacher.token);
    assert.equal(lockedClassTeacherMark.status, 403,
      'an administrator class lock intentionally blocks class-teacher score writes');
    await query('DELETE FROM class_locks WHERE school_code=$1 AND class_name=$2 AND term_id=$3',
      ['primary', 'Primary 4', termIds[0]]);

    await query('DELETE FROM scores WHERE student_id=$1', [subjectGateStudentId]);
    await query('DELETE FROM report_roster_memberships WHERE student_id=$1', [subjectGateStudentId]);


    const multiClassTeacherSubject = await post('/', score(studentIds[1], subjectIds[1], termIds[0]), multiClassTeacher.token);
    assert.equal(multiClassTeacherSubject.status, 200, 'a class teacher can enter marks in an additional assigned class');
    const multiClassTeacherScores = await fetch(
      `${started.baseUrl}?class_name=Primary%205`,
      { headers: headers(multiClassTeacher.token) },
    );
    assert.equal(multiClassTeacherScores.status, 200);
    const multiClassTeacherScorePayload = await multiClassTeacherScores.json() as { scores: Array<{ student_id: string }> };
    assert.ok(multiClassTeacherScorePayload.scores.some(row => row.student_id === studentIds[1]),
      'a class teacher can read marks for an additional assigned class');

    const subjectTeacherWrongRead = await fetch(
      `${started.baseUrl}?class_name=Primary%205&subject_id=${subjectIds[0]}`,
      { headers: headers(subjectTeacher.token) },
    );
    assert.equal(subjectTeacherWrongRead.status, 200);
    const subjectTeacherWrongReadPayload = await subjectTeacherWrongRead.json() as { scores: Array<{ student_id: string }> };
    assert.equal(subjectTeacherWrongReadPayload.scores.length, 0,
      'subject teachers cannot read a subject in a class where it is not assigned');
    const subjectTeacherAllowedRead = await fetch(
      `${started.baseUrl}?class_name=Primary%205&subject_id=${subjectIds[1]}`,
      { headers: headers(subjectTeacher.token) },
    );
    assert.equal(subjectTeacherAllowedRead.status, 200);
    const subjectTeacherAllowedReadPayload = await subjectTeacherAllowedRead.json() as { scores: Array<{ student_id: string }> };
    assert.ok(subjectTeacherAllowedReadPayload.scores.some(row => row.student_id === studentIds[1]),
      'subject teachers can read the subject assigned to Primary 5');
    const classTeacherOverride = await post('/', { ...score(studentIds[0], subjectIds[0], termIds[0]), ca1: 15 }, classTeacher.token);
    assert.equal(classTeacherOverride.status, 200, 'class teachers can overwrite a subject teacher mark for their class');
    const subjectTeacherCannotOverride = await post('/', score(studentIds[0], subjectIds[0], termIds[0]), subjectTeacher.token);
    assert.equal(subjectTeacherCannotOverride.status, 403, 'subject teachers cannot overwrite a class-teacher mark');
    const { rows: calculatedScore } = await query(
      'SELECT total,grade,class_name FROM scores WHERE student_id=$1 AND subject_id=$2 AND term_id=$3',
      [studentIds[0], subjectIds[0], termIds[0]],
    );
    assert.equal(Number(calculatedScore[0]?.total), 55, 'class-teacher overwrite recalculates total from CA1 + CA2 + exam');
    assert.ok(calculatedScore[0]?.grade, 'server calculates and stores the grade');
    assert.equal(calculatedScore[0]?.class_name, 'Primary 4', 'score snapshot uses the physical report-roster class');

    const teacherBulk = await post('/bulk', {
      scores: [score(studentIds[0], subjectIds[0], termIds[0])],
    }, classTeacher.token);
    assert.equal(teacherBulk.status, 200, 'class teachers can save a whole-class score batch');

    const classTeacherWrongClass = await post('/', score(studentIds[1], subjectIds[0], termIds[0]), classTeacher.token);
    assert.equal(classTeacherWrongClass.status, 403, 'teachers cannot enter marks outside their assigned physical class');

    // The guidance added to the rejection message must not weaken authorization:
    // an unselected subject is still refused, selecting it enables the write, and a
    // subject from another school stays rejected.
    const { rows: unselectedRows } = await query(
      'INSERT INTO subjects(school_code,name,code) VALUES($1,$2,$3) RETURNING id',
      ['primary', `BSEC20 Unselected ${suffix}`, `B20-UNSEL-${suffix.slice(0, 6)}`],
    );
    const unselectedSubjectId = Number(unselectedRows[0].id);
    subjectIds.push(unselectedSubjectId);
    const unselectedWrite = await post('/', score(studentIds[0], unselectedSubjectId, termIds[0]), classTeacher.token);
    assert.equal(unselectedWrite.status, 403, 'a subject not selected for the class is still rejected with 403');
    const unselectedBody = await unselectedWrite.json() as { error?: string };
    assert.equal(
      unselectedBody.error,
      `BSEC20 Unselected ${suffix} has not been selected for Primary 4. Open Student Reports → Manage Subjects, select it, then enter marks.`,
      'the rejection names the subject and the physical class and tells the teacher where to select it',
    );
    const unselectedBulk = await post('/bulk', { scores: [score(studentIds[0], unselectedSubjectId, termIds[0])] }, classTeacher.token);
    assert.equal(unselectedBulk.status, 403, 'bulk entry also rejects a subject that is not selected for the class');
    const { rows: unselectedSaved } = await query(
      'SELECT 1 FROM scores WHERE student_id=$1 AND subject_id=$2 AND term_id=$3',
      [studentIds[0], unselectedSubjectId, termIds[0]],
    );
    assert.equal(unselectedSaved.length, 0, 'a rejected write persists nothing');

    await query(
      `INSERT INTO teacher_class_subject_overrides
         (school_code,class_id,subject_id,is_active,created_by,updated_by)
       SELECT 'primary',c.id,$2,TRUE,$1,$1 FROM classes c WHERE c.school_code='primary' AND c.name='Primary 4'`,
      [classTeacher.id, unselectedSubjectId],
    );
    const selectedWrite = await post('/', score(studentIds[0], unselectedSubjectId, termIds[0]), classTeacher.token);
    assert.equal(selectedWrite.status, 200, 'once the class teacher selects the subject the same write succeeds');
    // Restore the fixture so later assertions see only the original subject selections.
    await query('DELETE FROM scores WHERE student_id=$1 AND subject_id=$2 AND term_id=$3', [studentIds[0], unselectedSubjectId, termIds[0]]);
    await query('DELETE FROM teacher_class_subject_overrides WHERE subject_id=$1', [unselectedSubjectId]);

    const foreignSchoolSubject = await post('/', score(studentIds[0], subjectIds[2], termIds[0]), classTeacher.token);
    assert.equal(foreignSchoolSubject.status, 400, 'a subject from another school remains rejected for a class teacher');

    const adminForeignSubject = await post('/', score(studentIds[0], subjectIds[2], termIds[0]), admin.token);
    assert.equal(adminForeignSubject.status, 400, 'administrator writes must preserve student/subject school integrity');

    const onlineOnlyScore = await post('/', score(onlineOnlyStudentId, subjectIds[0], termIds[0]), admin.token);
    assert.equal(onlineOnlyScore.status, 404, 'administrators cannot create physical report scores for online-only profiles');
    const onlineOnlyReport = await fetch(
      `${started.baseUrl}/report/${onlineOnlyStudentId}?term_id=${termIds[0]}`,
      { headers: headers(admin.token) },
    );
    assert.equal(onlineOnlyReport.status, 404, 'online-only profiles cannot retrieve physical report cards');

    const { rows: scoresBeforeDeniedBatch } = await query(
      'SELECT id,student_id,subject_id,total FROM scores WHERE student_id=ANY($1::uuid[]) AND term_id=$2 ORDER BY id',
      [[studentIds[0], studentIds[1]], termIds[0]],
    );
    const invalidBatch = await post('/bulk', {
      scores: [
        score(studentIds[0], subjectIds[0], termIds[0]),
        score(studentIds[1], subjectIds[0], termIds[0]),
      ],
    }, subjectTeacher.token);
    assert.equal(invalidBatch.status, 403, 'a mixed batch with one unassigned class/subject pair is rejected');
    const { rows: scoresAfterDeniedBatch } = await query(
      'SELECT id,student_id,subject_id,total FROM scores WHERE student_id=ANY($1::uuid[]) AND term_id=$2 ORDER BY id',
      [[studentIds[0], studentIds[1]], termIds[0]],
    );
    assert.deepEqual(scoresAfterDeniedBatch, scoresBeforeDeniedBatch,
      'denied teacher writes must not create or change any score');

    const validBatch = await post('/bulk', {
      scores: [
        score(studentIds[0], subjectIds[0], termIds[0]),
        score(studentIds[1], subjectIds[0], termIds[0]),
      ],
    }, admin.token);
    assert.equal(validBatch.status, 200, 'administrator may commit a valid batch');
    const validBatchPayload = await validBatch.json() as {
      saved: number;
      completeness: unknown[];
      completeness_summary: Record<string, number>;
    };
    assert.equal(validBatchPayload.saved, 2, 'both valid score rows are saved');
    assert.ok(Array.isArray(validBatchPayload.completeness), 'bulk response includes per-student completeness');
    assert.ok(validBatchPayload.completeness_summary &&
      typeof validBatchPayload.completeness_summary === 'object',
      'bulk response includes the completeness summary');
    const { rows: validBatchRows } = await query(
      'SELECT id FROM scores WHERE student_id=ANY($1::uuid[]) AND subject_id=$2 AND term_id=$3',
      [[studentIds[0], studentIds[1]], subjectIds[0], termIds[0]],
    );
    assert.equal(validBatchRows.length, 2, 'every row in a valid batch must be committed');

    // Force a database failure on the second insert after the first row has
    // already been written inside the batch transaction.
    const targetId = rollbackIds[1];
    await query(`
      CREATE OR REPLACE FUNCTION bsec20_reject_second_score() RETURNS trigger
      LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.student_id = '${targetId}'::uuid THEN
          RAISE EXCEPTION 'BSEC20 simulated score write failure';
        END IF;
        RETURN NEW;
      END;
      $$;
    `);
    await query(`
      CREATE TRIGGER bsec20_reject_second_score
      BEFORE INSERT OR UPDATE ON scores
      FOR EACH ROW EXECUTE FUNCTION bsec20_reject_second_score()
    `);
    triggerCreated = true;

    const failedBatch = await post('/bulk', {
      scores: [
        score(rollbackIds[0], subjectIds[0], termIds[0]),
        score(rollbackIds[1], subjectIds[0], termIds[0]),
      ],
    }, admin.token);
    assert.equal(failedBatch.status, 500);
    const { rows: rollbackRows } = await query(
      'SELECT id FROM scores WHERE student_id=ANY($1::uuid[]) AND subject_id=$2 AND term_id=$3',
      [rollbackIds, subjectIds[0], termIds[0]],
    );
    assert.equal(rollbackRows.length, 0, 'a database error must roll back every row in the bulk batch');

    await query('DROP TRIGGER bsec20_reject_second_score ON scores');
    await query('DROP FUNCTION bsec20_reject_second_score()');
    triggerCreated = false;

    // A legacy cross-school score must not contaminate same-class report
    // averages, positions, class size or the raw teacher score list.
    await query(
      `INSERT INTO scores(student_id,subject_id,term_id,ca1,ca2,exam,grade,entered_by,class_name)
       VALUES($1,$2,$3,20,20,60,'A',$4,'Primary 4')`,
      [studentIds[2], subjectIds[0], termIds[0], admin.id],
    );

    const report = await fetch(
      `${started.baseUrl}/report/${studentIds[0]}?term_id=${termIds[0]}`,
      { headers: { Authorization: `Bearer ${studentUser.token}` } },
    );
    assert.equal(report.status, 200);
    const reportPayload = await report.json() as {
      summary: { class_size: number };
      scores: Array<{
        subject_id: number;
        class_average: number;
        class_highest: number;
        subject_position: number;
      }>;
    };
    assert.equal(reportPayload.summary.class_size, 1,
      'class size must exclude another school with the same class label');
    const primarySubjectReport = reportPayload.scores.find(row => row.subject_id === subjectIds[0]);
    assert.ok(primarySubjectReport, 'the report must contain the same-school subject score');
    assert.equal(Number(primarySubjectReport.class_average), 50);
    assert.equal(Number(primarySubjectReport.class_highest), 50);
    assert.equal(Number(primarySubjectReport.subject_position), 1);

    const rawScores = await fetch(
      `${started.baseUrl}?term_id=${termIds[0]}&class_name=Primary%204&subject_id=${subjectIds[0]}`,
      { headers: { Authorization: `Bearer ${classTeacher.token}` } },
    );
    assert.equal(rawScores.status, 200, 'teachers can read only score rows for their assigned active physical roster');
    const rawScorePayload = await rawScores.json() as { scores: Array<{ student_id: string }> };
    assert.ok(rawScorePayload.scores.every(row => row.student_id === studentIds[0]));

    const teacherReport = await fetch(
      `${started.baseUrl}/report/${studentIds[0]}?term_id=${termIds[0]}`,
      { headers: { Authorization: `Bearer ${classTeacher.token}` } },
    );
    assert.equal(teacherReport.status, 200, 'teacher can generate a report for an active student in the assigned physical class');

    await query(
      'INSERT INTO attendance(student_id,term_id,days_present) VALUES($1,$2,12)',
      [studentIds[0], termIds[0]],
    );
    await query(
      'INSERT INTO class_records(student_id,term_id,class_teacher_remark,admin_remark) VALUES($1,$2,$3,$4)',
      [studentIds[0], termIds[0], 'Class teacher remark', 'Principal remark'],
    );
    const subjectTeacherReport = await fetch(
      `${started.baseUrl}/report/${studentIds[0]}?term_id=${termIds[0]}`,
      { headers: { Authorization: `Bearer ${subjectTeacher.token}` } },
    );
    assert.equal(subjectTeacherReport.status, 200, 'subject teacher can read the report for an assigned student');
    const subjectTeacherReportPayload = await subjectTeacherReport.json() as {
      scores: Array<{ subject_id: number }>;
      attendance: { days_present: number | null };
      class_record: Record<string, unknown>;
      summary: { overall_position: number | null; class_size: number | null };
    };
    assert.ok(subjectTeacherReportPayload.scores.length > 0);
    assert.ok(subjectTeacherReportPayload.scores.every(row => row.subject_id === subjectIds[0]),
      'subject teacher report must include only the assigned subject');
    assert.equal(subjectTeacherReportPayload.attendance.days_present, null,
      'subject teacher report must not expose attendance');
    assert.deepEqual(subjectTeacherReportPayload.class_record, {},
      'subject teacher report must not expose class-teacher or principal remarks');
    assert.equal(subjectTeacherReportPayload.summary.overall_position, null);
    assert.equal(subjectTeacherReportPayload.summary.class_size, null);
    const outOfClassReport = await fetch(
      `${started.baseUrl}/report/${studentIds[1]}?term_id=${termIds[0]}`,
      { headers: { Authorization: `Bearer ${classTeacher.token}` } },
    );
    assert.equal(outOfClassReport.status, 404, 'teacher cannot generate a report for a student outside the assigned physical class');
  } finally {
    if (triggerCreated) {
      await query('DROP TRIGGER IF EXISTS bsec20_reject_second_score ON scores').catch(() => undefined);
      await query('DROP FUNCTION IF EXISTS bsec20_reject_second_score()').catch(() => undefined);
    }
    if (server) {
      server.closeAllConnections();
      await new Promise<void>(resolve => server!.close(() => resolve()));
    }
    const allStudentIds = [...studentIds, ...rollbackIds, ...(subjectGateStudentId ? [subjectGateStudentId] : [])];
    if (allStudentIds.length) {
      // Progression events are append-only and reference students with
      // ON DELETE RESTRICT. Preserve the event history and its student anchors;
      // soft-delete the fixture students after removing their operational data.
      await query('DELETE FROM scores WHERE student_id=ANY($1::uuid[])', [allStudentIds]);
      await query('DELETE FROM attendance WHERE student_id=ANY($1::uuid[])', [allStudentIds]);
      await query('DELETE FROM class_records WHERE student_id=ANY($1::uuid[])', [allStudentIds]);
      await query('DELETE FROM report_roster_memberships WHERE student_id=ANY($1::uuid[])', [allStudentIds]);
      await query('UPDATE students SET deleted_at=COALESCE(deleted_at,now()), user_id=NULL WHERE id=ANY($1::uuid[])', [allStudentIds]);
    }
    await query('DELETE FROM teacher_subjects WHERE user_id=ANY($1::uuid[])', [[subjectTeacher.id, classTeacher.id, multiClassTeacher.id]]);
    if (termIds.length) {
      await query('UPDATE terms SET is_current=FALSE WHERE id=ANY($1::int[])', [termIds]);
      await query('DELETE FROM terms WHERE id=ANY($1::int[])', [termIds]);
    }
    if (previousCurrentTermIds.length) await query('UPDATE terms SET is_current=TRUE WHERE id=ANY($1::int[])', [previousCurrentTermIds]);
    if (subjectIds.length) await query('DELETE FROM subjects WHERE id=ANY($1::int[])', [subjectIds]);
    await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[subjectTeacher.id, classTeacher.id, multiClassTeacher.id, admin.id, studentUser.id]]);
  }
});
