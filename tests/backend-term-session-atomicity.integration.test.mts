import 'express-async-errors';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import academicRouter from '../backend/src/routes/academic.js';
import { signAccess } from '../backend/src/utils/jwt.js';
import { approveClassTeacher, removeFixtureClasses } from './helpers/approvedTeacherAssignments.mjs';

after(async () => {
  await pool.end();
});

async function createUser(label: string, role: 'admin' | 'teacher', schoolCode: string | null) {
  const username = `bsec17-${label}-${randomUUID()}`;
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,assigned_class,is_active,pending_admin_review)
     VALUES($1,'test-hash',$2,$3,$4,$5,TRUE,FALSE) RETURNING id`,
    [username, role, `BSEC17 ${label}`, schoolCode, role === 'teacher' ? 'Primary 4' : null],
  );
  const id = String(rows[0].id);
  if (role === 'teacher' && schoolCode) await approveClassTeacher(id, schoolCode, ['Primary 4']);
  return {
    id,
    token: signAccess({
      id,
      username,
      role,
      school_code: schoolCode,
      assigned_class: role === 'teacher' ? 'Primary 4' : null,
      assigned_subject_ids: [],
    }),
  };
}

async function startServer(): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  app.use(express.json());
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
  return { server, baseUrl: `http://127.0.0.1:${port}/academic` };
}

