# JSS 2 curriculum import — HANDOVER

**Import-preparation contribution only.** Nothing here has been imported, approved or verified by a subject expert. No database was touched.

## What this is
- Class discovered automatically from `JSS_2-20260507T071102Z-3-001.zip`: **JSS 2** only (1st, 2nd, 3rd Term).
- 14 subjects, **381 importer-ready topic rows** (1st 114 / 2nd 133 / 3rd 125), plus **11 held scheme-only rows** from the Computer Studies First Term PPTX; nine substantive lesson sections are now importer-parsed.
- JSS 2 is normal instruction in all three terms (no exam-prep split applies; Revision/Examination week entries are tagged as placeholders).
- Rows were produced by the repo's own importer (`backend/src/db/ingestTopics.ts`, dry-run) so they match existing conventions, including the reviewed rules in `jss2CurriculumResolutions.ts`.

## Files
| File | Purpose |
|---|---|
| `topic_inventory.csv` / `.json` | Every topic (381 + 11 held) with source file, section, hash, flags, delivery mode |
| `subject_coverage_report.csv` | Per subject/term counts, weeks covered, gaps, notes |
| `source_reconciliation.csv` | Every source file and nested-zip copy: hash, status, duplicate/conflict relation |
| `validation_report.md` | Checks, test results, completeness statement |
| `import_ready/JSS2_dryrun_inventory.csv` | Same header as `20261129-secondary-audit/JSS3_dryrun_inventory.csv` |
| `import_ready/JSS2_import_rows.json` | Same rows as JSON with source hash and text length (DB-aligned: class_name, subject, term_label, order_index, title) |
| `import_ready/held_not_import_ready.csv` | The 11 PPTX scheme-table rows, **not** import-ready; nine lesson sections are parsed separately |
| `import_ready/importer_dryrun_log.txt` | Full importer dry-run output |
| `manifest.sha256` | SHA-256 of every file in this directory |

Source documents are **not** committed (existing audit packages keep hashes only). The importer must be run against the original archive; hashes are in `source_reconciliation.csv`.

## Blockers (the importer reports AUDIT BLOCKED until resolved)
1. `JSS2 1ST TERM_/ 2 MATHEMATICS.docx` — 162 bytes, mostly zero bytes, not a valid DOCX. No content recoverable. The sibling `JSS 2 MATHEMATICS.docx` contributes 9 importer rows (Weeks 1&2–10), but its completeness as the intended missing-term source has not been independently established. The corrupt file and this uncertainty remain explicit; no replacement content was invented.
2. `JSS2 1ST TERM_/E- note Jss 2.pptx` — Computer Studies 1st Term e-note (94 slides; 11 scheme rows held). PPTX extraction now parses nine substantive lesson sections from slides 3–94; the 11 scheme-table entries remain held. Subject-expert review remains pending. Computer Studies First Term now has nine importer-parsed lesson sections; the 11 scheme-table rows remain held separately.

## Gaps and anomalies (reported, NOT corrected)
- **English Language 1st Term**: lesson notes for Weeks 2–5 only (4 rows). A complete archive search found no additional first-term English source; the available first-term notes cover Weeks 2–5 only.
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
1. Confirm that the valid Mathematics sibling is the intended First Term source; the exact 162-byte corrupt file is skipped only after the sibling independently parses as nine sections.
2. Review the nine Computer Studies First Term lesson sections parsed from PPTX; the 11 scheme-table entries remain held and are not treated as lessons.
3. Subject catalogue: resolved at code level. The current secondary catalogue already contained Business Studies; this branch adds the five missing exact legacy names (Basic Science, Basic Technology, Cultural & Creative Arts, Home Economics, Social Studies) through a deduplicating helper. All 14 source names are now represented in the code-level canonical catalogue. No seed was run and no database was changed.
4. JSS 3 data includes Music; no Music source exists in this JSS 2 archive. Confirm whether JSS 2 should have Music (not assumed).
5. Week-label anomalies and gaps above; placeholder rows; Yoruba titling; Social Studies version.
6. Subject-expert verification of all topics (review_status is `unverified_pending_owner_review`).

