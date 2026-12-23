import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import financeRouter from '../backend/src/routes/finance.js';
import studentsRouter from '../backend/src/routes/students.js';
import registrationsRouter from '../backend/src/routes/registrations.js';
import adminRouter from '../backend/src/routes/admin.js';
import messagesRouter from '../backend/src/routes/messages.js';
import academicRouter from '../backend/src/routes/academic.js';
import { signAccess } from '../backend/src/utils/jwt.js';

after(async () => {
  await pool.end();
});

interface Fixture {
  adminId: string;
  studentId: string;
  termId: number;
  feeItemIds: number[];
  token: string;
}

async function createFixture(label: string): Promise<Fixture> {
  const suffix = randomUUID();
  const username = `bsec15-${label}-${suffix}`;
  const { rows: users } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review)
     VALUES($1,'test-hash','finance_admin','BSEC15 Finance Admin',NULL,TRUE,FALSE)
     RETURNING id`,
    [username],
  );
  const adminId = String(users[0].id);

  const { rows: students } = await query(
    `INSERT INTO students(full_name,class_name,school_code,admission_number)
     VALUES($1,'Primary 4','primary',$2) RETURNING id`,
    ['BSEC15 Invoice Student', `BSEC15-${suffix}`],
  );
  const studentId = String(students[0].id);

  const { rows: terms } = await query(
    `INSERT INTO terms(name,academic_year,school_code)
     VALUES('1st Term',$1,'primary') RETURNING id`,
    [`BSEC15/${suffix}`],
  );
  const termId = Number(terms[0].id);

  const feeItemIds: number[] = [];
  for (const item of [
    { name: 'Class fee', amount: 125.5, school: 'primary', className: 'Primary 4' },
    { name: 'School-wide fee', amount: 75, school: 'primary', className: null },
    { name: 'Other-class fee', amount: 40, school: 'primary', className: 'Primary 5' },
    { name: 'Other-school fee', amount: 60, school: 'secondary', className: null },
  ]) {
    const { rows } = await query(
      `INSERT INTO fee_items(school_code,name,amount,class_name)
       VALUES($1,$2,$3,$4) RETURNING id`,
      [item.school, `${item.name} ${suffix}`, item.amount, item.className],
    );
    feeItemIds.push(Number(rows[0].id));
  }

  return {
    adminId,
    studentId,
    termId,
    feeItemIds,
    token: signAccess({
      id: adminId,
      username,
      role: 'finance_admin',
      school_code: null,
      assigned_class: null,
      assigned_subject_ids: [],
    }),
  };
}

async function cleanupFixture(fixture: Fixture): Promise<void> {
  await query('DELETE FROM invoices WHERE student_id=$1', [fixture.studentId]);
  await query('DELETE FROM fee_items WHERE id=ANY($1::int[])', [fixture.feeItemIds]);
  await query('DELETE FROM students WHERE id=$1', [fixture.studentId]);
  await query('DELETE FROM terms WHERE id=$1', [fixture.termId]);
  await query('UPDATE users SET is_active=FALSE WHERE id=$1', [fixture.adminId]);
}

async function startFinanceServer(): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  app.use(express.json());
  app.use('/finance', financeRouter);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const port = (server.address() as AddressInfo).port;
  return { server, baseUrl: `http://127.0.0.1:${port}/finance` };
}

async function waitForFeeItemLock(): Promise<boolean> {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const { rows } = await query(
      `SELECT COUNT(*)::int AS count
         FROM pg_stat_activity
        WHERE datname=current_database()
          AND wait_event_type='Lock'
          AND query ILIKE '%FROM fee_items WHERE id = ANY%'`,
    );
    if (rows[0]?.count > 0) return true;
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  return false;
}

