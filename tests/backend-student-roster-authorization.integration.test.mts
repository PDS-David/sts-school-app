import 'express-async-errors';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after, before } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import studentsRouter from '../backend/src/routes/students.js';
import { signAccess } from '../backend/src/utils/jwt.js';

// T-003A-03: student CRUD and roster decisions authorise teachers ONLY through approved
// teacher_assignments rows. Real routes, real PostgreSQL, throwaway schools. Legacy fields
// (users.assigned_class / assigned_class_names) are populated on purpose wherever a teacher is
// meant to be denied, to prove they never restore access.
//
// Settled rules exercised here:
//  - class teacher: read/create/edit and promote, demote, retain, reinstate, remove, undo-remove
//    ONLY for students whose active roster class is one of their approved class_teacher classes;
//  - subject teacher: read-only roster of approved (class, subject) scope; no CRUD, no decisions;
//  - cross-class and cross-school progression, permanent deletion and restore are admin-only;
//  - undo-removal keeps ownership (own removal), academic-year and class-scope checks and is
//    distinct from reinstate.

let server: Server;
let baseUrl: string;
const userIds: string[] = [];
const schools: string[] = [];

interface Actor { id: string; headers: Record<string, string> }
type Role = 'admin' | 'teacher';

before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/students', studentsRouter);
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' });
  });
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/students`;
});

after(async () => {
  server.closeAllConnections();
  await new Promise<void>(resolve => server.close(() => resolve()));
  if (userIds.length) await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [userIds]);
  await pool.end();
});

const CLASSES = ['Primary 2', 'Primary 3', 'Primary 4', 'Primary 5'];

async function makeSchool(suffix: string, label: string) {
  const code = `ra_${label}_${suffix.slice(0, 8)}`;
  await query('INSERT INTO schools(code,name) VALUES($1,$2)', [code, `Roster Authorization ${label} ${suffix}`]);
  await query(`INSERT INTO classes(school_code,name) SELECT $1,n FROM unnest($2::text[]) AS n`, [code, CLASSES]);
  schools.push(code);
  return code;
}

async function makeSubject(school: string, name: string) {
  const { rows } = await query('INSERT INTO subjects(school_code,name) VALUES($1,$2) RETURNING id', [school, name]);
  return Number(rows[0].id);
}

async function assign(
  user: Actor, school: string, className: string, role: 'class_teacher' | 'subject_teacher',
  subjectId: number | null = null, status = 'approved',
) {
  await query(
    `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin,review_note)
     SELECT $1,$2,c.id,$4,$5,$6,'admin',CASE WHEN $6='review_required' THEN 'needs review' END
       FROM classes c WHERE c.school_code=$2 AND c.name=$3`,
    [user.id, school, className, role, subjectId, status],
  );
}

async function makeUser(opts: {
  role: Role; school: string | null; label: string; suffix: string;
  legacyClass?: string | null; legacyNames?: string[]; active?: boolean;
}): Promise<Actor> {
  const username = `ra-${opts.label}-${opts.suffix.slice(0, 8)}`;
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,assigned_class,assigned_class_names,is_active,pending_admin_review)
     VALUES($1,'test-hash',$2,$3,$4,$5,$6::text[],$7,FALSE) RETURNING id`,
    [username, opts.role, `RA ${opts.label}`, opts.school, opts.legacyClass ?? null, opts.legacyNames ?? [], opts.active ?? true],
  );
  const id = String(rows[0].id);
  userIds.push(id);
  const token = signAccess({
    id, username, role: opts.role, school_code: opts.school,
    assigned_class: opts.legacyClass ?? null, assigned_subject_ids: [],
  });
  return { id, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } };
}

async function makeStudent(school: string, className: string, name: string) {
  const { rows } = await query(
    `INSERT INTO students(full_name,class_name,school_code,gender,date_of_birth) VALUES($1,$2,$3,'F','2015-04-01') RETURNING id`,
    [name, className, school],
  );
  const id = String(rows[0].id);
  await query(
    `INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status) VALUES($1,$2,$2,'active')`,
    [id, className],
  );
  return id;
}

const decide = (actor: Actor, studentId: string, body: Record<string, unknown>) =>
  fetch(`${baseUrl}/${studentId}/promotion`, { method: 'POST', headers: actor.headers, body: JSON.stringify(body) });

const get = (actor: Actor, path = '') => fetch(`${baseUrl}${path}`, { headers: actor.headers });

async function roster(actor: Actor, className?: string, schoolCode?: string) {
  const params = new URLSearchParams();
  if (className) params.set('class_name', className);
  if (schoolCode) params.set('school_code', schoolCode);
  const response = await get(actor, params.size ? `?${params}` : '');
  const body = await response.json() as { students?: Array<{ id: string; class_name: string }>; error?: string };
  return { status: response.status, ids: (body.students ?? []).map(s => s.id).sort(), body };
}

const membership = async (studentId: string) => (await query(
  'SELECT class_name,status FROM report_roster_memberships WHERE student_id=$1', [studentId],
)).rows[0] as { class_name: string; status: string };

const eventTypes = async (studentId: string) => (await query(
  'SELECT event_type,details FROM report_roster_membership_events WHERE student_id=$1 ORDER BY id', [studentId],
)).rows as Array<{ event_type: string; details: { actor_role?: string; reason?: string } }>;

const studentRow = async (studentId: string) =>
  (await query('SELECT full_name,class_name,school_code,deleted_at FROM students WHERE id=$1', [studentId])).rows[0];

const ALL_DECISIONS = ['promote', 'demote', 'retain', 'remove', 'reinstate', 'undo_remove'] as const;

async function setCurrentYear(school: string, academicYear: string) {
  await query('UPDATE terms SET is_current=FALSE WHERE school_code=$1', [school]);
  await query(
    `INSERT INTO terms(name,academic_year,school_code,days_opened,is_current) VALUES('1st Term',$1,$2,20,TRUE)`,
    [academicYear, school],
  );
}

// ── 1. class teacher ────────────────────────────────────────────────────────────────────────────
test('class teacher: reads, creates, edits and decides only in an approved class', async () => {
  const sfx = randomUUID();
  const school = await makeSchool(sfx, 'ct');
  const teacher = await makeUser({ role: 'teacher', school, label: 'ct', suffix: sfx, legacyClass: 'Primary 4', legacyNames: ['Primary 4', 'Primary 5'] });
  await assign(teacher, school, 'Primary 4', 'class_teacher');
  const p4 = [await makeStudent(school, 'Primary 4', `CT P4 A ${sfx}`), await makeStudent(school, 'Primary 4', `CT P4 B ${sfx}`)];
  const p5 = await makeStudent(school, 'Primary 5', `CT P5 ${sfx}`);

  // read: approved class only, even though the legacy fields also name Primary 5
  const listed = await roster(teacher);
  assert.equal(listed.status, 200);
  assert.deepEqual(listed.ids, [...p4].sort());
  assert.equal((await roster(teacher, 'Primary 5')).status, 403, 'legacy-named class is not approved');
  const detail = await get(teacher, `/${p4[0]}`);
  assert.equal(detail.status, 200);
  const student = ((await detail.json()) as { student: Record<string, unknown> }).student;
  assert.equal(student.gender, 'F', 'a class teacher sees personal fields of their own class');
  assert.equal(student.can_manage_roster, true, 'detail permissions reflect the live approved class-teacher grant');
  assert.equal((await get(teacher, `/${p5}`)).status, 404, 'a student outside the approved class is not found');

  // create: approved class yes, other class / other school no, parent linkage no
  const created = await fetch(baseUrl, {
    method: 'POST', headers: teacher.headers,
    body: JSON.stringify({ full_name: `CT Created ${sfx}`, class_name: 'Primary 4', school_code: school }),
  });
  assert.equal(created.status, 201);
  const createdBody = (await created.json()) as { student: { id: string; admission_number: string } };
  const createdId = createdBody.student.id;
  const admissionPrefix = 'STS/' + school.toUpperCase() + '/' + new Date().getUTCFullYear() + '/';
  assert.ok(createdBody.student.admission_number.startsWith(admissionPrefix), 'admission number is scoped to the school and current year');
  assert.match(createdBody.student.admission_number.slice(admissionPrefix.length), /^[0-9]{4}$/, 'admission sequence is four digits');
  const persistedAdmission = await query('SELECT admission_number FROM students WHERE id=$1', [createdId]);
  assert.equal(persistedAdmission.rows[0]?.admission_number, createdBody.student.admission_number);
  assert.deepEqual(await membership(createdId), { class_name: 'Primary 4', status: 'active' });
  const createP5 = await fetch(baseUrl, {
    method: 'POST', headers: teacher.headers,
    body: JSON.stringify({ full_name: `CT Denied P5 ${sfx}`, class_name: 'Primary 5', school_code: school }),
  });
  assert.equal(createP5.status, 403);
  const createElsewhere = await fetch(baseUrl, {
    method: 'POST', headers: teacher.headers,
    body: JSON.stringify({ full_name: `CT Denied School ${sfx}`, class_name: 'Primary 4', school_code: 'secondary' }),
  });
  assert.equal(createElsewhere.status, 403);
  const createWithParent = await fetch(baseUrl, {
    method: 'POST', headers: teacher.headers,
    body: JSON.stringify({ full_name: `CT Parent ${sfx}`, class_name: 'Primary 4', school_code: school, parent_phone: '08000000000' }),
  });
  assert.equal(createWithParent.status, 403, 'parent account creation stays administrator-only');
  assert.equal((await query(`SELECT count(*)::int AS n FROM students WHERE full_name LIKE $1`, [`CT Denied%${sfx}`])).rows[0].n, 0);
  assert.equal((await query(`SELECT count(*)::int AS n FROM students WHERE full_name=$1`, [`CT Parent ${sfx}`])).rows[0].n, 0);

  // edit: own class yes (and class_name is never moved); other class no
  const edited = await fetch(`${baseUrl}/${p4[0]}`, {
    method: 'PUT', headers: teacher.headers,
    body: JSON.stringify({ full_name: `CT Renamed ${sfx}`, class_name: 'Primary 5', school_code: 'secondary' }),
  });
  assert.equal(edited.status, 200);
  assert.deepEqual(
    { name: (await studentRow(p4[0])).full_name, cls: (await studentRow(p4[0])).class_name, school: (await studentRow(p4[0])).school_code },
    { name: `CT Renamed ${sfx}`, cls: 'Primary 4', school },
    'a teacher edit renames but never moves the student',
  );
  const editedP5 = await fetch(`${baseUrl}/${p5}`, { method: 'PUT', headers: teacher.headers, body: JSON.stringify({ full_name: 'Hijack' }) });
  assert.equal(editedP5.status, 403);
  assert.equal((await studentRow(p5)).full_name, `CT P5 ${sfx}`);

  // decisions: every action inside the approved class, none outside it
  for (const action of ALL_DECISIONS) {
    assert.equal((await decide(teacher, p5, { action })).status, 404, `${action} in Primary 5 is refused`);
  }
  assert.deepEqual(await membership(p5), { class_name: 'Primary 5', status: 'active' });
  assert.deepEqual(await eventTypes(p5), []);
  assert.equal((await decide(teacher, p4[1], { action: 'promote', expected_class_name: 'Primary 4' })).status, 200);
  assert.deepEqual(await membership(p4[1]), { class_name: 'Primary 5', status: 'active' });
});

