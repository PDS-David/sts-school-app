// Excel export regression: GET /admin/export/excel must tell "scored zero" apart from "not entered".
//
// Runs against a real PostgreSQL schema (bootstrap + numbered migrations, so 0027 is applied)
// and drives the REAL routers: scores are written through routes/scores.ts, then the workbook
// is downloaded from the REAL GET /admin/export/excel route in routes/admin.ts and parsed with
// the xlsx library. No helper-only shortcut: every assertion reads a cell of the downloaded file.
//
// Cases (one subject, one current term, one disposable school):
//   Complete  - ca1 18, ca2 17, exam 50  -> total 85, grade A
//   AllZero   - ca1 0,  ca2 0,  exam 0   -> a REAL zero: total 0, grade F
//   Partial   - ca1 15, ca2/exam never entered -> blank cells (NULL), no total, no grade, never 0
import 'express-async-errors';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after } from 'node:test';
import * as XLSX from 'xlsx';
import { pool, query } from '../backend/src/db/pool.js';
import adminRouter from '../backend/src/routes/admin.js';
import scoresRouter from '../backend/src/routes/scores.js';
import { signAccess } from '../backend/src/utils/jwt.js';

after(async () => {
  await pool.end();
});

async function startServer(): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  app.use(express.json());
  app.use('/admin', adminRouter);
  app.use('/scores', scoresRouter);
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' });
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  return { server, baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

async function createAdmin(schoolCode: string) {
  const username = `xl-admin-${randomUUID()}`;
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review)
     VALUES($1,'test-hash','admin','Export Test Admin',$2,TRUE,FALSE) RETURNING id`,
    [username, schoolCode],
  );
  const id = String(rows[0].id);
  return {
    id,
    token: signAccess({
      id, username, role: 'admin', school_code: schoolCode,
      assigned_class: null, assigned_class_names: [], assigned_subject_ids: [],
    }),
  };
}

function sheetRows(wb: XLSX.WorkBook, name: string): Record<string, unknown>[] {
  const ws = wb.Sheets[name];
  assert.ok(ws, `workbook must contain a "${name}" sheet; has: ${wb.SheetNames.join(', ')}`);
  // defval: undefined keeps blank cells absent so a blank can never be mistaken for 0.
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { raw: true });
}

test('GET /admin/export/excel: complete, all-zero and partial (NULL) scores in the downloaded workbook', async () => {
  const suffix = randomUUID().replaceAll('-', '').slice(0, 8);
  const schoolCode = `zz_xl_${suffix}`;
  const otherSchoolCode = `zz_xo_${suffix}`;
  let server: Server | undefined;
  const userIds: string[] = [];
  const studentIds: string[] = [];
  let subjectId: number | undefined;
  let termId: number | undefined;
  let secondTermId: number | undefined;
  let historicalTermId: number | undefined;
  const missingTermIds: number[] = [];
  const missingAcademicYear = `XL-MISSING/${suffix}`;

  try {
    await query('INSERT INTO schools(code,name) VALUES($1,$2),($3,$4)', [schoolCode, `Export test ${suffix}`, otherSchoolCode, `Other export test ${suffix}`]);
    await query(
      'INSERT INTO classes(school_code,name) VALUES($1,$2),($1,$3)',
      [schoolCode, 'Primary 4', 'Primary 5'],
    );
    const adminUser = await createAdmin(schoolCode);
    userIds.push(adminUser.id);

    // The isolated test school needs its own physical class rows; reporting
    // subjects are linked to a class, not inferred from a curriculum package.
    await query(
      `INSERT INTO classes(school_code,name) VALUES($1,'Primary 4'),($1,'Primary 5')`,
      [schoolCode],
    );

    const { rows: subj } = await query(
      'INSERT INTO subjects(school_code,name,code) VALUES($1,$2,$3) RETURNING id',
      [schoolCode, 'Mathematics', `XL-${suffix}`],
    );
    subjectId = Number(subj[0].id);
    await query(
      `INSERT INTO teacher_class_subject_overrides
         (school_code,class_id,subject_id,is_active,created_by,updated_by)
       SELECT $1,c.id,$2,TRUE,$3,$3 FROM classes c
        WHERE c.school_code=$1 AND c.name='Primary 4'`,
      [schoolCode, subjectId, adminUser.id],
    );
    const { rows: termRows } = await query(
      `INSERT INTO terms(name,academic_year,school_code,is_current) VALUES('1st Term',$1,$2,TRUE) RETURNING id`,
      [`XL/${suffix}`, schoolCode],
    );
    termId = Number(termRows[0].id);
    const { rows: secondTerms } = await query(
      `INSERT INTO terms(name,academic_year,school_code,is_current) VALUES('2nd Term',$1,$2,FALSE) RETURNING id`,
      [`XL/${suffix}`, schoolCode],
    );
    secondTermId = Number(secondTerms[0].id);
    const { rows: historicalTerms } = await query(
      `INSERT INTO terms(name,academic_year,school_code,is_current) VALUES('3rd Term',$1,$2,FALSE) RETURNING id`,
      [`XL/${suffix}`, schoolCode],
    );
    historicalTermId = Number(historicalTerms[0].id);

    for (const name of ['1st Term', '2nd Term']) {
      const { rows } = await query(
        `INSERT INTO terms(name,academic_year,school_code,is_current) VALUES($1,$2,$3,FALSE) RETURNING id`,
        [name, missingAcademicYear, schoolCode],
      );
      missingTermIds.push(Number(rows[0].id));
    }

    const mkStudent = async (name: string, admission: string, className = 'Primary 4') => {
      const { rows } = await query(
        `INSERT INTO students(full_name,class_name,school_code,admission_number)
         VALUES($1,$2,$3,$4) RETURNING id`,
        [name, className, schoolCode, `${admission}-${suffix}`],
      );
      const id = String(rows[0].id);
      studentIds.push(id);
      await query(
        `INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status)
         VALUES($1,$2,$2,'active')`,
        [id, className],
      );
      return id;
    };
    const complete = await mkStudent('Xl Complete', 'XLC');
    const allZero = await mkStudent('Xl AllZero', 'XLZ');
    const partial = await mkStudent('Xl Partial', 'XLP');
    const noMarks = await mkStudent('Xl NoMarks', 'XLN');
    const missingTerm = await mkStudent('Xl MissingTerm', 'XLM');
    const noSubjectsSelected = await mkStudent('Xl NoSubjectsSelected', 'XLNS', 'Primary 5');
    const { rows: foreignRows } = await query(
      'INSERT INTO students(full_name,class_name,school_code,admission_number) VALUES($1,\'Primary 4\',$2,$3) RETURNING id',
      ['Foreign School Student', otherSchoolCode, `XLF-${suffix}`],
    );
    studentIds.push(String(foreignRows[0].id));

    const started = await startServer();
    server = started.server;
    const headers = { Authorization: `Bearer ${adminUser.token}`, 'Content-Type': 'application/json' };

    // Write through the real scores API.
    const post = async (body: Record<string, unknown>) => {
      const res = await fetch(`${started.baseUrl}/scores`, { method: 'POST', headers, body: JSON.stringify({ subject_id: subjectId, term_id: termId, ...body }) });
      assert.equal(res.status, 200, await res.clone().text());
    };
    await post({ student_id: complete, ca1: 18, ca2: 17, exam: 50, teacher_remark: 'Excellent' });
    await post({ student_id: allZero, ca1: 0, ca2: 0, exam: 0 });
    await post({ student_id: partial, ca1: 15 });
    await post({ student_id: complete, term_id: secondTermId, ca1: 10, ca2: 10, exam: 50 });
    await post({ student_id: complete, term_id: historicalTermId, ca1: 10, ca2: 10, exam: 50 });
    await post({ student_id: missingTerm, term_id: missingTermIds[0], ca1: 10, ca2: 10, exam: 50 });
    await post({ student_id: missingTerm, term_id: missingTermIds[1], ca1: 10, ca2: 10, exam: 50 });

    // Download the workbook from the real export route.
    const res = await fetch(`${started.baseUrl}/admin/export/excel?school_code=${schoolCode}`, { headers });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') ?? '', /spreadsheetml\.sheet/);
    assert.match(res.headers.get('content-disposition') ?? '', new RegExp(`attachment; filename="school-report-${schoolCode}-\\d+\\.xlsx"`));
    const wb = XLSX.read(Buffer.from(await res.arrayBuffer()), { type: 'buffer' });

    assert.deepEqual(wb.SheetNames, [
      'Students', 'Subjects', 'Terms', 'Scores - 1st Term', 'Term Completeness', 'Session Completeness',
    ]);
    const termSheetRows = sheetRows(wb, 'Terms');
    assert.equal(termSheetRows.length, 5, 'all current and historical academic terms belong in the Terms sheet');
    const studentRows = sheetRows(wb, 'Students');
    assert.equal(studentRows.some(x => x.full_name === 'Foreign School Student'), false,
      'the workbook must not include students from another school');
    const denied = await fetch(`${started.baseUrl}/admin/export/excel?school_code=${otherSchoolCode}`, { headers });
    assert.equal(denied.status, 403, 'a school-bound administrator cannot export another school');

    const rows = sheetRows(wb, 'Scores - 1st Term');
    assert.equal(rows.length, 3, 'only students with at least one saved score row appear in the current-term Scores sheet');
    assert.equal(rows.some(x => x.total === 30), false,
      'scores from a non-current term must not leak into the current-term Scores sheet');
    const byName = (n: string) => {
      const r = rows.find(x => x.full_name === n);
      assert.ok(r, `row for ${n} missing`);
      return r!;
    };

    const c = byName('Xl Complete');
    const z = byName('Xl AllZero');
    const p = byName('Xl Partial');
    assert.equal(rows.some(x => x.full_name === 'Xl NoMarks'), false,
      'a student with no score row must not be fabricated as a zero-score row');

    // Complete: real numbers (numeric cells, not text), real total and grade.
    assert.deepEqual([c.ca1, c.ca2, c.exam, c.total, c.grade], [18, 17, 50, 85, 'A'],
      'complete scores must be numeric cells with a total and grade');
    assert.equal(c.teacher_remark, 'Excellent');

    // All-zero: a legitimate zero must be an explicit 0 cell with total 0 and grade F.
    assert.deepEqual([z.ca1, z.ca2, z.exam, z.total, z.grade], [0, 0, 0, 0, 'F'],
      'a typed zero is a real zero and must be exported as 0');

    // Partial: entered component kept, unentered components blank (NULL) - never 0.
    assert.equal(p.ca1, 15);
    for (const k of ['ca2', 'exam', 'total', 'grade'] as const) {
      assert.equal(p[k], undefined, `partial row: ${k} must be blank (NULL), not ${JSON.stringify(p[k])}`);
    }

    // Completeness is represented by blanks: a partial row has blank ca2/exam/total/grade, a
    // complete row (including all-zero) has every component, total and grade filled.
    for (const r of [c, z]) for (const k of ['ca1', 'ca2', 'exam', 'total', 'grade'] as const) assert.notEqual(r[k], undefined, `${r.full_name}: ${k} must be filled`);
    const header = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets['Scores - 1st Term'], { header: 1 })[0];
    assert.deepEqual(header, ['admission_number', 'full_name', 'class_name', 'subject', 'ca1', 'ca2', 'exam', 'total', 'grade', 'teacher_remark'],
      'column layout is unchanged so the blank cells line up under their headers');

    // Read the actual generated XLSX sheets, not an intermediate API response.
    const termCompletenessRows = sheetRows(wb, 'Term Completeness');
    assert.equal(termCompletenessRows.length, 6, 'every active report-roster student appears in term completeness');
    const termByName = (name: string) => {
      const row = termCompletenessRows.find(x => x.full_name === name);
      assert.ok(row, `term completeness row for ${name} missing`);
      return row!;
    };
    const noMarksTerm = termByName('Xl NoMarks');
    assert.deepEqual(
      [noMarksTerm.expected_subject_count, noMarksTerm.complete_subject_count, noMarksTerm.incomplete_subject_count, noMarksTerm.is_complete, noMarksTerm.status],
      [1, 0, 1, false, 'incomplete'],
      'an active roster student without score rows remains visible and incomplete, not zero-scored',
    );
    assert.match(String(noMarksTerm.incomplete_subjects), /Mathematics \(missing_assessment/);

    const unavailableTerm = termByName('Xl NoSubjectsSelected');
    assert.deepEqual(
      [unavailableTerm.expected_subject_count, unavailableTerm.complete_subject_count, unavailableTerm.incomplete_subject_count, unavailableTerm.is_complete, unavailableTerm.status],
      [0, 0, 0, false, 'no_subjects_selected'],
      'a class with no selected reporting subjects must not be reported as complete',
    );
    const partialTerm = termByName('Xl Partial');
    assert.deepEqual(
      [partialTerm.expected_subject_count, partialTerm.complete_subject_count, partialTerm.incomplete_subject_count, partialTerm.is_complete, partialTerm.status],
      [1, 0, 1, false, 'incomplete'],
      'a partial assessment remains incomplete in the term completeness sheet',
    );

    const sessionRows = sheetRows(wb, 'Session Completeness');
    const sessionByNameAndYear = (name: string, year: string) => {
      const row = sessionRows.find(x => x.full_name === name && x.academic_year === year);
      assert.ok(row, `session completeness row for ${name} / ${year} missing`);
      return row!;
    };
    const completeSession = sessionByNameAndYear('Xl Complete', `XL/${suffix}`);
    assert.deepEqual(
      [completeSession.terms_present, completeSession.missing_term_count, completeSession.expected_assessments,
       completeSession.completed_assessments, completeSession.incomplete_assessments,
       completeSession.missing_term_assessments, completeSession.is_complete_session, completeSession.session_status],
      [3, 0, 3, 3, 0, 0, true, 'complete'],
      'three complete academic terms produce a complete session',
    );
    const incompleteSession = sessionByNameAndYear('Xl Partial', `XL/${suffix}`);
    assert.deepEqual(
      [incompleteSession.terms_present, incompleteSession.missing_term_count, incompleteSession.expected_assessments,
       incompleteSession.completed_assessments, incompleteSession.incomplete_assessments,
       incompleteSession.missing_term_assessments, incompleteSession.is_complete_session, incompleteSession.session_status],
      [3, 0, 3, 0, 3, 0, false, 'incomplete_assessments'],
      'three present terms with missing assessment components are not a complete session',
    );
    const missingTermSession = sessionByNameAndYear('Xl MissingTerm', missingAcademicYear);
    assert.deepEqual(
      [missingTermSession.terms_present, missingTermSession.missing_term_count, missingTermSession.expected_assessments,
       missingTermSession.completed_assessments, missingTermSession.incomplete_assessments,
       missingTermSession.missing_term_assessments, missingTermSession.is_complete_session, missingTermSession.session_status],
      [2, 1, 3, 2, 0, 1, false, 'missing_terms'],
      'a missing academic term is counted separately from incomplete assessments',
    );
    const noMarksSession = sessionByNameAndYear('Xl NoMarks', `XL/${suffix}`);
    assert.deepEqual(
      [noMarksSession.expected_subject_count, noMarksSession.incomplete_assessments, noMarksSession.session_status],
      [1, 3, 'incomplete_assessments'],
      'a roster student without any score rows remains incomplete in session reporting',
    );
    const unavailableSession = sessionByNameAndYear('Xl NoSelectedSubjects', `XL/${suffix}`);
    assert.deepEqual(
      [unavailableSession.expected_subject_count, unavailableSession.is_complete_session, unavailableSession.session_status],
      [0, false, 'no_subjects_selected'],
      'no selected reporting subjects is never converted into a complete session',
    );
  } finally {
    server?.close();
    // Delete dependants before their parents. Do not swallow FK failures: a
    // failed cleanup must fail the test instead of leaving disposable rows
    // behind in the PostgreSQL service for later CI steps.
    if (studentIds.length) {
      await query('DELETE FROM scores WHERE student_id = ANY($1::uuid[])', [studentIds]);
      await query('DELETE FROM report_roster_memberships WHERE student_id = ANY($1::uuid[])', [studentIds]);
      await query('DELETE FROM students WHERE id = ANY($1::uuid[])', [studentIds]);
    }
    await query(
      'DELETE FROM teacher_class_subject_overrides WHERE class_id IN (SELECT id FROM classes WHERE school_code=ANY($1::text[]))',
      [[schoolCode, otherSchoolCode]],
    );
    if (subjectId !== undefined) await query('DELETE FROM subjects WHERE id=$1', [subjectId]);
    const termIds = [termId, secondTermId, historicalTermId, ...missingTermIds].filter((id): id is number => id !== undefined);
    if (termIds.length) await query('DELETE FROM terms WHERE id = ANY($1::int[])', [termIds]);
    if (userIds.length) await query('DELETE FROM users WHERE id = ANY($1::uuid[])', [userIds]);
    await query('DELETE FROM nerdc_curriculum_packages WHERE school_code = ANY($1::text[])', [[schoolCode, otherSchoolCode]]);
    await query('DELETE FROM classes WHERE school_code = ANY($1::text[])', [[schoolCode, otherSchoolCode]]);
    await query('DELETE FROM schools WHERE code = ANY($1::text[])', [[schoolCode, otherSchoolCode]]);
  }
});
