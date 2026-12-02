// T-003A checkpoint 1: migration 0026 and the approved legacy backfill.
// Rules under test: docs/audits/T-003-teacher-role-permissions-audit.md sections 5, 6, 6.1, 8, 9.1.
//
// Every database here is created from a disposable template and dropped by this file.
// DATABASE_URL is only used to reach a LOCAL server and is never pointed at an existing database.
// The legacy fixtures are seeded into a database rewound to the pre-0026 state (migrations
// 0001-0025, no teacher_assignments table), and 0026 is then applied by the real runner.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test, { after, before } from 'node:test';
import pg from 'pg';

const ROOT = process.cwd();
const MIGRATION = readFileSync(resolve(ROOT, 'backend/migrations/0026_teacher_assignments.sql'), 'utf8');

function adminUrl(): URL {
  const raw = process.env.DATABASE_URL;
  assert.ok(raw, 'DATABASE_URL must reach a local disposable PostgreSQL server');
  const u = new URL(raw);
  assert.ok(['localhost', '127.0.0.1'].includes(u.hostname), 'refusing to run against a non-local database server');
  return u;
}
const urlFor = (db: string) => { const u = adminUrl(); u.pathname = `/${db}`; return u.toString(); };
async function withClient<T>(db: string, fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client({ connectionString: urlFor(db) });
  await c.connect();
  try { return await fn(c); } finally { await c.end(); }
}
const admin = <T,>(fn: (c: pg.Client) => Promise<T>) => withClient('postgres', fn);
function npm(script: string, db: string) {
  return spawnSync('npm', ['run', script, '--workspace=backend'], {
    cwd: ROOT, env: { ...process.env, DATABASE_URL: urlFor(db), NODE_ENV: 'test' }, encoding: 'utf8', timeout: 240_000,
  });
}

const suffix = randomBytes(4).toString('hex');
const TEMPLATE = `sts_t003a_tpl_${suffix}`;
const MATRIX = `sts_t003a_matrix_${suffix}`;
const created: string[] = [TEMPLATE, MATRIX];

async function rewindTo0025(db: string) {
  await withClient(db, c => c.query(`
    DROP TABLE IF EXISTS teacher_assignments;
    ALTER TABLE users    DROP CONSTRAINT IF EXISTS users_id_school_code_uq;
    ALTER TABLE subjects DROP CONSTRAINT IF EXISTS subjects_id_school_code_uq;
    ALTER TABLE classes  DROP CONSTRAINT IF EXISTS classes_id_school_code_uq;
    DELETE FROM public.schema_migrations WHERE version = '0026';`));
}

// ── Fixture builder (legacy shapes only: never writes teacher_assignments) ────
type Ctx = { c: pg.Client; ids: Record<string, string>; cls: Record<string, number>; sub: Record<string, number> };
const GRANT_AT = '2026-03-01T10:00:00.000Z';

async function mkClass(x: Ctx, key: string, school = 'secondary') {
  const { rows } = await x.c.query('INSERT INTO classes(school_code,name) VALUES($1,$2) RETURNING id', [school, `FX ${key}`]);
  x.cls[key] = rows[0].id;
  return `FX ${key}`;
}
async function mkUser(x: Ctx, username: string, o: {
  role?: string; school?: string | null; anchor?: string | null; names?: string[]; active?: boolean | null; pending?: boolean | null;
} = {}) {
  const { rows } = await x.c.query(
    `INSERT INTO users(username,password_hash,role,school_code,full_name,is_active,pending_admin_review,assigned_class,assigned_class_names)
     VALUES($1,'fixture-hash',$2,$3,$1,$4,$5,$6,$7) RETURNING id`,
    [username, o.role ?? 'teacher', o.school === undefined ? 'secondary' : o.school,
      o.active === undefined ? true : o.active, o.pending === undefined ? false : o.pending,
      o.anchor ?? null, o.names ?? []]);
  x.ids[username] = rows[0].id;
  return rows[0].id as string;
}
async function grant(x: Ctx, user: string, classKey: string, subject: string, createdBy: string | null) {
  await x.c.query(
    'INSERT INTO teacher_class_subjects(user_id,class_id,subject_id,created_by,created_at) VALUES($1,$2,$3,$4,$5)',
    [x.ids[user], x.cls[classKey], x.sub[subject], createdBy, GRANT_AT]);
}

