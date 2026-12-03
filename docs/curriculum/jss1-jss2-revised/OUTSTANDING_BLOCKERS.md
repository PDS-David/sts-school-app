# JSS1/JSS2 Revised NERDC Completion — Outstanding Blockers

**Status: NOT COMPLETE.** Updated 2026-11-30 on branch `curriculum/jss1-jss2-revised-completion`.

Completion requires every required subject and term to have verified revised-curriculum coverage and a tested route to student-facing lessons and assessments. None of the 132 class-subject-term rows meets that bar yet.

## Evidence state (distinct counts; 22 register rows per class)

| Measure | JSS1 | JSS2 |
|---|---:|---:|
| Source fingerprint verified (official manifest) + TOC/outcomes extracted | 4 | 2 |
| Earlier candidate sources with bytes/SHA-256 and cover identification; awaiting human review | 12 | 11 |
| Additional trade PDFs downloaded/fingerprinted by CI; candidate-only, not in official manifest or reviewer-confirmed | 6 | 5 |
| Topics extracted and approved | 0 | 0 |
| Lesson path / assessments / student access verified | 0 | 0 |

The 23 earlier candidates are in `JSS1_JSS2_CANDIDATE_SOURCE_MANIFEST.csv` with `reviewer_confirmed=NO`; they are not promoted to the official manifest until a reviewer signs off. PR #1117 adds 11 trade candidates (JSS1 trades 1–6; JSS2 trades 1, 2, 3, 4 and 6) from the correct LMIS listing routes. The latest CI verification downloaded all 11 and recorded hashes, page counts, text extraction and OCR. Their hashes are not in the official fingerprint manifest, and none has human confirmation; they remain candidate-only, not verified curriculum coverage. Saved cover text names class and subject for all 11, but `class_subject_check=NOT_ASSESSED`. OCR reads a September 2025 clue for all 11, but no edition is established. The 11 trade candidates are not counted in the earlier 12/11 row above. The generated coverage report now marks their 33 class-subject-term rows as `CANDIDATE_RETRIEVED_UNVERIFIED` / `BLOCKED_CANDIDATE_REVIEW_AND_EDITION_UNVERIFIED`; it leaves JSS2 trade slot 5 blocked as not retrieved.

## Blockers

1. **Source retrieval and candidate review.** The authoring sandbox cannot reach `nerdc.gov.ng` or `lmis.nerdcportals.com.ng` (network allowlist). Retrieval runs on GitHub Actions. Candidate output records URL, size, hash, page count and cover text. A candidate becomes verified only after a reviewer confirms class, subject and edition from the cover and the entry is added to the official fingerprint manifest. PR #1117's LMIS discovery supersedes the old incorrect assumption that trade PDFs would be at `/jN/necurrdc/17..45.pdf`; use `/viewer/j1_trades/N` and `/viewer/j2_trades/N`, with PDFs under the respective `/necurrdc/N.pdf` paths.
2. **Still-missing listings.** The official LMIS listing has no linked PDF for JSS2 Igbo (slot 4), Arabic (12), French (13), or JSS2 Computer Hardware/GSM trade (trade slot 5). The prior JSS2 direct probes returned 404 for the three core subjects. This is evidence that the listing currently has no link, not proof NERDC has no document. Ask the owner/NERDC for authoritative locations; do not substitute other subjects or editions. JSS1 trade PDFs have now been found; do not keep reporting all six JSS1 trades as missing.
3. **Reviewer sign-off.** The 23 earlier candidates and 11 new trade candidates still need human confirmation. The latest verification run records all 40 URL-bearing candidates as `human_review=NO`, `class_subject_check=NOT_ASSESSED`, and `approval_status=NOT_APPROVED`. OCR reads September 2025 for the 11 trade candidates, including JSS1 trades 2, 5 and 6, but this is a date clue only and does not establish edition. A reviewer must inspect the covers and confirm class, subject and edition before promotion to the official fingerprint manifest.
4. **Topic/outcome extraction.** No topics from the newly discovered trade PDFs have been extracted and approved. Complete subject-by-subject extraction with page references, preserving original wording and recording printed page separately from TOC page.
5. **Term allocation.** Existing registers record `term_allocation = NOT_SPECIFIED`. Unless a verified NERDC source or the owner assigns topics to terms, term coverage cannot be claimed. Terms are not inferred.
6. **Printed vs TOC page numbers.** Existing TOC registers hold a single `official_page` column. A separate printed-page-number field must be extracted from each PDF; not done yet.
7. **Performance objectives and content.** Existing registers hold topic-level outcomes only. Detailed performance objectives and instructional content are not extracted for any subject. Topic outcomes alone are not lesson-ready.
8. **Legacy reconciliation.** The 369 JSS1 and 372 JSS2 legacy candidate topics have not been dispositioned against revised subjects (Basic Science vs Intermediate Science, Computer Studies vs Digital Technologies, Civic Education/Social Studies vs Social and Citizenship Studies, and so on). All rows are `NOT_REVIEWED`.
9. **Learner subject selection.** Subject-set rules (one Nigerian language, one religion, one trade, optional French/Arabic) need an owner decision on how the app records each learner's choices and which trade(s) the schools offer.
10. **Student route.** No tested route from verified source bundles to lessons and assessments exists for these subjects yet (`student_route_tested = NO`).
11. **Staging importer.** PR #1108 is merged to `master` (merge commit `292ffd60948a2aea30bbd772a52cef4677651950`). Migration 0025 and the staging-only importer are included; activation remains disabled. Reuse its schema and importer rather than duplicating staging infrastructure. No production import or activation has been performed.

> Update (Task 4 reconciliation): see `TRADE_PDF_RECONCILIATION.md`. OCR of pages 1-3 now exists for all 11 trade PDFs and reads September 2025, but that is a clue only; edition remains UNRESOLVED pending reviewer cover inspection. Nothing is approved or student-ready.
