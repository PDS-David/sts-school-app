# JSS1/JSS2 Revised NERDC Completion — Outstanding Blockers

**JSS2 reference-preview status (2026-12-25): SOURCE-BACKED PREVIEW BUILT; FULL CLASS COVERAGE NOT COMPLETE.**

The JSS2 read-only NERDC preview now contains **18 source catalogues and 307 TOC topics**:
- 13 core/choice subject PDFs from the September 2025 JSS2 listing;
- 5 of the 6 listed trade options, retrieved from the separate official `/j2_trades/necurrdc/` route, fingerprint-checked and TOC-extracted.

This is a reference catalogue only. The preview contains source-backed topic titles, themes and official TOC page references. It does **not** infer learning outcomes, performance objectives, term/week allocation, lesson content or assessments. It does not activate the NERDC curriculum or alter student progress.

**JSS2 is not yet fully complete.** The official JSS2 subject listing contains the 13 core/choice source PDFs represented in the preview. It does not list Igbo, French or Arabic as JSS2 offerings; these inherited register entries are now marked not listed rather than treated as missing sources. The separate JSS2 trade listing has six slots, five with downloadable PDFs and one (Computer Hardware and GSM Repairs, slot 5) with no PDF link. That single trade source remains the only identified JSS2 source-retrieval gap. The five retrieved trade sources remain candidate sources awaiting independent owner/reviewer sign-off; they have not been promoted to the official fingerprint manifest. The Solar PV and Fashion cover titles differ slightly from the listing labels and are explicitly recorded as title variants.

Overall JSS1/JSS2 revised-curriculum delivery also remains incomplete: source approval, learning outcomes/performance objectives, term allocation, lesson/assessment content, legacy reconciliation, learner subject-choice rules and end-to-end student lesson/assessment testing remain outstanding.

## JSS2 evidence snapshot

| Measure | Result |
|---|---:|
| Fingerprint-pinned source catalogues in read-only preview | 18 |
| TOC topics exposed in read-only preview | 307 |
| Core/choice subject source PDFs | 13 |
| Trade source PDFs fingerprint-checked and TOC-extracted | 5 of 6 |
| Topics with verified term/week allocation | 0 |
| Topics approved for active curriculum delivery | 0 |
| Production curriculum rows imported or activated by this task | 0 |

The 13 core/choice source catalogues are English Studies, Mathematics, Hausa, Yoruba, Intermediate Science, Physical & Health Education, Digital Technologies, CRS, Islamic Studies, Nigerian History, Social and Citizenship Studies, Cultural & Creative Arts, and Business Studies. The five trade catalogues are Solar Photovoltaic, Fashion Design and Garment Making, Livestock Farming, Beauty and Cosmetology, and Horticulture and Crop Production.

## Blockers

1. **One missing JSS2 trade source.** The official JSS2 trade listing has no linked PDF for Computer Hardware and GSM Repairs (slot 5). A direct probe of the guessed `/j2_trades/necurrdc/5.pdf` path returned HTTP 200 but a non-PDF response, so it is not usable curriculum evidence. The other five trade PDFs are fingerprint-checked and TOC-extracted. Obtain an authoritative PDF URL or written confirmation that this trade is not published for JSS2; do not substitute a different trade or edition. Igbo, French and Arabic do not appear in the official JSS2 subject listing and are marked not listed, not missing.
2. **Trade source sign-off.** The five JSS2 trade PDFs have recorded URLs, SHA-256 fingerprints, page counts, cover text, September 2025 cover edition and TOC extraction evidence under `extraction/trades/`. The Solar PV and Fashion title variants need explicit confirmation against the listing labels. `reviewer_confirmed=NO` remains in the candidate manifest and none of the five is promoted into the official fingerprint manifest.
3. **JSS1 trade extraction.** Six JSS1 trade PDFs were found in the official listing, but their topic extraction and reviewer sign-off remain outstanding. Do not report all six JSS1 trades as missing.
4. **Learning outcomes and performance objectives.** The JSS2 static preview is TOC-only: topic titles, themes and official TOC pages are included; topic-specific learning outcomes/performance objectives and full instructional content have not been extracted into the preview. A topic title is not a lesson.
5. **Term allocation.** Existing registers record term allocation as `NOT_SPECIFIED`/unverified. Unless a verified NERDC source or the owner assigns topics to terms, term coverage cannot be claimed. Terms are not inferred.
6. **Printed vs TOC page numbers.** The preview's `official_page` is the source TOC page reference. Printed-page references have not been independently captured as a separate field for every topic.
7. **Legacy reconciliation.** The 369 JSS1 and 372 JSS2 legacy candidate topics have not been dispositioned against revised subjects (Basic Science vs Intermediate Science, Computer Studies vs Digital Technologies, Civic Education/Social Studies vs Social and Citizenship Studies, and so on). All rows remain `NOT_REVIEWED`.
8. **Learner subject selection.** Confirm the app's JSS2 choices against the official offering: one Nigerian language from the listed JSS2 options, one religion, and one trade from the available trade choices. The school must identify which trade it offers; slot 5 remains unavailable pending an authoritative source.
9. **Student learning route.** The NERDC preview endpoint is authenticated, class-scoped and isolated from active learning routes; regression checks passed. This does not establish the full lesson, assessment, marking, progress and resumption path for these subjects.
10. **Staging importer.** PR #1108 is merged to `master` (merge commit `292ffd60948a2aea30bbd772a52cef4677651950`). Migration 0025 and the staging-only importer are included; activation remains disabled. Reuse its schema and importer rather than duplicating staging infrastructure. No production import or activation has been performed.

## Earlier JSS1 Mathematics extraction update — 2026-12-23

The September 2025 JSS1 Mathematics PDF is fingerprinted and its 24 topic pages have a structured source extraction. The extraction is recorded as `TOPIC_SOURCE_EXTRACTED` in the subject register. All three term rows remain `BLOCKED_TERM_ALLOCATION_NOT_VERIFIED`; no term/week placement is inferred, and the source has not been approved for student delivery.
