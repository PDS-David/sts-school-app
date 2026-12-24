# STS School App — 12-class curriculum coverage inventory

**Snapshot date:** 2026-12-24  
**Repository baseline:** `master` at `a720f573e4b75a30dbfb704ee910ba12dec94ce2`  
**Matrix:** [`12_CLASS_SUBJECT_COVERAGE_MATRIX_20261224.csv`](./12_CLASS_SUBJECT_COVERAGE_MATRIX_20261224.csv)  
**Rows:** 222 subject/class records across Primary 1–6, JSS1–3 and SS1–3.  
**Live production snapshot:** [`PRODUCTION_LIVE_TOPIC_SNAPSHOT_20261224.csv`](./PRODUCTION_LIVE_TOPIC_SNAPSHOT_20261224.csv) (63 class/subject groups; read-only query).

## Purpose and interpretation

This is a current-master inventory, not a completion declaration. It separates:
1. source availability and source identity;
2. topic/coverage extraction;
3. learning-outcome evidence;
4. lesson-package state;
5. practice/assessment evidence; and
6. actual student-delivery/release authority.

A topic count, importer row count, package JSON, `IMPLEMENTED` status, passing static test, or source fingerprint does not by itself establish a complete approved student package. The Primary Nigerian Languages rows retain each source-defined `choice_option` (Hausa, Igbo, Yoruba) as a separate choice; they are not duplicate subjects to collapse. The matrix preserves legacy records separately from revised NERDC sources. It does not merge similarly named subjects or silently deduplicate repeated topic titles.

## Subject counts in the matrix

| Class | Subject records | Basis |
|---|---:|---|
| Primary 1 | 13 | Current NERDC primary source-status register |
| Primary 2 | 13 | Current NERDC primary source-status register |
| Primary 3 | 13 | Current NERDC primary source-status register |
| Primary 4 | 16 | Current NERDC primary source-status register |
| Primary 5 | 16 | Current NERDC primary source-status register |
| Primary 6 | 16 | Current NERDC primary source-status register |
| JSS1 | 22 | Revised JSS1/JSS2 subject register |
| JSS2 | 22 | Revised JSS1/JSS2 subject register |
| JSS3 | 14 | Subjects represented in the current JSS3 archive coverage report |
| SS1 | 35 | 30 October-2025 NERDC source subjects + 5 legacy-only package subjects, explicitly separated |
| SS2 | 21 | Current SS2 source registry |
| SS3 | 21 | Current SS3 source registry |
| **Total** | **222** | |

The SS1 five legacy-only rows are Bookkeeping, Data Processing, Civic Education, Technical Drawing and Yoruba. They are retained for reconciliation but are **not** counted as October-2025 NERDC source coverage. The 30 source-manifest rows include 16 with an exact package mapping and 14 without one.

## Current production snapshot (read-only)

The connected production PostgreSQL inventory was queried read-only on 2026-12-24:

- **Primary 1–6:** 1,408 published topic rows across 63 class/subject groups. All 1,408 have non-empty `source_reference` and `source_file` values; none is marked `curriculum_source='NERDC'`.
- All 1,408 are legacy published topic rows. The inspected records contain zero non-empty `description` values and zero non-empty `summary` values. They are not proof of revised-source lesson or assessment packages.
- **JSS1–JSS3 and SS1–SS3:** zero live topic rows in the inspected `topics` table.
- **NERDC package tables:** zero production package records and zero topic-to-package links at the time of the query.
- The production schema ledger contains 35 applied migrations. The NERDC package tables exist, but they contain no packages; no schema migration or import was applied for this inventory.
- `tests/production-live-topic-snapshot.test.cjs` validates the 63-row CSV, six Primary class groupings, 1,408-row total and source-field counts without connecting to or modifying production.

No database writes, migrations, imports, package activation or deployment were performed.

## Class-level findings and exact work queues

### Primary 1–6

The revised NERDC source-status register contains 87 subject/class rows:
- Primary 1: all 13 rows marked topic-and-outcome verified.
- Primary 2: all 13 subject rows have topic/outcome evidence; the two owner-uploaded CCA and Social and Citizenship Studies PDFs are now recovered, fingerprinted and mapped into per-topic JSON bundles (18 and 22 topics respectively). Neither has a complete lesson/assessment package or student-delivery approval.
- Primary 3: all 13 source binaries not retrieved.
- Primary 4: 3 topic/outcome verified, 1 TOC-only, 12 source binaries not retrieved.
- Primary 5 and Primary 6: all 16 source binaries per class are marked not retrieved.