## Not done (by design)
No lessons written, no DB access, no `--yes`, no migrations/seeds, no deploy, no merge.


## 2026-12-22 integration update

- A direct SHA-256 of the committed `docs/curriculum/sources/JSS2-original.zip` matches the committed archive fingerprint in `docs/curriculum/sources/SHA256SUMS` (`c11ac3cc76b958f6b20f3ba21f44077a89ef4a82a192443fae5266f672076627`). Individual member hashes have not yet been re-run in this session. A read-only audit script now checks every reconciliation row and nested term-zip copy; the CI step has not produced a run, so those checks remain pending.
- The 14 legacy subject names are represented in the code-level secondary catalogue. The coverage CSV and topic inventory now reflect that catalogue decision. This is code only; no database seed/import was run.
- The owner-provided revised NERDC `JS2.zip` contains 18 PDFs. All 18 local PDF hashes, sizes and page counts match the committed candidate evidence where a prior candidate record exists; 17 reproduce prior candidate fingerprints and Trade 5 is owner-supplied without an official listing URL. See `docs/curriculum/secondary/jss2/JSS2_NERDC_OWNER_UPLOAD_RECONCILIATION.csv`. None of these candidate PDFs is marked student-ready.
- Revised NERDC Nigerian History has a generated 7-topic source bundle; topic order and outcomes match its TOC register (outcome text differs only in capitalization on three rows). The JSS2 English Studies TOC register has 20 ordered topics and outcomes, and the generated JSS2_ENGLISH.json bundle is now verified against the 20-topic TOC register. Its term allocation remains unspecified.
- The legacy-source week-label anomalies, source-copy conflict, short-text rows, and placeholders have not been source-reviewed or corrected in this branch. The original audit flags remain in force; no week or lesson has been invented.
- Current work is in draft PR #1235. Automated source extraction, importer, unit and type checks run in GitHub Actions; merge remains gated on all required checks. No merge or production availability is claimed.

## 2026-12-22 importer refresh

- The real importer dry-run parsed 381 JSS 2 rows from 42 source files; the refreshed inventory and source-forensics audit passed.
- Computer Studies First Term has nine importer-parsed lesson sections. Eleven scheme-table entries remain held separately; Revision and Examination are placeholders.
- Source week anomalies and missing source material remain visible for owner review; no week labels or lesson content were invented.
- No production database connection, write, migration, import, or deployment occurred.


## 2026-12-23 Agent 1 curriculum-content completion update

- Created a source-backed JSS 2 English Studies student lesson package covering all 20 topics in the September 2025 NERDC English Studies curriculum.
- Package directory: `docs/curriculum/incoming/jss2/student_packages/english-studies/`.
- Each of the 20 lesson files includes its NERDC printed-page locator, learning objectives, original learner-facing teaching content, learning activities, assessment and model answers/performance rubric.
- The source PDF is the official NERDC JSS 2 English Studies curriculum at `https://lmis.nerdcportals.com.ng/jss_2/necurrdc/1.pdf`; the repository source bundle records SHA-256 `4f845ccc7fffe91185b14488bdb3c3763dd9cb978ed29d98a085a66732c00037`.
- The 20 lessons are original authored equivalents; they do not claim to reproduce NERDC wording or any unavailable school textbook.
- `JSS2_ENGLISH_STUDIES_ALIGNMENT.csv` compares each NERDC topic with the existing legacy school notes. The four First-Term legacy notes and the existing Second-/Third-Term phonics notes remain preserved as additional school content.
- `VALIDATION.md` confirms structural completeness of 20/20 lessons. The NERDC curriculum does not allocate the 20 topics to terms/weeks; the package is therefore content-complete but sequence-unassigned. English subject-lead review and school timetable approval remain required before student delivery.
- No DB write, production import, deployment, navigation, teacher-reporting, authentication or permission change occurred.



