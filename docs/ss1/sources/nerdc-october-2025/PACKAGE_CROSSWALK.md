# SS1 October 2025 NERDC source-to-package crosswalk

**Status:** source registration and first-pass table-of-contents comparison only. This is not a revised-package approval, term allocation, lesson implementation, or import authorization.

## Source verification

- Owner-uploaded archive: `SS1.zip`
- SHA-256: `f47bea3a1d5d7fb9e5c4e3d0f73ef7b74f7341b57dcd0f30705dc117354bcab1`
- Size: 35,059,661 bytes
- Members: 30 PDF files
- Total PDF pages: 1,033
- PDF integrity and text extraction: all 30 members opened and produced non-empty text; the TOC pass identified 481 topic rows across the 30 files.
- The byte-level manifest remains `manifest.csv`; original PDFs and extracted full-document text are not committed.

The companion `topic-inventory-summary.csv` records each PDF's page count, TOC page, extracted topic-row count, subject-package mapping, and (where a same-subject package exists) its current package snapshot.

## Subject inventory

The upload contains 30 distinct subject titles.

**16 exact same-subject package matches:** Agricultural Science, Biology, Catering Craft Practices, Chemistry, Commerce, Economics, English Language, Financial Accounting, Food and Nutrition, French, Further Mathematics, Geography, Government, Literature-in-English, Mathematics, and Physics.

**14 subjects without an exact package in the current SS1 `subjects/` directory:** Marketing; Home Management; Visual Arts; Islamic Studies; Christian Religious Studies; Nigerian History; Crop Production and Horticulture; Computer Hardware and GSM Repairs; Beauty and Cosmetology; Livestock Farming; Fashion Design and Garment Making; Solar Photovoltaic System Installation and Maintenance; Digital Technologies; and Citizenship and Heritage Studies.

**Five existing SS1 packages not represented by a same-subject PDF in this upload:** Bookkeeping, Civic Education, Data Processing, Technical Drawing, and Yoruba. This is an inventory difference only; it is not a recommendation to remove those packages or add any of the 14 unmatched subjects.

## Existing package snapshot and topic comparison

The package metrics below were read from `master` at `17fcd2d31fc15fe74624a4b0eafaf7692446dce1`. “Coverage rows” are the existing package's legacy-source objective records, not proof that the revised October 2025 topic is already taught. “Lexical candidates” are a screening heuristic: a topic was counted when its token-set Jaccard similarity to an existing lesson title or coverage objective was at least 0.22. A low/no lexical match is a review lead, **not** a confirmed missing objective; a lexical match is **not** proof of equivalent coverage.

| Subject | Revised TOC topics | Package status | Existing lessons | Coverage rows | Open items | Blocking open items | Lexical candidates | Low/no match |
|---|---:|---|---:|---:|---:|---:|---:|---:|
| Agricultural Science | 15 | IMPLEMENTED | 47 | 77 | 100 | 1 | 5 | 10 |
| Biology | 20 | IMPLEMENTED | 48 | 104 | 124 | 0 | 6 | 14 |
| Catering Craft | 11 | IMPLEMENTED | 38 | 36 | 11 | 0 | 4 | 7 |
| Chemistry | 18 | PENDING | 9 | 83 | 13 | 9 | 12 | 6 |
| Commerce | 27 | PENDING | 1 | 57 | 21 | 16 | 7 | 20 |
| Economics | 15 | PENDING | 2 | 53 | 28 | 20 | 1 | 14 |
| English Language | 25 | IMPLEMENTED | 152 | 668 | 61 | 0 | 15 | 10 |
| Financial Accounting | 17 | PENDING | 2 | 33 | 16 | 12 | 1 | 16 |
| Food and Nutrition | 7 | PENDING | 0 | 36 | 12 | 10 | 0 | 7 |
| French | 7 | IMPLEMENTED | 40 | 55 | 10 | 0 | 3 | 4 |
| Further Mathematics | 20 | PENDING | 25 | 90 | 30 | 28 | 12 | 8 |
| Geography | 14 | PENDING | 21 | 142 | 39 | 24 | 7 | 7 |
| Government | 16 | PENDING | 21 | 307 | 296 | 125 | 14 | 2 |
| Literature-in-English | 16 | IMPLEMENTED | 27 | 52 | 4 | 0 | 4 | 12 |
| Mathematics | 12 | IMPLEMENTED | 27 | 80 | 19 | 0 | 8 | 4 |
| Physics | 18 | PENDING | 38 | 187 | 61 | 9 | 11 | 7 |

Seven of the 16 matching packages currently carry `IMPLEMENTED`; nine remain `PENDING`. Package implementation state is not content approval, verification, or student-readiness. The current contract keeps those gates separate.

### Priority review signals

