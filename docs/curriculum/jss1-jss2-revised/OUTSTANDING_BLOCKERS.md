# JSS1/JSS2 Revised NERDC Completion — Outstanding Blockers

**Status: NOT COMPLETE.** Updated 2026-11-30 on branch `curriculum/jss1-jss2-revised-completion`.

Completion requires every required subject and term to have verified revised-curriculum coverage and a tested route to student-facing lessons and assessments. None of the 132 class-subject-term rows meets that bar yet.

## Evidence state (distinct counts)

| Measure | JSS1 | JSS2 |
|---|---|---|
| Register rows (required, choice-group options, optional) | 22 | 22 |
| Subjects with SHA-256-verified official PDF | 4 (English Studies, PHE, CRS, Social & Citizenship) | 2 (English Studies, Nigerian History) |
| Subjects with no retrieved source | 18 | 20 |
| Topics approved for production | 0 | 0 |

Verified means: URL, byte size and SHA-256 match `NERDC_OFFICIAL_PDF_FINGERPRINTS.csv`. It does not mean topics are approved or lesson-ready.

## Blockers

1. **Source retrieval.** The authoring sandbox cannot reach `nerdc.gov.ng` or `lmis.nerdcportals.com.ng` (network allowlist). Retrieval runs on GitHub Actions via `jss12-revised-source-discovery.yml`. Its output is candidate-only: PDF URL, size, hash, page count, cover text. A candidate becomes verified only after a reviewer confirms class, subject and edition from the cover and the entry is added to the fingerprint manifest.
2. **Missing subjects.** JSS1 and JSS2 PDFs are not yet identified for Mathematics, Nigerian Languages (Hausa/Igbo/Yoruba), Intermediate Science, Digital Technologies, Islamic Studies, Cultural & Creative Arts, Business Studies, the six trades, French and Arabic; plus JSS1 Nigerian History and JSS2 CRS / PHE / Social and Citizenship Studies.
3. **Term allocation.** Existing registers record `term_allocation = NOT_SPECIFIED`. Unless a verified NERDC source or the owner assigns topics to terms, term coverage cannot be claimed. Terms are not inferred.
4. **Printed vs TOC page numbers.** Existing TOC registers hold a single `official_page` column. A separate printed-page-number field must be extracted from each PDF; not done yet.
5. **Performance objectives and content.** Existing registers hold topic-level outcomes only. Detailed performance objectives and instructional content are not extracted for any subject. Topic outcomes alone are not lesson-ready.
6. **Legacy reconciliation.** The 369 JSS1 and 372 JSS2 legacy candidate topics have not been dispositioned against revised subjects (Basic Science vs Intermediate Science, Computer Studies vs Digital Technologies, Civic Education/Social Studies vs Social and Citizenship Studies, and so on). All rows are `NOT_REVIEWED`.
7. **Learner subject selection.** Subject-set rules (one Nigerian language, one religion, one trade, optional French/Arabic) need an owner decision on how the app records each learner's choices and which trade(s) the schools offer.
8. **Student route.** No tested route from verified source bundles to lessons and assessments exists for these subjects yet (`student_route_tested = NO`).
9. **PR #1108** (importer for verified NERDC source material) is open. This branch does not modify its files; the bundle schema it targets should be reused rather than duplicated.
