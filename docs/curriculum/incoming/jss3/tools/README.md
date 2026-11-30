# tools
Scratch-environment scripts used to produce this package (not part of the app build; no network or database access).
- `build_incoming_package.py <scratch> <repo> <attachments>` builds inventory, coverage, reconciliation and import-ready files from importer dry-run dumps (`rows.json`, `music_rows.json`, `dryrun.txt`) and extracted sources.
- `make_reports.py <out_dir> <repo> <branch>` runs the automated checks and writes `validation_report.md`, `HANDOVER.md`.
The row dumps came from the unmodified importer via a temporary scratch copy that adds one `writeFileSync` of its in-memory `rows`; the copy was deleted.
