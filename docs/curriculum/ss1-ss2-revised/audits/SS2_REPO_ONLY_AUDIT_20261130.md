# SS2 legacy-candidate and source-file audit — repository-only checkpoint

**Audited branch:** `curriculum/ss1-ss2-revised-completion`  
**Commit inspected:** `a85a708ec601cda38319b962063896143f80f053`  
**Scope:** committed repository evidence only. No production data, external archive downloads, imports, or student-delivery changes.

## Result

The requested **523 SS2 candidate rows** and **58-file content set** cannot be audited at row/content level from this branch because neither input is committed here. A recursive tree inspection found no SS2 candidate-row CSV/JSON or SS2 dry-run candidate listing. The SS2 source receipt explicitly states that the original ZIP archives are not committed.

I therefore did not manufacture a 523-row audit, infer candidate topics from filenames, or claim to have inspected the 58 documents.

## What the repository does establish

- The source assignment register contains **61 SS2 archive-member records**: 19 First-Term, 22 Second-Term and 20 Third-Term entries.
- Those 61 records represent **60 unique SHA-256 values**. The one byte-identical duplicate pair is Food & Nutrition: `1st Term SS2 /F _ N (1).docx` and `2nd Term SS2 /F _ N (1) (1).docx`.
- The source receipt describes the SS2 archive as 61 members (47 DOCX, 13 DOC and 1 PPTX), and records the exact archive SHA-256 as `a97506c7f030a6e9604a13ae0aab30f59563a1473ec682f647459549dd9e1153`.
- Header verification for the 61 SS2 entries reports: 50 `HEADER_VERIFIED`; 6 `HEADER_VERIFIED_TERM_NOT_STATED`; 1 class not stated; 2 class and term not stated; 1 term mismatch; and 1 class mismatch (the Geography file whose header says SS3).
- The SS2 source assignment register contains **no Visual Arts source member**. That is absence from this archive register, not proof that no other legacy Visual Arts material exists elsewhere.

Evidence files:
- `docs/ss23/sources/SOURCE_ASSIGNMENTS.csv`
- `docs/ss23/sources/HEADER_VERIFICATION.csv`
- `docs/ss23/sources/README.md`
- `docs/ss23/sources/REVALIDATION_20261117.md`

## Verified revised Visual Arts source

The committed revised SS2 Visual Arts TOC contains **22 topic/outcome rows** from the October 2025 revised curriculum PDF. Its SHA-256 is `d8ecad74842bde568f9906d262286de15abea3b1826f32763acae30bb16eda66`. All 22 rows have `term_allocation=NOT_SPECIFIED`.

No legacy candidate match can be confirmed: the SS2 source assignment register has no Visual Arts entry, and the 523 candidate listing is absent. The 22 revised topics are therefore preserved as source-derived leads only; they are not mapped to terms, lessons or assessments.

A review-only scaffold was added at:
`docs/curriculum/ss1-ss2-revised/topic-bundles/SS2_VISUAL_ARTS_TOPIC_BUNDLE_SCAFFOLD.json`

It has 22 stable topic IDs, source page and outcome references, and explicit pending/blocked states. It contains no lesson text or questions and does not enable student access.

## Still required to finish the requested audit

1. Commit or reattach the exact 523-row SS2 candidate listing, including original source-member references and raw titles.
2. Supply the exact 58-file manifest/content set (or explain how it is derived from the 61 registered archive members). The 61-member register alone is not a substitute for those documents.
3. Re-run the deterministic row-to-TOC comparison, preserve exact/partial/unmatched dispositions and duplicates, and separately reconcile the 58-file content against the archive register and header anomalies.
4. Keep all topic, lesson, assessment and student-access states blocked pending review.

**Disposition:** partial metadata audit complete; 523-row content audit blocked by missing committed inputs. No candidate was promoted, no package was changed, and no student gate was opened.