// ── 2. subject teacher ──────────────────────────────────────────────────────────────────────────
test('subject teacher: read-only roster of the approved (class, subject) scope; no CRUD, no decisions, no removals view', async () => {
  const sfx = randomUUID();
  const school = await makeSchool(sfx, 'st');
  const maths = await makeSubject(school, `Maths ${sfx.slice(0, 6)}`);
  const teacher = await makeUser({ role: 'teacher', school, label: 'st', suffix: sfx, legacyClass: null, legacyNames: ['Primary 4', 'Primary 5'] });
  await assign(teacher, school, 'Primary 4', 'subject_teacher', maths);
  const p4 = await makeStudent(school, 'Primary 4', `ST P4 ${sfx}`);
  const p5 = await makeStudent(school, 'Primary 5', `ST P5 ${sfx}`);

  const listed = await roster(teacher);
  assert.equal(listed.status, 200);
  assert.deepEqual(listed.ids, [p4], 'only the class of the approved subject assignment');
  assert.equal((await roster(teacher, 'Primary 5')).status, 403);

  const detail = await get(teacher, `/${p4}`);
  assert.equal(detail.status, 200);
  const student = ((await detail.json()) as { student: Record<string, unknown> }).student;
  assert.equal(student.gender, undefined, 'subject-only teachers receive the minimal row');
  assert.equal(student.can_manage_roster, false, 'subject-only teachers cannot manage physical roster decisions');
  assert.equal(student.date_of_birth, undefined);
  assert.equal((await get(teacher, `/${p5}`)).status, 404);

  const create = await fetch(baseUrl, { method: 'POST', headers: teacher.headers, body: JSON.stringify({ full_name: `ST Create ${sfx}`, class_name: 'Primary 4', school_code: school }) });
  assert.equal(create.status, 403);
  const edit = await fetch(`${baseUrl}/${p4}`, { method: 'PUT', headers: teacher.headers, body: JSON.stringify({ full_name: 'ST Edit' }) });
  assert.equal(edit.status, 403);
  assert.equal((await fetch(`${baseUrl}/${p4}`, { method: 'DELETE', headers: teacher.headers })).status, 403);
  for (const action of ALL_DECISIONS) assert.equal((await decide(teacher, p4, { action })).status, 403, `${action}`);
  assert.equal((await get(teacher, '/report-roster/my-removals')).status, 403);
  assert.deepEqual(await membership(p4), { class_name: 'Primary 4', status: 'active' });
  assert.deepEqual(await eventTypes(p4), []);
  assert.equal((await studentRow(p4)).full_name, `ST P4 ${sfx}`);
  assert.equal((await studentRow(p4)).deleted_at, null);
});

// ── 3. mixed role ───────────────────────────────────────────────────────────────────────────────
test('mixed-role teacher: no roster, student or progression authority until the account is converted to one role', async () => {
  const sfx = randomUUID();
  const school = await makeSchool(sfx, 'mx');
  const maths = await makeSubject(school, `Maths ${sfx.slice(0, 6)}`);
  const teacher = await makeUser({ role: 'teacher', school, label: 'mx', suffix: sfx, legacyClass: 'Primary 4' });
  await assign(teacher, school, 'Primary 4', 'class_teacher');
  await assign(teacher, school, 'Primary 5', 'subject_teacher', maths);
  const p4 = await makeStudent(school, 'Primary 4', `MX P4 ${sfx}`);
  const p5 = await makeStudent(school, 'Primary 5', `MX P5 ${sfx}`);
  const p2 = await makeStudent(school, 'Primary 2', `MX P2 ${sfx}`);

  assert.equal((await roster(teacher)).status, 403, 'mixed-role account receives no combined roster');
  for (const cls of ['Primary 4', 'Primary 5', 'Primary 2']) {
    assert.equal((await roster(teacher, cls)).status, 403, `no roster access to ${cls}`);
  }
  for (const id of [p4, p5, p2]) assert.equal((await get(teacher, `/${id}`)).status, 403);

  const mk = (cls: string, name: string) => fetch(baseUrl, { method: 'POST', headers: teacher.headers, body: JSON.stringify({ full_name: `${name} ${sfx}`, class_name: cls, school_code: school }) });
  for (const cls of ['Primary 4', 'Primary 5', 'Primary 2']) assert.equal((await mk(cls, 'MX Create')).status, 403);
  for (const id of [p4, p5, p2]) {
    assert.equal((await fetch(`${baseUrl}/${id}`, { method: 'PUT', headers: teacher.headers, body: JSON.stringify({ full_name: 'Xx Denied' }) })).status, 403);
    for (const action of ['promote', 'retain', 'demote', 'remove']) {
      assert.equal((await decide(teacher, id, { action })).status, 403, `${action} denied for mixed-role account`);
    }
  }
  assert.deepEqual(await membership(p4), { class_name: 'Primary 4', status: 'active' });
  assert.deepEqual(await membership(p5), { class_name: 'Primary 5', status: 'active' });
  assert.deepEqual(await membership(p2), { class_name: 'Primary 2', status: 'active' });
  for (const id of [p4, p5, p2]) assert.deepEqual(await eventTypes(id), []);
});
// ── 4. inactive / pending / unassigned / legacy-only ───────────────────────────────────────────
test('pending, inactive, review-required, rejected, unassigned and legacy-only teachers are denied everything', async () => {
  const sfx = randomUUID();
  const school = await makeSchool(sfx, 'dn');
  const maths = await makeSubject(school, `Maths ${sfx.slice(0, 6)}`);
  const target = await makeStudent(school, 'Primary 4', `DN Target ${sfx}`);
  const legacy = { legacyClass: 'Primary 4', legacyNames: ['Primary 4'] };

  const denied: Array<[string, Actor]> = [];
  for (const status of ['pending', 'inactive', 'review_required', 'rejected']) {
    const u = await makeUser({ role: 'teacher', school, label: `ct-${status}`, suffix: sfx, ...legacy });
    await assign(u, school, 'Primary 4', 'class_teacher', null, status);
    denied.push([`class_teacher ${status}`, u]);
    const s = await makeUser({ role: 'teacher', school, label: `st-${status}`, suffix: sfx, ...legacy });
    await assign(s, school, 'Primary 4', 'subject_teacher', maths, status);
    denied.push([`subject_teacher ${status}`, s]);
  }
  denied.push(['unassigned', await makeUser({ role: 'teacher', school, label: 'none', suffix: sfx })]);
  denied.push(['legacy-only', await makeUser({ role: 'teacher', school, label: 'legacy', suffix: sfx, ...legacy })]);
  // Legacy-only including the legacy subject tables.
  const legacyTables = await makeUser({ role: 'teacher', school, label: 'legacy-tables', suffix: sfx, ...legacy });
  await query('INSERT INTO teacher_subjects(user_id,subject_id) VALUES($1,$2)', [legacyTables.id, maths]);
  denied.push(['legacy tables only', legacyTables]);

  for (const [name, actor] of denied) {
    assert.equal((await roster(actor)).status, 403, `${name}: roster`);
    assert.equal((await roster(actor, 'Primary 4')).status, 403, `${name}: roster for the legacy class`);
    assert.equal((await get(actor, `/${target}`)).status, 403, `${name}: detail`);
    const create = await fetch(baseUrl, { method: 'POST', headers: actor.headers, body: JSON.stringify({ full_name: `DN Create ${name} ${sfx}`, class_name: 'Primary 4', school_code: school }) });
    assert.equal(create.status, 403, `${name}: create`);
    assert.equal((await fetch(`${baseUrl}/${target}`, { method: 'PUT', headers: actor.headers, body: JSON.stringify({ full_name: 'Xx Denied' }) })).status, 403, `${name}: edit`);
    assert.equal((await fetch(`${baseUrl}/${target}`, { method: 'DELETE', headers: actor.headers })).status, 403, `${name}: delete`);
    for (const action of ALL_DECISIONS) assert.equal((await decide(actor, target, { action })).status, 403, `${name}: ${action}`);
    assert.equal((await get(actor, '/report-roster/my-removals')).status, 403, `${name}: my-removals`);
  }
  assert.equal((await query(`SELECT count(*)::int AS n FROM students WHERE full_name LIKE 'DN Create%' AND school_code=$1`, [school])).rows[0].n, 0);
  assert.deepEqual(await membership(target), { class_name: 'Primary 4', status: 'active' });
  assert.deepEqual(await eventTypes(target), []);
  assert.equal((await studentRow(target)).full_name, `DN Target ${sfx}`);
  assert.equal((await studentRow(target)).deleted_at, null);

  // A deactivated account is refused at the door, whatever its approved assignments say.
  const inactiveAccount = await makeUser({ role: 'teacher', school, label: 'acct-off', suffix: sfx, active: false });
  await assign(inactiveAccount, school, 'Primary 4', 'class_teacher');
  assert.ok([401, 403].includes((await roster(inactiveAccount)).status), 'inactive account cannot use the API');
  assert.ok([401, 403].includes((await decide(inactiveAccount, target, { action: 'retain' })).status));
  assert.deepEqual(await eventTypes(target), []);
});

// ── 5. cross-class and cross-school ─────────────────────────────────────────────────────────────
test('cross-class and cross-school denial; rosters and decisions never leak between schools', async () => {
  const sfx = randomUUID();
  const schoolA = await makeSchool(sfx, 'xa');
  const schoolB = await makeSchool(sfx, 'xb');
  const teacherA = await makeUser({ role: 'teacher', school: schoolA, label: 'xa', suffix: sfx });
  const teacherB = await makeUser({ role: 'teacher', school: schoolB, label: 'xb', suffix: sfx });
  await assign(teacherA, schoolA, 'Primary 4', 'class_teacher');
  await assign(teacherB, schoolB, 'Primary 4', 'class_teacher');
  const a4 = await makeStudent(schoolA, 'Primary 4', `XA P4 ${sfx}`);
  const a5 = await makeStudent(schoolA, 'Primary 5', `XA P5 ${sfx}`);
  const b4 = await makeStudent(schoolB, 'Primary 4', `XB P4 ${sfx}`);

  // a school_code query parameter cannot widen a teacher's scope
  const widened = await roster(teacherA, undefined, schoolB);
  assert.equal(widened.status, 200);
  assert.deepEqual(widened.ids, [a4], 'teacher A sees school A, Primary 4, whatever school_code is requested');
  assert.deepEqual((await roster(teacherB)).ids, [b4]);

  assert.equal((await get(teacherA, `/${b4}`)).status, 404);
  assert.equal((await get(teacherA, `/${a5}`)).status, 404, 'cross-class read');
  for (const action of ALL_DECISIONS) {
    assert.equal((await decide(teacherA, b4, { action })).status, 404, `cross-school ${action}`);
    assert.equal((await decide(teacherA, a5, { action })).status, 404, `cross-class ${action}`);
  }
  assert.equal((await fetch(`${baseUrl}/${b4}`, { method: 'PUT', headers: teacherA.headers, body: JSON.stringify({ full_name: 'Xx Denied' }) })).status, 403);
  const createInB = await fetch(baseUrl, { method: 'POST', headers: teacherA.headers, body: JSON.stringify({ full_name: `XA Into B ${sfx}`, class_name: 'Primary 4', school_code: schoolB }) });
  assert.equal(createInB.status, 403);
  for (const id of [a4, a5, b4]) assert.deepEqual(await eventTypes(id), []);
  assert.equal((await studentRow(b4)).full_name, `XB P4 ${sfx}`);
});

