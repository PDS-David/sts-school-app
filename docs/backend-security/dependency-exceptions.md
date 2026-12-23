# Dependency security exceptions

## BSEC-007 — backend production dependencies

**Policy review date:** 2026-12-23 (checked against the current master lockfile; the PR audit run supplies fresh advisory evidence)  
**Scope:** backend production dependency tree  
**Decision:** no unresolved moderate-or-higher advisories remain in the backend production dependency tree after the BSEC-007 upgrades. The CI gate runs `npm audit --workspace=backend --omit=dev --audit-level=moderate` and fails on any such finding.

### Remediated backend packages

- Multer upgraded from 1.x to 2.5.0.
- Nodemailer upgraded to 10.5.0, using the package's maintained TypeScript declarations.
- SheetJS upgraded from the vulnerable npm-registry 0.18.5 release to the official SheetJS CDN 0.20.3 tarball.
- Backend Zod upgraded to 4.6.7.
- The existing backend source compiles with the upgraded dependencies.
- Safe lockfile updates also patched the critical `proxy-addr` and `shell-quote` advisories.

### Full monorepo audit — baseline, remediations and remaining exceptions

#### Audit baseline

The first fresh full-tree audit against the current lockfile reported **7 high and 7 moderate** findings (0 low, 0 critical). The non-forced, compatible updates below reduced the verified full-tree result to **5 high and 5 moderate** (0 low, 0 critical). The final result is recorded in [PR #1270's security workflow](https://github.com/PDS-David/sts-school-app/actions/runs/51442578265). The backend production audit separately reports **0 vulnerabilities**.

#### Remediated findings

| Package | Before → after | Severity and advisory | Remediation |
|---|---|---|---|
| \`axios\` | 1.21.1 → 1.23.0 | Moderate — [GHSA-26pv-57r2-4g6r](https://github.com/advisories/GHSA-26pv-57r2-4g6r), range \`>=1.0.0 <1.22.0\` | Patched version within the declared range. |
| \`mammoth\` | 1.12.2 → 1.13.1 | High — [GHSA-fp33-4hh4-xjj5](https://github.com/advisories/GHSA-fp33-4hh4-xjj5), range \`>=1.3.0 <1.12.3\` | Updated to a patched compatible release; backend dependency smoke test passed. |
| \`semver\` | 6.3.1 → 6.3.2; 7.8.5 → 7.8.6 | Moderate — [GHSA-rfgr-cjwv-66j6](https://github.com/advisories/GHSA-rfgr-cjwv-66j6), affected ranges \`>=6.0.0 <6.3.2\` and \`>=7.0.0 <7.8.6\` | Patched both installed major lines without forcing upgrades. |
| \`image-size\` | 1.2.1 → removed from lockfile | High — [GHSA-5p2g-fcmc-qvqq](https://github.com/advisories/GHSA-5p2g-fcmc-qvqq), range \`>=1.2.0 <=2.0.2\`; [GHSA-w3rx-r6r6-pgpr](https://github.com/advisories/GHSA-w3rx-r6r6-pgpr), range \`>=0.6.3 <=2.0.2\` | Metro 0.84.4 → 0.84.5; Metro 0.84.5 vendors image-dimension parsing. CI asserts the package is absent from the lockfile. |

The CSS selector packages were also updated within their existing major lines (\`css-select\` 5.1.0 → 5.2.2, \`css-what\` 6.1.0 → 6.2.2, \`domutils\` 3.1.0 → 3.2.2, and \`react-native-svg\` 15.15.4 → 15.15.5). Those patch-level updates do **not** remove all advisories in the chain; the residual findings are explicitly listed below.

#### Remaining exact-version risk exceptions

| Severity | Package and locked version | Advisory IDs / affected range | Dependency context and fix path |
|---|---|---|---|
| High | \`@expo/cli\` 56.1.27 | Composite finding via Zod; see [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5), range \`<4.6.6\` | Expo SDK 56 CLI/toolchain; `expo@56.0.24` declares `@expo/cli ^56.1.27`. npm audit reports Expo 58.1.5 as the fix (major SDK migration). |
| High | \`expo\` 56.0.24 | Composite finding via \`@expo/cli\` and \`@expo/fingerprint\` | Mobile manifest pins Expo `~56.0.24`; its toolchain dependencies include `@expo/cli ^56.1.27` and `@expo/fingerprint ^0.19.10`. Removal requires the coordinated Expo SDK 58.1.5 migration and native build/device verification. |
| High | \`zod\` 3.25.76 | [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5), range \`<4.6.6\` | Expo CLI declares `zod ^3.25.76`; backend uses its separately patched Zod 4.6.7. The Expo dependency requires the SDK migration. |
| High | \`css-select\` 5.2.2 | Aggregate via \`css-what\` and \`domutils\` below | Transitive dependency of `react-native-svg@15.15.5`, which declares `css-select ^5.1.0`. npm audit reports \`react-native-svg\` 10.0.0 as the fix route (major and incompatible with the current RN 0.85 / SVG 15 app). |
| High | \`domutils\` 3.2.2 | [GHSA-42h4-gpjh-8xhf](https://github.com/advisories/GHSA-42h4-gpjh-8xhf) (\`>=1.3.0 <=4.0.2\`); [GHSA-qx47-vpjg-465w](https://github.com/advisories/GHSA-qx47-vpjg-465w) (\`>=3.1.0 <=4.0.2\`); [GHSA-f3vc-4w2g-4762](https://github.com/advisories/GHSA-f3vc-4w2g-4762) (\`>=1.1.0 <=4.0.2\`); [GHSA-5pwf-qwq7-cwxj](https://github.com/advisories/GHSA-5pwf-qwq7-cwxj) (\`>=1.0.0 <=4.0.2\`); [GHSA-pvqx-4ghw-x6gp](https://github.com/advisories/GHSA-pvqx-4ghw-x6gp) (\`>=1.5.0 <=4.0.2\`); [GHSA-67qx-9g9r-35qr](https://github.com/advisories/GHSA-67qx-9g9r-35qr) (\`>=2.8.0 <=4.0.2\`) | `css-select@5.2.2` declares `domutils ^3.0.1`; the patched upstream line is 4.1.0, outside that parent range. A compatible parent upgrade is required. |
| Moderate | \`@expo/fingerprint\` 0.19.10 | Composite finding via \`minimatch\` | `expo@56.0.24` declares `@expo/fingerprint ^0.19.10`; fingerprint's `minimatch` range is `^10.2.2`. npm audit reports Expo 58.1.5 as the fix. |
| Moderate | \`minimatch\` 10.2.6 | [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) (\`>=7.0.0 <11.0.1\`); [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) (\`>=7.4.0 <=11.0.7\`) | Parents `@expo/fingerprint` and `glob@13.0.7` declare `minimatch ^10.2.2`; advisory fixed releases are in minimatch 11.x, outside that range. Re-evaluate with SDK 58.1.5. |
| Moderate | \`glob\` 13.0.7 | [GHSA-qxr8-q827-836c](https://github.com/advisories/GHSA-qxr8-q827-836c), range \`>=13.0.5 <=14.0.5\`, fixed in 14.0.6 | Expo SDK 56 packages (`@expo/config`, `@expo/config-plugins`, `@expo/fingerprint`, `@expo/metro-config`, and CLI) declare `glob ^13.0.0`; advisory fix 14.0.6 is outside the parent range. |
| Moderate | \`css-what\` 6.2.2 | [GHSA-4x64-245j-54h4](https://github.com/advisories/GHSA-4x64-245j-54h4) (\`>=3.0.0 <8.1.0\`); [GHSA-2xp8-p559-r942](https://github.com/advisories/GHSA-2xp8-p559-r942) (\`>=2.0.0 <8.1.0\`); [GHSA-9j36-46c5-8qff](https://github.com/advisories/GHSA-9j36-46c5-8qff) (\`>=3.0.0 <8.1.0\`) | `css-select@5.2.2` declares `css-what ^6.1.0`; patched upstream line 8.1.0 is outside the parent range, requiring a major dependency transition. |
| Moderate | \`react-native-svg\` 15.15.5 | Composite finding via \`css-select\` | Mobile workspace pins `react-native-svg ~15.15.4` (lockfile 15.15.5); the reported fix route is SVG 10.0.0 (major). Do not downgrade the current Expo/RN-compatible SVG 15 line. |

The residual CSS/SVG advisories involve selector parsing, deep nesting, excessive CPU use or stack exhaustion. The audit establishes affected dependency versions and upstream fix routes; it does not establish that the app's specific usage is exploitable. Until a compatible patched upstream version is available, avoid feeding untrusted SVG/CSS selector content to these APIs where possible.

#### Exception ownership and review condition

**Owner:** repository maintainer. **Review condition:** re-evaluate each exact-version exception on every dependency-lockfile change and during the Expo SDK 58 / compatible React Native SVG migration. Remove an entry only after the advisory disappears from the audit and the applicable mobile native build, bundle and device checks pass. Do not broaden an exception to make CI green.

#### Current release gates

- Critical full-tree findings: prohibited (0 required).
- Backend production moderate/high/critical findings: 0 required by BSEC-007.
- Full-tree audit: verified **5 high, 5 moderate, 0 low, 0 critical** under the exact-version policy.
- The dependency security workflow, backend production audit, backend smoke tests and backend build all passed on PR #1270.