# GitHub repository governance required for Android release safety

This document records repository settings that cannot be enforced by a
CODEOWNERS file or a workflow alone.

## Required settings

Apply these settings in GitHub repository settings before treating native
Android packaging as protected:

1. Protect `master` with a branch ruleset or branch protection rule.
2. Require pull requests before merging.
3. Require at least one approval from a reviewer other than the PR author.
4. Require review from Code Owners.
5. Dismiss stale approvals when new commits are pushed.
6. Require approval of the most recent reviewable push, where available.
7. Require the repository's relevant CI checks before merging.
8. Restrict who can push to the protected branch.
9. Do not allow routine administrators or maintainers to bypass the ruleset.
   If an emergency bypass is retained, restrict it to a documented owner-only
   procedure and audit every use.
10. Confirm the Android production/release environment has required reviewers,
    deployment branch restrictions limited to `master`, and self-approval
    disabled where supported.

## CODEOWNERS scope

`.github/CODEOWNERS` assigns `@PDS-David` as the code owner for workflow
changes, the native-build authorization helper and its tests, the emulator
release helper scripts, EAS/app configuration, dependency manifests, and core
authentication, teacher authorization, assignment-provisioning and academic
write routes. GitHub only enforces these review requests when the target
branch has a ruleset or branch protection configuration requiring Code Owner
review.

Because `@PDS-David` is also the repository owner and may author changes, an
owner-authored PR cannot satisfy its own approval requirement. Before enabling
required Code Owner review, designate at least one independent, trusted
reviewer or team as an additional code owner for these paths. Do not weaken the
rule or use routine administrator bypass to work around this limitation.

## Verification before enabling native builds

- Verify the trusted account login and immutable account ID independently.
- Verify the authorization helper is read from the protected `master` branch.
- Verify the build workflow checks repository, branch, ref type, event,
  actor, triggering actor, and exact confirmation text.
- Verify the native build job depends on a successful authorization job.
- Verify EAS credentials are scoped only to steps that require them.
- Verify PR validation and ordinary pushes cannot invoke native packaging.
- Verify release artifacts are tied to the exact authorized commit SHA.
- Run negative authorization tests for forks, tags, non-master branches,
  pull requests, push events, untrusted actors, reruns by another actor,
  and missing or incorrect confirmation.

## Important limitation

Adding this file does not change GitHub repository settings and does not
automatically make `master` protected. An administrator must apply and verify
the settings above in GitHub. Do not claim the repository is protected until
those settings have been checked directly.