The repository also contains 23 additional Primary source JSON bundles outside the generated 14-document audit: Primary 1 has 12 additional bundles/162 topics, Primary 2 has 9/125, and Primary 4 has 2/41. All 328 topic records have extracted source material and a populated PDF/registered learning-outcome field. Together with P1_CCA, P2_CCA, P2_SOCIAL_CITIZENSHIP and P4_CRS already counted in the generated audit, the directory holds **27 Primary JSON bundles/395 topics**. These are source/topic blocks, not learner-ready lesson or assessment packages. Primary 2's two previously missing subjects now have per-topic JSON bundles, but still have no complete lesson/assessment package or student-delivery approval; Primary 3, 5 and 6 have no comparable revised-source JSON bundles in the current repository.

The 1,408 live primary topic rows have a separate legacy source crosswalk in PR #1299. That crosswalk reconciles 166/167 live class-subject-term-source-file buckets to the manifest by exact source filename; one Primary 5 Agricultural Science bucket is a `.doc`/manifest `.docx` extension alias, and four Primary 6 Basic Science and Technology buckets map to Basic Technology. Repeated titles remain flagged, not deduplicated. This legacy crosswalk is not a substitute for retrieving and mapping the revised NERDC sources listed above.

**Primary completion blocker:** source binaries, topic/outcome extraction, complete lesson packages, practice/assessment packages and per-subject student-delivery verification are still incomplete for most class/subject rows. Do not suppress currently published content while completing the revised-source work.

### JSS1–JSS2

The revised subject register has 22 subjects in each class:
- JSS1: 4 SHA-verified TOC-only records, 1 topic-source-extracted record, 11 cover/fingerprint-only records and 6 not retrieved.
- JSS2: 2 SHA-verified TOC-only records, 11 cover/fingerprint-only records and 9 not retrieved.

Legacy archive imports are separate from the revised NERDC packages. The JSS2 legacy archive report has 372 importer-ready topic rows from 14 subjects, plus 11 held Computer Studies scheme rows. Its importer dry-run is blocked by a corrupt Mathematics DOCX and an unsupported Computer Studies PPTX. The report also identifies English term/week gaps, version conflicts and other source anomalies; none is filled by invention.

The current secondary source/delivery work in PR #1286 is **not merged** and is not production activation. Its working branch contains source-backed JSS1/JSS2/SS1/SS2 topic bundles, but these are not equivalent to complete lesson or practice/assessment packages. Its importer is restricted to staging; whole-package activation is blocked until the exact complete package version has owner approval.

The generated source audit also contains an SS2 Visual Arts PDF bundle (22 mapped topics). Visual Arts is not currently a row in the school's SS2 subject matrix; this remains source-only evidence and is not treated as an intended, active or student-visible school subject until the owner confirms the offering. PR #1315, merged into the #1286 working branch, updates the PostgreSQL integration test to prove that staged packages remain invisible and activation fails closed. The exact source mapping and importer tests do not replace owner approval, merge checks or a separate release decision.

**JSS1/JSS2 completion blockers:** missing official source binaries, source-page/topic extraction, objective verification, incomplete lesson/practice packages, unresolved importer/source anomalies, exact package approval and student isolation tests.

### JSS3

The current archive coverage report represents 14 subjects and 305 importer rows. The importer redistributes original third-term material into first/second-term destinations under the existing JSS3 rule while retaining `source_term`; this is not a claim that the source itself assigned those topics to the new terms. The report preserves revision/exam markers, exact duplicates, possible duplicates, held rows and unconfirmed RTF candidates.

There is no standalone JSS3 examination-preparation syllabus or past-question bank in the inspected archive. JSS3 must not be marked complete solely because the 305 legacy rows parse.

**JSS3 completion blockers:** source-to-topic/objective reconciliation, subject-specific lesson and practice/assessment packages, resolution of held/RTF items, and dedicated exam-preparation coverage.

### SS1

