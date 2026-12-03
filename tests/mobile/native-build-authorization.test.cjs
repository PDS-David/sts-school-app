'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { authorizeNativeBuild, REQUIRED_CONFIRMATION } = require('../../scripts/mobile/native-build-authorization.cjs');

const trustedRepo = 'PDS-David/sts-school-app';
const trustedActor = 'PDS-David';
const trustedActorId = '230282344';
const approved = {
  eventName: 'workflow_dispatch',
  refType: 'branch',
  refName: 'master',
  repository: trustedRepo,
  actor: trustedActor,
  actorId: trustedActorId,
  triggeringActor: trustedActor,
  confirmation: REQUIRED_CONFIRMATION,
};

const cases = [
  ['trusted manual dispatch from master', approved, true],
  ['trusted master push is denied (no automatic native builds)', { ...approved, eventName: 'push' }, false],
  ['internal PR is denied', { ...approved, eventName: 'pull_request' }, false],
  ['fork PR is denied even though the workflow repository is trusted', { ...approved, eventName: 'pull_request' }, false],
  ['wrong repository is denied', { ...approved, repository: 'attacker/sts-school-app' }, false],
  ['tag ref is denied', { ...approved, refType: 'tag' }, false],
  ['release branch is denied', { ...approved, refName: 'release/v1' }, false],
  ['test-only branch is denied', { ...approved, refName: 'test-only/native-gate' }, false],
  ['feature branch is denied', { ...approved, refName: 'feature/native-gate' }, false],
  ['nested master-like branch is denied', { ...approved, refName: 'master/child' }, false],
  ['case-variant branch is denied', { ...approved, refName: 'Master' }, false],
  ['untrusted actor is denied', { ...approved, actor: 'untrusted-user', actorId: '12345', triggeringActor: 'untrusted-user' }, false],
  ['untrusted user rerunning a trusted actor build is denied', { ...approved, triggeringActor: 'untrusted-user' }, false],
  ['trusted login with wrong immutable actor ID is denied', { ...approved, actorId: '12345' }, false],
  ['wrong-case actor login is denied', { ...approved, actor: 'pds-david' }, false],
  ['missing actor is denied', { ...approved, actor: undefined }, false],
  ['missing actor ID is denied', { ...approved, actorId: undefined }, false],
  ['missing triggering actor is denied', { ...approved, triggeringActor: undefined }, false],
  ['missing confirmation is denied', { ...approved, confirmation: undefined }, false],
  ['incorrect confirmation is denied', { ...approved, confirmation: 'yes' }, false],
  ['missing repository metadata is denied', { ...approved, repository: undefined }, false],
  ['missing event metadata is denied', { ...approved, eventName: undefined }, false],
  ['missing ref metadata is denied', { ...approved, refType: undefined, refName: undefined }, false],
];

for (const [name, input, expected] of cases) {
  test(name, () => {
    assert.equal(authorizeNativeBuild(input).authorized, expected);
  });
}


// Exercise the actual CLI entry point: GitHub Actions parses GITHUB_OUTPUT
// as newline-delimited key/value records, so literal backslash-n is invalid.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function runAuthorizationCli(t, overrides = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'sts-native-auth-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const outputPath = path.join(directory, 'github-output.txt');
  const helperPath = path.resolve(__dirname, '../../scripts/mobile/native-build-authorization.cjs');
  const env = {
    ...process.env,
    GITHUB_OUTPUT: outputPath,
    NATIVE_AUTH_EVENT_NAME: approved.eventName,
    NATIVE_AUTH_REF_TYPE: approved.refType,
    NATIVE_AUTH_REF_NAME: approved.refName,
    NATIVE_AUTH_REPOSITORY: approved.repository,
    NATIVE_AUTH_ACTOR: approved.actor,
    NATIVE_AUTH_ACTOR_ID: approved.actorId,
    NATIVE_AUTH_TRIGGERING_ACTOR: approved.triggeringActor,
    NATIVE_AUTH_CONFIRMATION: approved.confirmation,
    ...overrides,
  };
  const result = spawnSync(process.execPath, [helperPath], { encoding: 'utf8', env });
  return {
    ...result,
    output: fs.existsSync(outputPath) ? fs.readFileSync(outputPath, 'utf8') : null,
  };
}

test('CLI writes GitHub outputs as separate newline-delimited records', (t) => {
  const result = runAuthorizationCli(t);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    result.output,
    'authorized=true\nreason=trusted-actor-confirmed-master-dispatch\n',
  );
});

test('CLI writes a false authorization result as a separate output record', (t) => {
  const result = runAuthorizationCli(t, { NATIVE_AUTH_EVENT_NAME: 'push' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    result.output,
    'authorized=false\nreason=manual-dispatch-required\n',
  );
});


test('CLI fails closed when GitHub does not provide GITHUB_OUTPUT', () => {
  const helperPath = path.resolve(__dirname, '../../scripts/mobile/native-build-authorization.cjs');
  const env = {
    ...process.env,
    NATIVE_AUTH_EVENT_NAME: approved.eventName,
    NATIVE_AUTH_REF_TYPE: approved.refType,
    NATIVE_AUTH_REF_NAME: approved.refName,
    NATIVE_AUTH_REPOSITORY: approved.repository,
    NATIVE_AUTH_ACTOR: approved.actor,
    NATIVE_AUTH_ACTOR_ID: approved.actorId,
    NATIVE_AUTH_TRIGGERING_ACTOR: approved.triggeringActor,
    NATIVE_AUTH_CONFIRMATION: approved.confirmation,
  };
  delete env.GITHUB_OUTPUT;
  const result = spawnSync(process.execPath, [helperPath], { encoding: 'utf8', env });
  assert.equal(result.status, 1);
  assert.equal(result.stderr, 'GITHUB_OUTPUT is required; refusing to continue.\n');
});


test('Android emulator packaging requires authorization and checks out the authorized dispatch SHA', () => {
  const workflowPath = path.join(__dirname, '../../.github/workflows/android-emulator-smoke.yml');
  const workflow = fs.readFileSync(workflowPath, 'utf8');
  assert.ok(workflow.includes('  native-authorization:'), 'an authorization job must exist');
  assert.ok(workflow.includes('authorized: ${{ steps.authorize.outputs.authorized }}'), 'the authorization output must be wired');
  assert.ok(workflow.includes('  android-smoke:\n    needs: native-authorization'), 'the APK job must depend on authorization');
  assert.ok(workflow.includes("if: needs.native-authorization.outputs.authorized == 'true'"), 'the APK job must fail closed');
  assert.ok(workflow.includes('ref: ${{ github.sha }}'), 'the APK job must check out the exact authorized dispatch SHA');
});
