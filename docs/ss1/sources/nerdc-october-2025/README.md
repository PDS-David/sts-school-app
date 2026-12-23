# SS1 NERDC owner-upload intake — October 2025

This is a source receipt and fingerprint manifest for the owner-uploaded `SS1.zip` archive. It is deliberately separate from the legacy source archive at `docs/ss1/sources/SSS1-original.zip` (61 DOC/DOCX members). It does not replace that archive, existing reviewed packages, or the prior SS1 audit.

## Verified archive

- Archive: `SS1.zip`
- SHA-256: `f47bea3a1d5d7fb9e5c4e3d0f73ef7b74f7341b57dcd0f30705dc117354bcab1`
- Archive size: 35,059,661 bytes
- PDF members: 30
- Total PDF pages: 1,033
- Total extracted text: 3,874,509 characters
- Publication date printed on the covers: October 2025
- All 30 PDFs passed `pdfinfo` page-count inspection and full-document `pdftotext -layout` extraction with non-empty text.

Per-file byte sizes, page counts, SHA-256 hashes, extracted-text character counts, cover titles, cover-series labels, and repository package mappings are in `manifest.csv`.

## Initial package crosswalk

The 30 PDFs represent 30 distinct subject titles. Sixteen have a same-subject package in the current SS1 repository:

`agricultural-science`, `biology`, `catering-craft`, `chemistry`, `commerce`, `economics`, `english`, `financial-accounting`, `food-and-nutrition`, `french`, `further-mathematics`, `geography`, `government`, `literature`, `mathematics`, and `physics`.

Fourteen have no exact subject package in the current SS1 `subjects/` directory: Marketing; Home Management; Visual Arts; Islamic Studies; Christian Religious Studies; Nigerian History; Crop Production and Horticulture; Computer Hardware and GSM Repairs; Beauty and Cosmetology; Livestock Farming; Fashion Design and Garment Making; Solar Photovoltaic (PV) System Installation and Maintenance; Digital Technologies; and Citizenship and Heritage Studies.

Five existing SS1 packages are not represented by a same-subject PDF in this upload: Bookkeeping, Civic Education, Data Processing, Technical Drawing, and Yoruba. This is an inventory comparison only; it does not establish that any subject should be removed, added to the active curriculum, or imported.

## Source discrepancies preserved

- The Nigerian History file names `NIGERIAN HISTORY SSS 1` but its cover series reads `NEW REVISED BASIC EDUCATION CURRICULUM`. This is recorded as printed, not silently corrected.
- Some filenames use abbreviations or contain spelling/spacing variants (for example `CATERINGCAFT`, `FA`, `FOOD&NUT`, and `fASHION`). Original filenames are retained in the manifest; subject names come from PDF cover text.
- The cover series label varies slightly in two PDFs: French and Further Mathematics say `NEW REVISED SENIOR SECONDARY EDUCATION CURRICULUM`; most say `NEW REVISED SENIOR SECONDARY SCHOOL CURRICULUM`.

## Scope and next steps

This commit records source identity and a first-pass subject crosswalk only. It does not infer term/week allocations, generate lesson content, approve any existing package, or write to a database. The next review must extract each PDF's actual contents/scheme structure and compare its stated learning outcomes/topics against the matching legacy package and prior audit, while preserving the distinction between the October 2025 revised curriculum and the legacy materials.

## First-pass topic and package comparison — 2026-12-22

The initial TOC extraction and subject-package comparison are now recorded in:

- `topic-inventory-summary.csv` — 30 source PDFs, page counts, TOC page locations, extracted topic-row counts, subject mapping, and current package snapshot metrics.
- `PACKAGE_CROSSWALK.md` — the 16/14/5 subject crosswalk, current package status and gap signals, lexical-screen method and limits, preserved source discrepancies, and next-stage review requirements.

The TOC pass identified 481 topic rows across all 30 PDFs. It is a locator/index pass only: it does not replace reading each topic's detailed learning outcomes, performance objectives, content, competencies, teaching activities, and evaluation guide on the referenced PDF pages. The row-level extraction remains a working artifact; the committed summary preserves source-level counts and the audit findings.

