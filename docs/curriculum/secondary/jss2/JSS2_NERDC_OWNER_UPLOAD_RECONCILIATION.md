# JSS 2 revised NERDC owner-upload reconciliation

Date: 2026-12-22

## Provenance and byte verification

The owner-provided \`JS2.zip\` contains 18 PDF files (16,686,645 bytes; SHA-256 \`4e1801af1b4dbb27ae39aa0a866eff11e27fa13a74d6e47feefade1dc73ab51a\`). Each member was read from the uploaded archive and independently hashed. All 18 file sizes, SHA-256 values, PDF page counts, JSS 2 cover labels, and September 2025 cover evidence were checked.

- 17 files reproduce SHA-256/size/page-count records already present in the earlier LMIS candidate evidence.
- The 18th is JSS 2 Computer Hardware and GSM Repairs (trade slot 5). Its PDF is present in the owner upload and its cover identifies JSS 2 and the September 2025 edition, but the earlier official LMIS listing had no usable PDF URL for this slot. It remains owner-supplied evidence, not an independently verified official listing.
- Nigerian History reproduces the official fingerprint in \`NERDC_OFFICIAL_PDF_FINGERPRINTS.csv\` and the existing source bundle.
- The English Studies PDF is not in this upload. Its official URL and fingerprint are already recorded separately; the official PDF endpoint is reachable and its cover/TOC identify the September 2025 JSS 2 curriculum.

The CSV records the uploaded filenames, source titles, byte sizes, SHA-256 values, page counts, prior candidate URLs, and verification status. It does not promote candidate PDFs into the official fingerprint manifest.

## Existing revised source bundles

### Nigerian History

The generated \`JSS2_NIGERIAN_HISTORY.json\` bundle contains seven topics in the same order as the seven-row TOC register. All seven topics have non-empty source material. The registered learning outcomes and PDF-extracted learning outcomes match after case normalization; the three empire outcomes differ only in initial capitalization. The bundle's PDF hash equals the uploaded PDF hash and the official fingerprint.

### English Studies

The 20-row TOC register preserves the PDF's printed order and learning outcomes. The source PDF has 34 pages and its TOC lists topics on printed pages 1–20. However, \`JSS2_ENGLISH_STUDIES.json\` is absent from the generated source-material directory even though the builder has a JSS2 English source definition. This remains an extraction/build gap; no substitute source material or term allocation has been invented. The TOC register's \`term_allocation=NOT_SPECIFIED\` is retained.

## Source identity and release boundary

These revised NERDC packages are not the same as the legacy term-by-term school notes in \`JSS2-original.zip\`. No automatic mapping is made between:
- Digital Technologies and legacy Computer Studies;
- Intermediate Science and legacy Basic Science;
- Social and Citizenship Studies and legacy Social Studies/Civic Education;
- Nigerian History and legacy History;
- English Studies and legacy English Language.

The 17 matching candidate PDFs and the owner-supplied Trade 5 PDF are not marked curriculum-approved or student-ready. Topic extraction, outcome verification, independent review, subject mapping, and student release remain separate gates. The three missing JSS 2 language listing entries (Igbo, Arabic, French) remain unresolved; no missing subject PDF has been fabricated.