## 2026-12-23 Agent 1 Mathematics curriculum-content update

- Created a separate JSS 2 Mathematics student package at `student_packages/mathematics/` covering all 16 topics in the September 2025 NERDC Mathematics curriculum.
- All 16 topic tables and the Angles continuation page in the owner-uploaded Mathematics PDF were visually inspected. The package includes 16 lesson files, worked examples, learner activities, assessments and model answers/marking guides.
- `OBJECTIVE_REGISTER.csv` contains 65 tracked performance-objective/sub-objective rows; every row is marked `package_content_status=COMPLETE`. The legacy-coverage column remains separate so the new supplement is not mistaken for original school source material.
- `JSS2_MATHEMATICS_ALIGNMENT.csv` maps the NERDC topics to the existing legacy term/week headings. Proposed term/week placements are explicitly not approved.
- The 162-byte First-Term Mathematics DOCX is corrupt. A valid sibling `JSS 2 MATHEMATICS.docx` contains nine sections covering the expected First-Term sequence and aligns with the revised NERDC topics. It is now the school source of record; the corrupt copy is treated as a damaged duplicate, not an unfilled content gap.
- The Construction page visibly prints “secluded angle”; the lesson records this exact wording and uses the standard included-angle construction as an explicit interpretation, pending subject-lead confirmation.
- `VALIDATION.md` records structural checks, source visual inspection and calculation checks. Content is complete for the 16 NERDC topics; term/week allocation and subject-lead approval remain required before student delivery.
- No database write, production import, deployment, teacher reporting, navigation, authentication or permission change occurred.


## 2026-12-23 Agent 1 JSS subject alignment and science gap update

- Added `JSS2_SUBJECT_ALIGNMENT_REGISTER.csv` using the official NERDC New FG Curriculum Press Release (p.3). It confirms that the revised JSS 1–3 subject is **Intermediate Science**, not Basic Science; **Digital Technologies** replaces the legacy Computer Studies label; and **Social and Citizenship Studies** is the revised subject where legacy Social Studies/Civic Education content may need consolidation. Trade subjects are option-based, so Agriculture, Basic Technology and Home Economics are not assigned a single replacement without school confirmation.
- Filled the missing JSS 2 Basic Science First-Term Week 6 content slot with `student_packages/basic-science/WEEK6_GROWTH_AND_DEVELOPMENTAL_CHANGES.md`, an authored equivalent aligned to NERDC Intermediate Science Topic 7 (printed p.7 / PDF p.21).
- Added two additional revised-curriculum supplements: plant growth stages (NERDC Topic 9, printed p.9) and animal growth stages (Topic 11, printed p.11), under `student_packages/intermediate-science/`.
- The source PDF for Intermediate Science was visually checked; its SHA-256 is recorded in the package README/validation. `student_packages/intermediate-science/VALIDATION.md` documents the objective and safety checks.
- These supplements do not rename the app's subject catalogue, alter navigation, or import data. The full 32-topic Intermediate Science curriculum still requires its remaining topic lessons and full topic-to-legacy crosswalk.

## 2026-12-23 Agent 1 Nigerian History content update

- Added a separate revised NERDC JSS 2 Nigerian History student package covering all seven topics in the September 2025 source bundle.
- Package directory: `student_packages/nigerian-history/`.
- Seven original lessons include source printed-page locators, learning objectives, learner-facing content, learning activities, assessment and model answers/marking guides.
- Added a 29-row objective register and seven-row legacy-alignment register. Each of the 29 NERDC performance objectives is mapped to a lesson.
- External teacher-verification sources include Cambridge University Press, University of Lagos, National Open University of Nigeria, the Metropolitan Museum of Art, National Geographic Education, South African History Online and OpenStax. Historical uncertainties and cultural diversity are stated rather than hidden.
- NERDC does not specify term/week placement. No sequence has been invented. Subject-lead timetable approval and a decision on how revised Nigerian History relates to legacy History remain required.
- No production import, database write, deployment, navigation, teacher reporting, authentication or permission change occurred.


