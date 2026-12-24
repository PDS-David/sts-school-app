# Controlled reconciliation: published approved curriculum vs master

**Snapshot date:** 24 December 2026  
**Repository:** `PDS-David/sts-school-app`  
**Initial master baseline:** `e06a0af784e615f1b3b1253c8c0a15e04fb3936f`  
**Master at report PR creation:** `c3a6f20591f664a4b171257a6cbc94c5c152ecc4` (includes PR #1294's 12-class subject/topic/progress isolation matrix)  
**Production database:** Render `sts-school-db-2` (read-only snapshot)  
**Purpose:** reconcile the already-published curriculum with repository implementation evidence, then define the remaining secondary delivery work. This report does not change curriculum rows, approval states, production data, migrations or deployment.

## Owner rule — authoritative

The project owner has confirmed: **all content currently published on the app is approved for use.**

Accordingly:
- Existing published content remains approved and must not be hidden, downgraded, replaced or re-imported merely because source provenance registers, newer source bundles, package snapshots or PRs are incomplete.
- This approval statement applies to content already published in the live app. It does not automatically approve new, unpublished additions or proposed source packages.
- Approval, technical completeness and student accessibility are separate questions. The reconciliation below reports technical evidence and delivery gaps without changing the owner-approved status of existing live content.
- Missing metadata is recorded as a technical observation, not as evidence that the content is unapproved or unusable.

## 1. Live production inventory

Read-only queries against the live Render database returned:

| Measure | Live result |
|---|---:|
| Class records | 18 |
| Secondary subject catalogue rows | 28 |
| Secondary term records | 3 |
| Published topic rows, Primary 1–6 | 1,408 |
| Published topic rows, JSS1–JSS3 and SS1–SS3 | 0 |
| Secondary NERDC package rows | 0 |
| Secondary NERDC package-topic rows | 0 |
| Secondary generated lesson cache rows | 0 |
| Secondary displayed topic assets | 0 |
| Secondary persisted lesson-progress rows | 0 |

### Published Primary topics — preserve as approved

| Live class name | Published topics |
|---|---:|
| Primary 1 | 220 |
| Primary 2 | 261 |
| Primary 3 | 226 |
| Primary 4 | 248 |
| Primary 5 | 214 |
| Primary 6 | 239 |
| **Total** | **1,408** |

All 1,408 live topic rows have a non-empty `source_reference` and `source_file`. All have a null normalized `term_id`, while the legacy `term_label` field is populated across three distinct term labels for each Primary class. The current `backend/src/routes/learning.ts` implementation explicitly uses `term_label` as the evergreen filter for ingested curriculum topics; therefore, a null `term_id` is a normalization/association gap to evaluate, not proof that the live term filter is broken.

Other observed metadata facts: zero live topic rows have `description` or `summary`; zero link `generated_assessment_id`; and there are no displayed `topic_assets` for the published topics. These facts identify opportunities for technical enrichment and journey testing. They do not revoke owner approval or, by themselves, prove a student-facing failure.

There are 86 source references shorter than 100 characters. They should be sampled and checked for useful source identity; length alone is not a rejection rule.

### Secondary catalogue exists, but secondary curriculum delivery is absent from the live topic store

The database contains all six secondary class records (stored as `JSS 1`, `JSS 2`, `JSS 3`, `SS 1`, `SS 2`, `SS 3`), 28 secondary subject catalogue rows and all three term rows. However, the production topic, NERDC package, package-topic, generated lesson, topic-asset and lesson-progress counts for those secondary classes are currently zero.

This is a clear live-delivery gap, not an owner-approval finding. The class and subject catalogues alone do not make curriculum topics or learning journeys available.

## 2. Comparison with current master

The initial comparison baseline was `e06a0af784e615f1b3b1253c8c0a15e04fb3936f`. Before this report PR was opened, PR #1294 merged as `c3a6f20591f664a4b171257a6cbc94c5c152ecc4`, adding a PostgreSQL-backed authenticated subject/topic/progress isolation matrix for all 12 class names. This adds useful route/access regression coverage, but does not prove class-specific lesson generation, practice/marking, explanations or complete secondary curriculum availability. The resulting current master contains a substantial incoming curriculum/source pipeline, but incoming source material and package files are not the same as published production topic rows or an authenticated student journey.

### Primary 1–6

- The live 1,408 published Primary topic rows remain the approved production baseline and must be preserved.
- The current master source inventory has class/subject source-coverage work in progress. In particular, source-register gaps for Primary 3 and Primary 5 must not be interpreted as absence or invalidity of the existing live Primary topic rows.
- PR #1289 is a separate Primary 5 exact-source delivery recovery. It records six exact topic/source-text matches and two rejected candidates. Its own evidence describes the six as `CONTENT_PRESENT`, not as a wholesale replacement for the live Primary 5 curriculum. Keep the existing 214 live Primary 5 topics intact.
- PR #1286 also changes shared source extraction/import tooling and several source bundles. It must be reviewed on its exact head and not treated as a new live content import.

### JSS1–JSS3

- Live production has zero secondary topic rows.
- Master source extraction records include JSS1 PHE (18 topics), English Studies (17) and Social and Citizenship Studies (29); the committed generated-source audit documents 7 source documents and 118 topic records overall, including Primary bundles and SS1 Biology. Its staging importer allowlist covers six Primary/JSS bundles (98 topic records), not a complete JSS1–SS3 delivery.
- JSS1 CRS and additional JSS1/JSS2 source work are being carried on PR #1286; the branch includes wrapped-heading corrections, source-material bundles and an incoming JSS1 CRS package. The PR's exact-head validation and official-source retrieval must be checked before integration.
- JSS2 currently has a small source footprint in master plus additional JSS2 English extraction work on PR #1286. Its inventory is not a complete subject-by-subject curriculum.
- JSS3 has an incoming package inventory of 305 topics across 14 subjects (290 instructional, 11 revision, 4 examination-preparation), but the package documentation itself says no database import, migration, deployment or merge occurred. Eight Music RTF candidate rows and ten held entries remain explicit review items. These 305 incoming rows are not live production topics.
- JSS3 is an examination-preparation class in the master implementation register. A complete applicable BECE/JSCE syllabus and authenticated revision/mock/readiness journey are not yet evidenced. Do not activate an examination pathway based solely on a source archive or generic exam guidance.

### SS1–SS3

- Live production has zero secondary topic rows and zero NERDC package rows.
- Master has an SS1 source registry with 61 records across three terms and 21 subject slugs. Eight authored incoming subject packages are described in `docs/curriculum/incoming/ss1/README.md` (Citizenship and Heritage Studies, Digital Technologies, Marketing, Commerce, Financial Accounting, Economics, Food and Nutrition, Biology). Draft package presence is not evidence of production import or full authenticated journeys.
- PR #1285 restores the SS1 Biology authenticated learning and assessment journey for an exact approved package snapshot. Its authenticated PostgreSQL journey is reported as passing, but the PR's dependency security check is red. It overlaps `backend/src/routes/learning.ts`, `backend/package.json`, migration/test startup and SS1 student delivery files; do not edit those concurrently.
- SS1 has five further draft packages (Home Management, Visual Arts, Islamic Studies, CRS and Nigerian History) on closed, unmerged PR branches, plus draft Marketing, Digital Technologies and Citizenship/Heritage work. These drafts need source-page/objective validation and relevant subject/school pathway decisions before any new student delivery. Do not infer school offerings, religion, trade choices or term/week assignments.
- SS2 has source-registry and source-discovery evidence, including an SS2 Visual Arts extraction candidate, but no complete authenticated per-subject student journey is evidenced in the master register.
- SS3 has source-registry rows and a WAEC/NECO discovery manifest, but not a complete fingerprinted, extracted and verified examination syllabus or authenticated exam-preparation journey.

## 3. Concurrent agent work — collision controls

At the time of this snapshot, the following relevant PRs were open (PR #1294 subsequently merged):

| PR | Scope | Collision / handling |
|---|---|---|
| #1285 | SS1 Biology authenticated journey | Touches learning routes, backend package manifest, SS1 delivery, migration and tests. Do not edit overlapping paths while active. |
| #1286 | JSS1/JSS2 source heading and extraction audit, plus shared importer/source bundles | Broad source and importer changes; also touches `learning.ts`. Do not duplicate source corrections or edit overlapping files. |
| #1289 | Primary 5 source-gated delivery | Touches `learning.ts`, backend package manifest, learning-content workflow and Primary 5 delivery code. Preserve its exact-source approach; no bulk import. |
| #1294 | Authenticated student journey matrix for all 12 classes | Merged to master as `c3a6f20591f664a4b171257a6cbc94c5c152ecc4`; exact-head checks passed. It verifies authenticated subject/topic discovery and progress isolation, not complete lesson-generation/practice journeys for every class. |

This reconciliation was conducted read-only against production and master. The report is placed on its own documentation-only branch so it does not change or rebase any active agent branch.

## 4. Controlled reconciliation actions

1. **Protect the live baseline.** Retain all 1,408 published Primary topics and their current visibility/approval. Do not delete, overwrite, downgrade, or bulk re-import them.
2. **Build a deterministic identity crosswalk.** Compare live rows to master source/package records using normalized class, subject, term label, topic title/order and available source identity. Produce matched, unmatched, duplicate-candidate and ambiguous buckets; do not auto-resolve ambiguous matches.
3. **Reconcile term associations safely.** Validate each live `term_label` against the school's three term records and the current learning-route filter. Only propose a normalized `term_id` backfill after confirming exact class/term mapping and proving no route behavior changes. No production backfill is authorized by this report.
4. **Enrich metadata without changing approval.** Identify missing descriptions, summaries, assessments and assets per topic. Add only where grounded and validated; do not treat absent optional fields as grounds to hide a topic.
5. **Verify current journey behavior.** Exercise student subject discovery, topic listing, lesson generation/retrieval, practice, server-side marking, explanations, progress persistence/retrieval, weak-area practice and cross-student/class isolation against disposable PostgreSQL fixtures.
6. **Do not import secondary drafts wholesale.** For each class/subject, reconcile exact official source identity, source pages, outcomes/objectives, topic order, package schema, assets, term/week allocation (only where source-defined), assessment quality and existing legacy equivalents.
7. **Complete secondary delivery in stages.** Prioritize JSS1 and SS1 source-backed subjects with exact evidence; complete JSS2 and SS2 inventories; treat JSS3 and SS3 examination-preparation as a separate syllabus/applicability and mock-readiness workstream.
8. **Preserve owner approval boundaries.** Existing published topics remain approved. Any new package or student-facing addition must be distinguished from the existing live set; do not label already-published material unapproved because a new source register or approval sidecar is incomplete.
9. **Release only after end-to-end proof.** A source archive, fingerprint, package validator, topic count or generic route test alone is insufficient to claim that a secondary subject is delivered. Verify the authenticated student journey for each intended class/subject and confirm the production release decision separately.

## 5. Acceptance evidence still required

- A row-level crosswalk for all 1,408 published Primary topics against master source/package records, with no destructive changes.
- A tested explanation for the live null `term_id` values and confirmation that `term_label` filtering remains correct for all three terms.
- A secondary delivery matrix for JSS1, JSS2, JSS3, SS1, SS2 and SS3, listing every intended subject, exact source, topic/outcome counts, package state, assessment state, term mapping and authenticated journey result.
- Passing exact-head CI for the relevant agent PRs, with overlapping changes integrated in a controlled order.
- Authenticated student journey tests for every intended secondary subject, including marking, explanations, persistence/retrieval and access isolation.
- A clear list of held, unmatched and ambiguous source records; no guessing or silent dropping.
- No production write, migration or deployment until a separate explicit authorization and a reviewed, reversible release plan.

### Exact-head CI status observed during reconciliation\n\n- PR #1294: checks passed on its head and it was merged to master as noted above.\n- PR #1289: its Primary 5 source-delivery, archive-provenance and build checks passed; its backend production dependency-security check failed.\n- PR #1285: its authenticated Biology journey and most functional checks passed; its backend production dependency-security check failed.\n- PR #1286: its latest check set was still running and already had multiple failed jobs (including integrity, source-audit and several package/database regression jobs). Do not treat it as validated or integrate it until the failures are diagnosed and the exact head is green.\n\nThese statuses are snapshots, not substitutes for refreshing checks immediately before any merge.\n\n## 6. Snapshot limitations

This is a point-in-time reconciliation, not a claim that all secondary source packages or all 12 class journeys are complete. GitHub PRs and CI can change after this snapshot. Production counts are exact for the read-only queries described above; source-register counts are repository evidence and must not be conflated with live database counts. The production deployment was not changed or triggered.
