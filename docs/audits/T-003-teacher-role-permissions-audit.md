# T-003 — Teacher role and class-level permission model: audit checkpoint

- Status: **audit checkpoint, documentation only. No application code, migration, workflow or configuration has been changed.**
- Branch: `fix/T-003-teacher-role-permissions`
- Base: `master` at `acc89719e` (T-001 merge commit `acc89719ed9382df01d52d2b8f42542312e0fba9`)
- Scope boundary: T-002 (assignment-request workflow) is **not** part of T-003 and must not be combined with it.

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
- `teacher_class_subjects` rows have no status column. Migration 0021 backfilled rows as a cross product of `teacher_subjects` × `assigned_class_names` for teachers with `assigned_class IS NULL`, leaving `created_by` NULL. Admin-created rows set `created_by` (`routes/admin.ts` ~L370, ~L593).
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
| `subject_id` | NULL for `class_teacher`; required for `subject_teacher`; composite FK `(subject_id, school_code)`; enforced by a CHECK |
| `status` | `'pending'`, `'approved'`, `'rejected'`, `'inactive'` plus the review-required state described in section 6 |
| `origin` | `'admin'` or `'legacy_backfill'` |
| `decided_by`, `decided_at` | NULL for legacy rows; never invented |
| `review_note` | free text explaining why a legacy row needs review |
| `created_at`, `updated_at` | |

Constraints and indexes:

- Additive `UNIQUE (id, school_code)` on `classes`, `subjects` and `users` to support the composite FKs, created with `IF NOT EXISTS` and constraint names aligned with DEF-002 so T-002 can reuse them without collision.
- Partial unique indexes on active rows only: `(user_id, class_id)` for `class_teacher`; `(user_id, class_id, subject_id)` for `subject_teacher`.
- Indexes on `(user_id, status)`, `(class_id, role, status)` and `(school_code)`.
- **No** database uniqueness on "one class teacher per class" (decision 3).

Authorisation design:

- `requireAuth` loads **only approved rows** into the claims; pending, rejected, inactive and review-required rows grant nothing.
- One helper set (for example `isClassTeacherOf`, `canWriteScore`, `teacherClassNames`) replaces every `!assigned_class` and merged-list check listed in section 2.
- A multi-role teacher receives the union of explicitly approved rows; class-teacher authority never carries to another class; subject authority is never inferred from a class-teacher row.
- Legacy columns and tables are retained in the schema but are **not read for authorisation** after the change (decision 2).

---

## 6. Backfill rules and unresolved ambiguities (PROPOSED)

Production data has **not** been inspected (no production access was used or is permitted). Shapes below are derived from code and migrations only; counts per shape are unknown and must be measured with a read-only query before any release.

| Legacy shape | Proposed backfill |
|---|---|
| `assigned_class` only; account active and not pending | `class_teacher`, `approved`, `origin='legacy_backfill'`, `decided_by`/`decided_at` NULL |
| `assigned_class` plus classes in `assigned_class_names` | The anchor class is backfilled as above. **Each additional class is backfilled in a review-required state and grants nothing** until an administrator decides (decision 1). The original columns are preserved untouched. |
| `assigned_class` NULL; rows in `teacher_class_subjects`; account active and not pending | `subject_teacher` per row. Rows with `created_by` NULL (migration 0021 cross-product) are flagged in `review_note` as inferred, not explicitly chosen. |
| Classes in `assigned_class_names` with no grant row | No access row (they granted no score access today). Listed in a review report. |
| Class name not found in the teacher's school, or cross-school mismatch | No row created; preserved and listed for review |
| Account pending (`pending_admin_review`) | Rows created as `pending` |
| Account inactive (`is_active = false`) | Rows created as `inactive` |
| Duplicate class-teacher claims on one class | Not rejected (decision 3); both preserved and flagged for review |

Unresolved ambiguities (ASSUMED):

1. Whether classes in `assigned_class_names` for a teacher with `assigned_class` mean "also class teacher" or "subject classes". The code treats them as class-teacher authority; DEF-002 and an admin-screen comment say additional classes are intended; the data cannot distinguish the two.
2. Whether `teacher_class_subjects` rows created by migration 0021 reflect real admin intent.
3. Whether existing approved accounts were approved with assignments validated (`assertTeacherReadyForApproval` exists only since audit D3; earlier approvals may predate it).
4. Whether any teachers hold assignments referencing renamed or stale classes (`fixStaleAssignedClasses.ts`, `renameClassNaming.ts` exist; not read).

**Accepted trade-off of decision 1:** a teacher currently acting in additional classes through `assigned_class_names` would lose that access after the migration until an administrator confirms it. This must be communicated to administrators before release, with the review report prepared in advance.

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

## 8. The four outstanding design decisions (PROPOSED for review; not implemented)

1. **Ambiguous `assigned_class` plus `assigned_class_names`.** Do not automatically grant approved class-teacher access to additional classes. Place ambiguous additional-class assignments in a review-required state, preserve the original data, and let an administrator decide.
2. **Dual-write.** Do not write new assignments into the legacy authorisation fields. Legacy fields must not continue to grant permissions. Compatibility and rollback implications are recorded in sections 3 and 7.
3. **One class teacher per class.** Introduce no database uniqueness constraint until school policy is explicitly confirmed. Enforce validation in the application without silently rejecting existing records.
4. **Migration number.** Use `0026` for T-003, subject to re-checking availability on the then-current `master`. T-002 uses the next available number.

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
10. Legacy `assigned_class` values alone must grant nothing after migration; pending, rejected, inactive and review-required rows grant nothing; cross-school access refused; admin and parent permissions unchanged.

---

## 10. Out of scope for this checkpoint

No application code, migration, workflow, mobile or production configuration was changed. No migration was run. No production data or Render settings were accessed. No merge, deployment or APK build was performed. T-002 request workflows are not included.
