# JSS1/JSS2 Revised NERDC Completion — Outstanding Blockers

**Status: NOT COMPLETE.** Updated 2026-12-23 on branch `curriculum/jss1-agent1-content-completion-20261223`.

Completion requires every required subject and term to have verified revised-curriculum coverage and a tested route to student-facing lessons and assessments. None of the 132 class-subject-term rows meets that bar yet.

## Evidence state (distinct counts; 22 register rows per class)

| Measure | JSS1 | JSS2 |
|---|---:|---:|
| Source fingerprint verified (official manifest) + TOC/outcomes extracted | 5 | 2 |
| Earlier candidate sources with bytes/SHA-256 and cover identification; awaiting human review | 12 | 11 |
| Additional trade PDFs found in LMIS listing; candidate-only, not reviewer-confirmed | 6 | 5 |
| Topics extracted and approved | 0 | 0 |
| Lesson path / assessments / student access verified | 0 | 0 |

The 23 earlier candidates are in `JSS1_JSS2_CANDIDATE_SOURCE_MANIFEST.csv` with `reviewer_confirmed=NO`; they are not promoted to the official manifest until a reviewer signs off. PR #1117 adds 11 trade candidates (JSS1 trades 1–6; JSS2 trades 1, 2, 3, 4 and 6) from the correct LMIS listing routes. These are additional candidate discoveries, not yet fingerprint-verified curriculum coverage. The cover text confirms class and subject for all 11; edition is not visible in extracted text for JSS1 trades 2 (Fashion), 5 (Computer Hardware/GSM), and 6 (Horticulture), so those need OCR or human cover inspection. The 11 trade candidates are not counted in the earlier 12/11 row above.

## Blockers

1. **Source retrieval and candidate review.** The authoring sandbox cannot reach `nerdc.gov.ng` or `lmis.nerdcportals.com.ng` (network allowlist). Retrieval runs on GitHub Actions. Candidate output records URL, size, hash, page count and cover text. A candidate becomes verified only after a reviewer confirms class, subject and edition from the cover and the entry is added to the official fingerprint manifest. PR #1117's LMIS discovery supersedes the old incorrect assumption that trade PDFs would be at `/jN/necurrdc/17..45.pdf`; use `/viewer/j1_trades/N` and `/viewer/j2_trades/N`, with PDFs under the respective `/necurrdc/N.pdf` paths.
2. **Still-missing listings.** The official LMIS listing has no linked PDF for JSS2 Igbo (slot 4), Arabic (12), French (13), or JSS2 Computer Hardware/GSM trade (trade slot 5). The prior JSS2 direct probes returned 404 for the three core subjects. This is evidence that the listing currently has no link, not proof NERDC has no document. Ask the owner/NERDC for authoritative locations; do not substitute other subjects or editions. JSS1 trade PDFs have now been found; do not keep reporting all six JSS1 trades as missing.
3. **Reviewer sign-off.** The 23 earlier candidates and 11 new trade candidates still need reviewer confirmation. For JSS1 trade PDFs 2, 5 and 6, edition confirmation requires OCR or human cover inspection. Do not promote candidates to the official fingerprint manifest without review.
4. **Topic/outcome extraction.** No topics from the newly discovered trade PDFs have been extracted and approved. Complete subject-by-subject extraction with page references, preserving original wording and recording printed page separately from TOC page.
5. **Term allocation.** Existing registers record `term_allocation = NOT_SPECIFIED`. Unless a verified NERDC source or the owner assigns topics to terms, term coverage cannot be claimed. Terms are not inferred.
6. **Printed vs TOC page numbers.** Existing TOC registers hold a single `official_page` column. A separate printed-page-number field must be extracted from each PDF; not done yet.
7. **Performance objectives and content.** Most registered subjects remain at TOC/topic-outcome or source-identification stage. JSS1 Mathematics now has a separate 24-topic source extraction at `extraction/JSS1_MATHEMATICS_SOURCE_MATERIAL.json`; JSS1 English Studies, Mathematics, Physical & Health Education, and Social and Citizenship Studies have original incoming student-content drafts in PR #1247. These are not approved: detailed objective review, legacy reconciliation, school term allocation, assessment verification and student-route checks remain open. Topic extraction or a draft lesson alone does not establish delivery readiness.
8. **Legacy reconciliation.** The 369 JSS1 and 372 JSS2 legacy candidate topics have not been dispositioned against revised subjects (Basic Science vs Intermediate Science, Computer Studies vs Digital Technologies, Civic Education/Social Studies vs Social and Citizenship Studies, and so on). All rows are `NOT_REVIEWED`.
9. **Learner subject selection.** Subject-set rules (one Nigerian language, one religion, one trade, optional French/Arabic) need an owner decision on how the app records each learner's choices and which trade(s) the schools offer.
10. **Student route.** No tested route from verified source bundles to lessons and assessments exists for these subjects yet (`student_route_tested = NO`).
11. **Staging importer.** PR #1108 is merged to `master` (merge commit `292ffd60948a2aea30bbd772a52cef4677651950`). Migration 0025 and the staging-only importer are included; activation remains disabled. Reuse its schema and importer rather than duplicating staging infrastructure. No production import or activation has been performed.


## JSS1 Mathematics extraction update — 2026-12-23

The September 2025 JSS1 Mathematics PDF is now fingerprinted and its 24 topic pages have a structured source extraction. The extraction is kept separate from the generic generated/importer bundle directory and is recorded as `TOPIC_SOURCE_EXTRACTED` in the subject register. All three term rows remain `BLOCKED_TERM_ALLOCATION_NOT_VERIFIED`; no term/week placement is inferred, and the source has not been approved for student delivery.
