# JSS 2 — Validation report

Import-preparation contribution only. No database was accessed or modified.

## Scope discovered

- Archive: `JSS_2-20260507T071102Z-3-001.zip` (46 members; 3 of them are nested term zips that were expanded and compared).
- Class identified automatically: **JSS 2** (all file paths, headers and week-lists say JSS 2 / JSS TWO). No other class present.
- Terms: 1st, 2nd and 3rd Term. Source files: 43 top-level files (41 DOCX/DOC readable, 1 corrupt DOCX, 1 PPTX) plus 42 files inside the nested zips.
- Subjects extracted: **14**. Topic rows importer-parsed: **372** (1st 114, 2nd 133, 3rd 125). 11 further rows (Computer Studies 1st Term scheme) extracted from the PPTX are **held**, not import-ready.

## Topic counts by subject and term (importer-ready)

| Subject | T1 | T2 | T3 | Total | In updated canonical secondary catalogue |
|---|--:|--:|--:|--:|---|
| Agricultural Science | 6 | 9 | 5 | 20 | yes |
| Basic Science | 9 | 10 | 9 | 28 | yes |
| Basic Technology | 10 | 11 | 9 | 30 | yes |
| Business Studies | 10 | 10 | 9 | 29 | yes |
| Civic Education | 10 | 10 | 6 | 26 | yes |
| Computer Studies | 9 | 9 | 8 | 26 | yes |
| Cultural & Creative Arts | 11 | 9 | 10 | 30 | yes |
| English Language | 4 | 9 | 11 | 24 | yes |
| French | 9 | 9 | 9 | 27 | yes |
| Home Economics | 9 | 11 | 10 | 30 | yes |
| Mathematics | 9 | 7 | 6 | 22 | yes |
| Physical & Health Education | 8 | 9 | 11 | 28 | yes |
| Social Studies | 9 | 10 | 10 | 29 | yes |
| Yoruba | 10 | 10 | 12 | 32 | yes |
| **Total** | **123** | **133** | **125** | **381** | |

Held (not import-ready): Computer Studies 1st Term, 11 scheme rows from `E- note Jss 2.pptx`.

## Checks performed

| Check | Result |
|---|---|
| Every subject in archive represented | 14 subjects represented. Computer Studies First Term now has nine importer-parsed lesson sections; 11 scheme-only rows remain held. |
| All readable files processed | 41 of 41 readable DOCX/DOC files parsed; the exact 162-byte Mathematics file was skipped after sibling verification; the Computer Studies PPTX was parsed into nine substantive lesson sections; 11 scheme-table rows remain held. |
| Independent re-extraction | All files re-extracted with mammoth/word-extractor; per-file week markers compared with importer sections. Differences are listed in `topic_inventory.csv` flags and `subject_coverage_report.csv`. |
| Order / sequence | `order_index` is contiguous 1..n in every one of the 42 class/subject/term buckets; record ids unique. Source order preserved. |
| Missing weeks | Reported per subject/term in `subject_coverage_report.csv` (within observed range, and Weeks up to 12 not supplied). Many sources stop at Week 10 or have no Revision/Exam weeks; this is reported, not filled. |
| Exact duplicates | Nested-zip copies: 41 of 42 are byte-identical to the top-level copy. Within rows: one identical-content pair (Home Economics 2nd/3rd Term "REVISION OF LAST TERM'S WORK" — a short placeholder row). Importer reported no duplicate-content blocker. |
| Possible duplicates | Repeated titles across/within terms (e.g. Yoruba "EKA ISE: EDE/ASA" strand headings, Home Economics "Care of family clothing…", PHE "Tennis", Basic Technology "Angles") are listed in HANDOVER.md; content differs, none altered. |
| Conflicting versions | `ENOTE SOCIAL STUDIES JSS2 1ST TERM.docx`: top-level (2025) differs from nested-zip (2023). Top-level is the revised edition and is the one the existing importer rule is keyed to. Owner to confirm. |
| Exam-prep classification | JSS 2 is normal instruction in all three terms. All rows: `delivery_mode=normal_instruction`, `is_exam_preparation=no`. "Revision"/"Examination" week entries (20 rows) are tagged `revision_or_exam_placeholder`, not exam-prep curriculum. |
| Import-ready structure | `import_ready/JSS2_dryrun_inventory.csv` header is identical to the existing `docs/curriculum/20261129-secondary-audit/JSS3_dryrun_inventory.csv`. Rows are the output of the repository's own `backend/src/db/ingestTopics.ts` (dry-run, no `--yes`, no DB connection), including the existing reviewed JSS 2 resolutions (`jss2CurriculumResolutions.ts`). |