test('invoice creation rejects invalid class/school references and validates IDs before writes', async () => {
  const fixture = await createFixture('validation');
  let server: Server | undefined;

  try {
    const started = await startFinanceServer();
    server = started.server;
    const send = (body: unknown) => fetch(`${started.baseUrl}/invoices`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${fixture.token}`,
        'Content-Type': 'application/json',
        'x-school-code': 'primary',
      },
      body: JSON.stringify(body),
    });

    const malformed = await send({
      student_id: fixture.studentId,
      term_id: fixture.termId,
      fee_item_ids: [fixture.feeItemIds[0], fixture.feeItemIds[0]],
    });
    assert.equal(malformed.status, 400, 'duplicate fee-item IDs must be rejected');

    const badId = await send({
      student_id: 'not-a-uuid',
      term_id: fixture.termId,
      fee_item_ids: [fixture.feeItemIds[0]],
    });
    assert.equal(badId.status, 400, 'malformed student IDs must not reach PostgreSQL');

    const wrongClass = await send({
      student_id: fixture.studentId,
      term_id: fixture.termId,
      fee_item_ids: [fixture.feeItemIds[2]],
    });
    assert.equal(wrongClass.status, 400);
    assert.match((await wrongClass.json() as { error: string }).error, /does not apply to class/);

    const wrongSchool = await send({
      student_id: fixture.studentId,
      term_id: fixture.termId,
      fee_item_ids: [fixture.feeItemIds[3]],
    });
    assert.equal(wrongSchool.status, 400);
    assert.match((await wrongSchool.json() as { error: string }).error, /different school/);

    const missingItem = await send({
      student_id: fixture.studentId,
      term_id: fixture.termId,
      fee_item_ids: [2_147_483_647],
    });
    assert.equal(missingItem.status, 400);

    const valid = await send({
      student_id: fixture.studentId,
      term_id: fixture.termId,
      fee_item_ids: [fixture.feeItemIds[0], fixture.feeItemIds[1]],
    });
    assert.equal(valid.status, 201);
    const payload = await valid.json() as { invoice: { id: string; total: string | number } };
    assert.equal(Number(payload.invoice.total), 200.5);

    const { rows: lineItems } = await query(
      'SELECT fee_item_id, amount FROM invoice_items WHERE invoice_id=$1 ORDER BY fee_item_id',
      [payload.invoice.id],
    );
    assert.equal(lineItems.length, 2);
    assert.equal(Number(lineItems.reduce((sum, item) => sum + Number(item.amount), 0)), 200.5);
    const { rows: invoiceAudit } = await query(
      "SELECT action,school_code,metadata FROM audit_log WHERE entity='invoice' AND entity_id=$1 ORDER BY id DESC LIMIT 1",
      [payload.invoice.id],
    );
    assert.equal(invoiceAudit[0].action, 'create_invoice');
    assert.equal(invoiceAudit[0].school_code, 'primary');
    assert.equal(invoiceAudit[0].metadata.fee_item_count, 2);

    const { rows: invoiceCount } = await query(
      'SELECT COUNT(*)::int AS count FROM invoices WHERE student_id=$1',
      [fixture.studentId],
    );
    assert.equal(invoiceCount[0].count, 1, 'rejected requests must not leave partial invoice records');
  } finally {
    if (server) {
      server.closeAllConnections();
      await new Promise<void>(resolve => server!.close(() => resolve()));
    }
    await cleanupFixture(fixture);
  }
});

test('invoice creation rechecks fee-item class ownership after a concurrent update', async () => {
  const fixture = await createFixture('locking');
  let server: Server | undefined;
  const lockClient = await pool.connect();

  try {
    const started = await startFinanceServer();
    server = started.server;
    await lockClient.query('BEGIN');
    await lockClient.query('SELECT id FROM fee_items WHERE id=$1 FOR UPDATE', [fixture.feeItemIds[0]]);

    // Start the API call only after acquiring the conflicting row lock. Its
    // SELECT ... FOR SHARE must wait; it must not validate stale class data.
    const pendingResponse = fetch(`${started.baseUrl}/invoices`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${fixture.token}`,
        'Content-Type': 'application/json',
        'x-school-code': 'primary',
      },
      body: JSON.stringify({
        student_id: fixture.studentId,
        term_id: fixture.termId,
        fee_item_ids: [fixture.feeItemIds[0]],
      }),
    });

    assert.equal(await waitForFeeItemLock(), true, 'invoice validation should wait for the locked fee item');
    await lockClient.query(
      "UPDATE fee_items SET class_name='Primary 5' WHERE id=$1",
      [fixture.feeItemIds[0]],
    );
    await lockClient.query('COMMIT');

    const response = await pendingResponse;
    assert.equal(response.status, 400, 'the changed class applicability must be revalidated after the lock is released');
    assert.match((await response.json() as { error: string }).error, /does not apply to class/);

    const { rows } = await query('SELECT COUNT(*)::int AS count FROM invoices WHERE student_id=$1', [fixture.studentId]);
    assert.equal(rows[0].count, 0, 'a concurrently invalidated fee item must not create an invoice');
  } finally {
    await lockClient.query('ROLLBACK').catch(() => undefined);
    lockClient.release();
    if (server) {
      server.closeAllConnections();
      await new Promise<void>(resolve => server!.close(() => resolve()));
    }
    await cleanupFixture(fixture);
  }
});


