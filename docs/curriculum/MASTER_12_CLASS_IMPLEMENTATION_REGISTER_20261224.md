# Master curriculum implementation register — 24 December 2026

**Baseline:** `master` at `2e2ea59bd25512cb7958a70debdd18f811573a68`.
**Purpose:** class-by-class delivery control. This is an evidence register, not a release approval.
**Release boundary:** no production migration, deployment, school jurisdiction assignment, examination pathway activation or student-release activation is authorized by this register.

## Status vocabulary

- **Source located:** a named source or archive is present in the repository.
- **Fingerprint verified:** the exact original bytes have a recorded SHA-256 and a successful verification result.
- **Topic mapping verified:** a source topic is tied to the exact class/subject/term/topic identity and source text.
- **Package implemented:** package/runtime code exists; this does not imply owner approval.
- **Owner approved:** approval is bound to an exact package snapshot.
- **Authenticated journey passed:** an authenticated learner test exercised the required journey against the actual route and persistence layer.
- **Student delivery approved:** a separate owner release decision authorizes availability. No status below should be inferred from another status.

## 12-class register

| Class | Programme | Source and provenance evidence | Subjects / terms | Implementation and authenticated journey | Approval / release | Outstanding work |
|---|---|---|---|---|---|---|
| Primary 1 | Ordinary learning | Revised NERDC source bundles are present under `docs/curriculum/nerdc-source-material/`; coverage register lists 13 subjects. P1 English bundle records 24 TOC topics, but only its source bundle build is documented. | 13 registered subject rows; three school terms. | No authenticated P1 end-to-end student journey is evidenced in the current register. Generic student topic/lesson/practice routes exist but class-specific availability is unverified. | Owner approval and student release are pending. | Complete revised source coverage for every subject, term allocation, exact topic mapping, package validation, owner approval and authenticated journey. |
| Primary 2 | Ordinary learning | Coverage register lists 13 subjects. Revised-source gaps are explicitly recorded for Igbo and Arabic; no source bundle should be invented for them. | 13 registered subject rows; three school terms. | No authenticated P2 end-to-end student journey evidenced. | Pending; no student release evidence. | Recover authoritative Igbo and Arabic sources; resolve Nigerian History TOC/body discrepancy; complete topic mappings and journey tests. |
| Primary 3 | Ordinary learning | Coverage register has 13 seeded subject rows, but records are marked not started. | 13 registered subject rows; three school terms. | No class-specific package/journey evidence in the current register. | Unverified. | Start source inventory and topic mapping across subjects and terms; retain legacy official sources as fallback where revised sources are unavailable. |
| Primary 4 | Ordinary learning | Existing evidence includes P4 English's 19-topic owner-upload re-verification; P4 Mathematics' 22-topic revised-source inventory and existing route implementation; P4 legacy manifest has 31 rows (24 content-present, 7 short-source-review); P4 CRS source bundle has 11 topics. Three Nigerian-language source PDFs were unavailable in the inspected session. | 16 registered subject rows; three school terms. | Existing P4 topic, lesson and class-practice paths are implemented. Live DB availability and a complete authenticated P4 journey remain unverified. | Revised packages and term allocations remain pending owner approval; no student-release approval evidenced. | Reconcile revised sources with legacy coverage; validate every subject/term; run authenticated topic → lesson → practice → marking → progress/retrieval/isolation journey. |
| Primary 5 | Ordinary learning | Original archive SHA-256: `1cb76583aaa8ecf145e1cd394a3c72be06c34432f625b45c61f6d3af4fe8e4b4`. Recovered manifest has six exact source-text/topic matches; two candidates remain rejected after failed exact matching. | 16 registered subject rows; three school terms. | PR #1289 restores a fail-closed resolver and guards topic projection, lessons, assets, progress and legacy completion. On exact head `9cd45025dfad2caca87736b446f0be2ee30d7969`, the source-delivery workflow passed: 13/13 source-delivery tests, 1/1 authenticated PostgreSQL delivery test, 1/1 original-archive provenance test, and backend build; the broader learning-content workflow also passed. | All six mapped records are still CONTENT_PRESENT, not APPROVED_VERIFIED. No Primary 5 topic is released by this change. | Complete CI including original-archive text comparison; map remaining topics; obtain exact package approval and separate release approval before any delivery. |
| Primary 6 | Examination preparation | The Primary source audit is in progress on PR #1286. The current exam eligibility manifest includes NECO's 2027 NCEE admission-into-JSS1 guidelines and Lagos BECE 2026 guidelines; neither is a verified Primary 6 exit-exam syllabus for every school. | 16 registered subject rows; three school terms. | No verified Primary 6 mock/revision/marking/readiness journey evidenced. | No school-specific applicability or release approval evidenced. | Identify the correct exit examination and school applicability; fingerprint official syllabus; verify coverage; build original practice and mock workflow; owner approval required. |
| JSS1 | Ordinary learning | Three revised NERDC bundles are in the current master audit: PHE 18 topics, English Studies 17, and Social and Citizenship Studies 29 (64 topics total). PR #1286 additionally carries JSS1 CRS (16 topics) and its fingerprinted extraction work; those changes are not yet merged. English PDF fingerprint is `b7d866a706627d80429a88c0c35654a3138605d8b764d3d57e87f073085673b5`. PR #1286 contains source extraction and wrapped-heading work; its latest workflows have not passed final validation. | 23 registered subject rows; three school terms. | Generic student learning routes exist; no authenticated JSS1 subject journey evidenced. | Source verification and package approvals are incomplete; no student-release approval evidenced. | Finish fingerprinted extraction; close exact heading discrepancies; reconcile all subjects and terms; package and test the authenticated journey. |
| JSS2 | Ordinary learning | Current master source audit contains JSS2 Nigerian History (7 topics). PR #1286 additionally carries JSS2 English (20 topics) and its extraction work; those changes are not yet merged. Candidate source manifest is present, but it is not a complete class curriculum. | Coverage register currently has only one class row; it is not a complete subject inventory. | No authenticated JSS2 end-to-end journey evidenced. | Unverified. | Complete subject inventory and source intake; recover approved former official curriculum for any unavailable revised sources; implement and test subject packages. |
| JSS3 | Examination preparation | JSS3 package and asset validation has prior passing evidence on merged PR #1277. The SS3 syllabus manifest is not JSS3 evidence. Lagos BECE guidance is fingerprinted but school applicability is not owner-confirmed. | Coverage register currently has only one class row; it is not a complete subject inventory. | Existing JSS3 package/asset checks do not establish a complete authenticated BECE revision/mock/readiness journey. | No confirmed school-specific examination jurisdiction or student-release approval. | Verify the applicable BECE authority and syllabus for each school; complete topic coverage, original practice, mocks, marking, weak-area analysis and readiness tests. |
| SS1 | Ordinary learning | SS1 source registry contains 61 source records across terms (20 first, 21 second, 20 third) and 21 subject slugs. Revised source audit includes SS1 Biology (20 topics). | 21 subject slugs; three terms in the registry. | PR #1285's approved Biology snapshot has a passing authenticated PostgreSQL journey: roster authorization, topic access, AI lesson generation, server-side practice marking, explanations, practice history, weak areas, progress persistence/retrieval and cross-student isolation. Other subject packages have varying package-level tests; their complete authenticated journeys are not implied. | Biology approval is bound to package commit `01219f42d126f0f0c3bfcedca4189746d568f7df`; PR #1285 still has a failing dependency security check. Student release remains separate. | Resolve dependency advisories without waiving the gate; complete the same journey for every remaining subject and all terms. |
| SS2 | Ordinary learning | SS2/SS3 source registry contains 100 rows in total: 61 SS2 and 39 SS3. Revised source audit includes SS2 Visual Arts (22 topics). | 61 source records; three terms expected. | SS2/SS3 package integrity has prior passing checks; no authenticated SS2 lesson/practice/progress journey is evidenced. | Package integrity is not owner approval or student-release approval. | Verify all SS2 subject mappings and terms; build packages and run the authenticated journey per subject. |
| SS3 | Examination preparation | 39 SS3 source registry rows exist. `docs/ss23/ss3-exam-prep/SS3_SYLLABUS_SOURCE_MANIFEST.json` records official WAEC/NECO discovery, but many syllabus entries are not fingerprinted, extracted or approved. | 39 source records; subject coverage is not a verified examination syllabus. | No complete authenticated SS3 mock/exam-prep journey evidenced. | No verified syllabus applicability, package approval or release approval. | Fingerprint official WAEC/NECO syllabuses; reconcile each exam subject; implement original practice/mocks and server marking/readiness tracking; obtain owner release. |