## Importer dry-run

Command (dry-run only):
`cd backend && npx tsx src/db/ingestTopics.ts --root <extracted archive> --school-code secondary`

Result: 381 rows parsed from 42 source files, 14 subjects. The importer dry-run passes after the exact Mathematics sibling exception and PPTX extraction. Nine substantive PPTX lesson sections are import-ready; 11 scheme-table rows remain held. No production database connection or write was made. Log: import_ready/importer_dryrun_log.txt.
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


## 2026-12-22 revalidation and integration update

### Verified in this turn

- The committed `JSS2-original.zip` archive's SHA-256 matches `SHA256SUMS`: `c11ac3cc76b958f6b20f3ba21f44077a89ef4a82a192443fae5266f672076627`.
- The uploaded revised NERDC `JS2.zip` has 18 PDF members. All 18 member hashes, byte sizes and page counts were reproduced locally from the upload. Seventeen match existing LMIS candidate fingerprints; the Trade 5 Computer Hardware/GSM PDF has no prior official JSS2 listing URL and remains owner-supplied evidence only.
- The Nigerian History bundle contains 7 topics, with non-empty source material, ordered to match the TOC register. Registered and PDF-extracted outcomes match after case normalization.
- The English Studies TOC register contains 20 ordered topics with non-empty outcomes. The official source PDF URL is reachable and the recorded fingerprint/cover evidence is consistent. The generated `JSS2_ENGLISH.json` bundle exists and is verified against the 20-topic TOC register; its term allocation remains unspecified.
- The code-level canonical secondary catalogue now includes all 14 legacy JSS 2 subject names. Five names were added without changing or merging revised NERDC subject identities. The inventory/coverage flags have been updated accordingly.

### Automated checks executed

- `scripts/audit_jss2_source_archive.py` verifies the archive's individual source-file hashes against `source_reconciliation.csv`, compares nested term-zip copies, extracts the Computer Studies PPTX slide text, checks the 11 held scheme titles, and indexes source week markers.
- Automated tests cover the 14-subject/three-term counts, order, held PPTX rows, manifest hashes, canonical subject aliases, and the two revised NERDC source registers.
- The NERDC workflow executed the read-only source forensics, real importer dry-run, inventory refresh, source-reference reconciliation, unit/importer regression suite, and typecheck successfully. The run made no production database changes.

### Still unresolved

- The 94-slide Computer Studies PPTX is now parsed into nine substantive lesson sections; 11 scheme-table rows remain held separately.
- The corrupt 162-byte Mathematics DOCX remains corrupt. The sibling document yields 9 rows (Weeks 1&2–10), but its completeness as the intended source has not been proven.
- English Language first-term source search across the full archive remains pending.
- English second-term, Computer Studies second-term, PHE first-term, and all other inventory anomalies remain uncorrected pending source-level review.
- The individual source-member hashes, full importer dry-run, refreshed inventory checks, unit/importer regression suite, and typecheck passed in CI. Student API retrieval coverage remains a separate delivery gate.
- No production database write/import, migration, deployment, merge or student-facing release occurred.

## 2026-12-22 importer refresh

- The importer dry-run parsed 381 JSS 2 rows from 42 source files and the refreshed inventory passed the source-forensics coverage checks.
- Computer Studies First Term contributes nine lesson sections parsed from the 94-slide PPTX; eleven scheme-table entries remain held separately.
- English First Term gaps and source week anomalies remain documented; no content or labels were inferred.
- Unit, importer, and type regression suites passed. No production database connection, migration, seed, import, or deployment was used.


## 2026-12-23 Agent 1 curriculum-content update

The earlier statement that the overall JSS 2 package is NOT complete remains correct for the full 14-subject legacy archive: multiple subject/week gaps, corrupt or missing source material, conflicting labels and subject-expert reviews remain open.

