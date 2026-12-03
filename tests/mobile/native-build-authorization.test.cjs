'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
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
