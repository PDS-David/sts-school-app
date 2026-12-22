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

## FINDING-P1-ARA-001
- Class: Primary 1. Subject: Arabic Language (Optional).
- Finding: Owner-uploaded revised NERDC source: 22 PDF pages, 5 topics in 2 themes (TOC: Pronunciation 3, Expression 2); no term allocation. SHA-256 `71ffda7cedb4ee1e171d9dbd5e37f847ef2c6db80eda4aa2c7d728a732ca158a`. No legacy package found, so the package is MISSING; the source now exists. Topics 1, 3, 4, 5 span two pages each.
- Evidence: `nerdc-source-material/P1_ARABIC.json`; `inventory-evidence/build_p1_owner_upload_bundles_batch3.py`; `inventory-evidence/P1_OWNER_UPLOAD_BUILD_AUDIT_BATCH3.json`. Status: VERIFIED for extraction at topic/page level (TOC and the numbers page rendered and read visually; footers checked; physical = printed + 12).
- Uncertainty: the Arabic text layer is garbled (ligature/ordering artefacts), so `source_material` is NOT reliable for wording; the PDF is the authority. Topic 2's title says numbers 1-5 while its content runs to 50. Only pages 12 and 15 were viewed as images; the other body pages were read from the text layer and mapped by footer numbers.

## FINDING-P1-CCA-001
- Class: Primary 1. Subject: Cultural & Creative Arts.
- Finding: Revised NERDC source, 29 PDF pages, 16 topics in 3 themes (Arts and Crafts 10, Culture and Tradition 3, Performing Arts and Entertainment 3); no term allocation. SHA-256 `14401149d1dd2249f1e443d40d771be2bf99dd83ce7536163311cfc2cc0bbe3b`, identical to the official-URL file already fingerprinted as P1_CCA, so the earlier TOC-only extraction is now backed by full body pages. A legacy archive package exists (21 historical topic rows); comparison NOT done.
- Evidence: pre-existing canonical bundle `nerdc-source-material/P1_CCA.json` (16 topics, official-URL extraction; kept unchanged); new page-mapped cross-check `inventory-evidence/P1_CCA_PAGEMAP.json` (adds physical pages and footer verification); builder and audit as above. Both agree on the 16 titles, themes and page order. Status: VERIFIED for extraction at topic/page level. Note: an earlier commit in this session overwrote the canonical file by mistake; it was restored from the previous commit. The earlier register note said 15 TOC rows; the TOC and bundle have 16.
- Uncertainty: none beyond source typos listed in the bundle.

## FINDING-P1-SCS-001
- Class: Primary 1. Subject: Social and Citizenship Studies.
- Finding: Owner-uploaded revised NERDC source: 30 PDF pages, 17 topics in 5 themes (Civic Responsibilities and Social Justice 5, Culture and Identity 7, Life Skills 1, Environment and Sustainability 3, Digital Economy and Financial Literacy 1); no term allocation. SHA-256 `b6cee0bd4336dc1ecf3b08ab6cc69264405266d1bfe81a986c82b04ade73b6c2`. No legacy package found, so the package is MISSING; the source now exists.
- Evidence: `nerdc-source-material/P1_SOCIAL_CITIZENSHIP_STUDIES.json`; builder and audit as above. Status: VERIFIED for extraction at topic/page level (footers checked; physical = printed + 12).
- Uncertainty: pages were read from the text layer, not as images; titles match the TOC and overview table except 'Attitude and Values' in the body.

## FINDING-P1-HIS-001
- Class: Primary 1. Subject: Nigerian History.
- Finding: Owner-uploaded revised NERDC source: 19 PDF pages, 6 topics in 4 themes (Concept of History, Origins and Peopling, Heroes and Heroines in Nigeria, Political Developments 3); no term allocation. SHA-256 `30e3b44f8a00b98e3916aee219b5c696624f576b7154881b8766346a974920ad`. No legacy package found, so the package is MISSING; the source now exists.
- Evidence: `nerdc-source-material/P1_NIGERIAN_HISTORY.json`; builder and audit as above. Status: VERIFIED for extraction at topic/page level (footers 1-6 checked).
- Uncertainty: physical pages 4-9 have no text layer and no raster images (vector-drawn). Page 4 was viewed (NERDC office addresses); pages 5-9 (foreword/preface) were NOT read.

