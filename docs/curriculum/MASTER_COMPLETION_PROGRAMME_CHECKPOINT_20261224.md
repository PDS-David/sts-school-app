# Master Curriculum Completion Programme — 24 December 2026

This checkpoint separates source verification, package implementation, curriculum approval, owner release approval, student-route availability and demonstrated student journeys. A source hash, package-integrity pass or examination eligibility listing is not an approval or delivery pass.

## Programme-wide evidence

- The connected Render `topics` table returned 1,408 existing topic rows across Primary 1–6 only: P1 220, P2 261, P3 226, P4 248, P5 214 and P6 239. The read-only inventory query returned no JSS/SS rows in that database. This is a database observation, not proof that no other environment contains secondary topics.
- The 12-source NERDC extraction is complete: 12 PDF binaries fingerprinted, 233/233 expected topic records reconciled, 251/251 source blocks mapped, 19 continuation blocks and zero unmapped blocks. Complete artifact: [workflow run 51484015555](https://github.com/PDS-David/sts-school-app/actions/runs/51484015555).
- The broader Primary 1–6 source audit now executes the 16 previously skipped source-material checks: run 51486808814, commit `2199db6fc2b6bfe7e7671262d3b6054a8c276f5d`, 84 tests passed, zero failed, zero skipped.
- All current work remains in open PRs. No merge, production import, migration or deployment is part of this checkpoint.

## Twelve-class status matrix

| Class | Existing app topics (connected Render DB) | Source evidence | Package / approval / delivery state | Journey evidence and remaining gate |
|---|---:|---|---|---|
| Primary 1 | 220 / 11 subjects | 13/13 NERDC subject-option slots topic-and-outcome verified; 178 topic records. P1 CCA is also in the 12-source extraction (16 topics). | No class-wide approved package or owner release record established by this work. | No authenticated student learning journey demonstrated. Build topic-level source-to-app mappings and test student delivery. |
| Primary 2 | 261 / 11 subjects | 11/13 NERDC subject-option slots verified; 165 topic records. Two subject-option slots remain without retrieved sources. | No class-wide approved package or owner release record established. | No authenticated student learning journey demonstrated. Recover the two missing sources and map verified topics to app rows. |
| Primary 3 | 226 / 10 subjects | 0/13 revised NERDC slots retrieved. The former Primary 3 archive is byte/ZIP verified (SHA-256 `cdc7c24e669cc464b8a8d37389c4f4f997df5446b0162a33f9fefbe8c22b61f3`); topic-level extraction and provenance are not yet complete. | No approved package or owner release record established. | No authenticated student journey demonstrated. Use the fingerprinted former official archive as the source candidate; recover and verify topic-level content before delivery. |
| Primary 4 | 248 / 11 subjects | NERDC register: 3/16 subject-option slots fully topic-and-outcome verified (52 topics), one TOC-only slot (23 topics). Separately, 11 app topics now have exact original-archive provenance; 237 remain unresolved (191 ambiguous member matches, 26 no exact match, 20 source references too short). | Provenance resolver remains fail-closed; no class-wide owner release approval. | PR #1276, commit `39034c40dc30f717a9cf3949734d0398090b1fa7`; run 51485847847: 39 tests plus one provenance audit passed. No complete authenticated student journey yet. |
| Primary 5 | 214 / 10 subjects | Revised NERDC status register: 0/16 slots retrieved. Five real original-archive topic mappings are fingerprint-verified: IDs 68, 73, 80, 144 and 170. IDs 1 and 34 failed exact source matching and remain withheld. | All five mappings remain `CONTENT_PRESENT` and review-required; source matching does not grant owner release approval. | PR #1278, commit `2199db6fc2b6bfe7e7671262d3b6054a8c276f5d`; run 51486808828: 13 resolver/source tests and one authenticated student-route integration test passed. Route coverage is not a full lesson-generation journey or owner release. |
| Primary 6 | 239 / 10 subjects | Revised NERDC status register: 0/16 slots retrieved. Former Basic Six archive is fingerprinted (56 members; SHA-256 `59d6cbebc0542f5d6edded151c18499658c101a208fc6c362bec2a2645d2a466`). NECO 2027 NCEE registration guidelines and timetable are fingerprinted; they establish eligibility/structure, not a topic syllabus. | Exam-preparation-only. Approved preparation subjects: none. Official syllabus: not retrieved. Student delivery disabled. | JSS3/P6 source-fingerprint run 51486919093 passed. Confirm that NCEE is the target exam for this school/candidate cohort, retrieve official topic-level syllabus evidence, then approve exam-prep subjects and practice. |
| JSS1 | No JSS1 rows returned in the connected Render topic inventory | Original archive: 17 members, SHA-256 `2d89d37b6440b63064db1e7332fb74fa805874f6fe1c3748401c5a31b17858a1`. Four revised NERDC sources extracted (PHE 18, CRS 16, English 17, Social & Citizenship 29 = 80 topics). | Source bundles are verified; class-wide package approval and owner release are not established. | The 16 source-material checks and 19 dedicated extraction tests pass. No authenticated JSS1 student journey demonstrated; reconcile the remaining subjects and test student routes. |
| JSS2 | No JSS2 rows returned in the connected Render topic inventory | Original archive SHA-256 `c11ac3cc76b958f6b20f3ba21f44077a89ef4a82a192443fae5266f672076627`: 46 members, 372 rows, 41 subject/term groups; baseline/current source hashes match. Revised NERDC English and Nigerian History bundles add 27 topics. | Read-only dry-run only. The exact corrupt Mathematics file remains excluded; the unsupported Computer Studies PPTX remains held separately. No production import. | Accepted reconciliation artifact from run 51465731823. Curriculum approval and authenticated student-access verification remain separate gates. |
| JSS3 | No JSS3 rows returned in the connected Render topic inventory | Three original term ZIPs: 39 members. Inventory: 345 records (305 importer-parsed, 9 revision markers excluded, 10 owner-decision holds, 7 examination markers excluded, 6 exact duplicates excluded, 8 unconfirmed RTF candidates). Lagos State 2026 BECE recognized-subject guideline is fingerprinted; school-board applicability and 2027 subject list are not owner-confirmed. | Exam-preparation-only. Official topic-level BECE syllabus not retrieved. Approved preparation subjects: none. Student delivery disabled. | JSS3/P6 source-fingerprint run 51486919093 passed; source/eligibility tests in run 51486919036 passed (25 tests). Confirm the applicable exam board/year, obtain official syllabus files, then approve subjects and exam-style practice. |
| SS1 | No SS1 rows returned in the connected Render topic inventory | Original SS1 archive: 61 members. NERDC extraction includes Biology 20 topics, English 40 and Digital Technologies 17. | Biology owner release is approved only for commit `01219f42d126f0f0c3bfcedca4189746d568f7df` and blob `7595aee193c4bf1d38aa276a854821cff90ea8e3`, approver DDD (Global Admin). The newer October 2025 package remains separate. | PR #1280, commit `e68ce5c02cb61cc8f4dcac6edfc833b2fbb03838`. Formative journey run 51482274024: 3/3 tests passed (roster auth, topic access, lesson generation, practice, explanations, progress persistence/retrieval, cross-student isolation and unauthorized-content denial). Formal assessment run 51482274094: creation, submission, server grading, review, persisted result retrieval and isolation passed. Provider evidence: shared-agent-service via deterministic local HTTP integration adapter; live Gemini was not used. |
| SS2 | No SS2 rows returned in the connected Render topic inventory | SS2 archive registry: 61 source documents across 21 subjects, 5 header anomalies and 2 duplicate pairs. Revised NERDC Visual Arts extraction: 22 topics. | Seven existing SS2 subject packages remain drafts with source/assessment/visual-review blockers; no owner release approval or student delivery demonstrated. | SS2/SS3 package-integrity run 51486919059 and source-validation run 51486919036 passed. Continue resolving the five header anomalies and duplicate pairs; complete each subject's source and approval gates. |
| SS3 | No SS3 rows returned in the connected Render topic inventory | SS3 archive registry: 39 source documents across 21 subjects, zero header anomalies and 2 duplicate pairs. WAEC 2026–27 eligibility: 13 exact listed, 5 label aliases pending owner confirmation, 3 not listed. Official syllabus fingerprint status: zero verified (20 not retrieved, 1 unusable). | Exam-preparation-only. Two packages pending, 19 subjects have no package. No approved preparation subjects or student delivery. | SS2/SS3 source-validation run 51486919036: 25 tests passed. Package integrity run 51486919059 passed. Eligibility is not syllabus evidence; retrieve and fingerprint official syllabus documents and resolve aliases before approval. |

## Official examination eligibility fingerprints

These are registration/eligibility or examination-structure PDFs, not topic-level syllabuses:

| Source | Bytes | SHA-256 | Use |
|---|---:|---|---|
| NECO 2027 NCEE registration guidelines | 292,958 | `95a1d6b44e1d079b7003f46be408f82caa714d1d22c9c5d696840e112365e9b7` | Primary 6 eligibility and exam structure |
| NECO 2027 NCEE timetable | 233,866 | `e9f0656482b22e4595406ccdb19a4adaf1166fc3ab135094850c465955ff6525` | Primary 6 exam structure |
| Lagos State 2026 BECE guideline | 384,297 | `96fb67eee4215f34cda95cc2f36091f3259bd6d2e38f581b0050142834e7adae` | JSS3 recognized subjects and registration guidance |

Fingerprint evidence: run 51486919093, commit `41c6f282b2be63e8cead2c29954a9db6ed39d37b`, artifact `jss3-p6-official-exam-source-fingerprints` (ID 17727239524).

## Remaining execution priorities

1. P1–P3: complete source-to-app mapping and authenticated student journeys. P3's verified former archive is available as a source candidate, but topic provenance is still missing.
2. P4: resolve the 237 held source rows; do not accept ambiguous or short excerpts.
3. P5: expand beyond five verified mappings, retain IDs 1 and 34 as withheld until exact matches exist, and obtain owner release decisions.
4. JSS1/JSS2: complete subject coverage and student-route verification; JSS2 remains read-only until separately authorized.
5. JSS3/P6/SS3: obtain official topic-level exam syllabuses and approved preparation packages; eligibility PDFs alone do not open delivery.
6. SS1/SS2: expand beyond Biology/Visual Arts, respectively, and keep each subject's approval and journey evidence distinct.

All PRs remain open. No production import, migration, merge or deployment was performed.


## Execution update — 24 December 2026, 02:20 UTC

This addendum records the execution priorities accepted by the programme owner. Accepted extraction, JSS2 reconciliation and existing package evidence are retained unless a reproducible discrepancy is found.

### Current class-by-class delivery matrix

The following gates are intentionally independent: source verification, package integrity, curriculum approval, owner/student-release approval, student access, authenticated learning journey, formal assessment and live-provider evidence.

| Class | Source/provenance | Package/integrity | Curriculum approval | Owner/student-release approval | Student access | Authenticated journey | Formal assessment | Live provider | Current blocker |
|---|---|---|---|---|---|---|---|---|---|
| Primary 1 | P1 CCA 16-topic NERDC source verified in 12-source run 51484015555; 13/13 NERDC subject-option slots listed in the Primary 1–6 audit register. | No class-wide package integrity evidence sufficient to open all subjects. | Not established for the class as a whole. | Not established. | Not authorized by this work. | Not demonstrated. | Not demonstrated. | Not tested. | Recover remaining subject sources and map original text to actual class/subject/term topic IDs. |
| Primary 2 | 11/13 subject-option slots source-verified in the Primary 1–6 register; two subject-option source gaps remain. | No complete class package demonstrated. | Not established. | Not established. | Not authorized by this work. | Not demonstrated. | Not demonstrated. | Not tested. | Resolve two missing subject-option sources and map topics. |
| Primary 3 | Revised NERDC source inventory not retrieved; former official archive ZIP fingerprint is verified, but topic-level mapping is incomplete. | No completed legacy fallback package demonstrated. | Not established. | Not established. | Not authorized by this work. | Not demonstrated. | Not demonstrated. | Not tested. | Extract former official archive by subject and term; match each source text to actual topics before implementing legacy fallback. |
| Primary 4 | Original archive recovered; 11 exact topic-to-source mappings; 237 remain unresolved. | Provenance resolver and package checks pass; unresolved topics withheld. | Subject/topic curriculum approval remains separate. | No class-wide release approval established. | Only individually approved content may be exposed; no broad release. | Not demonstrated end-to-end. | Not demonstrated. | Not tested. | Investigate 191 ambiguous member matches individually; preserve 26 no-match and 20 insufficient-text holds. |
| Primary 5 | Six exact mappings across Basic Science, CCA, Computer Studies and Social Studies; 208/214 topics remain unmapped. | Source resolver and exact identity/hash checks pass. CI: run 51487912868, 13 resolver/provenance tests and one authenticated topic-route integration test passed. | Not established for all five mappings. | All five retain CONTENT_PRESENT; no owner release approval. | Topic-route test passes under test fixtures; no production student-release activation. | Full lesson/practice/assessment journey not demonstrated. | Not demonstrated. | Not tested. | Expand mappings; correct stale manifest metadata; obtain explicit owner approval before any release. |
| Primary 6 | Basic Six archive fingerprinted; NECO NCEE registration and timetable fingerprints are eligibility/structure evidence, not topic syllabus. | No approved preparation package. | Official topic-level NCEE syllabus not verified. | None. | Exam-preparation access remains closed. | Not demonstrated. | Not demonstrated. | Not tested. | Confirm target exam and retrieve official topic-level syllabus; approve subjects and preparation packages. |
| JSS1 | Four revised NERDC sources extracted: PHE 18, CRS 16, English 17, Social & Citizenship 29 (80 topics). Original archive fingerprinted. | Bundles verified; class-wide packages and remaining-subject reconciliation incomplete. | Not established class-wide. | Not established. | No broad release. | Not demonstrated. | Not demonstrated. | Not tested. | Reconcile remaining JSS1 subjects and implement route-backed content with source provenance. |
| JSS2 | Accepted 46-member/372-row/41-group read-only reconciliation; revised English and Nigerian History source bundles add 27 topics. | Importer safeguards and corrupt-Mathematics exclusion retained; Computer Studies PPTX held separately. | Not established. | Not established. | Student access verification pending. | Not demonstrated. | Not demonstrated. | Not tested. | Complete curriculum approval and authenticated student route checks; no production import authorized. |
| JSS3 | 345 archive inventory records; Lagos 2026 BECE guideline fingerprinted, but applicable board/year and topic-level syllabus not established. | No approved exam-preparation package. | Official topic syllabus not verified. | None. | Exam-preparation access closed. | Not demonstrated. | Not demonstrated. | Not tested. | Confirm board/year and obtain official syllabus files; approve subjects and build original practice. |
| SS1 | Original archive plus NERDC Biology 20, English 40, Digital Technologies 17 topic records. | Exact Biology package integrity and delivery tests passed for the approved snapshot. | Biology approval applies only to exact package snapshot; other subjects separate. | Biology approval: DDD, Global Admin, commit 01219f42d126f0f0c3bfcedca4189746d568f7df, blob 7595aee193c4bf1d38aa276a854821cff90ea8e3. | Biology integration route exercised in isolated PostgreSQL test; no new production release activation. | Biology authenticated formative journey passed: run 51482274024, 3/3 tests; package snapshot bound exactly. | Biology formal assessment passed: run 51482274094, deterministic integration adapter. | Live Gemini unverified; shared-agent-service local deterministic adapter only. | Extend the reference journey to other approved subjects; keep October 2025 NERDC package separate. |
| SS2 | Original archive registry: 61 documents/21 subjects; revised NERDC Visual Arts 22 topics. Five header anomalies and two duplicate pairs remain. | Package integrity and source tests pass; seven packages remain drafts with blockers. | Not established class-wide. | No class-wide owner release approval. | No broad student release. | Not demonstrated. | Not demonstrated. | Not tested. | Resolve anomalies and duplicates, reconcile applicable curriculum and obtain subject decisions. |
| SS3 | 39 original archive documents/21 subjects; WAEC eligibility mapping 13 exact, 5 possible aliases, 3 not listed; zero official topic syllabus fingerprints. | Two packages pending; 19 subjects without packages. | Topic-level WAEC syllabus not verified. | None. | Exam-preparation access closed. | Not demonstrated. | Not demonstrated. | Not tested. | Confirm subject aliases with owner and retrieve official syllabus for the correct examination year. |

### New CI evidence and reproducible correction

- Primary 1–6 source audit: run 51487912864, commit `05c5caa8828d3679205369dcad4c71c41733d39a`, **84 passed / 0 failed / 0 skipped**. All 16 formerly skipped source-material assertions executed. This is source-audit evidence, not a student journey.
- Primary 1–3 class-resolution workflow: run 51487912794, same commit, **4 passed / 0 failed / 0 skipped**. These four tests cover canonical aliases, shared-folder resolution, misfiled paths and duplicate exclusions. They are not authenticated student journeys.
- Primary 5 source delivery: run 51487912868, same commit, **13 source/resolver tests passed**, plus one authenticated route integration test passed. The route test verifies only exact mapped topic exposure, not full lesson generation, practice and assessment.
- SS1 formative journey: run 51482274024, commit `e68ce5c02cb61cc8f4dcac6edfc833b2fbb03838`, **3/3 tests passed**. Provider evidence identifies shared-agent-service using a deterministic local integration adapter; no live Gemini request.
- SS1 formal assessment integration: run 51482274094, same package branch/commit, test executed and provider evidence identifies deterministic local HTTP integration adapter; live Gemini false.
- Primary 4: run 51485847847, commit `39034c40dc30f717a9cf3949734d0398090b1fa7`, successful validation and provenance audit. Eleven exact source mappings remain accepted; 237 unresolved records remain withheld.
- JSS2: accepted read-only reconciliation run 51465731823 and artifact ID 17719008117 remain unchanged. No import.

A reproducible metadata defect was found in the Primary 5 source manifest: `verified_mapping_count` said 7 while the manifest contained exactly 5 records and the provenance test expected five IDs. Corrected the metadata and note in PR #1278 with commit `02c208a3b2778ac1d2d4f634c291ce7a2de9e458`. This correction does not add, remove or approve any topic mapping; it makes the manifest count truthful. The post-correction workflow result is pending at the time this addendum is written.

### Coordination and controls

- PR #1274 (JSS2), #1276 (Primary 4), #1277 (programme matrix), #1278 (Primary 5) and #1280 (SS1 Biology) remain open.
- The accepted 12-source extraction and 16 source-material assertions are not reopened.
- No importer allowlist was expanded. No source assertion was removed or weakened.
- No merge, production import, migration, deployment or student-release activation was performed.


### Primary 5 source-candidate investigation — exact match, retained hold

A read-only query against the existing production topic inventory identified Primary 5 topic ID 25:

- Subject: Computer Studies.
- Title: `THE COMPUTER SYSTEM`.
- Order: 1.
- Source file: `PRY 5 IST TERM ICT.doc`.
- Production topic `term_id`: **NULL**.
- Source-reference SHA-256: `3cf77fcf12fbac65e4ef950fdcbe19d9fe46ba7e452545ac208cef8888181c3e`.
- Original archive member SHA-256: `ec7ae513ef963e462b4ec61cd248bac8d1c49b29d8fe49e3fccbfca9b09fe0af`.
- Extracted text SHA-256: `a5cf65a5c7dcb1dcfbcc9e3f825c6df5e2e458b163809c3196949aa138db9fb0`.

The original archive member is in the 1st Term ICT directory and the source-reference excerpt matches the extracted source text after the existing normalization rules. I added the exact source excerpt as a candidate fixture and recorded the candidate in `sourceCandidates.json` on PR #1278. It is **not** in the runtime manifest: the production topic row has no term binding, so the required subject/term/order/title identity is not fully established. It remains withheld as `TOPIC_TERM_BINDING_MISSING`; no database update or migration was made.

This is a source-provenance candidate, not a sixth enabled mapping and not an owner approval. The updated provenance workflow is run 51489786469 on commit `2e4e17add155aa66a7a53fc8fb01242b95f833bf`; it passed 13/13 resolver/provenance tests, 1/1 authenticated topic-route integration test, 1/1 original-archive provenance test and backend build. The new candidate produced `exact_normalized_excerpt_match: true` but remained withheld because `term_id` is NULL. No additional runtime mapping was enabled.


### Primary 5 release-boundary regression found and corrected

A reproducible code-path defect was identified after inspecting both the current `POST /topics/:id/lesson` route and its legacy `POST /topics/:id/complete` compatibility route. Both rejected unverified mappings but did not reject a source-matched mapping whose review flag was `CONTENT_PRESENT` and `reviewRequired: true`. That could permit lesson generation before owner release approval.

Corrected both route guards in PR #1278:
- Commit `ebbdbf3a9a01c911c1b9c0a27053e0b2b6f0ff98`.
- Both routes now return HTTP 403 with `PRIMARY5_OWNER_RELEASE_REQUIRED` for matched-but-unapproved records as well as unverified records.
- Added route-level regression coverage for both endpoints in commit `63452d5eb95b45c1682023f960b55f1490328fed`.
- Workflow run 51490187607 is executing against the final code head `63452d5eb95b45c1682023f960b55f1490328fed`; result pending.

The five source mappings remain `CONTENT_PRESENT` and are no longer lesson-generatable until owner approval. The additional ID 25 Computer Studies source match remains withheld because its topic row has `term_id IS NULL`. No student-release activation, database write, migration or allowlist change was made.


### Primary 5 owner-release regression — passing evidence

The first route-regression attempt exposed a test-environment defect: the disposable Primary 5 PostgreSQL database did not create the shared `public.rate_limit_counters` table required by the production lesson rate limiter, so the test received HTTP 503 before reaching the owner-release guard. The integration test now provisions that table only in its disposable CI database; no production schema or rate-limit behavior was changed.

Final run **51490877529** passed on commit `a03c373757e0bf23c7284917c7dfefb52fe230bd`:
- 13/13 Primary 5 source/resolver tests passed.
- 1/1 authenticated Primary 5 route integration test passed.
- 1/1 original-archive provenance test passed.
- Backend TypeScript build passed.
- Regression coverage verifies that `CONTENT_PRESENT` topics cannot generate lessons through either current or legacy route, cannot record progress, do not expose cached summaries/assessment references, and cannot expose attached assets or asset bytes.
- Five existing real source mappings remain unchanged and owner-review-required.
- Topic 25 Computer Studies has an exact original source-text match, but remains withheld because the production topic has `term_id IS NULL`.

This establishes a closed student-release gate, not student delivery. No owner approval was inferred and no release activation occurred.


## Latest execution evidence — 24 December 2026, 02:35 UTC

### Primary 4: duplicate-content aliases distinguished from genuine ambiguity

A reproducible archive-report issue was found in the Primary 4 source recovery audit. The old matcher counted duplicate archive paths as separate matches even when the original binary SHA-256 and extracted-text SHA-256 were identical. The provenance test now groups matches by content hash, retains every matching archive path as an alias, verifies all aliases are in the exact term directory, and refuses to choose one path arbitrarily.

Run **51491247015**, commit `7655c2d3d06a8cabdda99da5216dad46a0dbe592`, passed the Primary 4 validation and generated artifact ID **17729521749**. Results across 248 exported topics:
- 11 existing topic mappings remain individually verified.
- 142 additional rows have one exact source-content identity after duplicate aliases are collapsed; all aliases share both binary and extracted-text SHA-256 and belong to the exact topic term. These are source-match candidates for manifest review, not yet added as runtime mappings.
- 49 rows still match multiple distinct source binaries and remain ambiguous.
- 26 have no exact archive text match.
- 20 have source references too short for automated matching.

The source manifest's stale `verified_topic_mapping_count` was corrected from 1 to 11. It now records the 142 alias candidates and 49 distinct-content ambiguities separately. Commit `39be01bf49cd24d473384791838b265488d4fffe`. The 142 are not counted as verified runtime mappings until their alias lists and provenance are added to the manifest and the resolver/test suite accepts them.

### Primary 4: owner-release boundary corrected

A separate reproducible release-gate defect was found: exact original-source provenance with review flag `CONTENT_PRESENT` was treated as not requiring review, so the source match could expose cached content or proceed to lesson generation without an explicit owner release decision.

The Primary 4 resolver and student routes are being corrected so that only an explicit `APPROVED_VERIFIED` record can pass the release gate. Current `CONTENT_PRESENT` rows remain source-matched but owner-review-required. The changes cover:
- Topic projection: cached summary and generated assessment references hidden while approval is pending.
- Current lesson generation and legacy completion route: HTTP 403 until owner release.
- Progress writes: denied until owner release.
- Topic asset metadata and byte routes: hidden until owner release.
- Formal assessment retrieval/withdrawal checks: assessments linked to review-required topics are not deliverable.
- Archive correction packages already carrying their own explicit content, pedagogical and assessment approvals remain on their existing separate path.

PR #1276 current head: `0421a23def76787521430a0c047aa87663f51758`. The full Primary 4 validation run **51492237467** is queued; do not count this gate correction as passed until that run completes.

### Primary 5: release gate corrected and tested

PR #1278 head: `a03c373757e0bf23c7284917c7dfefb52fe230bd`. Run **51490877529** passed:
- 13/13 resolver/source tests.
- 1/1 authenticated topic-route integration test.
- 1/1 original archive provenance test.
- Backend TypeScript build.

The tests prove that `CONTENT_PRESENT` does not grant release: cached summary/assessment references are hidden; lesson generation, legacy completion and progress writes are denied; attached asset metadata and bytes are not exposed. The five exact mappings remain review-required. Topic 25 Computer Studies has an exact source excerpt match but remains withheld because the production topic's `term_id` is NULL. No sixth runtime mapping or owner approval was added.

### Delivery status remains deliberately conservative

- The 12-source NERDC extraction and 16 assertions remain accepted and unchanged.
- SS1 Biology's exact approved snapshot and deterministic formative/formal integration evidence remain accepted; live AI provider execution remains unverified.
- P4 and P5 now have explicit owner-release checks at their student-content boundaries. Their source mappings do not imply approval or student release.
- P1–P3 and JSS1–JSS3 still lack complete authenticated lesson/practice/formal-assessment journeys; class-resolution or topic-list tests are not counted as such.
- JSS2's 372-row read-only reconciliation remains accepted; no import.
- P6/JSS3/SS3 remain exam-preparation-only with no topic-level syllabus approval yet.
- No merge, production import, migration, deployment or student-release activation occurred.


## Superseding corrections and latest passing validation — 24 December 2026, 02:37 UTC

### Primary 5: six exact mappings, not five

The earlier statement that topic 25 was withheld because `term_id` was NULL was too strict. A read-only production topic query confirms `term_label = '1st Term'`, which is the field used by the Primary 5 delivery resolver. The exact source-to-topic mapping is now promoted into the runtime manifest:
- Topic 25, Computer Studies, 1st Term, order 1, `THE COMPUTER SYSTEM`.
- Source-reference SHA-256: `3cf77fcf12fbac65e4ef950fdcbe19d9fe46ba7e452545ac208cef8888181c3e`.
- Original archive member SHA-256: `ec7ae513ef963e462b4ec61cd248bac8d1c49b29d8fe49e3fccbfca9b09fe0af`.
- Extracted-text SHA-256: `a5cf65a5c7dcb1dcfbcc9e3f825c6df5e2e458b163809c3196949aa138db9fb0`.
- The exact normalized source-reference excerpt is verified against the original archive text.

Primary 5 runtime manifest now has **6** exact mappings (IDs 25, 68, 73, 80, 144, 170) across four subjects and all three terms. The two remaining unmatched candidates are IDs 1 and 34. All six remain `CONTENT_PRESENT`, owner-review-required and blocked from student lesson generation until explicit owner approval. The Primary 5 integration/provenance workflow for the six-mapping head is run **51492563829**, commit `e35c543e1121e10a61e5e12c8bd070d5fabd005b`; it is queued at this checkpoint. The previous five-mapping owner-release regression run 51490877529 passed, but does not validate the newly added sixth mapping.

### Primary 4: owner-release gate validation passed

PR #1276 head `57913c4ba03d8a395baf21ac331aa05d9c4993d2` passed run **51492681460**:
- 40/40 Primary 4 focused tests passed.
- 1/1 original archive source-provenance audit passed.
- 0 failures, 0 skipped.
- Artifact ID **17730646360** contains the 248-topic source-match report.

The run also validates the new owner-release boundary: exact `CONTENT_PRESENT` source matches are still marked review-required; cached lesson and assessment references are hidden; lesson generation, legacy completion, progress writes and asset retrieval are blocked pending explicit owner release. The existing 11 exact archive mappings remain; 142 same-byte alias candidates remain pending manifest review, 49 distinct-content ambiguities remain held, 26 no-exact-match rows and 20 short-source rows remain held. This does not create a student journey or authorize release.

The latest class matrix continues to distinguish exact source mapping from owner approval and actual student delivery. No merge, production import, migration, deployment or student-release activation occurred.


---

## Master curriculum completion register — latest verified checkpoint, 24 December 2026

This section supersedes earlier completion claims in this document where they conflict with the evidence below. In particular, the 12-PDF NERDC extraction is **not** 233/233 mapped.

### 12-class implementation register

| Class | Class type and inventory | Verified sources and topic coverage | Implemented package and authenticated journey | Approval and release | Outstanding work |
|---|---|---|---|---|---|
| Primary 1 | Ordinary learning; 13 subject slots. Class-wide term allocation remains `NOT_SPECIFIED`. | Existing P1 source-status register records 13/13 subjects with topic/outcome verification (178 topic records). The newer 12-PDF audit includes P1 CCA 16/16 mapped. | A CCA source bundle exists; no complete approved runtime package or full authenticated lesson-to-progress journey is evidenced. | No student-delivery approval or production release recorded. | Reconcile the source inventories, allocate terms through the curriculum owner, stage/validate approved packages, and run the full student journey. |
| Primary 2 | Ordinary learning; 13 subject slots. Terms not allocated. | 11/13 source rows verified (165 topic records); 2 sources not retrieved, including the revised Igbo source. | No complete approved package or authenticated journey evidenced. | No owner approval or student release. | Retrieve the two missing authoritative sources, complete mapping, and test lesson/practice/marking/progress. |
| Primary 3 | Ordinary learning; 13 subject slots. Terms not allocated. | 0/13 sources retrieved in the current P1–P6 source-status register. | No verified package or authenticated journey. | No owner approval or student release. | Obtain authoritative sources and complete source-to-topic intake before implementation. |
| Primary 4 | Ordinary learning; 16 subject slots. Terms not allocated. | 3/16 sources verified (75 topic records), 12 not retrieved and 1 TOC-only. The legacy archive manifest has 31 export rows (24 `CONTENT_PRESENT`, 7 `SHORT_SOURCE_REVIEW`) and 11 exact source mappings. | Primary 4 topic/lesson/practice integration and owner-release gates are merged through PR #1276. Focused validation passed 40/40 tests plus 1/1 archive provenance test. This is not a complete authenticated lesson-to-progress journey. | `CONTENT_PRESENT` remains owner-review-required. Student release stays blocked pending explicit approval. | Complete the remaining 13 source slots, obtain term allocation and owner release, then prove the full authenticated journey. |
| Primary 5 | Ordinary learning; 16 subject slots. Revised NERDC source register currently shows 0/16 retrieved. | The original 46-member archive was fingerprinted and 69 document texts extracted. Current open PR #1284 has 5 exact topic mappings across 4 subjects; a sixth exact Computer Studies candidate (topic 25, 1st Term) is not in its runtime manifest. Earlier closed PR #1278 evidence had promoted that sixth mapping using the verified `term_label = '1st Term'` and exact source/archive hashes. | PRs #1283 and #1284 contain source projection and withholding logic, not a complete authenticated learning journey. PR #1283 has a failing source-delivery workflow; #1284 has no exact-head workflow evidence. | All 5 current manifest records are `CONTENT_PRESENT` and owner-review-required. No student lesson release is approved. | Reconcile topic 25 without inferring a term, correct the whitespace normalizer, keep the release gate fail-closed, complete source coverage, obtain owner approval, and test lesson generation through cross-student progress isolation. |
| Primary 6 | Examination preparation only; 16 subject slots. | 0/16 official source rows retrieved in the current P1–P6 register. | No verified syllabus package, mock-exam journey or readiness system evidence. | No exam pathway or student release activated. | Verify applicable examination syllabus and jurisdiction, then obtain package and owner-release approval before mock delivery. |
| JSS1 | Ordinary learning; 22 subjects in the revised subject register. Full term/option applicability still requires reconciliation. | Four fingerprinted revised NERDC PDFs are now extracted: English 17/17, CRS 15/16, PHE 17/18, Social and Citizenship Studies 28/29 — 77/80 mapped, 3 unresolved. | Source bundles are committed on PR #1286's branch. No complete approved package or full authenticated journey is evidenced. | Topic mapping does not constitute owner approval or student-delivery approval. | Resolve CRS “Call to Repentance”, PHE “Disaster and risk management”, and Social and Citizenship “Common Crimes and Insecurity” by exact source-page parsing or fingerprinted former-curriculum fallback. Complete the remaining subject inventory and journey. |
| JSS2 | Ordinary learning; 22 subjects in the revised subject register. | Revised NERDC English 20/20 and Nigerian History 7/7 are mapped in the 12-PDF audit. The broader register still records 11 cover/fingerprint-only sources and 9 not retrieved. | No full approved package or authenticated journey evidenced. | No owner approval or student release. | Complete the remaining 20 subject sources, terms and mappings; then run the full authenticated journey. |
| JSS3 | Examination preparation only; authoritative subject/option inventory is not yet complete. | PR #1277 merged source/asset validation, but this does not establish complete topic-level examination syllabus coverage. | No complete authenticated revision/mock/marking/readiness journey evidenced. | No examination pathway activated. | Verify the applicable syllabus and school-specific jurisdiction, complete topic mapping, then obtain package and owner-release approval. |
| SS1 | Ordinary learning; the authoritative complete subject inventory still needs reconciliation. | Biology 20/20, Digital Technologies 17/17, English 37/40 — 74/77 mapped across 3 revised source PDFs. SS1 English has 3 unresolved topics. | Biology has the only full authenticated student journey currently evidenced: 1/1 journey test passed; formal examination integration passed 18 + 18 + 36 = 72 tests; package/delivery integrity tests passed, with one unrelated test skipped. The integration provider is deterministic, not a live external AI-provider run. | Owner approval is bound to the exact Biology snapshot: commit `01219f42d126f0f0c3bfcedca4189746d568f7df`, blob `7595aee193c4bf1d38aa276a854821cff90ea8e3`. This is test evidence, not production-release activation. Other SS1 sources remain unapproved. | Resolve the 3 English topics or use a fingerprinted former official source; inventory the remaining subjects and repeat the journey for each approved package. |
| SS2 | Ordinary learning; authoritative complete subject inventory still needs reconciliation. | Visual Arts 22/22 mapped in the 12-PDF audit. PR #1277 includes SS2/SS3 source validation, not full student delivery. | No full authenticated lesson/practice/marking/progress journey evidenced. | No owner approval or student release recorded. | Complete the subject inventory, terms, packages and authenticated journey. |
| SS3 | Examination preparation only; authoritative subject/option inventory is not yet complete. | PR #1277 maps WAEC 2026–27 eligibility only; eligibility is not a topic-level syllabus. | No mock examination, marking, weak-area or readiness journey evidenced. | No examination pathway activated. | Verify the applicable syllabus and school jurisdiction, map every topic, and obtain owner-release approval before activating mocks. |

### Authoritative 12-PDF extraction result

The fingerprinted source audit run [51509983997](https://github.com/PDS-David/sts-school-app/actions/runs/51509983997) passed **88 tests, 0 failed, 0 skipped** and generated 12 source bundles for 233 topic records:

- 227 topic records mapped; 6 unresolved.
- 251 learning-outcome blocks extracted; 226 mapped and 25 retained as unmapped.
- The six unresolved topics are:
  - JSS1 PHE — “Disaster and risk management” (official page 17).
  - JSS1 CRS — “Call to Repentance” (official page 13).
  - JSS1 Social and Citizenship Studies — “Common Crimes and Insecurity” (official page 4).
  - SS1 English — “Noun Phrase” (official page 28).
  - SS1 English — “Comprehension: Reading to Identify the writer’s mood, tone and purpose and the relationship between purpose and tone” (official page 29).
  - SS1 English — “Idiomatic Expressions” (official page 22; insufficient extracted source material).
- The source bundles and aggregate audit are present on PR #1286's branch. The importer rejects bundles containing unresolved topic mappings, so none of those incomplete subject packages can be staged as complete.
- The JSS1 English wrapped-heading source now maps 17/17 topics in the generated bundle. The closed PR #1274 itself remains unmerged and concerns the fingerprinted JSS2 Maths source exclusion; do not describe that closed PR as the vehicle for the JSS1 English correction.
- Exact-head checks on PR #1286 head `b144492d81eded4eaecf8554f788247e4ce7a08f` are marked `action_required`; owner approval of those GitHub Actions runs is still required. The successful 88-test run above is on the immediately preceding tested code head.

### Integration and security state

| PR | State at this checkpoint | Integration assessment |
|---|---|---|
| #1276 | Merged | Primary 4 source-provenance and owner-release gate is in master; it is not a complete student journey. |
| #1277 | Merged | Source/asset and examination-eligibility evidence is integrated; it does not activate exam pathways. |
| #1282 | Merged | School-specific examination jurisdiction architecture is in master; no school jurisdiction assignment or pathway activation is authorized. |
| #1274 | Closed, unmerged | JSS2 Maths source exclusion work preserved on its branch. |
| #1275 | Closed, unmerged | Android emulator installation/launch evidence is still absent. The exact-branch job was rerun and cancelled before execution; no APK acceptance artifact exists. |
| #1278 | Closed, unmerged | Primary 5 source work preserved; the sixth mapping from its final evidence must not be lost in the rebased work. |
| #1280 | Closed, unmerged | SS1 Biology exact-snapshot approval work is continued in #1285. |
| #1283 | Open | Older Primary 5 rebased branch; its source-delivery workflow failed. |
| #1284 | Open | Primary 5 rebased branch; five mappings, all owner-review-required; no exact-head workflow evidence. A review comment records the missing sixth mapping, whitespace-normalizer concern, full-journey gap and shared-file overlaps. |
| #1285 | Open | SS1 Biology exact-head checks pass except the required dependency audit. The authenticated journey and formal assessment suites pass; dependency audit remains blocked by inherited DOM-parser advisories. |
| #1286 | Open | Source extraction and bundle audit passed on the prior tested head; exact-head workflows require owner approval. Six topic mappings remain unresolved. |
| #1287 | Open | Mammoth update to 1.13.1 and regression test pass. The dependency audit still reports 13 vulnerabilities: 7 moderate, 6 high, 0 critical. The unapproved high findings are `css-select` and `domutils`; an incompatible override was tested, failed runtime compatibility, and was removed. No security waiver was applied. |

### Programme-wide implementation boundary

The existing authenticated learning and class-practice engine supports lesson generation, practice, server-side marking, explanations and progress persistence. The evidence does **not** yet show those journeys completed across the 12 classes. SS1 Biology is the only full authenticated journey currently demonstrated. Primary 4 and Primary 5 have source and release-gate evidence, not complete student journeys.

No production migration, deployment, school-state assignment, examination-pathway activation or student-release activation has been performed or authorized.

### Next concrete execution order

1. Obtain owner approval for PR #1286's exact-head GitHub Actions runs; then resolve the six source gaps using exact fingerprinted pages or former official curriculum sources. Do not relax exact matching.
2. Resolve the Primary 5 topic-25 regression and helper normalization issue in coordination with the active #1284 branch; do not overwrite its work or merge the incomplete #1283/#1284 branches.
3. Keep PR #1285 unmerged until a compatible upstream fix or reviewed backport clears the inherited `css-select/domutils` high findings and the required audit passes.
4. Complete authenticated journeys for Primary 1–5, JSS1–2 and SS1–2 using only verified and owner-approved package snapshots.
5. Build the separate examination-preparation journeys for Primary 6, JSS3 and SS3 only after syllabus applicability, package approval and school-specific jurisdiction are verified.
6. Obtain actual Android emulator install/launch evidence for the exact KVM smoke branch; prior cancelled runs are not acceptance evidence.