test('cross-school progression (Primary 6 -> JSS 1) is administrator-only, even for the class teacher of Primary 6', async () => {
  const sfx = randomUUID();
  // The crossing is keyed on the real school codes configured by the application.
  await query(`INSERT INTO schools(code,name) VALUES('primary','Primary') ON CONFLICT(code) DO NOTHING`);
  await query(`INSERT INTO schools(code,name) VALUES('secondary','Secondary') ON CONFLICT(code) DO NOTHING`);
  await query(`INSERT INTO classes(school_code,name) VALUES('primary','Primary 6'),('secondary','JSS 1') ON CONFLICT(school_code,name) DO NOTHING`);
  const teacher = await makeUser({ role: 'teacher', school: 'primary', label: 'p6', suffix: sfx });
  await assign(teacher, 'primary', 'Primary 6', 'class_teacher');
  const admin = await makeUser({ role: 'admin', school: 'primary', label: 'p6-admin', suffix: sfx });
  const name = `P6 Crossing ${sfx}`;
  const id = await makeStudent('primary', 'Primary 6', name);

  const refused = await decide(teacher, id, { action: 'promote', expected_class_name: 'Primary 6' });
  assert.equal(refused.status, 403);
  assert.deepEqual(await membership(id), { class_name: 'Primary 6', status: 'active' });
  assert.deepEqual(await eventTypes(id), []);
  assert.equal((await query('SELECT count(*)::int AS n FROM students WHERE full_name=$1', [name])).rows[0].n, 1, 'a refused crossing creates no destination identity');
  // everything else in Primary 6 stays with the class teacher
  assert.equal((await decide(teacher, id, { action: 'retain', expected_class_name: 'Primary 6' })).status, 200);
  // Positive path with a fresh student.
  const id2 = await makeStudent('primary', 'Primary 6', `${name} admin`);
  const ok = await decide(admin, id2, { action: 'promote', expected_class_name: 'Primary 6' });
  assert.equal(ok.status, 200);
  assert.equal(((await ok.json()) as { cross_section: boolean }).cross_section, true);
});

// ── 6. CRUD scope, permanent deletion, restore ──────────────────────────────────────────────────
test('administrator deletion requires prior roster removal; teacher deletion remains forbidden and restore preserves history', async () => {
  const sfx = randomUUID();
  const school = await makeSchool(sfx, 'del');
  const otherSchool = await makeSchool(sfx, 'del2');
  const classTeacher = await makeUser({ role: 'teacher', school, label: 'del-ct', suffix: sfx, legacyClass: 'Primary 4' });
  await assign(classTeacher, school, 'Primary 4', 'class_teacher');
  const admin = await makeUser({ role: 'admin', school, label: 'del-admin', suffix: sfx });
  const otherAdmin = await makeUser({ role: 'admin', school: otherSchool, label: 'del-admin2', suffix: sfx });
  const id = await makeStudent(school, 'Primary 4', `DEL Student ${sfx}`);
  const removedId = await makeStudent(school, 'Primary 4', `DEL Removed Student ${sfx}`);
  await query("UPDATE report_roster_memberships SET status='removed', removed_at=now() WHERE student_id=$1", [removedId]);

  const teacherDelete = await fetch(`${baseUrl}/${id}`, { method: 'DELETE', headers: classTeacher.headers });
  assert.equal(teacherDelete.status, 403, 'a class teacher cannot delete, even in their own class');
  assert.equal((await studentRow(id)).deleted_at, null);
  assert.equal((await fetch(`${baseUrl}/${id}`, { method: 'DELETE', headers: admin.headers })).status, 200,
    'an administrator can delete an active student without the teacher roster-scope check');
  assert.notEqual((await studentRow(id)).deleted_at, null);
  assert.equal((await fetch(`${baseUrl}/${id}/restore`, { method: 'POST', headers: admin.headers })).status, 200);
  assert.equal((await studentRow(id)).deleted_at, null, 'admin restore keeps the active student recoverable');

  assert.equal((await fetch(`${baseUrl}/${removedId}`, { method: 'DELETE', headers: classTeacher.headers })).status, 403,
    'teacher remains unable to delete a removed student');
  assert.equal((await fetch(`${baseUrl}/${removedId}`, { method: 'DELETE', headers: otherAdmin.headers })).status, 404,
    'school-bound admin cannot delete another school student');
  assert.equal((await studentRow(removedId)).deleted_at, null);

  assert.equal((await fetch(`${baseUrl}/${removedId}`, { method: 'DELETE', headers: admin.headers })).status, 200,
    'administrator can delete a student whose active-roster membership was already removed');
  assert.notEqual((await studentRow(removedId)).deleted_at, null);
  assert.equal((await get(classTeacher, `/${removedId}`)).status, 404, 'deleted student is not visible to the teacher');
  assert.equal((await fetch(`${baseUrl}/${removedId}/restore`, { method: 'POST', headers: classTeacher.headers })).status, 403, 'teachers cannot restore');
  assert.equal((await fetch(`${baseUrl}/${removedId}/restore`, { method: 'POST', headers: otherAdmin.headers })).status, 404);
  assert.notEqual((await studentRow(removedId)).deleted_at, null);
  assert.equal((await fetch(`${baseUrl}/${removedId}/restore`, { method: 'POST', headers: admin.headers })).status, 200);
  assert.equal((await studentRow(removedId)).deleted_at, null);
  assert.deepEqual(await membership(removedId), { class_name: 'Primary 4', status: 'removed' },
    'restore does not silently reinstate the student into the active roster');

  // Roster removal is the class teacher's tool: it does not soft-delete the student.
  assert.equal((await decide(classTeacher, id, { action: 'remove' })).status, 200);
  assert.equal((await studentRow(id)).deleted_at, null);
  assert.deepEqual(await membership(id), { class_name: 'Primary 4', status: 'removed' });
});

// ── 7. removal and undo ownership ───────────────────────────────────────────────────────────────
test('undo-removal keeps ownership, academic-year and class-scope checks and is distinct from reinstate', async () => {
  const sfx = randomUUID();
  const school = await makeSchool(sfx, 'undo');
  await setCurrentYear(school, `RA-${sfx.slice(0, 6)}-1`);
  const owner = await makeUser({ role: 'teacher', school, label: 'owner', suffix: sfx });
  const peer = await makeUser({ role: 'teacher', school, label: 'peer', suffix: sfx });
  const admin = await makeUser({ role: 'admin', school, label: 'undo-admin', suffix: sfx });
  for (const t of [owner, peer]) await assign(t, school, 'Primary 4', 'class_teacher');

  // own removal can be undone, and shows up in my-removals until then
  const own = await makeStudent(school, 'Primary 4', `UNDO Own ${sfx}`);
  assert.equal((await decide(owner, own, { action: 'remove' })).status, 200);
  const mine = ((await (await get(owner, '/report-roster/my-removals')).json()) as { students: Array<{ id: string }> }).students.map(s => s.id);
  assert.deepEqual(mine, [own]);
  const peersView = ((await (await get(peer, '/report-roster/my-removals')).json()) as { students: Array<{ id: string }> }).students;
  assert.deepEqual(peersView, [], 'a peer class teacher does not see someone else\'s removals');
  assert.equal((await decide(owner, own, { action: 'undo_remove' })).status, 200);
  assert.deepEqual(await membership(own), { class_name: 'Primary 4', status: 'active' });
  assert.deepEqual((await eventTypes(own)).map(e => [e.event_type, e.details.reason]), [['removed', 'teacher_decision'], ['reinstated', 'teacher_correction']]);

  // ownership: a peer class teacher of the same class cannot undo it; neither can undo an admin's removal
  const peerTarget = await makeStudent(school, 'Primary 4', `UNDO Peer ${sfx}`);
  assert.equal((await decide(owner, peerTarget, { action: 'remove' })).status, 200);
  assert.equal((await decide(peer, peerTarget, { action: 'undo_remove' })).status, 403);
  assert.deepEqual(await membership(peerTarget), { class_name: 'Primary 4', status: 'removed' });

  const adminRemoved = await makeStudent(school, 'Primary 4', `UNDO Admin ${sfx}`);
  assert.equal((await decide(admin, adminRemoved, { action: 'remove' })).status, 200);
  assert.equal((await decide(owner, adminRemoved, { action: 'undo_remove' })).status, 403, 'an administrator\'s removal is not the teacher\'s to undo');
  assert.deepEqual(await membership(adminRemoved), { class_name: 'Primary 4', status: 'removed' });

  // administrators cannot use undo_remove at all (400: they must use reinstate, its distinct correction)
  assert.equal((await decide(admin, adminRemoved, { action: 'undo_remove' })).status, 400);
  assert.equal((await decide(admin, adminRemoved, { action: 'reinstate' })).status, 200);
  assert.deepEqual(await membership(adminRemoved), { class_name: 'Primary 4', status: 'active' });

  // not removed => nothing to undo
  assert.equal((await decide(owner, own, { action: 'undo_remove' })).status, 409);

  // academic year: a removal from an earlier academic year is no longer undoable
  const stale = await makeStudent(school, 'Primary 4', `UNDO Stale ${sfx}`);
  assert.equal((await decide(owner, stale, { action: 'remove' })).status, 200);
  await setCurrentYear(school, `RA-${sfx.slice(0, 6)}-2`);
  assert.equal((await decide(owner, stale, { action: 'undo_remove' })).status, 403, 'removal from a previous academic year');
  assert.deepEqual(await membership(stale), { class_name: 'Primary 4', status: 'removed' });
  assert.equal((await get(owner, '/report-roster/my-removals')).status, 200);
  const staleListed = ((await (await get(owner, '/report-roster/my-removals')).json()) as { students: Array<{ id: string }> }).students.map(s => s.id);
  assert.ok(!staleListed.includes(stale), 'my-removals lists only removals the teacher can still undo');

  // class scope: after the approval is revoked the teacher can no longer undo their own removal
  const revoked = await makeStudent(school, 'Primary 4', `UNDO Revoked ${sfx}`);
  assert.equal((await decide(owner, revoked, { action: 'remove' })).status, 200);
  await query(`UPDATE teacher_assignments SET status='inactive' WHERE user_id=$1`, [owner.id]);
  assert.equal((await decide(owner, revoked, { action: 'undo_remove' })).status, 403);
  assert.deepEqual(await membership(revoked), { class_name: 'Primary 4', status: 'removed' });
  assert.equal((await get(owner, '/report-roster/my-removals')).status, 403);
  // ... while the administrator's distinct reinstatement still works
  assert.equal((await decide(admin, revoked, { action: 'reinstate' })).status, 200);
});