## FINDING-P1-ALL-003
- Finding: With these four bundles, every one of the 13 Primary 1 offerings in the register has a revised NERDC source (English, Mathematics, Yoruba, Igbo, Hausa, Basic Science, PHE, CRS, Islamic Studies, Arabic, CCA, Social and Citizenship Studies, Nigerian History). Staging, validation, approval and student-facing availability remain UNVERIFIED for all of them (no database or API access here).

## FINDING-P2-ENG-001
- Class: Primary 2. Subject: English Studies.
- Finding: Owner-uploaded revised NERDC source: 30 PDF pages, 16 topics in 4 themes (Reading 5, Listening and Speaking 3, Grammatical Accuracy 7, Writing 1); no term allocation. SHA-256 `37c154636cfd079b0a10352697e565875e5429ecc52d913e400b30bdc5c6a736`. Legacy 'English Language' Primary 2 files exist for 3 terms in the archive baseline; revised-vs-legacy title comparison NOT done.
- Evidence: `nerdc-source-material/P2_ENGLISH.json`; `inventory-evidence/build_p2_owner_upload_bundles.py`; `inventory-evidence/P2_OWNER_UPLOAD_BUILD_AUDIT.json`. Status: VERIFIED for extraction at topic/page level (printed footer number on every topic page equals its TOC number; physical = printed + 13).
- Uncertainty: source copy-paste inconsistencies are listed in the bundle (e.g. continuous-tenses activities copied from the simple-tenses topic; IPA symbols garbled in the text layer).

## FINDING-P2-MAT-001
- Class: Primary 2. Subject: Mathematics.
- Finding: Owner-uploaded revised NERDC source: 29 PDF pages, 15 topics in 5 themes (Number and Numeration 2, Basic Operations 3, Algebraic Processes 1, Mensuration and Geometry 8, Everyday Statistics 1); no term allocation. SHA-256 `f19f2a42729c29d8e200449c70b8fa46822dc3af6c79d63253021a6923ade695`. Legacy Primary 2 Mathematics files exist for 3 terms; the 3rd-term legacy file is flagged BLOCKED_CROSS_CLASS_DUPLICATE in the baseline. Title comparison NOT done.
- Evidence: `nerdc-source-material/P2_MATHEMATICS.json`; builder and audit as above. Status: VERIFIED for extraction at topic/page level (physical = printed + 13).
- Uncertainty: fraction numerators/denominators fall on separate lines in the text layer; the PDF is the authority.

## FINDING-P2-YOR-001
- Class: Primary 2. Subject: Nigerian Languages (Yoruba).
- Finding: Owner-uploaded source: 33 PDF pages, 18 topics in 4 themes (Ìgbáradì fún Ilé-ẹ̀kọ́ 1, Àṣà 3, Èdè 11, Gbígbọ́ àti sísọ 3); no term allocation. SHA-256 `245fe62350872478edc753fc7cdd04a2e4a23871dd894134f39ad592604b1584`. No legacy Primary 2 Yoruba rows in the archive baseline, so the package is MISSING; the source now exists.
- Evidence: `nerdc-source-material/P2_YORUBA.json`; builder and audit as above. Status: VERIFIED for extraction at topic/page level (physical = printed + 14; TOC and body footer numbers agree).
- Uncertainty: the introduction's overview table lists topics that do not match the Primary 2 TOC and body (TOC and body used); the text layer detaches some tone marks, so the PDF is the authority for diacritics.

## FINDING-P2-HAU-001
- Class: Primary 2. Subject: Nigerian Languages (Hausa).
- Finding: Owner-uploaded source: 34 PDF pages, 20 topics in 3 themes (Shirin Fara Karatu 1, Karatu da Rubutu 8, Harshe 11); one body page per topic; no term allocation. SHA-256 `21b174e7f06959a6e49a6b90b4f52c263d13db426462ae1ca8ec55f6ac6b2bb3`. No legacy Primary 2 Hausa rows in the archive baseline (package MISSING; source exists). Two TOC entries share the title 'Sauƙaƙan Jumloli' and are disambiguated as (1) and (2).
- Evidence: `nerdc-source-material/P2_HAUSA.json`; builder and audit as above. Status: VERIFIED for extraction at topic/page level (physical = printed + 13; body themes agree with the overview-table image, checked visually).
- Uncertainty: printed 17 and 18 carry identical outcome wording as printed in the source.