One specific curriculum gap has now been addressed at content level: a separate JSS 2 English Studies package covers all 20 topics in the September 2025 NERDC English Studies curriculum. See `student_packages/english-studies/README.md`, `JSS2_ENGLISH_STUDIES_ALIGNMENT.csv` and `student_packages/english-studies/VALIDATION.md`. The 20 lessons are complete as authored content and assessment, but the NERDC PDF does not specify term/week allocation; school sequence approval and subject-lead review remain outstanding. The legacy English import inventory is unchanged and is not to be treated as replaced or re-sequenced by this supplement.



## 2026-12-23 Agent 1 Mathematics content update

A separate NERDC-aligned JSS 2 Mathematics package now covers all 16 topics in the September 2025 NERDC Mathematics curriculum. It contains 16 authored lessons and a 65-row objective/sub-objective register. Every objective row is marked `package_content_status=COMPLETE`; legacy coverage remains separately recorded. The owner-uploaded Mathematics PDF topic tables and Angles continuation were visually inspected. See `student_packages/mathematics/README.md`, `OBJECTIVE_REGISTER.csv`, `JSS2_MATHEMATICS_ALIGNMENT.csv` and `VALIDATION.md`.

The corrupt 162-byte First-Term Mathematics DOCX is resolved at content level by using the valid sibling `JSS 2 MATHEMATICS.docx`, whose nine instructional sections align with the revised NERDC first-term topics. The corrupt file itself is not repaired or represented as recovered. A new Simple Equations lesson is prepared as a proposed Second-Term Week 1 supplement. Bearings and Construction are newly authored supplements because the legacy inventory has no direct topic rows. The source's “secluded angle” wording is preserved and flagged for subject-lead confirmation.

This does not change the overall JSS 2 package status: other subjects still have unresolved source/term gaps and the complete multi-subject student-delivery validation is not yet finished. Mathematics content is complete for the revised NERDC topics, but the proposed term/week sequence and subject-lead review remain outstanding. No database write or production import occurred.


## 2026-12-23 Agent 1 NERDC subject alignment and science content update

The official NERDC JSS 1–3 subject list identifies **Intermediate Science** (not Basic Science), **Digital Technologies** (not Computer Studies), and **Social and Citizenship Studies** as the revised subjects. Trade subjects are a choice among six options. The new `JSS2_SUBJECT_ALIGNMENT_REGISTER.csv` records direct, revised-name, consolidated and human-review mappings without changing the application subject catalogue.

The missing legacy Basic Science First-Term Week 6 content slot now has an authored lesson aligned to NERDC Intermediate Science Topic 7. Two additional NERDC-aligned supplements cover plant growth stages (Topic 9) and animal growth stages (Topic 11). These are recorded in `JSS2_SUPPLEMENTARY_CONTENT_REGISTER.csv`. The overall JSS2 curriculum remains incomplete because the other Intermediate Science topics and other subject gaps still need resolution; no production import occurred.

## 2026-12-23 revised NERDC student lesson packages

Two additional content packages are now present for revised NERDC JSS 2:
- English Studies: 20 lessons and 20 topic-alignment rows; the English source content review added supplementary passages for the source's social themes, a worked rumour-checking exercise and a safe cultism-prevention skit scenario.
- Mathematics: 16 lessons and 65 tracked objective/sub-objective rows; source-page visual inspection and calculation checks are recorded in its package validation.

A third package now covers revised NERDC Nigerian History:
- Seven lessons for seven topics, with 29 performance objectives mapped in the objective register.
- Historical source checks and explicit notes on uncertainty, cultural diversity and source limitations are recorded in its package validation.

These are separate revised-curriculum content packages. They do not replace the 14-subject legacy import inventory or silently map revised subject identities to legacy subject names. The full JSS 2 multi-subject package is still NOT complete: the remaining revised NERDC PDFs and the legacy archive's missing/corrupt/conflicting source sections still require subject-level reconciliation and lesson coverage. Term/week placement and subject-lead approval remain separate release gates. No production import, database write, migration, deployment or student release has occurred.


## 2026-12-23 Agent 1 Intermediate Science Topics 1–3 update

Three additional source-backed lessons now cover NERDC Intermediate Science JSS 2 Topics 1–3: Drought, Deforestation and Oil Spillage. The source topic tables were visually inspected and each lesson has keyed assessment. The full Intermediate Science topic register now correctly records 42 topics and physical PDF page locators. Six of 42 topics are authored (1, 2, 3, 7, 8 and 9); the remaining 36 are still open. See `student_packages/intermediate-science/TOPIC_REGISTER.csv`, `README.md` and `VALIDATION.md`. The overall JSS2 curriculum remains incomplete; no production import occurred.



