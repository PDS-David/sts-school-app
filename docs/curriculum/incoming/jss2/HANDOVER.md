# JSS 2 curriculum import — HANDOVER

**Import-preparation contribution only.** Nothing here has been imported, approved or verified by a subject expert. No database was touched.

## What this is
- Class discovered automatically from `JSS_2-20260507T071102Z-3-001.zip`: **JSS 2** only (1st, 2nd, 3rd Term).
- 14 subjects, **372 importer-ready topic rows** (1st 114 / 2nd 133 / 3rd 125), plus **11 held rows** (Computer Studies 1st Term, from a PPTX the importer cannot read).
- JSS 2 is normal instruction in all three terms (no exam-prep split applies; Revision/Examination week entries are tagged as placeholders).
- Rows were produced by the repo's own importer (`backend/src/db/ingestTopics.ts`, dry-run) so they match existing conventions, including the reviewed rules in `jss2CurriculumResolutions.ts`.

## Files
| File | Purpose |
|---|---|
| `topic_inventory.csv` / `.json` | Every topic (372 + 11 held) with source file, section, hash, flags, delivery mode |
| `subject_coverage_report.csv` | Per subject/term counts, weeks covered, gaps, notes |
| `source_reconciliation.csv` | Every source file and nested-zip copy: hash, status, duplicate/conflict relation |
| `validation_report.md` | Checks, test results, completeness statement |
| `import_ready/JSS2_dryrun_inventory.csv` | Same header as `20261129-secondary-audit/JSS3_dryrun_inventory.csv` |
| `import_ready/JSS2_import_rows.json` | Same rows as JSON with source hash and text length (DB-aligned: class_name, subject, term_label, order_index, title) |
| `import_ready/held_not_import_ready.csv` | The 11 PPTX rows, **not** import-ready |
| `import_ready/importer_dryrun_log.txt` | Full importer dry-run output |
| `manifest.sha256` | SHA-256 of every file in this directory |

Source documents are **not** committed (existing audit packages keep hashes only). The importer must be run against the original archive; hashes are in `source_reconciliation.csv`.

## Blockers (the importer reports AUDIT BLOCKED until resolved)
1. `JSS2 1ST TERM_/ 2 MATHEMATICS.docx` — 162 bytes, mostly zero bytes, not a valid DOCX. No content recoverable. Mathematics 1st Term content comes from `JSS 2 MATHEMATICS.docx` (9 rows, Weeks 1&2–10). Decision: confirm the corrupt file can be ignored or supply a good copy.
2. `JSS2 1ST TERM_/E- note Jss 2.pptx` — Computer Studies 1st Term e-note (94 slides; 12-week scheme + lesson slides). PowerPoint is unsupported by the importer ("no new parser here"). Decision: convert to DOCX and review, or exclude. Computer Studies 1st Term currently has 0 importable rows.

## Gaps and anomalies (reported, NOT corrected)
- **English Language 1st Term**: lesson notes for Weeks 2–5 only (4 rows).
- **English 2nd Term**: two sections both labelled WEEK TWO (orders 2 and 3), no Week 3 — likely a mislabel; owner/teacher to confirm.
- **Computer Studies 2nd Term**: two sections labelled WEEK 5, no Week 6 — likely mislabel.
- **PHE 1st Term**: first section labelled `WEEK 0`; Week 1 and Week 8 not supplied.
- **Home Economics 1st Term**: sections labelled Weeks 2/3 and 3/4 overlap; Week 1 not supplied.
- **Social Studies 1st Term**: source begins at Week 2 (preamble/scheme cut by the existing rule); Week 1 not supplied. Conflicting versions exist (below).
- **Agricultural Science 3rd Term**: 5 sections only (1, 2, 3-4, 5-6, 8-9); Week 7 gap.
- **Civic Education 3rd Term**: 6 sections (Weeks 2–9); Week 1 not supplied.
- **Basic Science 1st Term**: Week 6 absent. **Basic Technology 3rd Term**: Weeks 3, 6, 7 absent. **Mathematics 2nd Term**: Week 1 absent, 7 rows. **Mathematics 3rd Term**: 6 rows (Weeks 1-2 … 8-9). **Yoruba 3rd Term**: Week 4 absent; three sections share Week 11 & 12.
- Most subjects stop at Week 10 or 12; Weeks 11–12 (Revision/Exam) are often absent. See `subject_coverage_report.csv`.
- 24 rows have very short source text (<60 chars) and 20 are Revision/Examination placeholders — confirm whether placeholder rows should be imported as topics.
- 39 titles begin with `;` / `.` (e.g. Basic Technology); `topic_title_clean` is provided in the inventory, but import-ready files keep the importer's exact parse.
- Yoruba titles are strand headings (`EKA ISE: EDE/ASA/LITIRESO`), not topic names; the specific topic sits inside the content. Subject-expert decision on titles.
- Identical-content pair: Home Economics 2nd/3rd Term "REVISION OF LAST TERM'S WORK" (short placeholder).