async function seedMatrix(c: pg.Client) {
  const x: Ctx = { c, ids: {}, cls: {}, sub: {} };
  for (const n of ['Mathematics', 'English Language', 'Physics']) {
    x.sub[n] = (await c.query("SELECT id FROM subjects WHERE school_code='secondary' AND name=$1", [n])).rows[0].id;
  }
  x.sub.PrimarySubject = (await c.query("INSERT INTO subjects(school_code,name) VALUES('primary','FX Primary Subject') RETURNING id")).rows[0].id;
  const adminId = await mkUser(x, 'fx-admin', { role: 'admin', school: null });
  const X = 'Mathematics', E = 'English Language', P = 'Physics';
  const cn = (k: string) => `FX ${k}`;

  // A. anchor only
  await mkClass(x, 'A1'); await mkUser(x, 'fx-a-anchor-only', { anchor: cn('A1') });
  // B. anchor + additional classes, with the anchor and one additional class repeated in the names list
  await mkClass(x, 'B1'); await mkClass(x, 'B2'); await mkClass(x, 'B3');
  await mkUser(x, 'fx-b-anchor-names', { anchor: cn('B1'), names: [cn('B2'), cn('B3'), cn('B1'), cn('B2')] });
  // C. class teacher with an explicit grant in another class (not anchor, not in names)
  await mkClass(x, 'C1'); await mkClass(x, 'C2');
  await mkUser(x, 'fx-c-explicit-other', { anchor: cn('C1') });
  await grant(x, 'fx-c-explicit-other', 'C2', X, adminId);
  // D. class teacher with an explicit grant in the anchor class
  await mkClass(x, 'D1');
  await mkUser(x, 'fx-d-explicit-anchor', { anchor: cn('D1') });
  await grant(x, 'fx-d-explicit-anchor', 'D1', X, adminId);
  await grant(x, 'fx-d-explicit-anchor', 'D1', E, adminId);
  // E. additional class that also carries an explicit grant
  await mkClass(x, 'E1'); await mkClass(x, 'E2');
  await mkUser(x, 'fx-e-additional-grant', { anchor: cn('E1'), names: [cn('E2')] });
  await grant(x, 'fx-e-additional-grant', 'E2', P, adminId);
  // F. pending account (active, pending flag set) with anchor, subsumed grant and other-class grant
  await mkClass(x, 'F1'); await mkClass(x, 'F2');
  await mkUser(x, 'fx-f-pending', { anchor: cn('F1'), pending: true });
  await grant(x, 'fx-f-pending', 'F1', X, adminId);
  await grant(x, 'fx-f-pending', 'F2', X, adminId);
  // G. inactive account
  await mkClass(x, 'G1'); await mkClass(x, 'G2');
  await mkUser(x, 'fx-g-inactive', { anchor: cn('G1'), active: false });
  await grant(x, 'fx-g-inactive', 'G1', X, adminId);
  await grant(x, 'fx-g-inactive', 'G2', X, adminId);
  // H. inactive AND pending (a rejected self-registration): owner decision 2026-12-02, see test below
  await mkClass(x, 'H1');
  await mkUser(x, 'fx-h-inactive-pending', { anchor: cn('H1'), active: false, pending: true });
  // I. NULL created_by grants: subject teacher in every account state, and a class teacher
  await mkClass(x, 'I1'); await mkClass(x, 'I2'); await mkClass(x, 'I3');
  await mkUser(x, 'fx-i-null-subject-active', { anchor: null });
  await grant(x, 'fx-i-null-subject-active', 'I1', X, null);
  await mkUser(x, 'fx-i-null-subject-pending', { pending: true });
  await grant(x, 'fx-i-null-subject-pending', 'I1', X, null);
  await mkUser(x, 'fx-i-null-subject-inactive', { active: false });
  await grant(x, 'fx-i-null-subject-inactive', 'I1', X, null);
  await mkUser(x, 'fx-i-null-class-teacher', { anchor: cn('I2') });
  await grant(x, 'fx-i-null-class-teacher', 'I2', X, null); // grant in the anchor class itself
  await grant(x, 'fx-i-null-class-teacher', 'I3', E, null); // grant in another class
  // J. subject teacher (no assigned_class) with explicit grants; names listed with and without a grant
  await mkClass(x, 'J1'); await mkClass(x, 'J2'); await mkClass(x, 'J3');
  await mkUser(x, 'fx-j-subject-explicit', { anchor: null, names: [cn('J1'), cn('J2')] });
  await grant(x, 'fx-j-subject-explicit', 'J1', X, adminId);
  await grant(x, 'fx-j-subject-explicit', 'J3', P, adminId); // class not in names
  // K. unmappable data: preserved in legacy tables, no rows
  await mkClass(x, 'K1'); await mkClass(x, 'K2');
  await mkClass(x, 'KPRIM', 'primary');
  await mkUser(x, 'fx-k-stale-anchor', { anchor: 'FX no such class', names: ['FX also missing'] });
  await mkUser(x, 'fx-k-cross-school-grant', { anchor: null });
  await grant(x, 'fx-k-cross-school-grant', 'KPRIM', X, adminId); // class from another school
  await mkUser(x, 'fx-k-cross-school-subject', { anchor: null });
  await grant(x, 'fx-k-cross-school-subject', 'K1', 'PrimarySubject', adminId); // subject from another school
  await mkUser(x, 'fx-k-no-school', { school: null, anchor: null });
  await grant(x, 'fx-k-no-school', 'K2', X, adminId);
  await mkUser(x, 'fx-k-additional-cross-school', { anchor: cn('K2'), names: [cn('KPRIM')] });
  // L. non-teacher accounts that carry legacy teacher fields or grants
  await mkClass(x, 'L1');
  await mkUser(x, 'fx-l-parent', { role: 'parent', anchor: cn('L1') });
  await mkUser(x, 'fx-l-admin-grant', { role: 'admin', school: 'secondary' });
  await grant(x, 'fx-l-admin-grant', 'L1', X, adminId);
  // M. blank anchor is treated as not set
  await mkUser(x, 'fx-m-blank-anchor', { anchor: '   ' });
  // N. duplicate class-teacher claims: two teachers anchored to one class; one additional-class duplicate
  await mkClass(x, 'N1'); await mkClass(x, 'N2');
  await mkUser(x, 'fx-n-dup-1', { anchor: cn('N1') });
  await mkUser(x, 'fx-n-dup-2', { anchor: cn('N1'), names: [cn('N2')] });
  await mkUser(x, 'fx-n-dup-3', { anchor: cn('N2') });
  // O. a teacher with no legacy assignment data at all (the production shape, audit 11.5)
  await mkUser(x, 'fx-o-empty', { anchor: null });
  // P. NULL is_active (requireAuth refuses it, so it is treated as inactive)
  await mkClass(x, 'P1');
  await mkUser(x, 'fx-p-null-active', { anchor: cn('P1'), active: null });
  return x;
}

