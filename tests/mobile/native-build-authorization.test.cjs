'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { authorizeNativeBuild } = require('../../scripts/mobile/native-build-authorization.cjs');

const trustedRepo = 'PDS-David/sts-school-app';

const cases = [
  ['trusted master push', { eventName: 'push', refType: 'branch', refName: 'master', repository: trustedRepo }, true],
  ['push to a tag', { eventName: 'push', refType: 'tag', refName: 'master', repository: trustedRepo }, false],
  ['push to a fork repository', { eventName: 'push', refType: 'branch', refName: 'master', repository: 'attacker/sts-school-app' }, false],
  ['push to an unapproved release branch', { eventName: 'push', refType: 'branch', refName: 'release/v1', repository: trustedRepo }, false],
  ['push to test-only branch', { eventName: 'push', refType: 'branch', refName: 'test-only/native-gate', repository: trustedRepo }, false],
  ['push to feature branch', { eventName: 'push', refType: 'branch', refName: 'feature/native-gate', repository: trustedRepo }, false],
  ['push to nested master-like branch', { eventName: 'push', refType: 'branch', refName: 'master/child', repository: trustedRepo }, false],
  ['push to nested release branch', { eventName: 'push', refType: 'branch', refName: 'release/v1/hotfix', repository: trustedRepo }, false],
  ['push to case-variant branch', { eventName: 'push', refType: 'branch', refName: 'Master', repository: trustedRepo }, false],
  ['internal PR targeting approved master', { eventName: 'pull_request', refType: 'branch', refName: 'master', repository: trustedRepo }, false],
  ['fork PR targeting approved master', { eventName: 'pull_request', refType: 'branch', refName: 'master', repository: trustedRepo }, false],
  ['manual dispatch on master branch', { eventName: 'workflow_dispatch', refType: 'branch', refName: 'master', repository: trustedRepo }, true],
  ['manual dispatch on master-named tag', { eventName: 'workflow_dispatch', refType: 'tag', refName: 'master', repository: trustedRepo }, false],
  ['manual dispatch on release branch', { eventName: 'workflow_dispatch', refType: 'branch', refName: 'release/v1', repository: trustedRepo }, false],
  ['manual dispatch on test-only branch', { eventName: 'workflow_dispatch', refType: 'branch', refName: 'test-only/native-gate', repository: trustedRepo }, false],
  ['manual dispatch on nested branch', { eventName: 'workflow_dispatch', refType: 'branch', refName: 'master/child', repository: trustedRepo }, false],
  ['manual dispatch on a fork repository', { eventName: 'workflow_dispatch', refType: 'branch', refName: 'master', repository: 'attacker/sts-school-app' }, false],
  ['schedule event', { eventName: 'schedule', refType: 'branch', refName: 'master', repository: trustedRepo }, false],
  ['missing event metadata', { eventName: undefined, refType: undefined, refName: undefined, repository: trustedRepo }, false],
];

for (const [name, input, expected] of cases) {
  test(name, () => {
    assert.equal(authorizeNativeBuild(input).authorized, expected);
  });
}
