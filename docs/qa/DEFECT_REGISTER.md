# STS School — Defect Register

Maintained by successive agents. Rule: ONE defect fixed per session, on its own branch + PR to `master`. Do not mark Fixed until the PR is merged AND the journey is verified on a device/APK.
Baseline: master `fed53953d`, APK 1.0.2 (build 3). Source of spec: owner handover (product behaviour document). Method: static code audit only; the APK was NOT installed or run, and no screenshots were supplied, so every "Confirmed" below is confirmed from code, not from a device.

Status values: Open · In PR · Fixed (verified) · Needs owner decision · Not reproduced

## Register

| ID | Sev | Role | Screen / flow | Expected (spec §) | Actual (evidence) | Root cause | Status |
|---|---|---|---|---|---|---|---|
| DEF-001 | Med | Student, Parent, Teacher | Pending-approval screen; registration success screen | Exact text "Please see or call the E.O. for your approval", used consistently (§5) | Mobile showed three different reworded messages; only the backend used the exact text | Mobile had its own copy; no shared constant | **In PR** — branch `fix/def-001-pending-approval-message`. Needs merge + device check |
| DEF-002 | High | Teacher | Self-registration | Teacher chooses class vs subject teacher and requests classes/subjects; requests stay unapproved until admin approves (§4C, §5 steps 4–5) | `SelfRegisterScreen` offers Student/Parent/Teacher only; teacher sends no type, class or subject request. Admin must assign everything by hand after registration | Never built; no requested-vs-approved assignment table (also noted in docs/auth/PROMPT1 audit §9) | Open — needs schema design + owner approval (new migration; check production data) |
| DEF-003 | High | Parent | Registration / ward linking | Link more than one child through a secure process (§4E) | Registration takes one ward admission number. No parent-facing add-ward. Links have no verification state; approval of the parent grants all claimed wards | `parent_wards` has only (parent_id, student_id) | Open — needs owner decision on backfill of existing links |
| DEF-004 | High | Student | Login / API access | Unapproved students blocked (§5) | Free-launch exemption lets unapproved students through; `self-claim` students are never pending | `freeLaunchMode` defaults true; `selfRegistration.ts` omits the pending flag | Needs owner decision (docs/auth audit lists this as REQUIRED to remove). Re-verify against current master first; audit was written at older commit `2aee679` |
| DEF-005 | Med | All pending users | Mobile handling of 403 `PENDING_APPROVAL` | Pending message shown whenever access is refused | Mobile has no handler for the 403 code; it relies only on the locally stored flag | Not implemented in the API client interceptor | Open — re-verify on current master |
| DEF-006 | Med | Admin | Approve / reject registrations | Approve or reject, preserving requested school, role and assignments (§5) | `POST /admin/users/:id/approve` does not check the account is actually pending; no reject endpoint (reject = delete) | Not implemented | Open — re-verify |
| DEF-007 | Med | Teacher | Registration vs sign-in credentials | Registration credential and sign-in PIN unmistakably the same or clearly different (§5) | Registration screen now asks for a six-digit PIN and says "You will sign in with this PIN" — looks aligned. Not yet verified against the teacher login screen on a device | — | Needs device verification (may be already fixed by #1062) |
| DEF-008 | Info | Admin | School switching, Users screen, logout | §4A | Fixed in master commit `fed53953d` (preserve selection, retry, logout never blocked). Not verified on device | — | Needs device verification only. Do not rework |

Not yet audited (do next, in this order): teacher marks entry (§4C, Priority 2), class-teacher all-subjects access and multi-class, finance-admin permission separation, printing permissions enforced in backend (§7), school-isolation checks on IDs in routes (§6), student/parent report access, empty learning states (§8), UI screens from owner screenshots.

## Working features — do not disturb
Six-digit PIN auth with peppered hashing, server-side sessions with rotation, layered lockout (docs/auth/PROMPT2_PIN_AUTH.md); Remember me and Show/Hide PIN on the login screen; admin password field not limited to digits; backup/R2 jobs; offline outbox flushed at login/logout.

## Session log
| Session | Fixed | PR | Notes |
|---|---|---|---|
| 1 | DEF-001 | see PR from `fix/def-001-pending-approval-message` | Tests: new `tests/mobile/pending-approval-message.test.mts` (fails on old code, passes on new); 65/65 mobile auth tests pass. Mobile typecheck and backend tests NOT run (dependency install blocked: cdn.sheetjs.com unreachable in sandbox) |