test('undo-removal respects class scope when the student is outside the teacher\'s approved class', async () => {
  const sfx = randomUUID();
  const school = await makeSchool(sfx, 'undo2');
  await setCurrentYear(school, `RA-${sfx.slice(0, 6)}-1`);
  const teacher = await makeUser({ role: 'teacher', school, label: 'u2', suffix: sfx });
  await assign(teacher, school, 'Primary 4', 'class_teacher');
  const p4 = await makeStudent(school, 'Primary 4', `U2 P4 ${sfx}`);
  assert.equal((await decide(teacher, p4, { action: 'remove' })).status, 200);
  // an administrator moves the removed membership's class (data correction); the teacher is no longer in scope
  await query(`UPDATE report_roster_memberships SET class_name='Primary 5' WHERE student_id=$1`, [p4]);
  assert.equal((await decide(teacher, p4, { action: 'undo_remove' })).status, 404);
  assert.deepEqual(await membership(p4), { class_name: 'Primary 5', status: 'removed' });
});

// ── 8. promotion, demotion, retention, reinstatement ────────────────────────────────────────────
test('promotion, demotion, retention and reinstatement: decisions can be revisited, history preserved, class scope kept', async () => {
  const sfx = randomUUID();
  const school = await makeSchool(sfx, 'dec');
  await setCurrentYear(school, `RA-${sfx.slice(0, 6)}-1`);
  const teacher = await makeUser({ role: 'teacher', school, label: 'dec', suffix: sfx });
  const admin = await makeUser({ role: 'admin', school, label: 'dec-admin', suffix: sfx });
  await assign(teacher, school, 'Primary 4', 'class_teacher');
  await assign(teacher, school, 'Primary 3', 'class_teacher');

  const promoted = await makeStudent(school, 'Primary 4', `DEC Promoted ${sfx}`);
  const demoted = await makeStudent(school, 'Primary 4', `DEC Demoted ${sfx}`);
  const retained = await makeStudent(school, 'Primary 4', `DEC Retained ${sfx}`);
  const removed = await makeStudent(school, 'Primary 4', `DEC Removed ${sfx}`);

  assert.equal((await decide(teacher, promoted, { action: 'promote', expected_class_name: 'Primary 4' })).status, 200);
  assert.deepEqual(await membership(promoted), { class_name: 'Primary 5', status: 'active' });
  assert.equal((await decide(teacher, promoted, { action: 'promote' })).status, 404, 'Primary 5 is outside the approved classes, so the student is out of scope');

  assert.equal((await decide(teacher, demoted, { action: 'demote', expected_class_name: 'Primary 4' })).status, 200);
  assert.deepEqual(await membership(demoted), { class_name: 'Primary 3', status: 'active' });
  assert.equal((await decide(teacher, demoted, { action: 'demote' })).status, 200, 'Primary 3 is also approved, so the teacher can still act');
  assert.deepEqual(await membership(demoted), { class_name: 'Primary 2', status: 'active' });
  assert.equal((await decide(teacher, demoted, { action: 'demote' })).status, 404, 'Primary 2 is outside the approved classes');

  assert.equal((await decide(teacher, retained, { action: 'retain' })).status, 200);
  assert.deepEqual(await membership(retained), { class_name: 'Primary 4', status: 'active' });
  assert.equal((await decide(teacher, retained, { action: 'remove' })).status, 409, 'removal is refused while another decision stands');
  assert.equal((await decide(teacher, retained, { action: 'retain', expected_class_name: 'Primary 4' })).status, 409, 'a repeated retain changes nothing');
  assert.equal((await decide(teacher, retained, { action: 'demote', expected_class_name: 'Primary 4' })).status, 200, 'a retained student can still be demoted');
  assert.equal((await decide(teacher, retained, { action: 'promote', expected_class_name: 'Primary 3' })).status, 200, 'and promoted again');
  assert.deepEqual(await membership(retained), { class_name: 'Primary 4', status: 'active' });

  assert.equal((await decide(teacher, removed, { action: 'remove' })).status, 200);
  assert.equal((await decide(teacher, removed, { action: 'reinstate' })).status, 200);
  assert.deepEqual(await membership(removed), { class_name: 'Primary 4', status: 'active' });
  assert.equal((await decide(teacher, removed, { action: 'reinstate' })).status, 409, 'reinstating an active student is refused');

  // history is append-only and records who acted
  assert.deepEqual((await eventTypes(removed)).map(e => [e.event_type, e.details.actor_role]), [['removed', 'teacher'], ['reinstated', 'teacher']]);
  assert.deepEqual((await eventTypes(retained)).map(e => e.event_type), ['retained', 'class_changed', 'class_changed']);
  // The student record, class on the student row and scores are untouched by roster decisions.
  assert.equal((await studentRow(promoted)).class_name, 'Primary 4');
  assert.equal((await studentRow(promoted)).deleted_at, null);
  // Administrators keep full progression authority, including moves outside any assignment.
  assert.equal((await decide(admin, promoted, { action: 'demote' })).status, 200);
  assert.deepEqual(await membership(promoted), { class_name: 'Primary 4', status: 'active' });
});

test('an approval revoked mid-flight stops teacher decisions immediately; re-approval restores only that class', async () => {
  const sfx = randomUUID();
  const school = await makeSchool(sfx, 'rev');
  const teacher = await makeUser({ role: 'teacher', school, label: 'rev', suffix: sfx, legacyClass: 'Primary 4', legacyNames: ['Primary 4'] });
  await assign(teacher, school, 'Primary 4', 'class_teacher');
  const a = await makeStudent(school, 'Primary 4', `REV A ${sfx}`);
  const b = await makeStudent(school, 'Primary 4', `REV B ${sfx}`);
  assert.equal((await decide(teacher, a, { action: 'retain' })).status, 200);

  await query(`UPDATE teacher_assignments SET status='inactive' WHERE user_id=$1`, [teacher.id]);
  assert.equal((await roster(teacher)).status, 403);
  assert.equal((await decide(teacher, b, { action: 'retain' })).status, 403, 'legacy fields do not keep the teacher in');
  assert.deepEqual(await eventTypes(b), []);

  await query(`UPDATE teacher_assignments SET status='approved' WHERE user_id=$1`, [teacher.id]);
  assert.equal((await decide(teacher, b, { action: 'retain' })).status, 200);
});

// ── 9. positive administrator access ────────────────────────────────────────────────────────────
test('administrators keep full student and roster access, pinned to their school unless global', async () => {
  const sfx = randomUUID();
  const schoolA = await makeSchool(sfx, 'adA');
  const schoolB = await makeSchool(sfx, 'adB');
  const adminA = await makeUser({ role: 'admin', school: schoolA, label: 'adA', suffix: sfx });
  const globalAdmin = await makeUser({ role: 'admin', school: null, label: 'adG', suffix: sfx });
  const a4 = await makeStudent(schoolA, 'Primary 4', `AD A4 ${sfx}`);
  const a5 = await makeStudent(schoolA, 'Primary 5', `AD A5 ${sfx}`);
  const b4 = await makeStudent(schoolB, 'Primary 4', `AD B4 ${sfx}`);

  assert.deepEqual((await roster(adminA)).ids, [a4, a5].sort(), 'a school-bound admin sees every class of their school');
  assert.equal((await get(adminA, `/${a5}`)).status, 200);
  assert.equal((await get(adminA, `/${b4}`)).status, 404, 'but not another school');

  const created = await fetch(baseUrl, { method: 'POST', headers: adminA.headers, body: JSON.stringify({ full_name: `AD Create ${sfx}`, class_name: 'Primary 3', school_code: schoolA }) });
  assert.equal(created.status, 201, 'admin can create in any class of their school');
  const createdOther = await fetch(baseUrl, { method: 'POST', headers: adminA.headers, body: JSON.stringify({ full_name: `AD Create B ${sfx}`, class_name: 'Primary 3', school_code: schoolB }) });
  assert.equal(createdOther.status, 403, 'a school-bound admin cannot create in another school');

  assert.equal((await fetch(`${baseUrl}/${a5}`, { method: 'PUT', headers: adminA.headers, body: JSON.stringify({ full_name: `AD Edited ${sfx}` }) })).status, 200);
  assert.equal((await fetch(`${baseUrl}/${b4}`, { method: 'PUT', headers: adminA.headers, body: JSON.stringify({ full_name: 'Xx Denied' }) })).status, 404);

  // promote -> demote voids the decision -> retain decides the year again
  assert.equal((await decide(adminA, a4, { action: 'promote' })).status, 200);
  assert.deepEqual(await membership(a4), { class_name: 'Primary 5', status: 'active' });
  assert.equal((await decide(adminA, a4, { action: 'demote' })).status, 200);
  assert.deepEqual(await membership(a4), { class_name: 'Primary 4', status: 'active' });
  assert.equal((await decide(adminA, a4, { action: 'retain' })).status, 200);
  assert.deepEqual(await membership(a4), { class_name: 'Primary 4', status: 'active' });
  assert.equal((await decide(adminA, a5, { action: 'remove' })).status, 200);
  assert.equal((await decide(adminA, a5, { action: 'reinstate' })).status, 200);
  assert.equal((await decide(adminA, b4, { action: 'promote' })).status, 403, 'a school-bound admin cannot decide in another school');

  assert.equal((await roster(adminA, undefined, 'secondary')).status, 403, 'a school-bound admin cannot browse another school by parameter');
  assert.equal((await get(globalAdmin, `/${b4}`)).status, 200, 'a global admin can open a student in any school');
  assert.equal((await fetch(`${baseUrl}/${b4}`, { method: 'DELETE', headers: globalAdmin.headers })).status, 200);
  assert.equal((await fetch(`${baseUrl}/${b4}/restore`, { method: 'POST', headers: globalAdmin.headers })).status, 200);
});

