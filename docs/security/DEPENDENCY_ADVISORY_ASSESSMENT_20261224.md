# Dependency advisory assessment — 24 December 2026

## Remediation completed in this branch

- Backend `mammoth` is updated from the vulnerable pre-1.12.3 range to `^1.12.3`.
- The committed lockfile resolves `mammoth@1.13.1`.
- `tests/backend-dependency-smoke.test.mts` checks that the installed Mammoth version includes the style-map parser security fix and that its raw-text API is available.

## Inherited mobile DOM-parser blocker

The remaining high-severity DOM-parser advisory is inherited from the mobile dependency chain:

`react-native-svg@15.15.x → css-select@5.x → domutils@3.x`.

The repository's base dependency manifests already contained this chain; this remediation branch does not add it.

### Why the apparent override was rejected

A trial lockfile with `css-select@5.2.2` and `domutils@4.1.2` was generated and tested, but the runtime compatibility test failed. `css-select@5.2.2` uses the `domutils` module as its default adapter and expects the `isTag` adapter function. With `domutils@4.1.2`, the smoke test failed with:

`TypeError: adapter.isTag is not a function`

See [the failed compatibility run](https://github.com/PDS-David/sts-school-app/actions/runs/51509551429). The incompatible override and temporary lock-refresh workflow have been removed; the failed experiment was not committed to the lockfile.

The upstream evidence also rules out an untested cross-major substitution:

- The `domutils` security fixes are in the 4.1.0 line; the 3.2.2 line is affected by multiple resource-exhaustion issues. See the [IBM security bulletin](https://www.ibm.com/support/pages/node/7301756).
- `css-select` 6.0.0 through 7.0.0 is affected by high-severity CVE-2026-156578. See the [NVD record](https://nvd.nist.gov/vuln/detail/CVE-2026-156578).
- The latest 15.x `react-native-svg` release documented at this checkpoint still depends on `css-select@^5.1.0`. See the [upstream package dependencies](https://www.npmjs.com/package/react-native-svg?activeTab=dependencies).

Therefore, forcing `domutils@4` under `css-select@5` is incompatible, while moving to `css-select@6/7` is not a safe security fix. No override or audit exception is retained.

## Gate and next action

The inherited `css-select/domutils` high-severity finding remains a required security blocker. This branch does not waive or allowlist it. Do not merge this PR until a compatible upstream patch or a reviewed, tested backport/fork resolves the chain and the repository's normal dependency audit passes.

No production migration, deployment, or student-release activation is included.
