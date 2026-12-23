# JSS 2 revised NERDC owner-upload reconciliation

Date: 2026-12-22

## Provenance and byte verification

The owner-provided JS2.zip contains 18 PDF files (16,686,645 bytes; SHA-256 4e1801af1b4dbb27ae39aa0a866eff11e27fa13a74d6e47feefade1dc73ab51a). Each member was read from the uploaded archive and independently hashed. All 18 file sizes, SHA-256 values, PDF page counts, JSS 2 cover labels, and September 2025 cover evidence were checked.

- Seventeen PDFs reproduce existing LMIS candidate fingerprints: 12 core-subject PDFs and five trade PDFs (slots 1, 2, 3, 4 and 6). The local owner-upload bytes match their candidate SHA-256, byte-size and page-count records.
- The eighteenth is JSS 2 Computer Hardware and GSM Repairs (trade slot 5). Its PDF is present in the owner upload and its cover identifies JSS 2 and the September 2025 edition, but the earlier official LMIS listing had no usable PDF URL for this slot. It remains owner-supplied evidence, not an independently verified official listing.
- The matching candidate records remain NOT_APPROVED in the earlier LMIS verification evidence. Matching a PDF fingerprint and reviewing its cover do not constitute curriculum approval or student-release approval.
- Nigerian History reproduces the official fingerprint in NERDC_OFFICIAL_PDF_FINGERPRINTS.csv and the existing source bundle.
- The English Studies PDF is not in this upload. Its official URL and fingerprint are already recorded separately; the official PDF endpoint is reachable and its cover/TOC identify the September 2025 JSS 2 curriculum.

The companion CSV records uploaded filenames, source titles, byte sizes, SHA-256 values, page counts, prior candidate URLs, and approval boundaries. These candidate PDFs are not promoted into the official fingerprint manifest by this reconciliation.

## Existing revised source bundles

### Nigerian History

The generated JSS2_NIGERIAN_HISTORY.json bundle contains seven topics in the same order as the seven-row TOC register. All seven topics have non-empty source material. The registered learning outcomes and PDF-extracted learning outcomes match after case normalization; three empire outcomes differ only in initial capitalization. The bundle's PDF hash equals the uploaded PDF hash and the official fingerprint.

### English Studies

The 20-row TOC register preserves the PDF's topic order and learning outcomes. The 34-page PDF's overview table includes the page-18 topic “Reading and Appreciation of short plays”, but the printed TOC jumps from page 17 to page 19. The page-18 body heading is “Reading and Appreciating class-appropriate plays”. The existing builder has an explicit page-18 heading mapping, so this omission is recoverable from the same source rather than an invented topic.

The generated JSS2_ENGLISH.json bundle is absent from the current master snapshot. PR #1235 now runs the existing verified-PDF builder for all 12 configured source PDFs, including JSS2 English, before running the legacy archive audit. The bundle remains pending until that CI job succeeds; no substitute source material or term allocation has been invented. The TOC register's term_allocation=NOT_SPECIFIED is retained.

## Source identity and release boundary

These revised NERDC packages are not the same as the legacy term-by-term school notes in JSS2-original.zip. No automatic mapping is made between:
- Digital Technologies and legacy Computer Studies;
- Intermediate Science and legacy Basic Science;
- Social and Citizenship Studies and legacy Social Studies/Civic Education;
- Nigerian History and legacy History;
- English Studies and legacy English Language.

The 17 matching candidate PDFs and the owner-supplied Trade 5 PDF are not marked curriculum-approved or student-ready. Topic extraction, outcome verification, independent review, subject mapping, and student release remain separate gates. The three missing JSS 2 language listing entries (Igbo, Arabic, French) remain unresolved; no missing subject PDF has been fabricated.

## 2026-12-23 Agent 1 student-content package update

- The seven-topic revised Nigerian History source bundle now has a separate seven-lesson student package at `docs/curriculum/incoming/jss2/student_packages/nigerian-history/`.
- All 29 source performance objectives are mapped in `OBJECTIVE_REGISTER.csv`; each lesson includes teaching content, activities, assessment and model answers.
- This is a content package, not a subject-catalogue alias or approval to merge revised Nigerian History into legacy History.
- Term/week placement remains unspecified by NERDC and requires school timetable approval. No student release or production import has occurred.
