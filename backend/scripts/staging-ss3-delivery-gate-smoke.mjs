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

async function get(path) {
  const response = await fetch(`${base}${path}`, {
    headers: { authorization: `Bearer ${login.access_token}` },
    signal: AbortSignal.timeout(15_000),
  });
  assert.equal(response.status, 200, `${path} must return HTTP 200`);
  return response.json();
}

const subjects = await get('/learning/ss23/subjects');
const preparation = await get('/learning/ss23/preparation');
assert.ok(Array.isArray(subjects.subjects));
assert.ok(Array.isArray(preparation.units));
assert.equal(subjects.subjects.length, 0,
  'pending SS3 packages with blocking source evidence must not appear as student subjects');
assert.equal(preparation.units.length, 0,
  'pending SS3 packages with blocking source evidence must not be delivered as preparation units');

console.log(JSON.stringify({
  result: 'PASS',
  check: 'SS3 student access gate',
  class: 'SS 3',
  subjectCount: subjects.subjects.length,
  preparationUnitCount: preparation.units.length,
  expected: '0 deliverable subjects and units until curriculum source, assessment, verification and rights blockers are closed',
}));
