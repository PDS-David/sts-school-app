import 'express-async-errors';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const require = (await import('node:module')).createRequire(new URL('../../backend/package.json', import.meta.url));
const { Client } = require('pg');
const adminConnection = process.env.TEST_DATABASE_URL;
const backendDirectory = fileURLToPath(new URL('../../backend/', import.meta.url));

test('school jurisdiction migration rollback/recovery, authenticated admin endpoints, tenant isolation and audit trail', {
  skip: !adminConnection ? 'TEST_DATABASE_URL is not configured (disposable PostgreSQL database required).' : false,
}, async () => {
  const adminClient = new Client({ connectionString: adminConnection });
  await adminClient.connect();
  const databaseName = 'school_jurisdiction_' + randomUUID().replace(/-/g, '');
  let created = false;
  let runtimePool: any;
  let server: any;
  try {
    await adminClient.query('CREATE DATABASE "' + databaseName + '"');
    created = true;
    const target = new URL(adminConnection!);
    target.pathname = '/' + databaseName;
    target.searchParams.delete('options');
    target.searchParams.delete('search_path');
    const targetUrl = target.toString();
    const env = { ...process.env, DATABASE_URL: targetUrl, DATABASE_SSL: 'false', NODE_ENV: 'test' };
    const runMigration = (mode: string) => execFileSync(process.execPath, ['--import', 'tsx', 'src/db/migrate.ts', mode], {
      cwd: backendDirectory, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    });

    runMigration('--fresh');
    const fixture = new Client({ connectionString: targetUrl });
    await fixture.connect();
    try {
      const before = await fixture.query("SELECT code FROM public.schools WHERE code IN ('primary','secondary') ORDER BY code");
      assert.deepEqual(before.rows.map((row: any) => row.code), ['primary', 'secondary']);
      const freshJurisdictionTable = await fixture.query("SELECT to_regclass('public.school_state_jurisdictions') AS table_name");
      assert.ok(freshJurisdictionTable.rows[0].table_name, 'fresh schema contains the jurisdiction table');
      const freshRows = await fixture.query('SELECT school_code FROM public.school_state_jurisdictions');
      assert.deepEqual(freshRows.rows, [], 'fresh schema does not infer state assignments for seeded schools');

      // Remove the fresh-schema copy only inside this disposable test database,
      // then simulate an interrupted numbered migration. Its DDL rolls back and
      // the real migration runner subsequently recovers by applying 0036.
      await fixture.query('DROP TABLE public.school_state_jurisdictions');
      const migrationSql = await readFile(new URL('../../backend/migrations/0036_school_state_jurisdictions.sql', import.meta.url), 'utf8');
      await fixture.query('BEGIN');
      await fixture.query(migrationSql);
      await fixture.query('ROLLBACK');
      const rolledBack = await fixture.query("SELECT to_regclass('public.school_state_jurisdictions') AS table_name");
      assert.equal(rolledBack.rows[0].table_name, null, 'rollback removes the uncommitted migration table');
    } finally {
      await fixture.end();
    }

    const applied = runMigration('--all');
    assert.match(applied, /Applied 0036 0036_school_state_jurisdictions\\.sql/);
    process.env.DATABASE_URL = targetUrl;
    process.env.DATABASE_SSL = 'false';
    process.env.NODE_ENV = 'test';
    const { pool, query } = await import('../../backend/src/db/pool.js');
    runtimePool = pool;
    const { signAccess } = await import('../../backend/src/utils/jwt.js');
    const { default: adminRouter } = await import('../../backend/src/routes/admin.js');
    const express = (await import('express')).default;

    // The baseline already contains these two schools. Migration 0036 must not
    // infer a state for either existing tenant.
    const untouched = await query("SELECT school_code FROM public.school_state_jurisdictions ORDER BY school_code");
    assert.deepEqual(untouched.rows, [], 'existing schools remain unassigned after migration');

    const username = 'jurisdiction-global-admin-' + randomUUID();
    await query(
      `INSERT INTO public.users(username,password_hash,role,full_name,school_code,can_manage_all_schools,is_active,pending_admin_review)
       VALUES($1,'test-hash','admin','Jurisdiction Integration Admin',NULL,TRUE,TRUE,FALSE)`,
      [username],
    );
    const user = await query('SELECT id FROM public.users WHERE username=$1', [username]);
    const actorId = String(user.rows[0].id);
    const token = signAccess({ id: actorId, username, role: 'admin', school_code: null, assigned_class: null, assigned_subject_ids: [] });

    const app = express();
    app.use(express.json());
    app.use('/admin', adminRouter);
    app.use((error: unknown, _req: any, res: any, _next: any) => res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' }));
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const address = server.address();
    const base = `http://127.0.0.1:${address.port}/admin`;
    const call = (method: string, path: string, selectedSchool: string | null, body?: Record<string, unknown>) =>
      fetch(base + path, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(selectedSchool ? { 'x-school-code': selectedSchool } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });

    // No selected tenant means no jurisdiction record can be accessed.
    assert.equal((await call('GET', '/school-jurisdiction?school_code=primary', null)).status, 400);

    // The global school switcher validates registered schools from the database,
    // not a hard-coded Primary/Secondary allowlist.
    await query("INSERT INTO public.schools(code,name) VALUES('jurisdiction-test','Jurisdiction Test School')");
    let response = await call('GET', '/school-jurisdiction', 'jurisdiction-test');
    assert.equal(response.status, 200);
    let body = await response.json() as any;
    assert.equal(body.jurisdiction.school_code, 'jurisdiction-test');
    assert.equal(body.jurisdiction.state_code, null);
    // Missing, malformed and unsupported jurisdiction values fail closed.
    assert.equal((await call('PUT', '/school-jurisdiction', 'primary', { school_code: 'primary', state_code: 'NG-ZZ', source_reference: 'owner-verified-school-record' })).status, 400);
    await assert.rejects(
      query("INSERT INTO public.school_state_jurisdictions(school_code,state_code) VALUES('primary','NG-ZZ')"),
      (error: any) => error.code === '23514',
      'the database constraint rejects unsupported state codes even if API validation is bypassed',
    );
    assert.equal((await call('PUT', '/school-jurisdiction', 'primary', { state_code: 'NG-LA' })).status, 400);

    // Assignment to Primary tenant. Missing evidence cannot be verified.
    response = await call('PUT', '/school-jurisdiction', 'primary', {
      school_code: 'primary', state_code: 'NG-LA',
    });
    assert.equal(response.status, 200);
    body = await response.json() as any;
    assert.equal(body.jurisdiction.verification_status, 'PENDING');
    assert.equal(body.jurisdiction.state_code, 'NG-LA');
    assert.equal((await call('POST', '/school-jurisdiction/verify', 'primary', { school_code: 'primary' })).status, 409);

    // A source locator can be recorded, then verified independently.
    response = await call('PUT', '/school-jurisdiction', 'primary', {
      school_code: 'primary', state_code: 'NG-LA', source_reference: 'school-registration-record:primary',
    });
    assert.equal(response.status, 200);
    body = await response.json() as any;
    assert.equal(body.jurisdiction.verification_status, 'PENDING');

    // Tenant boundary is enforced on assignment, verification and retrieval.
    assert.equal((await call('PUT', '/school-jurisdiction', 'primary', {
      school_code: 'secondary', state_code: 'NG-OY', source_reference: 'school-registration-record:secondary',
    })).status, 403);
    assert.equal((await call('POST', '/school-jurisdiction/verify', 'primary', { school_code: 'secondary' })).status, 403);
    assert.equal((await call('GET', '/school-jurisdiction?school_code=secondary', 'primary')).status, 403);

    // Verification requires an existing source reference and is a separate audited action.
    assert.equal((await call('POST', '/school-jurisdiction/verify', 'primary', { school_code: 'primary' })).status, 200);
    response = await call('GET', '/school-jurisdiction?school_code=primary', 'primary');
    assert.equal(response.status, 200);
    body = await response.json() as any;
    assert.equal(body.jurisdiction.verification_status, 'VERIFIED');
    assert.equal(body.jurisdiction.verified_by, actorId);

    // A second school can independently use a different state pathway.
    response = await call('PUT', '/school-jurisdiction', 'secondary', {
      school_code: 'secondary', state_code: 'NG-OY', source_reference: 'school-registration-record:secondary',
    });
    assert.equal(response.status, 200);
    assert.equal((await call('POST', '/school-jurisdiction/verify', 'secondary', { school_code: 'secondary' })).status, 200);
    response = await call('GET', '/school-jurisdiction?school_code=secondary', 'secondary');
    assert.equal(response.status, 200);
    body = await response.json() as any;
    assert.equal(body.jurisdiction.state_code, 'NG-OY');
    assert.equal(body.jurisdiction.verification_status, 'VERIFIED');

    // Once the foreign tenant has real data, the selected Primary tenant still
    // cannot retrieve it, overwrite it or verify it.
    assert.equal((await call('GET', '/school-jurisdiction?school_code=secondary', 'primary')).status, 403);
    assert.equal((await call('PUT', '/school-jurisdiction', 'primary', {
      school_code: 'secondary', state_code: 'NG-LA', source_reference: 'attempted-cross-tenant-overwrite',
    })).status, 403);
    assert.equal((await call('POST', '/school-jurisdiction/verify', 'primary', { school_code: 'secondary' })).status, 403);

    // Resolve the actual persisted jurisdictions through the eligibility service.
    const { resolveExaminationPathways } = await import('../../backend/src/services/examinationPathwayResolver.ts');
    const storedJurisdictions = await query(
      "SELECT school_code,state_code,verification_status FROM public.school_state_jurisdictions ORDER BY school_code",
    );
    const resolverJurisdictions = storedJurisdictions.rows.map((row: any) => ({
      schoolCode: row.school_code, stateCode: row.state_code, verificationStatus: row.verification_status,
    }));
    const authorities = [
      { authorityId: 'LA-EXAMS', authorityType: 'STATE_EXAMINATION_AUTHORITY' as const, stateCode: 'NG-LA' },
      { authorityId: 'OY-EXAMS', authorityType: 'STATE_EXAMINATION_AUTHORITY' as const, stateCode: 'NG-OY' },
      { authorityId: 'NECO', authorityType: 'NATIONAL_EXAMINATION_BOARD' as const, stateCode: null },
    ];
    const pathways = [
      { pathwayId: '2027-LA-BECE', authorityId: 'LA-EXAMS', authorityType: 'STATE_EXAMINATION_AUTHORITY' as const, stateCode: 'NG-LA', examCode: 'STATE_BECE', year: 2027, targetClasses: ['JSS3'] as const, applicabilityStatus: 'CONFIRMED' as const, adoptionStatus: 'ADOPTED_BY_SCHOOL' as const },
      { pathwayId: '2027-OY-BECE', authorityId: 'OY-EXAMS', authorityType: 'STATE_EXAMINATION_AUTHORITY' as const, stateCode: 'NG-OY', examCode: 'STATE_BECE', year: 2027, targetClasses: ['JSS3'] as const, applicabilityStatus: 'CONFIRMED' as const, adoptionStatus: 'ADOPTED_BY_SCHOOL' as const },
      { pathwayId: '2027-NECO-BECE', authorityId: 'NECO', authorityType: 'NATIONAL_EXAMINATION_BOARD' as const, stateCode: null, examCode: 'NECO_BECE', year: 2027, targetClasses: ['JSS3'] as const, applicabilityStatus: 'CONFIRMED' as const, adoptionStatus: 'ADOPTED_BY_SCHOOL' as const },
    ];
    const adoptions = [
      { schoolCode: 'primary', pathwayId: '2027-LA-BECE', adoptionStatus: 'ADOPTED_BY_SCHOOL' as const },
      { schoolCode: 'secondary', pathwayId: '2027-OY-BECE', adoptionStatus: 'ADOPTED_BY_SCHOOL' as const },
      { schoolCode: 'primary', pathwayId: '2027-NECO-BECE', adoptionStatus: 'ADOPTED_BY_SCHOOL' as const },
    ];
    const syllabusGates = pathways.map(pathway => ({
      pathwayId: pathway.pathwayId, authorityId: pathway.authorityId, stateCode: pathway.stateCode,
      year: pathway.year, subjectId: 'MATHEMATICS', sourceKind: 'OFFICIAL_SYLLABUS' as const,
      fingerprintStatus: 'VERIFIED' as const, verificationStatus: 'REVIEWED' as const,
      packageApprovalStatus: 'APPROVED' as const, curriculumApprovalStatus: 'APPROVED' as const,
      ownerReleaseStatus: 'APPROVED' as const,
    }));
    const primaryEligible = resolveExaminationPathways({
      schoolCode: 'primary', classCode: 'JSS3', year: 2027, authorities,
      schoolJurisdictions: resolverJurisdictions, pathways, schoolAdoptions: adoptions, syllabusGates,
    });
    const secondaryEligible = resolveExaminationPathways({
      schoolCode: 'secondary', classCode: 'JSS3', year: 2027, authorities,
      schoolJurisdictions: resolverJurisdictions, pathways, schoolAdoptions: adoptions, syllabusGates,
    });
    assert.deepEqual(primaryEligible.map(pathway => pathway.pathwayId).sort(), ['2027-LA-BECE', '2027-NECO-BECE']);
    assert.deepEqual(secondaryEligible.map(pathway => pathway.pathwayId), ['2027-OY-BECE']);
    assert.ok(!primaryEligible.some(pathway => pathway.stateCode === 'NG-OY'));
    assert.ok(!secondaryEligible.some(pathway => pathway.stateCode === 'NG-LA'));

    // Changing a school's jurisdiction revokes the prior verification immediately.
    response = await call('PUT', '/school-jurisdiction', 'primary', {
      school_code: 'primary', state_code: 'NG-AB', source_reference: 'updated-school-registration-record:primary',
    });
    assert.equal(response.status, 200);
    body = await response.json() as any;
    assert.equal(body.jurisdiction.state_code, 'NG-AB');
    assert.equal(body.jurisdiction.verification_status, 'PENDING');
    assert.equal(body.jurisdiction.verified_at, null);
    assert.equal(body.jurisdiction.verified_by, null);

    // A state change invalidates the prior state pathway immediately because
    // the new jurisdiction is pending and must be independently re-verified.
    const changedRows = await query(
      "SELECT state_code,verification_status FROM public.school_state_jurisdictions WHERE school_code='primary'",
    );
    assert.deepEqual(changedRows.rows, [{ state_code: 'NG-AB', verification_status: 'PENDING' }]);
    const changedJurisdictions = resolverJurisdictions.map(row => row.schoolCode === 'primary'
      ? { ...row, stateCode: 'NG-AB', verificationStatus: 'PENDING' as const }
      : row);
    const stalePrimaryEligibility = resolveExaminationPathways({
      schoolCode: 'primary', classCode: 'JSS3', year: 2027, authorities,
      schoolJurisdictions: changedJurisdictions, pathways, schoolAdoptions: adoptions, syllabusGates,
    });
    assert.deepEqual(stalePrimaryEligibility.map(pathway => pathway.pathwayId), ['2027-NECO-BECE'],
      'a jurisdiction change invalidates the old state pathway while leaving an independently adopted national pathway separate');

    const audit = await query(
      `SELECT actor_id, action, entity, entity_id, school_code, metadata
         FROM public.audit_log
        WHERE actor_id=$1 AND entity='school_state_jurisdiction'
        ORDER BY id`,
      [actorId],
    );
    const actions = audit.rows.map((row: any) => ({ action: row.action, school: row.school_code }));
    assert.deepEqual(actions, [
      { action: 'submit_school_examination_jurisdiction', school: 'primary' },
      { action: 'submit_school_examination_jurisdiction', school: 'primary' },
      { action: 'verify_school_examination_jurisdiction', school: 'primary' },
      { action: 'submit_school_examination_jurisdiction', school: 'secondary' },
      { action: 'verify_school_examination_jurisdiction', school: 'secondary' },
      { action: 'submit_school_examination_jurisdiction', school: 'primary' },
    ]);
    assert.ok(audit.rows.every((row: any) => row.entity_id === row.school_code));
    assert.ok(audit.rows.every((row: any) => row.actor_id === actorId));
    assert.deepEqual(audit.rows.map((row: any) => row.metadata.state_code), ['NG-LA', 'NG-LA', 'NG-LA', 'NG-OY', 'NG-OY', 'NG-AB']);
    assert.deepEqual(audit.rows.map((row: any) => row.metadata.verification_status), ['PENDING', 'PENDING', 'VERIFIED', 'PENDING', 'VERIFIED', 'PENDING']);

    // Only the explicit test actor has created records; seeded schools still have
    // no invented state jurisdiction until a deliberate assignment is made.
    const rows = await query("SELECT school_code,state_code FROM public.school_state_jurisdictions ORDER BY school_code");
    assert.deepEqual(rows.rows, [{ school_code: 'primary', state_code: 'NG-AB' }, { school_code: 'secondary', state_code: 'NG-OY' }]);
  } finally {
    if (server) await new Promise<void>(resolve => server.close(() => resolve()));
    if (runtimePool) await runtimePool.end();
    await adminClient.query("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1 AND pid<>pg_backend_pid()", [databaseName]);
    if (created) await adminClient.query('DROP DATABASE IF EXISTS "' + databaseName + '" WITH (FORCE)');
    await adminClient.end();
  }
});