- **Commerce, Economics, Financial Accounting, and Food and Nutrition** have very small or zero existing lesson counts against 27, 15, 17, and 7 revised TOC topics respectively. Their revised-source objective mapping needs early attention.
- **Government, Further Mathematics, Geography, Physics, and Chemistry** have substantial existing content but also blocking open items in their current packages. A topic-name match must not bypass those blockers.
- **Biology, English, Agricultural Science, and Catering Craft** have sizeable lesson inventories, but the revised TOCs introduce or foreground distinct topics and outcomes. They still need objective-level comparison before any revised coverage is claimed.
- **Literature-in-English** has revised set-text titles and literary topics that must be compared against the existing package's older set texts rather than assumed equivalent.
- **Digital Technologies** is a new exact subject gap. It should not be silently mapped to the existing Data Processing package.

## Source discrepancies retained

- The Nigerian History PDF filename/title says `NIGERIAN HISTORY SSS 1`, but its cover series label reads `NEW REVISED BASIC EDUCATION CURRICULUM`. This needs owner/source clarification; it has not been silently corrected.
- French and Further Mathematics use the cover label `NEW REVISED SENIOR SECONDARY EDUCATION CURRICULUM`; most other PDFs say `NEW REVISED SENIOR SECONDARY SCHOOL CURRICULUM`.
- Several filenames contain abbreviations or spelling/spacing variants (including `CATERINGCAFT`, `FA`, `FOOD&NUT`, and `fASHION`). The original filenames remain unchanged in the manifest.
- The Commerce TOC prints `Retain Trade`; do not silently rewrite it as `Retail Trade` without checking the source page.

## Boundaries and next work

1. Review each of the 481 extracted TOC topic rows against the actual PDF topic pages, including the stated learning outcomes, performance objectives, content, and competencies. The TOC extraction is a locator index, not a complete outcome audit.
2. For the 16 matched subjects, compare each revised objective with exact existing package source rows, lesson objectives, coverage entries, open items, and the prior SS1 audit. Classify each as supported, partial, new, conflicting, or unresolved with precise PDF page and legacy-source locators.
3. For the 14 unmatched subjects, prepare a separate subject-adoption decision record; do not create packages or database rows merely because a PDF exists.
4. Preserve the five unmatched legacy packages. Do not infer term/week allocations: the revised PDFs' TOCs do not specify school term/week placement.
5. Do not author or import lessons, change package approval/verification states, or run a database importer from this source intake alone. Any later implementation must follow `docs/ss1/contracts/CONTRACT.md` and the subject task queue.



## Topic-page and learning-outcome extraction — 2026-12-22

A second pass added `topic-outcome-index.csv`. It carries 481 TOC topics, their TOC page references, candidate PDF page locations, TOC theme, topic-page theme, and extracted learning-outcome text.

Extraction diagnostics:
- 481/481 topic rows have a candidate learning-outcome field extracted from the corresponding topic-page position.
- The index uses the TOC page offset, with a manual correction for the English “Antonyms and Synonyms” row after checking the topic page itself.
- 1/481 TOC topic-page number differs from the matching topic-page footer: English Language lists “Antonyms and Synonyms” at page 18, but the matching page is printed page 17; printed page 18 is “Collocation”.
- 10 rows have a strong TOC-theme versus topic-page-theme difference requiring review.
- All 20 Further Mathematics topic pages are internally labelled `SS 2`, although the uploaded filename and TOC identify the source as SS1. Treat this as a blocking source/class discrepancy until the owner confirms whether the PDF is mislabelled or contains the wrong class content.

The companion `PRIORITY_SUBJECT_RECONCILIATION.md` records first-pass detailed comparisons for Commerce, Economics, Financial Accounting, and Food and Nutrition. The outcome text is still an extraction aid, not a teacher-approved statement or verified objective-to-lesson mapping.

### Specific source discrepancies to resolve

1. **Agricultural Science:** TOC pages 3–4 place “Importance of Agriculture” and “Agricultural Laws and Reforms” under “Agricultural Management”; their topic-page headers say “Fundamentals of Agriculture”.
2. **English Language:** the TOC assigns “Antonyms and Synonyms” to printed page 18, but the matching topic page is printed page 17. Its topic-page theme is “Vocabulary Development”; the adjacent printed page 18 is “Collocation” under “Grammatical Accuracy”. Do not bind the wrong page's outcome to the topic.
3. **Chemistry:** the TOC places “Carbon and its compounds” under “The chemistry of life”; the topic page header says “The chemistry and the Environment”.
4. **Further Mathematics:** all 20 topic-page headers say `SS 2`; this is not consistent with the SS1 source title/TOC and must not be normalized away.
5. **Catering Craft:** the TOC theme cell is merged across “Catering for career prospects” and “Safety precautions”; the topic pages separate these themes. Preserve the topic-page theme rather than treating the merged TOC cell as one theme.

The extraction intentionally retains both TOC and topic-page fields so discrepancies remain visible. The outcome text is a candidate extraction, not a teacher-approved statement or verified objective-to-lesson mapping. No lesson package has been changed.