## FINDING-P2-ALL-001
- Finding: Of the 13 Primary 2 offerings in the register, 4 now have a revised NERDC source (English, Mathematics, Yoruba, Hausa). Nine have no source yet: Igbo, Basic Science, Physical & Health Education, CRS, Islamic Studies, Nigerian History, Social and Citizenship Studies, Cultural & Creative Arts, Arabic. Staging, validation, approval and student-facing availability (API, lesson, practice) for the four were NOT checked: no database or API access in this environment. They remain UNVERIFIED.
- Evidence: `STUDENT_CURRICULUM_COVERAGE_REGISTER.csv` (Primary 2 rows). Status: VERIFIED (register state).

## FINDING-P2-HIS-001
- Class: Primary 2. Subject: Nigerian History.
- Finding: Owner-uploaded source: 19 PDF pages; the table of contents lists 7 topics but the body has 6 topic pages (printed 1-6) in 3 themes (Origins and Peopling 2, Geography and Environment 1, Political Developments in Nigeria 3). The TOC entry 'Early Heroes and Heroines in Nigeria 1' has no body page, and from the fourth entry on the TOC page numbers are one higher than the body footers. SHA-256 `4f748d83467637be60c9cefa99b498f71f08ecb27bb95bc4b4869033d9ef8d11`. No legacy Primary 2 Nigerian History rows exist in the archive baseline. Status: PARTIAL pending owner confirmation (possible missing topic page).
- Evidence: `nerdc-source-material/P2_NIGERIAN_HISTORY.json` (field `toc_note` on topic 4; `known_source_inconsistencies`); `inventory-evidence/build_p2_owner_upload_bundles_batch2.py`; `inventory-evidence/P2_OWNER_UPLOAD_BUILD_AUDIT_BATCH2.json`. Extraction VERIFIED at topic/page level (physical = printed + 12).
- Uncertainty: whether the missing TOC topic was dropped from the body or is the same topic as printed 4 under another title.

## FINDING-P2-ISL-001
- Class: Primary 2. Subject: Islamic Studies.
- Finding: Owner-uploaded source: 21 PDF pages, 7 topics in 5 themes (Qur’an and Tajwid 3, Tauhid 1, Fiqh 1, Sirah 1, Tahdhib 1); no term allocation. SHA-256 `27b1353c9726cd70f1f24ba6dddad6e2b7627afd364bbed893eac98a8142759c`. No legacy Primary 2 Islamic Studies rows in the archive baseline (package MISSING; source exists).
- Evidence: `nerdc-source-material/P2_ISLAMIC_STUDIES.json`; batch-2 builder and audit. Status: VERIFIED for extraction at topic/page level (physical = printed + 13).
- Uncertainty: Arabic script is partly embedded and may be reversed or dropped in the text layer; the PDF is the authority.

## FINDING-P2-CRS-001
- Class: Primary 2. Subject: Christian Religious Studies.
- Finding: Owner-uploaded source: 38 PDF pages, 18 topics in 3 themes (Talking to God Through Jesus Christ 6, The Life of Jesus Christ 7, The Story of Salvation 5); topics span 1-2 pages; no term allocation. SHA-256 `5eb92dce6301b13d7f6d70cf80d2e2e2784357e5783733ad2da476a5f8f8efa2`. No legacy Primary 2 CRS rows in the archive baseline (package MISSING; source exists).
- Evidence: `nerdc-source-material/P2_CRS.json`; batch-2 builder and audit. Status: VERIFIED for extraction (every page in each topic span carries the expected printed footer; physical = printed + 13).
- Uncertainty: page overflow cells are kept with the topic that started on the previous page.

## FINDING-P2-PHE-001
- Class: Primary 2. Subject: Physical & Health Education.
- Finding: Owner-uploaded source: 27 PDF pages, 13 topics in 6 themes using body headers (Motor Skills Development 2, Athletics 2, Team Sports 2, Aquatic Sports 1, Health and Wellness 1, Safety and Emergency Preparedness 5); no term allocation. SHA-256 `339943bd9bac6c1675e91011b76b250d673292a6a34f3d7ea8071953f1fdebac`. Legacy Primary 2 PHE files exist for 3 terms in the archive baseline; title comparison NOT done.
- Evidence: `nerdc-source-material/P2_PHE.json`; batch-2 builder and audit. Status: VERIFIED for extraction at topic/page level (physical = printed + 13).
- Uncertainty: the TOC layout groups two topics differently from the body headers; body headers used.

