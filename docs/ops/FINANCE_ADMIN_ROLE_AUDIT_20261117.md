# Finance Admin Role Audit — 2026-12-23

## Scope

Reviewed the finance-admin navigation, Finance screen, backend RBAC map, finance API routes, student/term read scope and messaging routes. This audit is separate from the four-role audit in `APP_WIDE_AUDIT.md`.

## Navigation and permitted operations

`FinanceAdminTabs` exposes Finance, account settings, and the **Registrations** review screen. Registration review is an explicit owner-authorised exception (DEF-009), not general Operations Admin access: Finance Admin may review only public student, parent and teacher registrations, allocate teacher assignments, approve/reject those registrations, and cannot use the Operations-only `/admin` router. It does not expose academic management, student assessment screens, attendance, curriculum editing or Messages.

The Finance screen supports:
- Viewing fee items for a selected school.
- Creating fee items for a valid school.
- Viewing invoices.
- Creating invoices for an active student, a term belonging to the same school and fee items belonging to that same school.
- Updating invoice status among `unpaid`, `partial` and `paid`.

The finance role is intentionally cross-school across the two configured campuses, but every finance request is pinned to the currently selected campus. The API validates the selected school against the schools table; invoice listing, fee schedules, creation and status changes enforce that campus. Invoice creation also validates the student, term and every fee item against the same school and class. Student lookup is limited to the basic fields needed for invoice creation; it does not grant finance-admin access to scores or attendance.

The RBAC map grants `finance_admin` `finance.read`, `finance.write` and `students.read`. `GET /academic/terms` has a deliberate finance-admin read branch for the selected campus, while term creation/editing remains Operations Admin-only. Student roster lookup is limited to invoice-picker fields (student ID, name, class and campus); direct student-detail reads are denied. It does not grant `messages.read`, `messages.write`, `users.manage`, `attendance.write`, `scores.write`, `topics.write` or `assessments.write`.

## Current campus-scope model

Finance Admin accounts are intentionally provisioned without a single `school_code`; the existing role is cross-campus across the application's registered schools. That does not permit unscoped reads or writes: each finance request must select one registered campus, and any query/body school code must match the `x-school-code` header. This reflects the existing account model rather than inventing a per-campus assignment system. If the product later introduces per-finance-admin campus assignments, the selector must be checked against that assignment list instead of the current all-registered-schools scope.

## Permission matrix

| Resource or operation | View | Create | Edit / approve | Delete / reverse / export | Enforcement and scope |
|---|---|---|---|---|---|
| Fee items | Yes | Yes | No edit endpoint | No delete/export endpoint | Selected campus required; school code is validated; creation is audited. |
| Invoices | Yes | Yes | Status may be set to unpaid, partial or paid | No invoice delete, refund, reversal or export endpoint | Selected campus required; student, term, fee items and class applicability are validated in one transaction; status changes are audited. |
| Payment ledger | No separate payment-event ledger | No payment-record endpoint | Manual invoice-status update only | No refunds/reversals | A status change is not proof of a settled payment; no gateway/webhook or reconciliation is implemented. |
| Receipts and reconciliation | No | No | No | No | Not implemented in the current application. |
| Student invoice picker | Minimum fields only: ID, name, class, campus | No | No | No | Selected campus header must match the query; broad student-detail endpoint returns 403. |
| Academic terms | Yes, selected campus | No | No; term maintenance remains Operations Admin-only | No | Selected campus header must match the query. |
| Public registration review (DEF-009 exception) | Yes, pending public student/parent/teacher registrations | Approval/rejection and approved teacher assignment allocation | Yes, within the registration workflow | No general account/user administration | Narrow registrations routes only; Operations Admin admin functions remain denied. |
| Operations Admin and global user management | No | No | No | No | Direct admin API access is denied. |
| Messaging | No | No | No | No | Inbox, conversation and contacts require messages.read; Finance Admin is denied. |
| Teacher attendance, scores, curriculum and assessments | No | No | No | No | No related write/read permission is granted by this role. |

## Finding: message-read routes did not enforce RBAC

Before this PR:
- `POST /messages` checked `messages.write`.
- `GET /messages/contacts` called `getMessageableUsers`, which returned no contacts for `finance_admin`.
- However, `GET /messages` and `GET /messages/conversation/:other` had no `messages.read` guard. A finance-admin token could call these endpoints directly and read any historical messages involving that account; the conversation endpoint also marked received messages as read.

This contradicted the RBAC map and the Finance Admin navigation's deliberate absence of messaging.

### Fix in this PR

All three read routes now use `requirePerm('messages.read')`. The finance-admin role receives HTTP 403 on inbox, conversation and contacts routes. Student, parent, teacher and admin permissions are unchanged.

Regression tests exercise the actual `requirePerm` middleware and verify finance-admin denial plus allowed roles. The dedicated GitHub Actions workflow passed in PR #1272.

## Current verification and fixes

- Finance Admin may access the narrow /registrations router by explicit product decision; its routes require admin or finance_admin, expose only minimum pending-registration fields, scope school-bound administrators to their own campus, and restrict targets to public student/parent/teacher roles. Registration approval/allocation writes are audited and are not queued offline.
- Finance Admin cannot use /admin operations, message inbox/conversation, or detailed student records. Its student picker returns only ID, name, class and school.
- Campus selection is now required and checked for Finance Admin student-picker, term, fee-item and invoice reads and writes. The frontend sends the same selected-campus header with the student and term query; the backend rejects missing or mismatched campus selectors. Invoice lists and status updates are scoped to the selected campus; status changes are transactional and append a hash-chained audit event.
- Fee-item and invoice creation also append audit events in the same transaction as the business write.
- Regression coverage exercises selected-campus student/term/fee-item/invoice reads, missing and mismatched campus selectors, cross-campus invoice creation/status-write denial, audit history, Operations Admin/teacher write denial, role revocation, minimum student fields and the narrow registration exception.

## Remaining finance-product limitations

- Invoice payment status is manually updated; no online payment provider, verified payment webhook or automated reconciliation exists.
- Status transitions are limited to `unpaid`, `partial`, `paid`; refund, reversal, void/cancel and immutable payment-event ledger workflows are not implemented.
- Fee items and invoices can be created, but a complete fee schedule versioning, discounts/scholarships, receipts and financial reconciliation workflow has not been evidenced in this audit.
- This audit does not certify a live production finance account or production financial data. Runtime business-flow regressions run against a disposable PostgreSQL database in CI; no production financial records are read or modified.

## Verification status

- Source-level route, permission and navigation review: complete.
- Disposable PostgreSQL regression suite: added/extended and passed in PR #1272. The implementation was merged into master as `df5c84c489c26db427860c467a5db0e224dae567`; post-merge master checks are running.
- Live production finance transaction test: intentionally not performed; no production financial records are touched.
- No production data, role assignment, deployment or database configuration was changed.
