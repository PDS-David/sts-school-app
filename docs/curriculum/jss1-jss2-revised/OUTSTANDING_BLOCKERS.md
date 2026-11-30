# JSS1/JSS2 Revised NERDC Completion — Outstanding Blockers

**Status: NOT COMPLETE.** Updated 2026-11-30 on branch `curriculum/jss1-jss2-revised-completion`.

Completion requires every required subject and term to have verified revised-curriculum coverage and a tested route to student-facing lessons and assessments. None of the 132 class-subject-term rows meets that bar yet.

## Evidence state (distinct counts; 22 register rows per class)

| Measure | JSS1 | JSS2 |
|---|---|---|
| Source fingerprint verified (official manifest) + TOC/outcomes extracted | 4 | 2 |
| Source discovered, bytes/SHA-256 recorded, cover class/subject/edition identified by text + OCR, **no human review yet** | 12 | 11 |
| No source found | 6 (six trades) | 9 (Igbo, French, Arabic, six trades) |
| Topics extracted and approved | 0 | 0 |
| Lesson path / assessments / student access verified | 0 | 0 |

"Verified" means URL, byte size and SHA-256 match `NERDC_OFFICIAL_PDF_FINGERPRINTS.csv`. The 23 additional sources are in `JSS1_JSS2_CANDIDATE_SOURCE_MANIFEST.csv` with `reviewer_confirmed=NO`; they are not promoted to the official manifest until a reviewer signs off. JSS2 slots 4, 12 and 13 return HTTP 404 (the JSS1-analogous slots are Igbo, Arabic, French); subjects are not assumed from numbering.

## Blockers

1. **Source retrieval.** The authoring sandbox cannot reach `nerdc.gov.ng` or `lmis.nerdcportals.com.ng` (network allowlist). Retrieval runs on GitHub Actions via `jss12-revised-source-discovery.yml`. Its output is candidate-only: PDF URL, size, hash, page count, cover text. A candidate becomes verified only after a reviewer confirms class, subject and edition from the cover and the entry is added to the fingerprint manifest.
2. **Missing sources.** No PDF found for the six trades in either class (probe covered `/jss_N/necurrdc/1..45.pdf` only; trade documents may use another path or not be published), nor for JSS2 Igbo, French and Arabic. Escalate: confirm with the owner or NERDC where these are published. They must not be substituted.
2a. **Reviewer sign-off** is outstanding for the 23 cover-identified sources, and topic/outcome extraction has not started for them.
3. **Term allocation.** Existing registers record `term_allocation = NOT_SPECIFIED`. Unless a verified NERDC source or the owner assigns topics to terms, term coverage cannot be claimed. Terms are not inferred.
4. **Printed vs TOC page numbers.** Existing TOC registers hold a single `official_page` column. A separate printed-page-number field must be extracted from each PDF; not done yet.
5. **Performance objectives and content.** Existing registers hold topic-level outcomes only. Detailed performance objectives and instructional content are not extracted for any subject. Topic outcomes alone are not lesson-ready.
6. **Legacy reconciliation.** The 369 JSS1 and 372 JSS2 legacy candidate topics have not been dispositioned against revised subjects (Basic Science vs Intermediate Science, Computer Studies vs Digital Technologies, Civic Education/Social Studies vs Social and Citizenship Studies, and so on). All rows are `NOT_REVIEWED`.
7. **Learner subject selection.** Subject-set rules (one Nigerian language, one religion, one trade, optional French/Arabic) need an owner decision on how the app records each learner's choices and which trade(s) the schools offer.
8. **Student route.** No tested route from verified source bundles to lessons and assessments exists for these subjects yet (`student_route_tested = NO`).
9. **PR #1108** (importer for verified NERDC source material) is open. This branch does not modify its files; the bundle schema it targets should be reused rather than duplicated.