## FINDING-P2-BSC-001
- Class: Primary 2. Subject: Basic Science.
- Finding: Owner-uploaded source: 30 PDF pages, 12 topics in 4 themes (Our Environment 7, Living and Non-living Matter 2, Energy 1, Science, Technology and Development 2); seven topics run over two pages; no term allocation. SHA-256 `88f3c2eaa8adf7657325ae0d1d90dae7258c303d50cf7eeb7aaa774baac6922c`. Legacy Primary 2 Basic Science files exist for 3 terms; title comparison NOT done.
- Evidence: `nerdc-source-material/P2_BASIC_SCIENCE.json`; batch-2 builder and audit. Status: VERIFIED for extraction (physical = printed + 12; spans from TOC start pages, every page footer checked).
- Uncertainty: continuation pages have no header, so their topic assignment rests on the TOC start pages.

## FINDING-P2-ALL-002
- Finding: Of the 13 Primary 2 offerings, 9 now have a revised NERDC source (English, Mathematics, Yoruba, Hausa, Nigerian History, Islamic Studies, CRS, PHE, Basic Science). Four still have none: Igbo, Social and Citizenship Studies, Cultural & Creative Arts, Arabic. Staging, validation, approval and student-facing checks for all nine remain UNVERIFIED (no database or API access).
- Evidence: `STUDENT_CURRICULUM_COVERAGE_REGISTER.csv` (Primary 2 rows). Status: VERIFIED (register state).

## FINDING-P2-SCS-001
- Class: Primary 2. Subject: Social and Citizenship Studies.
- Finding: Owner-uploaded source: 37 PDF pages, 22 topics in 5 themes (Civic Responsibilities and Social Justice 7, Culture and Identity 6, Governance 6, Digital Economy and Financial Literacy 2, Globalisation and International Relations 1); two topics run over two pages (Indigenous Nigerian Foods and nutritional value 11-12; Healthy cooking 13-14); no term allocation. SHA-256 `3c262baecd0fc25b66b2a6f88c65a004f2826aecbbc60b1101c34dc45b5a12c9`. Legacy 'Social Studies' Primary 2 row seen (1st Term); title comparison NOT done.
- Evidence: `nerdc-source-material/P2_SOCIAL_CITIZENSHIP_STUDIES.json`; `inventory-evidence/build_owner_upload_bundles_batch3.py`; `inventory-evidence/OWNER_UPLOAD_BUILD_AUDIT_BATCH3.json`. Status: VERIFIED for extraction (every body page 1-24 carries the expected printed footer; physical = printed + 12; every topic has a learning outcome).
- Uncertainty: continuation pages have no header, so their topic assignment rests on the TOC start pages.

## FINDING-P2-CCA-001
- Class: Primary 2. Subject: Cultural & Creative Arts.
- Finding: Owner-uploaded source: 31 PDF pages, 18 topics in 3 themes (Arts and Crafts 10, Culture and Traditions 2, Performing Arts and Entertainment 6), one page per topic; no term allocation. SHA-256 `4482028ef5b886f7229d05204fc9228c0bc46f001bd03772f6b11784daa1fed7`. Legacy Primary 2 CCA rows exist for 3 terms; title comparison NOT done.
- Evidence: `nerdc-source-material/P2_CCA.json`; batch-3 builder and audit. Status: VERIFIED for extraction (printed pages 1-18 footers checked; physical = printed + 12).
- Uncertainty: body theme headers vary in wording on four pages (body_header_theme recorded); TOC themes used.

