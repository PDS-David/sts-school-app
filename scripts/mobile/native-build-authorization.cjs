'use strict';

const TRUSTED_REPOSITORY = 'PDS-David/sts-school-app';
const APPROVED_BRANCHES = new Set(['master']);

function authorizeNativeBuild({ eventName, refType, refName, repository }) {
  if (repository !== TRUSTED_REPOSITORY) {
    return { authorized: false, reason: 'repository-not-trusted' };
  }

  if (refType !== 'branch') {
    return { authorized: false, reason: 'ref-is-not-a-branch' };
  }

  if (eventName !== 'push' && eventName !== 'workflow_dispatch') {
    return { authorized: false, reason: 'event-not-authorized' };
  }

  if (!APPROVED_BRANCHES.has(refName)) {
    return { authorized: false, reason: 'branch-not-approved' };
  }

  return { authorized: true, reason: 'trusted-push-or-approved-manual-dispatch' };
}

module.exports = { authorizeNativeBuild, APPROVED_BRANCHES, TRUSTED_REPOSITORY };

if (require.main === module) {
  const result = authorizeNativeBuild({
    eventName: process.env.NATIVE_AUTH_EVENT_NAME,
    refType: process.env.NATIVE_AUTH_REF_TYPE,
    refName: process.env.NATIVE_AUTH_REF_NAME,
    repository: process.env.NATIVE_AUTH_REPOSITORY,
  });

  const output = process.env.GITHUB_OUTPUT;
  if (!output) {
    process.stderr.write('GITHUB_OUTPUT is required; refusing to continue.\n');
    process.exit(1);
  }

  require('node:fs').appendFileSync(
    output,
    `authorized=${result.authorized}\nreason=${result.reason}\n`,
    'utf8',
  );
  process.stdout.write(
    `event=${process.env.NATIVE_AUTH_EVENT_NAME || ''} ref_type=${process.env.NATIVE_AUTH_REF_TYPE || ''} ref_name=${process.env.NATIVE_AUTH_REF_NAME || ''} repository=${process.env.NATIVE_AUTH_REPOSITORY || ''} native_build=${result.authorized} reason=${result.reason}\n`,
  );
}
