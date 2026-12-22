# SS1 NERDC owner-upload intake — October 2025

This is a source receipt and fingerprint manifest for the owner-uploaded `SS1.zip` archive. It is deliberately separate from the legacy source archive at `docs/ss1/sources/SSS1-original.zip` (61 DOC/DOCX members). It does not replace that archive, existing reviewed packages, or the prior SS1 audit.

## Verified archive

- Archive: `SS1.zip`
- SHA-256: `f47bea3a1d5d7fb9e5c4e3d0f73ef7b74f7341b57dcd0f30705dc117354bcab1`
- Archive size: 35,059,661 bytes
- PDF members: 30
- Total PDF pages: 1,033
- Total extracted text: 3,874,509 characters
- Publication date printed on the covers: October 2025
- All 30 PDFs passed `pdfinfo` page-count inspection and full-document `pdftotext -layout` extraction with non-empty text.

Per-file byte sizes, page counts, SHA-256 hashes, extracted-text character counts, cover titles, cover-series labels, and repository package mappings are in `manifest.csv`.

## Initial package crosswalk

The 30 PDFs represent 30 distinct subject titles. Sixteen have a same-subject package in the current SS1 repository:

`agricultural-science`, `biology`, `catering-craft`, `chemistry`, `commerce`, `economics`, `english`, `financial-accounting`, `food-and-nutrition`, `french`, `further-mathematics`, `geography`, `government`, `literature`, `mathematics`, and `physics`.

Fourteen have no exact subject package in the current SS1 `subjects/` directory: Marketing; Home Management; Visual Arts; Islamic Studies; Christian Religious Studies; Nigerian History; Crop Production and Horticulture; Computer Hardware and GSM Repairs; Beauty and Cosmetology; Livestock Farming; Fashion Design and Garment Making; Solar Photovoltaic (PV) System Installation and Maintenance; Digital Technologies; and Citizenship and Heritage Studies.

Five existing SS1 packages are not represented by a same-subject PDF in this upload: Bookkeeping, Civic Education, Data Processing, Technical Drawing, and Yoruba. This is an inventory comparison only; it does not establish that any subject should be removed, added to the active curriculum, or imported.

## Source discrepancies preserved

- The Nigerian History file names `NIGERIAN HISTORY SSS 1` but its cover series reads `NEW REVISED BASIC EDUCATION CURRICULUM`. This is recorded as printed, not silently corrected.
- Some filenames use abbreviations or contain spelling/spacing variants (for example `CATERINGCAFT`, `FA`, `FOOD&NUT`, and `fASHION`). Original filenames are retained in the manifest; subject names come from PDF cover text.
- The cover series label varies slightly in two PDFs: French and Further Mathematics say `NEW REVISED SENIOR SECONDARY EDUCATION CURRICULUM`; most say `NEW REVISED SENIOR SECONDARY SCHOOL CURRICULUM`.

## Scope and next steps

This commit records source identity and a first-pass subject crosswalk only. It does not infer term/week allocations, generate lesson content, approve any existing package, or write to a database. The next review must extract each PDF's actual contents/scheme structure and compare its stated learning outcomes/topics against the matching legacy package and prior audit, while preserving the distinction between the October 2025 revised curriculum and the legacy materials.
