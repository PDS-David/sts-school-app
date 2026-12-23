# STS School App — Release Readiness and Deployment Alignment

**Verification date:** 23 December 2026 (UTC)  
**Repository:** `PDS-David/sts-school-app`  
**Integration branch:** `master`  
**Status:** **NOT RELEASE-ACCEPTED** — core features are implemented, but current-master Android emulator acceptance and production alignment remain open.

This is a dated evidence record. Re-check live GitHub and Render state before acting on it; do not treat the commit IDs or workflow statuses as timeless.

## 1. Source-of-truth commit

At verification time, `origin/master` pointed to:

```text
733cb1d02ad8affa1b24b6002f1917faa2d36ec5
```

The latest master commit message was “Rename secondary administrator record in staging E2E”.

## 2. Android release status

- Android emulator workflow: [run #51436830616](https://github.com/PDS-David/sts-school-app/actions/runs/51436830616).
- At the last observation, workflow status was **in progress**. Dependency installation and Java setup had passed; Android SDK setup was still running. APK build, emulator boot, install and app launch had not yet been verified by that run.
- The emulator smoke implementation was merged in [PR #1265](https://github.com/PDS-David/sts-school-app/pull/1265), merge commit `1db41ad3840b91f7230451805968864cbd116e11`. It uses an AOSP Android 35 x86_64 image for Linux TCG, directly launches the declared Expo MainActivity, captures live logcat, checks ActivityManager's launch result and verifies the application process remains alive.
- The workflow script checks package `ng.edu.sowtheseed.school` and activity `ng.edu.sowtheseed.school/.MainActivity`, consistent with `mobile/app.json`.
- A prior signed APK exists from commit `96280aef34417f4610b32631bea75319b8797b61`, artifact [17618377370](https://github.com/PDS-David/sts-school-app/actions/runs/51221482433/artifacts/17618377370), SHA-256 `b7c612d1c80feafcfd228d2f49c814931826aa72f0e52413d8fa0a95882a9931`. This is historical evidence only and is **not** a release APK built from the current master commit.
- Release acceptance requires a signed APK from the final accepted master SHA, signature/integrity verification, emulator installation, successful ActivityManager launch, process-alive verification, no fatal startup crash, and retained workflow evidence.
- Emulator smoke currently builds a debug APK for installation/launch verification; that does not replace the signed release APK workflow.

## 3. Render service inventory and production alignment

### Active production service

| Field | Verified value |
|---|---|
| Service | `sts-school-app` |
| Service ID | `srv-dbqmsa142hec73foh6i0` |
| URL | https://sts-school-app.onrender.com |
| Repository | `https://github.com/PDS-David/sts-school-app` |
| Branch | `master` |
| Root directory | `backend/` |
| Runtime | Node |
| Build command | `npm install --include=dev && npm run build` |
| Start command | `npm run start` |
| Region / plan | Frankfurt / Free |
| Auto-deploy | **Disabled** |
| Health-check path | Not configured |
| Render status | Not suspended; latest observed deployment status was Live |

At verification time, the latest listed live deployment was commit `4e59deb1e11e1cf020dc500257e5f6f87e46a55b`, while master was `733cb1d02ad8affa1b24b6002f1917faa2d36ec5`. Production was therefore behind master. A Live Render state is not proof that the latest master is deployed or that all application endpoints are healthy.

**No production deployment was triggered.** Auto-deploy remains disabled. Do not change it or trigger a deploy without explicit owner approval and completion of migration/release checks.

### Staging API

| Field | Verified value |
|---|---|
| Service | `sts-school-staging-api` |
| Service ID | `srv-dclir9qfngtc73cl8k6g` |
| URL | https://sts-school-staging-api.onrender.com |
| Branch | `testing/student-staging-environment-20261223` |
| Root directory | `backend` |
| Auto-deploy | Enabled |
| Health-check path | `/health/ready` |

Staging is a separate Render service. Verify its database association and credentials through authorised configuration inspection before any migration or deployment. Do not infer database separation solely from the service name.

### Legacy service

The old `sts-school-backend` service (`srv-d9bl507aqgkc739ji4i0`) is suspended by the user. Its URL must not be treated as the active backend or revived as part of this work.

## 4. Deployment and migration readiness

Before a production release:

1. Re-fetch current `master` and the Render service configuration.
2. Compare the exact production deployment SHA with the accepted release SHA.
3. Review every database migration between the production schema state and the release.
4. Rehearse migrations against a disposable/staging database with a verified backup and recovery plan.
5. Verify staging/production database separation and environment-secret boundaries.
6. Verify the backend's readiness/health endpoint and critical API paths against the intended database.
7. Obtain explicit owner approval for the production deployment and any production migration.
8. Trigger the production deployment only after approval; then verify the deployed SHA, health and critical workflows.

The production service currently has no Render health-check path configured. Staging uses `/health/ready`. Do not copy the staging path into production without confirming the endpoint's semantics and database readiness behavior.

## 5. Operational and functional acceptance gates

| Area | Evidence at this verification point | Remaining acceptance |
|---|---|---|
| Student learning | Merged PRs #1221 and #1222; relevant CI previously passed | Final current-master regression and device acceptance |
| Teacher attendance/reporting | Merged work and integration/contract tests previously passed | Preserve; investigate only reproducible regression |
| Teacher-to-admin PDF submission | Disposable PostgreSQL integration flow passed | Do not describe disposable DB test as live-production verification |
| Curriculum | Curriculum PRs and package gates remain separate workstream | Source/content review and acceptance of all required class-subject packages |
| Finance role | `finance_admin` was excluded from the prior role-by-role audit | Dedicated permission and data-integrity audit |
| Admin user editing | Phone-field blanking was previously corrected; nullable school/class fields were flagged | Verify null-preservation correction and regression tests |
| Security | Dependency audit must be re-run on the current accepted master | Classify runtime/build-time findings and remediate or explicitly approve exceptions |
| Android | PR #1265 merged; current-master run #51436830616 was still running | Signed current-master APK plus successful emulator install and launch |
| Production | Render service is Live but behind master; auto-deploy off | Approved deployment, migration rehearsal and independent health checks |
| Documentation | Older TODO/HANDOFF entries contain stale status statements | Treat those entries as archival; update this record with dated evidence |

## 6. Protected implementation boundaries

- Do not modify `ReportTemplate.ts`, report sheet layout, fonts, logos or layout CSS.
- Do not disturb merged student-learning PRs #1221 and #1222 unless a reproducible defect is demonstrated.
- Do not reopen completed teacher attendance/reporting work absent a reproducible defect.
- Do not restore Principal workflows; the owner has stated that no Principal account or Principal duties should exist.
- Do not use production data for destructive tests.
- Do not expose secrets in workflow logs or documentation.

## 7. Documentation maintenance

- `README.md` is the general project overview. Its historical rollout notes must not be interpreted as current release evidence.
- `TODO.md` and `HANDOFF.md` contain historical session notes and are explicitly marked archival at the top. Preserve the history; append new dated status rather than silently rewriting historical entries.
- This file is the dated release/deployment evidence snapshot. Update it when verified states change, and always include the commit SHA, workflow/service identifiers and verification date.

## 8. Final release decision

**NOT RELEASE-ACCEPTED at this verification point.**

Reasons:
1. Current-master Android emulator build/install/launch run was still in progress.
2. A signed APK for the current accepted master SHA had not yet been verified.
3. Production Render was behind master, with auto-deploy disabled.
4. Production health-check path was unset and critical endpoints had not been independently re-verified in this pass.
5. Migration rehearsal and explicit production deployment approval remained outstanding.

This conclusion is intentionally conservative. Update it only when each required item has fresh evidence.


## Follow-up verification — 23 December 2026, 21:05 UTC

This section records additional read-only checks performed after the initial snapshot above. It does not authorise a deployment.

### Database migration ledger

The Render PostgreSQL resources were queried in read-only transactions:

| Environment | Database resource | Database name | Ledger result |
|---|---|---|---|
| Production database | `dpg-dbqhddbrjlhs738a4s4g-a` | `sts_school_db_2` | 35 rows; versions `0001`–`0035`; 35 distinct checksums |
| Staging database | `dpg-dcliqum1egvs73c4519g-a` | `sts_school_staging_db` | 35 rows; versions `0001`–`0035`; 35 distinct checksums |

The ordered migration names and checksums returned by the two ledgers matched row-for-row. The current repository contains migration files `0001_baseline.sql` through `0035_attendance_calendar.sql`.

A GitHub compare from the production deployed commit `4e59deb1e11e1cf020dc500257e5f6f87e46a55b` to the inspected master commit `f1af45918c290d6a3a543e69cb1dcf9f347c09e8` showed 26 commits ahead and **no changed files under `backend/migrations/`**. Thus, there is no newly numbered migration in that source delta and both inspected database ledgers are already at the latest tracked migration version.

This is a migration-ledger check, not a complete schema/data drift proof. The production and staging Render services both expose a service-level `DATABASE_URL` key, but the secret values are intentionally not readable through this audit; linked environment-group values are also not included in the key-name listing. Therefore, this check confirms the two distinct database resources and their ledger contents, but does not independently prove which resource each service's effective connection string targets.

### Runtime code delta and health endpoint

The production-to-master comparison showed one changed backend runtime utility file: `backend/src/utils/ai.ts`. Its code change normalizes `AI_AGENT_SERVICE_URL` by adding an `http://` scheme when one is absent. The production service's directly configured variable-name list did not include `AI_AGENT_SERVICE_URL`; the staging service's list did. Because linked environment-group variables are not included in that listing, production's effective value cannot be conclusively ruled out from this metadata alone.

The code implements `GET /health/live` (process liveness) and `GET /health/ready` (database readiness). The production Render service still has an empty `healthCheckPath`. The external browser probe could not retrieve `/health/ready`, so no successful live HTTP health response is claimed.

### Updated production decision

- Migration ledger state: **verified through 0035 on both inspected database resources**.
- New migrations between the deployed production commit and inspected master: **none**.
- Production service deployment: still behind master; automatic deploy remains disabled.
- Production/staging service-to-database binding: **not independently verified** because effective connection-string values are hidden.
- Production health endpoint: implemented in source, but not configured as Render's health-check path and not externally verified in this check.
- Production deployment: **not triggered**. Explicit owner approval remains required before deployment or any production configuration change.
