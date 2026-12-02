# T-003 — Teacher role and class-level permission model: audit checkpoint

- Status: **audit checkpoint, documentation only. No application code, migration, workflow or configuration has been changed.**
- Branch: `fix/T-003-teacher-role-permissions`
- Base: `master` at `acc89719e` (T-001 merge commit `acc89719ed9382df01d52d2b8f42542312e0fba9`)
- Scope boundary: T-002 (assignment-request workflow) is **not** part of T-003 and must not be combined with it.
- Revision 2 (documentation only): the proposed status model now explicitly includes `review_required` everywhere it is described, and legacy `teacher_class_subjects` rows with `created_by IS NULL` are backfilled as `review_required`, not `approved`.
- Revision 3 (documentation only): the `created_by IS NULL` rule for `teacher_class_subjects` now applies to every such row regardless of whether the teacher has `assigned_class` set, and uses the neutral reason code `LEGACY_UNVERIFIED_GRANT`.
- Revision 4 (documentation only): resolves former unresolved ambiguity 5. Explicit grants (`teacher_class_subjects.created_by IS NOT NULL`) are backfilled as approved subject-teacher assignments for any teacher, whether or not `assigned_class` is set, subject to account state; a grant in the teacher's own anchor class is subsumed by the class-teacher role and creates no duplicate row; every `created_by IS NULL` grant stays `review_required`. Test requirements are added in section 9.1.
- Revision 5 (documentation only): wording cleanup. The anchor-class interpretation is recorded as settled; the two backfill rules for explicit and NULL-`created_by` grants are recorded as settled owner policy; the four design decisions in section 8 were awaiting owner approval.
- Revision 6 (documentation only): owner approval of all four design decisions recorded; production read-only impact assessment added in section 11. Assessment used Render's read-only Postgres query tool; no production records or settings were changed.

## How to read this document

Every finding carries one of two labels:

- **VERIFIED**: the code, migration or document was opened and read directly during the audit, and the line references were taken from that reading.
- **ASSUMED / TO VERIFY**: inferred from a search (grep), from file names or commit metadata, or from a partial reading. Each of these must be re-checked line by line before or during implementation.

Line numbers refer to `master` at `acc89719e` and may drift. They are navigation aids, not contracts.

---

## 1. Root cause (VERIFIED)

A teacher's role is inferred from the legacy field `users.assigned_class`, and class scope from a merged list.

| Concept | How the code derives it today |
|---|---|
| Class teacher | `users.assigned_class IS NOT NULL` (a teacher-wide flag, not per class) |
| Subject teacher | `assigned_class IS NULL` |
| A teacher's classes | `assignedTeacherClasses(user)` in `backend/src/utils/studentRosterScope.ts` = `assigned_class` ∪ `assigned_class_names`, returned as one undifferentiated list |
| Subject authority | `teacher_class_subjects(user_id, class_id, subject_id)` (migration 0021), consulted only when `assigned_class` is null |

Two defects follow:

1. **Too broad (cross-class leak).** For a teacher with `assigned_class` set, every class in `assigned_class_names` receives full class-teacher authority over all subjects, because the list does not distinguish "classes I run" from "classes where I teach a subject".
2. **Too narrow.** A teacher with `assigned_class` set cannot hold a subject-only grant in another class: the class-teacher branch never consults `teacher_class_subjects`, and a class outside the merged list is refused. The same person therefore cannot be class teacher in some classes and subject teacher in others.

Approval is only a user-level flag (`users.pending_admin_review`); no per-assignment status exists anywhere (VERIFIED: `middleware/auth.ts`, `utils/teacherAssignments.ts`, `0021_teacher_class_subjects.sql`).

Other verified facts about the current model:

- `requireAuth` reloads role, school and assignments from the database on every request (`middleware/auth.ts`); `hydrateAuthUser` (`utils/authClaims.ts`) copies the legacy fields into `req.user`.
- `teacher_class_subjects` rows have no status column. Migration 0021 backfilled rows as a cross product of `teacher_subjects` × `assigned_class_names` for teachers with `assigned_class IS NULL`, leaving `created_by` NULL. Admin-created rows set `created_by` (`routes/admin.ts` ~L370, ~L593). The same migration declares `created_by` as `REFERENCES users(id) ON DELETE SET NULL` (VERIFIED from the DDL), so a NULL `created_by` can also appear on an explicit admin-created grant whose creating admin account was later deleted. `created_by IS NULL` therefore does not prove inferred origin; see section 6. Migration 0021 itself only wrote rows for teachers with `assigned_class IS NULL`, but a NULL `created_by` can exist on a row of **any** teacher, including a class teacher, because of the `ON DELETE SET NULL` behaviour; section 6 therefore does not restrict the rule by `assigned_class`.
- `assertTeacherReadyForApproval` (`utils/teacherAssignments.ts`) branches on `assigned_class` first (class teacher: class must exist; otherwise subject teacher: at least one class, subject and valid grant).
- Classes in `assigned_class_names` are stored as **name text**, not class IDs.
- Admin create/edit enforces one class-teacher account per class by application check (`routes/admin.ts` ~L248-259, ~L348-350, ~L559-561).

---

## 2. Route-by-route permission map

### 2.1 Verified (block read in full)