## 2026-12-23 Agent 1 Intermediate Science environmental topic completion

- Created original, source-backed lessons for NERDC Intermediate Science JSS 2 Topics 1–3: Drought (printed p.1), Deforestation (p.2) and Oil Spillage (p.3). Source pages were visually inspected; each lesson includes objectives, teaching content, activities, assessment and model answers.
- Corrected the Intermediate Science source register's physical PDF page locators to printed page + 14; the full register contains 42 topics.
- The Intermediate Science package now has six completed topics (1, 2, 3, 7, 8 and 9) out of 42. The remaining 36 topics remain open and are explicitly listed in `TOPIC_REGISTER.csv`.
- The missing legacy Basic Science First-Term Week 6 slot remains filled by the separate Growth and Developmental Changes lesson (NERDC Intermediate Science Topic 7).
- Updated `JSS2_SUPPLEMENTARY_CONTENT_REGISTER.csv` and the Intermediate Science validation report. No production import or subject-catalogue/navigation change occurred.



## 2026-12-23 Agent 1 Intermediate Science Topics 4–6 completion

- Added source-backed JSS 2 Intermediate Science lessons for Habitat (Topic 4), Relationships Between Organisms in the Same Habitat (Topic 5) and Uniqueness of Humans (Topic 6).
- The source topic tables on owner-uploaded PDF pages 18–20 were visually inspected. Each lesson has the NERDC printed-page locator, performance objectives, original teaching content, learning activities, assessment and model answers.
- The Habitat lesson clarifies the source's “air or tree (arboreal)” wording; the Uniqueness of Humans lesson avoids the scientifically inaccurate absolute claim that no other animal communicates or uses tools.
- Updated `TOPIC_REGISTER.csv`, `JSS2_SUPPLEMENTARY_CONTENT_REGISTER.csv`, README and validation report. The Intermediate Science package now has 9/42 topics authored; 33 remain open.



## 2026-12-23 Agent 1 Intermediate Science Topics 10–13 completion

- Added source-backed lessons for Plant-Based Resources (Topic 10), Animal Resources (Topic 11), Chemicals (Topic 12) and Resources from Non-living Matter / Solid Minerals (Topic 13).
- Visually inspected owner-uploaded PDF pages 26–28 and 30. Each lesson has source locator, performance objectives, original teaching content, activities, assessment and model answers.
- Used NEITI and Nigerian Geological Survey Agency evidence to add Nigerian mineral-location examples and to caution that deposits occur across multiple states and should be checked against current official mineral maps.
- The chemicals lesson distinguishes pure substances from mixtures and includes school-safe handling guidance.
- Updated the Intermediate Science topic register, README, validation report and supplementary content register. The package now has 13/42 NERDC topics authored; 29 remain open.



## 2026-12-23 Agent 1 Intermediate Science Topics 14–17 completion

- Added source-backed lessons for Potential Energy (Topic 14), Kinetic Energy (Topic 15), Thermal Energy (Topic 16) and Work, Energy and Power (Topic 17).
- Visually inspected the source topic tables on PDF pages 31, 33, 35 and 36. Each lesson includes NERDC objectives, original teaching content, worked examples, learner activities, assessment and model answers.
- Checked the calculations for gravitational potential energy, kinetic energy, work and power. Safety instructions govern elastic-energy activities and hot-surface demonstrations.
- Updated the source register, package README, validation report and supplementary content register. Intermediate Science now has 17/42 topics authored; 25 remain open.



## 2026-12-23 Agent 1 Intermediate Science Topics 18–20 completion

- Added lessons for Crude Oil and Petrochemicals (Topic 18), Refining Crude Oil (Topic 19) and Technology Materials (Topic 20).
- Visually inspected the source topic tables on PDF pages 37, 38 and 40. Each lesson includes NERDC source locators, objectives, original teaching content, learning activities, assessment and model answers.
- Added current NNPC evidence for refinery locations and status. Lessons explicitly distinguish where a refinery is located from whether it is currently operating; no unsupported operational claim is made.
- Updated the Intermediate Science topic register, README, validation report and supplementary content register. The package now has 20/42 topics authored; 22 remain open.



