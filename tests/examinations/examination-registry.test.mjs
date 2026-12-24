import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../../docs/examinations/', import.meta.url);
const schema = JSON.parse(readFileSync(new URL('examination-registry.schema.json', root), 'utf8'));
const registry = JSON.parse(readFileSync(new URL('examination-registry-2027.provisional.json', root), 'utf8'));

test('registry schema supports independent authorities, jurisdictions, pathways and syllabus versions', () => {
  assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
  for (const key of ['authority', 'jurisdiction', 'pathway', 'syllabusVersion']) assert.ok(schema.$defs[key]);
  assert.ok(schema.$defs.pathway.properties.year);
  assert.ok(schema.$defs.pathway.properties.jurisdiction_id);
  assert.ok(schema.$defs.syllabusVersion.properties.version_label);
  assert.ok(schema.$defs.syllabusVersion.properties.subject_id);
  assert.ok(schema.$defs.syllabusVersion.properties.source_evidence);
});

test('2027 is explicitly provisional and does not imply syllabus approval or release', () => {
  assert.deepEqual(registry.planning_year, { year: 2027, status: 'PROVISIONAL' });
  assert.deepEqual(registry.syllabus_versions, []);
});

test('all six requested planning pathways exist without treating conditional exams as adopted', () => {
  const codes = registry.examination_pathways.map(p => p.exam_code);
  for (const code of ['NECO_NCEE', 'STATE_COMMON_ENTRANCE', 'STATE_BECE', 'NECO_BECE', 'WAEC_WASSCE', 'NECO_SSCE']) assert.ok(codes.includes(code));
  for (const p of registry.examination_pathways) assert.equal(p.year, 2027);
  for (const p of registry.examination_pathways.filter(p => ['NECO_BECE', 'NECO_SSCE'].includes(p.exam_code))) {
    assert.equal(p.adoption_status, 'NOT_CONFIRMED');
  }
});

test("state pathways resolve from each school's independently registered jurisdiction", () => {
  assert.deepEqual(registry.school_jurisdictions, []);
  const state = registry.jurisdictions.find(j => j.jurisdiction_id === 'SCHOOL-REGISTERED-STATE');
  assert.equal(state.confirmation_status, 'RESOLVED_FROM_SCHOOL_PROFILE');
  assert.equal(state.state_code, null);
  const statePaths = registry.examination_pathways.filter(p => ['STATE_BECE', 'STATE_COMMON_ENTRANCE'].includes(p.exam_code));
  assert.ok(statePaths.length >= 2);
  for (const p of statePaths) assert.equal(p.jurisdiction_id, 'SCHOOL-REGISTERED-STATE');
  assert.equal(registry.authorities.find(a => a.authority_id === 'STATE_AUTHORITY_RESOLVED_PER_SCHOOL').state_code, null);
});

test('all pathway authority and jurisdiction references resolve; no subject applicability is inferred', () => {
  const authorities = new Set(registry.authorities.map(a => a.authority_id));
  const jurisdictions = new Set(registry.jurisdictions.map(j => j.jurisdiction_id));
  for (const p of registry.examination_pathways) {
    assert.ok(authorities.has(p.authority_id), p.pathway_id);
    assert.ok(jurisdictions.has(p.jurisdiction_id), p.pathway_id);
    assert.deepEqual(p.subject_ids, []);
    assert.equal(p.applicability_status === 'CONFIRMED', false);
  }
});

test('school jurisdiction schema rejects unsupported state codes and requires package approval', () => {
  const supported = schema.$defs.schoolJurisdiction.properties.state_code.enum;
  assert.equal(supported.length, 37);
  assert.ok(supported.includes('NG-LA'));
  assert.ok(supported.includes('NG-OY'));
  assert.ok(!supported.includes('NG-ZZ'));
  assert.ok(schema.$defs.syllabusVersion.required.includes('package_approval_status'));
});
