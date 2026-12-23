# JSS 2 — Validation report

Import-preparation contribution only. No database was accessed or modified.

## Scope discovered

- Archive: `JSS_2-20260507T071102Z-3-001.zip` (46 members; 3 of them are nested term zips that were expanded and compared).
- Class identified automatically: **JSS 2** (all file paths, headers and week-lists say JSS 2 / JSS TWO). No other class present.
- Terms: 1st, 2nd and 3rd Term. Source files: 43 top-level files (41 DOCX/DOC readable, 1 corrupt DOCX, 1 PPTX) plus 42 files inside the nested zips.
- Subjects extracted: **14**. Topic rows importer-parsed: **372** (1st 114, 2nd 133, 3rd 125). 11 further rows (Computer Studies 1st Term scheme) extracted from the PPTX are **held**, not import-ready.

## Topic counts by subject and term (importer-ready)

| Subject | T1 | T2 | T3 | Total | In 24-subject secondary catalogue |
|---|--:|--:|--:|--:|---|
| Agricultural Science | 6 | 9 | 5 | 20 | yes |
| Basic Science | 9 | 10 | 9 | 28 | no |
| Basic Technology | 10 | 11 | 9 | 30 | no |
| Business Studies | 10 | 10 | 9 | 29 | no |
| Civic Education | 10 | 10 | 6 | 26 | yes |
| Computer Studies | 0 | 9 | 8 | 17 | yes |
| Cultural & Creative Arts | 11 | 9 | 10 | 30 | no |
| English Language | 4 | 9 | 11 | 24 | yes |
| French | 9 | 9 | 9 | 27 | yes |
| Home Economics | 9 | 11 | 10 | 30 | no |
| Mathematics | 9 | 7 | 6 | 22 | yes |
| Physical & Health Education | 8 | 9 | 11 | 28 | yes |
| Social Studies | 9 | 10 | 10 | 29 | no |
| Yoruba | 10 | 10 | 12 | 32 | yes |
| **Total** | **114** | **133** | **125** | **372** | |

Held (not import-ready): Computer Studies 1st Term, 11 scheme rows from `E- note Jss 2.pptx`.

## Checks performed

| Check | Result |
|---|---|
| Every subject in archive represented | 14 subjects represented. Computer Studies 1st Term has **no importer-readable source** (PPTX only, held). |
| All readable files processed | 41 of 41 DOCX/DOC files parsed. **2 files not processed by the importer**: corrupt `2 MATHEMATICS.docx` (unreadable), `E- note Jss 2.pptx` (unsupported format; read separately with extract-text for the held rows). |
| Independent re-extraction | All files re-extracted with mammoth/word-extractor; per-file week markers compared with importer sections. Differences are listed in `topic_inventory.csv` flags and `subject_coverage_report.csv`. |
| Order / sequence | `order_index` is contiguous 1..n in every one of the 41 class/subject/term buckets; record ids unique. Source order preserved. |
| Missing weeks | Reported per subject/term in `subject_coverage_report.csv` (within observed range, and Weeks up to 12 not supplied). Many sources stop at Week 10 or have no Revision/Exam weeks; this is reported, not filled. |
| Exact duplicates | Nested-zip copies: 41 of 42 are byte-identical to the top-level copy. Within rows: one identical-content pair (Home Economics 2nd/3rd Term "REVISION OF LAST TERM'S WORK" — a short placeholder row). Importer reported no duplicate-content blocker. |
| Possible duplicates | Repeated titles across/within terms (e.g. Yoruba "EKA ISE: EDE/ASA" strand headings, Home Economics "Care of family clothing…", PHE "Tennis", Basic Technology "Angles") are listed in HANDOVER.md; content differs, none altered. |
| Conflicting versions | `ENOTE SOCIAL STUDIES JSS2 1ST TERM.docx`: top-level (2025) differs from nested-zip (2023). Top-level is the revised edition and is the one the existing importer rule is keyed to. Owner to confirm. |
| Exam-prep classification | JSS 2 is normal instruction in all three terms. All rows: `delivery_mode=normal_instruction`, `is_exam_preparation=no`. "Revision"/"Examination" week entries (20 rows) are tagged `revision_or_exam_placeholder`, not exam-prep curriculum. |
| Import-ready structure | `import_ready/JSS2_dryrun_inventory.csv` header is identical to the existing `docs/curriculum/20261129-secondary-audit/JSS3_dryrun_inventory.csv`. Rows are the output of the repository's own `backend/src/db/ingestTopics.ts` (dry-run, no `--yes`, no DB connection), including the existing reviewed JSS 2 resolutions (`jss2CurriculumResolutions.ts`). |

## Importer dry-run

Command (dry-run only):
`cd backend && npx tsx src/db/ingestTopics.ts --root <extracted archive> --school-code secondary`

Result at the original intake: 372 rows parsed from 41 files, 14 subjects, **AUDIT BLOCKED** by two conditions: 1 file failed to read (`2 MATHEMATICS.docx`) and 1 unsupported format (`E- note Jss 2.pptx`). The corrupt Mathematics companion now has an exact-fingerprint, exact-term, exact-basename exclusion in `backend/src/db/jss2CurriculumResolutions.ts`; it is not replaced with invented content. The PPTX remains unsupported and held. No duplicate, fallback-subject, collision or suspicious-title blockers were reported in the original audit. Log: `import_ready/importer_dryrun_log.txt`.
Also: 24 rows have source text under 60 characters (scheme-style entries, mostly Revision/Examination weeks and short PHE/Basic Technology items); importer reports them as spot-check items.

## Existing tests run

Run with a scratch dependency install outside the repo (the full `npm ci` failed because `cdn.sheetjs.com` is unreachable from this sandbox).

