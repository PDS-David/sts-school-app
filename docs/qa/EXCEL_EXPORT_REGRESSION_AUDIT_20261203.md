# Excel export regression audit (GET /admin/export/excel) - 2026-12-03

Scope: the Excel export route and its regression test only. No score API, migration, attendance,
navigation or teacher-reporting file was changed.

## Original failure
`GET /admin/export/excel` wrote the Scores sheet from raw `pg` rows. `pg` returns `NUMERIC` as
strings, so ca1, ca2, exam and total were exported as TEXT cells (`'18.00'`, `'85.00'`).
Excel's SUM/AVERAGE skip text cells, so any teacher total or average built on the export
silently treated real marks as zero. Reproduced by the new test before the fix:
actual `['18.00','17.00','50.00','85.00','A']`, expected `[18,17,50,85,'A']`.

## Fix (one hunk, backend/src/routes/admin.ts)
Entered marks are converted with `Number()` before `json_to_sheet`. `NULL` stays `null`, which
`json_to_sheet` leaves as a blank cell, so an unentered component is never exported as 0.
Column order, sheet names, filename, scoping and error handling are untouched.

## Regression coverage
`tests/backend-admin-export-excel.integration.test.mts` (real PostgreSQL, bootstrap + migrations
incl. 0027). Scores are written through the real `routes/scores.ts`, the workbook is downloaded
from the real `GET /admin/export/excel` route and parsed with `xlsx`:
- complete (18/17/50): numeric cells, total 85, grade A
- legitimate all-zero (0/0/0): explicit 0 cells, total 0, grade F
- partial (ca1 15, others never entered): ca1 15; ca2, exam, total, grade are blank cells,
  not 0, no grade
- response headers, sheet list, header row (column layout) of the Scores sheet

## Remaining limitations
- Completeness is shown only by blank cells; there is no explicit status column. Adding one
  changes the export format and was left as a product decision.
- Baseline is the T-007 branch (migration 0027). Without 0027 the columns default to 0 and a
  partial row cannot exist, so this branch should merge after T-007.
- Verified locally with xlsx 0.18.5 (sandbox could not reach cdn.sheetjs.com); the repo pins
  0.20.3. CI should confirm on the pinned version.
- The test is run by `npm run test:backend:export-excel`; no CI workflow was added.
- The two frontend-contract failures reported by the previous STA could not be reproduced
  (see handoff); no assertions were changed.
