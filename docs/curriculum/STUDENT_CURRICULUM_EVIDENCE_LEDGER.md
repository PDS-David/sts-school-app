# Evidence ledger

Format per finding: ID, class, subject, finding, paths, commit, verification date, status, uncertainty.

## FINDING-BASE-001
- Class: All. Subject: All.
- Finding: Investigation baseline is master `eef381ddef8671e038ea3f8785570aa028db4f0c`; branch `investigation/student-curriculum-inventory` did not exist before 2026-12-19.
- Evidence: `git ls-remote --heads origin 'investigation/*'` returned nothing.
- Commit: `eef381ddef8671e038ea3f8785570aa028db4f0c`. Verified: 2026-12-19. Status: VERIFIED.

## FINDING-BASE-002
- Class: Primary 1–6. Subject: All.
- Finding: 87 revised-NERDC offering rows; 83 SOURCE_NOT_RETRIEVED, 4 with some verified extraction.
- Evidence: `docs/curriculum/primary1-6/NERDC_PRIMARY1_6_SOURCE_STATUS.csv`.
- Commit: `eef381ddef8671e038ea3f8785570aa028db4f0c`. Verified: 2026-12-19 (counts computed from the file). Status: VERIFIED as a statement about the file; the underlying retrieval status is not independently re-checked.

## FINDING-BASE-003
- Class: JSS1–SS3 and Primary 1–6.
- Finding: Production snapshot (2026-11-30) claims zero live topic rows for JSS1–SS3 and 1,408 for Primary.
- Evidence: `docs/curriculum/PRODUCTION_STUDENT_CURRICULUM_SNAPSHOT_20261130.md`.
- Commit: `eef381ddef8671e038ea3f8785570aa028db4f0c`. Status: UNVERIFIED (inherited; read-only DB access not available to this investigation).

## FINDING-BASE-004
- Finding: Student learning routes exist in `backend/src/routes/learning.ts` for Primary/JSS (`/topics`), SS1 (`/ss1/lessons`) and SS2/SS3 (`/ss23/*`). Existence of routes does not show any package is returned.
- Commit: `eef381ddef8671e038ea3f8785570aa028db4f0c`. Status: VERIFIED (static read of route registration only).

## FINDING-P1-001
- Class: Primary 1. Subject: all.
- Finding: Revised-NERDC (Sept 2025) per-subject PDFs are hosted at `lmis.nerdcportals.com.ng/pry_1/necurrdc/<n>.pdf` (only n=12, CCA, previously retrieved). From the 2026-12-19 investigation environment `lmis.nerdcportals.com.ng` and `www.nerdc.gov.ng` do not resolve (curl exit 6) and the web-fetch tool refuses URLs not returned by search; web search surfaced only the 2012 `nerdc.gov.ng/content_manager/primary/pri1-3_*.pdf` curriculum (NOT the revised standard) and third-party schemes of work. No new revised Primary 1 source was obtained.
- Evidence: curl test + search results, 2026-12-19. Status: VERIFIED (environment limitation); sources remain NOT RETRIEVED.

## FINDING-P1-002
- Class: Primary 1.
- Finding: Legacy archive baseline has rows for English Language, Mathematics, Basic Science, Basic Technology, Civic Education, Computer Studies, Cultural & Creative Arts, Home Economics, Agricultural Science, Physical & Health Education and Social Studies. It has no rows for Nigerian Languages, CRS/IS, Nigerian History or Arabic. Basic Technology, Computer Studies, Home Economics, Agricultural Science, Civic Education and Social Studies are not revised Primary 1 subjects; Social & Citizenship Studies has no approved mapping.
- Evidence: `docs/curriculum/primary1-6/PRIMARY1_6_COVERAGE_BASELINE.csv` @ master eef381d. Status: VERIFIED for the file contents; package contents not inspected.