async function createInvoiceViewer(
  label: string,
  role: 'parent' | 'finance_admin',
): Promise<{ id: string; token: string }> {
  const username = `bsec22-${label}-${randomUUID()}`;
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review)
     VALUES($1,'test-hash',$2,$3,NULL,TRUE,FALSE) RETURNING id`,
    [username, role, `BSEC22 ${label}`],
  );
  const id = String(rows[0].id);
  return {
    id,
    token: signAccess({
      id,
      username,
      role,
      school_code: null,
      assigned_class: null,
      assigned_subject_ids: [],
    }),
  };
}

test('parents can read invoices only for active linked wards while finance admins retain historical access', async () => {
  const parent = await createInvoiceViewer('parent', 'parent');
  const financeAdmin = await createInvoiceViewer('finance-admin', 'finance_admin');
  const suffix = randomUUID();
  const studentIds: string[] = [];
  const invoiceIds: string[] = [];
  let server: Server | undefined;

  try {
    for (const label of ['active-ward', 'deleted-ward', 'unrelated-student']) {
      const { rows } = await query(
        `INSERT INTO students(full_name,class_name,school_code,admission_number)
         VALUES($1,'Primary 4','primary',$2) RETURNING id`,
        [`BSEC22 ${label}`, `BSEC22-${label}-${suffix}`],
      );
      studentIds.push(String(rows[0].id));
    }
    await query('UPDATE students SET deleted_at=now() WHERE id=$1', [studentIds[1]]);
    await query(
      'INSERT INTO parent_wards(parent_id,student_id) VALUES($1,$2),($1,$3)',
      [parent.id, studentIds[0], studentIds[1]],
    );

    for (const [studentId, total] of [[studentIds[0], 125], [studentIds[1], 250], [studentIds[2], 375]] as const) {
      const { rows } = await query(
        'INSERT INTO invoices(student_id,total,status) VALUES($1,$2,\'unpaid\') RETURNING id',
        [studentId, total],
      );
      invoiceIds.push(String(rows[0].id));
    }

    const started = await startFinanceServer();
    server = started.server;
    const getInvoices = (token: string, queryString = '') => fetch(
      `${started.baseUrl}/invoices${queryString}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );

    const parentResponse = await getInvoices(parent.token);
    assert.equal(parentResponse.status, 200);
    const parentPayload = await parentResponse.json() as {
      invoices: Array<{ id: string; student_id: string }>;
    };
    assert.deepEqual(parentPayload.invoices.map(invoice => invoice.id), [invoiceIds[0]],
      'parent must not see invoices for deleted or unlinked students');

    const deletedWardFilter = await getInvoices(parent.token, `?student_id=${studentIds[1]}`);
    assert.equal(deletedWardFilter.status, 200);
    assert.deepEqual((await deletedWardFilter.json() as { invoices: unknown[] }).invoices, [],
      'a student_id filter must not bypass active-ward scoping');

    const unrelatedWardFilter = await getInvoices(parent.token, `?student_id=${studentIds[2]}`);
    assert.equal(unrelatedWardFilter.status, 200);
    assert.deepEqual((await unrelatedWardFilter.json() as { invoices: unknown[] }).invoices, [],
      'a parent cannot request an invoice for an unlinked student');

    const financeResponse = await fetch(`${started.baseUrl}/invoices`, { headers: { Authorization: `Bearer ${financeAdmin.token}`, 'x-school-code': 'primary' } });
    assert.equal(financeResponse.status, 200);
    const financePayload = await financeResponse.json() as { invoices: Array<{ id: string }> };
    assert.deepEqual(
      financePayload.invoices.map(invoice => invoice.id).sort(),
      invoiceIds.slice().sort(),
      'finance administrators retain access to historical invoices for deleted wards',
    );
  } finally {
    if (server) {
      server.closeAllConnections();
      await new Promise<void>(resolve => server!.close(() => resolve()));
    }
    if (invoiceIds.length) await query('DELETE FROM invoices WHERE id=ANY($1::uuid[])', [invoiceIds]);
    if (studentIds.length) {
      await query('DELETE FROM parent_wards WHERE student_id=ANY($1::uuid[])', [studentIds]);
      await query('DELETE FROM students WHERE id=ANY($1::uuid[])', [studentIds]);
    }
    await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[parent.id, financeAdmin.id]]);
  }
});



