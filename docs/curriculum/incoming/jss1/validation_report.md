# JSS 1 curriculum import preparation: validation report

**Status: NOT COMPLETE.** The extraction covers every readable file in the archive. Owner and subject-expert decisions D1–D14 (below) are still open, so this package is not approved for import.

| Item | Value |
|---|---|
| Class discovered | **JSS 1** only (folder `JSS 1/`, every filename and folder, and the in-document `CLASS: JSS1` headers agree). The archive has no other class. |
| Source archive | `JSS_1-20260507T071057Z-3-001.zip`, sha256 `2d89d37b6440b63064db1e7332fb74fa805874f6fe1c3748401c5a31b17858a1` |
| Repository baseline | `PDS-David/sts-school-app` `master` @ `02f0fb0` |
| Importer used | `backend/src/db/ingestTopics.ts --school-code secondary` in **dry-run only** (no `--yes`). It never loads `pool.js`, so it makes no database connection. |
| Curriculum rule | JSS 1 = normal instruction for all subjects. **No examination-preparation rows**: every record has `exam_preparation=false`. |

## 1. Archive inventory

The archive holds 17 entries: 14 loose 1st-Term files plus three nested term ZIPs. Those ZIPs hold another 42 files (14 per term). That makes 59 entries in all, and every one is listed in `source_reconciliation.csv` with its sha256.

| Outcome | Files |
|---|---|
| Parsed by the existing importer (mammoth / word-extractor) | 39 |
| Excluded by existing reviewed JSS1 rules (`isJss1SourceExcluded`) | 2 unique (Business Studies 1st Term, Basic Technology 2nd Term) + 1 duplicate copy |
| Exact byte duplicates ignored (the loose 1st-Term folder is byte-identical to the 1st-Term ZIP) | 12 docs + 1 RTF |
| Unsupported by the importer: RTF (Music), extracted with pandoc for this inventory only | 1 unique |
| Nested ZIP containers | 3 |
| **Unreadable / failed files** | **0** |

Formats found: .docx (37 unique), .doc (1), .docm (1), .rtf (1). The archive contains no PDF, XLS/XLSX, CSV or TXT files.

## 2. Topic counts (the importer's own plan, 369 rows from 39 files)

| Subject | T1 | T2 | T3 | Total | Pending (not in plan) |
|---|---|---|---|---|---|
| Agricultural Science | 7 | 7 | 6 | 20 | |
| Basic Science | 10 | 10 | 10 | 30 | |
| Basic Technology | 9 | **0** | 10 | 19 | |
| Business Studies | **0** | 10 | 10 | 20 | |
| CRS/IRS | 0 | 9 | 0 | 9 | |
| Civic Education | 8 | 7 | 6 | 21 | |
| Computer Studies | 0 | 0 | 9 | 9 | |
| Cultural & Creative Arts | 10 | 10 | 11 | 31 | |
| English Language | 21 | 8 | 9 | 38 | |
| French | 9 | 9 | 10 | 28 | |
| Home Economics | 11 | 11 | 9 | 31 | |
| Literature-in-English *(misclassification, D6)* | 0 | 2 | 0 | 2 | |
| Mathematics | 6 | 8 | 9 | 23 | |
| Music | 0 | 0 | 0 | 0 | 9 (T1, RTF) |
| Physical & Health Education | 7 | 7 | 11 | 25 | |
| Social Studies | 11 | 9 | 9 | 29 | |
| Yoruba | 11 | 5 | 18 | 34 | |
| **Total** | **120** | **112** | **137** | **369** | **9** |

The source material covers **16 real subjects**: the 15 above plus Music, but not counting Literature-in-English. The importer plan carries **16 subject names**, one of which (Literature-in-English) is a parser artefact; Music is outside the plan.

`topic_inventory.csv` has 407 records:
- 369 plan rows: 268 clean, 69 needing review, 32 needing title cleanup only
- 9 pending Music rows
- 26 rows excluded by the reviewed source rules (scheme evidence kept visible)
- 3 parser artefacts dropped by existing rules

## 3. Checks performed