## Conflicting versions
`ENOTE SOCIAL STUDIES JSS2 1ST TERM.docx`: top-level file (modified 2025-09-15, 17,842 chars) is a revised edition of the 2023 copy inside the nested zip (adds a full Week 2 note, edited wording, different heading structure). The dry-run used the top-level copy (matches existing importer rule). Owner to confirm.
All other 41 nested-zip copies are byte-identical to the top-level copies (the nested copies lack the corrupt Mathematics file).

## Owner / subject-expert decisions needed
1. Corrupt Mathematics file: ignore or replace.
2. Computer Studies 1st Term PPTX: convert/approve or exclude.
3. Subject catalogue: 6 of the 14 JSS 2 subjects (Basic Science, Basic Technology, Business Studies, Cultural & Creative Arts, Home Economics, Social Studies) are not in the 24-subject secondary catalogue in `seed.ts`; the importer creates them after audit if new. Confirm intended naming/registration.
4. JSS 3 data includes Music; no Music source exists in this JSS 2 archive. Confirm whether JSS 2 should have Music (not assumed).
5. Week-label anomalies and gaps above; placeholder rows; Yoruba titling; Social Studies version.
6. Subject-expert verification of all topics (review_status is `unverified_pending_owner_review`).

## Not done (by design)
No lessons written, no DB access, no `--yes`, no migrations/seeds, no deploy, no merge.

## Agent 1 follow-up disposition — 2026-12-23

The corrupt 162-byte companion file `JSS2 1ST TERM_/ 2 MATHEMATICS.docx` is now explicitly excluded from topic extraction **only** when all three identity checks match: exact basename (including its leading space), 1st Term, and the recorded SHA-256 `98cb11b52861f75ad6ebbfb0a3471a1717f850dd417598c9cd5b224b48bfd332`. The sibling `JSS 2 MATHEMATICS.docx` remains the source for the nine T1 Mathematics rows. A changed replacement file will not be excluded and must be reviewed again.

This disposition is implemented in `backend/src/db/jss2CurriculumResolutions.ts` and wired into the dry-run/importer scan. Regression tests cover the exact match and three near-miss cases in `tests/jss2-source-exclusions.test.mts`; the test is included in `npm run test:static`.

**Computer Studies source recovery follow-up — 2026-12-23:** the original JSS2 ZIP and PPTX member were rechecked by exact SHA-256 in GitHub Actions. A slide-order-preserving text extraction now records all 94 slides and 454 paragraph/table-row items at `computer-studies-t1-source-extract.md`. Ten authored equivalent lesson drafts, a 30-row authored objective register, alignment CSV, revision paper and answer guide are in `student_packages/computer-studies/`. The scheme/lesson conflict for Week 9 is explicitly held: the scheme says number-base conversion while the lesson slides teach binary arithmetic. Storage-unit, ROM and word-size overgeneralisations are corrected/qualified and recorded.