test('parent fee schedules follow linked ward campuses and cannot be widened by query parameters', async () => {
  const parent = await createInvoiceViewer('fee-schedule-parent', 'parent');
  const primaryOnlyParent = await createInvoiceViewer('primary-only-fee-parent', 'parent');
  const suffix = randomUUID();
  const studentIds: string[] = [];
  const feeItemIds: number[] = [];
  let server: Server | undefined;

  try {
    for (const [label, schoolCode] of [
      ['primary-ward', 'primary'],
      ['secondary-ward', 'secondary'],
    ] as const) {
      const { rows } = await query(
        `INSERT INTO students(full_name,class_name,school_code,admission_number)
         VALUES($1,'Primary 4',$2,$3) RETURNING id`,
        [`BSEC22 ${label}`, schoolCode, `BSEC22-${label}-${suffix}`],
      );
      studentIds.push(String(rows[0].id));
    }
    await query(
      'INSERT INTO parent_wards(parent_id,student_id) VALUES($1,$2),($1,$3),($4,$2)',
      [parent.id, studentIds[0], studentIds[1], primaryOnlyParent.id],
    );

    for (const [label, schoolCode] of [
      ['primary-fee', 'primary'],
      ['secondary-fee', 'secondary'],
    ] as const) {
      const { rows } = await query(
        'INSERT INTO fee_items(school_code,name,amount) VALUES($1,$2,100) RETURNING id',
        [schoolCode, `BSEC22 ${label} ${suffix}`],
      );
      feeItemIds.push(Number(rows[0].id));
    }

    const started = await startFinanceServer();
    server = started.server;
    const getFeeItems = (token: string, queryString = '') => fetch(
      `${started.baseUrl}/fee-items${queryString}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );

    const allLinkedCampuses = await getFeeItems(parent.token);
    assert.equal(allLinkedCampuses.status, 200);
    assert.deepEqual(
      (await allLinkedCampuses.json() as { fee_items: Array<{ id: number }> }).fee_items.map(item => item.id).sort(),
      feeItemIds.slice().sort(),
      'parents may see fee schedules only for campuses containing their active linked wards',
    );

    const selectedSecondaryCampus = await getFeeItems(parent.token, '?school_code=secondary');
    assert.equal(selectedSecondaryCampus.status, 200);
    assert.deepEqual(
      (await selectedSecondaryCampus.json() as { fee_items: Array<{ id: number }> }).fee_items.map(item => item.id),
      [feeItemIds[1]],
      'a parent can select a linked ward campus and receive that campus fee schedule',
    );

    const unlinkedCampus = await getFeeItems(primaryOnlyParent.token, '?school_code=secondary');
    assert.equal(unlinkedCampus.status, 200);
    assert.deepEqual(
      (await unlinkedCampus.json() as { fee_items: unknown[] }).fee_items,
      [],
      'a school_code query parameter must not expose a campus without a linked ward',
    );
  } finally {
    if (server) {
      server.closeAllConnections();
      await new Promise<void>(resolve => server!.close(() => resolve()));
    }
    if (feeItemIds.length) await query('DELETE FROM fee_items WHERE id=ANY($1::int[])', [feeItemIds]);
    if (studentIds.length) {
      await query('DELETE FROM parent_wards WHERE student_id=ANY($1::uuid[])', [studentIds]);
      await query('DELETE FROM students WHERE id=ANY($1::uuid[])', [studentIds]);
    }
    await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[parent.id, primaryOnlyParent.id]]);
  }
});


test('fee item creation rejects invalid amounts and unknown or missing campuses', async () => {
  const financeAdmin = await createInvoiceViewer('fee-item-validation', 'finance_admin');
  let server: Server | undefined;
  const createdIds: number[] = [];

  try {
    const started = await startFinanceServer();
    server = started.server;
    const send = (body: unknown, school = 'primary') => fetch(`${started.baseUrl}/fee-items`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${financeAdmin.token}`,
        'Content-Type': 'application/json',
        'x-school-code': school,
      },
      body: JSON.stringify(body),
    });

    const missingSchool = await send({ name: 'Valid fee', amount: 100 });
    assert.equal(missingSchool.status, 400, 'finance_admin must explicitly select a campus');

    const invalidAmount = await send({ name: 'Invalid fee', amount: 0, school_code: 'primary' });
    assert.equal(invalidAmount.status, 400, 'fee amounts must be greater than zero');

    const unknownSchool = await send({ name: 'Unknown campus fee', amount: 100, school_code: 'unknown' }, 'unknown');
    assert.equal(unknownSchool.status, 400, 'fee items cannot be created for an unknown campus');

    const valid = await send({ name: '  Valid fee  ', amount: '125.50', class_name: 'Primary 4', school_code: 'primary' });
    assert.equal(valid.status, 201);
    const payload = await valid.json() as { fee_item: { id: number; name: string; amount: string | number } };
    createdIds.push(payload.fee_item.id);
    assert.equal(payload.fee_item.name, 'Valid fee');
    assert.equal(Number(payload.fee_item.amount), 125.5);
    const { rows: feeAudit } = await query(
      "SELECT action,school_code,metadata FROM audit_log WHERE entity='fee_item' AND entity_id=$1 ORDER BY id DESC LIMIT 1",
      [payload.fee_item.id],
    );
    assert.equal(feeAudit[0].action, 'create_fee_item');
    assert.equal(feeAudit[0].school_code, 'primary');
  } finally {
    if (server) {
      server.closeAllConnections();
      await new Promise<void>(resolve => server!.close(() => resolve()));
    }
    if (createdIds.length) await query('DELETE FROM fee_items WHERE id=ANY($1::int[])', [createdIds]);
    await query('UPDATE users SET is_active=FALSE WHERE id=$1', [financeAdmin.id]);
  }
});


