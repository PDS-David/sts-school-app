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
  let historicalTermId: number | undefined;

  try {
    await query('INSERT INTO schools(code,name) VALUES($1,$2),($3,$4)', [schoolCode, `Export test ${suffix}`, otherSchoolCode, `Other export test ${suffix}`]);
    const adminUser = await createAdmin(schoolCode);
    userIds.push(adminUser.id);

    const { rows: subj } = await query(
      'INSERT INTO subjects(school_code,name,code) VALUES($1,$2,$3) RETURNING id',
      [schoolCode, 'Mathematics', `XL-${suffix}`],
    );
    subjectId = Number(subj[0].id);
    const { rows: termRows } = await query(
      `INSERT INTO terms(name,academic_year,school_code,is_current) VALUES('1st Term',$1,$2,TRUE) RETURNING id`,
      [`XL/${suffix}`, schoolCode],
    );
    termId = Number(termRows[0].id);
    const { rows: historicalTerms } = await query(
      `INSERT INTO terms(name,academic_year,school_code,is_current) VALUES('3rd Term',$1,$2,FALSE) RETURNING id`,
      [`XL/${suffix}`, schoolCode],
    );
    historicalTermId = Number(historicalTerms[0].id);

    const mkStudent = async (name: string, admission: string) => {
      const { rows } = await query(
        `INSERT INTO students(full_name,class_name,school_code,admission_number)
         VALUES($1,'Primary 4',$2,$3) RETURNING id`,
        [name, schoolCode, `${admission}-${suffix}`],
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
    const complete = await mkStudent('Xl Complete', 'XLC');
    const allZero = await mkStudent('Xl AllZero', 'XLZ');
    const partial = await mkStudent('Xl Partial', 'XLP');
    const noMarks = await mkStudent('Xl NoMarks', 'XLN');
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
    await post({ student_id: complete, term_id: historicalTermId, ca1: 10, ca2: 10, exam: 10 });

    // Download the workbook from the real export route.
    const res = await fetch(`${started.baseUrl}/admin/export/excel?school_code=${schoolCode}`, { headers });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') ?? '', /spreadsheetml\.sheet/);
    assert.match(res.headers.get('content-disposition') ?? '', new RegExp(`attachment; filename="school-report-${schoolCode}-\\d+\\.xlsx"`));
    const wb = XLSX.read(Buffer.from(await res.arrayBuffer()), { type: 'buffer' });

    assert.deepEqual(wb.SheetNames, ['Students', 'Subjects', 'Terms', 'Scores - 1st Term']);
    const termSheetRows = sheetRows(wb, 'Terms');
    assert.equal(termSheetRows.length, 2, 'both school terms belong in the Terms sheet');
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
    if (subjectId !== undefined) await query('DELETE FROM subjects WHERE id=$1', [subjectId]);
    const termIds = [termId, historicalTermId].filter((id): id is number => id !== undefined);
    if (termIds.length) await query('DELETE FROM terms WHERE id = ANY($1::int[])', [termIds]);
    if (userIds.length) await query('DELETE FROM users WHERE id = ANY($1::uuid[])', [userIds]);
    await query('DELETE FROM schools WHERE code = ANY($1::text[])', [[schoolCode, otherSchoolCode]]);
  }
});