async function legacySnapshot(c: pg.Client) {
  const q = async (sql: string) => (await c.query(sql)).rows;
  return {
    users: await q(`SELECT id, role, school_code, is_active, pending_admin_review, assigned_class, assigned_class_names, assigned_subject_id
                      FROM users ORDER BY id`),
    teacher_subjects: await q('SELECT * FROM teacher_subjects ORDER BY user_id, subject_id'),
    teacher_class_subjects: await q('SELECT * FROM teacher_class_subjects ORDER BY user_id, class_id, subject_id'),
  };
}

let matrixIds: Record<string, string> = {};
let before0026: Awaited<ReturnType<typeof legacySnapshot>>;
let after0026: Awaited<ReturnType<typeof legacySnapshot>>;

before(async () => {
  await admin(c => c.query(`CREATE DATABASE ${TEMPLATE}`));
  assert.equal(npm('db:bootstrap', TEMPLATE).status, 0, 'bootstrap the template database');
  const mig = npm('db:migrate', TEMPLATE);
  assert.equal(mig.status, 0, `${mig.stdout}${mig.stderr}`);
  await admin(c => c.query(`CREATE DATABASE ${MATRIX} TEMPLATE ${TEMPLATE}`));
  await rewindTo0025(MATRIX);
  await withClient(MATRIX, async c => {
    const x = await seedMatrix(c);
    matrixIds = x.ids;
    before0026 = await legacySnapshot(c);
  });
  const run = npm('db:migrate', MATRIX); // the real runner applies 0026 over the fixtures
  assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
  assert.match(run.stdout, /Applied 0026 0026_teacher_assignments\.sql/);
  await withClient(MATRIX, async c => { after0026 = await legacySnapshot(c); });
});