test('Finance Admin reads and mutates only the selected campus and records payment audit history', { timeout: 90000 }, async () => {
  console.log('[finance-test] Finance Admin reads and mutates only the selected campus started');
  const fetchBounded = (url: string, init: RequestInit = {}) => fetch(url, { ...init, signal: AbortSignal.timeout(15000) });
  const financeAdmin = await createInvoiceViewer('campus-scope', 'finance_admin');
  const suffix = randomUUID();
  const studentIds: string[] = [];
  const invoiceIds: string[] = [];
  const feeIds: number[] = [];
  let server: Server | undefined;
  try {
    for (const [label, school] of [['primary', 'primary'], ['secondary', 'secondary']] as const) {
      const { rows } = await query(
        `INSERT INTO students(full_name,class_name,school_code,admission_number)
         VALUES($1,$2,$3,$4) RETURNING id`,
        [`BSEC31 ${label}`, school === 'primary' ? 'Primary 4' : 'JSS 1', school, `BSEC31-${label}-${suffix}`],
      );
      studentIds.push(String(rows[0].id));
      const { rows: invoiceRows } = await query(
        'INSERT INTO invoices(student_id,total,status) VALUES($1,100,\'unpaid\') RETURNING id',
        [studentIds.at(-1)],
      );
      invoiceIds.push(String(invoiceRows[0].id));
      const { rows: feeRows } = await query(
        'INSERT INTO fee_items(school_code,name,amount) VALUES($1,$2,100) RETURNING id',
        [school, `BSEC31 ${label} fee ${suffix}`],
      );
      feeIds.push(Number(feeRows[0].id));
    }
    const started = await startFinanceServer();
    server = started.server;
    const auth = { Authorization: `Bearer ${financeAdmin.token}` };
    const noCampus = await fetchBounded(`${started.baseUrl}/invoices`, { headers: auth });
    assert.equal(noCampus.status, 400, 'finance-admin invoice reads require a selected campus');
    const noCampusFees = await fetchBounded(`${started.baseUrl}/fee-items`, { headers: auth });
    assert.equal(noCampusFees.status, 400, 'finance-admin fee-item reads require a selected campus');
    const invalidCampusFees = await fetchBounded(`${started.baseUrl}/fee-items`, { headers: { ...auth, 'x-school-code': 'unknown' } });
    assert.equal(invalidCampusFees.status, 400, 'finance-admin cannot select an unregistered campus');
    const mismatchedFeeWrite = await fetchBounded(`${started.baseUrl}/fee-items`, {
      method: 'POST', headers: { ...auth, 'Content-Type': 'application/json', 'x-school-code': 'primary' },
      body: JSON.stringify({ name: 'Wrong campus fee', amount: 10, school_code: 'secondary' }),
    });
    assert.equal(mismatchedFeeWrite.status, 403, 'the body cannot override the selected campus');
    const crossCampusCreate = await fetchBounded(`${started.baseUrl}/invoices`, {
      method: 'POST', headers: { ...auth, 'Content-Type': 'application/json', 'x-school-code': 'secondary' },
      body: JSON.stringify({ student_id: studentIds[0], term_id: 1, fee_item_ids: [feeIds[1]] }),
    });
    assert.equal(crossCampusCreate.status, 404, 'invoice creation cannot use a student from another campus');
    for (const [index, school] of ['primary', 'secondary'].entries()) {
      const response = await fetchBounded(`${started.baseUrl}/invoices`, { headers: { ...auth, 'x-school-code': school } });
      assert.equal(response.status, 200);
      const payload = await response.json() as { invoices: Array<{ id: string; school_code: string }> };
      assert.deepEqual(payload.invoices.map(row => row.id), [invoiceIds[index]]);
      assert.ok(payload.invoices.every(row => row.school_code === school));
      const fees = await fetchBounded(`${started.baseUrl}/fee-items`, { headers: { ...auth, 'x-school-code': school } });
      assert.equal(fees.status, 200);
      const feePayload = await fees.json() as { fee_items: Array<{ id: number; school_code: string }> };
      assert.ok(feePayload.fee_items.every(row => row.school_code === school));
      assert.ok(feePayload.fee_items.some(row => row.id === feeIds[index]));
    }

    const wrongCampusUpdate = await fetchBounded(`${started.baseUrl}/invoices/${invoiceIds[0]}/status`, {
      method: 'PUT', headers: { ...auth, 'Content-Type': 'application/json', 'x-school-code': 'secondary' },
      body: JSON.stringify({ status: 'paid' }),
    });
    assert.equal(wrongCampusUpdate.status, 404, 'a campus switch cannot mutate an invoice from another campus');
    const unchanged = await query('SELECT status FROM invoices WHERE id=$1', [invoiceIds[0]]);
    assert.equal(unchanged.rows[0].status, 'unpaid');

    const validUpdate = await fetchBounded(`${started.baseUrl}/invoices/${invoiceIds[0]}/status`, {
      method: 'PUT', headers: { ...auth, 'Content-Type': 'application/json', 'x-school-code': 'primary' },
      body: JSON.stringify({ status: 'paid' }),
    });
    assert.equal(validUpdate.status, 200);
    const audit = await query(
      "SELECT action,school_code,metadata FROM audit_log WHERE entity='invoice' AND entity_id=$1 ORDER BY id DESC LIMIT 1",
      [invoiceIds[0]],
    );
    assert.equal(audit.rows[0].action, 'update_invoice_status');
    assert.equal(audit.rows[0].school_code, 'primary');
    assert.equal(audit.rows[0].metadata.new_status, 'paid');
  } finally {
    if (server) { server.closeAllConnections(); await new Promise<void>(resolve => server!.close(() => resolve())); }
    if (invoiceIds.length) await query('DELETE FROM invoices WHERE id=ANY($1::uuid[])', [invoiceIds]);
    if (feeIds.length) await query('DELETE FROM fee_items WHERE id=ANY($1::int[])', [feeIds]);
    if (studentIds.length) await query('DELETE FROM students WHERE id=ANY($1::uuid[])', [studentIds]);
    // Audit rows are append-only and retain their actor reference. This test database is disposable, so keep the actor fixture rather than deleting its immutable audit history.
  }
});

