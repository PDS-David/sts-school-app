# Primary 2 source-bundle reconciliation — 24 December 2026

This focused extraction closes two Primary 2 gaps recorded in `docs/curriculum/primary1-6/NERDC_PRIMARY1_6_SOURCE_STATUS.csv`. Both original September 2025 NERDC PDFs were retrieved from the owner's Library upload, independently fingerprinted, extracted page-by-page and mapped to the document's own table of contents. No topic, outcome, term allocation or lesson text was invented.

| Source ID | Canonical subject | Topics | PDF pages | Bytes | SHA-256 |
|---|---|---:|---:|---:|---|
| `P2_CCA` | Cultural & Creative Arts | 18 | 31 | 1,282,937 | `4482028ef5b886f7229d05204fc9228c0bc46f001bd03772f6b11784daa1fed7` |
| `P2_SOCIAL_CITIZENSHIP_STUDIES` | Social and Citizenship Studies | 22 | 37 | 674,526 | `3c262baecd0fc25b66b2a6f88c65a004f2826aecbbc60b1101c34dc45b5a12c9` |
| **Total** | | **40** | | | |

## Mapping notes

- Every topic title is preserved from the NERDC TOC; the original page-level source block is retained as `source_material`, including performance objectives, content/knowledge and skills, competencies/values, activities, resources and evaluation guidance.
- Every mapped topic has a source learning outcome and focal competency, and its printed page is checked against the PDF footer. Physical PDF page number and zero-based page index are both retained.
- CCA TOC wording is retained where the body table heading is shortened by the original layout (for example, “Colouring Tools and Materials” versus “Colouring”). The source text is not silently edited.
- In Social and Citizenship Studies, “Indigenous Nigerian Foods and nutritional value” is one TOC topic on printed page 11 whose source block continues through printed page 12. “Healthy cooking” is one TOC topic on printed page 13 whose source block continues through printed page 14. Both complete spans are retained; TOC sequence is not changed.
- NERDC does not allocate these topics to school terms. Each record explicitly retains `NOT_SPECIFIED`.

## Release and importer boundary

These are **source-material bundles only**. They are not learner-ready lesson packages, practice/assessment packages, owner-approved content or student-delivery authorization. They have not been imported or activated in any database. The generic importer allowlist integration is intentionally separate so this source-only PR does not collide with the active JSS1/SS1 importer work in PR #1286. A later importer change must preserve exact source identity and require the applicable release authority before activation.

## Validation

`tests/p2-nerdc-source-bundles.test.mjs` verifies exact source IDs, class/subject, binary fingerprints, page counts, all 40 TOC topic mappings, per-topic learning outcomes/focal competencies, page-index consistency, no guessed term allocation, the two multi-page spans and absence of release/approval claims.