## Current integration queue

| PR / branch | Current disposition | Integration rule |
|---|---|---|
| #1285 — SS1 Biology authenticated journey | Open; authenticated journey test passed 1/1, 0 failed, 0 skipped. Dependency security audit fails: 14 advisories (7 moderate, 7 high), including unapproved high findings in css-select, domutils and mammoth. | Do not merge while required dependency security check is red. The dependency set is inherited; remediate in a dedicated dependency change and rerun. |
| #1286 — JSS1 source heading / extraction | Open; latest workflow runs report action_required, not passing results. | Do not treat the source extraction as complete until the official fingerprint and dependent source-audit jobs finish successfully. |
| #1289 — Primary 5 exact source-gated delivery | Open; exact source mappings and route guards restored from closed #1278; current exact-head PostgreSQL, build and archive-provenance workflows are running. | Merge only after exact-head CI passes. Even then, the six CONTENT_PRESENT topics remain withheld pending owner approval. |
| #1274 / #1275 / #1278 / #1280 | Closed, unmerged. Useful code/evidence recovered selectively; no closed PR reopened. | Do not wholesale merge old branches. Preserve #1280's approval only for its exact package snapshot. |

## Programme-level release gates

A class is not complete merely because an archive or PDF is present, a source fingerprint passes, a package validator passes, or an AI lesson can be generated. A completed subject requires, at minimum:

1. exact source archive/document identity and SHA-256;
2. class, subject, term and topic mapping verified against that source;
3. package schema and source-content validation;
4. curriculum owner approval bound to the exact package snapshot;
5. separate student-delivery approval;
6. authenticated student access to the approved topic;
7. grounded AI lesson generation and retrieval;
8. original practice, server-side marking and explanations;
9. persisted progress, weak-area retrieval and cross-student isolation;
10. authorization regression for class, subject and school boundaries.

Primary 6, JSS3 and SS3 additionally require verified examination syllabus, school-specific applicability and owner-approved examination pathway before any mock or examination-preparation route is activated.


## 24 December 2026 appraisal reconciliation

**Evidence baseline:** master at `01697201323c4d5f9a97f59f6e4cb6e2b0be4672`. This addendum supersedes earlier PR-status snapshots above where explicitly stated. It does not approve curriculum content or student release.

### Primary 1–6 source status (from `NERDC_PRIMARY1_6_SOURCE_STATUS.csv`)

| Class | Source topic/outcome rows | Exact outstanding source rows |
|---|---:|---|
| Primary 1 | 13/13 topic-and-outcome rows verified | All 13 remain source inventory only; packages, authenticated subject journeys and owner/student-release approval are still outstanding. |
| Primary 2 | 11/13 topic-and-outcome rows verified | Nigerian Languages — Igbo; Arabic Language (optional). Other 11 rows are source-verified, not thereby package-approved. |
| Primary 3 | 0/13 | English Studies; Mathematics; Hausa, Igbo and Yoruba language options; Basic Science; Physical & Health Education; CRS; Islamic Studies; Nigerian History; Social and Citizenship Studies; Cultural & Creative Arts; Arabic (optional). |
| Primary 4 | 3/16 topic-and-outcome rows verified; Basic Digital Literacy has 23 TOC-only topics | Missing: Hausa, Igbo and Yoruba; Basic Science and Technology; Physical & Health Education; Islamic Studies; Nigerian History; Social and Citizenship Studies; Cultural & Creative Arts; Pre-vocational Studies; French (optional); Arabic (optional). |
| Primary 5 | 0/16 | English Studies; Mathematics; Hausa, Igbo and Yoruba language options; Basic Science and Technology; Physical & Health Education; Basic Digital Literacy; CRS; Islamic Studies; Nigerian History; Social and Citizenship Studies; Cultural & Creative Arts; Pre-vocational Studies; French (optional); Arabic (optional). |
| Primary 6 | 0/16 | Same 16 registered subject rows as Primary 5; no grade-specific source rows are verified in this register. |

Primary 4's three topic-and-outcome rows are English Studies (19), Mathematics (22) and CRS (11). Basic Digital Literacy (23) is TOC-only and must not be counted as outcome-complete. Primary 1's 13 source rows include language and religion alternatives; they are not 13 compulsory subjects for every learner. The CSV is the authoritative row-level source-status record.

### Revised secondary source evidence

The current source-discovery register records 14 official NERDC PDF fingerprints and ten secondary document topic/outcome registers, reported as 205 indexed topics. Detailed performance-objective and full lesson-content extraction remains incomplete. JSS1's four fingerprinted documents are English Studies (17), Social and Citizenship Studies (29), CRS (16) and PHE (18). JSS2 has English Studies and Nigerian History fingerprints; the current master source-material audit contains the seven-topic Nigerian History bundle. SS1 has English Language (40), Biology (20) and Digital Technologies (17); SS2 has Visual Arts (22). JSS3 and SS3 do not have a complete revised grade-specific curriculum inventory in the current evidence; app treatment remains examination preparation only.

Two evidence qualifications matter:
- The 30 November 2026 fingerprint run `46353766330` retrieved 12 of 14 public LMIS URLs as valid PDFs. P1 CCA and P4 CRS public URLs returned 404 in that run; their exact binary hashes are supported separately by owner-uploaded source audit records and committed source bundles, not by those two public-URL fetches.
- The 24 December 2026 re-fetch attempt in PR #1286 (`51556991217`) timed out on all 14 URL requests with HTTP 000. This is a source-host/network retrieval failure, not a reported hash mismatch. The previous successful evidence remains historical evidence; it is not a new 24 December re-verification.

