# Student curriculum inventory — MASTER REPORT

**Branch:** `investigation/student-curriculum-inventory`
**Master baseline SHA:** `eef381ddef8671e038ea3f8785570aa028db4f0c` (inspected 2026-12-19)
**Overall status:** IN PROGRESS. Owner decision (2026-12-19): revised NERDC is the standard for every class. Primary 1 SOURCE-COMPLETE: all 13 offerings now have a revised NERDC source; staging, validation, approval and student-facing checks still UNVERIFIED. Primary 2 is PARTIALLY SOURCED (11 of 13 offerings); Igbo and Arabic remain SOURCE MATERIAL REQUIRED — OWNER DOES NOT HAVE DOCUMENT. Their app delivery readiness is separately UNVERIFIED. Primary 4 English Studies is source-detailed (19 topics; owner-uploaded PDF fingerprint reverified 2026-12-22); Primary 4 Mathematics is source-detailed (22 topics; owner-uploaded September 2025 PDF fingerprinted and page extraction archived). A separate legacy Primary 4 Mathematics export contains 31 records (11/11/9 across terms; 24 CONTENT_PRESENT, 7 SHORT_SOURCE_REVIEW); no one-to-one revised-NERDC mapping or live DB availability is claimed. Primary 4 Yoruba, Igbo and Hausa remain blocked because their expected PDFs were not available in the 2026-12-22 execution context. Primary 3 and the remaining Primary 4–6 offerings otherwise not started.

## 1. Repository baseline (verified 2026-12-19)

- Curriculum documentation: `docs/curriculum/` (Primary registers in `primary1-6/`, secondary TOC extractions in `secondary/`, source archives in `source-archives/primary/` and `sources/`, incoming JSS packages in `incoming/`, NERDC extractions in `nerdc-source-material/`).
- Secondary packages: `backend/src/db/ss1/subjects/` (SS1), `backend/src/db/ss23/subjects/` (SS2/SS3), `curriculum-assets/jss3/` (JSS3 supplements/assets), `backend/src/db/data/` (JSS3 JSON).
- Student delivery routes: `backend/src/routes/learning.ts` — Primary/JSS via `GET /learning/subjects`, `GET /learning/topics`, `POST /learning/topics/:id/lesson`, `POST /learning/topics/:id/progress`; SS1 via `/learning/ss1/lessons*`; SS2/SS3 via `/learning/ss23/*`.
- Existing prior registers (inherited, NOT re-verified here): `FIRST_STUDENT_RELEASE_COVERAGE_REGISTER.md`, `PRODUCTION_STUDENT_CURRICULUM_SNAPSHOT_20261130.md`, `SS23_SOURCE_TO_STUDENT_DELIVERY_GAP_AUDIT.md`, `primary1-6/*`.

## 2. Inherited findings relevant to the final request (status: INHERITED, to be re-verified)

- Production snapshot of 2026-11-30 reports live topic rows only for Primary 1–6 (1,408 total) and zero for JSS1–3 and SS1–3. Source: `PRODUCTION_STUDENT_CURRICULUM_SNAPSHOT_20261130.md`. Production state may have changed since.
- Revised NERDC grade-level sources: of 87 Primary class/subject offerings in `NERDC_PRIMARY1_6_SOURCE_STATUS.csv`, 83 are `SOURCE_NOT_RETRIEVED`; 1 is `TOPIC_AND_OUTCOME_VERIFIED` (P4 CRS), 1 `TOC_VERIFIED` (P4 Basic Digital Literacy), 2 `TOC_AND_OVERVIEW_VERIFIED` (P1 CCA, P4 English Studies).
- Two different denominators exist for Primary: the revised NERDC offerings (87 rows) and the legacy archive baseline (`PRIMARY1_6_COVERAGE_BASELINE.csv`, 196 rows by class/subject/term). The final request must state which is used.

## 3. Class-by-class summary

