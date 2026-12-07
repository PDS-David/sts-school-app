// T-007: an unentered score component is NULL, never 0.
//
// Runs against a real PostgreSQL schema (bootstrap + numbered migrations, so 0027 is
// exercised) through the real scores router. A blank must stay NULL end to end; a typed 0
// must stay 0; and a row with an unentered component must never be graded, ranked, summed or
// averaged as if it were a zero.
import 'express-async-errors';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import scoresRouter from '../backend/src/routes/scores.js';
import { signAccess } from '../backend/src/utils/jwt.js';
import { isScoreComplete, scoreTotal } from '../backend/src/utils/scoreComponents.js';
import { getStudentTermCompleteness } from '../backend/src/services/reportCompleteness.js';

after(async () => {
  await pool.end();
});

// ── Pure helper: the API's view of the rule ─────────────────────────────────────────────
test('scoreTotal: a total exists only when all three components are entered; 0 counts as entered', () => {
  assert.equal(scoreTotal({ ca1: null, ca2: null, exam: null }), null);
  assert.equal(scoreTotal({ ca1: 15, ca2: null, exam: null }), null);
  assert.equal(scoreTotal({ ca1: 15, ca2: 10, exam: null }), null);
  assert.equal(scoreTotal({ ca1: 0, ca2: 0, exam: 0 }), 0);
  assert.equal(scoreTotal({ ca1: 18, ca2: 17, exam: 50 }), 85);
  assert.equal(isScoreComplete({ ca1: 0, ca2: 0, exam: 0 }), true);
  assert.equal(isScoreComplete({ ca1: 0, ca2: null, exam: 0 }), false);
});

// ── Static: the study-plan read must not weight a NULL total as a zero score ───────────
test('learning study-plan score read excludes NULL totals', () => {
  const src = readFileSync(new URL('../backend/src/routes/learning.ts', import.meta.url), 'utf8');
  assert.match(src, /FROM scores WHERE student_id=\$1 AND total IS NOT NULL/);
});

async function createUser(label: string, role: 'admin' | 'student', schoolCode: string) {
  const username = `t007-${label}-${randomUUID()}`;
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review)
     VALUES($1,'test-hash',$2,$3,$4,TRUE,FALSE) RETURNING id`,
    [username, role, `T007 ${label}`, schoolCode],
  );
  const id = String(rows[0].id);
  return {
    id,
    token: signAccess({
      id, username, role, school_code: schoolCode,
      assigned_class: null, assigned_class_names: [], assigned_subject_ids: [],
    }),
  };
}

async function startServer(): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  app.use(express.json());
  app.use('/scores', scoresRouter);
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' });
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  return { server, baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}/scores` };
}

test('database: ca1/ca2/exam have no default and an unentered row has a NULL total (migration 0027)', async () => {
  const { rows } = await query(
    `SELECT column_name, column_default FROM information_schema.columns
      WHERE table_schema='public' AND table_name='scores' AND column_name IN ('ca1','ca2','exam')
      ORDER BY column_name`,
  );
  assert.deepEqual(rows.map(r => r.column_name), ['ca1', 'ca2', 'exam']);
  for (const r of rows) assert.equal(r.column_default, null, `${r.column_name} must not default to 0`);
});