test('Operations Admin and teachers cannot call finance write endpoints directly', { timeout: 90000 }, async () => {
  console.log('[finance-test] Operations Admin and teachers started');
  const fetchBounded = (url: string, init: RequestInit = {}) => fetch(url, { ...init, signal: AbortSignal.timeout(15000) });
  const ids: string[] = [];
  const tokens: Record<string, string> = {};
  for (const role of ['admin', 'teacher'] as const) {
    const username = `BSEC32-${role}-${randomUUID()}`;
    const { rows } = await query(
      `INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review)
       VALUES($1,'test-hash',$2,$3,'primary',TRUE,FALSE) RETURNING id`,
      [username, role, `BSEC32 ${role}`],
    );
    const id = String(rows[0].id); ids.push(id);
    tokens[role] = signAccess({ id, username, role, school_code: 'primary', assigned_class: null, assigned_subject_ids: [] });
  }
  let server: Server | undefined;
  try {
    const started = await startFinanceServer(); server = started.server;
    for (const role of ['admin', 'teacher'] as const) {
      const response = await fetchBounded(`${started.baseUrl}/fee-items`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokens[role]}`, 'Content-Type': 'application/json', 'x-school-code': 'primary' },
        body: JSON.stringify({ name: 'Denied fee', amount: 10, school_code: 'primary' }),
      });
      assert.equal(response.status, 403, `${role} must be denied even when calling the API directly`);
    }
  } finally {
    if (server) { server.closeAllConnections(); await new Promise<void>(resolve => server!.close(() => resolve())); }
    if (ids.length) await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [ids]);
  }
});

test('Finance Admin role revocation is enforced on the next authenticated request', { timeout: 90000 }, async () => {
  console.log('[finance-test] Finance Admin role revocation started');
  const fetchBounded = (url: string, init: RequestInit = {}) => fetch(url, { ...init, signal: AbortSignal.timeout(15000) });
  const financeAdmin = await createInvoiceViewer('revocation', 'finance_admin');
  let server: Server | undefined;
  try {
    const started = await startFinanceServer(); server = started.server;
    await query("UPDATE users SET role='student' WHERE id=$1", [financeAdmin.id]);
    const response = await fetchBounded(`${started.baseUrl}/fee-items`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${financeAdmin.token}`, 'Content-Type': 'application/json', 'x-school-code': 'primary' },
      body: JSON.stringify({ name: 'Revoked role fee', amount: 10, school_code: 'primary' }),
    });
    assert.equal(response.status, 403, 'database role changes must override stale JWT role claims');
  } finally {
    if (server) { server.closeAllConnections(); await new Promise<void>(resolve => server!.close(() => resolve())); }
    await query('UPDATE users SET is_active=FALSE WHERE id=$1', [financeAdmin.id]);
  }
});


