# STS School — Defect Register

Maintained by successive agents. Rule: ONE defect fixed per session, on its own branch + PR to `master`. Do not mark Fixed until the PR is merged AND the journey is verified on a device/APK.
Baseline: master `fed53953d`, APK 1.0.2 (build 3). Source of spec: owner handover (product behaviour document). Method: static code audit only; the APK was NOT installed or run, and no screenshots were supplied, so every "Confirmed" below is confirmed from code, not from a device.

Status values: Open · In PR · Fixed (verified) · Needs owner decision · Not reproduced

## Register

| ID | Sev | Role | Screen / flow | Expected (spec §) | Actual (evidence) | Root cause | Status |
|---|---|---|---|---|---|---|---|
| DEF-001 | Med | Student, Parent, Teacher | Pending-approval screen; registration success screen | Exact text "Please see or call the E.O. for your approval", used consistently (§5) | Mobile showed three different reworded messages; only the backend used the exact text | Mobile had its own copy; no shared constant | **Merged to master** (`cc4df4d`, PR #1123, squash). All CI green. Needs device check on next APK |
| DEF-002 | High | Teacher | Self-registration | Teacher chooses class vs subject teacher and requests classes/subjects; requests stay unapproved until admin approves (§4C, §5 steps 4–5) | `SelfRegisterScreen` offers Student/Parent/Teacher only; teacher sends no type, class or subject request. Admin must assign everything by hand after registration | Never built; no requested-vs-approved assignment table | **Design proposal in PR #1127 — awaiting owner approval; do NOT write the migration yet.** Five owner questions at the end of the design |
| DEF-003 | High | Parent | Registration / ward linking | Link more than one child through a secure process (§4E) | Registration takes one ward admission number. No parent-facing add-ward. Links have no verification state; approval of the parent grants all claimed wards | `parent_wards` has only (parent_id, student_id) | Open — needs owner decision on backfill of existing links |
| DEF-004 | **Urgent** | Student | Login / API access | Unapproved students blocked (§5) | **CONFIRMED on master fed53953d (code):** pending students were treated as approved while free-launch mode (default ON) | `freeLaunchMode` waived `pending_admin_review` in middleware and 3 auth routes | **In PR #1124.** DEPLOY WARNING: self-registered students never approved will be locked out on deploy; admins must approve them first (count query in the PR). CI integration test must pass |
| DEF-004b | High | Student | `self-claim` registration | Students stay pending until approved (§4D) | Self-claimed students (class code + admission number) are never pending | `selfRegistration.ts` omits the pending flag | Needs owner decision |
| DEF-005 | Med | All pending users | Mobile handling of 403 `PENDING_APPROVAL` | Pending screen whenever the server refuses | **CONFIRMED on master:** no handler; relied only on the stored flag | Not implemented in the API client interceptor | **In PR #1125** (stacked on #1123 — merge #1123 first) |
| DEF-006 | Med | Admin | Approve / reject registrations | Approve only pending accounts; reject properly (§5) | **CONFIRMED on master:** approve returned ok for any account, even non-pending or deactivated; no reject endpoint | Missing state checks; reject never built | **In PR #1126** (static tests only; DB integration test still needed) |
| DEF-009 | High | Finance Admin | Verify registrations | Finance Admin may verify public registrations (§4B, §5) | **CONFIRMED on master:** the whole `/admin` router is `requireRole('admin')`; Finance Admin has no route or screen to approve or reject | Verification routes live only in the operations-admin router | Open — needs a guard for `admin` + `finance_admin` on approve/reject/list-pending and a Finance Admin screen; keep every other Operations-only route closed |
| DEF-007 | Med | Teacher | Registration vs sign-in credentials | Registration credential and sign-in PIN unmistakably the same or clearly different (§5) | Registration screen now asks for a six-digit PIN and says "You will sign in with this PIN" — looks aligned. Not yet verified against the teacher login screen on a device | — | Needs device verification (may be already fixed by #1062) |
| DEF-008 | Info | Admin | School switching, Users screen, logout | §4A | Fixed in master commit `fed53953d` (preserve selection, retry, logout never blocked). Not verified on device | — | Needs device verification only. Do not rework |

Not yet audited (do next, in this order): teacher marks entry (§4C, Priority 2), class-teacher all-subjects access and multi-class, finance-admin permission separation, printing permissions enforced in backend (§7), school-isolation checks on IDs in routes (§6), student/parent report access, empty learning states (§8), UI screens from owner screenshots.

## Working features — do not disturb
Six-digit PIN auth with peppered hashing, server-side sessions with rotation, layered lockout (docs/auth/PROMPT2_PIN_AUTH.md); Remember me and Show/Hide PIN on the login screen; admin password field not limited to digits; backup/R2 jobs; offline outbox flushed at login/logout.

## Session log
| Session | Fixed | PR | Notes |
|---|---|---|---|
| 3 | DEF-001 merged (only issue this session) | #1123 -> master `cc4df4d` | Reviewed full diff; all required checks green on head `77e33f25` before merge. Baseline: PRs #1124, #1126, #1127 open and mergeable with green CI; #1125 is still based on the DEF-001 branch and must be retargeted to `master` before merge. Not run: device/APK test (STS2.apk supplied but no emulator/device in sandbox), production checks (no Render/DB access), mobile typecheck locally. Nothing deployed. Next: #1125 |
| 2 | DEF-004, DEF-005, DEF-006 (design for DEF-002) | #1124, #1125, #1126, #1127 | Order followed: re-audit DEF-004 (confirmed), DEF-005, DEF-006, then the DEF-002 design. Static tests pass locally; backend integration tests, backend and mobile typecheck NOT run (sandbox cannot install dependencies). New findings: DEF-004b, DEF-009. Nothing merged, nothing deployed, no device verification |
| 1 | DEF-001 | see PR from `fix/def-001-pending-approval-message` | Tests: new `tests/mobile/pending-approval-message.test.mts` (fails on old code, passes on new); 65/65 mobile auth tests pass. Mobile typecheck and backend tests NOT run (dependency install blocked: cdn.sheetjs.com unreachable in sandbox) |