## FINDING-P4-ENG-001
- Class: Primary 4. Subject: English Studies.
- Finding: The owner-uploaded PDF is byte-identical (SHA-256 `5178716024e91a9f1b81b474d32724bbc60dbf4ec045940e621a5c3509f6e8a0`) to the official file already fingerprinted in `primary1-6/NERDC_PRIMARY1_6_SOURCE_STATUS.csv`, which had only the TOC (19 topics). The bundle now adds full per-topic tables for all 19 topics (31 PDF pages; Listening and Speaking 7, Grammatical Accuracy 7, Reading 3, Writing 2); topic set and order match the earlier TOC register; no term allocation. Five topics share printed pages 7-8 (idioms/homophones; tenses/nouns/adjectives) and are split at their table rows.
- Evidence: `nerdc-source-material/P4_ENGLISH.json`; batch-3 builder and audit. Status: VERIFIED for extraction at topic/page level (printed pages 1-17 footers checked; physical = printed + 13).
- Uncertainty: for topics on shared pages, learning outcome and focal competency are the page-level values (the source states them once per page).

## FINDING-P2-ALL-003
- Finding: Of the 13 Primary 2 offerings, 11 now have a revised NERDC source (adds Social and Citizenship Studies and Cultural & Creative Arts). Two still have none: Igbo and Arabic. Staging, validation, approval and student-facing checks remain UNVERIFIED (no database or API access). Primary 4: English Studies is now source-detailed (1 of 16 rows); the other Primary 4 rows are untouched.
- Evidence: `STUDENT_CURRICULUM_COVERAGE_REGISTER.csv`. Status: VERIFIED (register state).


## FINDING-P2-IGB-ARA-001
- Class: Primary 2. Subjects: Nigerian Languages (One Nigerian Language) [Igbo] and Arabic Language (Optional).
- Owner source availability: Owner explicitly reports that neither Primary 2 Igbo nor Primary 2 Arabic curriculum document is available to attach. Record both as **SOURCE MATERIAL REQUIRED — OWNER DOES NOT HAVE DOCUMENT**. No topic titles, subtopics, objectives, sequence or topic counts can be established from an authoritative grade-specific source; none have been invented.
- Authoritative offering evidence: `primary1-6/NERDC_PRIMARY1_6_SUBJECT_OFFERINGS.csv` records Primary 2 Igbo as a choice under Nigerian Languages (required one-of) and Arabic Language as optional, citing the NERDC approved subject offerings notice dated 2025-09-08. This notice establishes subject offering only, not Primary 2 topic content.
- Grade-specific source status: `primary1-6/NERDC_PRIMARY1_6_SOURCE_STATUS.csv` records both Primary 2 options as `SOURCE_NOT_RETRIEVED`, with zero verified topics, no verified outcomes, no retrieved binary fingerprint and term allocation `NOT_SPECIFIED`.
- Repository search: no `P2_IGBO.json` or `P2_ARABIC.json` exists in `nerdc-source-material/`; no Primary 2 Igbo or Arabic grade-specific curriculum package was found in the repository tree. The repository contains `P1_IGBO.json` and `P1_ARABIC.json`; these are Primary 1 sources and are not substitutes. Primary 2 Islamic Studies source content may mention Arabic script/letters but is a different subject and is not an Arabic Language curriculum.
- Legacy distinction: the historical Primary 1–6 archive baseline contains no Primary 2 Igbo or Arabic subject rows. That baseline is an 11-subject legacy crosswalk, not the revised NERDC offering denominator; its absence is not proof that an old curriculum never existed. No older or other-class material has been adopted.
- Implementation readiness: no Primary 2 Igbo/Arabic source bundle or exact-grade package is present in the inspected repository. Package validation, curriculum approval, student API availability, AI lesson availability and practice/exercise availability are **UNVERIFIED**; no database/API access was used to establish live availability. Source absence and app readiness are separate findings.
- Evidence paths: `docs/curriculum/primary1-6/NERDC_PRIMARY1_6_SOURCE_STATUS.csv`; `docs/curriculum/primary1-6/NERDC_PRIMARY1_6_SUBJECT_OFFERINGS.csv`; `docs/curriculum/nerdc-source-material/P1_IGBO.json`; `docs/curriculum/nerdc-source-material/P1_ARABIC.json`; `docs/curriculum/nerdc-source-material/README.md`; `docs/curriculum/STUDENT_CURRICULUM_COVERAGE_REGISTER.csv`; `docs/curriculum/STUDENT_CURRICULUM_COMPLETION_LEDGER.csv`; `backend/src/db/primaryCurriculumResolutions.ts`; `backend/src/services/studentLearningSubjects.ts`; `backend/src/routes/learning.ts`.
- Next action: owner must supply authoritative revised NERDC Primary 2 Igbo and Primary 2 Arabic documents (or identify an authorised official source location). After receipt, inspect the actual source and record edition, pages, topics, subtopics and outcomes. Do not infer content from Primary 1, legacy records or general knowledge.
- Status: SOURCE MATERIAL REQUIRED — OWNER DOES NOT HAVE DOCUMENT. Inventory finding recorded; curriculum intake cannot be completed until authoritative source material is available.