| Check | Result |
|---|---|
| Every subject in the archive is represented | ✅ 16/16. Music is recorded as pending (unsupported format, D1). |
| Every readable source file processed | ✅ 0 read errors. The single RTF was extracted with pandoc. |
| Harness parity: my inventory harness imports the repo's own `parseTopics`, `inferSubjectName`, `inferClassNames` and JSS1 resolutions | ✅ 369/369 rows identical (class/subject/term/order/file/week/title) to the importer's printed dry-run order |
| Full archive vs canonical copy root: importer order | ✅ identical. Duplicate copies change nothing. |
| Importer file audit on the canonical root (RTF removed) | ✅ `FILE AUDIT PASSED` (`import_ready/importer_dry_run.txt`). ⚠️ That audit does **not** detect the content issues listed in §4. |
| Importer file audit on the full archive | ❌ BLOCKED only by the unsupported RTF (expected, by design) |
| Sequence: `order_index` is 1..n per class/subject/term, with no gaps or collisions | ✅ |
| Week gaps per bucket | Reported below (§4). The source documents themselves are missing these weeks. |
| Duplicates: exact file | 12 + 1 exact copies (non-blocking, canonical copy kept) |
| Duplicates: normalized body within a bucket | ✅ none (importer check) |
| Duplicates: possible (scheme row + lesson row for the same week) | ⚠️ English T1 (11+10), Yoruba T3 (9+9), Agric T3 #1, CCA T3 #1 |
| Conflicting versions | None in the archive. Every same-name file pair is byte-identical. |
| Cross-class contamination scan (JSS2/3, Basic 8/9, SS, Primary mentions) | ✅ no lesson text from another class. `BASIC 7` (= JSS 1) appears as expected. |
| Exam-prep classification | ✅ 0 rows (correct for JSS 1). 25 revision/examination/mid-term weeks are tagged `revision_or_assessment_week`. |
| Import-ready rows match the existing data structure | ✅ `import_ready/jss1_planned_topic_rows.json` uses the importer's `PlannedDbRow` fields (`subject_name` in place of `subject_id`, which is resolved at import time) |
| Existing tests | ✅ 51/51 pass: `ingest-class-folder-conflict`, `ingest-cross-class-duplicate`, `ingest-subject-canonicalization`, `backend-curriculum-lesson-generator`, `jss3-topic-inventory`, `backend-curriculum-lesson-flow.static`, `primary-subject-resolutions` |

The environment note: `npm ci` could not fetch `xlsx` from `cdn.sheetjs.com` (blocked by the sandbox network). The other backend dependencies were installed **outside the repo**, so no lockfile or package changes were made. This PR changes no code.

## 4. Unresolved findings (each one is flagged per row in `topic_inventory.csv`)