test('term creation conflicts are deterministic and concurrent current-term switches remain atomic', async () => {
  const suffix = randomUUID();
  const academicYear = `BSEC17/${suffix.slice(0, 8)}`;
  const admin = await createUser('admin', 'admin', null);
  const foreignTeacher = await createUser('foreign-teacher', 'teacher', 'secondary');
  const primaryTeacher = await createUser('primary-teacher', 'teacher', 'primary');
  const termIds: number[] = [];
  let server: Server | undefined;
  let triggerCreated = false;
  let originalCurrentTermIds: number[] = [];

  try {
    const { rows: originalCurrentRows } = await query(
      'SELECT id FROM terms WHERE school_code=$1 AND is_current=TRUE', ['primary'],
    );
    originalCurrentTermIds = originalCurrentRows.map(row => Number(row.id));
    await query('UPDATE terms SET is_current=FALSE WHERE school_code=$1', ['primary']);

    const { rows: first } = await query(
      `INSERT INTO terms(name,academic_year,school_code,is_current)
       VALUES('1st Term',$1,'primary',TRUE) RETURNING id`,
      [academicYear],
    );
    const { rows: second } = await query(
      `INSERT INTO terms(name,academic_year,school_code,is_current)
       VALUES('2nd Term',$1,'primary',FALSE) RETURNING id`,
      [academicYear],
    );
    termIds.push(Number(first[0].id), Number(second[0].id));

    const started = await startServer();
    server = started.server;
    const headers = (token: string) => ({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    });
    const postTerm = (name: string) => fetch(`${started.baseUrl}/terms`, {
      method: 'POST',
      headers: headers(admin.token),
      body: JSON.stringify({ name, academic_year: academicYear, school_code: 'primary', days_opened: 0 }),
    });
    const putTerm = (id: number, body: unknown, token = admin.token) => fetch(
      `${started.baseUrl}/terms/${id}`,
      { method: 'PUT', headers: headers(token), body: JSON.stringify(body) },
    );

    const [duplicateA, duplicateB] = await Promise.all([
      postTerm('3rd Term'),
      postTerm('3rd Term'),
    ]);
    assert.deepEqual(
      [duplicateA.status, duplicateB.status].sort((a, b) => a - b),
      [201, 409],
      'one duplicate create must succeed and the concurrent duplicate must return a conflict',
    );
    const { rows: countAfterCreate } = await query(
      'SELECT COUNT(*)::int AS count FROM terms WHERE school_code=$1 AND academic_year=$2',
      ['primary', academicYear],
    );
    assert.equal(countAfterCreate[0].count, 3, 'session must never contain more than its three allowed terms');
    const { rows: allTerms } = await query(
      'SELECT id FROM terms WHERE school_code=$1 AND academic_year=$2 ORDER BY id',
      ['primary', academicYear],
    );
    termIds.splice(0, termIds.length, ...allTerms.map(row => Number(row.id)));

    const [switchSecond, switchThird] = await Promise.all([
      putTerm(termIds[1], { is_current: true }),
      putTerm(termIds[2], { is_current: true }),
    ]);
    assert.equal(switchSecond.status, 200);
    assert.equal(switchThird.status, 200);
    const { rows: currentRows } = await query(
      'SELECT id FROM terms WHERE school_code=$1 AND is_current=TRUE',
      ['primary'],
    );
    assert.equal(currentRows.length, 1, 'exactly one current term must remain after concurrent switches');
    const currentId = Number(currentRows[0].id);
    assert.ok([termIds[1], termIds[2]].includes(currentId));

    const foreignUpdate = await putTerm(termIds[1], { next_term_begins: '2027-01-02' }, foreignTeacher.token);
    assert.equal(foreignUpdate.status, 403, 'term settings are admin-only, so a foreign-school teacher is refused outright');
    const { rows: daysBefore } = await query('SELECT days_opened FROM terms WHERE id=$1', [termIds[1]]);
    const teacherDaysOpened = await putTerm(termIds[1], { days_opened: 22 }, primaryTeacher.token);
    assert.equal(teacherDaysOpened.status, 403, 'only administrators may change days opened');
    const { rows: nextBefore } = await query('SELECT next_term_begins FROM terms WHERE id=$1', [termIds[1]]);
    const teacherNextTermDate = await putTerm(termIds[1], { next_term_begins: '2027-01-05' }, primaryTeacher.token);
    assert.equal(teacherNextTermDate.status, 403, 'term settings are admin-only (T-003A-04): even an approved class teacher cannot set the next-term date');
    const { rows: teacherUpdatedTerm } = await query(
      'SELECT days_opened,next_term_begins FROM terms WHERE id=$1', [termIds[1]],
    );
    assert.equal(Number(teacherUpdatedTerm[0].days_opened), Number(daysBefore[0].days_opened), 'the refused teacher requests changed nothing');
    assert.equal(String(teacherUpdatedTerm[0].next_term_begins), String(nextBefore[0].next_term_begins));
    const adminTermUpdate = await putTerm(termIds[1], {
      days_opened: 23, next_term_begins: '2027-01-12',
    });
    assert.equal(adminTermUpdate.status, 200, 'administrators retain term settings control');
    const teacherCurrentTerm = await putTerm(termIds[1], { is_current: true }, primaryTeacher.token);
    assert.equal(teacherCurrentTerm.status, 403, 'teachers cannot change the school-wide current term');
    const invalidBoolean = await putTerm(termIds[1], { is_current: 'true' });
    assert.equal(invalidBoolean.status, 400, 'is_current must be a boolean');
    const missing = await putTerm(2_147_483_647, { is_current: true });
    assert.equal(missing.status, 404, 'nonexistent term updates must not return an empty success');

    // Force a failure after the old current flag has been cleared but before
    // the target row can be set. The transaction must restore the old current
    // term rather than leave the school with no current term.
    const targetId = currentId === termIds[1] ? termIds[2] : termIds[1];
    await query(`
      CREATE OR REPLACE FUNCTION bsec17_reject_current_update() RETURNS trigger
      LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.id = ${targetId} AND NEW.is_current = TRUE THEN
          RAISE EXCEPTION 'BSEC17 simulated current-term write failure';
        END IF;
        RETURN NEW;
      END;
      $$;
    `);
    await query(`
      CREATE TRIGGER bsec17_reject_current_update
      BEFORE UPDATE OF is_current ON terms
      FOR EACH ROW EXECUTE FUNCTION bsec17_reject_current_update()
    `);
    triggerCreated = true;

    const failedSwitch = await putTerm(targetId, { is_current: true });
    assert.equal(failedSwitch.status, 500);
    const { rows: afterFailure } = await query(
      'SELECT id FROM terms WHERE school_code=$1 AND is_current=TRUE',
      ['primary'],
    );
    assert.deepEqual(afterFailure.map(row => Number(row.id)), [currentId],
      'failed switch must roll back the previous current-term flag');

    await query('DROP TRIGGER bsec17_reject_current_update ON terms');
    await query('DROP FUNCTION bsec17_reject_current_update()');
    triggerCreated = false;
  } finally {
    if (triggerCreated) {
      await query('DROP TRIGGER IF EXISTS bsec17_reject_current_update ON terms').catch(() => undefined);
      await query('DROP FUNCTION IF EXISTS bsec17_reject_current_update()').catch(() => undefined);
    }
    if (server) {
      server.closeAllConnections();
      await new Promise<void>(resolve => server!.close(() => resolve()));
    }
    if (termIds.length) await query('DELETE FROM terms WHERE id=ANY($1::int[])', [termIds]);
    await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[admin.id, foreignTeacher.id, primaryTeacher.id]]);
    await removeFixtureClasses();
  }
});


