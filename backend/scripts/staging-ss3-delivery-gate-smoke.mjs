import assert from 'node:assert/strict';

const base = String(process.env.STAGING_API_BASE_URL || '').replace(/\/+$/, '');
assert.ok(base.startsWith('https://'), 'staging API base URL must be HTTPS');

const loginResponse = await fetch(`${base}/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    username: 'staging_qa_ss3',
    pin: '739154',
    school_code: 'secondary',
  }),
  signal: AbortSignal.timeout(15_000),
});
assert.equal(loginResponse.status, 200, 'synthetic SS3 student must sign in');
const login = await loginResponse.json();
assert.equal(login.pending_admin_review, false);
assert.ok(login.access_token);

async function get(path, method = 'GET') {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { authorization: `Bearer ${login.access_token}` },
    ...(method === 'POST' ? { body: '{}', headers: { authorization: `Bearer ${login.access_token}`, 'content-type': 'application/json' } } : {}),
    signal: AbortSignal.timeout(15_000),
  });
  return { status: response.status, payload: await response.json().catch(() => ({})) };
}

const subjects = await get('/learning/ss23/subjects');
const preparation = await get('/learning/ss23/preparation');
const ss2Lessons = await get('/learning/ss23/lessons');
assert.equal(subjects.status, 200);
assert.equal(preparation.status, 200);
assert.equal(ss2Lessons.status, 200);
assert.ok(Array.isArray(subjects.payload.subjects));
assert.ok(Array.isArray(preparation.payload.units));
assert.ok(Array.isArray(ss2Lessons.payload.units));
assert.equal(subjects.payload.subjects.length, 0,
  'pending SS3 packages with blocking source evidence must not appear as student subjects');
assert.equal(preparation.payload.units.length, 0,
  'pending SS3 packages with blocking source evidence must not be delivered as preparation units');
assert.equal(ss2Lessons.payload.units.length, 0,
  'SS3 students must not receive SS2 instructional package lessons');
const blockedUnit = await get('/learning/ss23/units/PREP-SS3-AGRICULTURAL-SCIENCE-T1-W1');
assert.equal(blockedUnit.status, 404, 'pending package units must be inaccessible by direct ID');
const blockedGenerate = await get('/learning/ss23/units/PREP-SS3-AGRICULTURAL-SCIENCE-T1-W1/generate', 'POST');
assert.equal(blockedGenerate.status, 404, 'AI generation must not bypass the pending package delivery gate');

console.log(JSON.stringify({
  result: 'PASS',
  check: 'SS3 student access gate',
  class: 'SS 3',
  subjectCount: subjects.payload.subjects.length,
  preparationUnitCount: preparation.payload.units.length,
  ss2LessonCount: ss2Lessons.payload.units.length,
  directUnitStatus: blockedUnit.status,
  directGenerateStatus: blockedGenerate.status,
  expected: '0 deliverable subjects and units until curriculum source, assessment, verification and rights blockers are closed',
}));
