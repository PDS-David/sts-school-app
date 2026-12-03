# Excel export regression and acceptance record — 2026-12-03

## Branch and ancestry

- Repository: `PDS-David/sts-school-app`
- Working branch: `test/excel-export-regression-20261203`
- Existing contribution preserved from `6186c67048c7344450230e3c559929d6177e58c8`
- Stacked T-007 base / common ancestor: `8c6032a63c511bf0d3b3907ae8c9d92836fb4cdf`
- Reporting integration baseline supplied for comparison: `6c9e89a697c8e23314a2b3cbad157e7d5c437286`
- LTA3 completeness branch inspected: `fix/T-007-completeness-reporting-20261203`, head observed at `f09123b4dfcf65420c11e5f3963196a05c0ade8b`

The existing route correction, integration test, lockfile pin and workflow were retained. The test file was extended; the fixture cleanup was corrected after CI logs exposed swallowed foreign-key failures. No production data, migrations, deployment or APK build was performed.

## Numeric-cell correction

PostgreSQL `NUMERIC` values arrive from `pg` as strings. The export route converts entered `ca1`, `ca2`, `exam` and `total` values with `Number()` before `XLSX.utils.json_to_sheet`. The conversion preserves `null`/undefined as `null`, so a missing component remains a blank cell and is never coerced to zero.

The regression parses the workbook downloaded from the actual `GET /admin/export/excel` route using `XLSX.read` and `sheet_to_json({ raw: true })`. Strict number assertions distinguish numeric cells from numeric-looking text:
- Complete student: 18, 17, 50, total 85, grade A.
- All-zero student: 0, 0, 0, total 0, grade F.
- Partially assessed student: CA1 15; CA2, exam, total and grade absent/blank.

## Export boundary and regression coverage

The test creates disposable schools, students, a current term and a historical term. It exercises score writes through the real `POST /scores` route, downloads through the real `GET /admin/export/excel` route, then parses the resulting workbook.

Covered assertions:
- Response MIME type, attachment filename and sheet names.
- Scores are numeric cells, not numeric strings; zero is retained as zero.
- Missing score components remain blank, not zero; partial rows have no total or grade.
- A student with no entered marks remains present on the Students sheet but is not fabricated as a zero-score row in the current-term Scores sheet.
- A school-bound administrator cannot request another school's export (403), and another school's student is absent from the workbook.
- The Terms sheet includes both terms, while the Scores sheet is restricted to the current term.
- Existing score column order is unchanged.

Authorization note: this is an admin-only, school-wide export. It does not accept a class/student filter and therefore does not implement teacher class-level or per-student report authorization. The route retains its existing admin role gate and `resolveAdminSchoolScope` school boundary. This is a school-wide administrator export, not a teacher-scoped endpoint.

## Pinned dependency and CI

- Root `package-lock.json` pins `xlsx` **0.20.3** (SheetJS CDN tarball).
- The workflow runs `npm ci --ignore-scripts`, prints the resolved version through ESM import, bootstraps disposable PostgreSQL 16, applies numbered migrations, runs `npm run test:backend:export-excel`, and typechecks the backend.
- Existing successful run **47018718362**: the Actions job log explicitly printed `xlsx 0.20.3`; PostgreSQL bootstrap and migrations through 0027 passed; the original real-route regression passed 1/1; backend TypeScript check passed.
- That run's Postgres service log also exposed two swallowed fixture-cleanup FK errors: deleting the school before its students/roster rows and deleting the admin before score rows. The test now deletes scores, roster memberships, students, subjects, terms, user and schools in dependency order, and no longer suppresses cleanup failures.
- Expanded regression run **47019502899** on test commit `39427be03095317ed271f40212a542221de7e11f`: **SUCCESS** (job `143957414586`). Log confirms `xlsx 0.20.3`, PostgreSQL bootstrap, numbered migrations through 0027, the real-route regression **1/1 passed, 0 failed**, backend TypeScript check passed, and cleanup completed. The Postgres log contains no FK cleanup errors on this run. The assertions parse the downloaded workbook and verify numeric marks/zero/blank values, no synthetic score row for the no-marks student, school isolation (foreign student absent and cross-school request 403), and current-term-only scores while both terms remain in the Terms sheet.
- Workflow: `.github/workflows/backend-admin-export-excel.yml`. Existing push trigger and pull-request path filters include the export route, scores route, score helper, migrations, test and workflow. Existing workflow safeguards were retained; no Android/APK job was added or altered.

## LTA3 completeness API contract — coordination required

