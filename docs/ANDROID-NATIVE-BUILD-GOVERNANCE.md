# Android native-build authorization: required repository controls

The native-build decision helper intentionally authorizes only the exact repository
`PDS-David/sts-school-app`, the `push` or `workflow_dispatch` event, a Git
branch ref (never a tag), and the exact branch name `master`. Pull requests,
forks, tags, feature branches, test-only branches, release branches, nested names,
and missing event metadata are denied.

## Administrator configuration required before relying on this gate

These controls are not created by the workflow code and must be configured and
verified by a repository administrator:

1. **Protect `master` as PR-only.** Require changes to enter through reviewed pull
   requests; prohibit direct pushes, force pushes, and branch deletion. Require
   the appropriate status checks and dismiss stale approvals when the PR changes.
2. **Protect workflow and authorization code.** Add a root or `.github/CODEOWNERS`
   file with real, designated security/maintainer owners for at least:
   ```
   /.github/workflows/** @REPLACE_WITH_APPROVED_MAINTAINER
   /scripts/mobile/native-build-authorization.cjs @REPLACE_WITH_APPROVED_MAINTAINER
   /tests/mobile/native-build-authorization.test.cjs @REPLACE_WITH_APPROVED_MAINTAINER
   ```
   Replace the placeholder with an actual GitHub username or team before enabling
   enforcement. Require CODEOWNERS approval and prevent authors from bypassing it.
3. **Use a branch protection rule or repository ruleset for `master`.** Require
   pull requests, required CODEOWNERS review, and the mobile authorization test
   check. Restrict who can bypass these rules; ideally allow no routine bypass.
4. **Review every other workflow that can create Android artifacts.** The
   emulator-smoke and EAS release workflows are also guarded by the same helper.
   Do not add another Android packaging workflow without applying the same
   authorization policy and tests.
5. **Keep workflow permissions minimal.** Do not introduce
   `pull_request_target` workflows that check out or execute PR-controlled code.

## Important limitation

A workflow file can be changed by a pull request that changes that same workflow.
The code-level gate is therefore not an independent security boundary. The
CODEOWNERS and protected-branch controls above are mandatory governance controls,
not optional documentation. Repository API inspection on 2026-12-03 found no
CODEOWNERS file at the root or `.github/CODEOWNERS`, no listed repository
rulesets, and branch-protection details were not readable by the connected
GitHub integration. Consequently, enforcement is **not verified**.
