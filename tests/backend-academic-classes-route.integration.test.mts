import 'express-async-errors';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import academicRouter from '../backend/src/routes/academic.js';
import attendanceRouter from '../backend/src/routes/attendance.js';
import { signAccess } from '../backend/src/utils/jwt.js';
import { isTeacherAuthorized, loadTeacherGrants } from '../backend/src/utils/teacherAuthorization.js';

after(async () => { await pool.end(); });

type Teacher = {
  id: string;
  token: string;
};

type HttpResult = {
  status: number;
  json: any;
};

async function createTeacher(
  label: string,
  options: {
    schoolCode?: string;
    assignedClass?: string | null;
    assignedClassNames?: string[];
    tokenSchoolCode?: string;
  } = {},
): Promise<Teacher> {
  const schoolCode = options.schoolCode ?? 'primary';
  const assignedClass = options.assignedClass ?? null;
  const assignedClassNames = options.assignedClassNames ?? [];
  const username = `academic-classes-${label}-${randomUUID()}`;
  const { rows } = await query(
    `INSERT INTO users
       (username,password_hash,role,full_name,school_code,assigned_class,assigned_class_names,is_active,pending_admin_review)
     VALUES($1,'test-hash','teacher',$1,$2,$3,$4::text[],TRUE,FALSE)
     RETURNING id`,
    [username, schoolCode, assignedClass, assignedClassNames],
  );
  const id = String(rows[0].id);
  return {
    id,
    token: signAccess({
      id,
      username,
      role: 'teacher',
      school_code: options.tokenSchoolCode ?? schoolCode,
      assigned_class: assignedClass,
      assigned_class_names: assignedClassNames,
      assigned_subject_ids: [],
    }),
  };
}

