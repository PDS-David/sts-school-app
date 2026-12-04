# ADMIN-OPS-TEACHER-RECOVERY-001 — checkpoint

**Status:** Implementation committed; automated validation pending  
**Repository:** `PDS-David/sts-school-app`  
**PR:** [#1177](https://github.com/PDS-David/sts-school-app/pull/1177)  
**Branch:** `audit/admin-operations-teacher-availability-20261204`  
**Base:** `master` at `d6e04b5135ec0e64aa8e003e1a44bfe0dcf47ec4`  
**Latest implementation commit at checkpoint:** `7deefa0bf9a89fe3536e5c801de114eecfd38368`

## Verified production case

The teacher account `sow` was not deleted. The account exists under the Primary school, is inactive, and remains flagged for administrator review. Its original class-teacher request for Primary 2 remains pending. The audit history records an administrator rejection. The available Render database query connection is read-only; no production row has been modified.

## Completed in this branch

- Fixed subject-teacher allocation UI so only selected class/subject pairs can be submitted.
- Removed the incompatible subject-only picker from new class-teacher account creation.
- Kept inactive users in the admin user register; included the recorded revocation reason in the returned admin record and displayed it in the account action sheet.
- Added an Operations Admin-only, school-scoped, transactional and audited `POST /admin/users/:id/restore-registration` action.
- The restore action only accepts rejected, inactive teacher registrations that are still pending review. It restores the account to active-but-pending review, clears the rejection reason, retains `pending_admin_review`, and does not modify teacher assignments.
- Blocked ordinary user reactivation for rejected teachers awaiting review; the explicit restore action is required.
- Cleared stale login throttles during the audited restore while keeping previously issued sessions revoked.
- Added the admin UI action **Restore to Review**. It explains that sign-in is limited to the pending-review experience and that teacher dashboard/class access remains unavailable until a fresh allocation and approval.
- Removed the generic **Approve Access** action for pending teachers in the Users screen; teachers must go through **Registrations → Review & allocate**.
- Added a PostgreSQL integration regression covering user-register visibility, ordinary-reactivation rejection, preserved Primary 2 request, return to the review queue, generic teacher-approval rejection, and audit attribution.
- Added frontend contract coverage for the rejected-teacher restore action, rejection-reason visibility, and teacher allocation review routing.

## Changed files

- `backend/src/routes/admin.ts`
- `mobile/src/screens/AdminUsersScreen.tsx`
- `mobile/src/screens/admin/TeacherAllocationReview.tsx`
- `tests/backend-registration-verification.integration.test.mts`
- `tests/mobile/frontend-contracts.test.mts`

## Validation and remaining work

- Regression test added: `tests/backend-registration-verification.integration.test.mts`.
- Branch CI for backend PostgreSQL integration, backend typecheck, mobile TypeScript and mobile PR validation must finish successfully before calling this production-ready.
- No local Codespace/runtime test execution was available in this worker session; do not claim the new integration test passed until its workflow result is green.
- After PR validation and merge/deployment, an administrator must use **Restore to Review** on `sow`, confirm Primary 2 remains pending, then make a fresh allocation/approval decision. Restoration itself must not approve the teacher.
- Verify the teacher's pending-review sign-in experience and verify teacher dashboard/class access only after the new approval.

## Next action

Check the latest PR #1177 workflow runs for the current head. Fix any failing checks on this branch, then verify the deployed recovery action against `sow` without bypassing the audited admin workflow.