test('term creation honors explicit current selection and validates calendar date ranges', async () => {
  const suffix = randomUUID().replaceAll('-', '').slice(0, 10);
  const schoolCode = `term_${suffix}`;
  const academicYear = `TERM/${suffix}`;
  const admin = await createUser('term-create-admin', 'admin', null);
  await query('INSERT INTO schools(code,name) VALUES($1,$2)', [schoolCode, `Term Test ${suffix}`]);
  let server: Server | undefined;
  try {
    const started = await startServer();
    server = started.server;
    const headers = { Authorization: `Bearer ${admin.token}`, 'Content-Type': 'application/json' };
    const post = (body: unknown) => fetch(`${started.baseUrl}/terms`, { method: 'POST', headers, body: JSON.stringify(body) });
    const put = (id: number, body: unknown) => fetch(`${started.baseUrl}/terms/${id}`, { method: 'PUT', headers, body: JSON.stringify(body) });
    const common = { academic_year: academicYear, school_code: schoolCode, days_opened: 12 };

    const firstResponse = await post({ ...common, name: '1st Term', is_current: true, start_date: '2026-09-01', end_date: '2026-12-18' });
    assert.equal(firstResponse.status, 201);
    const firstBody = await firstResponse.json() as { term: { id: number; is_current: boolean; start_date: string; end_date: string } };
    assert.equal(firstBody.term.is_current, true, 'first term response reflects its saved current state');
    assert.equal(new Date(String(firstBody.term.start_date)).toISOString().slice(0, 10), '2026-09-01');
    const firstId = Number(firstBody.term.id);

    const secondResponse = await post({ ...common, name: '2nd Term', start_date: '2027-01-05T00:00:00.000Z', end_date: '2027-04-02' });
    assert.equal(secondResponse.status, 201);
    const secondBody = await secondResponse.json() as { term: { id: number; is_current: boolean } };
    assert.equal(secondBody.term.is_current, false, 'omitting is_current preserves the database default');
    const secondId = Number(secondBody.term.id);

    const thirdResponse = await post({ ...common, name: '3rd Term', is_current: true });
    assert.equal(thirdResponse.status, 201);
    const thirdBody = await thirdResponse.json() as { term: { id: number; is_current: boolean } };
    assert.equal(thirdBody.term.is_current, true, 'subsequent term can be explicitly selected as current');
    const { rows: afterThird } = await query('SELECT id FROM terms WHERE school_code=$1 AND is_current=TRUE', [schoolCode]);
    assert.deepEqual(afterThird.map(row => Number(row.id)), [Number(thirdBody.term.id)]);

    const switchResponse = await put(firstId, { is_current: true });
    assert.equal(switchResponse.status, 200);
    const switchBody = await switchResponse.json() as { term: { id: number; is_current: boolean } };
    assert.equal(switchBody.term.id, firstId);
    assert.equal(switchBody.term.is_current, true, 'switch response reflects the saved current state');
    const { rows: afterSwitch } = await query('SELECT id FROM terms WHERE school_code=$1 AND is_current=TRUE', [schoolCode]);
    assert.deepEqual(afterSwitch.map(row => Number(row.id)), [firstId]);
    assert.ok(secondId > 0);

    const missingDays = await post({ name: 'Missing Days', academic_year: academicYear, school_code: schoolCode });
    assert.equal(missingDays.status, 400, 'term creation requires an explicit administrator days_opened value');

    const invalidInputs = [
      { name: 'Invalid A', start_date: 'not-a-date', end_date: '2026-12-01' },
      { name: 'Invalid B', start_date: '2026-02-30', end_date: '2026-12-01' },
      { name: 'Invalid C', start_date: '2026-09-01', end_date: '2026-02-30' },
      { name: 'Invalid D', start_date: '2026-12-01', end_date: '2026-09-01' },
    ];
    for (const invalid of invalidInputs) {
      const response = await post({ ...common, ...invalid });
      assert.equal(response.status, 400, `${invalid.name} must be rejected as a client error`);
      const body = await response.json() as { error?: string };
      assert.ok(body.error, 'date validation returns a clear error');
    }
    assert.equal((await put(firstId, { start_date: '2026-02-30' })).status, 400);
    assert.equal((await put(firstId, { end_date: '2026-08-31' })).status, 400, 'an update cannot create a reversed range');
    assert.equal((await put(firstId, { is_current: 'true' })).status, 400);
    const { rows: unchanged } = await query('SELECT start_date,end_date,is_current FROM terms WHERE id=$1', [firstId]);
    assert.equal(new Date(String(unchanged[0].start_date)).toISOString().slice(0, 10), '2026-09-01');
    assert.equal(new Date(String(unchanged[0].end_date)).toISOString().slice(0, 10), '2026-12-18');
    assert.equal(unchanged[0].is_current, true);
  } finally {
    if (server) { server.closeAllConnections(); await new Promise<void>(resolve => server!.close(() => resolve())); }
    await query('DELETE FROM terms WHERE school_code=$1 AND academic_year=$2', [schoolCode, academicYear]);
    await query('DELETE FROM schools WHERE code=$1', [schoolCode]);
    await query('DELETE FROM users WHERE id=$1', [admin.id]);
  }
});