## 2026-12-23 Agent 1 Intermediate Science Topics 21–24 completion

- Added lessons for Geometric Construction: Circles (Topic 21), Triangles (Topic 22), Polygons (Topic 23) and Plane Figures (Topic 24).
- Visually inspected the source topic tables on PDF pages 42, 44, 45 and 46. Each lesson includes source locators, objectives, worked construction steps, learner activities, assessment and keyed answers/marking guide.
- Added full circumcircle and incircle construction steps; circle tangent/normal construction; regular polygon central-angle method; and equal-area and radial-line enlargement/reduction methods.
- Updated the Intermediate Science topic register, README, validation report and supplementary content register. The package now has 24/42 topics authored; 18 remain open.



## 2026-12-23 Agent 1 Intermediate Science Topics 25–29 completion

- Added lessons for the Mobile Phone Stand Project (Topic 25), Woodwork Tools (Topic 26), Woodwork Machines (Topic 27), Metalwork Machines (Topic 28) and Belt and Chain Drives (Topic 29).
- Visually inspected the source topic tables on PDF pages 48–52. Each lesson includes source locators, objectives, original teaching content, learner activities, assessment and model answers/project rubric.
- The phone-stand project uses cardboard and a paper device model with safe, low-cost tools. Workshop lessons require trained adult supervision for power tools, welding, grinding and cutting; they do not encourage independent operation.
- Updated the topic register, README, validation report and supplementary content register. Intermediate Science now has 29/42 topics authored; 13 remain open.



## 2026-12-23 Agent 1 Intermediate Science Topics 30–33 completion

- Added lessons for the Belt and Chain Drive Model Project (Topic 30), Hydraulic and Pneumatic Machines (Topic 31), Hydraulics and Pneumatics Project (Topic 32) and Gears (Topic 33).
- Visually inspected the source pages as part of the PDF pages 48–56 contact sheet. Lessons include objectives, safe project methods, learner activities, assessments and model answers/rubrics.
- Hydraulic model uses low-pressure, water-filled syringes only; belt/chain models are hand-operated; gear ratio and speed examples were checked.
- Updated the topic register, README, validation report and supplementary content register. Intermediate Science now has 33/42 topics authored; 9 remain open.



## 2026-12-23 Agent 1 Intermediate Science full topic completion

- Completed authored lesson content for all 42 topics in the owner-uploaded NERDC Intermediate Science JSS 2 curriculum.
- The final `TOPIC_REGISTER.csv` has 42 rows, all marked `COMPLETE`, with corrected physical PDF page locators and the verified source PDF hash.
- Final structural validation fetched every referenced lesson: 42/42 contain a source locator, objectives, activities, assessment and model answers or project marking guide; 42/42 page locators and source hashes passed.
- Topics 34–42 (drones) are adapted for JSS 2 legal/safety constraints. The NCAA portal requires a drone operator to be at least 16, register the aircraft and obtain approval; Nig.CARs Part 21 adds operating limits. Student activities use simulators, diagrams and non-flying models. A live demonstration requires an eligible, registered and approved adult operator and all permissions.
- The Intermediate Science content package is complete as authored content. Term/week allocation and subject-lead approval remain outstanding; nothing was imported into production.



## 2026-12-23 Agent 1 JSS2 completion snapshot

Created `AGENT1_CURRICULUM_STATUS.md` as the consolidated handover. Current authored content: English Studies 20/20 (20/20 structural checks), Mathematics 16/16 (16/16 checks; 65 objective/sub-objective rows), Intermediate Science 42/42 (42/42 checks). The missing legacy Basic Science First-Term Week 6 is filled with a clearly labelled equivalent lesson. Other JSS2 subjects remain open, and term/week sequencing and school subject-lead sign-off remain outstanding. No production import occurred.

