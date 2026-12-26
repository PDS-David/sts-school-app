// Prompt 2B increment D: (1) a missing/invalid PIN_PEPPER is detected BEFORE
// `db:migrate` can modify the database; (2) migrations 0019 onward apply
// together, in one run, on a disposable database holding legacy users.
// Every database here is created and dropped by this file; DATABASE_URL is only
// used to reach the local server and is never pointed at an existing database.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import test from 'node:test';
import pg from 'pg';
import { runStartupPreflight } from '../backend/src/utils/startupPreflight.js';

const ROOT = process.cwd();
const VALID_PEPPER = 'preflight-test-pepper-0123456789-abcdef-0123456789';

function adminUrl(): URL {
  const raw = process.env.DATABASE_URL;
  assert.ok(raw, 'DATABASE_URL must reach a local disposable PostgreSQL server');
  const u = new URL(raw);
  assert.ok(['localhost', '127.0.0.1'].includes(u.hostname), 'refusing to run against a non-local database server');
  return u;
}
function urlFor(dbName: string): string {
  const u = adminUrl();
  u.pathname = `/${dbName}`;
  return u.toString();
}
async function withAdmin<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client({ connectionString: urlFor('postgres') });
  await c.connect();
  try { return await fn(c); } finally { await c.end(); }
}
async function createDb(): Promise<string> {
  const name = `sts_pinmig_${randomBytes(5).toString('hex')}`;
  await withAdmin(c => c.query(`CREATE DATABASE ${name}`));
  return name;
}
async function dropDb(name: string) {
  await withAdmin(c => c.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`));
}
async function withDb<T>(name: string, fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client({ connectionString: urlFor(name) });
  await c.connect();
  try { return await fn(c); } finally { await c.end(); }
}
function npm(script: string, dbName: string, extraEnv: Record<string, string | undefined> = {}) {
  const env: NodeJS.ProcessEnv = { ...process.env, DATABASE_URL: urlFor(dbName), ...extraEnv };
  for (const k of Object.keys(extraEnv)) if (extraEnv[k] === undefined) delete env[k];
  return spawnSync('npm', ['run', script, '--workspace=backend'], { cwd: ROOT, env, encoding: 'utf8', timeout: 240_000 });
}
const ledger = async (c: pg.Client) =>
  (await c.query('SELECT version FROM public.schema_migrations ORDER BY version')).rows.map(r => r.version as string);

// ── Preflight: pure rule ─────────────────────────────────────────────────────

test('preflight: production without a valid PIN_PEPPER is refused; valid or non-production passes', () => {
  const prod = (PIN_PEPPER?: string) => runStartupPreflight({ NODE_ENV: 'production', ...(PIN_PEPPER === undefined ? {} : { PIN_PEPPER }) } as NodeJS.ProcessEnv);
  assert.equal(prod().ok, false, 'missing pepper refused');
  assert.equal(prod('').ok, false, 'empty pepper refused');
  assert.equal(prod('   ').ok, false, 'blank pepper refused');
  assert.equal(prod('too-short').ok, false, 'short pepper refused');
  assert.equal(prod(' '.repeat(40)).ok, false, 'whitespace-padded blank refused');
  assert.equal(prod(VALID_PEPPER).ok, true, 'valid pepper accepted');
  assert.equal(runStartupPreflight({ NODE_ENV: 'test' } as NodeJS.ProcessEnv).ok, true, 'same rule as the server: only production enforces');
  const refused = prod('too-short');
  assert.ok(!refused.ok && !JSON.stringify(refused).includes('too-short'), 'the refusal never echoes the value');
});

test('start script runs the preflight before db:migrate and before the server', () => {
  const start: string = JSON.parse(readFileSync(resolve(ROOT, 'backend/package.json'), 'utf8')).scripts.start;
  const order = ['start:preflight', 'db:migrate', 'node dist/index.js'].map(s => start.indexOf(s));
  assert.ok(order.every(i => i >= 0), `start script must contain all three steps: ${start}`);
  assert.ok(order[0] < order[1] && order[1] < order[2], `preflight must precede migration: ${start}`);
  assert.ok(!/\|\||;/.test(start), 'steps must be chained with && only, so a failed preflight stops the chain');
});

// ── Preflight: behaviour against a disposable database ───────────────────────

test('npm start chain: bad PIN_PEPPER stops before any migration; valid pepper then migrates', async () => {
  const db = await createDb();
  try {
    assert.equal(npm('db:bootstrap', db, { NODE_ENV: 'test' }).status, 0, 'bootstrap disposable schema');
    const before = await withDb(db, async c => ({
      versions: await ledger(c),
      userCols: (await c.query(`SELECT column_name FROM information_schema.columns WHERE table_name='users' ORDER BY 1`)).rows.length,
    }));

    // Rewind the ledger so 0019/0020 are genuinely pending, as on a pre-Prompt-2 database.
    await withDb(db, c => c.query(`DELETE FROM public.schema_migrations WHERE version >= '0019'`));
    const pendingBefore = await withDb(db, ledger);
    assert.ok(!pendingBefore.includes('0019') && !pendingBefore.includes('0020'));

    // The real start script with the final `node dist/index.js` swapped for `true`
    // (we are testing the chain up to the server, not starting a server).
    const start: string = JSON.parse(readFileSync(resolve(ROOT, 'backend/package.json'), 'utf8')).scripts.start;
    const chain = start.replace('node dist/index.js', 'echo SERVER_WOULD_START_HERE');
    const run = (envExtra: Record<string, string>) => spawnSync('bash', ['-c', `cd backend && ${chain}`], {
      cwd: ROOT, encoding: 'utf8', timeout: 240_000,
      env: { ...process.env, DATABASE_URL: urlFor(db), DATABASE_SSL: 'false', NODE_ENV: 'production', PIN_PEPPER: '', ...envExtra },
    });

    for (const bad of ['', 'short']) {
      const r = run({ PIN_PEPPER: bad });
      assert.notEqual(r.status, 0, `start must fail with PIN_PEPPER='${bad}'`);
      assert.ok(!/SERVER_WOULD_START_HERE/.test(r.stdout), 'the server step must never be reached');
      assert.ok(!/Applied 00/.test(r.stdout + r.stderr), 'no migration may be applied');
      assert.ok(!r.stdout.includes(bad || '\u0000') || bad === '', 'value never printed');
      assert.deepEqual(await withDb(db, ledger), pendingBefore, 'migration ledger unchanged');
    }
    const after = await withDb(db, async c => (await c.query(`SELECT column_name FROM information_schema.columns WHERE table_name='users'`)).rows.length);
    assert.equal(after, before.userCols, 'database structure unchanged after the refused starts');

    const ok = run({ PIN_PEPPER: VALID_PEPPER });
    assert.equal(ok.status, 0, `valid pepper proceeds: ${ok.stdout}${ok.stderr}`);
    assert.match(ok.stdout, /Applied 0019/);
    assert.match(ok.stdout, /Applied 0020/);
    assert.ok(ok.stdout.indexOf('Applied 0019') < ok.stdout.indexOf('Applied 0020'), '0019 before 0020');
    assert.match(ok.stdout, /SERVER_WOULD_START_HERE/, 'chain reaches the server step');
  } finally {
    await dropDb(db);
  }
});

// ── 0019 onward together, with legacy users present ──────────────────────────

test('migrations 0019 through 0039 apply together, seed canonical secondary subjects, stage NERDC packages, and preserve existing users', async () => {
  const db = await createDb();
  try {
    assert.equal(npm('db:bootstrap', db, { NODE_ENV: 'test' }).status, 0);
    // bootstrap stamps only the 0001 baseline; bring the ledger forward once so we can safely rebuild the pre-0019 state below.
    assert.equal(npm('db:migrate', db, { NODE_ENV: 'test' }).status, 0);

    // Rebuild the pre-Prompt-2 state (migrations 0001-0018 only): remove the
    // objects added by migrations 0019 and 0025, then seed legacy users.
    await withDb(db, async c => {
      await c.query(`
        DROP TRIGGER IF EXISTS users_enforce_pin_state_trg ON users;
        DROP FUNCTION IF EXISTS users_enforce_pin_state();
        DROP TABLE IF EXISTS auth_sessions, auth_login_lanes, auth_login_attempts CASCADE;
        ALTER TABLE users DROP CONSTRAINT IF EXISTS users_pin_hash_version_check;
        ALTER TABLE users DROP COLUMN IF EXISTS must_set_pin, DROP COLUMN IF EXISTS pin_hash_version, DROP COLUMN IF EXISTS pin_set_at;
        DELETE FROM public.student_curriculum_lesson_progress;
        ALTER TABLE public.student_curriculum_lesson_progress
          DROP CONSTRAINT IF EXISTS student_curriculum_practice_attempts_array,
          DROP CONSTRAINT IF EXISTS student_curriculum_weak_areas_array;
        ALTER TABLE public.student_curriculum_lesson_progress
          DROP COLUMN IF EXISTS practice_attempts,
          DROP COLUMN IF EXISTS weak_areas,
          ALTER COLUMN completed_at SET DEFAULT now(),
          ALTER COLUMN completed_at SET NOT NULL;
        DROP TABLE IF EXISTS nerdc_curriculum_topics, nerdc_curriculum_packages CASCADE;
        DROP TABLE IF EXISTS attendance_calendar_days CASCADE;
        ALTER TABLE attendance DROP COLUMN IF EXISTS last_attendance_date;
        ALTER TABLE topics DROP COLUMN IF EXISTS curriculum_source, DROP COLUMN IF EXISTS nerdc_package_id;
        DELETE FROM public.schema_migrations WHERE version >= '0019';
      -- 0024 is data-only; clear its disposable test rows so the migration's insert path is exercised again.
      DELETE FROM public.subjects WHERE school_code = 'secondary' AND name IN (
        'Agricultural Science','Biology','Bookkeeping','Catering Craft','Chemistry','Civic Education',
        'Commerce','Computer Studies','CRS/IRS','Data Processing','Economics','English Language',
        'Financial Accounting','Food and Nutrition','French','Further Mathematics','Geography','Government',
        'Literature-in-English','Mathematics','Physical & Health Education','Physics','Technical Drawing','Yoruba'
      );`);
      const ins = (u: string, role: string, extra = '') => c.query(
        `INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review,must_change_pw)
         VALUES($1,$2,$3,'Seed',$4,TRUE,FALSE,${extra || 'FALSE'})`,
        [u, `legacy-hash-${u}`, role, role === 'admin' ? null : 'primary']);
      await ins('seed-student', 'student');
      await ins('seed-parent', 'parent');
      await ins('seed-teacher', 'teacher');
      await ins('seed-admin', 'admin');
      await ins('seed-issued-teacher', 'teacher', 'TRUE'); // legacy (pre-PIN) administrator-issued temporary credential
      await ins('seed-issued-admin', 'admin', 'TRUE'); // forced flag with NO audit record of an administrator reset (e.g. default/bootstrap account)
      await ins('seed-reset-admin', 'admin', 'TRUE'); // forced flag caused by an old administrator-issued reset
      await c.query(
        `INSERT INTO audit_log(actor_name, action, entity, entity_id, detail, outcome)
         SELECT 'seed-actor', 'reset_password', 'user', id::text,
                'administrator reset user password; forced password change on next login', 'success'
           FROM users WHERE username='seed-reset-admin'`);
    });
    const hashesBefore = await withDb(db, async c => (await c.query('SELECT username,password_hash FROM users ORDER BY username')).rows);
    const versionsBefore = await withDb(db, ledger);
    assert.ok(!versionsBefore.includes('0019') && !versionsBefore.includes('0020') && !versionsBefore.includes('0021') && !versionsBefore.includes('0024'));

    const run = npm('db:migrate', db, { NODE_ENV: 'test' }); // = `db:migrate --all`
    assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
    const applied = [...run.stdout.matchAll(/Applied (\d{4})/g)].map(m => m[1]);
    // The ledger is rewound to before 0019, so every later migration is pending too.
    assert.deepEqual(applied, ['0019', '0020', '0021', '0022', '0023', '0024', '0025', '0026', '0027', '0028', '0029', '0030', '0031', '0032', '0033', '0034', '0035', '0036', '0037', '0038', '0039'], 'all pending authentication, reporting, catalogue, staged-curriculum, teacher-assignment, attendance-calendar, jurisdiction, learner-practice and NERDC preview-comment migrations apply in order');

    await withDb(db, async c => {
      const versions = await ledger(c);
      assert.ok(versions.includes('0019') && versions.includes('0020') && versions.includes('0021') && versions.includes('0024') && versions.includes('0025') && versions.includes('0027') && versions.includes('0028') && versions.includes('0029') && versions.includes('0030') && versions.includes('0031') && versions.includes('0032') && versions.includes('0033') && versions.includes('0034') && versions.includes('0035') && versions.includes('0036') && versions.includes('0037') && versions.includes('0038'));
      assert.equal((await c.query("SELECT count(*)::int AS n FROM public.subjects WHERE school_code='secondary' AND name IN ('Agricultural Science','Biology','Bookkeeping','Catering Craft','Chemistry','Civic Education','Commerce','Computer Studies','CRS/IRS','Data Processing','Economics','English Language','Financial Accounting','Food and Nutrition','French','Further Mathematics','Geography','Government','Literature-in-English','Mathematics','Physical & Health Education','Physics','Technical Drawing','Yoruba')")).rows[0].n, 24, '0024 inserts all 24 canonical secondary subjects');
      assert.equal((await c.query("SELECT to_regclass('teacher_class_subjects') AS table_name")).rows[0].table_name !== null, true, '0021 teacher subject grants table is installed');
      assert.equal((await c.query("SELECT to_regclass('teacher_report_submissions') AS table_name")).rows[0].table_name !== null, true, '0031 teacher report submission storage is installed');
      assert.equal((await c.query("SELECT to_regclass('teacher_class_subject_overrides') AS table_name")).rows[0].table_name !== null, true, '0033 class-scoped subject overrides are installed');
      assert.equal((await c.query("SELECT to_regclass('attendance_calendar_days') AS table_name")).rows[0].table_name !== null, true, '0035 attendance calendar storage is installed');
      assert.equal((await c.query("SELECT count(*)::int AS n FROM information_schema.columns WHERE table_name='attendance' AND column_name='last_attendance_date'")).rows[0].n, 1, '0035 attendance date tracking is installed');
      const practiceColumns = await c.query(`SELECT column_name, is_nullable FROM information_schema.columns WHERE table_schema='public' AND table_name='student_curriculum_lesson_progress' AND column_name IN ('completed_at','practice_attempts','weak_areas') ORDER BY column_name`);
      assert.deepEqual(practiceColumns.rows, [
        { column_name: 'completed_at', is_nullable: 'YES' },
        { column_name: 'practice_attempts', is_nullable: 'NO' },
        { column_name: 'weak_areas', is_nullable: 'NO' },
      ], '0037 stores practice-only progress without marking a lesson complete');
      const practiceConstraints = await c.query(`SELECT conname FROM pg_constraint WHERE conrelid='public.student_curriculum_lesson_progress'::regclass AND conname IN ('student_curriculum_practice_attempts_array','student_curriculum_weak_areas_array') ORDER BY conname`);
      assert.deepEqual(practiceConstraints.rows.map(row => row.conname), ['student_curriculum_practice_attempts_array', 'student_curriculum_weak_areas_array'], '0037 constrains practice progress arrays');
      assert.equal((await c.query("SELECT count(*)::int AS n FROM public.subjects WHERE school_code='secondary' AND name IN ('Business Studies','History')")).rows[0].n, 2, '0033 adds Business Studies and History to the secondary catalogue');
      assert.equal((await c.query("SELECT to_regclass('nerdc_curriculum_packages') AS table_name")).rows[0].table_name !== null, true, '0025 staged NERDC package table is installed');
      assert.equal((await c.query("SELECT to_regclass('nerdc_curriculum_topics') AS table_name")).rows[0].table_name !== null, true, '0025 staged NERDC topic table is installed');
      const sourceColumn = await c.query("SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='topics' AND column_name IN ('curriculum_source','nerdc_package_id')");
      assert.deepEqual(sourceColumn.rows.map(r => r.column_name).sort(), ['curriculum_source', 'nerdc_package_id'], '0025 links activated topic rows to staged source packages');
      const flags = Object.fromEntries((await c.query(
        'SELECT username, must_set_pin, must_change_pw, pin_hash_version, pin_set_at FROM users')).rows.map(r => [r.username, r]));
      for (const u of ['seed-student', 'seed-parent', 'seed-teacher']) {
        assert.equal(flags[u].must_set_pin, false, `${u}: existing public-role account is not forced to change its PIN`);
        assert.equal(flags[u].pin_hash_version, null, `${u}: credential not rehashed by migration`);
        assert.equal(flags[u].pin_set_at, null);
      }
      assert.equal(flags['seed-admin'].must_set_pin, false, 'administrator accounts are never gated');
      // Legacy-format hash (unknown length): left as stored; the sign-in step
      // decides from the credential actually typed (see 0023 and /auth/login).
      assert.equal(flags['seed-issued-teacher'].must_change_pw, true, 'legacy temporary credential is not cleared by migration');
      assert.equal(flags['seed-reset-admin'].must_change_pw, false, '0023: flag attributable to an old administrator reset is cleared');
      assert.equal(flags['seed-issued-admin'].must_change_pw, true, '0023: an administrator flag with no reset event on record is left untouched');
      assert.equal((await c.query('SELECT 1 FROM auth_sessions')).rowCount, 0, 'no session created or invalidated');
      assert.equal((await c.query(`SELECT 1 FROM pg_trigger WHERE tgname='users_enforce_pin_state_trg'`)).rowCount, 1, 'PIN-state trigger present');
      const hashesAfter = (await c.query('SELECT username,password_hash FROM users ORDER BY username')).rows;
      assert.deepEqual(hashesAfter, hashesBefore, 'no credential was altered');
      assert.equal((await c.query(`SELECT 1 FROM pg_indexes WHERE indexname='users_username_global_norm_uq'`)).rowCount, 0, 'no global username unique index');
    });

    // Re-running is a no-op (checksums verified, nothing pending).
    const again = npm('db:migrate', db, { NODE_ENV: 'test' });
    assert.equal(again.status, 0);
    assert.ok(!/Applied 00/.test(again.stdout), 'second run applies nothing');
  } finally {
    await dropDb(db);
  }
});