The source-discovery register records 19 JSS2 English TOC topics, while the current extraction work in PR #1286 uses 20 headings. That discrepancy remains a source-reconciliation item and must be settled against the rendered official PDF before acceptance. JSS1 Social and Citizenship Studies has 29 topic rows carrying five theme-level outcomes; those are not 29 independently extracted performance-objective sets.

### Draft packages present only on closed curriculum branches

The following content was produced in closed, unmerged Agent 1 PRs. It is not part of the current master curriculum runtime and is not student-deliverable:

| Class / subject | Draft evidence | PR disposition / remaining acceptance |
|---|---|---|
| JSS2 legacy archive and revised package intake | 14 legacy subject alignments; 381 importer rows plus 11 held PPTX scheme rows; source gaps and anomalies documented. Draft Computer Studies, English Studies and Nigerian History work also exists. | #1235 and #1253 closed unmerged. Legacy rows are not automatically revised-NERDC equivalents; source/subject review and revised package integration remain open. |
| JSS1 topic evidence and assessments | 88 topic-level evidence rows and 88 practice prompts across English Studies, Mathematics, PHE and Social/Citizenship. | #1263 closed unmerged. The four packages are not thereby approved; evidence and assessment additions are not on master. |
| SS1 Home Management | 38 lessons/topics; 172 extracted objectives; official October 2025 PDF fingerprint recorded. | #1258 closed unmerged. Complete visual QA, school offering, subject-lead review, safety review, importer compatibility and approval remain open. |
| SS1 Visual Arts | 22 lessons/topics; 89 extracted objectives; official October 2025 PDF fingerprint recorded. | #1260 closed unmerged. Topic-title/source-page review, visual QA, school offering, safety review and approval remain open. |
| SS1 Islamic Studies | 21 lessons/topics; 82 objectives. | #1261 closed unmerged; school offering, source-page/title review, subject-lead and package approval remain open. |
| SS1 Christian Religious Studies | 21 lessons/topics; 74 objectives. | #1261 closed unmerged; school offering, source-page/title review, subject-lead and package approval remain open. |
| SS1 Nigerian History | 10 lessons/topics; 32 objectives. | #1261 closed unmerged; source cover-series discrepancy, school offering, subject-lead and package approval remain open. |

The five SS1 draft packages above total 112 lesson/topic drafts and 449 extracted objectives. They have no school-term/week assignment where the official source does not specify one. Their existence on closed PR branches is not an integration or approval.

### Current open/closed integration queue

| PR | Current evidence and disposition |
|---|---|
| #1284 | Open follow-up branch containing the root-workspace install correction, explicit disposable rate-limit migration step and original-source recovery workflow. No passing exact-head workflow evidence is recorded yet; do not merge on branch contents alone. |
| #1285 | Open. SS1 Biology authenticated PostgreSQL journey passed 1/1, but dependency security audit remains red with 14 advisories (7 high, 7 moderate). Do not merge until the required security gate is resolved. |
| #1286 | Open. Primary and junior/SS1 archive jobs passed; official PDF re-fetch failed because all 14 requests timed out (HTTP 000), so the source-audit job was skipped. JSS3 package checks passed. The JSS2 English 19/20 topic discrepancy remains. |
| #1289 | Open. Primary 5 source gate passed 13/13 unit checks, 1/1 authenticated PostgreSQL delivery test, 1/1 archive-provenance test and backend build. The dependency security workflow is red (7 high, 7 moderate). Six exact matches remain CONTENT_PRESENT, not owner-approved; two unmatched candidates remain withheld. |
| #1283 | Closed as superseded by #1284/#1289 after its authenticated delivery workflow failed because root-level `tsx` was not installed. |
| #1290 | Closed as superseded; the newer 12-class register is already on master. |
| #1235, #1253, #1258, #1261, #1263 | Closed unmerged; their branch-only drafts/evidence are not to be silently treated as master packages. |

### Staging learner verification boundary

The staging student E2E run passed the generic learner journeys for Primary 1–6 and JSS1–3, including class/school isolation. Primary 4 remained correctly source-gated. SS1–SS3 parent-package journeys and the SS3 delivery-gate smoke passed; SS2/SS3 preparation content remained blocked pending source and rights approval. Adaptive practice records, weak-concept targeting and remediation persistence were confirmed in the isolated staging database. These synthetic QA journeys prove route and persistence behavior; they do not certify every real class/subject package or replace the subject-specific acceptance criteria above.

**Release conclusion:** curriculum-wide acceptance is not met. No missing topics, source pages, term mappings, school offerings, subject approvals or student-release approvals are inferred or fabricated by this reconciliation.
