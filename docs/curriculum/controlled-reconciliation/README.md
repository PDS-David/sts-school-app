# Primary 1–6 live approved-topic source crosswalk

**Snapshot:** 24 December 2026  
**Production source:** Render `sts-school-db-2`, read-only SQL transaction  
**Master baseline:** `c3a6f20591f664a4b171257a6cbc94c5c152ecc4`  
**Crosswalk:** [`PRIMARY1_6_LIVE_TOPIC_SOURCE_CROSSWALK_20261224.csv`](PRIMARY1_6_LIVE_TOPIC_SOURCE_CROSSWALK_20261224.csv)

## Owner approval rule

The project owner has confirmed that **all content already published on the app is approved for use**. This crosswalk does not revisit, downgrade or condition that approval. It is a technical identity reconciliation between the live published Primary topic rows and the source-file hash register in master.

No live topic, subject, term, approval state, source reference, title, order, asset or student-access setting was changed. No import, migration, deployment or production write was performed.

## Reconciliation result

| Measure | Result |
|---|---:|
| Live Primary topic rows | 1,408 |
| Distinct live class/subject/term/source-file buckets | 167 |
| Exact class + term + source filename matches to master hash register | 166 buckets / 1,401 topics |
| Extension-only filename alias | 1 bucket / 7 topics |
| Unmatched buckets after extension normalization | 0 |
| Subject-label aliases requiring review | 4 buckets / 22 topics |
| Buckets with repeated topic titles | 56 |
| Additional repeated-title rows | 129 |

### Exact source-file matches

For 166 of 167 source buckets, the live class, term label and `source_file` basename exactly match a row in `docs/curriculum/primary1-6/PRIMARY1_6_SOURCE_HASHES.csv`. Those 166 buckets contain 1,401 of the 1,408 published topic rows.

### One extension-only alias — retain and verify, do not rewrite

The remaining seven rows are Primary 5 Agricultural Science, First Term. The live database stores `PRY 5 AGRIC Ist term.doc`; the master source hash register records `PRY 5 AGRIC Ist term.docx`, with SHA-256 `3a36449dd5ba86a85fd62a74870df956560bdc425429bb147a89ad24a7b0cfcf`.

The filename stem, class and term match. Because the extensions differ, this is recorded as `EXTENSION_ALIAS_ONLY`, not an exact filename or byte-identity match. The seven live topic rows remain published and approved; no source filename or topic data was altered.

### Four subject-label aliases — preserve live labels

Four Primary 6 source buckets (22 topics) have live subject label `Basic Science and Technology`, while the master hash register records the source subject as `Basic Technology`. The source filenames and class/term identity match. This is recorded as `SUBJECT_ALIAS_REVIEW` in the CSV. No subject catalogue or live topic label was renamed.

### Repeated titles — review flags, not duplicate deletion

Fifty-six source buckets contain repeated topic titles (129 additional rows beyond one occurrence per distinct title). Repeated titles may represent separate weeks or source structure; title equality alone does not prove duplicate content. They are exposed in the crosswalk for later inspection and were not deduplicated.

## Term and optional metadata observations

- All 1,408 live Primary topic rows have a populated legacy `term_label` and a null normalized `term_id`.
- Master `backend/src/routes/learning.ts` explicitly uses `term_label` as the evergreen filter for ingested curriculum topics. The null FK is therefore a normalization/association observation, not evidence that term filtering is broken.
- All 1,408 live topic rows have a non-empty `source_reference` and `source_file`.
- The live rows have no populated `description`, `summary` or `generated_assessment_id`. These are technical enrichment observations; they do not revoke approval or, by themselves, establish a student-facing defect.
- Earlier read-only inventory found 86 source references shorter than 100 characters. Length alone is not a rejection criterion.

## Method and limits

1. Queried live Primary topics joined to their live subject names; grouped by class, subject, term label and source filename.
2. Compared each live source-file bucket with the committed Primary source hash register by class, term and filename. One extension-only alias was separately classified by filename stem.
3. Preserved the live subject label and recorded the four Primary 6 source-subject aliases rather than silently canonicalizing them.
4. Expanded the matched source-bucket mapping to each live topic row in the CSV. The CSV contains topic IDs, titles, order indexes, source filenames, the matching master source basename/hash, match classification, subject mapping, source-reference presence/length, term-FK presence, optional metadata flags and repeated-title counts.
5. The SHA-256 values are those recorded in the master source hash register. The database stores source filenames and extracted source references, not the original binary source files; this reconciliation therefore establishes source-register identity by class/term/name and recorded hash association, not an independent re-hash of binary bytes from the live database.

The crosswalk is a snapshot. It is not a content-quality judgement, a new approval decision, or authorization to change production records. Any future metadata enrichment or normalized term-FK backfill requires its own reviewed, reversible change and route-regression evidence.

## Secondary delivery boundary

This file reconciles the existing Primary live set only. It does not treat source registers, draft packages or synthetic 12-class journey fixtures as live secondary curriculum. Secondary delivery remains a separate workstream and must be verified subject-by-subject and class-by-class without weakening content approval, source reuse, assessment or student-access controls.
