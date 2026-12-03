// T-003A-02: routes/scores.ts authorises teachers ONLY through approved teacher_assignments
// (central service). Real database fixtures in two throwaway schools; legacy fields are populated
// on purpose to prove they never restore access.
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

after(async () => { await pool.end(); });

type Who = { id: string; token: string };
type Resp = { status: number; json: any };

test('scores routes authorise teachers only through approved teacher_assignments', async (t) => {
  const sfx = randomUUID().slice(0, 8);
  const SA = `az_${sfx}`; const SB = `azb_${sfx}`;
  const year = `AZ/${sfx}`;
  const userIds: string[] = []; const studentIds: string[] = [];
  const subjectIds: number[] = []; const termIds: number[] = []; const packageIds: number[] = [];
  let server: Server | undefined;

  const mkUser = async (label: string, role: 'teacher' | 'admin', school: string,
    o: { legacyClass?: string | null; legacyNames?: string[]; active?: boolean } = {}): Promise<Who> => {
    const username = `az-${label}-${sfx}`;
    const { rows } = await query(
      `INSERT INTO users(username,password_hash,role,full_name,school_code,assigned_class,assigned_class_names,is_active,pending_admin_review)
       VALUES($1,'x',$2,$1,$3,$4,$5::text[],$6,FALSE) RETURNING id`,
      [username, role, school, o.legacyClass ?? null, o.legacyNames ?? [], o.active ?? true]);
    const id = String(rows[0].id); userIds.push(id);
    return { id, token: signAccess({ id, username, role, school_code: school,
      assigned_class: o.legacyClass ?? null, assigned_class_names: o.legacyNames ?? [], assigned_subject_ids: [] }) };
  };
  const assign = (u: Who, school: string, cls: string, role: 'class_teacher' | 'subject_teacher',
    subjectId: number | null = null, status = 'approved') => query(
    `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin)
     SELECT $1,$2,c.id,$4,$5,$6,'admin' FROM classes c WHERE c.school_code=$2 AND c.name=$3`,
    [u.id, school, cls, role, subjectId, status]);
  const revoke = (u: Who, role: string) => query(
    `UPDATE teacher_assignments SET status='inactive' WHERE user_id=$1 AND role=$2`, [u.id, role]);
  const mkStudent = async (name: string, cls: string, school = SA) => {
    const { rows } = await query(
      `INSERT INTO students(full_name,class_name,school_code,admission_number) VALUES($1,$2,$3,$4) RETURNING id`,
      [`AZ ${name}`, cls, school, `AZ-${randomUUID()}`]);
    const id = String(rows[0].id); studentIds.push(id);
    await query(`INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status) VALUES($1,$2,$2,'active')`, [id, cls]);
    return id;
  };

  try {
    // ── schools, classes, subjects, terms ────────────────────────────────────
    for (const [code, classes] of [[SA, ['Primary 4', 'Primary 5']], [SB, ['JSS 1']]] as const) {
      await query('INSERT INTO schools(code,name) VALUES($1,$2)', [code, `AZ School ${code}`]);
      for (const c of classes) await query('INSERT INTO classes(school_code,name) VALUES($1,$2)', [code, c]);
    }
    const mkSubject = async (school: string, label: string) => {
      const { rows } = await query('INSERT INTO subjects(school_code,name,code) VALUES($1,$2,$3) RETURNING id',
        [school, `AZ ${label} ${sfx}`, `AZ-${label}-${sfx}`.slice(0, 20)]);
      subjectIds.push(Number(rows[0].id)); return Number(rows[0].id);
    };
    const subA = await mkSubject(SA, 'A'); const subB = await mkSubject(SA, 'B'); const subSec = await mkSubject(SB, 'Sec');
    // The T-007 report-ranking contract requires active curriculum packages;
    // these fixtures make the existing class report's expected-subject scope explicit.
    for (const [cls, subjectId] of [['Primary 4', subA], ['Primary 4', subB], ['Primary 5', subA], ['Primary 5', subB]] as const) {
      const subjectName = (await query('SELECT name FROM subjects WHERE id=$1', [subjectId])).rows[0].name as string;
      const hash = randomUUID().replaceAll('-', '').padEnd(64, '0').slice(0, 64);
      const { rows } = await query(
        `INSERT INTO nerdc_curriculum_packages
          (school_code,class_name,subject_name,source_id,source_title,edition,source_url,source_sha256,topic_count,status)
         VALUES($1,$2,$3,$4,'Teacher authorization test curriculum','2026','https://example.test/curriculum',$5,1,'ACTIVE')
         RETURNING id`,
        [SA, cls, subjectName, `teacher-auth-${randomUUID()}`, hash],
      );
      packageIds.push(Number(rows[0].id));
    }
    const mkTerm = async (school: string, name: string, current: boolean) => {
      const { rows } = await query(
        `INSERT INTO terms(name,academic_year,school_code,days_opened,is_current) VALUES($1,$2,$3,20,$4) RETURNING id`,
        [name, year, school, current]);
      termIds.push(Number(rows[0].id)); return Number(rows[0].id);
    };
    const tA = await mkTerm(SA, '1st Term', true); const tA2 = await mkTerm(SA, '2nd Term', false); const tB = await mkTerm(SB, '1st Term', true);

    // ── people ───────────────────────────────────────────────────────────────
    const admin = await mkUser('admin', 'admin', SA);
    const ct4 = await mkUser('ct4', 'teacher', SA); await assign(ct4, SA, 'Primary 4', 'class_teacher');
    const st4A = await mkUser('st4a', 'teacher', SA); await assign(st4A, SA, 'Primary 4', 'subject_teacher', subA);
    const st4A2 = await mkUser('st4a2', 'teacher', SA); await assign(st4A2, SA, 'Primary 4', 'subject_teacher', subA);
    const st4B = await mkUser('st4b', 'teacher', SA); await assign(st4B, SA, 'Primary 4', 'subject_teacher', subB);
    const mixed = await mkUser('mixed', 'teacher', SA);
    await assign(mixed, SA, 'Primary 5', 'class_teacher'); await assign(mixed, SA, 'Primary 4', 'subject_teacher', subB);
    const secCt = await mkUser('secct', 'teacher', SB); await assign(secCt, SB, 'JSS 1', 'class_teacher');
    // principals that must be denied
    const unassigned = await mkUser('unassigned', 'teacher', SA, { legacyClass: 'Primary 4', legacyNames: ['Primary 4'] });
    const pending = await mkUser('pending', 'teacher', SA);
    await assign(pending, SA, 'Primary 4', 'class_teacher', null, 'pending'); await assign(pending, SA, 'Primary 4', 'subject_teacher', subA, 'pending');
    const reviewReq = await mkUser('review', 'teacher', SA);
    await query(`INSERT INTO teacher_assignments(user_id,school_code,class_id,role,status,origin,review_note)
                 SELECT $1,$2,c.id,'class_teacher','review_required','admin','needs review' FROM classes c WHERE c.school_code=$2 AND c.name='Primary 4'`, [reviewReq.id, SA]);
    const inactiveAssign = await mkUser('inactiveassign', 'teacher', SA); await assign(inactiveAssign, SA, 'Primary 4', 'class_teacher', null, 'inactive');
    const inactiveAcct = await mkUser('inactiveacct', 'teacher', SA, { active: false }); await assign(inactiveAcct, SA, 'Primary 4', 'class_teacher');
    // legacy-only: every legacy source populated, no approved assignment
    const legacyOnly = await mkUser('legacyonly', 'teacher', SA, { legacyClass: 'Primary 4', legacyNames: ['Primary 4', 'Primary 5'] });
    const legacyClassId = Number((await query(`SELECT id FROM classes WHERE school_code=$1 AND name='Primary 4'`, [SA])).rows[0].id);
    for (const u of [legacyOnly]) {
      await query('INSERT INTO teacher_subjects(user_id,subject_id) VALUES($1,$2),($1,$3)', [u.id, subA, subB]);
      await query('INSERT INTO teacher_class_subjects(user_id,class_id,subject_id,created_by) VALUES($1,$2,$3,$4)', [u.id, legacyClassId, subA, admin.id]);
    }
    // legacy claims a class teacher role in Primary 5, but the only approved assignment is P4 x A
    const legacyExtra = await mkUser('legacyextra', 'teacher', SA, { legacyClass: 'Primary 5', legacyNames: ['Primary 5'] });
    await assign(legacyExtra, SA, 'Primary 4', 'subject_teacher', subA);
    await query('INSERT INTO teacher_subjects(user_id,subject_id) VALUES($1,$2)', [legacyExtra.id, subB]);
    const p5ClassId = Number((await query(`SELECT id FROM classes WHERE school_code=$1 AND name='Primary 5'`, [SA])).rows[0].id);
    await query('INSERT INTO teacher_class_subjects(user_id,class_id,subject_id,created_by) VALUES($1,$2,$3,$4)', [legacyExtra.id, p5ClassId, subB, admin.id]);

    // ── server + helpers ─────────────────────────────────────────────────────
    const app = express(); app.use(express.json()); app.use('/scores', scoresRouter); app.use('/academic', academicRouter);
    app.use((e: unknown, _q: express.Request, res: express.Response, _n: express.NextFunction) => {
      res.status(500).json({ error: e instanceof Error ? e.message : 'error' });
    });
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>(r => server!.once('listening', r));
    const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const base = `${origin}/scores`;
    const academicBase = `${origin}/academic`;
    const call = async (method: string, path: string, who: Who, body?: unknown): Promise<Resp> => {
      const r = await fetch(`${base}${path}`, { method, headers: { Authorization: `Bearer ${who.token}`, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body) });
      return { status: r.status, json: await r.json().catch(() => null) };
    };
    const academicCall = async (path: string, who: Who): Promise<Resp> => {
      const r = await fetch(`${academicBase}${path}`, { headers: { Authorization: `Bearer ${who.token}` } });
      return { status: r.status, json: await r.json().catch(() => null) };
    };
    const entry = (student: string, subject: number, term = tA, ca1 = 10) => ({ student_id: student, subject_id: subject, term_id: term, ca1, ca2: 10, exam: 30 });
    const post = (who: Who, e: ReturnType<typeof entry>) => call('POST', '/', who, e);
    const row = async (student: string, subject: number, term = tA) =>
      (await query('SELECT entered_by,ca1 FROM scores WHERE student_id=$1 AND subject_id=$2 AND term_id=$3', [student, subject, term])).rows[0];
    const denied = (r: Resp, msg: string) => assert.ok([401, 403, 404].includes(r.status), `${msg} (got ${r.status})`);

    const s4a = await mkStudent('P4 a', 'Primary 4'); const s5a = await mkStudent('P5 a', 'Primary 5');
    const sSec = await mkStudent('JSS1 a', 'JSS 1', SB);

    // 1 ───────────────────────────────────────────────────────────────────────
    await t.test("authorised class-teacher single and bulk score writes", async () => {
      assert.equal((await post(ct4, entry(s4a, subA))).status, 200, 'class teacher: subject A');
      assert.equal((await post(ct4, entry(s4a, subB))).status, 200, 'class teacher: subject B');
      const s4b = await mkStudent('P4 b', 'Primary 4');
      const bulk = await call('POST', '/bulk', ct4, { scores: [entry(s4b, subA), entry(s4b, subB)] });
      assert.equal(bulk.status, 200); assert.equal(bulk.json.saved, 2); assert.ok(Array.isArray(bulk.json.completeness));
      assert.equal((await row(s4b, subB)).entered_by, ct4.id);
    });

    // 2 ───────────────────────────────────────────────────────────────────────
    await t.test("subject-teacher class/subject permissions and atomic bulk denial", async () => {
      const s = await mkStudent('P4 c', 'Primary 4');
      assert.equal((await post(st4A, entry(s, subA))).status, 200, 'exact class/subject');
      assert.equal((await post(st4A, entry(s, subB))).status, 403, 'other subject, same class');
      assert.equal((await post(st4A, entry(s5a, subA))).status, 403, 'same subject, other class');
      const d = await mkStudent('P4 d', 'Primary 4');
      const bad = await call('POST', '/bulk', st4A, { scores: [entry(d, subA), entry(s5a, subA)] });
      assert.equal(bad.status, 403, 'one out-of-scope row rejects the batch');
      assert.equal(await row(d, subA), undefined, 'batch is atomic: the allowed row was not saved');
    });

    // 3 ───────────────────────────────────────────────────────────────────────
    await t.test("mixed-role teachers receive only the union of approved scopes", async () => {
      assert.equal((await post(mixed, entry(s5a, subA))).status, 200, 'class teacher of P5: any subject (A)');
      assert.equal((await post(mixed, entry(s5a, subB))).status, 200, 'class teacher of P5: any subject (B)');
      const s4n = await mkStudent('P4 n', 'Primary 4');
      assert.equal((await post(mixed, entry(s4n, subB, tA, 11))).status, 200, 'subject grant P4 x B');
      assert.equal((await post(mixed, entry(s4n, subA, tA, 12))).status, 403, 'no P4 x A grant (class-teacher role is per class)');
      assert.equal((await post(mixed, entry(s4a, subB, tA, 13))).status, 403, 'P4 x B mark authored by P4 class teacher stays protected');
      const list = await call('GET', `/?term_id=${tA}`, mixed);
      assert.equal(list.status, 200);
      assert.ok(list.json.scores.length >= 3);
      for (const r of list.json.scores) {
        const ok = r.class_name === 'Primary 5' || (r.class_name === 'Primary 4' && Number(r.subject_id) === subB);
        assert.ok(ok, `union of approved scopes only, got ${r.class_name}/${r.subject_id}`);
      }
      assert.ok(list.json.scores.some((r: any) => r.class_name === 'Primary 5' && Number(r.subject_id) === subA));
      assert.ok(list.json.scores.some((r: any) => r.class_name === 'Primary 4' && Number(r.subject_id) === subB));
    });

    // 4 ───────────────────────────────────────────────────────────────────────
    await t.test("unassigned, pending, inactive and legacy-only teachers are denied", async () => {
      for (const [label, who] of [['unassigned', unassigned], ['pending', pending], ['review_required', reviewReq],
        ['inactive assignment', inactiveAssign], ['inactive account', inactiveAcct], ['legacy only', legacyOnly]] as const) {
        denied(await post(who, entry(s4a, subA, tA, 3)), `${label}: POST /`);
        denied(await call('POST', '/bulk', who, { scores: [entry(s4a, subA, tA, 3)] }), `${label}: POST /bulk`);
        const list = await call('GET', `/?term_id=${tA}`, who);
        if (list.status === 200) assert.deepEqual(list.json.scores, [], `${label}: GET / returns nothing`);
        else denied(list, `${label}: GET /`);
        denied(await call('GET', '/teacher/overview', who), `${label}: overview`);
        denied(await call('GET', `/report/${s4a}?term_id=${tA}`, who), `${label}: report`);
        denied(await call('GET', `/session-report/${s4a}?academic_year=${encodeURIComponent(year)}`, who), `${label}: session report`);
      }
      const { rows } = await query('SELECT 1 FROM scores WHERE entered_by=ANY($1::uuid[])',
        [[unassigned, pending, reviewReq, inactiveAssign, inactiveAcct, legacyOnly].map(u => u.id)]);
      assert.equal(rows.length, 0, 'no denied principal wrote anything');
    });

    // 5 ───────────────────────────────────────────────────────────────────────
    await t.test("cross-school score read and write isolation", async () => {
      assert.equal((await post(secCt, entry(sSec, subSec, tB))).status, 200, 'sanity: own-school write');
      assert.equal((await post(secCt, entry(s4a, subA, tA, 4))).status, 403, 'foreign student');
      assert.equal((await post(ct4, entry(sSec, subSec, tB, 4))).status, 403, 'primary teacher, secondary student');
      assert.equal((await post(ct4, entry(s4a, subSec, tA, 4))).status, 400, 'foreign subject');
      assert.equal((await post(ct4, entry(s4a, subA, tB, 4))).status, 400, 'foreign term');
      assert.equal(await row(s4a, subSec), undefined); assert.equal(await row(s4a, subA, tB), undefined);
      assert.equal((await call('POST', '/bulk', ct4, { scores: [entry(s4a, subA, tA, 5), entry(sSec, subSec, tB, 5)] })).status, 403);
      assert.equal((await row(s4a, subA)).ca1 !== 5, true, 'rejected batch changed nothing');
      const own = await call('GET', `/?class_name=${encodeURIComponent('JSS 1')}`, ct4);
      assert.deepEqual(own.json.scores, [], 'primary teacher cannot list a secondary class');
      assert.equal((await call('GET', `/teacher/overview?class_name=${encodeURIComponent('JSS 1')}`, ct4)).status, 403);
      denied(await call('GET', `/report/${sSec}?term_id=${tB}`, ct4), 'foreign-school report');
      const sec = await call('GET', '/', secCt);
      assert.equal(sec.status, 200, 'authorized teacher GET /scores succeeds');
      assert.ok(sec.json.scores.length >= 1 && sec.json.scores.every((r: any) => r.class_name === 'JSS 1'), 'secondary teacher sees only own school');
      const ownSchoolQuery = await call('GET', `/?school_code=${encodeURIComponent(SB)}`, secCt);
      assert.equal(ownSchoolQuery.status, 200, 'teacher may explicitly request their own school');
      assert.ok(ownSchoolQuery.json.scores.every((r: any) => r.class_name === 'JSS 1'));
      const foreignSchoolQuery = await call('GET', `/?school_code=${encodeURIComponent(SA)}`, secCt);
      assert.equal(foreignSchoolQuery.status, 403, 'teacher cross-school score request is rejected');
      const mixedGet = await call('GET', `/?term_id=${tA}`, mixed);
      assert.equal(mixedGet.status, 200, 'mixed class/subject teacher GET /scores returns HTTP 200');
      assert.ok(mixedGet.json.scores.length > 0);
      assert.ok(mixedGet.json.scores.every((r: any) => r.class_name === 'Primary 5' || (r.class_name === 'Primary 4' && Number(r.subject_id) === subB)),
        'mixed teacher sees only the union of approved class and subject grants');
      const subjectGet = await call('GET', `/?term_id=${tA}`, st4A);
      assert.equal(subjectGet.status, 200, 'subject teacher GET /scores returns HTTP 200');
      assert.ok(subjectGet.json.scores.every((r: any) => r.class_name === 'Primary 4' && Number(r.subject_id) === subA),
        'subject teacher sees only approved class/subject records');
      const exactFilters = await call('GET',
        `/?term_id=${tA}&class_name=${encodeURIComponent('Primary 4')}&subject_id=${subA}&student_id=${s4a}`, st4A);
      assert.equal(exactFilters.status, 200, 'term/class/subject/student GET filters are all parameterized');
      assert.ok(exactFilters.json.scores.length > 0 && exactFilters.json.scores.every((r: any) =>
        r.student_id === s4a && r.class_name === 'Primary 4' && Number(r.subject_id) === subA && Number(r.term_id) === tA));
    });

    // 6 Option A ───────────────────────────────────────────────────────────────
    await t.test("score overwrite permissions follow current approved assignments", async () => {
      const e = await mkStudent('P4 e', 'Primary 4');
      assert.equal((await post(admin, entry(e, subA))).status, 200);
      const blocked = await post(st4A, entry(e, subA, tA, 1));
      assert.equal(blocked.status, 403, 'admin-authored mark protected'); assert.match(blocked.json.error, /cannot be overwritten/);
      assert.equal((await row(e, subA)).entered_by, admin.id);
      assert.equal((await post(ct4, entry(e, subA, tA, 2))).status, 200, 'class teacher may overwrite admin mark in own class');

      const f = await mkStudent('P4 f', 'Primary 4');
      assert.equal((await post(ct4, entry(f, subA))).status, 200);
      assert.equal((await post(st4A, entry(f, subA, tA, 1))).status, 403, 'currently-approved class-teacher mark protected');
      await revoke(ct4, 'class_teacher');
      assert.equal((await post(st4A, entry(f, subA, tA, 1))).status, 200, 'overwritable once the class-teacher assignment is revoked');
      assert.equal((await row(f, subA)).entered_by, st4A.id);
      await assign(ct4, SA, 'Primary 4', 'class_teacher'); // restore for later checks

      const g = await mkStudent('P4 g', 'Primary 4');
      assert.equal((await post(st4A, entry(g, subA))).status, 200);
      assert.equal((await post(st4A2, entry(g, subA, tA, 2))).status, 200, 'another subject teacher may correct it');
      assert.equal((await row(g, subA)).entered_by, st4A2.id);

      const h = await mkStudent('P4 h', 'Primary 4');
      assert.equal((await post(mixed, entry(h, subB))).status, 200, 'mixed teacher authors via subject grant');
      assert.equal((await post(st4B, entry(h, subB, tA, 2))).status, 200, 'class-teacher status in P5 does not protect a P4 mark');

      const i = await mkStudent('P4 i', 'Primary 4');
      await query('INSERT INTO scores(student_id,subject_id,term_id,ca1,ca2,exam,grade,entered_by,class_name) VALUES($1,$2,$3,5,5,5,$4,NULL,$5)', [i, subA, tA, 'F', 'Primary 4']);
      assert.equal((await post(st4A, entry(i, subA))).status, 200, 'author-less mark is not protected');

      const j = await mkStudent('P4 j', 'Primary 4'); const k = await mkStudent('P4 k', 'Primary 4');
      assert.equal((await post(admin, entry(j, subA))).status, 200);
      const batch = await call('POST', '/bulk', st4A, { scores: [entry(k, subA), entry(j, subA, tA, 1)] });
      assert.equal(batch.status, 403); assert.equal(await row(k, subA), undefined, 'protected row rolls back the whole batch');
    });

    // 7 ───────────────────────────────────────────────────────────────────────
    await t.test("score reports enforce class and subject visibility", async () => {
      const m = await mkStudent('P4 m', 'Primary 4');
      for (const s of [subA, subB]) assert.equal((await post(admin, entry(m, s))).status, 200);
      await query(`INSERT INTO scores(student_id,subject_id,term_id,ca1,ca2,exam,grade,entered_by,class_name) VALUES($1,$2,$3,9,9,9,'F',$4,'Primary 5')`, [m, subB, tA2, admin.id]);
      await query('INSERT INTO attendance(student_id,term_id,days_present) VALUES($1,$2,12)', [m, tA]);
      await query(`INSERT INTO class_records(student_id,term_id,class_teacher_remark,admin_remark) VALUES($1,$2,'ct remark','admin remark')`, [m, tA]);

      const list = await call('GET', `/?term_id=${tA}`, st4A);
      assert.ok(list.json.scores.length >= 1 && list.json.scores.every((r: any) => Number(r.subject_id) === subA && r.class_name === 'Primary 4'));
      const ctList = await call('GET', '/', ct4);
      assert.ok(ctList.json.scores.every((r: any) => r.class_name === 'Primary 4'), 'class teacher sees only own class');

      const sub = await call('GET', `/report/${m}?term_id=${tA}`, st4A);
      assert.equal(sub.status, 200);
      assert.deepEqual(sub.json.scores.map((r: any) => Number(r.subject_id)), [subA], 'subject teacher: own subject only');
      assert.equal(sub.json.summary.overall_position, null); assert.equal(sub.json.summary.class_size, null);
      assert.equal(sub.json.attendance.days_present, null); assert.deepEqual(sub.json.class_record, {});
      denied(await call('GET', `/report/${s5a}?term_id=${tA}`, st4A), 'other class report');

      const cls = await call('GET', `/report/${m}?term_id=${tA}`, ct4);
      assert.equal(cls.status, 200);
      assert.deepEqual(cls.json.scores.map((r: any) => Number(r.subject_id)).sort(), [subA, subB].sort());
      assert.ok(cls.json.summary.class_size >= 1 && cls.json.summary.overall_position >= 1);
      assert.equal(cls.json.attendance.days_present, 12); assert.equal(cls.json.class_record.class_teacher_remark, 'ct remark');

      const old = await call('GET', `/report/${m}?term_id=${tA2}`, ct4);
      assert.ok(old.json.scores.every((r: any) => r.id === null && r.total === null), 'P5 score is not leaked; only P4 expected-subject placeholders are returned');
      const adminOld = await call('GET', `/report/${m}?term_id=${tA2}`, admin);
      assert.equal(adminOld.status, 200);
      assert.ok(adminOld.json.scores.some((r: any) => Number(r.subject_id) === subB && r.id !== null && r.total !== null),
        'admin keeps visibility of the recorded P5 score alongside expected-subject placeholders');
    });

    // 8 ───────────────────────────────────────────────────────────────────────
    await t.test("teacher overview and score-entry picker authorization", async () => {
      await query('INSERT INTO attendance(student_id,term_id,days_present) VALUES($1,$2,15)', [s5a, tA]);
      const p5 = await call('GET', `/teacher/overview?class_name=${encodeURIComponent('Primary 5')}`, mixed);
      assert.equal(p5.status, 200);
      assert.equal(typeof p5.json.summary.student_count, 'number'); assert.ok(p5.json.summary.attendance_records >= 1);
      assert.deepEqual(p5.json.subjects.map((r: any) => Number(r.subject_id)).sort(), [subA, subB].sort());
      const p4 = await call('GET', `/teacher/overview?class_name=${encodeURIComponent('Primary 4')}`, mixed);
      assert.equal(p4.status, 200);
      assert.deepEqual(p4.json.subjects.map((r: any) => Number(r.subject_id)), [subB], 'subject-only class: approved subject only');
      assert.equal(p4.json.summary.student_count, null, 'class size is class-teacher only');
      assert.equal(p4.json.summary.attendance_rate, null); assert.equal(p4.json.summary.attendance_records, 0);
      assert.equal((await call('GET', '/teacher/overview', mixed)).json.subjects.length, 2, 'defaults to the class-teacher class');
      const st = await call('GET', '/teacher/overview', st4A);
      assert.equal(st.status, 200); assert.deepEqual(st.json.subjects.map((r: any) => Number(r.subject_id)), [subA]);
      assert.equal(st.json.summary.student_count, null); assert.equal(st.json.summary.attendance_records, 0);
      assert.equal((await call('GET', `/teacher/overview?class_name=${encodeURIComponent('Primary 5')}`, st4A)).status, 403);

      // Route-level score-entry picker contracts.
      const ctClasses = await academicCall('/classes?scope=score_entry', ct4);
      assert.equal(ctClasses.status, 200);
      assert.deepEqual(ctClasses.json.classes.map((r: any) => r.name), ['Primary 4']);
      const mixedClasses = await academicCall('/classes?scope=score_entry', mixed);
      assert.equal(mixedClasses.status, 200);
      assert.deepEqual(mixedClasses.json.classes.map((r: any) => r.name).sort(), ['Primary 4', 'Primary 5']);
      const subjectClasses = await academicCall('/classes?scope=score_entry', st4A);
      assert.equal(subjectClasses.status, 200);
      assert.deepEqual(subjectClasses.json.classes.map((r: any) => r.name), ['Primary 4']);

      const ctSubjects = await academicCall(`/subjects?class_name=${encodeURIComponent('Primary 4')}`, ct4);
      assert.equal(ctSubjects.status, 200);
      assert.deepEqual(ctSubjects.json.subjects.map((r: any) => Number(r.id)).sort(), [subA, subB].sort(),
        'class teacher receives all subjects for authorized class');
      const subjectSubjects = await academicCall(`/subjects?class_name=${encodeURIComponent('Primary 4')}`, st4A);
      assert.equal(subjectSubjects.status, 200);
      assert.deepEqual(subjectSubjects.json.subjects.map((r: any) => Number(r.id)), [subA],
        'subject teacher receives only approved subject');
      const mixedP5Subjects = await academicCall(`/subjects?class_name=${encodeURIComponent('Primary 5')}`, mixed);
      assert.equal(mixedP5Subjects.status, 200);
      assert.deepEqual(mixedP5Subjects.json.subjects.map((r: any) => Number(r.id)).sort(), [subA, subB].sort(),
        'mixed teacher receives all subjects for class-teacher grant');
      const mixedP4Subjects = await academicCall(`/subjects?class_name=${encodeURIComponent('Primary 4')}`, mixed);
      assert.equal(mixedP4Subjects.status, 200);
      assert.deepEqual(mixedP4Subjects.json.subjects.map((r: any) => Number(r.id)), [subB],
        'mixed teacher receives only subject grant in subject-only class');
      assert.equal((await academicCall(`/subjects?class_name=${encodeURIComponent('Primary 5')}`, st4A)).status, 403,
        'unauthorized class subject request rejected');
      assert.equal((await academicCall('/classes?scope=score_entry&school_code=' + encodeURIComponent(SB), ct4)).status, 403,
        'class picker rejects cross-school request');
      assert.equal((await academicCall('/subjects?class_name=' + encodeURIComponent('JSS 1') + '&school_code=' + encodeURIComponent(SB), ct4)).status, 403,
        'subject picker rejects cross-school request');
      assert.equal((await call('GET', '/teacher/overview', unassigned)).status, 403);
      assert.equal(typeof (await call('GET', '/teacher/overview', admin)).json.summary.student_count, 'number', 'admin unchanged');

      const m = studentIds[studentIds.length - 1]; void m;
      const yr = encodeURIComponent(year);
      const sess4 = await call('GET', `/session-report/${s4a}?academic_year=${yr}`, mixed);
      assert.equal(sess4.status, 200);
      assert.deepEqual(sess4.json.subjects.map((r: any) => r.subject_id), [subB], 'P4 session report: approved subject only');
      assert.equal(sess4.json.attendance.days_present, null);
      const sess5 = await call('GET', `/session-report/${s5a}?academic_year=${yr}`, mixed);
      assert.equal(sess5.status, 200); assert.equal(sess5.json.subjects.length, 2); assert.equal(sess5.json.attendance.days_present, 15);
      const ctSess = await call('GET', `/session-report/${s4a}?academic_year=${yr}`, ct4);
      assert.equal(ctSess.json.subjects.length, 2);
    });

    // 9 ───────────────────────────────────────────────────────────────────────
    await t.test("legacy claims cannot restore revoked or unapproved access", async () => {
      for (const who of [legacyOnly, legacyExtra]) {
        denied(await post(who, entry(s5a, subA, tA, 6)), 'legacy class teacher claim (P5 x A)');
        denied(await post(who, entry(s5a, subB, tA, 6)), 'legacy subject grant (P5 x B)');
        denied(await call('GET', `/report/${s5a}?term_id=${tA}`, who), 'legacy: P5 report');
        denied(await call('GET', `/teacher/overview?class_name=${encodeURIComponent('Primary 5')}`, who), 'legacy: P5 overview');
      }
      const extra = await call('GET', '/', legacyExtra);
      assert.ok(extra.json.scores.every((r: any) => r.class_name === 'Primary 4' && Number(r.subject_id) === subA), 'only the approved P4 x A scope');
      denied(await post(legacyExtra, entry(s4a, subB, tA, 6)), 'legacy teacher_subjects B does not extend the approved A');
      await revoke(legacyExtra, 'subject_teacher');
      denied(await post(legacyExtra, entry(s4a, subA, tA, 6)), 'revoked: legacy fields and token claims do not restore access');
      const after = await call('GET', '/', legacyExtra);
      assert.deepEqual(after.json.scores, []);
      assert.equal((await row(s5a, subA)).entered_by, mixed.id, 'P5 mark untouched by legacy principals');
    });
  } finally {
    if (server) { server.closeAllConnections(); await new Promise<void>(r => server!.close(() => r())); }
    await query('DELETE FROM scores WHERE student_id=ANY($1::uuid[])', [studentIds]).catch(() => undefined);
    await query('DELETE FROM report_roster_membership_events WHERE student_id=ANY($1::uuid[])', [studentIds]).catch(() => undefined);
    await query('DELETE FROM report_roster_memberships WHERE student_id=ANY($1::uuid[])', [studentIds]).catch(() => undefined);
    await query('DELETE FROM students WHERE id=ANY($1::uuid[])', [studentIds]).catch(() => undefined);
    await query('DELETE FROM teacher_class_subjects WHERE user_id=ANY($1::uuid[])', [userIds]).catch(() => undefined);
    await query('DELETE FROM teacher_subjects WHERE user_id=ANY($1::uuid[])', [userIds]).catch(() => undefined);
    await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [userIds]).catch(() => undefined);
    await query('DELETE FROM terms WHERE id=ANY($1::int[])', [termIds]).catch(() => undefined);
    await query('DELETE FROM nerdc_curriculum_packages WHERE id=ANY($1::int[])', [packageIds]).catch(() => undefined);
    await query('DELETE FROM subjects WHERE id=ANY($1::int[])', [subjectIds]).catch(() => undefined);
    await query('DELETE FROM classes WHERE school_code=ANY($1::text[])', [[SA, SB]]).catch(() => undefined);
    await query('DELETE FROM schools WHERE code=ANY($1::text[])', [[SA, SB]]).catch(() => undefined);
  }
});