test('Finance Admin is limited to the explicit registration-review exception, not Operations Admin, messaging or student-detail APIs', { timeout: 90000 }, async () => {
  console.log('[finance-test] Finance Admin API boundaries started');
  const fetchBounded = (url: string, init: RequestInit = {}) => fetch(url, { ...init, signal: AbortSignal.timeout(15000) });
  const financeAdmin = await createInvoiceViewer('api-boundaries', 'finance_admin');
  const { rows: pickerStudents } = await query(
    "INSERT INTO students(full_name,class_name,school_code,admission_number) VALUES('Finance Picker Student','Primary 4','primary',$1) RETURNING id",
    [`FINPICK-${randomUUID()}`],
  );
  const pickerStudentId = String(pickerStudents[0].id);
  await query("INSERT INTO report_roster_memberships(student_id,class_name,source_class_name,status) VALUES($1,'Primary 4','Primary 4','active')", [pickerStudentId]);
  let server: Server | undefined;
  try {
    const app = express();
    app.use(express.json());
    app.use('/finance', financeRouter);
    app.use('/students', studentsRouter);
    app.use('/academic', academicRouter);
    app.use('/registrations', registrationsRouter);
    app.use('/admin', adminRouter);
    app.use('/messages', messagesRouter);
    const startedServer = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve, reject) => {
      startedServer.once('listening', resolve);
      startedServer.once('error', reject);
    });
    server = startedServer;
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const headers = { Authorization: `Bearer ${financeAdmin.token}` };

    const registrations = await fetchBounded(`${base}/registrations/pending`, { headers });
    assert.equal(registrations.status, 200, 'the owner-authorised narrow registration review is available');

    const operationsUsers = await fetchBounded(`${base}/admin/users`, { headers });
    assert.equal(operationsUsers.status, 403, 'Finance Admin cannot enter Operations Admin user management');

    const messages = await fetchBounded(`${base}/messages`, { headers });
    assert.equal(messages.status, 403, 'Finance Admin has no message-read permission');

    const studentDetail = await fetchBounded(`${base}/students/${pickerStudentId}`, { headers });
    assert.equal(studentDetail.status, 403, 'Finance Admin cannot use the broad student detail endpoint');

    const rosterMissingCampus = await fetchBounded(`${base}/students?school_code=primary`, { headers });
    assert.equal(rosterMissingCampus.status, 400, 'finance student picker requires the selected campus header');
    const rosterWrongCampus = await fetchBounded(`${base}/students?school_code=secondary`, { headers: { ...headers, 'x-school-code': 'primary' } });
    assert.equal(rosterWrongCampus.status, 403, 'finance student picker cannot override the selected campus');
    const roster = await fetchBounded(`${base}/students?school_code=primary`, { headers: { ...headers, 'x-school-code': 'primary' } });
    assert.equal(roster.status, 200);
    const rosterPayload = await roster.json() as { students: Array<Record<string, unknown>> };
    const pickerRow = rosterPayload.students.find(student => student.id === pickerStudentId);
    assert.ok(pickerRow, 'the selected-campus invoice student is available');
    for (const sensitive of ['gender', 'date_of_birth', 'admission_number', 'created_at']) {
      assert.equal(Object.hasOwn(pickerRow, sensitive), false, `finance student picker must omit ${sensitive}`);
    }

    const termsMissingCampus = await fetchBounded(`${base}/academic/terms?school_code=primary`, { headers });
    assert.equal(termsMissingCampus.status, 400, 'finance term lookup requires the selected campus header');
    const termsWrongCampus = await fetchBounded(`${base}/academic/terms?school_code=secondary`, { headers: { ...headers, 'x-school-code': 'primary' } });
    assert.equal(termsWrongCampus.status, 403, 'finance term lookup cannot override the selected campus');
    const terms = await fetchBounded(`${base}/academic/terms?school_code=primary`, { headers: { ...headers, 'x-school-code': 'primary' } });
    assert.equal(terms.status, 200);
  } finally {
    if (server) { server.closeAllConnections(); await new Promise<void>(resolve => server!.close(() => resolve())); }
    await query("DELETE FROM report_roster_memberships WHERE student_id=$1", [pickerStudentId]);
    await query("DELETE FROM students WHERE id=$1", [pickerStudentId]);
    await query('UPDATE users SET is_active=FALSE WHERE id=$1', [financeAdmin.id]);
  }
});