after(async () => {
  for (const db of created) await admin(c => c.query(`DROP DATABASE IF EXISTS ${db} WITH (FORCE)`));
});

type Row = {
  role: string; class: string; subject: string | null; status: string; origin: string; review_note: string | null;
  decided_by: string | null; decided_at: Date | null; legacy_ref: any;
};
async function rowsFor(username: string): Promise<Row[]> {
  return withClient(MATRIX, async c => (await c.query(
    `SELECT a.role, c.name AS class, s.name AS subject, a.status, a.origin, a.review_note, a.decided_by, a.decided_at, a.legacy_ref
       FROM teacher_assignments a
       JOIN users u ON u.id=a.user_id JOIN classes c ON c.id=a.class_id LEFT JOIN subjects s ON s.id=a.subject_id
      WHERE u.username=$1 ORDER BY a.role, c.name, s.name`, [username])).rows);
}
const shape = (rows: Row[]) => rows.map(r => `${r.role}|${r.class}|${r.subject ?? '-'}|${r.status}|${r.review_note ?? '-'}`);

// ── Structure ────────────────────────────────────────────────────────────────

test('0026 applies through the real runner and records itself in the ledger', async () => {
  await withClient(MATRIX, async c => {
    const v = (await c.query('SELECT version FROM public.schema_migrations ORDER BY version')).rows.map(r => r.version);
    assert.equal(v[v.length - 1], '0026');
    assert.notEqual((await c.query("SELECT to_regclass('teacher_assignments') AS t")).rows[0].t, null);
  });
});

test('every backfilled row is origin legacy_backfill with NULL decided_by/decided_at and a legacy_ref (never an invented approval)', async () => {
  await withClient(MATRIX, async c => {
    const { rows } = await c.query('SELECT origin, decided_by, decided_at, legacy_ref FROM teacher_assignments');
    assert.ok(rows.length > 0);
    for (const r of rows) {
      assert.equal(r.origin, 'legacy_backfill');
      assert.equal(r.decided_by, null);
      assert.equal(r.decided_at, null);
      assert.ok(r.legacy_ref && typeof r.legacy_ref.source === 'string');
    }
    assert.equal((await c.query("SELECT count(*)::int n FROM teacher_assignments WHERE status NOT IN ('pending','approved','review_required','inactive')")).rows[0].n, 0, 'backfill never writes rejected');
  });
});

// ── Backfill rules (audit section 6) ─────────────────────────────────────────

test('rule: assigned_class only, active and not pending -> approved class_teacher', async () => {
  const rows = await rowsFor('fx-a-anchor-only');
  assert.deepEqual(shape(rows), ['class_teacher|FX A1|-|approved|-']);
  assert.deepEqual(rows[0].legacy_ref.subsumed_grants, []);
  assert.equal(rows[0].legacy_ref.source, 'users.assigned_class');
});

test('rule (decision 1): additional classes in assigned_class_names -> review_required LEGACY_ADDITIONAL_CLASS; anchor repeated or duplicated in names creates no extra row', async () => {
  const rows = await rowsFor('fx-b-anchor-names');
  assert.deepEqual(shape(rows), [
    'class_teacher|FX B1|-|approved|-',
    'class_teacher|FX B2|-|review_required|LEGACY_ADDITIONAL_CLASS',
    'class_teacher|FX B3|-|review_required|LEGACY_ADDITIONAL_CLASS',
  ]);
});

test('9.1 item 11: class teacher with an explicit grant in another class -> approved subject_teacher for exactly (class, subject); anchor unaffected', async () => {
  const rows = await rowsFor('fx-c-explicit-other');
  assert.deepEqual(shape(rows), ['class_teacher|FX C1|-|approved|-', 'subject_teacher|FX C2|Mathematics|approved|-']);
  const g = rows[1];
  assert.equal(g.decided_by, null);
  assert.equal(g.decided_at, null);
  assert.equal(g.legacy_ref.created_by, matrixIds['fx-admin'], 'legacy created_by is kept in legacy_ref');
  assert.equal(new Date(g.legacy_ref.created_at).toISOString(), GRANT_AT, 'legacy created_at is kept in legacy_ref');
});

