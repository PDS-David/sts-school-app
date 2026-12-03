# LTA5 controlled teacher-reporting candidate

- Frozen baseline: `6c9e89a697c8e23314a2b3cbad157e7d5c437286`
- Candidate branch: `integration/teacher-reporting-candidate-20261203`
- This branch is a non-production integration candidate. Do not merge or deploy without explicit approval.

## Selective integration

- LTA3 T-007 backend: migration 0027, `reportCompleteness.ts`, `scoreComponents.ts`, academic picker authorization and score-route NULL/completeness handling.
- LTA3 UI: NULL-versus-zero score display and report templates.
- LTA1 score-entry: approved server-scoped class/subject selection, saved-state tracking, setup retry and server-confirmed save behavior. Blank components serialize as NULL; typed zero remains numeric zero.
- PR #1145 login: school list, school-specific teacher account resolution and duplicate-username isolation.
- LTA2 attendance: approved-assignment access provider, attendance-only navigation gating, ordered offline queue and retry.
- PR #1149 remarks/reporting: subject remarks, report remarks, teacher reports and navigation preserved. Shared files were reconciled additively.

## Required validation

- Disposable PostgreSQL bootstrap and all numbered migrations.
- Teacher score authorization, class/subject picker authorization, NULL-versus-zero, bulk clearing and session completeness.
- School-specific login: duplicate usernames, correct-school login and wrong-school rejection.
- Attendance access, batch atomicity, offline ordering and retry.
- Subject/report remarks and teacher report collation.
- Mobile score-entry, offline, frontend, TypeScript and Android JavaScript bundle export.

Native Java/SDK setup, prebuild and APK steps are explicitly skipped for this candidate. No production migration, production data mutation or deployment is authorized.

## Full reporting follow-up

- The Excel export route now consumes the shared T-007 completeness service; the candidate runs the workbook regression for missing term, incomplete assessment, complete session, active roster student with no score rows, and curriculum unavailable.
- The session PDF template now labels incomplete sessions as "Session in progress"; its fidelity test is included in the candidate combined gate.
- Both are being validated on the candidate SHA. The earlier teacher-start gate remains green.