## FINDING-P4-ENG-REVERIFY-001
- Class: Primary 4. Subject: English Studies.
- Reverification date: 2026-12-22.
- The owner-uploaded PDF is byte-identical to the existing `docs/curriculum/nerdc-source-material/P4_ENGLISH.json` source bundle: SHA-256 `5178716024e91a9f1b81b474d32724bbc60dbf4ec045940e621a5c3509f6e8a0`, 1,214,109 bytes, 31 physical pages. Existing bundle contains 19 topics and detailed per-topic tables. The prior inventory record is retained; no duplicate topic entry or source bundle was created.
- Existing source-ingestion commit: `cfab3472854489d2e4a715d67eb5069aabf56bc8`.
- Status: source fingerprint and existing 19-topic extraction reverified. Term allocation remains unspecified; student package, validation, approval and subject-specific student delivery remain separate/unverified.

## FINDING-P4-MAT-001
- Class: Primary 4. Subject: Mathematics.
- Source: owner-uploaded `MATHEMATICS FOR PRIMARY 4`, NERDC New Revised Basic Education Curriculum, September 2025; 36 physical PDF pages (physical page 36 is blank); 5,517,557 bytes; SHA-256 `88722082b7f69af82cc7a1575488a4fad3917906c30620811037a45a859e7697`.
- The overview table on physical page 11 contains 22 topic rows. The 22 body tables run in sequence on physical pages 14–35. Topic titles, page-level learning outcomes and focal competencies are indexed in `nerdc-source-material/P4_MATHEMATICS.json`; the body-page text extraction for physical pages 14–35 is preserved in `inventory-evidence/P4-MATHEMATICS-PDF-TEXT.json.gz`. No term allocation is specified.
- Topic sequence: Whole Numbers; Whole Numbers (Contd.); Whole Numbers (Contd.); Fractions; Addition and Subtraction; Addition and Subtraction continued; Addition and Subtraction continued; Multiplication (1); Multiplication (2); Division; Estimation; Open sentence; Money 1; Money 2; Length; Weight; Time; Area; Capacity; Plane shapes; Three dimensional shapes; Bar graph.
- Source anomalies retained without correction: (1) physical page 10 (printed ix) says “BST curriculum” in the overview sentence; (2) physical page 30 (printed 17), Time performance objectives are numbered 1, 3, 4, 5, 6, with item 2 absent. The original page images for physical pages 10, 11, 14 and 30 were inspected.
- Repository check correction: an existing legacy P4 Mathematics export is present in `backend/src/db/primary4/sourceManifest.json`: 31 records (11 first term, 11 second term, 9 third term), with 24 `CONTENT_PRESENT` and 7 `SHORT_SOURCE_REVIEW`. `backend/src/utils/primary4Delivery.ts` resolves these export records by exact identity and source-text hash. Generic student `GET /topics` and `POST /topics/:id/lesson` routes are present in `backend/src/routes/learning.ts`; student practice `POST /sets` is present in `backend/src/routes/classPractice.ts` and requires a completed topic plus generated learner lesson. These are implementation and legacy-export findings only: the 31 legacy records have not been mapped one-to-one to the revised 22-topic NERDC source, and live database row availability was not checked. Revised NERDC package validation and curriculum approval remain UNVERIFIED; AI lesson and practice live availability remain UNVERIFIED. No database/API calls were made.
- Validation: source fingerprint recomputed; 22 overview rows matched 22 body-page records; page sequence 14–35 is contiguous; no missing topic row in the extracted inventory. No importer/package validation or live student test was run.
- Status: FINDINGS_SAVED; inventory-only. Owner term allocation and approval are outstanding.

