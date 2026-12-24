# STS Master Curriculum Completion Programme — Execution Checkpoint

**Checkpoint date:** 2026-12-23  
**Repository:** `PDS-David/sts-school-app`  
**Base:** `master` at `cc43b21024bf49d4ee31d735d602b5ea6caa069f`  
**Working branch:** `curriculum/master-completion-programme-20261223`  
**Programme owner:** Lead Curriculum Completion Agent

## Purpose and acceptance boundary

This programme coordinates verified curriculum coverage and student-facing AI learning or terminal examination preparation for Primary 1–6, JSS 1–3 and SS 1–3.

A source file, package row, registry entry, open pull request or mocked test is not sufficient to claim completion. Subject completion requires verified scope and provenance, an approved/deliverable package, student-facing access, generation and assessment evidence, progress persistence and applicable authorization checks. Terminal classes require examination-specific evidence and workflows instead of ordinary new-topic teaching assumptions.

## Verified repository baseline

- `master` head at checkpoint: `cc43b21024bf49d4ee31d735d602b5ea6caa069f`.
- Shared AI lesson generation exists at `backend/src/services/curriculumLessonGenerator.ts`. It accepts class, subject, term, topic, objectives, optional source material and an instruction/exam-preparation mode; its schema currently requires multiple-choice practice questions.
- Primary/JSS student learning routes are registered in `backend/src/routes/learning.ts`; the route imports dedicated Primary 4, JSS3 and SS1 delivery correction paths.
- Primary 4 has a source manifest at `backend/src/db/primary4/sourceManifest.json`. Its declared legacy/DB-export subject set is not equivalent to the revised Primary 4 NERDC offering set; these must be reconciled, not conflated.
- SS1 has a package loader, source registry and student-delivery module under `backend/src/db/ss1/`.
- SS2/SS3 have a shared package loader and student-delivery module under `backend/src/db/ss23/`. The loader distinguishes SS2 instructional packages from SS3 examination-preparation packages and currently registers a limited subject set; this is a concrete coverage checkpoint, not proof of full subject availability.
- The inherited `STUDENT_CURRICULUM_INVENTORY_MASTER.md` contains a 19 December baseline and later Primary 5/JSS1 intake notes. Its older class coverage statements must be refreshed against current master and current branches before reuse.
- The Primary 4 owner-uploaded archive `P4.zip` was inspected in the current conversation: 16 PDFs, matching the 16 Primary 4 entries (including language and religious choice alternatives) in the Primary 1–6 NERDC offerings register. This establishes source-archive presence only; topic extraction, approval and student delivery remain separate gates.

## Existing curriculum work — preserve and reconcile

The following open draft PRs were observed at this checkpoint. Do not overwrite their branches or duplicate their scope:

| PR | Workstream | Branch | Head at checkpoint | Required treatment |
|---|---|---|---|---|
| [#1263](https://github.com/PDS-David/sts-school-app/pull/1263) | JSS1 revised NERDC topic evidence and assessment | `curriculum/jss1-evidence-and-assessment-20261223` | `34a0798b26f41dc9772c36d7b4bb400ffdd69591` | Review evidence semantics, topic coverage, test results and approval gates |
| [#1261](https://github.com/PDS-David/sts-school-app/pull/1261) | SS1 Islamic Studies, CRS and Nigerian History | `curriculum/ss1-islamic-crs-history-completion-20261223` | `b0398280275c5423ba7f7be773468bea6d3a77ff` | Preserve source-backed drafts; verify visual/source and school-offering gates |
| [#1258](https://github.com/PDS-David/sts-school-app/pull/1258) | SS1 Home Management | `curriculum/ss1-home-management-completion-20261223` | `32fabc2ef190672ed5d8c59014a5f3c473b859ef` | Preserve recovered source and drafts; verify applicability and remaining review |
| [#1253](https://github.com/PDS-David/sts-school-app/pull/1253) | JSS2 source recovery and draft packages | `curriculum/agent1-completion-20261223` | `0da0b2d3037b4d765e5f3ce59448a5acbffd9750` | Reconcile with #1235; do not duplicate importer or package changes |
| [#1235](https://github.com/PDS-David/sts-school-app/pull/1235) | JSS2 integration and source verification | `curriculum/jss2-complete-integration-20261222` | `2eebfaa8077176faaff789e02830b70aaa0f9010` | Inspect against #1253 and retain strongest verified implementation |

Other open PRs #1270, #1272 and #1273 are security/attendance work and are outside this programme.

## Workstream boundaries

| Workstream | Scope | Shared-file policy |
|---|---|---|
| P1–P5 | Ordinary instructional curriculum and student delivery | Class/subject source packages on isolated branches; lead owns shared registries/loaders |
| P6 | Terminal examination preparation and verified transition exam mapping | Separate exam-prep package namespace; no unverified format claims |
| JSS1–JSS2 | Ordinary instructional curriculum | Reconcile #1263, #1253 and #1235 before adding overlapping packages |
| JSS3 | BECE and verified junior transition examination preparation | Preserve existing JSS3 delivery and correction paths; lead owns shared routes |
| SS1–SS2 | Ordinary instructional curriculum | Reconcile existing SS1 and SS2 branches/PRs before additions |
| SS3 | WAEC/NECO/UTME only where explicitly supported and verified | Preserve existing SS3 package schema and exam-prep delivery mode |
| Shared integration | Provenance schema, registry/loader, AI context, assessment and progress | Lead ownership; no parallel edits |
| Independent QA | Reproduce source/package/API/test evidence and challenge completion claims | Must not rely solely on workstream self-reports |

No separate sub-agent execution environment is available in this session. Work is therefore coordinated through isolated Git branches and explicit file ownership; no agent is represented as assigned or active unless verified.

## Initial programme status

This is an execution checkpoint, not a completion claim. The twelve classes remain open for a fresh subject-by-subject reconciliation. Existing packages and routes are evidence of implementation components only; they do not establish full subject coverage or successful student journeys.

| Class | Required mode | Initial programme status | Next verification |
|---|---|---|---|
| Primary 1 | Instructional | PARTIAL — inherited source inventory exists; delivery gates require refresh | Reconcile revised offering, source bundles, packages, API and progress |
| Primary 2 | Instructional | PARTIAL — inherited source inventory records source gaps | Refresh source availability and legacy fallback per subject |
| Primary 3 | Instructional | NOT VERIFIED | Establish complete offering, source and runtime inventory |
| Primary 4 | Instructional | PARTIAL — 16-PDF source archive received; older runtime manifest is a different scope | Extract/reconcile all topics, resolve subject identity and validate student delivery |
| Primary 5 | Instructional | PARTIAL — inherited language intake and integration branches exist | Reconcile current branch/package state and complete all offerings |
| Primary 6 | Examination preparation | NOT VERIFIED | Verify Common Entrance/transition offerings and examination-specific coverage |
| JSS 1 | Instructional | PARTIAL — four revised subject packages and #1263 evidence work exist | Verify all approved subjects and complete student journey |
| JSS 2 | Instructional | PARTIAL — active source/integration PRs exist | Reconcile #1235/#1253 and remaining approved offerings |
| JSS 3 | Examination preparation | PARTIAL — dedicated delivery infrastructure and source branches exist | Verify BECE syllabus, all subjects, practice and mock workflow |
| SS 1 | Instructional | PARTIAL — SS1 Biology exact runtime snapshot is owner-approved for student delivery; authenticated journey not yet demonstrated; other subjects retain their own gates | Execute Biology student journey and continue subject-by-subject offering/source/delivery reconciliation |
| SS 2 | Instructional | PARTIAL — SS23 package infrastructure and source registry exist | Establish complete offering and per-subject topic/delivery coverage |
| SS 3 | Examination preparation | PARTIAL — SS23 exam-prep delivery exists for a limited subject set | Verify supported exam types and complete subject/syllabus mapping |

## Evidence and status rules

Use these statuses at the subject/topic level:

- `COMPLETE`: every applicable acceptance gate has reproducible evidence.
- `PARTIAL`: useful verified work exists, but one or more gates remain.
- `BLOCKED`: a genuine external/technical dependency prevents the next required step; record the fallback considered.
- `NOT STARTED`: no verified implementation or source evidence has been found.

Do not infer term allocation when the source does not specify it. Do not invent subject offerings, exam specifications, question provenance or rights. Keep source availability, extraction, package validation, approval, API access, AI generation, assessment and progress as separate fields.

## Immediate next actions

1. Refresh the Primary 1–6 subject offerings and all twelve class source inventories against the current master tree and current active branches.
2. Inspect the full diffs and workflow evidence for existing curriculum PRs before any overlapping changes.
3. Build a class/subject/topic matrix that distinguishes current revised NERDC, legacy NERDC, school-approved and supplementary sources.
4. Verify actual student-facing package enumeration and AI context propagation; identify the smallest shared integration changes.
5. Add subject-specific API and persistence tests using disposable test databases, not production.
6. Integrate workstream branches only after their package, provenance and delivery gates pass.

## Safety and deployment boundary

No production database writes, migrations, environment changes, deployment, PR merge or release operation is authorized by this checkpoint.


## Branch freshness and conflict scan (2026-12-23)

Comparisons were run against the current `master` checkpoint. These are branch-divergence facts, not merge recommendations:

| Existing branch | Ahead of master | Behind master | Finding |
|---|---:|---:|---|
| `integration/p4-p5-curriculum-20261222` | 0 | 53 | Behind only; not a safe integration base |
| `work/primary4-primary5-curriculum-gap-closure-20261222` | 46 | 50 | Diverged; substantial Primary source/import work, requires careful rebase/cherry-pick review |
| `curriculum/primary1-6-completion` | 25 | 755 | Very stale; inspect useful artifacts, do not merge wholesale |
| `curriculum/early-years-primary1-3-completion` | 0 | 3,845 | Very stale; not an integration base |
| `curriculum/ss3-exam-preparation-completion` | 1 | 763 | Contains a small SS3 exam register and test; very stale |
| `curriculum/jss3-sources-r4t8` | 1 | 792 | Contains JSS3 source archives/manifest; very stale |
| `curriculum/ss1-ss2-revised-completion` | 14 | 755 | Very stale; inspect evidence selectively |
| `curriculum/ss2-nerdc-source-intake-20261222` | 340 | 45 | Large active SS2 source/evidence branch; preserve and inspect before integration |

### Confirmed overlap requiring coordination

- JSS2 PRs #1235 and #1253 both change `backend/src/db/ingestTopics.ts` and `backend/src/db/jss2CurriculumResolutions.ts`. They must be reconciled as one integration stream; do not merge independently or overwrite either branch.
- SS1 PRs #1258 and #1261 both touch `docs/curriculum/incoming/ss1/SUBJECT_DISPOSITION_AND_WORK_QUEUE.md`. Resolve this shared-document conflict during integration while preserving both subject work packages.
- JSS1 PR #1263 is mostly isolated under `docs/curriculum/incoming/jss1/` and its test/workflow additions; its source evidence and approval semantics still require review.
- The Primary 4/5 work branch is 46 commits ahead and 50 behind. It is a likely source of useful work, but must be compared by file and test against current master before selective integration.

No existing branch was rebased, force-pushed, merged or modified by this programme checkpoint.


## SS1 Biology owner-approval correction (2026-12-24)

The Global Admin explicitly approved the existing SS1 Biology runtime package for student delivery. This approval is bound to the exact package snapshot below and is recorded separately from the package bytes so that the approved blob remains unchanged.

| Field | Approved value |
|---|---|
| Class / subject | SS 1 / Biology |
| Package path | `backend/src/db/ss1/subjects/biology.json` |
| Exact commit | `01219f42d126f0f0c3bfcedca4189746d568f7df` |
| Exact blob SHA-1 | `7595aee193c4bf1d38aa276a854821cff90ea8e3` |
| Approver | DDD |
| Role | Global Admin |
| Decision | APPROVED_FOR_STUDENT_DELIVERY |
| Approval provenance record | `docs/curriculum/approvals/SS1_BIOLOGY_01219f42_OWNER_APPROVAL.json` |

This approval does **not** extend to the newer October 2025 NERDC Biology package or any changed package commit/blob.

### Separate operational delivery status

| Gate | Status | Evidence / next action |
|---|---|---|
| Owner release approval | **APPROVED** | Exact commit/blob approval above |
| Package integrity | **PASS** | SS1 package-integrity CI run `51466615108`: type checks, Biology package tests, validator and package integrity checks passed |
| Authenticated roster authorization | **PASS — disposable PostgreSQL CI** | Run 51469174864; synthetic SS1 students authenticated through the actual `requireAuth` and student-roster middleware |
| Student topic access | **PASS — disposable PostgreSQL CI** | Approved Biology lesson listed and fetched through `/learning/ss1/lessons` |
| AI lesson generation | **PASS — test provider** | `POST /learning/ss1/lessons/:lessonId/generate` returned a validated lesson and persisted its cache |
| Provider identity | **SHARED AGENT SERVICE TEST ADAPTER** | One observed HTTP `/generate` request; `[AI Usage]` log identifies `shared-agent-service`. This was a local deterministic test adapter, not a live Gemini request. |
| Practice and assessment | **PASS — test fixture + mobile marking helper** | Five generated MCQs; selected answers marked 1/5 in the deterministic fixture; correctness and per-question explanations asserted |
| Progress persistence/retrieval | **PASS — disposable PostgreSQL CI** | Progress POST persisted; subsequent lesson GET returned `completed=true` for the same learner |
| Cross-student progress isolation | **PASS — negative authorization** | A second SS1 learner retrieved the same curriculum lesson but saw `completed=false`; no progress row existed for that learner |
| Unauthorized content | **PASS — negative authorization** | JSS3 learner received 404 for SS1 Biology detail, generation and progress endpoints |
| Production provider/runtime | **NOT TESTED** | No production credentials, deployed provider route or production database was used |

**Execution record:** run [51469174864](https://github.com/PDS-David/sts-school-app/actions/runs/51469174864), tested commit `2b1911cf8caf2a3dbe19204a595cb610f32084c0`; 3 tests passed, 0 failed, 0 skipped; backend build passed. Exact package commit/blob and the approval sidecar were asserted by the test. The test did not modify the package bytes.

The newer October 2025 NERDC Biology package remains a separate incoming package requiring its own review and approval. The approval above does not alter its status. This CI run demonstrates the authenticated journey in a disposable test environment only; it does not establish live production provider availability or authorize a production import, migration, merge or deployment.


## Programme-wide execution status — 24 December 2026

The following matrix separates source recovery, implementation, approval and demonstrated student delivery. A class-level PASS in one column does not imply that the other gates have passed.

| Class | Source recovery / fingerprint | Runtime implementation | Curriculum / owner approval | Student delivery journey | Current disposition |
|---|---|---|---|---|---|
| Primary 1 | P1 CCA is one of the 12 PDFs in the active extraction run; no completed bundle yet | Existing Early Years/Primary 1–3 resolver checks pass on latest PR test head | Per-subject approval reconciliation pending | Not demonstrated | Source extraction pending |
| Primary 2 | No completed source inventory recorded in this checkpoint | Resolver checks exist | Per-subject approval reconciliation pending | Not demonstrated | Inventory and delivery proof pending |
| Primary 3 | No completed source inventory recorded in this checkpoint | Resolver checks exist | Per-subject approval reconciliation pending | Not demonstrated | Inventory and delivery proof pending |
| Primary 4 | Original archive independently recovered; SHA-256 `69731806a1c59185a4d5f8f408cb87fb0897778265d654676e134615b88d4da5`; 44 outer / 72 recursive entries; 69 extracted Word texts; 0 extraction errors; run [51471309708](https://github.com/PDS-David/sts-school-app/actions/runs/51471309708) | Provenance gate retained; 38 focused tests, audit and backend build previously passed | Existing package/correction approvals remain separate | Not demonstrated | Archive recovery complete; topic-to-original-source mapping and student delivery remain pending |
| Primary 5 | Original archive SHA-256 `1cb76583aaa8ecf145e1cd394a3c72be06c34432f625b45c61f6d3af4fe8e4b4`; 46 outer / 73 recursive entries; 69 extracted texts; 33 distinct document hashes; 0 extraction errors; run [51469839167](https://github.com/PDS-David/sts-school-app/actions/runs/51469839167) | Exact-match resolver and student projection; 8 tests/build passed on `92375f32eaa859d19a20eaa2289a82c3618740bd`, run [51470924487](https://github.com/PDS-David/sts-school-app/actions/runs/51470924487) | One real CCA topic mapped with `CONTENT_PRESENT`; not promoted to approved | Real-topic resolver/projection positive test passed; full authenticated route journey not yet run | One verified mapping; remaining mappings pending |
| Primary 6 | Basic Six archive SHA-256 `59d6cbebc0542f5d6edded151c18499658c101a208fc6c362bec2a2645d2a466`; 56-member integrity pass | Exam-preparation inventory pending | Eligibility and official syllabus approval pending | Not demonstrated | Exam-preparation only; keep unavailable until syllabus evidence |
| JSS1 | Four sources are in active 12-source extraction: PHE, CRS, English, Social & Citizenship; latest extraction not yet successful | Topic source bundles not yet validated | Per-subject curriculum/owner approvals pending | Not demonstrated | Extraction/reconciliation pending |
| JSS2 | Nigerian History and English are in active extraction; JSS2 archive reconciliation: 372 rows, 46 source files, no differences; dry-run [51465731823](https://github.com/PDS-David/sts-school-app/actions/runs/51465731823) | Importer dry-run passed; no production import | Curriculum approval and student access remain separate | Not demonstrated | Accepted reconciliation retained; Computer Studies PPTX held separately from Mathematics exclusion |
| JSS3 | Source archive inventory exists; official syllabus fingerprints not verified | Exam-preparation package/inventory work pending | Eligibility and subject approvals pending | Not demonstrated | Exam-preparation only; fail closed |
| SS1 | Biology, English and Digital Technologies are in active extraction; latest extraction not yet successful | Biology package integrity and authenticated learning route test passed | Biology owner approval is approved for exact commit/blob only | Biology: authenticated roster/topic access, generation, practice marking, explanations, progress persistence/retrieval and negative authorization passed in run [51469174864](https://github.com/PDS-David/sts-school-app/actions/runs/51469174864); formal assessment-engine submission/grade still pending | Biology journey partially demonstrated; other subjects remain separate |
| SS2 | Visual Arts is in active extraction; official examination syllabus fingerprints pending | Package integrity pass | Subject/owner release approvals pending | Not demonstrated | Inventory and syllabus verification pending |
| SS3 | Archive subject inventory exists; official syllabus fingerprints not verified | WAEC 2026–27 eligibility map covers 21 archive subjects: 13 exact matches, 5 possible matches held, 3 not listed under current labels | Eligibility is not curriculum approval or owner release approval | Not demonstrated | Exam-preparation only; no syllabus-backed delivery |

### Current extraction run status

The latest 12-source extraction attempt is run [51471757000](https://github.com/PDS-David/sts-school-app/actions/runs/51471757000), commit `c23894531fffbf4fedf8dfb0b09dc634e90ad5f3`. It is in progress. Previous attempts `51467058632`, `51467473020`, `51467624039`, `51468703036`, `51469358926`, `51469811057`, `51470965911` and `51471424248` did not complete source reconciliation and are not authoritative success runs. The 16 source-material assertions have been restored from the master test suite on the extraction branch and are included in the latest workflow trigger; none is to be removed or weakened.

No production import, migration, merge or deployment is authorized by this checkpoint.