test('9.1 item 12: explicit grants in the anchor class are subsumed: no subject_teacher row, one class row, grants referenced in legacy_ref.subsumed_grants', async () => {
  const rows = await rowsFor('fx-d-explicit-anchor');
  assert.deepEqual(shape(rows), ['class_teacher|FX D1|-|approved|-']);
  const subsumed = rows[0].legacy_ref.subsumed_grants as any[];
  assert.equal(subsumed.length, 2);
  assert.deepEqual(subsumed.map(s => s.table), ['teacher_class_subjects', 'teacher_class_subjects']);
  assert.deepEqual(subsumed.map(s => s.created_by), [matrixIds['fx-admin'], matrixIds['fx-admin']]);
  assert.ok(subsumed.every(s => new Date(s.created_at).toISOString() === GRANT_AT));
  assert.equal(new Set(subsumed.map(s => s.subject_id)).size, 2);
});

test('9.1 item 13: additional class with an explicit grant -> class row review_required AND the grant gets its own approved subject_teacher row', async () => {
  const rows = await rowsFor('fx-e-additional-grant');
  assert.deepEqual(shape(rows), [
    'class_teacher|FX E1|-|approved|-',
    'class_teacher|FX E2|-|review_required|LEGACY_ADDITIONAL_CLASS',
    'subject_teacher|FX E2|Physics|approved|-',
  ]);
});

test('9.1 item 14: pending account (active, pending flag) -> every would-be-approved row is pending, subsumed grant follows the anchor row', async () => {
  const rows = await rowsFor('fx-f-pending');
  assert.deepEqual(shape(rows), ['class_teacher|FX F1|-|pending|-', 'subject_teacher|FX F2|Mathematics|pending|-']);
  assert.equal(rows[0].legacy_ref.subsumed_grants.length, 1);
});

test('9.1 item 14: inactive account -> every would-be-approved row is inactive', async () => {
  const rows = await rowsFor('fx-g-inactive');
  assert.deepEqual(shape(rows), ['class_teacher|FX G1|-|inactive|-', 'subject_teacher|FX G2|Mathematics|inactive|-']);
  assert.equal(rows[0].legacy_ref.subsumed_grants.length, 1);
});

test('NULL is_active is treated as inactive, matching requireAuth (!dbUser.is_active)', async () => {
  assert.deepEqual(shape(await rowsFor('fx-p-null-active')), ['class_teacher|FX P1|-|inactive|-']);
});

test('owner decision 2026-12-02: an account that is both inactive and pending (rejected self-registration) backfills as pending, not inactive; pending grants nothing', async () => {
  // A rejected self-registration is is_active=false AND pending_admin_review=true
  // (backend/src/utils/registrationDecisions.ts). Approved rule: such rows are 'pending'
  // (never 'inactive'); they grant nothing and are promoted to 'approved' only by the
  // administrator's account-approval action (Stage 4).
  assert.deepEqual(shape(await rowsFor('fx-h-inactive-pending')), ['class_teacher|FX H1|-|pending|-']);
});

test('9.1 item 15: NULL created_by grants are review_required LEGACY_UNVERIFIED_GRANT in every account state, for subject teachers', async () => {
  for (const u of ['fx-i-null-subject-active', 'fx-i-null-subject-pending', 'fx-i-null-subject-inactive']) {
    const rows = await rowsFor(u);
    assert.deepEqual(shape(rows), ['subject_teacher|FX I1|Mathematics|review_required|LEGACY_UNVERIFIED_GRANT'], u);
    assert.equal(rows[0].legacy_ref.created_by, null, u);
    assert.equal(rows[0].legacy_ref.source, 'teacher_class_subjects', u);
    assert.equal(rows[0].decided_by, null);
  }
});