test('scores API keeps blank as NULL, keeps a typed 0 as 0, and never grades or ranks an unentered row', async () => {
  const suffix = randomUUID();
  const admin = await createUser('admin', 'admin', 'primary');
  const subjectIds: number[] = [];
  const packageIds: number[] = [];
  const studentIds: string[] = [];
  let termId = 0;
  let server: Server | undefined;

  try {
    for (const label of ['Alpha', 'Beta']) {
      const { rows } = await query(
        'INSERT INTO subjects(school_code,name,code) VALUES($1,$2,$3) RETURNING id',
        ['primary', `T007 ${label} ${suffix}`, `T7-${label}-${suffix.slice(0, 6)}`],
      );
      subjectIds.push(Number(rows[0].id));
    }
    const [alpha, beta] = subjectIds;
    // The physical report subject expectation is now driven by explicit class
    // selections, not ACTIVE NERDC lesson packages. Keep the active packages
    // below as legacy curriculum data, but grant the two reporting subjects
    // through the same class-subject selection table used by the teacher UI.
    await query(
      `INSERT INTO teacher_class_subject_overrides
         (school_code,class_id,subject_id,is_active,created_by,updated_by)
       SELECT 'primary',c.id,v.subject_id,TRUE,$1,$1
         FROM classes c CROSS JOIN unnest($2::int[]) AS v(subject_id)
        WHERE c.school_code='primary' AND c.name='Primary 4'`,
      [admin.id, subjectIds],
    );
    for (const [subjectName, packageSuffix] of [[`T007 Alpha ${suffix}`, 'alpha'], [`T007 Beta ${suffix}`, 'beta']] as const) {
      const hash = randomUUID().replaceAll('-', '').padEnd(64, '0').slice(0, 64);
      const { rows: packageRows } = await query(
        `INSERT INTO nerdc_curriculum_packages
          (school_code,class_name,subject_name,source_id,source_title,edition,source_url,source_sha256,topic_count,status)
         VALUES('primary','Primary 4',$1,$2,'T-007 test curriculum','2026','https://example.test/curriculum',$3,1,'ACTIVE')
         RETURNING id`,
        [subjectName, `t007-${packageSuffix}-${suffix}`, hash],
      );
      packageIds.push(Number(packageRows[0].id));
    }
    const { rows: termRows } = await query(
      `INSERT INTO terms(name,academic_year,school_code) VALUES('1st Term',$1,'primary') RETURNING id`,
      [`T007/${suffix.slice(0, 8)}`],
    );
    termId = Number(termRows[0].id);
    const academicYear = `T007/${suffix.slice(0, 8)}`;

    const mkStudent = async (name: string) => {
      const { rows } = await query(
        `INSERT INTO students(full_name,class_name,school_code,admission_number)
         VALUES($1,'Primary 4','primary',$2) RETURNING id`,
        [name, `T007-${name.replaceAll(' ', '')}-${suffix.slice(0, 8)}`],
      );
      const id = String(rows[0].id);
      studentIds.push(id);
      await query(
        `INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status)
         VALUES($1,'Primary 4','Primary 4','active')`,
        [id],
      );
      return id;
    };
    const full = await mkStudent('T007 Complete');
    const tied = await mkStudent('T007 Tied');
    const lower = await mkStudent('T007 Lower');
    const partial = await mkStudent('T007 Partial');
    const blank = await mkStudent('T007 Blank');
    const noScoreRows = await mkStudent('T007 No Score Rows');
    const inactiveCurriculumStudent = await (async () => {
      const { rows } = await query(
        `INSERT INTO students(full_name,class_name,school_code,admission_number)
         VALUES($1,'Nursery','primary',$2) RETURNING id`,
        [`T007 Inactive Curriculum ${suffix}`, `T007-Inactive-${suffix.slice(0, 8)}`],
      );
      const id = String(rows[0].id);
      studentIds.push(id);
      await query(
        `INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status)
         VALUES($1,'Nursery','Nursery','active')`,
        [id],
      );
      const hash = randomUUID().replaceAll('-', '').padEnd(64, '0').slice(0, 64);
      const { rows: packages } = await query(
        `INSERT INTO nerdc_curriculum_packages
          (school_code,class_name,subject_name,source_id,source_title,edition,source_url,source_sha256,topic_count,status)
         VALUES('primary','Nursery',$1,$2,'Inactive test curriculum','2026','https://example.test/curriculum',$3,1,'RETIRED')
         RETURNING id`,
        [`T007 Alpha ${suffix}`, `t007-inactive-${suffix}`, hash],
      );
      packageIds.push(Number(packages[0].id));
      return id;
    })();

    const serviceRows = await getStudentTermCompleteness({
      schoolCode: 'primary', termIds: [termId],
      studentIds: [noScoreRows, inactiveCurriculumStudent],
      access: { role: 'admin', userId: admin.id },
    });
    const noMarks = serviceRows.find(item => item.student_id === noScoreRows);
    assert.ok(noMarks, 'active physical-roster students are included even without score rows');
    assert.equal(noMarks.expected_subject_count, 2);
    assert.deepEqual(noMarks.subjects.map(subject => subject.status), ['missing_assessment', 'missing_assessment']);
    const noCurriculum = serviceRows.find(item => item.student_id === inactiveCurriculumStudent);
    assert.ok(noCurriculum, 'roster students remain visible when curriculum is unavailable');
    assert.equal(noCurriculum.expected_subject_count, 0);
    assert.equal(noCurriculum.status, 'no_subjects_selected', 'a retired curriculum package does not create a physical reporting subject');

    const started = await startServer();
    server = started.server;
    const base = started.baseUrl;
    const headers = { Authorization: `Bearer ${admin.token}`, 'Content-Type': 'application/json' };
    const post = (path: string, body: unknown) => fetch(`${base}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
    const get = (path: string) => fetch(`${base}${path}`, { headers });
    const row = async (studentId: string, subjectId: number) => (await query(
      'SELECT ca1, ca2, exam, total, grade, teacher_remark FROM scores WHERE student_id=$1 AND subject_id=$2 AND term_id=$3',
      [studentId, subjectId, termId],
    )).rows[0];
    const num = (v: unknown) => (v === null ? null : Number(v));

    // 1. Complete score: real total and grade.
    let res = await post('/', { student_id: full, subject_id: alpha, term_id: termId, ca1: 18, ca2: 17, exam: 50 });
    assert.equal(res.status, 200, await res.clone().text());
    let r = await row(full, alpha);
    assert.deepEqual([num(r.ca1), num(r.ca2), num(r.exam), num(r.total), r.grade], [18, 17, 50, 85, 'A']);

    // 2. Partly entered (explicit null and omitted): stored NULL, no total, NO grade, never 0.
    res = await post('/', { student_id: partial, subject_id: alpha, term_id: termId, ca1: 15, ca2: null });
    assert.equal(res.status, 200, await res.clone().text());
    r = await row(partial, alpha);
    assert.deepEqual([num(r.ca1), num(r.ca2), num(r.exam), num(r.total), r.grade], [15, null, null, null, null]);

    // 3. A deliberately typed zero is a real zero: stored 0, total 0, graded F.
    res = await post('/', { student_id: full, subject_id: beta, term_id: termId, ca1: 0, ca2: 0, exam: 0 });
    assert.equal(res.status, 200, await res.clone().text());
    r = await row(full, beta);
    assert.deepEqual([num(r.ca1), num(r.ca2), num(r.exam), num(r.total), r.grade], [0, 0, 0, 0, 'F']);

    // Complete students with tied totals and a lower total exercise competition ranking.
    for (const [studentId, ca1, ca2, exam] of [[tied, 18, 17, 50], [lower, 15, 15, 40]] as const) {
      res = await post('/', { student_id: studentId, subject_id: alpha, term_id: termId, ca1, ca2, exam });
      assert.equal(res.status, 200, await res.clone().text());
      res = await post('/', { student_id: studentId, subject_id: beta, term_id: termId, ca1: 0, ca2: 0, exam: 0 });
      assert.equal(res.status, 200, await res.clone().text());
    }

    // 4. Bulk: a remark-only row and an all-blank row stay NULL; mixed rows keep each value.
    res = await post('/bulk', { scores: [
      { student_id: blank, subject_id: alpha, term_id: termId, ca1: null, ca2: null, exam: null, teacher_remark: 'Absent for CA' },
      { student_id: partial, subject_id: beta, term_id: termId, ca1: 0, exam: 55 },
    ] });
    assert.equal(res.status, 200, await res.clone().text());
    const bulkBody = await res.clone().json() as any;
    assert.equal(bulkBody.saved, 2);
    assert.ok(Array.isArray(bulkBody.completeness));
    assert.equal(bulkBody.completeness_summary.expected_subject_assessments, 4);
    assert.equal(bulkBody.completeness_summary.complete_subject_assessments, 0);
    r = await row(blank, alpha);
    assert.deepEqual([num(r.ca1), num(r.ca2), num(r.exam), num(r.total), r.grade, r.teacher_remark], [null, null, null, null, null, 'Absent for CA']);
    r = await row(partial, beta);
    assert.deepEqual([num(r.ca1), num(r.ca2), num(r.exam), num(r.total), r.grade], [0, null, 55, null, null], 'a typed 0 beside a blank stays 0; the blank stays NULL');

    // 4b. A later invalid row rejects the entire batch; the earlier valid row is not written.
    res = await post('/bulk', { scores: [
      { student_id: blank, subject_id: beta, term_id: termId, ca1: 10, ca2: 10, exam: 50 },
      { student_id: blank, subject_id: alpha, term_id: termId, ca1: 999, ca2: null, exam: null },
    ] });
    assert.equal(res.status, 400);
    assert.equal(await row(blank, beta), undefined, 'bulk validation must roll back all writes');

    // 5. Maximum checks still apply to entered components and ignore unentered ones.
    res = await post('/', { student_id: blank, subject_id: beta, term_id: termId, ca1: 999, ca2: null, exam: null });
    assert.equal(res.status, 400);
    assert.equal(await row(blank, beta), undefined, 'a rejected entry writes nothing');
    res = await post('/', { student_id: blank, subject_id: beta, term_id: termId, ca1: -1 });
    assert.equal(res.status, 400, 'negative marks are still rejected');

    // 6. GET /scores returns NULL, not 0, for what was never entered.
    res = await get(`/?term_id=${termId}&subject_id=${alpha}&class_name=${encodeURIComponent('Primary 4')}`);
    assert.equal(res.status, 200);
    const listed = (await res.json() as { scores: any[] }).scores;
    const partialRow = listed.find(s => s.student_id === partial);
    assert.equal(partialRow.ca2, null);
    assert.equal(partialRow.exam, null);
    assert.equal(partialRow.total, null);
    assert.equal(partialRow.grade, null);
    const listBody = await (await get(`/?term_id=${termId}&class_name=${encodeURIComponent('Primary 4')}`)).json() as any;
    const completenessByStudent = new Map(listBody.completeness.map((item: any) => [item.student_id, item]));
    const fullCompleteness: any = completenessByStudent.get(full);
    const partialCompleteness: any = completenessByStudent.get(partial);
    const blankCompleteness: any = completenessByStudent.get(blank);
    assert.equal(fullCompleteness.expected_subject_count, 2);
    assert.equal(fullCompleteness.complete_subject_count, 2, 'an all-zero subject is complete');
    assert.equal(fullCompleteness.subjects.find((item: any) => item.subject_id === beta).is_complete, true);
    assert.equal(num(fullCompleteness.subjects.find((item: any) => item.subject_id === beta).ca1), 0);
    assert.equal(partialCompleteness.complete_subject_count, 0, 'partial marks do not count as a complete subject');
    assert.equal(partialCompleteness.incomplete_subject_count, 2, 'the missing subject is counted as incomplete too');
    assert.equal(partialCompleteness.subjects.find((item: any) => item.subject_id === alpha).status, 'partial');
    assert.equal(partialCompleteness.subjects.find((item: any) => item.subject_id === beta).status, 'partial');
    assert.equal(blankCompleteness.status, 'incomplete', 'a student with no complete subjects is not complete');
    assert.equal(blankCompleteness.subjects.find((item: any) => item.subject_id === alpha).status, 'unmarked');
    assert.equal(blankCompleteness.subjects.find((item: any) => item.subject_id === beta).status, 'missing_assessment');

    // 7. Term report: only the complete subjects count; NULL totals are not summed as 0, do
    //    not dilute the average, and a row without a total has no subject position.
    res = await get(`/report/${partial}?term_id=${termId}`);
    assert.equal(res.status, 200, await res.clone().text());
    let report = await res.json() as any;
    assert.equal(report.summary.subject_count, 0, 'a student with no complete subject has nothing to total');
    assert.equal(report.summary.expected_subject_count, 2);
    assert.equal(report.summary.completed_subject_count, 0);
    assert.equal(report.summary.incomplete_subject_count, 2);
    assert.equal(report.summary.assessment_status, 'incomplete');
    assert.equal(report.summary.total_score, null);
    assert.equal(report.summary.average, null);
    assert.equal(report.summary.overall_position, null);
    for (const s of report.scores) assert.equal(s.subject_position, null, 'unentered total has no position');

    res = await get(`/report/${full}?term_id=${termId}`);
    report = await res.json() as any;
    assert.equal(report.summary.subject_count, 2);
    assert.equal(report.summary.expected_subject_count, 2);
    assert.equal(report.summary.completed_subject_count, 2);
    assert.equal(report.summary.incomplete_subject_count, 0);
    assert.equal(report.summary.assessment_status, 'complete');
    assert.equal(report.summary.total_score, 85, '85 + a real 0');
    assert.equal(report.summary.average, 42.5);
    const alphaScore = report.scores.find((s: any) => s.subject_id === alpha);
    assert.equal(Number(alphaScore.subject_position), 1, 'the only completed Alpha total is first; partial and blank rows are not ranked');
    assert.equal(report.summary.overall_position, 1);
    res = await get(`/report/${tied}?term_id=${termId}`);
    const tiedReport = await res.json() as any;
    assert.equal(tiedReport.summary.overall_position, 1, 'equal complete totals share first place');
    res = await get(`/report/${lower}?term_id=${termId}`);
    const lowerReport = await res.json() as any;
    assert.equal(lowerReport.summary.overall_position, 3, 'competition ranking skips second place after a tie');
    res = await get(`/report/${blank}?term_id=${termId}`);
    const blankReport = await res.json() as any;
    assert.equal(blankReport.summary.overall_position, null, 'a student with missing subjects receives no rank');

    // 8. Corrections and clearing recompute the generated total, grade, averages and positions.
    res = await post('/', { student_id: full, subject_id: alpha, term_id: termId, ca1: 20, ca2: 10, exam: 30 });
    assert.equal(res.status, 200, await res.clone().text());
    r = await row(full, alpha);
    assert.deepEqual([num(r.ca1), num(r.ca2), num(r.exam), num(r.total)], [20, 10, 30, 60]);
    assert.notEqual(r.grade, 'A', 'correcting a score must also replace its previous grade');
    res = await get(`/report/${full}?term_id=${termId}`);
    report = await res.json() as any;
    assert.equal(report.summary.total_score, 60, 'the corrected 60 plus the deliberate zero');
    assert.equal(report.summary.average, 30);
    assert.equal(Number(report.scores.find((s: any) => s.subject_id === alpha).subject_position), 3, 'the corrected score now ranks below the two higher complete students');
    assert.equal(report.summary.overall_position, 3, 'overall rank is recalculated after correction');

    res = await post('/', { student_id: full, subject_id: alpha, term_id: termId, ca1: null, ca2: null, exam: null });
    assert.equal(res.status, 200, await res.clone().text());
    r = await row(full, alpha);
    assert.deepEqual([num(r.ca1), num(r.ca2), num(r.exam), num(r.total), r.grade], [null, null, null, null, null]);
    res = await get(`/report/${full}?term_id=${termId}`);
    report = await res.json() as any;
    assert.equal(report.summary.subject_count, 1, 'clearing a score removes it from the completed-subject count');
    assert.equal(report.summary.expected_subject_count, 2);
    assert.equal(report.summary.incomplete_subject_count, 1);
    assert.equal(report.summary.overall_position, null, 'incomplete students must not retain a rank');
    assert.equal(report.summary.total_score, 0, 'the remaining deliberate zero is still a real zero');
    assert.equal(report.summary.average, 0);
    assert.equal(report.scores.find((s: any) => s.subject_id === alpha).subject_position, null);

    // Restore the original complete mark so the session-report assertions below exercise it.
    res = await post('/', { student_id: full, subject_id: alpha, term_id: termId, ca1: 18, ca2: 17, exam: 50 });
    assert.equal(res.status, 200, await res.clone().text());
    res = await get(`/report/${full}?term_id=${termId}`);
    report = await res.json() as any;
    assert.equal(report.summary.total_score, 85);
    assert.equal(report.summary.average, 42.5);
    assert.equal(report.summary.overall_position, 1, 'restoring the score restores the top overall position');

    // Bulk all-null update must clear a previously saved row just like the single-score endpoint.
    res = await post('/bulk', { scores: [{
      student_id: full, subject_id: alpha, term_id: termId,
      ca1: null, ca2: null, exam: null,
    }] });
    assert.equal(res.status, 200, await res.clone().text());
    const clearBody = await res.json() as any;
    assert.equal(clearBody.saved, 1);
    assert.equal(clearBody.completeness_summary.expected_subject_assessments, 2);
    assert.equal(clearBody.completeness_summary.complete_subject_assessments, 1);
    assert.equal(clearBody.completeness_summary.incomplete_subject_assessments, 1);
    r = await row(full, alpha);
    assert.deepEqual([num(r.ca1), num(r.ca2), num(r.exam), num(r.total), r.grade], [null, null, null, null, null]);
    res = await get(`/report/${full}?term_id=${termId}`);
    report = await res.json() as any;
    assert.equal(report.summary.assessment_status, 'incomplete');
    assert.equal(report.summary.overall_position, null);

    res = await post('/', { student_id: full, subject_id: alpha, term_id: termId, ca1: 18, ca2: 17, exam: 50 });
    assert.equal(res.status, 200, await res.clone().text());

    // 9. Session report: an unrecorded term is not a recorded zero.
    res = await get(`/session-report/${partial}?academic_year=${encodeURIComponent(academicYear)}`);
    assert.equal(res.status, 200, await res.clone().text());
    const session = await res.json() as any;
    const alphaSession = session.subjects.find((s: any) => s.subject_id === alpha);
    assert.equal(alphaSession.terms_recorded, 0);
    assert.equal(alphaSession.term_scores[0].total, null);
    assert.equal(alphaSession.session_total, null);
    assert.equal(alphaSession.session_average, null);
    assert.equal(session.summary.grand_total, null);
    assert.equal(session.summary.subject_count, 0);
  } finally {
    if (server) {
      server.closeAllConnections();
      await new Promise<void>(resolve => server!.close(() => resolve()));
    }
    if (studentIds.length) {
      await query('DELETE FROM scores WHERE student_id=ANY($1::uuid[])', [studentIds]);
      await query('DELETE FROM report_roster_membership_events WHERE student_id=ANY($1::uuid[])', [studentIds]);
      await query('DELETE FROM report_roster_memberships WHERE student_id=ANY($1::uuid[])', [studentIds]);
      await query('DELETE FROM students WHERE id=ANY($1::uuid[])', [studentIds]);
    }
    if (termId) await query('DELETE FROM terms WHERE id=$1', [termId]);
    if (packageIds.length) await query('DELETE FROM nerdc_curriculum_packages WHERE id=ANY($1::int[])', [packageIds]);
    if (subjectIds.length) await query('DELETE FROM subjects WHERE id=ANY($1::int[])', [subjectIds]);
    await query('DELETE FROM users WHERE id=$1', [admin.id]);
  }
});
