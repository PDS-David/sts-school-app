'use strict';

const TRUSTED_REPOSITORY = 'PDS-David/sts-school-app';
const APPROVED_BRANCHES = new Set(['master']);

// Use both the login and immutable GitHub account ID. Change only through a
// reviewed CODEOWNERS-protected PR after independently verifying the account.
const TRUSTED_ACTORS = new Map([['PDS-David', '230282344']]);
const REQUIRED_CONFIRMATION = 'AUTHORIZE_ANDROID_BUILD';

function authorizeNativeBuild({
  eventName,
  refType,
  refName,
  repository,
  actor,
  actorId,
  triggeringActor,
  confirmation,
}) {
  if (repository !== TRUSTED_REPOSITORY) {
    return { authorized: false, reason: 'repository-not-trusted' };
  }

  if (refType !== 'branch') {
    return { authorized: false, reason: 'ref-is-not-a-branch' };
  }

  if (!APPROVED_BRANCHES.has(refName)) {
    return { authorized: false, reason: 'branch-not-approved' };
  }

  if (eventName !== 'workflow_dispatch') {
    return { authorized: false, reason: 'manual-dispatch-required' };
  }

  if (!actor || TRUSTED_ACTORS.get(actor) !== String(actorId || '')) {
    return { authorized: false, reason: 'actor-not-authorized' };
  }

  // github.actor remains the original actor on reruns. Require the person
  // initiating this attempt to be the same trusted actor as well.
  if (triggeringActor !== actor) {
    return { authorized: false, reason: 'rerun-actor-not-authorized' };
  }

  if (confirmation !== REQUIRED_CONFIRMATION) {
    return { authorized: false, reason: 'explicit-confirmation-required' };
  }

  return { authorized: true, reason: 'trusted-actor-confirmed-master-dispatch' };
}

module.exports = {
  authorizeNativeBuild,
  APPROVED_BRANCHES,
  TRUSTED_REPOSITORY,
  TRUSTED_ACTORS,
  REQUIRED_CONFIRMATION,
};

if (require.main === module) {
  const result = authorizeNativeBuild({
    eventName: process.env.NATIVE_AUTH_EVENT_NAME,
    refType: process.env.NATIVE_AUTH_REF_TYPE,
    refName: process.env.NATIVE_AUTH_REF_NAME,
    repository: process.env.NATIVE_AUTH_REPOSITORY,
    actor: process.env.NATIVE_AUTH_ACTOR,
    actorId: process.env.NATIVE_AUTH_ACTOR_ID,
    triggeringActor: process.env.NATIVE_AUTH_TRIGGERING_ACTOR,
    confirmation: process.env.NATIVE_AUTH_CONFIRMATION,
  });

  const output = process.env.GITHUB_OUTPUT;
  if (!output) {
    process.stderr.write('GITHUB_OUTPUT is required; refusing to continue.\\n');
    process.exit(1);
  }

  require('node:fs').appendFileSync(
    output,
    `authorized=${result.authorized}\\nreason=${result.reason}\\n`,
    'utf8',
  );
  process.stdout.write(
    `event=${process.env.NATIVE_AUTH_EVENT_NAME || ''} ref_type=${process.env.NATIVE_AUTH_REF_TYPE || ''} ref_name=${process.env.NATIVE_AUTH_REF_NAME || ''} repository=${process.env.NATIVE_AUTH_REPOSITORY || ''} actor=${process.env.NATIVE_AUTH_ACTOR || ''} native_build=${result.authorized} reason=${result.reason}\\n`,
  );
}