## 2026-12-23 Agent 1 Intermediate Science Topics 4–6 update

Three more revised NERDC topics now have authored lessons: Habitat, Relationships Between Organisms in the Same Habitat and Uniqueness of Humans. The source tables were visually inspected; all three lessons have keyed assessment. The Intermediate Science package now has 9/42 topics authored and 33 remaining. See `student_packages/intermediate-science/TOPIC_REGISTER.csv` and `VALIDATION.md`. No production import occurred.



## 2026-12-23 Agent 1 Intermediate Science Topics 10–13 update

Four additional lessons now cover Plant-Based Resources, Animal Resources, Chemicals and Resources from Non-living Matter. The source pages were visually inspected; lessons include keyed assessments. Nigerian mineral examples are supported by NEITI and NGSA references. The Intermediate Science package now has 13/42 topics authored and 29 remaining. See `student_packages/intermediate-science/TOPIC_REGISTER.csv` and `VALIDATION.md`. No production import occurred.



## 2026-12-23 Agent 1 Intermediate Science Topics 14–17 update

Four additional lessons now cover Potential Energy, Kinetic Energy, Thermal Energy, and Work, Energy and Power. The source pages were visually inspected and calculations were checked. The Intermediate Science package now has 17/42 topics authored and 25 remaining. See `student_packages/intermediate-science/TOPIC_REGISTER.csv` and `VALIDATION.md`. No production import occurred.



## 2026-12-23 Agent 1 Intermediate Science Topics 18–20 update

Three additional lessons now cover Crude Oil and Petrochemicals, Refining Crude Oil and Technology Materials. Source pages were visually inspected; NNPC sources support refinery location/status notes. The Intermediate Science package now has 20/42 topics authored and 22 remaining. See `student_packages/intermediate-science/TOPIC_REGISTER.csv` and `VALIDATION.md`. No production import occurred.



## 2026-12-23 Agent 1 Intermediate Science Topics 21–24 update

Four lessons now cover Geometric Construction: Circles, Triangles, Polygons and Plane Figures. The source pages were visually inspected and construction steps were checked. The Intermediate Science package now has 24/42 topics authored and 18 remaining. See `student_packages/intermediate-science/TOPIC_REGISTER.csv` and `VALIDATION.md`. No production import occurred.



## 2026-12-23 Agent 1 Intermediate Science Topics 25–29 update

Five additional lessons now cover the Mobile Phone Stand Project, Woodwork Tools, Woodwork Machines, Metalwork Machines and Belt and Chain Drives. Source pages were visually inspected; safety and maintenance guidance is included. The Intermediate Science package now has 29/42 topics authored and 13 remaining. See `student_packages/intermediate-science/TOPIC_REGISTER.csv` and `VALIDATION.md`. No production import occurred.



## 2026-12-23 Agent 1 Intermediate Science Topics 30–33 update

Four additional lessons now cover the Belt and Chain Drive Model Project, Hydraulic and Pneumatic Machines, the Hydraulics/Pneumatics Project and Gears. Source pages were visually inspected; project safety and gear calculations were checked. The Intermediate Science package now has 33/42 topics authored and 9 remaining. See `student_packages/intermediate-science/TOPIC_REGISTER.csv` and `VALIDATION.md`. No production import occurred.



## 2026-12-23 Agent 1 Intermediate Science full completion update

The revised NERDC JSS 2 Intermediate Science source contains 42 topics. All 42 now have authored lessons, and final structural validation passed for every referenced file (source locator, objectives, activities, assessment, answer key/rubric, source page and PDF hash). Drone topics use simulator/non-flying-model activities by default because NCAA registration/approval and minimum-age rules apply to actual flights. The package is content-complete but still requires term/week allocation and subject-lead approval before student delivery. No production import occurred.



## 2026-12-23 Agent 1 consolidated JSS2 status

The current Agent 1 content snapshot is recorded in `AGENT1_CURRICULUM_STATUS.md`: English Studies 20/20, Mathematics 16/16 and Intermediate Science 42/42 topics authored and structurally validated. The Basic Science First-Term Week 6 gap has an authored equivalent. This is not full JSS2 completion: other subjects remain to be reconciled and completed, and all proposed term/week sequences require school approval. No production import occurred.

