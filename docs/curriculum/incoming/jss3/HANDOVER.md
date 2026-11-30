# HANDOVER — JSS 3 curriculum import preparation

Status: **import-preparation contribution only.** Not merged, not imported, not certified. Branch `curriculum/import-jss3-20261130-q7m2`.

## What this contains
| File | Purpose |
|---|---|
| `topic_inventory.csv` / `.json` | 345 traceable records (305 import-ready, 40 held/excluded/unconfirmed) with class, subject, source term, destination term, order, week, title, delivery mode, status, source file/location, body hash |
| `subject_coverage_report.csv` | Per subject and term counts, modes, week gaps |
| `source_reconciliation.csv` | Every source file: archive/member, SHA-256, format, processing result, repository hash match, duplicates |
| `validation_report.md` | Checks, gaps, duplicates, tests |
| `import-ready/jss3_topics_import_ready.csv` / `.json` | 305 rows in the `topics` curriculum-ingestion shape (`school_code, class_name, subject_name, term_label, order_index, week_label, title, source_file, source_reference`) plus `source_term`, `delivery_mode`, `inventory_record_id` |
| `import-ready/unconfirmed/music_alpha_rtf_candidates.json` | 8 Music rows from the RTF — **do not import** until approved |
| `tools/` | Scripts used to build and check this package |
| `manifest.sha256` | SHA-256 of every file in this directory |

## How the data was produced
The existing STS School importer (`backend/src/db/ingestTopics.ts`) was run in dry-run mode on the three term archives so conventions are the project's own, including the owner-approved Third-Term redistribution, held entries and subject names. The importer reads source documents directly (there is no separate import-file format), so the `import-ready/` files are a reviewed snapshot of its rows: use them to reconcile, not as a replacement for the audited importer path.

Re-run: place the archives under `JSS 3/JSS3 1ST TERM`, `…2ND TERM`, `…3RD TERM` and run `cd backend && node --import tsx src/db/ingestTopics.ts --root <parent> --school-code secondary` (no `--yes`).

## Headline numbers
- Class: JSS 3. Subjects: 14. Import-ready topics: **305** (1st Term 143, 2nd Term 162).
- Delivery mode of the 305: 290 instructional, 11 revision, 4 examination preparation.
- Relationship to the repository: identical to the merged 2026-11-29 audit (`docs/curriculum/20261129-secondary-audit/`), so this contributes **no new topics**; it independently confirms them, adds the provenance/reconciliation layer and surfaces the 8 Music RTF candidates.

## Decisions needed (owner / subject experts)
1. Music Alpha term: supply or approve the converted DOCX (or approve the RTF route) and decide placement against the 3 Third-Term Music rows already in 1st Term. 8 candidate rows are waiting.
2. The 10 held entries (see `validation_report.md` §8).
3. Whether a JSS 3 examination-preparation (JSCE/BECE) curriculum should be supplied; none exists in the archives.
4. Confirm the revision/examination classification and the Third-Term redistribution for the owner's reconciliation.
5. Teacher review of possible duplicate titles and of Mathematics week 7 / Home Economics weeks 3, 5, 6 (1st Term) gaps.

## Not done (by design)
No database access, migration, seed, import, deployment or merge. The PR must be reviewed and merged by the project owner.