| ID | Finding | Rows | Decision needed |
|---|---|---|---|
| D1 | Music T1 is an **RTF** (blocked by the importer by design) and has 9 topics | 9 pending | Approve conversion to .docx and import, or supply a school-owned Music scheme. No Music material exists for T2/T3. |
| D2 | **Third-party provenance**: the Music handout header reads "Elias International Schools" (author Oluyemi G. Joseph), and the Yoruba T1 Week 10 model essay names "Elias International School" | 9 Music + Yoruba T1 W10 | Owner to confirm the right to use this material |
| D3 | English T1 (`ENGLISH STUDIES.docx`): scheme rows #1–11 are imported **alongside** lesson rows #12–21, and the lesson week numbers don't match the scheme. No `lessonBodyStart` rule exists for this file (unlike `3rd Term/ENGLISH.docx`). | 21 | Add an exact-source resolution starting at the lesson body. Expected result: about 10 rows. |
| D4 | Yoruba T3 (`YORUBA.docx`): rows #1–9 are scheme rows. The existing "start at 2nd WEEK 1" rule still leaves them in, and lesson #12 reuses the week-2 label. | 18 | Adjust the resolution. Expected result: about 9 rows. |
| D5 | Agric T3 #1 and CCA T3 #1 are scheme **tables** captured as rows | 2 | Drop them, or start at the lesson body |
| D6 | `Sigma Term 2018 Eng JSS1.docx`: weeks 1–2 were assigned to **Literature-in-English**, but the file is English Studies (header `SUBJECT: ENGLISH STUDIES`) | 2 | Re-map to English Language (`resolveJss1SubjectName`) |
| D7 | Business Studies T2 Week 9 (chemicals): the existing reviewed rule means to drop it but **doesn't fire**. It compares canonical week `"9"`, while the source label `WEEK NINE` canonicalises to `"nine"`. | 1 | Fix the rule (this changes JSS1 behaviour, so it needs owner approval) |
| D8 | Basic Technology T2: the whole file is excluded because lesson Week 1 is unrelated Road Safety text, yet lesson weeks 2–10 appear to follow the JSS1 scheme | 0 in plan (23 evidence rows) | Re-review. Currently **0** Basic Tech T2 topics. |
| D9 | Business Studies T1 is excluded (JSS3 Advertising lesson body) | 0 in plan (6 scheme rows) | A replacement JSS1 source is needed |
| D10 | Coverage gaps: CRS only T2; Computer Studies only T3; no IRS; Music only T1; Yoruba T2 covers weeks 1–5 only | — | Supply the missing term files, or confirm they are intentional |
| D11 | 25 revision / examination / mid-term weeks are imported as topics (the importer's current behaviour) | 25 | Keep, or filter for student lessons |
| D12 | 49 plan rows carry `TITLE_NEEDS_CLEANUP` (leading `;` `:` `.`, `LECON 1`, `J.S.S.1`, `OBJECTIVES :`, body sentence used as the title). For 32 of them it is the only flag. The generator grounds on `source_reference`, so this is cosmetic. | 49 | Optional title overrides |
| D13 | Source week gaps: Basic Science weeks 7–8 in every term (probably mid-term); Mathematics T1 weeks 2, 7, 8; Agric T2 week 5 and T3 weeks 6–7; PHE T1 week 7; Basic Tech T1 week 1; French T1 week 1; Civic T2 week 1; CRS T2 week 1; Maths T2/T3 week 1. Repeated labels: French T1 W8, PHE T1 W9, Maths T3 W3. | — | Subject expert to confirm |
| D14 | CCA T3 Week 6–7 "Consequences of using fake and adulterated goods" sits in the source CCA scheme but looks off-subject | 1 | Subject expert to confirm |

## 5. Boundaries respected

No production database access, credentials, migrations, seeds, deploys or merges. `ingestTopics.ts` was never run with `--yes`. No curriculum content was written or invented. The only non-source value is the Music Week 8 title, which was taken from the heading line directly under `WEEK EIGHT` in the source because the parser had picked up a body sentence.

## 2026-12-23 Agent 1 revised NERDC student-content packages

Separate student lesson packages are now present for two revised NERDC JSS 1 subjects:
- English Studies: 17 lessons, 17 topic-level outcome/performance-objective coverage records and an ordered topic alignment register.
- Physical and Health Education: 18 lessons, 18 topic-level outcome/performance-objective coverage records and an ordered topic alignment register.

The source bundles and their September 2025 edition/source fingerprints are preserved. English sample passages and literary practice stories are original classroom materials and are not represented as textbook extracts or traditional stories from named communities. PHE practical content contains explicit supervision and safety requirements, and first-aid guidance is checked against WHO and Red Cross materials.

The earlier legacy JSS 1 archive gaps, missing source files, provenance decisions and importer-resolution questions remain unresolved and are not silently treated as repaired by these revised-curriculum packages. Term/week allocation for the revised source topics remains unassigned because the source bundle does not specify it. Subject-lead review and school timetable approval remain required before student delivery. No production import, database write, migration, deployment or release occurred.

## 2026-12-23 Agent 1 Social and Citizenship Studies package

A separate revised NERDC JSS 1 Social and Citizenship Studies package now covers all 29 source topics with 29 original lessons, a topic-level objective register and an ordered alignment register. The source PDF fingerprint and extraction provenance are preserved.

The package addresses all five source themes: civic responsibilities/social justice; culture/identity; environment/sustainability; digital economy/financial literacy; and globalization/international relations. It includes explicit safe handling for crime, harmful practices, epidemics, cyber threats, migration and trafficking. The migration/trafficking distinction is checked against IOM and UNODC materials, and international relations includes cooperation against trafficking.

Revised JSS 1 packages now include English Studies (17/17), Physical and Health Education (18/18) and Social and Citizenship Studies (29/29). The legacy JSS 1 archive gaps, missing source files, provenance decisions and importer-resolution questions remain separate and unresolved. Term/week allocation and subject mapping remain school approval items. No production import, database write, migration, deployment or release occurred.

## 2026-12-23 Agent 1 Mathematics package

A revised NERDC JSS 1 Mathematics package now covers all 24 topics listed in the September 2025 source table of contents, with 24 original lessons, a source performance-objective register and ordered topic alignment register. The extracted source bundle is registered in the topic-source audit and the subject register now identifies the source extraction as complete.

The source table of contents lists Plane Shapes on printed page 19, while the PDF page marker for that topic is 20; no printed page 19 marker appears in the extracted sequence. The package maps Plane Shapes to printed page 20 and preserves the discrepancy for NERDC/school subject-lead confirmation. Topic approval remains NOT_APPROVED, legacy archive disposition remains NOT_REVIEWED, and term/week allocation remains unverified. No production import, database write, deployment or release occurred.