// ── 10. reinstate must not bypass removal ownership ─────────────────────────────────────────────
test('reinstate reverses a removal, so a teacher may reinstate only their own current-year removal in an approved class', async () => {
  const sfx = randomUUID();
  const school = await makeSchool(sfx, 'rein');
  await setCurrentYear(school, `RA-${sfx.slice(0, 6)}-1`);
  const owner = await makeUser({ role: 'teacher', school, label: 'rein-owner', suffix: sfx });
  const peer = await makeUser({ role: 'teacher', school, label: 'rein-peer', suffix: sfx });
  const admin = await makeUser({ role: 'admin', school, label: 'rein-admin', suffix: sfx });
  for (const t of [owner, peer]) await assign(t, school, 'Primary 4', 'class_teacher');

  // teacher-owned removal: the owner may reinstate; history and audit are written
  const own = await makeStudent(school, 'Primary 4', `REIN Own ${sfx}`);
  assert.equal((await decide(owner, own, { action: 'remove' })).status, 200);
  assert.equal((await decide(owner, own, { action: 'reinstate' })).status, 200);
  assert.deepEqual(await membership(own), { class_name: 'Primary 4', status: 'active' });
  assert.deepEqual((await eventTypes(own)).map(e => [e.event_type, e.details.actor_role]), [['removed', 'teacher'], ['reinstated', 'teacher']]);
  const audit = (await query(`SELECT action FROM audit_log WHERE entity='student' AND entity_id=$1 ORDER BY id`, [own])).rows.map(r => r.action);
  assert.deepEqual(audit, ['remove_report_roster_membership', 'reinstate_report_roster_membership']);

  // peer-teacher removal: another class teacher of the same class is denied, state unchanged
  const peerRemoved = await makeStudent(school, 'Primary 4', `REIN Peer ${sfx}`);
  assert.equal((await decide(owner, peerRemoved, { action: 'remove' })).status, 200);
  assert.equal((await decide(peer, peerRemoved, { action: 'reinstate' })).status, 403);
  assert.deepEqual(await membership(peerRemoved), { class_name: 'Primary 4', status: 'removed' });
  assert.deepEqual((await eventTypes(peerRemoved)).map(e => e.event_type), ['removed'], 'a denied reinstate appends no history');

  // administrator-owned removal: the teacher is denied; the administrator may reinstate
  const adminRemoved = await makeStudent(school, 'Primary 4', `REIN Admin ${sfx}`);
  assert.equal((await decide(admin, adminRemoved, { action: 'remove' })).status, 200);
  assert.equal((await decide(owner, adminRemoved, { action: 'reinstate' })).status, 403);
  assert.deepEqual(await membership(adminRemoved), { class_name: 'Primary 4', status: 'removed' });
  assert.equal((await decide(admin, adminRemoved, { action: 'reinstate' })).status, 200);
  assert.deepEqual(await membership(adminRemoved), { class_name: 'Primary 4', status: 'active' });
  assert.equal((await decide(admin, peerRemoved, { action: 'reinstate' })).status, 200, 'administrators may handle any removal in their school');

  // wrong academic year: the teacher's own earlier-year removal is no longer theirs to reinstate
  const stale = await makeStudent(school, 'Primary 4', `REIN Stale ${sfx}`);
  assert.equal((await decide(owner, stale, { action: 'remove' })).status, 200);
  await setCurrentYear(school, `RA-${sfx.slice(0, 6)}-2`);
  assert.equal((await decide(owner, stale, { action: 'reinstate' })).status, 403);
  assert.deepEqual(await membership(stale), { class_name: 'Primary 4', status: 'removed' });
  assert.equal((await decide(admin, stale, { action: 'reinstate' })).status, 200);

  // out-of-scope class: own removal, but the student is now outside the approved class
  const moved = await makeStudent(school, 'Primary 4', `REIN Moved ${sfx}`);
  assert.equal((await decide(owner, moved, { action: 'remove' })).status, 200);
  await query(`UPDATE report_roster_memberships SET class_name='Primary 5' WHERE student_id=$1`, [moved]);
  assert.equal((await decide(owner, moved, { action: 'reinstate' })).status, 404);
  assert.deepEqual(await membership(moved), { class_name: 'Primary 5', status: 'removed' });

  // revoked approval: own removal, assignment withdrawn
  const revokedTarget = await makeStudent(school, 'Primary 4', `REIN Revoked ${sfx}`);
  assert.equal((await decide(peer, revokedTarget, { action: 'remove' })).status, 200);
  await query(`UPDATE teacher_assignments SET status='inactive' WHERE user_id=$1`, [peer.id]);
  assert.equal((await decide(peer, revokedTarget, { action: 'reinstate' })).status, 403);

  // undo_remove is unchanged and still distinct: same ownership rule, its own audit action
  const undoTarget = await makeStudent(school, 'Primary 4', `REIN Undo ${sfx}`);
  assert.equal((await decide(owner, undoTarget, { action: 'remove' })).status, 200);
  assert.equal((await decide(owner, undoTarget, { action: 'undo_remove' })).status, 200);
  const undoAudit = (await query(`SELECT action FROM audit_log WHERE entity='student' AND entity_id=$1 ORDER BY id`, [undoTarget])).rows.map(r => r.action);
  assert.deepEqual(undoAudit, ['remove_report_roster_membership', 'undo_remove_report_roster_membership']);
});
),
    'new physical student records receive a generated school-scoped admission number',
  );
  const persistedAdmission = await query('SELECT admission_number FROM students WHERE id=$1', [createdId]);
  assert.equal(persistedAdmission.rows[0]?.admission_number, createdBody.student.admission_number);
  assert.deepEqual(await membership(createdId), { class_name: 'Primary 4', status: 'active' });
  const createP5 = await fetch(baseUrl, {
    method: 'POST', headers: teacher.headers,
    body: JSON.stringify({ full_name: `CT Denied P5 ${sfx}`, class_name: 'Primary 5', school_code: school }),
  });
  assert.equal(createP5.status, 403);
  const createElsewhere = await fetch(baseUrl, {
    method: 'POST', headers: teacher.headers,
    body: JSON.stringify({ full_name: `CT Denied School ${sfx}`, class_name: 'Primary 4', school_code: 'secondary' }),
  });
  assert.equal(createElsewhere.status, 403);
  const createWithParent = await fetch(baseUrl, {
    method: 'POST', headers: teacher.headers,
    body: JSON.stringify({ full_name: `CT Parent ${sfx}`, class_name: 'Primary 4', school_code: school, parent_phone: '08000000000' }),
  });
  assert.equal(createWithParent.status, 403, 'parent account creation stays administrator-only');
  assert.equal((await query(`SELECT count(*)::int AS n FROM students WHERE full_name LIKE $1`, [`CT Denied%${sfx}`])).rows[0].n, 0);
  assert.equal((await query(`SELECT count(*)::int AS n FROM students WHERE full_name=$1`, [`CT Parent ${sfx}`])).rows[0].n, 0);

  // edit: own class yes (and class_name is never moved); other class no
  const edited = await fetch(`${baseUrl}/${p4[0]}`, {
    method: 'PUT', headers: teacher.headers,
    body: JSON.stringify({ full_name: `CT Renamed ${sfx}`, class_name: 'Primary 5', school_code: 'secondary' }),
  });
  assert.equal(edited.status, 200);
  assert.deepEqual(
    { name: (await studentRow(p4[0])).full_name, cls: (await studentRow(p4[0])).class_name, school: (await studentRow(p4[0])).school_code },
    { name: `CT Renamed ${sfx}`, cls: 'Primary 4', school },
    'a teacher edit renames but never moves the student',
  );
  const editedP5 = await fetch(`${baseUrl}/${p5}`, { method: 'PUT', headers: teacher.headers, body: JSON.stringify({ full_name: 'Hijack' }) });
  assert.equal(editedP5.status, 403);
  assert.equal((await studentRow(p5)).full_name, `CT P5 ${sfx}`);

  // decisions: every action inside the approved class, none outside it
  for (const action of ALL_DECISIONS) {
    assert.equal((await decide(teacher, p5, { action })).status, 404, `${action} in Primary 5 is refused`);
  }
  assert.deepEqual(await membership(p5), { class_name: 'Primary 5', status: 'active' });
  assert.deepEqual(await eventTypes(p5), []);
  assert.equal((await decide(teacher, p4[1], { action: 'promote', expected_class_name: 'Primary 4' })).status, 200);
  assert.deepEqual(await membership(p4[1]), { class_name: 'Primary 5', status: 'active' });
});

// ── 2. subject teacher ──────────────────────────────────────────────────────────────────────────
test('subject teacher: read-only roster of the approved (class, subject) scope; no CRUD, no decisions, no removals view', async () => {
  const sfx = randomUUID();
  const school = await makeSchool(sfx, 'st');
  const maths = await makeSubject(school, `Maths ${sfx.slice(0, 6)}`);
  const teacher = await makeUser({ role: 'teacher', school, label: 'st', suffix: sfx, legacyClass: null, legacyNames: ['Primary 4', 'Primary 5'] });
  await assign(teacher, school, 'Primary 4', 'subject_teacher', maths);
  const p4 = await makeStudent(school, 'Primary 4', `ST P4 ${sfx}`);
  const p5 = await makeStudent(school, 'Primary 5', `ST P5 ${sfx}`);

  const listed = await roster(teacher);
  assert.equal(listed.status, 200);
  assert.deepEqual(listed.ids, [p4], 'only the class of the approved subject assignment');
  assert.equal((await roster(teacher, 'Primary 5')).status, 403);

  const detail = await get(teacher, `/${p4}`);
  assert.equal(detail.status, 200);
  const student = ((await detail.json()) as { student: Record<string, unknown> }).student;
  assert.equal(student.gender, undefined, 'subject-only teachers receive the minimal row');
  assert.equal(student.can_manage_roster, false, 'subject-only teachers cannot manage physical roster decisions');
  assert.equal(student.date_of_birth, undefined);
  assert.equal((await get(teacher, `/${p5}`)).status, 404);

  const create = await fetch(baseUrl, { method: 'POST', headers: teacher.headers, body: JSON.stringify({ full_name: `ST Create ${sfx}`, class_name: 'Primary 4', school_code: school }) });
  assert.equal(create.status, 403);
  const edit = await fetch(`${baseUrl}/${p4}`, { method: 'PUT', headers: teacher.headers, body: JSON.stringify({ full_name: 'ST Edit' }) });
  assert.equal(edit.status, 403);
  assert.equal((await fetch(`${baseUrl}/${p4}`, { method: 'DELETE', headers: teacher.headers })).status, 403);
  for (const action of ALL_DECISIONS) assert.equal((await decide(teacher, p4, { action })).status, 403, `${action}`);
  assert.equal((await get(teacher, '/report-roster/my-removals')).status, 403);
  assert.deepEqual(await membership(p4), { class_name: 'Primary 4', status: 'active' });
  assert.deepEqual(await eventTypes(p4), []);
  assert.equal((await studentRow(p4)).full_name, `ST P4 ${sfx}`);
  assert.equal((await studentRow(p4)).deleted_at, null);
});