async function createAdmin(): Promise<string> {
  const username = `academic-classes-admin-${randomUUID()}`;
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review)
     VALUES($1,'test-hash','admin',$1,'primary',TRUE,FALSE)
     RETURNING id`,
    [username],
  );
  return String(rows[0].id);
}

async function createClass(schoolCode: string, name: string): Promise<number> {
  const { rows } = await query(
    'INSERT INTO classes(school_code,name) VALUES($1,$2) RETURNING id',
    [schoolCode, name],
  );
  return Number(rows[0].id);
}

async function createSubject(label: string): Promise<number> {
  const suffix = randomUUID().slice(0, 8);
  const { rows } = await query(
    'INSERT INTO subjects(school_code,name,code) VALUES($1,$2,$3) RETURNING id',
    ['primary', `Academic classes ${label} ${suffix}`, `AC-${label}-${suffix}`],
  );
  return Number(rows[0].id);
}

async function assign(
  teacher: Teacher,
  classId: number,
  role: 'class_teacher' | 'subject_teacher',
  subjectId: number | null = null,
  status = 'approved',
): Promise<void> {
  await query(
    `INSERT INTO teacher_assignments
       (user_id,school_code,class_id,role,subject_id,status,origin,review_note)
     VALUES($1,'primary',$2,$3,$4,$5,'admin',$6)`,
    [teacher.id, classId, role, subjectId, status, status === 'review_required' ? 'route regression fixture' : null],
  );
}

async function startServer(): Promise<{ server: Server; academicUrl: string; attendanceUrl: string }> {
  const app = express();
  app.use(express.json());
  app.use('/academic', academicRouter);
  app.use('/attendance', attendanceRouter);
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' });
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { server, academicUrl: `${origin}/academic`, attendanceUrl: `${origin}/attendance` };
}

async function getJson(url: string, token: string): Promise<HttpResult> {
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  return { status: response.status, json: await response.json().catch(() => null) };
}

test('GET /academic/classes returns only the authenticated teacher school’s approved assignment classes', async (t) => {
  const suffix = randomUUID().slice(0, 8);
  const classTeacherName = `AC Route Class Teacher ${suffix}`;
  const subjectTeacherName = `AC Route Subject Teacher ${suffix}`;
  const overlapName = `AC Route Overlap ${suffix}`;
  const pendingName = `AC Route Pending ${suffix}`;
  const rejectedName = `AC Route Rejected ${suffix}`;
  const inactiveName = `AC Route Inactive ${suffix}`;
  const reviewName = `AC Route Review ${suffix}`;

  const classIds: number[] = [];
  const subjectIds: number[] = [];
  const userIds: string[] = [];
  let termId: number | undefined;
  let server: Server | undefined;

  try {
    const classTeacher = await createTeacher('mixed-class-teacher');
    userIds.push(classTeacher.id);
    const subjectOnly = await createTeacher('subject-only');
    userIds.push(subjectOnly.id);
    const mixedRole = await createTeacher('mixed-role');
    userIds.push(mixedRole.id);
    const legacyOnly = await createTeacher('legacy-only', {
      assignedClass: classTeacherName,
      assignedClassNames: [classTeacherName, subjectTeacherName],
    });
    userIds.push(legacyOnly.id);
    const adminId = await createAdmin();
    userIds.push(adminId);

    const classTeacherClassId = await createClass('primary', classTeacherName);
    const subjectTeacherClassId = await createClass('primary', subjectTeacherName);
    const overlapClassId = await createClass('primary', overlapName);
    const pendingClassId = await createClass('primary', pendingName);
    const rejectedClassId = await createClass('primary', rejectedName);
    const inactiveClassId = await createClass('primary', inactiveName);
    const reviewClassId = await createClass('primary', reviewName);
    // Same class name in another school detects a missing school_code predicate in the route query.
    const foreignSubjectClassId = await createClass('secondary', subjectTeacherName);
    classIds.push(
      classTeacherClassId, subjectTeacherClassId, overlapClassId, pendingClassId,
      rejectedClassId, inactiveClassId, reviewClassId, foreignSubjectClassId,
    );

    const subjectA = await createSubject('A');
    const subjectB = await createSubject('B');
    subjectIds.push(subjectA, subjectB);

    await assign(classTeacher, classTeacherClassId, 'class_teacher');
    await assign(classTeacher, overlapClassId, 'class_teacher');
    // Subject-only teacher has multiple subject grants for one class; the class must appear once.
    await assign(subjectOnly, subjectTeacherClassId, 'subject_teacher', subjectA);
    await assign(subjectOnly, subjectTeacherClassId, 'subject_teacher', subjectB);
    // A separate legacy mixed-role account must receive no reporting class access.
    await assign(mixedRole, classTeacherClassId, 'class_teacher');
    await assign(mixedRole, subjectTeacherClassId, 'subject_teacher', subjectA);

    await assign(classTeacher, pendingClassId, 'class_teacher', null, 'pending');
    await assign(classTeacher, rejectedClassId, 'subject_teacher', subjectA, 'rejected');
    await assign(classTeacher, inactiveClassId, 'class_teacher', null, 'inactive');
    await assign(classTeacher, reviewClassId, 'subject_teacher', subjectB, 'review_required');


    // Populate the old columns and legacy assignment tables without authoritative assignment rows.
    await query('INSERT INTO teacher_subjects(user_id,subject_id) VALUES($1,$2)', [legacyOnly.id, subjectA]);
    await query(
      `INSERT INTO teacher_class_subjects(user_id,class_id,subject_id,created_by)
       VALUES($1,$2,$3,$4)`,
      [legacyOnly.id, classTeacherClassId, subjectA, adminId],
    );

    const startYear = 2000 + (Number.parseInt(suffix.slice(0, 4), 16) % 7000);
    const academicYear = `${startYear}/${startYear + 1}`;
    const term = await query(
      `INSERT INTO terms(name,academic_year,school_code,days_opened)
       VALUES('1st Term',$1,'primary',20) RETURNING id`,
      [academicYear],
    );
    termId = Number(term.rows[0].id);

    const started = await startServer();
    server = started.server;
    const academicGet = (path: string, teacher: Teacher) =>
      getJson(`${started.academicUrl}${path}`, teacher.token);
    const attendanceGet = (path: string, teacher: Teacher) =>
      getJson(`${started.attendanceUrl}${path}`, teacher.token);

    await t.test('class teacher receives only their approved class-teacher classes', async () => {
      const response = await academicGet('/classes', classTeacher);
      assert.equal(response.status, 200, JSON.stringify(response.json));
      const classes = response.json.classes as Array<{ id: number; name: string; school_code: string }>;
      const names = classes.map((row) => row.name);
      assert.deepEqual(names.sort(), [classTeacherName, overlapName].sort());
      assert.ok(!names.includes(subjectTeacherName), 'subject-teacher-only class is not part of class-teacher access');
    });

    await t.test('scope=attendance returns only approved class-teacher classes', async () => {
      const response = await academicGet('/classes?scope=attendance', classTeacher);
      assert.equal(response.status, 200, JSON.stringify(response.json));
      const names = (response.json.classes as Array<{ name: string }>).map((row) => row.name);
      assert.deepEqual(names.sort(), [classTeacherName, overlapName].sort());
      assert.ok(!names.includes(subjectTeacherName), 'subject-only class assignment is excluded from attendance options');
    });

    await t.test('non-approved statuses are excluded and another school is never returned', async () => {
      const response = await academicGet('/classes', classTeacher);
      assert.equal(response.status, 200);
      const classes = response.json.classes as Array<{ id: number; name: string; school_code: string }>;
      const names = classes.map((row) => row.name);
      for (const excluded of [pendingName, rejectedName, inactiveName, reviewName]) {
        assert.ok(!names.includes(excluded), `${excluded} must not be granted by a non-approved assignment`);
      }
      assert.ok(classes.every((row) => row.school_code === 'primary'), 'all returned rows belong to the authenticated teacher school');
      assert.ok(!classes.some((row) => row.id === foreignSubjectClassId), 'same-named secondary-school class is not returned');
      assert.equal((await academicGet('/classes?school_code=secondary', classTeacher)).status, 403,
        'a teacher cannot request a different school explicitly');
    });

    await t.test('legacy mixed-role accounts receive no class or attendance authority', async () => {
      const all = await academicGet('/classes', mixedRole);
      assert.equal(all.status, 200);
      assert.deepEqual(all.json.classes, []);
      const attendance = await academicGet('/classes?scope=attendance', mixedRole);
      assert.equal(attendance.status, 200);
      assert.deepEqual(attendance.json.classes, []);
    });

    await t.test('legacy assignment columns and legacy grant tables alone do not grant access', async () => {
      const response = await academicGet('/classes', legacyOnly);
      assert.equal(response.status, 200, JSON.stringify(response.json));
      assert.deepEqual(response.json.classes, []);
    });

    await t.test('subject-only class visibility does not confer class-teacher-only authority', async () => {
      const response = await academicGet('/classes', subjectOnly);
      assert.equal(response.status, 200, JSON.stringify(response.json));
      const names = (response.json.classes as Array<{ name: string }>).map((row) => row.name);
      assert.deepEqual(names, [subjectTeacherName], 'approved subject-teacher class remains visible once despite multiple subject grants');
      const grants = await loadTeacherGrants({ query }, subjectOnly.id, 'primary');
      assert.equal(isTeacherAuthorized(grants, 'class.view', subjectTeacherName), true);
      assert.equal(isTeacherAuthorized(grants, 'attendance.read', subjectTeacherName), false);
      assert.equal(isTeacherAuthorized(grants, 'attendance.write', subjectTeacherName), false);
      assert.equal(isTeacherAuthorized(grants, 'report_remarks.write', subjectTeacherName), false);
      const attendance = await attendanceGet(
        `/?class_name=${encodeURIComponent(subjectTeacherName)}&term_id=${termId}`,
        subjectOnly,
      );
      assert.equal(attendance.status, 403, 'actual class-wide attendance route denies a subject-only teacher');
    });
  } finally {
    if (server) {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    }
    if (termId) await query('DELETE FROM terms WHERE id=$1', [termId]).catch(() => undefined);
    if (userIds.length) await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [userIds]).catch(() => undefined);
    if (subjectIds.length) await query('DELETE FROM subjects WHERE id=ANY($1::int[])', [subjectIds]).catch(() => undefined);
    if (classIds.length) await query('DELETE FROM classes WHERE id=ANY($1::int[])', [classIds]).catch(() => undefined);
  }
});