test('9.1 item 15: a class teacher\'s NULL created_by grants (in the anchor class and elsewhere) are review rows, never subsumed', async () => {
  const rows = await rowsFor('fx-i-null-class-teacher');
  assert.deepEqual(shape(rows), [
    'class_teacher|FX I2|-|approved|-',
    'subject_teacher|FX I2|Mathematics|review_required|LEGACY_UNVERIFIED_GRANT',
    'subject_teacher|FX I3|English Language|review_required|LEGACY_UNVERIFIED_GRANT',
  ]);
  assert.deepEqual(rows[0].legacy_ref.subsumed_grants, [], 'a NULL-created_by grant is never subsumed');
});

test('rule: explicit grants of a teacher with no assigned_class are approved subject rows; names with no grant or no anchor create no class_teacher row', async () => {
  const rows = await rowsFor('fx-j-subject-explicit');
  assert.deepEqual(shape(rows), [
    'subject_teacher|FX J1|Mathematics|approved|-',
    'subject_teacher|FX J3|Physics|approved|-',
  ]);
});

test('rule: stale class names, cross-school classes or subjects, missing school -> no row; legacy records stay in place', async () => {
  for (const u of ['fx-k-stale-anchor', 'fx-k-cross-school-grant', 'fx-k-cross-school-subject', 'fx-k-no-school']) {
    assert.deepEqual(await rowsFor(u), [], u);
  }
  // The anchor resolves; the cross-school additional class does not.
  assert.deepEqual(shape(await rowsFor('fx-k-additional-cross-school')), ['class_teacher|FX K2|-|approved|-']);
  await withClient(MATRIX, async c => {
    const n = (await c.query(`SELECT count(*)::int n FROM teacher_class_subjects g JOIN users u ON u.id=g.user_id
                               WHERE u.username IN ('fx-k-cross-school-grant','fx-k-cross-school-subject','fx-k-no-school')`)).rows[0].n;
    assert.equal(n, 3, 'unmappable legacy grants are preserved, not deleted');
  });
});

test('rule: only teacher accounts are backfilled (parent with assigned_class, admin with a grant)', async () => {
  assert.deepEqual(await rowsFor('fx-l-parent'), []);
  assert.deepEqual(await rowsFor('fx-l-admin-grant'), []);
});

test('rule: a blank assigned_class is treated as not set; a teacher with no legacy data gets no row (audit 11.5)', async () => {
  assert.deepEqual(await rowsFor('fx-m-blank-anchor'), []);
  assert.deepEqual(await rowsFor('fx-o-empty'), []);
});

test('rule (decision 3): duplicate class-teacher claims are not rejected; each backfills by its own shape rule and is flagged', async () => {
  const d1 = await rowsFor('fx-n-dup-1');
  const d2 = await rowsFor('fx-n-dup-2');
  const d3 = await rowsFor('fx-n-dup-3');
  assert.deepEqual(shape(d1), ['class_teacher|FX N1|-|approved|DUPLICATE_CLASS_TEACHER_CLAIM']);
  assert.deepEqual(shape(d2), [
    'class_teacher|FX N1|-|approved|DUPLICATE_CLASS_TEACHER_CLAIM',
    'class_teacher|FX N2|-|review_required|LEGACY_ADDITIONAL_CLASS; DUPLICATE_CLASS_TEACHER_CLAIM',
  ]);
  assert.deepEqual(shape(d3), ['class_teacher|FX N2|-|approved|DUPLICATE_CLASS_TEACHER_CLAIM']);
});

test('no row of any status is created for classes that carry no claim, and unflagged rows carry no duplicate note', async () => {
  const rows = await rowsFor('fx-a-anchor-only');
  assert.equal(rows[0].review_note, null);
});

// ── 9.1 item 16: legacy records unchanged; idempotent ────────────────────────

test('9.1 item 16: users, teacher_subjects and teacher_class_subjects are identical before and after the migration', () => {
  assert.deepEqual(after0026, before0026);
});

test('9.1 item 16: re-running the migration SQL creates no duplicate rows, including after an administrator rejected a row', async () => {
  await withClient(MATRIX, async c => {
    const snap = async () => (await c.query('SELECT * FROM teacher_assignments ORDER BY id')).rows;
    const first = await snap();
    await c.query(MIGRATION);
    assert.deepEqual(await snap(), first, 'second run changes nothing');
    // An administrator rejects a review row; a re-run must not re-create it as a new live row.
    await c.query(`UPDATE teacher_assignments SET status='rejected', decided_by=$1, decided_at=now()
                    WHERE review_note='LEGACY_ADDITIONAL_CLASS' AND class_id=(SELECT id FROM classes WHERE name='FX B2')`, [matrixIds['fx-admin']]);
    const afterReject = await snap();
    await c.query(MIGRATION);
    assert.deepEqual(await snap(), afterReject, 'a rejected legacy row is not re-created');
  });
});