| Endpoint / helper (file, approx. lines) | Current authorisation | Legacy field relied on | Intended class-level permission | Risk |
|---|---|---|---|---|
| Score write validator (`routes/scores.ts` ~L77-120) | `isClassTeacher = !!assigned_class`; if so, class must be in the merged list, all subjects allowed. Otherwise class ∈ `assigned_class_names` and subject ∈ per-class grants. Class lock enforced. Subject teacher cannot overwrite a mark whose author is an admin or whose `assigned_class`/names include the class. | `assigned_class`, `assigned_class_names`, `assigned_class_subjects` | Approved class-teacher assignment for that class (all subjects), or approved subject assignment for that class and subject | **Cross-class leak**; cannot be both roles; overwrite rule derives author role from legacy fields |
| `GET /scores` (~L275-296) | Teacher restricted to school and merged-list classes; grant join required only when `!assigned_class` | same | Union of explicitly approved assignments | **Leak** (all subjects in all merged-list classes); grants ignored for class teachers |
| `GET /scores/teacher/overview` (~L148-160) | Default class `assigned_class`; subject filter applied only when `!assigned_class` | same | Subject filter decided per class by role in that class | Leak |
| Student report access (`routes/scores.ts` ~L469-490) | Merged list; "subject teacher" = `!assigned_class`; membership must be active report-roster in an allowed class | same | Per-class role | Leak |
| `checkTeacherStudentScope` (`utils/scope.ts` ~L66-135) | Requires `assigned_class` AND student's active roster class in merged list; class lock enforced; school pinned | same | Approved class-teacher assignment for the student's class | **Central leak point**: reused for remarks, class records, attendance, weekly-effort writes, student edit and delete (callers: attendance, weeklyEfforts, students) |
| `checkTeacherRosterScope` (`utils/scope.ts` ~L177-200) | Requires `assigned_class`; target class in merged list; school pinned | same | Approved class-teacher assignment for target class | Student creation in any `assigned_class_names` class |
| `checkTeacherContentScope` (`utils/scope.ts` ~L226-244) | `assigned_class` + merged list, or per-class grant | same | Approved rows | Currently unreachable by teachers (see 2.3) |
| `resolveStudentRosterScope` (`utils/studentRosterScope.ts` ~L73-86) | Teacher needs school and non-empty merged list; requested class must be in list | `assigned_class`, `assigned_class_names` | Roster visibility for union of approved assignments | Roster only; subject-only teachers already receive a name-only projection |
| `assignedTeacherSubjectsForClass` (`utils/studentRosterScope.ts` ~L93-101) | Per-class grants filtered by class name and school | `assigned_class_subjects` | Approved subject rows | Correct in shape; depends on legacy table |
| Auth middleware and claims (`middleware/auth.ts`, `utils/authClaims.ts`) | Loads legacy fields every request; only pending flag gates | all legacy | Approved-assignment claim | No per-assignment status |
| `denyTeacherAccess` / learning router (`middleware/auth.ts`; `routes/learning.ts` L63, L77-81) | Teachers refused for `/learning` | none | Keep | n/a |
| Class locks (`routes/academic.ts` L454, L492) | `requireRole('admin')` | none | Unchanged | n/a |
| Term/subject/class endpoints (`routes/academic.ts` ~L178-192, ~L352-372, ~L426-440) | Class teacher may update `next_term_begins` for any merged-list class; `/subjects` subject branch uses per-class grants; `/classes` returns merged list | `assigned_class`, `assigned_class_names`, grants | Approved rows | Leak on `next_term_begins`; `/classes` cannot show role per class |
| Weekly efforts (`routes/weeklyEfforts.ts` ~L95-112, ~L155-172) | Class teacher: single `assigned_class` equality; subject-only teacher: records they personally logged | `assigned_class` only | Records for every approved class-teacher class | Under-privilege for multi-class teachers; no leak found |
| School events (`routes/schoolEvents.ts` ~L43-51) | Filter by single `assigned_class` | `assigned_class` only | All approved classes | Under-privilege |
| Students: parent links, list, removals, detail, create, edit, roster decisions, delete (`routes/students.ts` ~L49-60, L102-110, L212-222, L253-300, L316-322, L443-453, L516-548) | `assigned_class` anchor required for class-teacher actions, then merged-list membership | `assigned_class`, merged list | Approved class-teacher assignment per class | **Promote / retain / remove decisions and student creation allowed in every `assigned_class_names` class** |
| Messaging contact scope (`utils/scope.ts` ~L432-460) | Predicate `assigned_class IS NOT NULL AND class IN (assigned_class, names)`; subject teachers via grants | same | Parents reachable only for approved class-teacher classes | Parent-contact leak across `names` classes |
| Admin teacher writes (`routes/admin.ts` ~L233-373, ~L454-610) | Writes `assigned_class`, `assigned_class_names`, `teacher_subjects`, `teacher_class_subjects`; exclusivity check against other class teachers | all legacy | Write `teacher_assignments` | Must be rewritten; also the source of legacy data shapes |

### 2.2 Assumed / to verify (located by search or partial reading only)

| Item | What is known | What must be verified |
|---|---|---|
| Attendance read/write (`routes/attendance.ts` ~L48, L77-85, L134, L186-190, L218-226, L276) | Grep shows `assigned_class` required, fallback class `assigned_class`, merged list used, `checkTeacherStudentScope` called for writes | Every handler read line by line; bulk path behaviour |
| Report retrieval (`routes/scores.ts` ~L584-800) | Grep and partial reading show class teachers receive attendance, class records, rank and class size; subject teachers receive subject-filtered scores only | Whole report handler; remarks and collation paths |
| Bulk score path (comment near `routes/scores.ts` L440) | Comment says it reuses `checkTeacherStudentScope` | Confirm the actual call and that no separate check exists |
| Announcements (`routes/announcements.ts` ~L52-56) | Grep shows audience classes = merged list ∪ grant classes | Whole handler |
| Registrations and auth responses (`routes/registrations.ts` ~L43-47; `routes/auth.ts` ~L61-75, L180, L271-327) | Grep shows legacy fields selected and returned in login, refresh and me responses | Exact response shape consumed by mobile |
| `GET /terms` message (`routes/academic.ts` ~L40) | Teacher branch checks `assigned_class \|\| names.length` and returns an error mentioning "report subject", which looks stale | Intent and whether it gates anything real |
| Learning and question bank teacher branches (`routes/learning.ts` ~L622-640, L838-850, L976-990, L1151+; `routes/questionBank.ts` ~L38, L72) | Router blocks teachers (`denyTeacherAccess`); question bank is admin-only. Branches look like dead code | Confirm mounting so that no teacher path reaches them; they need regression tests either way |
| Overwrite rule (`routes/scores.ts` ~L101-115) | Author role derived from the author's current legacy fields | Decide how to treat marks whose author later loses the assignment (see section 7) |
| Cross-school safety | Every teacher path read pins `school_code`; no hole found in those paths | Re-check each path above in 2.2; identity by class name text is a residual risk |