| Class | Status | Notes |
|---|---|---|
| Primary 1 | SOURCES COMPLETE; DELIVERY UNVERIFIED | Standard fixed: revised NERDC. Sourced from owner uploads: English (24 topics), Mathematics (19), Yoruba (17), Igbo (14), Hausa (23), Basic Science (11), PHE (9), CRS (11), Islamic Studies (6), Arabic (5), CCA (16, full body), Social and Citizenship Studies (17), Nigerian History (6). No Primary 1 source is outstanding. Not done: revised-vs-legacy comparison for Basic Science, PHE and CCA; term allocation (none in any source). Student-facing checks UNVERIFIED. See FINDING-P1-ENG/MAT/YOR/IGB/HAU/BSC/PHE/CRS/ISL/ARA/CCA/SCS/HIS |
| Primary 2 | PARTIAL SOURCES (11 of 13); DELIVERY UNVERIFIED | Sourced from owner uploads: English (16 topics), Mathematics (15), Yoruba (18), Hausa (20), Nigerian History (6 body topics; source TOC lists 7, owner to confirm), Islamic Studies (7), CRS (18), PHE (13), Basic Science (12), Social and Citizenship Studies (22), Cultural & Creative Arts (18). Still needing a revised NERDC source: Igbo and Arabic (owner confirms neither Primary 2 document is available; see FINDING-P2-IGB-ARA-001). Not done: revised-vs-legacy comparison; term allocation (none in any source). Student-facing checks UNVERIFIED. See FINDING-P2-ENG/MAT/YOR/HAU/HIS/ISL/CRS/PHE/BSC/SCS/CCA/ALL |
| Primary 3–6 | PARTIAL SOURCE INTAKE | Primary 4 English Studies: 19 topics (FINDING-P4-ENG-001; fingerprint reverified). Primary 4 Mathematics: 22 topics (FINDING-P4-MAT-001). Primary 4 Yoruba/Igbo/Hausa: expected PDFs unavailable in this execution; owner-reported anomalies recorded but not independently verified (FINDING-P4-LANGUAGE-SOURCE-BLOCK-001). Student delivery remains UNVERIFIED. Other Primary 3–6 rows not yet attempted |
| JSS1 | SOURCE INTAKE PARTIAL | 22 owner-uploaded NERDC PDFs fingerprinted (716 pages); 20 TOCs text-extracted with 298 preliminary rows; Business Studies and Intermediate Science TOCs not located in text layer. Six trade-subject PDFs included; authoritative offering/applicability not established. Full topic extraction, package validation/approval and student delivery remain UNVERIFIED. See FINDING-JSS1-SOURCE-INTAKE-001. |
| JSS2–JSS3 | NOT_STARTED | Subject list NOT ESTABLISHED |
| SS1–SS3 | NOT_STARTED | Subject list NOT ESTABLISHED |

## 4. Outstanding work

Every class-subject row. See the completion ledger. Student-facing availability is UNVERIFIED everywhere; running the API requires a database and was not attempted.

## 5. Final missing-material request

NOT YET PRODUCED. Do not produce it until all 12 classes are investigated.

## 6. Records

Register: `STUDENT_CURRICULUM_COVERAGE_REGISTER.csv` · Evidence: `STUDENT_CURRICULUM_EVIDENCE_LEDGER.md` · Completion: `STUDENT_CURRICULUM_COMPLETION_LEDGER.csv` · Handover: `STUDENT_CURRICULUM_RECOVERY_GUIDE.md`


## Primary 5 language owner-upload intake (2026-12-22)
Partial intake only; not subject completion. See `inventory-evidence/FINDING-P5-LANGUAGE-INTAKE-001.md`.
- Yoruba: source PDF received (30 pages; SHA-256 recorded in finding); 13 overview entries observed, but full topic extraction and original-page character verification remain incomplete.
- Igbo: PDF absent from supplied ZIP; fingerprint and topic extraction unavailable.
- Hausa: source PDF received (34 pages; SHA-256 recorded in finding); 19 overview entries observed, but full topic extraction remains incomplete. Primary 5 heading on PDF page 18 confirmed; fifth Waƙa evaluation item is populated as printed.
- These files are Primary 5, not Primary 4. No runtime readiness, validation or curriculum approval is claimed. Preserve all Primary 4 records.


## JSS 1 owner-upload source intake (2026-12-22)

- 22 PDFs, 716 pages; archive SHA-256: `c6ec477f6f75c41f6c0b8fb014f5ae1956fe777dacd4db4bf24b8ae32d7f54bf`.
- 20 TOC pages were located in the text layer, yielding 298 preliminary TOC rows. These are not yet reconciled to body topic tables. Business Studies and Intermediate Science topic counts are intentionally unreported because their contents pages were not located in the text layer.
- Six trade-subject curricula are present; their applicability is not established by the ZIP alone.
- Source fingerprints and intake evidence are saved in `NERDC_JSS1_PDF_FINGERPRINTS.csv`, `nerdc-source-material/JSS1_SOURCE_INVENTORY.json` and `inventory-evidence/FINDING-JSS1-SOURCE-INTAKE-001.md`.
- No full topic bundle, term allocation, import, approval, database or student-facing readiness is claimed.
