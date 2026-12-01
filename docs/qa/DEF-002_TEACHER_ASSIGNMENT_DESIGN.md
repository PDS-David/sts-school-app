# DEF-002 — Teacher assignment requests: design proposal (FOR REVIEW — no migration written)

Status: awaiting owner approval. Nothing here has been implemented. Written against master `fed53953d`.

## 0. What exists today (verified in code)
- `users.role='teacher'`. **Class teacher** = `users.assigned_class` (primary class) plus extra classes in `users.assigned_class_names`. **Subject teacher** = `assigned_class` NULL, classes in `assigned_class_names`, subjects in `teacher_subjects(user_id, subject_id)`, and exact class+subject grants in `teacher_class_subjects(user_id, class_id, subject_id)` (migration 0021).
- `requireAuth` reloads role/school/classes from the database on every request, so a database change takes effect at once. Keep this.
- Self-registered teachers carry NO class or subject request; an admin types assignments in Edit Details and then approves. `assertTeacherReadyForApproval` already refuses approval of an incomplete teacher.

## 1. Proposed tables (new migration `0026`, additive only)
**`teacher_assignment_requests`** — one submission by a teacher.
`id uuid pk`, `user_id`, `school_code NOT NULL`, `request_type` ('class_teacher' | 'subject_teacher'), `status` ('pending' | 'approved' | 'partially_approved' | 'rejected' | 'withdrawn'), `submitted_at`, `decided_by`, `decided_at`, `decision_note`.

**`teacher_assignment_request_items`** — one requested class (class teacher) or class+subject pair (subject teacher).
`id`, `request_id`, `school_code NOT NULL`, `class_id`, `subject_id` (NULL for class-teacher items, NOT NULL for subject-teacher items, enforced by CHECK against `item_kind`), `status` ('pending' | 'approved' | 'rejected'), `decided_by`, `decided_at`. Unique on (`request_id`, `class_id`, `subject_id`).

Relationships: request → users (cascade); items → request (cascade); items → classes and subjects.

## 2. Many classes and subjects per teacher
A request holds any number of items; a teacher may submit later requests to add more. Class teachers list every class they run; subject teachers list each class+subject pair. Existing multi-class support (`assigned_class_names`) is reused, not replaced.

## 3. Representing the two roles
No new role value. `request_type` records what was asked; what is GRANTED stays in the existing columns/tables: approved class-teacher items → `assigned_class` (first) + `assigned_class_names` (rest); approved subject-teacher items → `assigned_class_names`, `teacher_subjects`, `teacher_class_subjects`. A subject teacher never gets class-teacher rights from a subject item. (Open question Q1 below: teacher who is both.)

## 4. Admin approval and rejection
Both Operations Admin and Finance Admin must be able to decide requests (spec §5). **Today only `admin` can reach `/admin/*` (DEF-009)**, so a new route group `/teacher-requests` is needed with its own guard: `requireRole('admin','finance_admin')`, school-scoped for school admins, explicit school choice for global/finance admins. Actions: approve all, approve some items, reject (reason required). Each decision runs in ONE transaction that locks the request, applies the grants, writes the audit record, and revokes nothing else. Rejecting or withdrawing never deletes the user or the request row.

## 5. Approved requests become permissions
Only the approve transaction writes to `assigned_class`, `assigned_class_names`, `teacher_subjects`, `teacher_class_subjects`, reusing `validateTeacherAssignments`. Pending/rejected items grant nothing, because no existing permission check reads the request tables. The account-level approval (`pending_admin_review`) and assignment approval stay separate: an approved account with unapproved items has no class access. Teachers cannot write these tables (no teacher route touches them; add a test that proves it).

## 6. Existing accounts and records
- No existing column or table changes or is dropped. Teachers already approved keep working untouched.
- Optional, owner-approved backfill: one `approved` request per existing teacher from their current grants, so history is complete. Read-only count first; skipping the backfill changes no behaviour.
- Self-registration gains optional fields (type, classes, subjects). Old app versions that omit them still register; the admin then assigns manually as today.

## 7. Preventing cross-school access
- Every table carries `school_code`; a request's school must equal `users.school_code` for the teacher.
- Database-level guarantee: add `UNIQUE (id, school_code)` to `classes`, `subjects` and `users` (additive, safe because `id` is already unique), then composite foreign keys (`class_id, school_code` → classes, `subject_id, school_code` → subjects, `user_id, school_code` → users). A cross-school item cannot be stored at all.
- API: the teacher picks the school at registration; class/subject lists are fetched per school; the approve route re-validates and scopes in SQL exactly like `/admin/users/:id/approve`.

## 8. Migration, rollback and tests
- `0026` creates two tables, two indexes and the composite unique constraints; no data is modified. Check first, read-only: duplicates cannot exist for `(id, school_code)` since `id` is unique. Verify a recent backup exists (production holds real data) before it runs; deploy only with owner approval.
- Rollback: `DROP TABLE` the two new tables and the three added constraints (documented in the migration header). Nothing else depends on them until the app code ships, so ship migration first, code second.
- Tests (DB-backed, in CI): request creation stores items; cross-school class/subject rejected by the database; pending items grant no access; partial approval grants only approved items; subject item never grants class-teacher rights; finance admin can decide; teacher cannot approve own request; approval is atomic (failure leaves no grants); repeated approve returns 409; old app payload still registers.

## Questions for the owner (please answer before implementation)
1. Can one teacher be a class teacher of one class AND a subject teacher elsewhere? (Today `assigned_class` set means class-teacher scope.)
2. Is the school chosen by the teacher at registration final, or may a teacher teach in both schools?
3. Backfill history for existing teachers: yes or no?
4. Should a teacher see their own pending/approved/rejected requests in the app? (Recommended: yes, read-only.)
5. Rejected request: may the teacher resubmit? (Recommended: yes, as a new request.)