### 2.3 Unaffected or already blocked

Learning content, online assessment authoring, question bank and class locks are not reachable by teachers today. They are listed so that the new model does not accidentally widen them.

---

## 3. Mobile screens that assume one role or one class

All of the following were located by search only (**ASSUMED / TO VERIFY**: each screen must be opened and read before changes).

| Screen / module | Assumption |
|---|---|
| `mobile/src/navigation/TeacherTabs.tsx` (~L103) | `subjectTeacher = role==='teacher' && !assigned_class` |
| `mobile/src/screens/StudentsScreen.tsx` (~L24, L93-104) | Subject teacher (`!assigned_class`) cannot open student detail |
| `mobile/src/screens/ScoreEntryScreen.tsx` (~L25, L107-127, L278) | `isSubjectTeacher = !assigned_class` drives subject loading and class picker |
| `mobile/src/screens/teacher/TeacherClassesScreen.tsx` (~L20) | Same flag |
| `mobile/src/screens/StudentDetailScreen.tsx` (~L17-18, L334, L529) | `isClassTeacher = !!assigned_class`; class membership via `assigned_class` or `assigned_class_names` |
| `mobile/src/screens/WeeklyEffortsScreen.tsx` (~L80-88) | Single `assigned_class` |
| `mobile/src/screens/ClassLockScreen.tsx` (~L76, L160) | Teacher path based on `assigned_class` although the backend route is admin-only |
| `mobile/src/utils/promotionClasses.ts` (~L14-19) | Anchor plus `assigned_class_names`; subject-only gets none |
| `mobile/src/screens/AddStudentScreen.tsx` (~L55, L69) | Merged list |
| `mobile/src/screens/teacher/TeacherDashboardHomeScreen.tsx` (~L12, L36) | Merged list |
| `mobile/src/components/NotificationsContext.tsx` (~L54) | `assigned_class` in a cache key |
| `mobile/src/api/AuthContext.tsx`, `mobile/src/api/authSession.ts` | Type and validation of the legacy fields |
| `mobile/src/screens/AdminUsersScreen.tsx` | About 45 references; the assignment editor |
| `mobile/src/screens/admin/RegistrationReviewScreen.tsx` (~L19-20, L108) | Displays the merged list |

Compatibility note (assumption): older installed app builds will keep reading `assigned_class`. A teacher holding both roles may see actions the backend refuses (HTTP 403) until the app is updated.

---

## 4. Existing tests and prior-art branches

### 4.1 Existing tests (file names located by search; contents NOT read: ASSUMED / TO VERIFY)

- Test runner: `node --import tsx --test`; scripts in root `package.json` (`test:static`, `test:db`, `typecheck`); migrations through `npm run db:migrate --workspace backend`.
- 172 files in `tests/`. Those mentioning `assigned_class`, `teacher_class_subjects` or `checkTeacher*` include: `backend-teacher-assignment.integration.test.mts`, `backend-subject-teacher-report-scope.test.mts`, `backend-student-roster-scope.test.mts`, `backend-score-subject-scope-atomicity.integration.test.mts`, `backend-attendance-report-scope.integration.test.mts`, `backend-attendance-term-settings-safety.integration.test.mts`, `backend-teacher-term-settings.integration.test.mts`, `backend-teacher-messaging-roster-scope.integration.test.mts`, `backend-teacher-reporting-session-compat.integration.test.mts`, `backend-term-school-isolation.integration.test.mts`, `backend-admin-user-school-scope.integration.test.mts`, `backend-auth-claims.test.mts`, `backend-roster-decision-safeguards.integration.test.mts`, `backend-report-roster-lifecycle.integration.test.mts`, `backend-student-report-term-scope.integration.test.mts`, `backend-session-report-completeness.integration.test.mts`.
- Corresponding CI workflows exist under `.github/workflows/` (for example `backend-teacher-assignment.yml`, `backend-teacher-messaging-roster-scope.yml`).
- Many are Postgres-backed integration tests that run in CI. **No local PostgreSQL is available in the audit environment** (`psql`, `pg_ctl`, `postgres` not found).
- Fixtures in existing tests probably use the legacy fields; they will need updating (assumption).

### 4.2 Prior-art branches

VERIFIED (commit metadata and merge-ancestry only, except as noted):

| Branch | Relation to master at `acc89719e` | Note |
|---|---|---|
| `docs/def-002-teacher-assignment-design` | 1 ahead, 14 behind, not merged | One file, `docs/qa/DEF-002_TEACHER_ASSIGNMENT_DESIGN.md`, **read in full**. It is the T-002 request-workflow design; it proposes migration `0026`; its open question Q1 is the T-003 question. |
| `fix/d3-teacher-approval-allocation` | merged | Approval gate |
| `feat/teacher-permissions-final-20261118` | merged | |
| `agent/backend-teacher-assignment-integrity-20261113` | merged | |
| `fix/veronica-multi-class-and-nonblocking-admin-backup` | merged | Introduced multi-class behaviour (assumption) |
| `fix/per-class-teacher-subject-grants` | 43 ahead, 131 behind, not merged | Contents not read |
| `fix/d2-subject-teacher-allocation-put` | 2 ahead, 67 behind, not merged | Contents not read |
| `fix/teacher-multiclass-report-remarks` | 6 ahead, 122 behind, not merged | Contents not read |
| `fix/teacher-assignment-clear-and-convert` | 9 ahead, 68 behind, not merged | Contents not read |

