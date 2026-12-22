# Dependency security exceptions

## BSEC-007 — backend production dependencies

**Review date:** 2026-11-13  
**Scope:** backend production dependency tree  
**Decision:** no unresolved moderate-or-higher advisories remain in the backend production dependency tree after the BSEC-007 upgrades. The CI gate runs `npm audit --workspace=backend --omit=dev --audit-level=moderate` and fails on any such finding.

### Remediated backend packages

- Multer upgraded from 1.x to 2.5.0.
- Nodemailer upgraded to 10.5.0, using the package's maintained TypeScript declarations.
- SheetJS upgraded from the vulnerable npm-registry 0.18.5 release to the official SheetJS CDN 0.20.3 tarball.
- Backend Zod upgraded to 4.6.7.
- The existing backend source compiles with the upgraded dependencies.
- Safe lockfile updates also patched the critical `proxy-addr` and `shell-quote` advisories.

### Time-limited mobile toolchain exception

The full monorepo audit reports high-severity advisories in the Expo SDK 56 dependency chain. The affected packages are mobile build/configuration tooling and native-module configuration dependencies; they are not backend runtime dependencies. A forced upgrade would move the app to Expo SDK 58 and change native-module compatibility, so it must be handled as a coordinated SDK migration with Android/iOS build and device smoke tests.

The CI exception is exact-version-only. The full-tree audit still fails on every critical advisory and every high advisory outside this list:

| Package | Locked version |
|---|---:|
| `@expo/cli` | 56.1.27 |
| `@expo/config` | 56.0.15 |
| `@expo/config-plugins` | 56.0.17 |
| `@expo/inline-modules` | 0.0.16 |
| `@expo/local-build-cache-provider` | 56.0.12 |
| `@expo/metro-config` | 56.0.20 |
| `@expo/prebuild-config` | 56.0.24 |
| `expo` | 56.0.24 |
| `expo-sharing` | 56.0.27 |
| `expo-splash-screen` | 56.0.16 |
| `image-size` | 1.2.1 |
| `plist` | 3.1.1 |
| `simple-plist` | 1.3.1 |
| `xcode` | 4.0.0 |
| `zod` | 3.25.76 |

The CI job first applies non-forced, semver-compatible npm security fixes and commits any resulting lockfile changes for review. It does not use `npm audit fix --force`. In particular, the high-severity `mammoth` advisory is not covered by this mobile exception: `mammoth` is used by backend curriculum ingestion and must be upgraded to a patched compatible release. The separate backend production audit remains mandatory and fails on any moderate-or-higher runtime advisory.

**Removal condition:** remove this exception after a separate Expo SDK 58 migration has updated compatible React Native/Expo modules and passed native build and device smoke tests. Do not widen the version allowlist to accommodate new advisories.

### Remaining moderate/low findings

Moderate findings in the Expo 56 toolchain are reported and tracked with the same SDK migration. They do not alter the exact high-severity allowlist above. The backend production audit is independently enforced and must remain clean.

## Current audit status

- Critical findings: 0.
- Backend production moderate/high/critical findings: 0 after the compatible `mammoth` security update.
- Remaining high findings: limited to the exact version-pinned Expo SDK 56 toolchain packages above; any new package/version fails CI.
