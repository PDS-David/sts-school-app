# Database migrations

## Commands

Run from the repository root:

- `npm run db:migrate --workspace backend` — apply pending numbered migrations (default mode is `--all`).
- `npm run db:migrate:fresh --workspace backend` — apply the complete `backend/schema.sql` for a clean installation and stamp the immutable `0001_baseline.sql` marker.
- `npm run db:migrate:status --workspace backend` — show applied/pending versions without writing to the database.

## Rules

1. Add new schema changes as a new file under `backend/migrations/`, named `NNNN_short_description.sql`.
2. Never edit a migration after it has been applied. The runner records SHA-256 checksums and aborts if an applied file is renamed, removed or modified.
3. Each migration runs in its own transaction while holding a PostgreSQL advisory lock. A failed migration is rolled back and is not recorded as applied.
4. Keep `backend/schema.sql` as the complete fresh-install schema. When a new migration is added, keep the fresh-install schema in sync.
5. `0001_baseline.sql` is an immutable marker only; do not put later schema changes in it.
6. Physical report-roster membership is tracked separately from `students` online identity in `0005_report_roster_memberships.sql`; roster changes must not mutate `students.class_name`, `students.user_id`, scores, attendance or parent links.
7. `0006_require_explicit_report_roster_enrolment.sql` deactivates the provisional 0005 backfill. An online student is not a report-roster member unless explicitly reconciled and imported from the physical-class source roster.
8. The runner refuses to stamp an existing application database that has no migration baseline. Do not use `--fresh` on an existing production database as a shortcut. Existing databases require the owner-approved OPS-05 schema-drift review before explicit baseline adoption.
9. `0007_curriculum_generated_lessons.sql` stores validated AI teaching lessons and practice separately from topic completion and formal assessments; keep `backend/schema.sql` in sync and never place practice answer keys in the formal assessment bank.
10. `0008_learning_access_settings.sql` adds one global-admin-controlled access policy row. Defaults preserve free launch; it is not school-scoped. Existing databases must apply it through the normal reviewed migration process before the admin screen can change policy. Environment variables remain emergency overrides.
11. `0009_student_curriculum_lesson_progress.sql` stores SS1/SS2/SS3 package-lesson completion by student and stable lesson key. It is separate from numeric canonical topic completion and physical-class reporting.
12. `0022_report_roster_progression_decisions.sql` adds `report_roster_progression_decisions`, the auditable record of promotion, retention and removal decisions. It is structure and database safeguards only: it does not backfill from `report_roster_membership_events` and does not touch students, scores, attendance, remarks, roster tables or online accounts. A partial unique index allows at most one `active` decision per student per academic year. Decision content is immutable; the only UPDATE allowed is the one-way `active` -> `superseded`/`reversed` transition, which requires an administrator and a written reason. Superseding inserts a replacement row that points back through `supersedes_decision_id`. DELETE and TRUNCATE are rejected. Historical reconciliation of earlier promotions/retentions is a separate, explicitly reviewed step (`source = 'historical_reconciliation'`, `roster_event_id`).
13. `0025_nerdc_staged_curriculum_packages.sql` stages fingerprint-pinned NERDC packages and per-topic source material separately from legacy `topics.source_reference`. Staged packages are not student-visible; activation links canonical topic rows and is a separate, explicit operation.
14. `0027_scores_null_not_zero.sql` removes the `DEFAULT 0` from `scores.ca1`, `scores.ca2` and `scores.exam` so an unentered component is NULL and a zero is always deliberate. The generated `total` is NULL until all three components exist, which keeps unentered marks out of grades, positions and averages. It does not rewrite existing rows (a stored 0 cannot be distinguished from an entered 0); legacy clean-up is a separate reviewed step. `baseline/0001_contract.json` intentionally still describes the original baseline (defaults present) because it verifies an existing database before any numbered migration runs.
15. `0028_teacher_self_registration_assignments.sql` permits the `self_registration` provenance for teacher assignments while retaining administrator and legacy-backfill provenance. Fresh-install `backend/schema.sql` must keep the same constraint.
16. `0029_attendance_versions_and_idempotency.sql` adds a server-enforced revision to each attendance row (existing rows begin at version 1; a missing row is version 0 to clients) and a durable actor-scoped idempotency ledger. Single and bulk writes require an expected version and idempotency key; stale revisions and key/payload reuse are distinct HTTP 409 conditions. The migration is additive and does not rewrite existing attendance values.
17. `0033_teacher_class_subject_management.sql` adds class-scoped active/inactive subject overrides. Class teachers may add or deactivate subjects only in their approved classes; deactivation preserves subjects and historical marks. It also adds Business Studies and History to JSS 1–3 in the secondary class catalogue without inventing NERDC lesson packages.
7. `--status` is read-only. It does not create the ledger or alter schema.

## New database setup

Use the existing clean-install/bootstrap procedure, or run the explicit `--fresh` command against an empty database. After the baseline is stamped, the default `db:migrate` command applies all subsequent numbered migrations.

## Existing database adoption

Do not infer that an existing database matches the baseline. Capture the schema-drift evidence required by OPS-05 and obtain owner approval before inserting a baseline row. The normal `--all` command intentionally refuses an untracked existing application schema.

18. `0034_admin_owned_teacher_report_deadlines.sql` adds one administrator-managed due date per school and term. The admin reporting schedule lists every approved teacher/class allocation, including missing and returned submissions. No Principal approval, acknowledgement or schedule action is required. Fresh-install `backend/schema.sql` stays in sync.

- `0037_seed_jss1_social_and_citizenship_studies.sql` — adds the NERDC JSS1 Social and Citizenship Studies subject to the secondary subject catalogue.

- `0038_canonicalize_staged_jss1_crs_package_subject.sql` — aligns an existing staged JSS1 CRS package with the canonical `CRS/IRS` secondary subject; active packages are untouched.