Policy: unmerged branches may inform tests and design, but nothing is to be merged or copied blindly. Only the DEF-002 composite-foreign-key idea (`UNIQUE (id, school_code)` plus composite FKs) is proposed for reuse; none of its request tables.

---

## 5. Proposed `teacher_assignments` model (PROPOSED, not implemented)

One table; one row per class-teacher class, or per (class, subject) pair for a subject teacher.

| Column | Notes |
|---|---|
| `id` | uuid primary key |
| `user_id`, `school_code`, `class_id` | composite foreign keys `(user_id, school_code)`, `(class_id, school_code)` |
| `role` | `'class_teacher'` or `'subject_teacher'` |
| `subject_id` | NULL for `class_teacher`; required for `subject_teacher`; composite FK `(subject_id, school_code)`; enforced by `CHECK ((role='class_teacher' AND subject_id IS NULL) OR (role='subject_teacher' AND subject_id IS NOT NULL))` |
| `status` | Exactly five allowed values: `'pending'`, `'approved'`, `'review_required'`, `'rejected'`, `'inactive'`; enforced by `CHECK (status IN ('pending','approved','review_required','rejected','inactive'))`. Only `approved` grants access. See 5.1. |
| `origin` | `'admin'` or `'legacy_backfill'` |
| `decided_by`, `decided_at` | NULL for legacy rows that no administrator has decided; never invented or backdated. Set to the real reviewer and time when an administrator resolves the row (6.1). |
| `review_note` | Reason code and free text for a legacy row (for example `LEGACY_ADDITIONAL_CLASS`, `LEGACY_UNVERIFIED_GRANT`). Must be non-null when `status='review_required'`, enforced by `CHECK (status <> 'review_required' OR review_note IS NOT NULL)`. |
| `legacy_ref` | JSON pointer to the original legacy record this row was derived from (table and key columns, or the `users.assigned_class_names` entry), including the legacy `created_by` and `created_at` where they exist. On an anchor `class_teacher` row it also lists `subsumed_grants`: the legacy explicit grants in that same class that created no separate row (section 6). The legacy records themselves are never modified or deleted. |
| `created_at`, `updated_at` | |

Constraints and indexes:

- Additive `UNIQUE (id, school_code)` on `classes`, `subjects` and `users` to support the composite FKs, created with `IF NOT EXISTS` and constraint names aligned with DEF-002 so T-002 can reuse them without collision.
- Partial unique indexes over **live** rows, where live means `status IN ('pending','approved','review_required')`: `(user_id, class_id)` for `class_teacher`; `(user_id, class_id, subject_id)` for `subject_teacher`. `rejected` and `inactive` rows are excluded so that history is kept and a later re-assignment is possible. Because `review_required` is live, a legacy review row and a new administrator-created row for the same key cannot coexist: the administrator resolves the existing row (section 6.1) and the admin write path updates the live row instead of inserting a duplicate.
- Indexes on `(user_id, status)`, `(class_id, role, status)` and `(school_code)`; a partial index `(user_id) WHERE status='approved'` for the per-request authorisation load; and a partial index `(school_code, user_id) WHERE status='review_required'` for the administrator review queue.
- **No** database uniqueness on "one class teacher per class" (decision 3).

### 5.1 Status values (PROPOSED)

| Status | Meaning | Grants access |
|---|---|---|
| `pending` | Awaiting a decision, or the owning account is not yet approved | No |
| `approved` | Explicit administrator decision, or unambiguous legacy effective access on an active, approved account | **Yes** |
| `review_required` | Legacy row preserved because approval cannot be established reliably; awaiting administrator review. Created only by the backfill (`origin='legacy_backfill'`) | No |
| `rejected` | Administrator refused | No |
| `inactive` | Ended or withdrawn, or the owning account is inactive | No |

A row leaves `review_required` only through a real administrator action (6.1); it is never promoted automatically, including when the owning account is approved or reactivated.

Authorisation design:

- `requireAuth` loads **only rows with `status='approved'`** into the claims. Rows in `pending`, `review_required`, `rejected` or `inactive` grant nothing. Every helper must test for `approved` positively; no code path may be written as "anything except `rejected`". The account-level checks in `requireAuth` (inactive, pending approval) still apply independently of row status.
- One helper set (for example `isClassTeacherOf`, `canWriteScore`, `teacherClassNames`) replaces every `!assigned_class` and merged-list check listed in section 2.
- A multi-role teacher receives the union of explicitly approved rows; class-teacher authority never carries to another class; subject authority is never inferred from a class-teacher row.
- Regression tests must assert, for each of `pending`, `review_required`, `rejected` and `inactive`, that the row grants no read or write access on any endpoint in section 2.
- Legacy columns and tables are retained in the schema but are **not read for authorisation** after the change (decision 2).

---

## 6. Backfill rules and unresolved ambiguities (PROPOSED)

Production data has **not** been inspected (no production access was used or is permitted). Shapes below are derived from code and migrations only; counts per shape are unknown and must be measured with a read-only query before any release.

