# Production student curriculum snapshot — 30 November 2026

**Database:** Render `sts-school-db-2` (`sts_school_db_2`, PostgreSQL 18, Frankfurt)  
**Workspace:** My Workspace  
**Method:** read-only SQL queries through Render's read-only transaction wrapper; no production writes or generation requests were made.  
**Purpose:** distinguish stored topic coverage from learner-ready lesson delivery.

## 1. Live topic records

The live `classes` table contains the expected Primary 1–6, JSS 1–3 and SS 1–3 class rows (plus Early Years classes). The live `topics` table currently contains only the following six classes:

| Class | Topic rows | Subjects represented | Terms represented |
|---|---:|---:|---:|
| Primary 1 | 220 | 11 | 3 |
| Primary 2 | 261 | 11 | 3 |
| Primary 3 | 226 | 10 | 3 |
| Primary 4 | 248 | 11 | 3 |
| Primary 5 | 214 | 10 | 3 |
| Primary 6 | 239 | 10 | 3 |
| **Primary total** | **1,408** | — | — |

**JSS 1, JSS 2, JSS 3, SS 1, SS 2 and SS 3 each have zero live topic rows.** This is a production fact, not a source-inventory estimate. Their original archives, extracted topic candidates and package/validation PRs have since been committed to `master`, but none of those GitHub merges created production topic records.

The Primary subject counts above are historical database labels, not proof of compliance with the revised NERDC offering. NERDC's approved Primary 1–3 offering is 9 required subjects plus optional Arabic; Primary 4–6 is 11 required subjects plus optional French and Arabic. The current database counts (10 or 11 labels per class) cannot be compared directly until legacy subjects, language choice and religion choice are reconciled. The full revised P1–P6 grade-specific topic/outcome corpus is not yet retrieved and hash-verified.

## 2. Primary source fields and lesson readiness

For the 1,408 live Primary topic rows:

- All 1,408 have a non-empty `source_reference`.
- All 1,408 have a non-empty `source_file`.
- 1,269 have `source_reference` length of at least 300 characters.
- 86 have `source_reference` shorter than 100 characters and need particular review.
- The remaining 53 have source references between 100 and 299 characters.
- Zero have a populated `description`.
- Zero have a populated `summary`.
- Zero have a linked `generated_assessment_id`.
- Zero currently have a displayed `topic_assets` record.
- The `curriculum_generated_lessons` cache currently has zero rows.

A populated source reference is not a verified lesson. The 1,408 rows still require source-to-topic reconciliation, quality review and an actual successful student lesson-generation check. The 86 short source references are a triage list, not automatically 86 failed topics. The exact length distribution is:

| Class | Under 30 chars | 30–49 chars | 50–99 chars | 100–299 chars | 300+ chars |
|---|---:|---:|---:|---:|---:|
| Primary 1 | 3 | 3 | 2 | 6 | 206 |
| Primary 2 | 8 | 4 | 3 | 2 | 244 |
| Primary 3 | 2 | 0 | 0 | 1 | 223 |
| Primary 4 | 3 | 8 | 11 | 14 | 212 |
| Primary 5 | 1 | 1 | 8 | 3 | 201 |
| Primary 6 | 6 | 11 | 12 | 27 | 183 |
| **Total** | **23** | **27** | **36** | **53** | **1,269** |

## 3. Existing student lesson-generation path

Repository review confirms the mobile student topic screen calls `POST /learning/topics/:id/lesson`, then records completion separately through `POST /learning/topics/:id/progress`.

The lesson endpoint:
- requires a student account and matching school/class;
- applies term/sequence checks where configured;
- applies subject-specific delivery corrections and withholds content where source review is incomplete;
- removes teacher-only marking guides and attribution sections from source grounding;
- passes the topic title, class, subject, term, objectives and approved source material to the curriculum lesson generator;
- validates generated output for a title, introduction, at least two teaching sections, a summary and at least five structured practice questions with validated options, correct keys and explanations;
- caches a valid lesson using a context fingerprint, when the cache table is available.

The current route is therefore designed to generate lessons on demand from stored topic source material. Empty summaries and a zero-row cache do **not** prove the route is broken; they mean no cached generation has yet been recorded. We deliberately did not trigger a paid AI generation request against production during this read-only audit.

The repository has automated tests for the student route separation, generator schema validation, cache invalidation, student-only access, and the SS2/SS3 fail-closed package routes. These are code-level tests, not a live end-to-end production generation test.

## 4. Production learning access policy

The live `learning_access_settings` row currently reports:

- `free_launch_mode = true`
- `term_pin_enforced = false`
- `curriculum_sequence_enforced = false`

Thus term PIN and sequential-topic restrictions are not currently enforced in production. This is consistent with the free-launch policy; it does not compensate for missing topic rows or incomplete lesson content.

## 5. Release consequences

1. **Primary 1–6:** a substantial source-backed topic baseline exists, but 28 historical subject/term cells in the archive crosswalk have no retained source or baseline rows, four cells remain held for cross-class duplicate decisions, and content quality / live lesson generation remains unverified. The 198-cell crosswalk is historical evidence, not the revised NERDC denominator. The partial P1/P4 NERDC registers do not certify all six classes. Primary is not yet certified ready.
2. **JSS 1–3:** no production topic rows exist. Original source archives and JSS1/JSS2/JSS3 import-preparation evidence are now committed to `master`; they remain unimported. JSS1's revised NERDC offering and entry-cycle transition constraints are documented separately. Legacy topic candidates must be reconciled against the curriculum applicable to each cohort before import.
3. **SS 1–3:** no production topic rows exist. SS1 read-only audit candidates and SS2/SS3 source packages are committed to `master` but remain separate from production. SS2/SS3 package registry and delivery coverage remain incomplete. SS3 must remain exam-preparation only.
4. The student release must continue to target all 12 classes and all applicable subjects. This snapshot does not authorize a partial release or any production import.

## 6. Database operational note

At the time of this read, the Render database reports expiry at **2026-12-12 01:30:29 UTC**, Free plan, Frankfurt, PostgreSQL 18, no high availability/read replicas, and IP allowlist `0.0.0.0/0`. These are operational facts to address separately from curriculum ingestion. No networking, plan, expiry or database setting was changed in this audit.