// ── 3. mixed role ───────────────────────────────────────────────────────────────────────────────
test('mixed-role teacher: no roster, student or progression authority until the account is converted to one role', async () => {
  const sfx = randomUUID();
  const school = await makeSchool(sfx, 'mx');
  const maths = await makeSubject(school, `Maths ${sfx.slice(0, 6)}`);
  const teacher = await makeUser({ role: 'teacher', school, label: 'mx', suffix: sfx, legacyClass: 'Primary 4' });
  await assign(teacher, school, 'Primary 4', 'class_teacher');
  await assign(teacher, school, 'Primary 5', 'subject_teacher', maths);
  const p4 = await makeStudent(school, 'Primary 4', `MX P4 ${sfx}`);
  const p5 = await makeStudent(school, 'Primary 5', `MX P5 ${sfx}`);
  const p2 = await makeStudent(school, 'Primary 2', `MX P2 ${sfx}`);

  assert.equal((await roster(teacher)).status, 403, 'mixed-role account receives no combined roster');
  for (const cls of ['Primary 4', 'Primary 5', 'Primary 2']) {
    assert.equal((await roster(teacher, cls)).status, 403, `no roster access to ${cls}`);
  }
  for (const id of [p4, p5, p2]) assert.equal((await get(teacher, `/${id}`)).status, 403);

  const mk = (cls: string, name: string) => fetch(baseUrl, { method: 'POST', headers: teacher.headers, body: JSON.stringify({ full_name: `${name} ${sfx}`, class_name: cls, school_code: school }) });
  for (const cls of ['Primary 4', 'Primary 5', 'Primary 2']) assert.equal((await mk(cls, 'MX Create')).status, 403);
  for (const id of [p4, p5, p2]) {
    assert.equal((await fetch(`${baseUrl}/${id}`, { method: 'PUT', headers: teacher.headers, body: JSON.stringify({ full_name: 'Xx Denied' }) })).status, 403);
    for (const action of ['promote', 'retain', 'demote', 'remove']) {
      assert.equal((await decide(teacher, id, { action })).status, 403, `${action} denied for mixed-role account`);
    }
  }
  assert.deepEqual(await membership(p4), { class_name: 'Primary 4', status: 'active' });
  assert.deepEqual(await membership(p5), { class_name: 'Primary 5', status: 'active' });
  assert.deepEqual(await membership(p2), { class_name: 'Primary 2', status: 'active' });
  for (const id of [p4, p5, p2]) assert.deepEqual(await eventTypes(id), []);
});
// ── 4. inactive / pending / unassigned / legacy-only ───────────────────────────────────────────
test('pending, inactive, review-required, rejected, unassigned and legacy-only teachers are denied everything', async () => {
  const sfx = randomUUID();
  const school = await makeSchool(sfx, 'dn');
  const maths = await makeSubject(school, `Maths ${sfx.slice(0, 6)}`);
  const target = await makeStudent(school, 'Primary 4', `DN Target ${sfx}`);
  const legacy = { legacyClass: 'Primary 4', legacyNames: ['Primary 4'] };

  const denied: Array<[string, Actor]> = [];
  for (const status of ['pending', 'inactive', 'review_required', 'rejected']) {
    const u = await makeUser({ role: 'teacher', school, label: `ct-${status}`, suffix: sfx, ...legacy });
    await assign(u, school, 'Primary 4', 'class_teacher', null, status);
    denied.push([`class_teacher ${status}`, u]);
    const s = await makeUser({ role: 'teacher', school, label: `st-${status}`, suffix: sfx, ...legacy });
    await assign(s, school, 'Primary 4', 'subject_teacher', maths, status);
    denied.push([`subject_teacher ${status}`, s]);
  }
  denied.push(['unassigned', await makeUser({ role: 'teacher', school, label: 'none', suffix: sfx })]);
  denied.push(['legacy-only', await makeUser({ role: 'teacher', school, label: 'legacy', suffix: sfx, ...legacy })]);
  // Legacy-only including the legacy subject tables.
  const legacyTables = await makeUser({ role: 'teacher', school, label: 'legacy-tables', suffix: sfx, ...legacy });
  await query('INSERT INTO teacher_subjects(user_id,subject_id) VALUES($1,$2)', [legacyTables.id, maths]);
  denied.push(['legacy tables only', legacyTables]);

  for (const [name, actor] of denied) {
    assert.equal((await roster(actor)).status, 403, `${name}: roster`);
    assert.equal((await roster(actor, 'Primary 4')).status, 403, `${name}: roster for the legacy class`);
    assert.equal((await get(actor, `/${target}`)).status, 403, `${name}: detail`);
    const create = await fetch(baseUrl, { method: 'POST', headers: actor.headers, body: JSON.stringify({ full_name: `DN Create ${name} ${sfx}`, class_name: 'Primary 4', school_code: school }) });
    assert.equal(create.status, 403, `${name}: create`);
    assert.equal((await fetch(`${baseUrl}/${target}`, { method: 'PUT', headers: actor.headers, body: JSON.stringify({ full_name: 'Xx Denied' }) })).status, 403, `${name}: edit`);
    assert.equal((await fetch(`${baseUrl}/${target}`, { method: 'DELETE', headers: actor.headers })).status, 403, `${name}: delete`);
    for (const action of ALL_DECISIONS) assert.equal((await decide(actor, target, { action })).status, 403, `${name}: ${action}`);
    assert.equal((await get(actor, '/report-roster/my-removals')).status, 403, `${name}: my-removals`);
  }
  assert.equal((await query(`SELECT count(*)::int AS n FROM students WHERE full_name LIKE 'DN Create%' AND school_code=$1`, [school])).rows[0].n, 0);
  assert.deepEqual(await membership(target), { class_name: 'Primary 4', status: 'active' });
  assert.deepEqual(await eventTypes(target), []);
  assert.equal((await studentRow(target)).full_name, `DN Target ${sfx}`);
  assert.equal((await studentRow(target)).deleted_at, null);

  // A deactivated account is refused at the door, whatever its approved assignments say.
  const inactiveAccount = await makeUser({ role: 'teacher', school, label: 'acct-off', suffix: sfx, active: false });
  await assign(inactiveAccount, school, 'Primary 4', 'class_teacher');
  assert.ok([401, 403].includes((await roster(inactiveAccount)).status), 'inactive account cannot use the API');
  assert.ok([401, 403].includes((await decide(inactiveAccount, target, { action: 'retain' })).status));
  assert.deepEqual(await eventTypes(target), []);
});

// ── 5. cross-class and cross-school ─────────────────────────────────────────────────────────────
test('cross-class and cross-school denial; rosters and decisions never leak between schools', async () => {
  const sfx = randomUUID();
  const schoolA = await makeSchool(sfx, 'xa');
  const schoolB = await makeSchool(sfx, 'xb');
  const teacherA = await makeUser({ role: 'teacher', school: schoolA, label: 'xa', suffix: sfx });
  const teacherB = await makeUser({ role: 'teacher', school: schoolB, label: 'xb', suffix: sfx });
  await assign(teacherA, schoolA, 'Primary 4', 'class_teacher');
  await assign(teacherB, schoolB, 'Primary 4', 'class_teacher');
  const a4 = await makeStudent(schoolA, 'Primary 4', `XA P4 ${sfx}`);
  const a5 = await makeStudent(schoolA, 'Primary 5', `XA P5 ${sfx}`);
  const b4 = await makeStudent(schoolB, 'Primary 4', `XB P4 ${sfx}`);

  // a school_code query parameter cannot widen a teacher's scope
  const widened = await roster(teacherA, undefined, schoolB);
  assert.equal(widened.status, 200);
  assert.deepEqual(widened.ids, [a4], 'teacher A sees school A, Primary 4, whatever school_code is requested');
  assert.deepEqual((await roster(teacherB)).ids, [b4]);

  assert.equal((await get(teacherA, `/${b4}`)).status, 404);
  assert.equal((await get(teacherA, `/${a5}`)).status, 404, 'cross-class read');
  for (const action of ALL_DECISIONS) {
    assert.equal((await decide(teacherA, b4, { action })).status, 404, `cross-school ${action}`);
    assert.equal((await decide(teacherA, a5, { action })).status, 404, `cross-class ${action}`);
  }
  assert.equal((await fetch(`${baseUrl}/${b4}`, { method: 'PUT', headers: teacherA.headers, body: JSON.stringify({ full_name: 'Xx Denied' }) })).status, 403);
  const createInB = await fetch(baseUrl, { method: 'POST', headers: teacherA.headers, body: JSON.stringify({ full_name: `XA Into B ${sfx}`, class_name: 'Primary 4', school_code: schoolB }) });
  assert.equal(createInB.status, 403);
  for (const id of [a4, a5, b4]) assert.deepEqual(await eventTypes(id), []);
  assert.equal((await studentRow(b4)).full_name, `XB P4 ${sfx}`);
});

test('cross-school progression (Primary 6 -> JSS 1) is administrator-only, even for the class teacher of Primary 6', async () => {
  const sfx = randomUUID();
  // The crossing is keyed on the real school codes configured by the application.
  await query(`INSERT INTO schools(code,name) VALUES('primary','Primary') ON CONFLICT(code) DO NOTHING`);
  await query(`INSERT INTO schools(code,name) VALUES('secondary','Secondary') ON CONFLICT(code) DO NOTHING`);
  await query(`INSERT INTO classes(school_code,name) VALUES('primary','Primary 6'),('secondary','JSS 1') ON CONFLICT(school_code,name) DO NOTHING`);
  const teacher = await makeUser({ role: 'teacher', school: 'primary', label: 'p6', suffix: sfx });
  await assign(teacher, 'primary', 'Primary 6', 'class_teacher');
  const admin = await makeUser({ role: 'admin', school: 'primary', label: 'p6-admin', suffix: sfx });
  const name = `P6 Crossing ${sfx}`;
  const id = await makeStudent('primary', 'Primary 6', name);

  const refused = await decide(teacher, id, { action: 'promote', expected_class_name: 'Primary 6' });
  assert.equal(refused.status, 403);
  assert.deepEqual(await membership(id), { class_name: 'Primary 6', status: 'active' });
  assert.deepEqual(await eventTypes(id), []);
  assert.equal((await query('SELECT count(*)::int AS n FROM students WHERE full_name=$1', [name])).rows[0].n, 1, 'a refused crossing creates no destination identity');
  // everything else in Primary 6 stays with the class teacher
  assert.equal((await decide(teacher, id, { action: 'retain', expected_class_name: 'Primary 6' })).status, 200);
  // Positive path with a fresh student.
  const id2 = await makeStudent('primary', 'Primary 6', `${name} admin`);
  const ok = await decide(admin, id2, { action: 'promote', expected_class_name: 'Primary 6' });
  assert.equal(ok.status, 200);
  assert.equal(((await ok.json()) as { cross_section: boolean }).cross_section, true);
});