## FINDING-P1-ENG-001
- Class: Primary 1. Subject: English Studies.
- Finding: Revised NERDC source obtained from owner. 37 pages, 24 topics in 5 themes, full objectives/content/activities/resources/evaluation per topic; no term allocation. SHA-256 `3a70834c94502d645a53f5ab00737e9492eba15564eb2071e2ead04307843253`.
- Evidence: `docs/curriculum/nerdc-source-material/P1_ENGLISH.json`; `docs/curriculum/NERDC_OFFICIAL_PDF_FINGERPRINTS.csv`. Status: VERIFIED (extraction; page numbers cross-checked).
- Uncertainty: source has internal inconsistencies (duplicate 'Concept of Print', incomplete overview table); TOC/body treated as authoritative.

## FINDING-P1-ENG-002
- Finding: Legacy English package vs revised, title level: {'PARTIAL': 13, 'CLOSE': 2, 'TITLE_MATCH': 6, 'NOT_FOUND': 3}. 3 revised topics have no legacy counterpart; legacy 2nd term follows the old curriculum layout.
- Evidence: `docs/curriculum/inventory-evidence/P1_ENGLISH_REVISED_VS_LEGACY.csv/.md`. Status: VERIFIED at title level; content-level comparison not done.

## FINDING-P1-MAT-001
- Class: Primary 1. Subject: Mathematics.
- Finding: Owner-uploaded revised NERDC source: 32 PDF pages, 19 topics in 3 themes (Number and Numeration 8, Basic Operations 5, Mensuration and Geometry 6); no term allocation. SHA-256 `fc2c4084a2d8657c8c973d9edc6ee29dfaf52edaf93490f347ea6448ef34c7bb`. Title-level comparison with the legacy package: 11 TITLE_MATCH, 2 PARTIAL, 6 NOT_FOUND; legacy-only Capacity and Area.
- Evidence: `nerdc-source-material/P1_MATHEMATICS.json`; `inventory-evidence/P1_MATHEMATICS_REVISED_VS_LEGACY.csv/.md`; `inventory-evidence/build_p1_owner_upload_bundles.py`. Status: VERIFIED for extraction (page mapping spot-checked visually); comparison is title-level only.
- Uncertainty: TOC is an image (read visually); several outcomes repeat the same wording across consecutive topics as printed in the source; legacy files are image-heavy.

## FINDING-P1-YOR-001
- Class: Primary 1. Subject: Nigerian Languages (Yoruba).
- Finding: Owner-uploaded source: 31 PDF pages, 17 topics in 4 themes. SHA-256 `34bd37d7df722948e834679752d1a80ca1db67e54c020a6b881e9f062d5eda89`. No legacy package exists, so the package is MISSING; the source now exists. Two TOC entries share the title 'Alífábẹ́ẹ̀tì èdè Yorùbá' and are disambiguated as (1) and (2).
- Evidence: `nerdc-source-material/P1_YORUBA.json`. Status: VERIFIED for extraction at topic/page level.
- Uncertainty: the text layer detaches some tone marks (diacritics may be incomplete in extracted text); the PDF is the authority.

## FINDING-P1-IGB-001
- Class: Primary 1. Subject: Nigerian Languages (Igbo).
- Finding: Owner-uploaded source: 28 PDF pages, 14 topics. SHA-256 `2a39b8153b2cacac24f9ba1c426a88c2e0ff9ee46c7842918b8f7d0840aedea9`. No legacy package exists (package MISSING; source exists). Two near-duplicate TOC titles ('Ọgụgụ na Odide Mkpụrụedemede' and '.../abịịchịị') are kept as printed.
- Evidence: `nerdc-source-material/P1_IGBO.json`. Status: VERIFIED for extraction at topic/page level.

## FINDING-P1-HAU-001
- Class: Primary 1. Subject: Nigerian Languages (Hausa).
- Finding: Owner-uploaded source: 42 PDF pages, 23 topics in 4 themes (per the overview table image). SHA-256 `59d020b7f049f1b466fee02da7b080c377d9cec34fd5a23871d6311a7cd2e76e`. No legacy package exists (package MISSING; source exists). Body page headers label most pages 'Karatu da Rubutu'; recorded as `body_header_theme`, with the overview table used for grouping.
- Evidence: `nerdc-source-material/P1_HAUSA.json`. Status: VERIFIED for extraction at topic/page level.