| Legacy shape | Proposed backfill |
|---|---|
| `assigned_class` only; account active and not pending | `class_teacher`, `approved`, `origin='legacy_backfill'`, `decided_by`/`decided_at` NULL |
| `assigned_class` plus classes in `assigned_class_names` | The anchor class is backfilled as in the previous row. **Each additional class** becomes a `class_teacher` row with `status='review_required'`, `review_note='LEGACY_ADDITIONAL_CLASS'`, and grants nothing until an administrator decides (decision 1). The original columns are preserved untouched. |
| `teacher_class_subjects` row with `created_by IS NOT NULL` (an explicit administrator-created grant), **for any teacher, whether `assigned_class` is NULL or set**, in a class **other than** the teacher's anchor class (the class from `assigned_class`) | `subject_teacher` restricted to that exact class and subject, `origin='legacy_backfill'`, status from the account-state rows below: `approved` when the account is active and not pending. `decided_by`/`decided_at` stay NULL (no approval record is fabricated); the legacy `created_by` and `created_at` are kept in `legacy_ref`. |
| `teacher_class_subjects` row with `created_by IS NOT NULL` whose class **equals the teacher's anchor class** | **No `subject_teacher` row is created.** The class-teacher role takes precedence and already covers every subject in that class. The legacy row is untouched, and its reference (legacy `created_by`, `created_at`, class and subject) is recorded in the anchor `class_teacher` row's `legacy_ref.subsumed_grants`. The anchor row's status follows the account state, so the subsumed grant is never stronger or weaker than the class-teacher assignment itself. |
| Same explicit grant, but its class is an **additional class** in `assigned_class_names` | Not subsumed: the class-teacher row for that class is `review_required`, so it is not an approved class-teacher assignment. The explicit grant gets its own `subject_teacher` row under the first row of this group, with the same account-state rule. Consequence: until an administrator resolves the additional-class row, the teacher holds subject-only authority for that subject in that class, which is narrower than the all-subject authority old code gave. |
| `teacher_class_subjects` row with `created_by IS NULL`, **for any teacher, whether or not `assigned_class` is set**, and in any account state | `subject_teacher`, **`review_required`**, `review_note='LEGACY_UNVERIFIED_GRANT'`; grants no access. The row's origin is unverified: it may be a migration-0021 inferred grant (cross product of `teacher_subjects` × `assigned_class_names`) or an explicit administrator grant whose creator account was later deleted (`ON DELETE SET NULL`), and the two cannot be told apart. The legacy row is never modified or deleted and stays linked through `legacy_ref`. A class teacher's NULL-`created_by` grant rows are included and cannot bypass review. This applies even when the grant's class equals the teacher's anchor class: the review row is still created (it grants nothing, and is redundant while the class-teacher assignment is approved) so that the legacy record stays linked and is reviewed; it is never subsumed. |
| Classes in `assigned_class_names` with no grant row | No access row (they granted no score access today). Listed in a review report. |
| Class name not found in the teacher's school, or cross-school mismatch | No row created; preserved and listed for review |
| Account pending (`pending_admin_review`), for a row that would otherwise be `approved` | `pending` |
| Account inactive (`is_active = false`), for a row that would otherwise be `approved` | `inactive` |
| Duplicate class-teacher claims on one class | Not rejected (decision 3). Each claim is backfilled by its own shape rule above (status unchanged) and both are flagged in `review_note` for administrator attention. |

Precedence: a row that qualifies for `review_required` is `review_required` whatever the account state, so the review reason is never lost; account state is enforced separately by `requireAuth`. Only rows that would otherwise be `approved` take `pending` or `inactive` from the account state. Promotion of such `pending` rows to `approved` happens only inside the administrator's account-approval action, as today.

### 6.1 Identifying and resolving `review_required` rows (PROPOSED)

- **Preservation.** Neither the migration nor the new code modifies or deletes `users.assigned_class`, `users.assigned_class_names`, `teacher_subjects` or `teacher_class_subjects`. A review row only references its original through `legacy_ref`.
- **Explicit grants need no review.** Grants with a non-NULL `created_by` are not placed in `review_required`: they become `approved`, `pending` or `inactive` according to account state, or are subsumed in the anchor class-teacher row. Administrators can see subsumed grants in `legacy_ref.subsumed_grants` of that class-teacher row. If an administrator later removes the anchor class-teacher assignment, a subsumed grant is not restored automatically; its legacy record and reference remain for the administrator to re-grant.
- **Identification.** Administrators find rows by `status='review_required'`, filtered by school and teacher, and distinguish them by `review_note` code: `LEGACY_ADDITIONAL_CLASS` (extra class of a teacher with `assigned_class`) and `LEGACY_UNVERIFIED_GRANT` (any `teacher_class_subjects` grant with NULL `created_by`, for any teacher). A read-only pre-release report lists each row by school, teacher, class and subject, with counts per code. Those counts are unknown today because no production data has been inspected; they must come from a read-only query in a later, owner-approved step. The legacy `created_by`, `created_at` and key columns are shown from `legacy_ref` to help the administrator judge the row.
- **Resolution.** An administrator acts per row, or by an explicit multi-selection, and never automatically: **approve** (status becomes `approved`, with the real `decided_by` and `decided_at` of that review, not backdated), **reject** (`rejected`), or **deactivate** (`inactive`). The original review reason stays in `review_note`.
- **Mechanism (open implementation question).** Either a minimal administrator review list or an action on the existing administrator user-edit screens. It is an administrator action on existing data and must not introduce teacher-initiated requests, which belong to T-002.
- **Interim effect.** Until resolved, the affected teacher has no access through that row. See the trade-off below.

Unresolved ambiguities (ASSUMED):