// ── 6. CRUD scope, permanent deletion, restore ──────────────────────────────────────────────────
test('administrator deletion requires prior roster removal; teacher deletion remains forbidden and restore preserves history', async () => {
  const sfx = randomUUID();
  const school = await makeSchool(sfx, 'del');
  const otherSchool = await makeSchool(sfx, 'del2');
  const classTeacher = await makeUser({ role: 'teacher', school, label: 'del-ct', suffix: sfx, legacyClass: 'Primary 4' });
  await assign(classTeacher, school, 'Primary 4', 'class_teacher');
  const admin = await makeUser({ role: 'admin', school, label: 'del-admin', suffix: sfx });
  const otherAdmin = await makeUser({ role: 'admin', school: otherSchool, label: 'del-admin2', suffix: sfx });
  const id = await makeStudent(school, 'Primary 4', `DEL Student ${sfx}`);
  const removedId = await makeStudent(school, 'Primary 4', `DEL Removed Student ${sfx}`);
  await query("UPDATE report_roster_memberships SET status='removed', removed_at=now() WHERE student_id=$1", [removedId]);

  const teacherDelete = await fetch(`${baseUrl}/${id}`, { method: 'DELETE', headers: classTeacher.headers });
  assert.equal(teacherDelete.status, 403, 'a class teacher cannot delete, even in their own class');
  assert.equal((await studentRow(id)).deleted_at, null);
  assert.equal((await fetch(`${baseUrl}/${id}`, { method: 'DELETE', headers: admin.headers })).status, 200,
    'an administrator can delete an active student without the teacher roster-scope check');
  assert.notEqual((await studentRow(id)).deleted_at, null);
  assert.equal((await fetch(`${baseUrl}/${id}/restore`, { method: 'POST', headers: admin.headers })).status, 200);
  assert.equal((await studentRow(id)).deleted_at, null, 'admin restore keeps the active student recoverable');

  assert.equal((await fetch(`${baseUrl}/${removedId}`, { method: 'DELETE', headers: classTeacher.headers })).status, 403,
    'teacher remains unable to delete a removed student');
  assert.equal((await fetch(`${baseUrl}/${removedId}`, { method: 'DELETE', headers: otherAdmin.headers })).status, 404,
    'school-bound admin cannot delete another school student');
  assert.equal((await studentRow(removedId)).deleted_at, null);

  assert.equal((await fetch(`${baseUrl}/${removedId}`, { method: 'DELETE', headers: admin.headers })).status, 200,
    'administrator can delete a student whose active-roster membership was already removed');
  assert.notEqual((await studentRow(removedId)).deleted_at, null);
  assert.equal((await get(classTeacher, `/${removedId}`)).status, 404, 'deleted student is not visible to the teacher');
  assert.equal((await fetch(`${baseUrl}/${removedId}/restore`, { method: 'POST', headers: classTeacher.headers })).status, 403, 'teachers cannot restore');
  assert.equal((await fetch(`${baseUrl}/${removedId}/restore`, { method: 'POST', headers: otherAdmin.headers })).status, 404);
  assert.notEqual((await studentRow(removedId)).deleted_at, null);
  assert.equal((await fetch(`${baseUrl}/${removedId}/restore`, { method: 'POST', headers: admin.headers })).status, 200);
  assert.equal((await studentRow(removedId)).deleted_at, null);
  assert.deepEqual(await membership(removedId), { class_name: 'Primary 4', status: 'removed' },
    'restore does not silently reinstate the student into the active roster');

  // Roster removal is the class teacher's tool: it does not soft-delete the student.
  assert.equal((await decide(classTeacher, id, { action: 'remove' })).status, 200);
  assert.equal((await studentRow(id)).deleted_at, null);
  assert.deepEqual(await membership(id), { class_name: 'Primary 4', status: 'removed' });
});

// ── 7. removal and undo ownership ───────────────────────────────────────────────────────────────
test('undo-removal keeps ownership, academic-year and class-scope checks and is distinct from reinstate', async () => {
  const sfx = randomUUID();
  const school = await makeSchool(sfx, 'undo');
  await setCurrentYear(school, `RA-${sfx.slice(0, 6)}-1`);
  const owner = await makeUser({ role: 'teacher', school, label: 'owner', suffix: sfx });
  const peer = await makeUser({ role: 'teacher', school, label: 'peer', suffix: sfx });
  const admin = await makeUser({ role: 'admin', school, label: 'undo-admin', suffix: sfx });
  for (const t of [owner, peer]) await assign(t, school, 'Primary 4', 'class_teacher');

  // own removal can be undone, and shows up in my-removals until then
  const own = await makeStudent(school, 'Primary 4', `UNDO Own ${sfx}`);
  assert.equal((await decide(owner, own, { action: 'remove' })).status, 200);
  const mine = ((await (await get(owner, '/report-roster/my-removals')).json()) as { students: Array<{ id: string }> }).students.map(s => s.id);
  assert.deepEqual(mine, [own]);
  const peersView = ((await (await get(peer, '/report-roster/my-removals')).json()) as { students: Array<{ id: string }> }).students;
  assert.deepEqual(peersView, [], 'a peer class teacher does not see someone else\'s removals');
  assert.equal((await decide(owner, own, { action: 'undo_remove' })).status, 200);
  assert.deepEqual(await membership(own), { class_name: 'Primary 4', status: 'active' });
  assert.deepEqual((await eventTypes(own)).map(e => [e.event_type, e.details.reason]), [['removed', 'teacher_decision'], ['reinstated', 'teacher_correction']]);

  // ownership: a peer class teacher of the same class cannot undo it; neither can undo an admin's removal
  const peerTarget = await makeStudent(school, 'Primary 4', `UNDO Peer ${sfx}`);
  assert.equal((await decide(owner, peerTarget, { action: 'remove' })).status, 200);
  assert.equal((await decide(peer, peerTarget, { action: 'undo_remove' })).status, 403);
  assert.deepEqual(await membership(peerTarget), { class_name: 'Primary 4', status: 'removed' });

  const adminRemoved = await makeStudent(school, 'Primary 4', `UNDO Admin ${sfx}`);
  assert.equal((await decide(admin, adminRemoved, { action: 'remove' })).status, 200);
  assert.equal((await decide(owner, adminRemoved, { action: 'undo_remove' })).status, 403, 'an administrator\'s removal is not the teacher\'s to undo');
  assert.deepEqual(await membership(adminRemoved), { class_name: 'Primary 4', status: 'removed' });

  // administrators cannot use undo_remove at all (400: they must use reinstate, its distinct correction)
  assert.equal((await decide(admin, adminRemoved, { action: 'undo_remove' })).status, 400);
  assert.equal((await decide(admin, adminRemoved, { action: 'reinstate' })).status, 200);
  assert.deepEqual(await membership(adminRemoved), { class_name: 'Primary 4', status: 'active' });

  // not removed => nothing to undo
  assert.equal((await decide(owner, own, { action: 'undo_remove' })).status, 409);

  // academic year: a removal from an earlier academic year is no longer undoable
  const stale = await makeStudent(school, 'Primary 4', `UNDO Stale ${sfx}`);
  assert.equal((await decide(owner, stale, { action: 'remove' })).status, 200);
  await setCurrentYear(school, `RA-${sfx.slice(0, 6)}-2`);
  assert.equal((await decide(owner, stale, { action: 'undo_remove' })).status, 403, 'removal from a previous academic year');
  assert.deepEqual(await membership(stale), { class_name: 'Primary 4', status: 'removed' });
  assert.equal((await get(owner, '/report-roster/my-removals')).status, 200);
  const staleListed = ((await (await get(owner, '/report-roster/my-removals')).json()) as { students: Array<{ id: string }> }).students.map(s => s.id);
  assert.ok(!staleListed.includes(stale), 'my-removals lists only removals the teacher can still undo');

  // class scope: after the approval is revoked the teacher can no longer undo their own removal
  const revoked = await makeStudent(school, 'Primary 4', `UNDO Revoked ${sfx}`);
  assert.equal((await decide(owner, revoked, { action: 'remove' })).status, 200);
  await query(`UPDATE teacher_assignments SET status='inactive' WHERE user_id=$1`, [owner.id]);
  assert.equal((await decide(owner, revoked, { action: 'undo_remove' })).status, 403);
  assert.deepEqual(await membership(revoked), { class_name: 'Primary 4', status: 'removed' });
  assert.equal((await get(owner, '/report-roster/my-removals')).status, 403);
  // ... while the administrator's distinct reinstatement still works
  assert.equal((await decide(admin, revoked, { action: 'reinstate' })).status, 200);
});

test('undo-removal respects class scope when the student is outside the teacher\'s approved class', async () => {
  const sfx = randomUUID();
  const school = await makeSchool(sfx, 'undo2');
  await setCurrentYear(school, `RA-${sfx.slice(0, 6)}-1`);
  const teacher = await makeUser({ role: 'teacher', school, label: 'u2', suffix: sfx });
  await assign(teacher, school, 'Primary 4', 'class_teacher');
  const p4 = await makeStudent(school, 'Primary 4', `U2 P4 ${sfx}`);
  assert.equal((await decide(teacher, p4, { action: 'remove' })).status, 200);
  // an administrator moves the removed membership's class (data correction); the teacher is no longer in scope
  await query(`UPDATE report_roster_memberships SET class_name='Primary 5' WHERE student_id=$1`, [p4]);
  assert.equal((await decide(teacher, p4, { action: 'undo_remove' })).status, 404);
  assert.deepEqual(await membership(p4), { class_name: 'Primary 5', status: 'removed' });
});

// ── 8. promotion, demotion, retention, reinstatement ────────────────────────────────────────────
test('promotion, demotion, retention and reinstatement: decisions can be revisited, history preserved, class scope kept', async () => {
  const sfx = randomUUID();
  const school = await makeSchool(sfx, 'dec');
  await setCurrentYear(school, `RA-${sfx.slice(0, 6)}-1`);
  const teacher = await makeUser({ role: 'teacher', school, label: 'dec', suffix: sfx });
  const admin = await makeUser({ role: 'admin', school, label: 'dec-admin', suffix: sfx });
  await assign(teacher, school, 'Primary 4', 'class_teacher');
  await assign(teacher, school, 'Primary 3', 'class_teacher');

  const promoted = await makeStudent(school, 'Primary 4', `DEC Promoted ${sfx}`);
  const demoted = await makeStudent(school, 'Primary 4', `DEC Demoted ${sfx}`);
  const retained = await makeStudent(school, 'Primary 4', `DEC Retained ${sfx}`);
  const removed = await makeStudent(school, 'Primary 4', `DEC Removed ${sfx}`);

  assert.equal((await decide(teacher, promoted, { action: 'promote', expected_class_name: 'Primary 4' })).status, 200);
  assert.deepEqual(await membership(promoted), { class_name: 'Primary 5', status: 'active' });
  assert.equal((await decide(teacher, promoted, { action: 'promote' })).status, 404, 'Primary 5 is outside the approved classes, so the student is out of scope');

  assert.equal((await decide(teacher, demoted, { action: 'demote', expected_class_name: 'Primary 4' })).status, 200);
  assert.deepEqual(await membership(demoted), { class_name: 'Primary 3', status: 'active' });
  assert.equal((await decide(teacher, demoted, { action: 'demote' })).status, 200, 'Primary 3 is also approved, so the teacher can still act');
  assert.deepEqual(await membership(demoted), { class_name: 'Primary 2', status: 'active' });
  assert.equal((await decide(teacher, demoted, { action: 'demote' })).status, 404, 'Primary 2 is outside the approved classes');

  assert.equal((await decide(teacher, retained, { action: 'retain' })).status, 200);
  assert.deepEqual(await membership(retained), { class_name: 'Primary 4', status: 'active' });
  assert.equal((await decide(teacher, retained, { action: 'remove' })).status, 409, 'removal is refused while another decision stands');
  assert.equal((await decide(teacher, retained, { action: 'retain', expected_class_name: 'Primary 4' })).status, 409, 'a repeated retain changes nothing');
  assert.equal((await decide(teacher, retained, { action: 'demote', expected_class_name: 'Primary 4' })).status, 200, 'a retained student can still be demoted');
  assert.equal((await decide(teacher, retained, { action: 'promote', expected_class_name: 'Primary 3' })).status, 200, 'and promoted again');
  assert.deepEqual(await membership(retained), { class_name: 'Primary 4', status: 'active' });

  assert.equal((await decide(teacher, removed, { action: 'remove' })).status, 200);
  assert.equal((await decide(teacher, removed, { action: 'reinstate' })).status, 200);
  assert.deepEqual(await membership(removed), { class_name: 'Primary 4', status: 'active' });
  assert.equal((await decide(teacher, removed, { action: 'reinstate' })).status, 409, 'reinstating an active student is refused');

  // history is append-only and records who acted
  assert.deepEqual((await eventTypes(removed)).map(e => [e.event_type, e.details.actor_role]), [['removed', 'teacher'], ['reinstated', 'teacher']]);
  assert.deepEqual((await eventTypes(retained)).map(e => e.event_type), ['retained', 'class_changed', 'class_changed']);
  // The student record, class on the student row and scores are untouched by roster decisions.
  assert.equal((await studentRow(promoted)).class_name, 'Primary 4');
  assert.equal((await studentRow(promoted)).deleted_at, null);
  // Administrators keep full progression authority, including moves outside any assignment.
  assert.equal((await decide(admin, promoted, { action: 'demote' })).status, 200);
  assert.deepEqual(await membership(promoted), { class_name: 'Primary 4', status: 'active' });
});