The revised curriculum's term/week allocation is not inferred. No subject package, approval state, database record, or deployment was changed by this comparison.

## Priority subject source-page visual and objective-count checks — 2026-12-22

The original PDF pages for the four priority crosswalks have now been visually inspected. Their numbered performance-objective entries were independently counted from the PDF text layer and checked against each topic's crosswalk list.

| Priority subject | Topic pages/groups checked | Source objectives | Crosswalk objectives | Legacy source members hash-verified |
|---|---:|---:|---:|---:|
| Commerce | 27 | 143 | 143 | 3 |
| Economics | 15 | 63 | 63 | 3 |
| Financial Accounting | 17 | 87 | 87 | 3 |
| Food and Nutrition | 7 | 33 | 33 | 3 |
| **Total** | **66** | **326** | **326** | **12** |

All 12 First-, Second- and Third-Term legacy source members for these four subjects were extracted and independently hashed; every hash matches its corresponding package `sources[]` record. The source-alias approvals remain pending where the package records require owner confirmation.

This confirms topic-page counts, source locators and legacy source-member identity for these four priority subjects. It does not establish word-for-word accuracy for every transcribed objective or equivalence to legacy lesson bodies, package coverage and assessments. Those detailed comparisons, the remaining 12 subject matches, and owner decisions for the 14 unmatched subjects remain open. Source pagination anomalies and duplicate/continuation pages are recorded in the individual crosswalks.

## Commerce objective-to-legacy evidence mapping — 2026-12-22

All 27 revised NERDC Commerce topics now have an objective-level evidence/disposition section in `COMMERCE_OBJECTIVE_CROSSWALK.md`. Each objective is compared with the hash-verified legacy term/week material and any available assessment evidence; dispositions distinguish direct content overlap, partial/contextual overlap and missing practical or knowledge coverage.

The crosswalk records specific gaps including the missing Week Ten transportation-documents body, the Week Three export-procedure scheme/body mismatch, missing digital/practical competencies, and topics with no substantive legacy source. This is a reconciliation record, not approval to import or deliver content. The Commerce package JSON and database were not changed; its existing Occupations lesson remains `content_approval: PENDING` and `verification: DEFERRED`, and source-alias owner approvals remain pending.

All four priority subjects now have objective-level legacy evidence crosswalks: Commerce 27 topics/143 objectives; Economics 15/63; Financial Accounting 17/87; Food and Nutrition 7/33. Together, 66 topics and 326 performance objectives have been mapped to the hash-verified term sources and available assessment evidence. This establishes source correspondence and gaps only; it does not certify current package lessons, teacher approval or delivery readiness. The remaining 12 matching subjects and owner decisions for the 14 unmatched subjects remain open.

## Topic-page extraction update — 2026-12-22

The row-level `topic-outcome-index.csv` now records 481 TOC topics, candidate PDF page locations, and 481 extracted learning-outcome fields, retaining both TOC themes and topic-page themes. One TOC/footer page-number mismatch is flagged and manually mapped to the correct English topic page; ten theme differences require review. All 20 Further Mathematics topic pages are labelled SS2 internally despite the SS1 filename/TOC. These are source-review blockers, not grounds to rewrite or import content.

The priority subject comparison is recorded in `PRIORITY_SUBJECT_RECONCILIATION.md` for Commerce, Economics, Financial Accounting, and Food and Nutrition.


## Biology objective-level reconciliation — 2026-12-23

The Biology source PDF's 20 topic pages have been visually inspected and its 78 numbered performance objectives have been extracted and checked against the objective column on the page images. `BIOLOGY_OBJECTIVE_CROSSWALK.md` records each objective, the exact printed/PDF page locator, current package evidence and its disposition. The first-pass result is 12 SUPPORTED, 36 PARTIAL and 30 UNRESOLVED. The crosswalk does not assign new terms/weeks because the revised NERDC PDF has no term schedule; the legacy school scheme remains the scheduling reference pending owner approval. The existing Biology package remains unchanged and its approval/verification gates are not promoted by this audit.