## FINDING-P4-LANGUAGE-SOURCE-BLOCK-001
- Class: Primary 4. Subjects: Yoruba, Igbo and Hausa.
- The user assignment expected these three PDFs, but only the P4 English Studies and P4 Mathematics PDFs were available in this execution context. No Yoruba, Igbo or Hausa binary was accessible to fingerprint or inspect; no topic count, page sequence or extraction is claimed for them.
- Owner-reported anomalies are preserved as unverified leads, not source findings: Yoruba garbled tone marks/letters (requires original page-image inspection); Igbo includes numbers 1–500 and addition/subtraction in the language curriculum; Hausa has a Primary 5 heading on PDF page 18 and an empty fifth Waƙa assessment item.
- Status: BLOCKED_SOURCE_NOT_AVAILABLE_IN_SESSION. Re-upload each exact Primary 4 PDF; do not substitute another class, legacy curriculum or general knowledge, and do not silently correct the reported anomalies.


## FINDING-P4-MAT-LEGACY-001 — existing Primary 4 Mathematics export and delivery implementation
- Repository inspection correction, 2026-12-22: `backend/src/db/primary4/sourceManifest.json` contains 31 legacy Mathematics records: 11 first term, 11 second term, 9 third term. Review flags: 24 `CONTENT_PRESENT`, 7 `SHORT_SOURCE_REVIEW`.
- `backend/src/utils/primary4Delivery.ts` contains the Primary 4 source resolver. For export rows it checks topic identity and source-reference SHA-256; records with `SHORT_SOURCE_REVIEW` remain flagged for review. Existing Primary 4 source-delivery and source-resolution tests are present in `tests/primary4/`, but were not executed in this remote inspection.
- Student implementation exists: `backend/src/routes/learning.ts` provides `GET /topics` and `POST /topics/:id/lesson`; `backend/src/routes/classPractice.ts` provides `POST /sets`, gated on an already completed topic and generated learner lesson.
- These legacy records are not proven to be an exact match for the September 2025 revised NERDC source and were not mapped one-to-one to the new 22-topic sequence. No DB query was made, so current student-visible Mathematics topics, generated lesson availability and practice availability remain UNVERIFIED.


## FINDING-P5-LANGUAGE-INTAKE-001 — Primary 5 Yoruba, Igbo and Hausa owner upload
See `inventory-evidence/FINDING-P5-LANGUAGE-INTAKE-001.md` for file sizes, fingerprints, intake findings and limitations.
- Yoruba and Hausa PDFs were present in the owner ZIP; Igbo was absent. The documents are identified as Primary 5, not Primary 4.
- Yoruba: 30 pages; 13 overview entries only; tone-mark extraction requires original-page verification.
- Hausa: 34 pages; 19 overview entries only; Primary 5 heading on PDF page 18 confirmed; fifth Waƙa assessment item on PDF page 23 is populated and preserved verbatim.
- Igbo: no fingerprint or topic count possible; reported number/addition anomaly remains unverified.
- All three subjects remain incomplete. No source bundle, runtime package, validation, approval or student-facing readiness is claimed.


## FINDING-JSS1-SOURCE-INTAKE-001
- Class: JSS1. Subject: 22 supplied source PDFs across general, language, religious, arts, science, business and trade titles.
- Finding: Owner-uploaded `JSS1.zip` (68,456,442 bytes; SHA-256 `c6ec477f6f75c41f6c0b8fb014f5ae1956fe777dacd4db4bf24b8ae32d7f54bf`) contains 22 PDFs totalling 79,134,058 bytes and 716 pages. All 22 opened and yielded extractable text. Twenty TOC pages were located in the text layer; preliminary TOC counts total 298 rows. Business Studies and Intermediate Science TOCs were not located in the text layer and are not counted.
- Scope: Six trade-subject curricula are present; the upload does not establish that all six are mandatory offerings. Canonical JSS1 offering/option matrix remains to be verified.
- Evidence: `docs/curriculum/nerdc-source-material/JSS1_SOURCE_INVENTORY.json`; `docs/curriculum/NERDC_JSS1_PDF_FINGERPRINTS.csv`; `docs/curriculum/inventory-evidence/FINDING-JSS1-SOURCE-INTAKE-001.md`.
- Status: SOURCE_INTAKE_PARTIAL. TOC/body reconciliation and complete topic/objective extraction remain outstanding. No term allocation inferred; package validation, approval, DB and student delivery remain UNVERIFIED.