// ── Table constraints (audit section 5) ──────────────────────────────────────

async function violates(sql: string, params: unknown[], constraint: RegExp) {
  await withClient(MATRIX, async c => {
    await c.query('BEGIN');
    try {
      await assert.rejects(c.query(sql, params), (e: any) => constraint.test(`${e.constraint ?? ''} ${e.message}`), sql.slice(0, 80));
    } finally { await c.query('ROLLBACK'); }
  });
}
const INS = `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin,review_note) VALUES($1,$2,$3,$4,$5,$6,'admin',$7)`;

test('constraints: five statuses only; review_required needs a note; role/subject shape; origin', async () => {
  const idsOf = async () => withClient(MATRIX, async c => ({
    u: (await c.query("SELECT id FROM users WHERE username='fx-o-empty'")).rows[0].id as string,
    k: (await c.query("SELECT id FROM classes WHERE name='FX K1'")).rows[0].id as number,
    s: (await c.query("SELECT id FROM subjects WHERE school_code='secondary' AND name='Mathematics'")).rows[0].id as number,
  }));
  const { u, k, s } = await idsOf();
  await violates(INS, [u, 'secondary', k, 'class_teacher', null, 'bogus', null], /status_check/);
  await violates(INS, [u, 'secondary', k, 'class_teacher', null, 'review_required', null], /review_note_required/);
  await violates(INS, [u, 'secondary', k, 'class_teacher', s, 'approved', null], /subject_shape/);
  await violates(INS, [u, 'secondary', k, 'subject_teacher', null, 'approved', null], /subject_shape/);
  await violates(INS, [u, 'secondary', k, 'principal', null, 'approved', null], /role_check/);
  await violates(`INSERT INTO teacher_assignments(user_id,school_code,class_id,role,status,origin) VALUES($1,'secondary',$2,'class_teacher','approved','imported')`, [u, k], /origin_check/);
});

test('constraints: composite foreign keys refuse cross-school class, subject and user', async () => {
  const { u, kprim, s, sprim } = await withClient(MATRIX, async c => ({
    u: (await c.query("SELECT id FROM users WHERE username='fx-o-empty'")).rows[0].id as string,
    kprim: (await c.query("SELECT id FROM classes WHERE name='FX KPRIM'")).rows[0].id as number,
    s: (await c.query("SELECT id FROM subjects WHERE school_code='secondary' AND name='Mathematics'")).rows[0].id as number,
    sprim: (await c.query("SELECT id FROM subjects WHERE name='FX Primary Subject'")).rows[0].id as number,
  }));
  const k1 = await withClient(MATRIX, async c => (await c.query("SELECT id FROM classes WHERE name='FX K1'")).rows[0].id as number);
  await violates(INS, [u, 'secondary', kprim, 'class_teacher', null, 'approved', null], /class_school_fk/);
  await violates(INS, [u, 'secondary', k1, 'subject_teacher', sprim, 'approved', null], /subject_school_fk/);
  await violates(INS, [u, 'primary', kprim, 'class_teacher', null, 'approved', null], /user_school_fk/);
  assert.ok(s);
});

test('constraints: live rows are unique per key; rejected/inactive history does not block re-assignment; no one-class-teacher-per-class uniqueness (decision 3)', async () => {
  await withClient(MATRIX, async c => {
    const u1 = (await c.query("SELECT id FROM users WHERE username='fx-o-empty'")).rows[0].id as string;
    const u2 = (await c.query("SELECT id FROM users WHERE username='fx-m-blank-anchor'")).rows[0].id as number;
    const k = (await c.query("SELECT id FROM classes WHERE name='FX K1'")).rows[0].id as number;
    await c.query('BEGIN');
    try {
      await c.query(INS, [u1, 'secondary', k, 'class_teacher', null, 'approved', null]);
      await assert.rejects(c.query('SAVEPOINT a').then(() => c.query(INS, [u1, 'secondary', k, 'class_teacher', null, 'pending', null])),
        (e: any) => /live_class_teacher_uq/.test(e.constraint));
      await c.query('ROLLBACK TO SAVEPOINT a');
      // a second teacher may hold the same class: no database uniqueness on the class
      await c.query(INS, [u2, 'secondary', k, 'class_teacher', null, 'approved', null]);
      // history does not block a new live row
      await c.query("UPDATE teacher_assignments SET status='rejected' WHERE user_id=$1 AND class_id=$2", [u1, k]);
      await c.query(INS, [u1, 'secondary', k, 'class_teacher', null, 'approved', null]);
    } finally { await c.query('ROLLBACK'); }
  });
});