1. Whether classes in `assigned_class_names` for a teacher with `assigned_class` mean "also class teacher" or "subject classes". The code treats them as class-teacher authority; DEF-002 and an admin-screen comment say additional classes are intended; the data cannot distinguish the two.
2. Which `teacher_class_subjects` rows with `created_by IS NULL` are migration-0021 inferences and which are explicit grants whose creator account was deleted (`ON DELETE SET NULL`). They cannot be distinguished, so **every** such row, for any teacher including class teachers, is classified `review_required` with `LEGACY_UNVERIFIED_GRANT`. Whether other writers of `teacher_class_subjects` omit `created_by` (for example seed or bootstrap scripts) is **ASSUMED / TO VERIFY**.
3. Whether existing approved accounts were approved with assignments validated (`assertTeacherReadyForApproval` exists only since audit D3; earlier approvals may predate it).
4. Whether any teachers hold assignments referencing renamed or stale classes (`fixStaleAssignedClasses.ts`, `renameClassNaming.ts` exist; not read).
5. **RESOLVED by owner policy (recorded for traceability):** a `teacher_class_subjects` row with non-NULL `created_by` is an explicit administrator-created grant and is backfilled as an approved subject-teacher assignment, subject to account state, whether `assigned_class` is NULL or set; a grant in the teacher's own anchor class is subsumed by the class-teacher role; a grant in a different class gets its own exact class-and-subject assignment. Settled interpretation: "the teacher's approved class-teacher assignment" means the class-teacher row derived from `assigned_class` (the anchor class). A class-teacher row for an additional class in `assigned_class_names` is `review_required`, so it is not an approved class-teacher assignment and does not subsume a grant.
6. **ASSUMED / TO VERIFY:** how many explicit grants exist for teachers with `assigned_class` set, and whether messaging or announcements relied on them. Old score authorisation ignored such grants for class teachers, so honouring them is a deliberate behaviour change (see the accepted trade-offs).

**Accepted trade-offs (decision 1, the `LEGACY_UNVERIFIED_GRANT` rule and the explicit-grant policy):**

1. After the new code ships, a teacher who acts in additional classes through `assigned_class_names`, or whose subject grants have a NULL `created_by`, loses that access until an administrator resolves the corresponding `review_required` rows. This includes explicit grants whose creator account was deleted, and NULL-`created_by` grants held by class teachers. For subject teachers whose grants are all NULL-`created_by` this can mean losing all subject score access, which may be a larger impact than the additional-class case. The migration should ship before the code (old code keeps using the legacy fields in the meantime); the review list must ship in the same release as the code; administrators must be told in advance and given the pre-release report.
2. Explicit grants (non-NULL `created_by`) are honoured for class teachers too. A class teacher with an explicit grant in a class other than their anchor class gains subject-only authority there, which old score authorisation refused. This is the intended fix for the "too narrow" defect, a deliberate widening limited to the exact class and subject, and administrators should be told.
3. For an additional class that also carries an explicit grant, the teacher temporarily has subject-only authority instead of all-subject authority until the additional-class row is resolved.

---

## 7. Migration and rollback risks

1. **Migration number.** `0026_*` is free on `origin/master` (still `acc89719e`; highest existing is `0025_nerdc_staged_curriculum_packages.sql`) and on every remote branch checked at the time of writing. VERIFIED at checkpoint time; **must be re-checked** immediately before implementation and again before merge.
2. **Migration safety.** Additive only: new table, indexes, additive unique constraints. The backfill inserts rows and modifies no existing row. Not to be run against production in this task; the migration runner takes a per-migration advisory lock and records checksums (`backend/migrations/README.md`).
3. **`schema.sql`.** The README requires `backend/schema.sql` to stay in sync for fresh installs.
4. **Rollback.** Additive, so rollback of the schema is `DROP TABLE teacher_assignments` plus dropping the added constraints, documented in the migration header. Behavioural rollback is the real risk: because legacy fields are no longer written (decision 2), rolling the application code back after administrators have used the new table makes old code read stale legacy data. Mitigation: ship migration first, code second; keep a pre-release snapshot of legacy fields; document that assignments made after release must be re-entered if code is rolled back.
5. **No dual-write consequence.** Since legacy fields stop granting anything, administrators editing assignments through the new screens do not update `assigned_class` or `teacher_subjects`. Any consumer still reading those fields (old mobile builds for display, reports, scripts) will show stale data. Search for non-route consumers (for example `backend/src/db/*.ts` maintenance scripts that reference the legacy fields) before release.
6. **Mixed-version mobile.** See section 3.
7. **Marks and the overwrite rule.** The rule that a subject teacher may not overwrite a class teacher's or admin's mark derives the author's role from current assignments. If a class-teacher assignment later changes, historical marks may become overwritable. Needs a design decision during implementation (ASSUMED risk).
8. **T-002 coordination.** DEF-002 proposes `0026` and the same composite constraints. T-002 must take the next number and reuse (not duplicate) the constraints.
9. **Testing constraint.** No local PostgreSQL in the audit environment; DB-backed tests must run in CI. This is a delivery risk for the "run the tests" requirement.
10. **Concurrency.** Hydration reads assignments on every request, so approval or revocation takes effect immediately; the migration must not leave a window where rows exist but old code still reads legacy fields (ship order above).

---

## 8. The four approved design decisions (APPROVED; not implemented)

**Approval status: the owner approved all four decisions on 2026-12-02.** They are now settled implementation constraints. Approval does not authorise production migration execution, deployment, or merge.