## FINDING-P1-ALL-001
- Finding: Student-facing availability (API, lesson, practice) and approval state for these four subjects were NOT checked: no database or API access in this environment. They remain UNVERIFIED.

## FINDING-P1-BSC-001
- Class: Primary 1. Subject: Basic Science.
- Finding: Owner-uploaded revised NERDC source: 25 PDF pages, 11 topics in 4 themes (Our Environment 5, Living and Non-living Matter 2, Energy 1, Science, Technology and Development 3); no term allocation. SHA-256 `8b74b33aa464eedc40059efb75eef127d6fbed9ed68a2f7cd621f6cb1262a0ef`. A legacy archive package exists (20 historical topic rows); title-level comparison NOT done.
- Evidence: `nerdc-source-material/P1_BASIC_SCIENCE.json`; `inventory-evidence/build_p1_owner_upload_bundles_batch2.py`; `inventory-evidence/P1_OWNER_UPLOAD_BUILD_AUDIT_BATCH2.json`. Status: VERIFIED for extraction at topic/page level (physical = printed + 13).
- Uncertainty: TOC page numbers do not match body footers; some header/knowledge lines in the source are truncated or copied between topics (listed in `known_source_inconsistencies`).

## FINDING-P1-PHE-001
- Class: Primary 1. Subject: Physical and Health Education.
- Finding: Owner-uploaded revised NERDC source: 21 PDF pages, 9 topics in 6 themes; no term allocation. SHA-256 `7d8279146d054418a28e227d07c95a7176c1331a08cba66a92c182521f77761b`. A legacy archive package exists (12 historical topic rows); comparison NOT done.
- Evidence: `nerdc-source-material/P1_PHYSICAL_HEALTH_EDUCATION.json`; builder and audit as above. Status: VERIFIED for extraction at topic/page level (physical = printed + 11).
- Uncertainty: physical pages 4-9 (foreword/preface) have no text layer; last topic page has no printed number (taken as 9).

## FINDING-P1-CRS-001
- Class: Primary 1. Subject: Christian Religious Studies.
- Finding: Owner-uploaded revised NERDC source: 24 PDF pages, 11 topics in 3 themes; no term allocation. SHA-256 `c2e7cd753e86a204fbc83db5fc551c5d9654a17808025ec102302d0be5e626a2`. No legacy package found, so the package is MISSING; the source now exists. Printed footers run 1-4, 6-12 (no 5); mapping is explicit.
- Evidence: `nerdc-source-material/P1_CRS.json`; builder and audit as above. Status: VERIFIED for extraction at topic/page level.
- Uncertainty: the TOC omits 'God the Creator' and repeats 'God's Gift of His Son'; the overview table and body agree on 11 topics.

## FINDING-P1-ISL-001
- Class: Primary 1. Subject: Islamic Studies.
- Finding: Owner-uploaded revised NERDC source: 19 PDF pages, 6 topics in 5 themes; no term allocation. SHA-256 `fee8a091d21fccd9386b6da1224af07e7aa6a3939dd6145b92fdebadfbe3cec0`. No legacy package found, so the package is MISSING; the source now exists.
- Evidence: `nerdc-source-material/P1_ISLAMIC_STUDIES.json`; builder and audit as above. Status: VERIFIED for extraction at topic/page level (physical = printed + 12).
- Uncertainty: Arabic text-layer ordering/shaping is unreliable (PDF is the authority). Two text-layer observations are NOT visually confirmed: the alphabet list shows ذ twice with no د, and the names-of-Allah list has 35 entries against 33 stated. The source states 5 prophets in the objectives but 3 in the evaluation guide.

## FINDING-P1-ALL-002
- Finding: These four bundles are source material only. Staging, validation, approval and student-facing availability remain UNVERIFIED (no database or API access here). Owner-upload fingerprints are recorded in the bundles and above, not in `NERDC_OFFICIAL_PDF_FINGERPRINTS.csv`, which the owner restricted to official URLs in commit 544fd34. The Mathematics register row still cites that CSV (stale reference, left untouched as another agent's row).