The LTA3 branch now contains a server-derived completeness contract; this is no longer accurately described as “no API exists”. Inspection of that branch shows:

1. `GET /scores?term_id=...` returns `scores`, a `completeness` array and `completeness_summary`. Each student/term completeness item includes `expected_subject_count`, `complete_subject_count`, `incomplete_subject_count`, `is_complete`, `status` and subject-level details. Expected subjects are derived from ACTIVE curriculum packages and the physical report roster, not from a client guess.
2. `GET /scores/report/:student_id` returns term assessment completeness counts and a status (`complete`, `incomplete` or `curriculum_unavailable`).
3. `GET /scores/session-report/:student_id` explicitly distinguishes `missing_terms` from `incomplete_assessments`, and reports `missing_term_count`, term-level counts and assessment counts.

However, the completeness loader and aggregation functions inspected in `backend/src/routes/scores.ts` are private to that route module. They are not yet a reusable service contract for `admin.ts`. The LTA3 branch is separate from this export branch; its API changes are not in this branch's test baseline. The export must not duplicate its curriculum SQL, infer expected counts from score rows, or turn missing terms into incomplete assessments.

**Coordination decision required from LTA3 before implementation:** expose the authoritative completeness loader/typed contract as a reusable backend service (or provide another supported internal integration point), confirm the status vocabulary and whether the export should include current-term status only or a session-level completeness sheet. Once agreed, append completeness columns to the Scores sheet (preserving existing column positions) and add a session completeness sheet only if explicitly part of the reporting contract. Include all rostered students, including those with no score rows, only when the authoritative API can return their expected-subject counts.

Until that coordination lands, no completeness status/count column is emitted. A student with no score row is visible in Students but absent from the current-term Scores sheet. No guessed status is claimed.

## Remaining verification gaps and acceptance

- **Numeric / zero / NULL export semantics:** implementation and expanded regression passed on pinned xlsx 0.20.3 in run 47019502899.
- **School isolation:** passed in run 47019502899.
- **Current-term isolation:** passed in run 47019502899.
- **No-entered-marks student:** added as an explicit assertion that no synthetic zero row is exported; a completeness status for that student remains blocked on the LTA3 reusable contract.
- **Incomplete subjects / missing terms in Excel:** not yet represented. LTA3's API distinguishes these, but export integration is blocked on the shared service contract.
- **Class/student authorization:** the existing endpoint is admin-only and school-wide. It is not a class-filtered teacher export; do not describe it as such.
- **Final acceptance:** **BLOCKED / PARTIAL** until the expanded regression passes and LTA3 confirms/exposes the reusable completeness contract. No production verification is claimed.


## LTA3 completeness service wired into the workbook — 2026-12-03

The accepted service source from LTA3 `fix/T-007-completeness-reporting-20261203` at
`f7d4e08dc935db5c6bc240ee09522573a10b45c4` is included verbatim at
`backend/src/services/reportCompleteness.ts`. Its `teacherAuthorization.ts` dependency
was verified byte-identical on the Excel branch and LTA3 source. The export calls
`getStudentTermCompleteness` for active roster members across the school's terms and
`summarizeSessionCompleteness` for session summaries. No curriculum SQL or expected-subject
calculation was copied into the export.

Workbook additions:
- `Term Completeness`: one row per active report-roster student for the current term,
  including expected/complete/incomplete counts, `is_complete`, status and incomplete subjects.
  It includes roster members with no score rows and reports classes without ACTIVE curriculum
  as `curriculum_unavailable`.
- `Session Completeness`: one row per active roster student and academic year, including
  `terms_present`, `missing_term_count`, expected/completed/incomplete assessment counts,
  `missing_term_assessments`, `is_complete_session`, `session_status` and term statuses.
  Missing academic terms remain distinct from incomplete assessments.
- Existing `Scores - <current term>` columns and numeric/zero/NULL behavior remain unchanged.

The integration regression parses the generated XLSX returned by the real HTTP export endpoint
and asserts workbook cells for missing academic term, incomplete assessment, complete session,
active roster student with no score rows and curriculum unavailable. Existing zero, blank/NULL,
partial marks, school isolation, cross-school 403 and current-term-only score assertions remain.

Authorization boundary: `/admin/export/excel` remains behind the admin router's existing
`requireRole('admin')` gate and school-scope validation. This change does not create a
teacher-authenticated download endpoint or broaden teacher access. A teacher-scoped export
entry point requires a separately agreed route/authorization integration with LTA5.

Verification for this implementation is pending the exact branch CI run; no production
database, deployment, APK, PDF, attendance or teacher score-entry changes are included.
