# JSS 1 import-ready data (existing importer format)

**Do not import until the owner has resolved decisions D1–D14 in `../validation_report.md`.**

The authoritative STS School import path for source-document curriculum is the existing importer:

```bash
cd backend
npx tsx src/db/ingestTopics.ts --root "<JSS1 archive root>" --school-code secondary        # dry run
# --yes only after review and approval, run by the project owner
```

| File | What it is |
|---|---|
| `jss1_planned_topic_rows.json` | The exact 369 rows that `ingestTopics.ts` on `master@02f0fb0` plans for this archive. The fields match the importer's `PlannedDbRow` (`school_code, subject_name, class_name, term_label, title, source_reference, order_index, source_file`). `subject_name` is resolved to `subjects.id` at import time (`school_code='secondary'`). The rows are in the importer's insertion order. |
| `importer_dry_run.txt` | The full dry-run log on the canonical root (41 files, RTF removed). It ends with `FILE AUDIT PASSED … Dry run only — no database connection or changes.` |

Notes:
- These rows reproduce **current** importer behaviour, so they still contain the issues flagged in the inventory: English T1 and Yoruba T3 scheme rows, the Literature-in-English misclassification, and the Business Studies T2 week 9 anomaly. When the owner approves fixes to `jss1CurriculumResolutions.ts`, regenerate this plan from the importer rather than editing the JSON by hand.
- Music (9 topics, RTF) is **not** included. See D1/D2.
- The canonical root layout used was `JSS 1/JSS1 1ST TERM_/`, `JSS 1/JSS1 2ND TERM/` and `JSS 1/JSS1 3RD TERM/`, with one copy of each file. Running on the full archive (nested ZIPs extracted) gives an identical row order; it blocks only on the RTF.