| Test file | Result |
|---|---|
| `tests/ingest-subject-canonicalization.test.mts` | 5/5 pass |
| `tests/ingest-class-folder-conflict.test.mts` | 7/7 pass |
| `tests/ingest-cross-class-duplicate.test.mts` | 5/5 pass |

Not run: full `npm test`, typecheck and DB-backed suites (dependencies not fully installable here; DB suites need a database and were deliberately not run). This PR changes no code, so they are unaffected.

## Completeness statement

**The JSS 2 package is NOT complete.** Unresolved: Computer Studies 1st Term source (PPTX held), corrupt Mathematics file, English 1st Term (Weeks 2–5 only), and the week-label anomalies listed in HANDOVER.md. Nothing was invented or silently omitted.

## Safety

No production or other database connection was made, no credentials other than a GitHub token for pushing the branch were used, no migrations/seeds/imports were run, nothing was deployed or merged.

## Agent 1 follow-up — 2026-12-23

The 162-byte zero-filled Mathematics companion is fingerprint-dispositioned as an unusable duplicate/companion, while the valid sibling `JSS 2 MATHEMATICS.docx` supplies the nine T1 Mathematics rows. The importer now skips only the file with the exact basename, 1st-Term location and SHA-256 recorded in `source_reconciliation.csv`. A regression suite verifies exact-match exclusion and rejects changed bytes, a different term and a different filename.

The original ZIP is not mounted in this follow-up execution environment, so the importer has **not** been rerun against the archive after this change. Consequently, the expected reduction from two audit blockers to one is not reported as a verified run. The original Computer Studies PPTX remains unsupported by the importer, but its source text has since been extracted from the fingerprint-verified archive. The extraction covers all 94 slides and 454 paragraph/table-row items. A 10-lesson authored-equivalent draft package, 30-row objective register, alignment register and revision/assessment draft now exist. Visual review of slide imagery and subject-lead approval remain open; the extracted text is not import-ready.

## Computer Studies T1 source recovery and draft package — 2026-12-23

- The source ZIP SHA-256 and PPTX member SHA-256 were checked by the new GitHub Actions extraction workflow before processing.
- All 94 slides were traversed in presentation order; 454 text paragraphs/table rows were emitted. Slide 1 is retained as an explicitly empty-text slide. The extraction notes that visual assets and animations are not represented.
- Ten lesson drafts cover the source's instructional slide sequence, with 30 stable objective IDs. All objectives are labelled authored equivalents, extensions, updates or corrections—not verbatim NERDC objectives.
- Week 9 remains an explicit scheme/lesson conflict. The scheme says “Conversion of Number Bases”; slides 76–84 teach binary addition, subtraction and multiplication.
- The package includes an authored revision/assessment draft and answer guide. These are not official examination materials.
- Factual clarifications include decimal versus binary storage prefixes (NIST/IEC), architecture-dependent word size and qualified ROM behaviour.
- The original PPTX itself remains unsupported by the importer. No DOCX conversion, importer rows, database writes or student-facing release are claimed.
- Subject-lead review, visual inspection of all slide figures, local equipment/safety review and approval of the Week 9 mapping remain outstanding.

## English Studies NERDC source package — 2026-12-23

- Official September 2025 JSS 2 English Studies PDF: 34 pages; recorded SHA-256 `4f845ccc7fffe91185b14488bdb3c3763dd9cb978ed29d98a085a66732c00037`.
- Official topic index: 20 topics, printed pages 1–20 (physical PDF pages 13–32).
- Draft package: 20 topic lesson files, 49 unique paraphrased source-objective IDs, page-level source locators, school-note crosswalk and a 20-topic assessment bank.
- NERDC term allocation is `NOT_SPECIFIED`; no school term or week was inferred from topic order.
- The original school English DOCX contains a 13-week scheme table (Weeks 1–11 and Weeks 12–13 examination) but only four detailed lesson sections (Weeks 2–5). The scheme-only entries for Weeks 1 and 6–9 and the revision/test/examination placeholders for Weeks 10–13 are preserved in the crosswalk. The detailed sections are available in `english-t1-school-source-extract.md`.
- **T1 detailed lesson coverage remains incomplete:** the school scheme lists Weeks 1–13, but detailed lesson notes are supplied only for Weeks 2–5. Weeks 1 and 6–9 have scheme topics without full lesson notes; Weeks 10–11 are revision/test placeholders and Weeks 12–13 are an examination placeholder. The NERDC topic package supplies subject-level content but does not by itself decide which topics the school intends to teach in each term/week.
- Subject-lead review, detailed school-source comparison, term/week allocation, assessment approval and evidence/completion register sign-off remain open.

## Nigerian History NERDC source package — 2026-12-23

- Official September 2025 NERDC JSS 2 Nigerian History PDF: 20 pages; recorded SHA-256 `c38882f938eb5bf2e9ffe31b0496f612270f72d5e3e5fa04b9c15b31ca16f048`.
- Official topic index: seven topics, printed pages 1–7 (physical PDF pages 12–18); term allocation is `NOT_SPECIFIED`.
- Draft package: seven topic lesson files, 29 paraphrased objective IDs with source page locators, seven-row alignment register and 16 assessment prompts.
- The subject is not currently present as an active subject in the JSS2 school coverage register. School offering, teacher availability and term/week allocation must be confirmed before treating the package as an active school curriculum.
- Historical accuracy note: ancient Ghana/Wagadu is distinguished from the modern Republic of Ghana; historical rise/decline explanations are multi-causal and approximate.
- Subject-lead review, school offering decision, local resource suitability and assessment approval remain open.