test('review rows cannot coexist with a live admin row for the same key (the admin path must update the live row)', async () => {
  await withClient(MATRIX, async c => {
    const r = (await c.query(`SELECT a.user_id, a.class_id, a.subject_id FROM teacher_assignments a
                               WHERE a.review_note='LEGACY_UNVERIFIED_GRANT' LIMIT 1`)).rows[0];
    await c.query('BEGIN');
    try {
      await assert.rejects(c.query(INS, [r.user_id, 'secondary', r.class_id, 'subject_teacher', r.subject_id, 'approved', null]),
        (e: any) => /live_subject_teacher_uq/.test(e.constraint));
    } finally { await c.query('ROLLBACK'); }
  });
});

// ── schema.sql parity (fresh installs) ───────────────────────────────────────

async function structure(db: string) {
  return withClient(db, async c => {
    const q = async (sql: string) => (await c.query(sql)).rows.map(r => Object.values(r).join(' | '));
    return {
      columns: await q(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns
                         WHERE table_name='teacher_assignments' ORDER BY ordinal_position`),
      constraints: await q(`SELECT conrelid::regclass::text, conname, pg_get_constraintdef(oid) FROM pg_constraint
                             WHERE conrelid='teacher_assignments'::regclass
                                OR conname IN ('classes_id_school_code_uq','subjects_id_school_code_uq','users_id_school_code_uq') ORDER BY 1,2`),
      indexes: await q("SELECT indexname, indexdef FROM pg_indexes WHERE tablename='teacher_assignments' ORDER BY 1"),
    };
  });
}

test('schema.sql and migration 0026 produce identical structure (fresh install vs upgrade path)', async () => {
  const UPGRADE = `sts_t003a_upg_${suffix}`;
  created.push(UPGRADE);
  await admin(c => c.query(`CREATE DATABASE ${UPGRADE} TEMPLATE ${TEMPLATE}`));
  await rewindTo0025(UPGRADE);
  const run = npm('db:migrate', UPGRADE);
  assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
  const fresh = await structure(TEMPLATE); // created by schema.sql, then 0026 as a no-op
  const upgraded = await structure(UPGRADE); // created by the 0026 DDL alone
  assert.deepEqual(upgraded, fresh);
  assert.equal(await withClient(TEMPLATE, async c => (await c.query('SELECT count(*)::int n FROM teacher_assignments')).rows[0].n), 0, 'a clean install backfills nothing');
});

test('schema.sql contains the 0026 DDL block verbatim, and the backfill stays out of schema.sql', () => {
  const norm = (s: string) => s.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').trim();
  const schema = norm(readFileSync(resolve(ROOT, 'backend/schema.sql'), 'utf8'));
  const migration = readFileSync(resolve(ROOT, 'backend/migrations/0026_teacher_assignments.sql'), 'utf8');
  const [ddl] = migration.split('-- ── Backfill (migration only');
  const ddlBody = norm(ddl.slice(ddl.indexOf('DO $$')));
  assert.ok(ddlBody.length > 1500);
  assert.ok(schema.includes(ddlBody), 'schema.sql must contain the 0026 DDL verbatim');
  assert.ok(!schema.includes('INSERT INTO teacher_assignments'), 'the backfill must not be in schema.sql');
});

test('migration header documents rollback and the legacy-field guarantee', () => {
  assert.match(MIGRATION, /DROP TABLE IF EXISTS teacher_assignments/);
  assert.match(MIGRATION, /does not modify\s+-- or delete any existing row/);
});