1. **Ambiguous `assigned_class` plus `assigned_class_names`.** Do not automatically grant approved class-teacher access to additional classes. Place ambiguous additional-class assignments in the `review_required` status, preserve the original data, and let an administrator decide. *Approval: approved by owner on 2026-12-02.*
2. **Dual-write.** Do not write new assignments into the legacy authorisation fields. Legacy fields must not continue to grant permissions. Compatibility and rollback implications are recorded in sections 3 and 7. *Approval: approved by owner on 2026-12-02.*
3. **One class teacher per class.** Introduce no database uniqueness constraint until school policy is explicitly confirmed. Enforce validation in the application without silently rejecting existing records. *Approval: approved by owner on 2026-12-02.*
4. **Migration number.** Use `0026` for T-003, subject to re-checking availability on the then-current `master`. T-002 uses the next available number. *Approval: approved by owner on 2026-12-02.*

Settled backfill rules (owner policy, recorded here for completeness; these are not among the four decisions awaiting approval):

- Every `teacher_class_subjects` row with `created_by IS NULL`, for any teacher whether or not `assigned_class` is set, is backfilled as `review_required` with `review_note='LEGACY_UNVERIFIED_GRANT'`, not `approved`, because its origin cannot be verified.
- Every row with `created_by IS NOT NULL` is an explicit administrator grant: it is backfilled as an approved subject-teacher assignment limited to that class and subject, subject to account state, for any teacher; if its class is the teacher's anchor class it creates no duplicate row, because the class-teacher role takes precedence, and its reference is preserved in the class-teacher row's `legacy_ref`.
- Legacy records are never modified. See sections 6 and 6.1.

---

## 9. Regression defects the implementation must cover (from the audit)

Each is a defect or gap to be reproduced by a failing test before it is fixed:

1. Score write: class-teacher authority extends to every class in `assigned_class_names`.
2. A teacher with `assigned_class` cannot hold subject-only grants in another class (scores write, list, overview, report).
3. Attendance read/write in `assigned_class_names` classes.
4. Remarks, class records, weekly-effort writes, student edit and delete in `assigned_class_names` classes (via `checkTeacherStudentScope`).
5. Student creation, promote, retain and remove decisions in `assigned_class_names` classes.
6. `PUT /academic/terms/:id` (`next_term_begins`) in `assigned_class_names` classes.
7. Messaging: parent contacts across `assigned_class_names` classes.
8. Weekly-effort and school-event under-privilege for multi-class class teachers.
9. Dead teacher branches in learning and question bank must remain unreachable.
10. Legacy `assigned_class` values alone must grant nothing after migration; rows in `pending`, `review_required`, `rejected` and `inactive` status grant nothing; `LEGACY_ADDITIONAL_CLASS` and `LEGACY_UNVERIFIED_GRANT` rows grant nothing until approved by an administrator; cross-school access refused; admin and parent permissions unchanged.


### 9.1 Backfill and migration tests required by this checkpoint (PROPOSED)

Each runs against the migration and backfill as well as the resulting authorisation:

11. **Class teacher with an explicit grant in another class.** Teacher with `assigned_class` set and a `created_by IS NOT NULL` grant for (class B, subject S), B not the anchor and not in `assigned_class_names`: backfilled as an approved `subject_teacher` row for exactly (B, S); the teacher can enter scores only for S in B; no all-subject authority in B; no class-teacher functions in B (attendance, remarks, roster decisions, student creation, parent contacts); no access to other subjects or classes.
12. **Class teacher with an explicit grant in their own class.** Grant for (anchor class, subject S): no `subject_teacher` row is created for the anchor class; exactly one assignment exists for that class and role set; the class-teacher row's `legacy_ref.subsumed_grants` references the legacy grant; authority in the class is the class-teacher authority and nothing more; the legacy row is unchanged.
13. **Additional class with an explicit grant.** Class in `assigned_class_names` with an explicit grant: the class-teacher row is `review_required`, the grant gets its own approved `subject_teacher` row, so the teacher has subject-only authority there; after an administrator approves the class-teacher row, all-subject authority applies; if it is rejected, subject-only authority remains.
14. **Pending and inactive accounts with explicit grants.** Rows are `pending` or `inactive` (including the subsumed same-class case, which follows the anchor row), never `approved`; the teacher has no access through them; a `pending` row becomes `approved` only inside the administrator's account-approval action.
15. **NULL `created_by` grants.** For a subject teacher and for a class teacher (including a grant in the class teacher's own anchor class): every such row becomes `review_required` with `review_note='LEGACY_UNVERIFIED_GRANT'` whatever the account state; it grants no access on any endpoint in section 2; it is not subsumed; it stays linked through `legacy_ref`; resolving it (approve, reject, deactivate) records a real `decided_by` and `decided_at`.
16. **Legacy records unchanged.** After the migration and backfill, `users.assigned_class`, `users.assigned_class_names`, `teacher_subjects` and `teacher_class_subjects` are identical to their pre-migration contents, and the migration is idempotent (a second run creates no duplicate rows).
---

## 10. Out of scope for this checkpoint

No application code, migration, workflow, mobile or production configuration was changed. No migration was run. Production was inspected only through Render's read-only Postgres query tool, which wraps each query in a read-only transaction. No production data or Render settings were changed. No merge, deployment or APK build was performed. T-002 request workflows are not included.


---

## 11. Production Read-Only Impact Assessment

### 11.1 Assessment metadata

- **Assessment timestamp (UTC):** 2026-12-02T06:37:43.525Z
- **Environment:** Render production PostgreSQL, database `sts_school_db_2`, resource `sts-school-db-2`, Frankfurt region, PostgreSQL major version 18.
- **Database status at assessment:** available; not suspended.
- **Access method:** Render's `query_render_postgres` tool. Its documented contract runs each SQL statement in a read-only transaction and opens/closes a connection per query. No owner-level `RENDER_POSTGRES_EXTERNAL_URL` credential was used. No GitHub workflow, database role, secret, or Render setting was created or changed.
- **Query discipline:** one SELECT statement per call; no DDL, DML, function with side effects, or transaction state changes were issued.
- **Scope:** teacher accounts, legacy teacher assignment sources, class/subject school consistency, and migration state. No personal identifiers, credentials, PIN hashes, or contact details were retrieved.

### 11.2 Production counts

| Measure | Result |
|---|---:|
| Total user accounts | 2 |
| Teacher accounts | 1 |
| Admin accounts | 1 |
| Teacher accounts in school code `primary` | 1 |
| Teachers with `assigned_class` set to a non-empty value | 0 |
| Teachers with any `assigned_class_names` entries | 0 |
| Teachers pending admin review | 0 |
| Active teachers | 1 |
| Inactive teachers | 0 |
| Teachers with no derivable legacy assignment | 1 |
| `teacher_subjects` rows | 0 |
| `teacher_class_subjects` rows | 0 |
| `teacher_class_subjects` rows with `created_by IS NULL` | 0 |
| `teacher_class_subjects` rows with `created_by IS NOT NULL` | 0 |
| `teacher_assignments` table currently present | No |
| Legacy-derived rows that would become `approved` | 0 |
| Legacy-derived rows that would become `pending` | 0 |
| Legacy-derived rows that would become `inactive` | 0 |
| Legacy-derived rows that would become `review_required` | 0 |
| Total `teacher_assignments` rows the current backfill would create | 0 |

The one teacher account is active, is not pending admin review, belongs to school code `primary`, has no anchor class, has an empty additional-class array, and has no rows in either legacy subject-assignment table. No teacher identity or personal details are reproduced here.

### 11.3 Referential and consistency checks

| Check | Result |
|---|---:|
| Teacher account with missing/unknown school code | 0 |
| Non-empty anchor class not found in the teacher's school | 0 |
| Additional-class entries examined | 0 |
| Additional-class entries not found in the teacher's school | 0 |
| Duplicate anchor class-teacher claims | 0 |
| Duplicate `teacher_class_subjects` keys | 0 |
| `teacher_class_subjects` rows without a teacher account | 0 |
| `teacher_class_subjects` class-school mismatches | 0 |
| `teacher_class_subjects` subject-school mismatches | 0 |
| `teacher_subjects` rows without a teacher account | 0 |
| `teacher_subjects` subject-school mismatches | 0 |
| Combined teacher/class/subject school mismatches in class-subject grants | 0 |

The zero-row assignment tables mean there are no current legacy grant rows to classify as explicit or unverified. The duplicate-key check also returned zero; the existing primary key on `teacher_class_subjects` constrains duplicate (user, class, subject) keys.

### 11.4 Query and classification rules

The assessment used read-only SELECTs against PostgreSQL catalog and application tables. The principal query shapes and rules were:

1. **Account totals:** `users` grouped by `role`; teacher status grouped by `pending_admin_review` and `is_active`; school breakdown grouped by `school_code`.
2. **Anchor-class detection:** count teachers where `assigned_class IS NOT NULL AND btrim(assigned_class) <> ''`; validate each non-empty value against `classes.name` with the same `school_code`.
3. **Additional classes:** unnest `COALESCE(assigned_class_names, ARRAY[]::text[])`; count entries and validate each against a class in the same school.
4. **Explicit/unverified grants:** group `teacher_class_subjects` by `created_by IS NULL`; apply the approved policy: NULL creator becomes `review_required/LEGACY_UNVERIFIED_GRANT`; non-NULL creator becomes an exact class/subject subject-teacher assignment, subject to account state, except an anchor-class grant is subsumed by the anchor class-teacher row.
5. **Legacy subject catalogue:** count `teacher_subjects` independently; these rows alone do not create an approved assignment under the settled rules.
6. **Orphan and tenant checks:** LEFT JOIN grant rows to teacher accounts; join grants to `classes` and `subjects`; compare each related `school_code` with the teacher's school using `IS DISTINCT FROM`.
7. **Duplicate checks:** group by the natural legacy assignment keys and count groups with `COUNT(*) > 1`; separately group anchor-class claims by school and class.
8. **Migration state:** inspect `schema_migrations`, check `to_regclass('public.teacher_assignments')`, and compare the applied migration versions with the repository migration directory.

The production migration ledger reports `0025` as the highest applied migration, with `0025` present once and `0026` absent. The current `master` migration directory contains migrations through `0025_nerdc_staged_curriculum_packages.sql` and no `0026_*` file. Thus `0026` remains available at this checkpoint, but must be rechecked immediately before implementation and before merge.

### 11.5 Unresolved or unsafe mappings

- **One active teacher has no legacy assignment data.** The approved backfill rules therefore create no assignment for this account. The migration must not invent a class or subject. Before implementation is considered complete, the team should decide how the application and administrator review UI represent an active teacher account with zero assignments; this is not a backfill ambiguity and should not be solved by fabricating a row.
- No additional-class entries, anchor-class values, or legacy subject-grant rows were present to test the ambiguous mapping cases against production data.
- No orphaned or cross-school grant records were found.
- The assessment is a point-in-time snapshot. New teacher registrations or administrator assignment changes after this timestamp can change the counts; rerun the read-only checks immediately before migration implementation and again before any production rollout.

### 11.6 Recommendation

**The observed production data shape is clean and the migration backfill is currently low-volume (zero rows).** There are no existing teacher assignments to translate, no ambiguous legacy grants, and no cross-school or orphaned grant records in the inspected tables.

The migration design can proceed to implementation planning, with two safeguards:

1. Do not fabricate an assignment for the one active teacher with no legacy assignment; ensure the application safely represents an account with no approved assignments.
2. Re-run the read-only assessment immediately before implementation/rollout, because this snapshot may become stale.

This assessment does **not** authorise migration execution, production writes, merge, deployment, or APK build. Those require separate approval.