test('an approval revoked mid-flight stops teacher decisions immediately; re-approval restores only that class', async () => {
  const sfx = randomUUID();
  const school = await makeSchool(sfx, 'rev');
  const teacher = await makeUser({ role: 'teacher', school, label: 'rev', suffix: sfx, legacyClass: 'Primary 4', legacyNames: ['Primary 4'] });
  await assign(teacher, school, 'Primary 4', 'class_teacher');
  const a = await makeStudent(school, 'Primary 4', `REV A ${sfx}`);
  const b = await makeStudent(school, 'Primary 4', `REV B ${sfx}`);
  assert.equal((await decide(teacher, a, { action: 'retain' })).status, 200);

  await query(`UPDATE teacher_assignments SET status='inactive' WHERE user_id=$1`, [teacher.id]);
  assert.equal((await roster(teacher)).status, 403);
  assert.equal((await decide(teacher, b, { action: 'retain' })).status, 403, 'legacy fields do not keep the teacher in');
  assert.deepEqual(await eventTypes(b), []);

  await query(`UPDATE teacher_assignments SET status='approved' WHERE user_id=$1`, [teacher.id]);
  assert.equal((await decide(teacher, b, { action: 'retain' })).status, 200);
});

// ── 9. positive administrator access ────────────────────────────────────────────────────────────
test('administrators keep full student and roster access, pinned to their school unless global', async () => {
  const sfx = randomUUID();
  const schoolA = await makeSchool(sfx, 'adA');
  const schoolB = await makeSchool(sfx, 'adB');
  const adminA = await makeUser({ role: 'admin', school: schoolA, label: 'adA', suffix: sfx });
  const globalAdmin = await makeUser({ role: 'admin', school: null, label: 'adG', suffix: sfx });
  const a4 = await makeStudent(schoolA, 'Primary 4', `AD A4 ${sfx}`);
  const a5 = await makeStudent(schoolA, 'Primary 5', `AD A5 ${sfx}`);
  const b4 = await makeStudent(schoolB, 'Primary 4', `AD B4 ${sfx}`);

  assert.deepEqual((await roster(adminA)).ids, [a4, a5].sort(), 'a school-bound admin sees every class of their school');
  assert.equal((await get(adminA, `/${a5}`)).status, 200);
  assert.equal((await get(adminA, `/${b4}`)).status, 404, 'but not another school');

  const created = await fetch(baseUrl, { method: 'POST', headers: adminA.headers, body: JSON.stringify({ full_name: `AD Create ${sfx}`, class_name: 'Primary 3', school_code: schoolA }) });
  assert.equal(created.status, 201, 'admin can create in any class of their school');
  const createdOther = await fetch(baseUrl, { method: 'POST', headers: adminA.headers, body: JSON.stringify({ full_name: `AD Create B ${sfx}`, class_name: 'Primary 3', school_code: schoolB }) });
  assert.equal(createdOther.status, 403, 'a school-bound admin cannot create in another school');

  assert.equal((await fetch(`${baseUrl}/${a5}`, { method: 'PUT', headers: adminA.headers, body: JSON.stringify({ full_name: `AD Edited ${sfx}` }) })).status, 200);
  assert.equal((await fetch(`${baseUrl}/${b4}`, { method: 'PUT', headers: adminA.headers, body: JSON.stringify({ full_name: 'Xx Denied' }) })).status, 404);

  // promote -> demote voids the decision -> retain decides the year again
  assert.equal((await decide(adminA, a4, { action: 'promote' })).status, 200);
  assert.deepEqual(await membership(a4), { class_name: 'Primary 5', status: 'active' });
  assert.equal((await decide(adminA, a4, { action: 'demote' })).status, 200);
  assert.deepEqual(await membership(a4), { class_name: 'Primary 4', status: 'active' });
  assert.equal((await decide(adminA, a4, { action: 'retain' })).status, 200);
  assert.deepEqual(await membership(a4), { class_name: 'Primary 4', status: 'active' });
  assert.equal((await decide(adminA, a5, { action: 'remove' })).status, 200);
  assert.equal((await decide(adminA, a5, { action: 'reinstate' })).status, 200);
  assert.equal((await decide(adminA, b4, { action: 'promote' })).status, 403, 'a school-bound admin cannot decide in another school');

  assert.equal((await roster(adminA, undefined, 'secondary')).status, 403, 'a school-bound admin cannot browse another school by parameter');
  assert.equal((await get(globalAdmin, `/${b4}`)).status, 200, 'a global admin can open a student in any school');
  assert.equal((await fetch(`${baseUrl}/${b4}`, { method: 'DELETE', headers: globalAdmin.headers })).status, 200);
  assert.equal((await fetch(`${baseUrl}/${b4}/restore`, { method: 'POST', headers: globalAdmin.headers })).status, 200);
});

// ── 10. reinstate must not bypass removal ownership ─────────────────────────────────────────────
test('reinstate reverses a removal, so a teacher may reinstate only their own current-year removal in an approved class', async () => {
  const sfx = randomUUID();
  const school = await makeSchool(sfx, 'rein');
  await setCurrentYear(school, `RA-${sfx.slice(0, 6)}-1`);
  const owner = await makeUser({ role: 'teacher', school, label: 'rein-owner', suffix: sfx });
  const peer = await makeUser({ role: 'teacher', school, label: 'rein-peer', suffix: sfx });
  const admin = await makeUser({ role: 'admin', school, label: 'rein-admin', suffix: sfx });
  for (const t of [owner, peer]) await assign(t, school, 'Primary 4', 'class_teacher');

  // teacher-owned removal: the owner may reinstate; history and audit are written
  const own = await makeStudent(school, 'Primary 4', `REIN Own ${sfx}`);
  assert.equal((await decide(owner, own, { action: 'remove' })).status, 200);
  assert.equal((await decide(owner, own, { action: 'reinstate' })).status, 200);
  assert.deepEqual(await membership(own), { class_name: 'Primary 4', status: 'active' });
  assert.deepEqual((await eventTypes(own)).map(e => [e.event_type, e.details.actor_role]), [['removed', 'teacher'], ['reinstated', 'teacher']]);
  const audit = (await query(`SELECT action FROM audit_log WHERE entity='student' AND entity_id=$1 ORDER BY id`, [own])).rows.map(r => r.action);
  assert.deepEqual(audit, ['remove_report_roster_membership', 'reinstate_report_roster_membership']);

  // peer-teacher removal: another class teacher of the same class is denied, state unchanged
  const peerRemoved = await makeStudent(school, 'Primary 4', `REIN Peer ${sfx}`);
  assert.equal((await decide(owner, peerRemoved, { action: 'remove' })).status, 200);
  assert.equal((await decide(peer, peerRemoved, { action: 'reinstate' })).status, 403);
  assert.deepEqual(await membership(peerRemoved), { class_name: 'Primary 4', status: 'removed' });
  assert.deepEqual((await eventTypes(peerRemoved)).map(e => e.event_type), ['removed'], 'a denied reinstate appends no history');

  // administrator-owned removal: the teacher is denied; the administrator may reinstate
  const adminRemoved = await makeStudent(school, 'Primary 4', `REIN Admin ${sfx}`);
  assert.equal((await decide(admin, adminRemoved, { action: 'remove' })).status, 200);
  assert.equal((await decide(owner, adminRemoved, { action: 'reinstate' })).status, 403);
  assert.deepEqual(await membership(adminRemoved), { class_name: 'Primary 4', status: 'removed' });
  assert.equal((await decide(admin, adminRemoved, { action: 'reinstate' })).status, 200);
  assert.deepEqual(await membership(adminRemoved), { class_name: 'Primary 4', status: 'active' });
  assert.equal((await decide(admin, peerRemoved, { action: 'reinstate' })).status, 200, 'administrators may handle any removal in their school');

  // wrong academic year: the teacher's own earlier-year removal is no longer theirs to reinstate
  const stale = await makeStudent(school, 'Primary 4', `REIN Stale ${sfx}`);
  assert.equal((await decide(owner, stale, { action: 'remove' })).status, 200);
  await setCurrentYear(school, `RA-${sfx.slice(0, 6)}-2`);
  assert.equal((await decide(owner, stale, { action: 'reinstate' })).status, 403);
  assert.deepEqual(await membership(stale), { class_name: 'Primary 4', status: 'removed' });
  assert.equal((await decide(admin, stale, { action: 'reinstate' })).status, 200);

  // out-of-scope class: own removal, but the student is now outside the approved class
  const moved = await makeStudent(school, 'Primary 4', `REIN Moved ${sfx}`);
  assert.equal((await decide(owner, moved, { action: 'remove' })).status, 200);
  await query(`UPDATE report_roster_memberships SET class_name='Primary 5' WHERE student_id=$1`, [moved]);
  assert.equal((await decide(owner, moved, { action: 'reinstate' })).status, 404);
  assert.deepEqual(await membership(moved), { class_name: 'Primary 5', status: 'removed' });

  // revoked approval: own removal, assignment withdrawn
  const revokedTarget = await makeStudent(school, 'Primary 4', `REIN Revoked ${sfx}`);
  assert.equal((await decide(peer, revokedTarget, { action: 'remove' })).status, 200);
  await query(`UPDATE teacher_assignments SET status='inactive' WHERE user_id=$1`, [peer.id]);
  assert.equal((await decide(peer, revokedTarget, { action: 'reinstate' })).status, 403);

  // undo_remove is unchanged and still distinct: same ownership rule, its own audit action
  const undoTarget = await makeStudent(school, 'Primary 4', `REIN Undo ${sfx}`);
  assert.equal((await decide(owner, undoTarget, { action: 'remove' })).status, 200);
  assert.equal((await decide(owner, undoTarget, { action: 'undo_remove' })).status, 200);
  const undoAudit = (await query(`SELECT action FROM audit_log WHERE entity='student' AND entity_id=$1 ORDER BY id`, [undoTarget])).rows.map(r => r.action);
  assert.deepEqual(undoAudit, ['remove_report_roster_membership', 'undo_remove_report_roster_membership']);
});
