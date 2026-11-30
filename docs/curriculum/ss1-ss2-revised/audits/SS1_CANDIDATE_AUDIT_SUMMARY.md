# SS1 candidate-row audit (read-only)

Parsed 463 legacy candidate rows from committed dry-run listings; **463 are the 463-row set** (seven dry-run-passing subjects). Nothing was promoted, imported or changed. Original wording is preserved in `title_raw`, `source_member_raw`, `week_label_raw`.

Matching is automated string/token similarity against the fingerprint-verified revised TOC topics. EXACT = identical after normalisation. PARTIAL = similarity >= 0.50 (a lead for human review, **not** confirmed equivalence). UNMATCHED = no similar revised topic. NO_VERIFIED_REVISED_SOURCE = no verified revised TOC exists for that subject, so the row cannot be assessed.

## The 463-row set

| Subject | Rows | EXACT | PARTIAL | UNMATCHED | NO_VERIFIED_REVISED_SOURCE | Duplicate-title rows |
|---|---:|---:|---:|---:|---:|---:|
| agricultural-science | 75 | 0 | 0 | 0 | 75 | 0 |
| biology | 93 | 2 | 12 | 79 | 0 | 12 |
| bookkeeping | 44 | 0 | 0 | 0 | 44 | 0 |
| catering-craft | 61 | 0 | 0 | 0 | 61 | 10 |
| french | 68 | 0 | 0 | 0 | 68 | 2 |
| literature | 63 | 0 | 0 | 0 | 63 | 5 |
| mathematics | 59 | 0 | 0 | 0 | 59 | 2 |
| **Total** | 463 | 2 | 12 | 79 | 370 | 31 |

Only Biology (93 rows) has a verified revised TOC among the seven. The other six subjects (370 rows) are unassessable until their revised PDFs are recovered.

## Other legacy rows (not in the 463 set)

- english: **not auditable here.** The earlier dry-run reported it BLOCKED (241 candidate rows) and its committed listing has no parseable per-row lines, so no rows were audited. The revised TOC has 40 topics.

## Revised topics with no candidate lead

- english: reverse coverage not assessable (no parsed candidate rows).
- biology: 16 of 20 revised topics have no candidate lead (see `SS1_REVISED_TOPIC_REVERSE_COVERAGE.csv`).
- digital-technologies: 17 revised topics; no legacy SS1 counterpart exists in the candidate set, so all 17 have no candidate lead.

## Interpretation

Legacy candidates reflect the old scheme of work, not the revised curriculum. A match is only a lead for reviewers. No candidate is promoted or approved by this audit (`promotion_state` is `NOT_PROMOTED` on every row).

