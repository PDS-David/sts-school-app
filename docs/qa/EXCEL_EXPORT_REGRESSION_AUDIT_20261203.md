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

## CI evidence
Workflow `.github/workflows/backend-admin-export-excel.yml` (PostgreSQL 16 service, `npm ci`
from the lockfile, bootstrap, numbered migrations, `npm run test:backend:export-excel`,
backend typecheck). The lockfile pins `xlsx` 0.20.3, so CI runs the export test on the pinned
version, unlike the local 0.18.5 sandbox run.
- First run (commit b5fbc1ae8): failed at the "Show resolved xlsx version" diagnostic step
  only (the probe read `xlsx/package.json`, which 0.20.x does not export). Install succeeded;
  the later steps were skipped, not failed. Probe changed to an ESM import.
- Run 47018718362 (commit a96143858): all ten steps succeeded, including install with the
  pinned xlsx, bootstrap, migrations, the export regression test and the typecheck.
- Printed log text (version line, test counts) could not be fetched from the sandbox because
  the log download redirects to a host the sandbox network blocks; step conclusions were read
  from the Actions API. Open the run page to see the printed output.
The workflow runs on pushes to this branch and on pull requests (to master, fix/** or
integration/**) that touch the export route, scores route, score helper, migrations, the
test or the workflow.

## Completeness status column: not added (dependency on LTA3)
A branch for the completeness reporting work exists (`fix/T-007-completeness-reporting-20261203`)
but at the time of writing it points at the same commit as the T-007 branch: no completeness API,
helper or spec had been published. Defining an export status column now would risk a second,
conflicting definition of "complete". Nothing was guessed.
Current behaviour (tested): completeness is visible as blanks. A complete or all-zero row has
ca1, ca2, exam, total and grade all filled; a partial row has the unentered components, total
and grade blank, never 0.
When LTA3 publishes the definition, the export should reuse it (for example the existing
`isScoreComplete` / `scoreTotal` helpers in `backend/src/utils/scoreComponents.ts`, or whatever
LTA3's API exposes) rather than re-deriving it, add the column at the END of the Scores sheet
so existing columns keep their positions, and extend the existing test with the three cases.
Decisions needed from LTA3 first: the definition of complete, the status wording, and whether a
sheet-level summary (counts of complete vs incomplete rows) belongs in the export.

## Remaining limitations
- No explicit status column or summary yet (see above); completeness is shown by blanks only.
- Baseline is the T-007 branch (migration 0027), which LTA3 is still correcting. This branch
  must not be merged or rebased until that work settles, then re-verified against it.
- Local runs used xlsx 0.18.5; CI uses the pinned 0.20.3 (see CI evidence).
- The two frontend-contract failures reported by the previous STA could not be reproduced
  (`npm run test:mobile:frontend-contracts`: 40 of 40 pass on this baseline; 48 of 48 on the
  #1149 integration branch). No assertions were changed. Investigate only if the actual failing
  test names or output become available.
