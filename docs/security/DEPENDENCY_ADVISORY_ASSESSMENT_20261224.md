# Dependency advisory remediation — 24 December 2026

## Dependency changes

- Backend Mammoth is updated to `^1.12.3`; the workspace lockfile must resolve `mammoth@1.13.1`. A regression smoke test checks the patched parser API and minimum safe version.
- `css-select` is pinned to `5.2.2`. The high-severity CVE-2026-156578 affects css-select 6.0.0 through 7.0.0, so this remediation deliberately does not cross into those vulnerable major versions.
- The `css-select` dependency on `domutils` is scoped to `4.1.2`, the patched release line for the high-severity domutils resource-exhaustion advisories.
- Upstream domutils 4.1.2 no longer re-exports `isTag`, which css-select 5's default adapter expects. A fail-closed, idempotent postinstall bridge re-exports `isTag` from domutils' declared `domhandler` dependency in the ESM runtime entry and type declaration, and mirrors it into the published source entry when present.
- The adapter test exercises both CommonJS and ESM import paths and passes domhandler 5 nodes through domutils 4.1.2's `isTag` export. It also tests nested and wide selector contexts to cover the patched domutils algorithms.
- No advisory is allowlisted or suppressed. Existing, separately reviewed Expo SDK 56 version-pinned exceptions remain unchanged.

## Compatibility rationale

The earlier attempt failed because css-select 5.2.2 expected `adapter.isTag` and domutils 4.1.2 did not expose it at the package root. This patch does not rewrite css-select internals or replace its default adapter object; it restores the one missing adapter export using the function already supplied by domutils' declared domhandler 6 dependency. The script checks the exact domutils version and required package files and fails installation rather than patching an unknown package layout.

The patch script is idempotent and is invoked from both root-workspace and mobile-workspace postinstall hooks, so either supported install path applies the same compatibility fix.

## Merge gate

Do not merge until the regenerated lockfile resolves exactly css-select 5.2.2, domutils 4.1.2 and Mammoth 1.13.1; CJS/ESM adapter and nested/wide DOM regression tests pass; backend dependency smoke tests pass; and the normal high-severity dependency security audit, backend/mobile typechecks, mobile bundle export and full CI pass.

No production migrations, deployment or curriculum activation is included.


## CI verification checkpoint

The isolated workspace dependency workflow has successfully regenerated `package-lock.json` and verified the resolved tree:

- `css-select@5.2.2`
- `domutils@4.1.2`
- `mammoth@1.13.1`

All four CJS/ESM and nested/wide DOM adapter regression tests passed. All five backend dependency smoke tests passed. The normal npm audit policy reported no unapproved critical/high findings; remaining high entries are the already reviewed, exact-version Expo SDK 56 exceptions recorded above. The full repository CI must still pass on the final PR head before merge.
