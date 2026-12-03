# Android native-build authorization: required repository controls

The native-build decision helper authorizes only all of the following:
- Exact repository: `PDS-David/sts-school-app`.
- Exact ref type: `branch`.
- Exact branch name: `master` (no prefixes, suffixes, nested names, tags, release branches, test branches or feature branches).
- Event: `workflow_dispatch` only. Pushes and all PR events are denied for native packaging.
- Exact trusted GitHub actor login and immutable actor ID: `PDS-David` / `230282344`.
- Explicit input: `AUTHORIZE_ANDROID_BUILD`.
- The original actor and the current attempt actor must match. This rejects a rerun initiated by a different user, because GitHub retains the original `github.actor` on reruns but exposes the rerun initiator as `github.triggering_actor`.

The helper is checked out from `master` before evaluation. The actual build checks out the exact dispatched `github.sha`. Ordinary PR validation and normal pushes can run mobile tests, type checks and Android JavaScript export, but cannot reach Java/Android SDK setup, Expo native prebuild, Gradle APK packaging or EAS build steps.

## Mandatory administrator actions before enabling production builds

These controls are not created by workflow code and must be configured and independently verified by a repository administrator:

1. **Protect `master` as PR-only.** Require reviewed pull requests; prohibit direct pushes, force pushes and branch deletion. Require the mobile authorization decision test and relevant mobile validation checks. Dismiss stale approvals when the PR changes.
2. **Protect workflow and authorization code.** Add a root or `.github/CODEOWNERS` file with real, designated security/maintainer owners for at least:
   ```
   /.github/workflows/** @REPLACE_WITH_APPROVED_MAINTAINER
   /scripts/mobile/native-build-authorization.cjs @REPLACE_WITH_APPROVED_MAINTAINER
   /tests/mobile/native-build-authorization.test.cjs @REPLACE_WITH_APPROVED_MAINTAINER
   ```
   Replace the placeholder with a real GitHub user/team. Require CODEOWNERS approval and prevent authors or routine maintainers from bypassing it.
3. **Configure the `android-production` GitHub Environment.** Before any production AAB or French production EAS build is authorized:
   - Require at least one independent required reviewer (preferably two); do not allow the initiating actor to approve their own deployment.
   - Restrict deployment branches to the exact `master` branch.
   - Store/provide `EXPO_TOKEN` as an Environment secret if operationally possible; do not broaden its scope to unrelated jobs.
   - Do not permit routine administrator bypass of required reviewers.
   - Verify the Environment's protection rules are active, not merely that the Environment name exists. A workflow's `environment: android-production` declaration alone does not create reviewer protection.
4. **Keep repository governance enforced.** Use a branch protection rule or repository ruleset for `master` requiring PRs, CODEOWNERS review and required checks. Restrict bypass actors; ideally allow no routine bypass.
5. **Keep workflow permissions minimal.** Do not introduce `pull_request_target` workflows that check out or execute PR-controlled code. Apply the same authorization helper to every future native Android packaging workflow.

## EAS CLI and credential handling

All EAS invocations in the release workflows are pinned to `eas-cli@27.10.0`, rather than `@latest`. `EXPO_TOKEN` is scoped only to credential verification, EAS project inspection and the selected EAS build step. Production AAB, French production builds and the internal teacher APK are bound to the `android-production` Environment. The teacher APK uses the EAS `preview` profile, but `mobile/eas.json` assigns that profile to the EAS `production` environment, so it also requires the production approval gate.

## Security boundary and current verification status

The actor allowlist is a code-level additional restriction, not a substitute for account security or GitHub governance. The exact actor ID must be independently verified before changing the allowlist. The CODEOWNERS and protected-branch controls above are mandatory because an unprotected workflow can be modified by a pull request.

Repository inspection on 2026-12-03 previously found no root or `.github/CODEOWNERS` file, no listed repository rulesets, and the branch API reported `master` as unprotected. The connected GitHub integration cannot verify Environment required-reviewer settings. Therefore branch protection, CODEOWNERS enforcement and Environment protection remain **administrative HOLD items** until an administrator verifies them directly in GitHub.