The original PPTX is still unsupported by the importer; the extraction and lesson package are review artefacts, not import-ready database rows. Visual review of diagrams/images, subject-lead approval and the Week 9 decision remain open. English T1 and other week-label/source gaps remain open. JSS 2 is therefore not complete or import-ready.

## English Studies source recovery — 2026-12-23

The official September 2025 NERDC JSS 2 English Studies PDF is fingerprinted in `docs/curriculum/NERDC_OFFICIAL_PDF_FINGERPRINTS.csv` and its 20-topic index is in `docs/curriculum/secondary/jss2/NERDC_JSS2_ENGLISH_STUDIES_TOC.csv`. An incoming draft package now contains 20 topic lessons, 49 paraphrased source-objective rows with printed and physical PDF page locators, a school-note crosswalk, and a 20-topic assessment bank.

**No term/week allocation is assigned:** the NERDC source marks term allocation as `NOT_SPECIFIED`. The original school English DOCX contains a 13-week scheme table (Weeks 1–11 and Weeks 12–13 examination), but only four detailed lesson sections (Weeks 2–5). Weeks 1 and 6–9 are scheme-only entries; Weeks 10–11 are revision/test placeholders and Weeks 12–13 are an examination placeholder. The detailed source sections are now extracted at `english-t1-school-source-extract.md`; their content is compared separately from the scheme table. The importer’s four-topic count reflects detailed sections, not the full scheme table.

The package is an official-source-backed topic draft, not a teacher-approved term scheme. Subject-lead review, school term/week allocation and objective-level comparison with the full school e-note remain open.

## Nigerian History source package — 2026-12-23

The official September 2025 NERDC JSS 2 Nigerian History source and its verified seven-topic index are recorded in the repository. An incoming draft package now contains seven lesson drafts, 29 paraphrased objective-register rows with printed/physical PDF locators, a topic alignment register and a 16-prompt assessment bank.

The package includes historical safeguards, including the distinction between the ancient Ghana Empire (Wagadu) and the modern Republic of Ghana, and avoids treating non-centralised political systems as systems without leadership.

**School offering and term/week allocation remain unconfirmed.** Nigerian History is not present as an active subject in the current JSS2 school coverage register, and the NERDC topic index specifies no term allocation. The package is therefore a candidate source-backed subject package, not an approved school timetable commitment.


## Integration workflow verification — 2026-12-23

A separate JSS2 integration-branch workflow run (#295, Actions run `51249953977`) completed successfully after correcting an obsolete fixed-count assertion in the source-material workflow. The intake audit now compares the manifest's recorded file count with the actual incoming-file inventory rather than assuming a historical count of 14. Both the official NERDC source-material extraction job and the JSS2 source-archive audit job passed, including importer dry-run, refreshed-inventory checks and regression suites.

This verifies that workflow run on the integration branch only. It does not close the school/subject approval items above, make the candidate lesson packages student-ready, or authorize an import. The separate PRs still require branch reconciliation and review before integration.


## Objective evidence registers and verification — 2026-12-23

Added `EVIDENCE_COMPLETION_REGISTER.csv` to the three candidate packages:

- Computer Studies: 30 objective/evidence rows; authored-equivalent outcomes remain pending subject review.
- English Studies: 49 NERDC-paraphrased objective/evidence rows.
- Nigerian History: 29 NERDC-paraphrased objective/evidence rows.

All 108 evidence records have stable IDs, topic IDs, lesson-file locators and evidence expectations. Completion status is `not_assessed`; teacher/subject review is pending. Regression tests assert one-to-one objective/evidence ID alignment, uniqueness, resolvable lesson paths and the unassessed state.

The package/integrity workflow [#51255390453](https://github.com/PDS-David/sts-school-app/actions/runs/51255390453) passed, including the three JSS2 package/evidence test suites. This validates package structure and locators, not subject-lead approval or learner release.