The October-2025 NERDC manifest contains 30 subjects: 16 have an exact existing package mapping and 14 do not. Eight of the unmatched subjects have draft packages described in the current intake work queue, but those drafts are not merged to master; six trade options remain separate candidate pathways and require school selection and source verification. Crop Production and Horticulture lacks an exact official LMIS binary fingerprint in the recorded source work.

The 21 JSON package files under `backend/src/db/ss1/subjects` include 8 marked `IMPLEMENTED` and 13 marked `PENDING`. Only package status, open-item blockers, lesson implementation/verification and permitted provenance determine code-level lesson eligibility. In current master, `studentDelivery.ts` does **not** check an exact owner-approval sidecar before exposing these package lessons. That is a release-authority gap: do not interpret code-level eligibility as owner approval or release approval.

PR #1285 adds an exact package-blob owner-approval gate and a sidecar for one exact Biology snapshot; it is still unmerged. The gate must remain fail-closed for every other package until its exact snapshot has the required owner decision. PR #1286's SS1 English lesson work must not become student-visible merely because its package says `IMPLEMENTED`; it requires its own exact owner approval.

**SS1 completion blockers:** 14 unmatched revised subjects, 6 trade-option decisions/source gaps, source/objective review, package assessment QA, owner approval for each exact package snapshot, authenticated student journey tests and isolation.

### SS2–SS3

The current SS2/SS3 source registry contains 100 archive members: 61 for SS2 and 39 for SS3, representing 21 subjects per class. The register preserves source header/version anomalies (including class/term mismatches and unstated labels). Seven SS2 packages and two SS3 packages exist in the source package work, but they remain pending and are not student-delivery eligible. SS3 sources cover first/second term in the inspected registry; no third-term SS3 archive is implied.

**SS2/SS3 completion blockers:** per-subject source/header reconciliation, full topic/outcome extraction, lesson and assessment packages, package approval, exam-preparation evidence for SS3, and student isolation tests.

## Release authority and active PR coordination

- PR #1285: SS1 Biology authenticated student journey and exact-snapshot owner approval. Open/unmerged.
- PR #1286: JSS1 source-package delivery and SS1 English work. Open/unmerged; current check gates and integration conflicts remain.
- PR #1309: dependency-security remediation for Mammoth, css-select and domutils, with a tested DOM adapter bridge. Open/unmerged; full CI is still running.
- PR #1314: additional Primary source inventory clarification, merged to master.
- PR #1315: JSS1 staged-only owner-approval integration-test correction, merged into the #1286 working branch, not master.
- PR #1316: README conflict reconciliation between the Primary inventory and #1286 source extraction notes; open/unmerged.
- PR #1301: JSS2 Nigerian History owner-review packet. Open/unmerged and awaiting the owner's decision for that exact packet.
- PR #1299: Primary legacy-source crosswalk, already merged.
- PR #1300: JSS1 CRS owner decision record, already merged. Approval is limited to the exact reviewed package snapshot and includes the required Matthew 1:1–12 clarification condition.

PRs #1285 and #1286 both edit `backend/src/routes/learning.ts` and both introduce a migration numbered `0037`; the agreed integration order is #1285 first (retain its 0037), then #1286 with its migrations renumbered to 0038 and 0039. Both feature sets must be preserved. PR #1309 overlaps dependency manifests/lockfiles; its security fix must be integrated before the older curriculum branches can pass the dependency gate. Agent-owned branches are not overwritten or destructively rebased.


**Review authority:** the school owner is the curriculum content reviewer. Do not introduce a separate external subject-lead approval gate. The implementation team must complete source fidelity, factual, pedagogical, assessment, safeguarding and student-access verification; the owner then makes the package decision for the exact version.

## Completion rule

A class/subject is complete only when all of the following are evidenced for the exact package version:
1. official source and fingerprint verified;
2. correct class/subject/topic mapping, with source pages retained;
3. all required learning outcomes and objectives reconciled;
4. learner-ready lessons completed;
5. practice and assessment questions, answer keys and marking/explanation guidance completed and tested;
6. source reuse/attribution permissions verified;
7. owner decision recorded for the exact package snapshot;
8. authenticated student delivery, term/PIN rules and cross-student/class isolation tested;
9. only that approved package is exposed to students.

This matrix is a baseline to update as focused PRs merge. It deliberately does not call any class complete on the basis of topic rows alone.
