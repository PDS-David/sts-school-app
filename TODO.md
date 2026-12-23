> **ARCHIVAL STATUS — 23 December 2026:** The dated handoff entries below are historical session notes, not current instructions. Their statements that the app-wide audit is not started, that work must be performed manually by the owner, or that production/APK deployment is unavailable are superseded by current GitHub/Render automation and the dated release-readiness record at `docs/RELEASE_READINESS_STATUS_2026-12-23.md`. Do not execute old production-database commands or assume an old blocker remains open without re-verifying current state. Preserve this file's historical audit trail; append new work with a current date and evidence.

---

# TODO

> **HANDOFF 2026-09-13 (database-compatibility + role-by-role audit —
> Part 0 IN PROGRESS, blocked on a real production drift-check result;
> Parts 1-4 NOT STARTED). Previous session hit its limit mid-task. Read
> this whole entry, then `APP_WIDE_AUDIT.md` in full, before touching
> anything.**
>
> ## Context
> Oludotun asked for the same systematic audit already run this session
> on the sister app (AISchoolOnair, `PDS-David/edu-platform`) — database
> compatibility first, then student/parent/teacher/admin, one at a time,
> explicitly so another agent can pick this up and "get the app live in a
> few hours." A live production bug was reported alongside this (a
> screenshot: "Internal server error" saving a teacher's assigned class +
> subjects + access-expiry on the admin edit-user screen) — trace and fix
> that as part of Part 0/3, not as a separate task, per `APP_WIDE_AUDIT.md`'s
> own Part 3 instruction.
>
> ## What's actually done
> - `APP_WIDE_AUDIT.md` written (commit `5d93517`) — the full plan for all
>   of Part 0 through Part 4. **Read it in full before continuing** — this
>   handoff entry summarizes it, but the file has the real detail.
> - Part 0.2 (code-vs-schema.sql static audit) — DONE. Found a strong,
>   evidence-based hypothesis for the reported screenshot bug: `PUT
>   /admin/users/:id` references `revocation_reason`, a column added to
>   `schema.sql` as a later incremental `ALTER TABLE ... ADD COLUMN IF NOT
>   EXISTS`. Nothing in this repo auto-runs `db:migrate` on deploy
>   (confirmed: no `render.yaml`/`Procfile`/`postinstall` hook anywhere,
>   `package.json`'s `build`/`start` only run `tsc`/`node dist/index.js`)
>   — `db:migrate` has always been a manual step, and it's plausible this
>   column (and possibly others) never actually reached production.
> - Fixed `backend/src/index.ts`'s global error handler (commit `3e25ebb`)
>   to explicitly log `42703`/`42P01` (undefined_column/undefined_table)
>   as "likely an unrun migration" instead of an unlabeled raw error —
>   client-facing message deliberately unchanged (still a generic 500;
>   this is a real server bug, not something to expose specifics about to
>   an admin, unlike the constraint-violation cases already handled).
>   `npx tsc -p tsconfig.json --noEmit` verified clean.
> - Full details, including the wider blast-radius finding (these same
>   newer columns are read by `auth.ts` on **every login/refresh**, not
>   just this one screen — so if migrations haven't run, the real impact
>   could be broader than the one reported screenshot), are in
>   `APP_WIDE_AUDIT.md` Part 0.3.
>
> ## What's blocking — DO THIS FIRST, before anything else
> `backend/src/db/checkDrift.ts` (built earlier this session, `npm run
> db:check-drift`) needs to actually be run against the real production
> database to confirm or rule out the hypothesis above. This has NOT
> happened yet — two attempts this session failed on syntax, not on the
> tool itself:
> 1. First attempt used the Render *internal* hostname
>    (`dpg-...`) as `DATABASE_URL` from a local Windows machine —
>    `ENOTFOUND`, since that hostname only resolves inside Render's own
>    network. Needs the EXTERNAL Render Postgres URL instead (visible on
>    the database's own page in the Render dashboard).
> 2. Second attempt used bash's `export VAR=value` syntax in PowerShell,
>    which doesn't exist there. **Oludotun is on Windows/PowerShell
>    (confirmed: every terminal paste this session shows a `PS C:\...`
>    prompt)** — use PowerShell syntax:
>    ```powershell
>    cd backend
>    $env:NODE_ENV="production"
>    $env:DATABASE_URL="<the EXTERNAL Render Postgres URL>"
>    npx tsx src/db/checkDrift.ts
>    ```
> Get this run, read the output, report it verbatim in
> `APP_WIDE_AUDIT.md` under Part 0.1 (the file already has a spot marked
> for this). If it names missing columns, `npm run db:migrate` against
> that same `$env:DATABASE_URL` (same PowerShell env-var syntax) is very
> likely the actual fix for both the reported screenshot bug and
> potentially the wider login-path risk — confirm by re-testing the
> teacher-edit-and-save flow from the original screenshot afterward.
>
> ## Then, in order (per `APP_WIDE_AUDIT.md`, not started yet)
> Part 1 (student), Part 2 (parent), Part 3 (teacher — includes
> re-verifying the screenshot bug is actually fixed once migrations are
> confirmed current), Part 4 (admin). Same method as each part's own
> section describes: read actual code, cite actual file:line, verify any
> fix with `npx tsc -p tsconfig.json --noEmit` at minimum, re-fetch
> `origin/master` immediately before every build and commit (this repo is
> under active multi-session development).
>
> ## A note on working with Oludotun in this repo
> He runs everything himself over SSH/PowerShell/psql — there is no live
> database or production access from an agent's own sandboxed
> environment in this codebase either (same as edu-platform). Give exact,
> copy-pasteable commands for his actual shell (PowerShell here, not
> bash) and wait for pasted output rather than assuming a command ran
> successfully.

---

> **HANDOFF 2026-09-11 (report card rebuild — INCOMPLETE, do not treat as
> done — and production/APK rollout). Previous session hit its limit
> mid-task. Read this whole entry before touching anything.**
>
> ## Context
> Grace runs two schools (Sow the Seed Nursery & Primary, Sow the Seed Model
> College) on this app and is actively rolling it out to real teachers.
> Today's session covered: Task C (staff activation codes, done and
> committed — see the 2026-09-10 entry below), a teacher permission fix for
> attendance/term-fields (done, committed), and a report-card rebuild
> (STARTED, NOT FINISHED — this is your job).
>
> Grace supplied a real reference PDF: `Report_Card_-_Oluwajana_Nifesimi.pdf`
> (Sow the Seed Model College, SS1 student, First Term 2024/2025) — this is
> the school's actual in-use report format, already commended by parents.
> **The app must produce an exact visual replica of this document as a
> strictly one-page PDF.** The previous session rebuilt
> `mobile/src/utils/reportPdf.ts`'s `buildTermReportHtml()` toward this but
> Grace flagged it as still wrong (logo and motto missing, page-length not
> verified) right as the session ran out of room. Commit `b605fc1` has the
> current in-progress state — explicitly marked WIP in its own commit
> message, do not assume it's correct.
>
> ## Task 1 — Fix the report template to be an exact, one-page replica
>
> 1. Re-examine the reference PDF's exact layout (Grace has it; ask her to
>    re-share `Report_Card_-_Oluwajana_Nifesimi.pdf` if it's not still
>    available in the conversation). Compare it line-by-line against what
>    `buildTermReportHtml()` in `mobile/src/utils/reportPdf.ts` currently
>    produces.
> 2. **Logo**: the code already calls `logoDataUri(brand)` and should render
>    `brand.logo` at the top — verify this actually appears when rendered
>    through `expo-print` on a real device or simulator (a plain Node/HTML
>    preview in a sandbox without asset access will falsely appear to be
>    "missing the logo" even when the code is correct — don't assume it's a
>    real bug without checking with `Print.printToFileAsync` or
>    `printAsync` in an actual Expo environment).
> 3. **Motto**: the previous session REMOVED the motto line entirely,
>    reasoning that the reference PDF doesn't show one. Grace's latest
>    message says the app "didn't include the logo and motto" as something
>    to fix — but she also says the app must be an "exact replica" of a
>    reference that has no visible motto line. **This is a direct
>    contradiction — do not guess. Ask Grace explicitly: should the motto
>    (e.g. "We all shall be taught of God. John 6:45") appear on the report,
>    even though the reference PDF she sent doesn't show one?** Get a yes/no
>    before touching this.
> 4. **"and maybe other things too"** — Grace's own words. Don't assume the
>    logo/motto are the only discrepancies. Do a careful side-by-side pass:
>    exact fonts/weights aren't recoverable from a PDF, but spacing, column
>    order, header structure, and the info block layout should be checked
>    field-by-field against the reference.
> 5. **Must render as exactly one page.** Test this for real — build/print a
>    sample with a realistic worst-case subject count (check
>    `academic.ts`/`subjects` for how many subjects a class can have; SS1 in
>    the reference has 9) through actual `expo-print`, not just eyeballing
>    HTML. If it overflows to a second page, you likely need to shrink
>    font-size/line-height/padding in `reportPdf.ts`'s `baseStyles`, or use
>    an explicit `@page { size: A4; margin: ... }` CSS rule — don't just
>    delete sections to make it fit without confirming with Grace first
>    (see Task 2's note on attendance/remarks placement, same issue).
> 6. **Attendance (Days Opened/Present) and Class Teacher/Head remarks and
>    "Next term begins"** are currently kept below the score table in the
>    WIP version — the reference PDF Grace sent doesn't show these at all
>    (it may be page 1 of a multi-page original, or these may not belong on
>    this document at all). Given the new one-page-strict requirement, you
>    likely cannot keep all of this AND match the reference exactly AND fit
>    one page. **Ask Grace directly**: do attendance/remarks/next-term
>    belong on this report at all, and if so, where?
> 7. **Primary school's address/phone**: `mobile/src/schoolBranding.ts` has
>    Model College's real address/phone (from the reference PDF) but
>    Nursery & Primary's is a copy-pasted PLACEHOLDER, clearly marked with a
>    `TODO(Grace)` comment in the file. Get the real one from Grace before
>    calling this done.
>
> ## Task 2 — Teacher-facing "include Position column?" toggle
>
> Grace's own words: *"The app must ask the teacher if position be included
> in the report or not (some classes not including that)."* This needs
> product clarification before you build it — don't assume the shape:
> - Is this a **per-generation prompt** (a checkbox shown right before
>   Print/Export each time), or a **persistent per-class setting** admin
>   configures once (matches "some classes not including that" reading as a
>   fixed policy per class, not a one-off choice)? These are very different
>   implementations (UI-only vs. a new DB column + admin UI).
> - Print/Export is currently gated to **admin and parent only** — see the
>   explicit comment at the top of `mobile/src/utils/reportPdf.ts`:
>   `const canPrintExport = user?.role === 'admin' || user?.role === 'parent';`
>   in `MyResultsScreen.tsx`/`SessionReportScreen.tsx`. Grace's message says
>   "ask the teacher" — confirm whether she actually wants teachers to gain
>   print/export access (a real permission change), or is using "teacher"
>   loosely to mean whoever's generating the report (still admin/parent).
>   **Ask her directly rather than guessing** — this is a genuine scope
>   question, not an implementation detail.
> - The backend field to gate on already exists as of this session:
>   `subject_position` per score row and `summary.overall_position` /
>   `summary.class_size` (added in `backend/src/routes/scores.ts`'s
>   `GET /report/:student_id` in commit `b605fc1`). Whatever UI shape you
>   build, it should simply omit the Position column (and the "Overall
>   Position X out of Y" stat) from the rendered HTML in `reportPdf.ts` when
>   toggled off — the backend can keep computing and returning it either
>   way, no need to make it conditional server-side unless class size is
>   large enough that the extra query is worth skipping (check performance
>   before optimizing prematurely).
>
> ## Task 3 — Production rollout checklist
>
> 1. **Commit and push** anything from Task 1/2 before building — the EAS
>    build pulls from git, not local uncommitted state.
> 2. **Confirm the deployed backend has the latest code.** `app.json`'s
>    `expo.extra.apiUrl` already points to
>    `https://sts-school-backend.onrender.com` — check whether Render
>    auto-deploys from GitHub pushes to `master`, or needs a manual deploy
>    trigger from Grace's Render dashboard. Don't assume it's current.
> 3. **Known, accepted risk (Grace's own decision, 2026-09-11): Render free
>    tier spins the backend down after inactivity** — first request after
>    idle can take over a minute (this already caused one login failure
>    misdiagnosed as "no internet" — see the 2026-09-06 entry below). Grace
>    chose to accept this risk for now rather than upgrade or migrate.
>    **Make sure teachers are told the app may take up to a minute to load
>    the first time each day** — this should probably be surfaced somewhere
>    in the app itself (a loading message on a slow first request) as a
>    small kindness, not just relayed verbally by Grace. Consider adding
>    this if there's time, but it is not a hard blocker.
> 4. **Build the Android APK** for direct install (not Play Store) using
>    the `preview` profile already configured in `mobile/eas.json`
>    (`android.buildType: "apk"`, `distribution: "internal"`):
>    ```
>    cd mobile
>    eas build --platform android --profile preview
>    ```
>    Before running this: confirm no local `mobile/.env` file exists on
>    whichever machine runs the build (check `mobile/.env.example` and the
>    big warning comment at the top of `mobile/src/api/client.ts` for why —
>    a local `.env` override would get baked into the production APK too,
>    silently pointing it at a dev backend instead of the real one).
> 5. Once the APK is built, EAS gives an internal-distribution download
>    link/QR code — that's what gets shared with teachers to install
>    directly (no Play Store review needed for this).
>
> ## What NOT to do
> - Don't ship the report-card rebuild without Grace's explicit sign-off
>   that it visually matches — she already rejected one version for
>   deviating from the reference ("This is not acceptable"). Get her
>   confirmation on a preview before considering Task 1 done.
> - Don't guess on the two open product questions in Task 1.3 and Task 2 —
>   ask Grace directly, they're genuine ambiguities, not implementation
>   details you can infer from the code.

> **Update 2026-09-10 (Task C — staff account activation, replaces temp-password
> hand-off):** Confirmed via careful code tracing + `tsc --noEmit` clean on both
> `backend/` and `mobile/` (no live DB access this session — not yet
> live-tested against a running backend, unlike Task B which was fully
> live-verified the same day). `POST /admin/users` no longer generates a temp
> password for new accounts — it creates the account with `password_hash`
> NULL (now nullable, a deliberate pending-activation state) plus a short
> one-time `activation_code` (plaintext, same convention as
> `class_access_codes`/`term_access_pins`). New `POST /auth/activate`
> (public, in `auth.ts`) lets the account owner set their own password with
> just username + code — no second identity factor needed, unlike Task B's
> self-claim, since admin already established identity at account-creation
> time. `POST /admin/users/:id/reissue-activation-code` covers a lost/expired
> code. Login route explicitly checks for a NULL `password_hash` before
> calling `bcrypt.compare` (which would otherwise throw) and returns a
> distinct "not activated yet" message. Mobile: new
> `ActivateAccountScreen.tsx` (single-step, unlike `StudentSelfClaimScreen`'s
> multi-step roster search), a matching login-screen link, and
> `AdminUsersScreen.tsx` updated to show the activation code (not a
> password) after creating a user, plus a "PENDING ACTIVATION" badge and a
> reissue button in place of Reset Password for accounts still pending.
> **Applies going forward only** — accounts created before this under the
> old temp-password flow are untouched, confirmed with Grace. **Next step
> for whoever picks this up:** live-test the same way Task B was tested —
> create a real teacher account, confirm the activation code works, confirm
> a wrong code fails generically, confirm lockout after 5 attempts, confirm
> login is cleanly blocked before activation.

> **Decision 2026-09-06 (migrate off Render — planned, not started):**
> Live-confirmed cause of the "No internet connection" login bug from the
> same day: Render's free tier spins the backend down after a period of
> inactivity, and the first request after that can take well over a
> minute to wake it back up (confirmed via Render's own "Service waking
> up... Allocating compute resources..." splash page, hit directly). This
> already caused a real, misdiagnosed-as-"no internet" login failure
> during testing, and is not acceptable behavior for an app real schools
> depend on day to day. **Decision: move both the backend app and the
> database off Render once the current round of work is done.** Not
> started — no target platform chosen yet, no migration plan written.
> Whoever picks this up should treat it as its own project (data
> migration for the live Postgres database included, not just redeploying
> the app code) rather than a quick config change.

> **Update 2026-09-06 (topicsCoverageReport.ts live findings — stale
> classes + duplicate-topic pairs):** A live run of `topicsCoverageReport.ts`
> against production surfaced two issues, both now diagnosed and tooled,
> neither yet actually run against production (no live DB access this
> session):
>
> 1. **Stale pre-rename `classes` rows** ('JSS1'/'SS1'/'Grade 1'..'Grade 6'
>    sitting alongside their renamed 'JSS 1'/'SS 1'/'PRY 1'..'PRY 6'
>    equivalents, each with 0 topics/students/anything). Root cause:
>    `renameClassNaming.ts --yes` was most likely never actually run against
>    production — `seed.ts` only ever *adds* the new names via
>    `ON CONFLICT DO NOTHING`, it never renames/removes the old ones, and
>    every other table's real data was populated by scripts written after
>    the naming decision, so it never had old names to rename in the first
>    place. Confirmed this is a live problem, not just DB noise: 7 mobile
>    screens (ClassLockScreen, AttendanceScreen, WeeklyEffortsScreen,
>    ScoreEntryScreen, AdminUsersScreen, CreateAssessmentScreen,
>    AddStudentScreen) call `GET /academic/classes` directly for a
>    class-picker dropdown and would show both variants as separate,
>    equally-clickable options. New `backend/src/db/cleanupStaleClasses.ts`
>    (dry-run first, then `--yes`) — safe by construction since
>    `class_name`/`assigned_class` is plain TEXT with no foreign key
>    anywhere, so "zero references in the other 8 class-name-shaped
>    columns" is a complete safety check, not a best-effort one. Also
>    resolved: `KG 1`/`KG 2` having 0 topics is a **separate, unrelated**
>    situation — there's no `KG1`/`KG2` (no-space) row anywhere, so it's
>    just missing curriculum content, not a duplicate-naming issue.
> 2. **144 buckets flagged as likely duplicate-topic clusters** by
>    `topicsCoverageReport.ts` — the documented `ingestTopics.ts` parser
>    limitation (a source file's summary table and its real content both
>    use the same "WEEK N" marker, so both get ingested as separate rows).
>    New `backend/src/db/topicsDuplicatePairs.ts` narrows this from "144
>    buckets, go read every title" down to actual candidate pairs (a thin
>    row's normalized title is a prefix of a thick row's normalized title
>    in the same bucket — matches the real example that motivated this,
>    `"FRACTIONS"` inside `"FRACTIONS (TYPES OF FRACTIONS), RATIO AND
>    PERCENTAGES"`). Dry-run lists pairs only; `--yes` deletes the thin row
>    from each pair but explicitly **skips** (never deletes, even under
>    `--yes`) any row that already has a real `topic_completions` row or an
>    already-generated assessment — those need manual review, not a
>    heuristic auto-delete.
>
> **Next step for whoever picks this up:** run both scripts' dry-run mode
> against production, read the printed findings, and only then decide on
> `--yes` — this session had no live DB access to do that itself. Neither
> script has touched production yet.

> **Update 2026-09-05 (Finance/Ops split, parent messaging, offline
> cache-invalidation, report Print/Export):** Full detail in `CHANGELOG.md`.
> Summary: split `finance_admin` out from `admin` as a fully separate role
> (schema, backend, and a dedicated mobile stack + working invoice-creation
> UI — the previous "backend exists but nothing in the app can reach it"
> gap noted in Pass 8 below is now closed); widened parent messaging to
> reach every teacher/admin at their ward's school, not just the ward's
> specific class/subject teachers (this directly answers the open product
> question from Pass 7 below — decided yes, extend it); added
> `cacheInvalidatePrefix()` so a write actually invalidates the related
> cached reads instead of leaving them stale until their own next
> unrelated fetch; added admin/parent-only Print + Export PDF on both the
> term report card and the session report — the mobile UI gap flagged
> below is now closed for the report-card case specifically. All four
> verified via `tsc --noEmit` (backend + mobile) and a real
> `expo export --platform web`. **None of it has been exercised against a
> live/running app yet** — see `TEST_PLAN_WEB_MOBILE.md` for the pass
> that's queued next, role by role, web first then Android.
>
> **Left open, deliberately — needs product/DB access this session
> doesn't have:** the curriculum-ingestion importer (`ingestTopics.ts`,
> landed the same day from a parallel session) is dry-run-verified only
> and hasn't been run `--yes` against any live database; the rest of the
> original Topic-PIN spec (the `term_access_pins` table, redemption route,
> PIN-entry screen, and the topics-first Learning tab with lock states) is
> unbuilt — only the ordering/curriculum-grounding half of that spec
> landed so far; and the pre-existing gaps below (announcements, teacher
> marking-backlog count, several "coming soon" screens) still need a
> product decision on what they should actually look like before anyone
> builds them blind.

> **Update 2026-07-10 (Pass 10 — Cross-cutting: offline, errors, edge cases —
> FINAL PASS):** Four bugs found and fixed, all live-verified against the
> real backend (two via standalone Node repro scripts mirroring the mobile
> app's exact outbox logic, since there's no emulator in this sandbox): (1)
> a race condition where `client.ts`'s and `OfflineBanner.tsx`'s separate
> `subscribeConnectivity` listeners both called `flushOutbox()` on every
> reconnect with no lock between them — for `messages` (no `UNIQUE`
> constraint) this created a real duplicate row per offline-queued message,
> live-reproduced as 2 identical messages from 1 queued send, fixed with an
> in-flight-promise guard. (2) `POST /scores/bulk` — the endpoint the mobile
> UI actually calls — had none of `POST /scores`'s validation: a same-school
> teacher could submit a CA1 above the school's configured max and have it
> save silently, or crash with a raw Postgres `NUMERIC` overflow 500 for a
> large enough value; fixed by sharing the existing `zod` schema and
> max-score check between both routes. (3) `PUT /attendance`/
> `PUT /attendance/bulk` never validated `days_present` at all — negative or
> wildly-over-`days_opened` values saved silently; fixed with a shared
> validator. (4) found while testing (3): `POST /terms`/`PUT /terms/:id`
> never validated `days_opened` either, and a negative value there (which
> `AttendanceScreen.tsx` can itself set) would then make fix (3) reject even
> a valid `days_present: 0`; fixed the same way. All four re-verified
> broken-before/fixed-after, plus each adjacent valid case re-confirmed
> unchanged. `npx tsc --noEmit` clean on both `backend/` and `mobile/`. Full
> detail in `CHANGELOG.md`. This was the last pass in the QA plan — see
> `PASS10_SUMMARY.md` for the closing summary across all 10 passes.
>
> **Flagged, not built:** `ScoreEntryScreen.tsx` shows the CA1/CA2/exam max
> as a hint label but doesn't clamp input or block Save client-side if a
> teacher types over it — no longer a data-integrity risk (the backend now
> rejects it either way) but a rougher UX than a client-side clamp/inline
> error would give.

> **Update 2026-07-10 (Pass 9 — Reports):** Went in expecting report *math*
> to be the risk (per the previous handoff), but both `GET /scores/report/
> :student_id` and `GET /scores/session-report/:student_id` hand-checked
> correct against raw `psql` data — total/average and grand-total/
> grand-average matched exactly, `class_average`/`class_highest` matched,
> and per-role scoping (parent→ward, student→self, teacher→own-school) was
> all live-verified correct with real `403`s on cross-account attempts. The
> real bugs were both frontend, both about the report screens being
> unreachable rather than wrong: (1) `MyResultsScreen.tsx` and
> `SessionReportScreen.tsx` only branched on `role==='parent'` or
> `'student'` when picking which student id to fetch — so admin, despite
> `StudentDetailScreen.tsx` having a "View Full Report Card" button that
> passes a real `parentStudentId`, always fell through to an empty `url`
> and silently fetched the API's root health-check route instead, showing
> "No report available" for every student, always. Live-confirmed by
> curling the API root with an admin token and seeing exactly the
> `{status:"ok",...}` payload (no `student` key) that trips the screen's
> empty-state guard. Fixed by adding an admin/teacher branch to both
> screens. (2) Teacher's version of the same button was worse — not just
> wrong data but a hard navigation crash — because `TeacherTabs.tsx`'s
> `ClassesStack` (where `StudentDetail` lives for teachers) never
> registered `MyResults`/`SessionReport` as screens at all. Fixed by
> registering both. All fixes re-verified: `npx tsc --noEmit` clean on
> both `backend/` and `mobile/`, full call chains re-traced end-to-end.
> Full detail in `CHANGELOG.md`.
>
> **Flagged, not changed — currently unreachable:** `ClassSummaryScreen`'s
> ranking query scopes by `class_name` only, not `school_code`, for admin —
> a theoretical cross-school blend if two schools ever shared a class name.
> Not reachable today since `classes` has no create/edit route (seed-only,
> non-overlapping names by construction); worth a look only if a "manage
> classes" feature gets built.

> **Update 2026-07-10 (Pass 8 — Finance & exports):** Checked first,
> per the previous handoff's specific ask, whether `finance.ts`/`admin.ts`
> had the same "write endpoint trusts a role-wide permission with no
> relationship scoping" shape that broke in Pass 4 and 7 — they don't,
> structurally, since every finance write lives under `admin.ts`'s
> router-level `requireRole('admin')` gate and there's no non-admin write
> path to leak through. The finance *reads* do have real per-role scoping
> and were live-verified correct for all four roles including query-param
> override attempts. This pass's real bugs turned out to be: (1)
> `GET /admin/export/excel` returned a real `200` with a real, openable
> `.xlsx` file that was silently empty (header-only sheets, no Scores
> sheet) whenever `school_code` was unresolvable — same root cause as
> Pass 7's admin-NULL-`school_code` bug, not reachable from the app's own
> UI (which always sends an explicit school), but a live footgun for any
> direct API caller; now a clear `400` instead of a silent empty
> "success". (2) The shared, app-wide `23503` (foreign-key violation)
> error handler in `src/index.ts` assumed every FK violation was a
> blocked `DELETE` and always said *"This can't be deleted..."* — even
> when the real cause was an `INSERT`/`UPDATE` pointing at a nonexistent
> parent row (live-verified via a bad `student_id` on invoice creation
> getting that exact nonsensical message). This is a generic bug that
> could have fired anywhere in the app on a bad foreign-key reference, not
> just finance — fixed by branching on Postgres's own `detail` wording,
> which already reliably distinguishes the two cases. (3)
> `POST /admin/finance/invoices` had zero input validation — live-verified
> a primary-school student could be invoiced with a secondary-school fee
> item at the wrong price, a nonexistent `fee_item_id` silently dropped
> out of the total instead of erroring, and an empty `fee_item_ids` array
> created a real ₦0 invoice; added existence + same-school checks for
> student/term/fee-items. (4) `PUT /admin/finance/invoices/:id/status`
> accepted any string as `status` (mobile only knows
> `unpaid`/`partial`/`paid`) and returned `200 {}` for a nonexistent
> invoice id instead of `404` — added the same enum-check pattern already
> used for assessment status in Pass 6, plus an existence check. All four
> fixes live-verified broken-before/fixed-after against a real running
> backend; full detail and exact repro steps in `CHANGELOG.md`.
>
> **Flagged, not built — a product question:** there is no mobile UI
> anywhere for *creating* a fee item or an invoice — `FinanceScreen.tsx`
> can only view fee items/invoices and mark an invoice paid. The backend
> routes exist and now validate correctly, but today they're only
> reachable via direct API calls, not from the app. Worth deciding whether
> that's an intentional backend-first sequencing or a real gap to build
> next.

> **Update 2026-07-09 (Pass 7 — Messaging & notifications):** Found and
> fixed a cross-school messaging bug live-verified to be as serious as it
> sounds: `POST /messages` only ever checked `messages.write` (a role-wide
> permission) for `parent`/`teacher`/`admin` senders — `GET /messages/
> contacts` (what the Chats UI actually shows) was correctly scoped per
> role, but nothing enforced that same scope on the actual send. Confirmed
> live: a `secondary`-school parent, whose own contacts list correctly
> showed only their ward's class teacher, could send a direct message to a
> `primary`-school student they have zero relationship to, just by knowing
> a user id — and a `secondary` teacher could do the same to an unrelated
> `primary` parent. Fixed with a new shared `getMessageableUsers()` helper
> (`backend/src/utils/scope.ts`) used by both `GET /messages/contacts` and
> `POST /messages`, so the write path now enforces exactly what the read
> path already promised. Also found and fixed, same pass: `admin`'s
> `school_code` is `NULL`, and the old contacts query did `WHERE
> school_code=$1` — so `GET /messages/contacts` silently returned an empty
> list for every admin account ever, meaning the Admin "Messages" screen
> has been unusable since it was built. Admin now correctly gets every
> active user, matching `permissions.admin = ['*']` used everywhere else.
> Also implemented (not just a bugfix — a genuine gap): `unread_count` and
> `last_message_at` per contact, wired into the WhatsApp-style `ChatsScreen`
> (unread badge + last-active sort, via `ChatListItem` props that already
> existed but were never populated) and into `NotificationsContext` (unread
> messages now actually appear in the notification feed/bell badge — the
> code's own comment always claimed to cover "unread-looking conversations"
> but never did). All fixes live-verified against a real running backend;
> full detail in `CHANGELOG.md`.
>
> **One item flagged, not changed — a product question:** parents can only
> message their ward's *class* teacher, not subject teachers or admin
> (unlike students, who can reach both). This asymmetry pre-dates this pass
> and wasn't touched — the fix above enforces the existing scope
> server-side, it doesn't expand it. Worth deciding whether parents should
> be able to reach admin directly (e.g. for a billing question) the way
> students already can.

> **Update 2026-07-09 (Pass 6 — Parent & student portals):** Found the
> entire "take an assessment" flow was completely non-functional, for every
> student, since the feature was built — three combined bugs: (1)
> `assessments.status` defaults to `'draft'` and nothing anywhere (route or
> UI) ever changed it, so the "Take Assessment" button could never activate;
> added `PUT /learning/assessments/:id/status` + Publish/Close buttons.
> (2) `TakeAssessmentScreen.tsx` fetched the wrong questions entirely — the
> unrelated, unscoped `GET /learning/questions` (which also 403s for
> students — teacher/admin-only permission) sliced to the first 20, with a
> `// simplified - in prod fetch per-assessment` comment marking the gap;
> added `GET /learning/assessments/:id/questions`, scoped per-assessment,
> answers stripped for students. (3) `GET /learning/materials` and
> `GET /learning/assessments` only scoped by school, not class — a student
> in one class could see (and a draft assessment's title/metadata leaked to)
> every other class's materials and assessments in the same school. Fixed
> with a new `resolveViewerClassNames()` helper covering both routes for
> student/parent roles (parents with multiple wards in different classes
> covered too). All three confirmed broken before and fixed after via real
> HTTP requests against a running backend — including a full publish →
> fetch-correct-questions → submit → correctly-auto-graded cycle.
>
> **Resolved in later passes (17/19/20):** the item below — teachers writing
> materials/questions/assessments for any class in their own school, not
> just their `assigned_class` — turned out to need exactly the product
> decision this note asked for, and got one: a teacher may act on their
> `assigned_class` (any subject) **or** their assigned subject(s) (any
> class), covering both class teachers and subject specialists who teach
> across classes. Built via `teacher_subjects` (a proper many-to-many table,
> migrated from the old single `assigned_subject_id` column — see
> `schema.sql`) and enforced consistently by `checkTeacherContentScope()` in
> `backend/src/utils/scope.ts`, applied to `POST /materials`,
> `POST /questions`, `POST /assessments`, and `PUT /assessments/:id/status`.
> Left the original note below for context.
>
> **One item flagged, not fixed — needs a product decision:** teachers can
> write materials/questions/assessments for *any* class in their own school,
> not just their `assigned_class` (unlike scores/attendance/class-records/
> weekly-efforts, locked down in Pass 4). Might be intentional if a teacher
> covers multiple classes — but there's currently no schema concept of that.
> See `CHANGELOG.md` for full detail.


> **Update 2026-07-09 (Pass 5 — Attendance & class records):** Found and
> fixed five real issues, all confirmed live against a running backend (see
> `CHANGELOG.md` for full detail): (1) `AttendanceScreen.tsx` never actually
> fetched existing attendance — the code had a literal
> "fetch existing attendance records here" placeholder comment instead —
> and there was no backend route to do so at all; added
> `GET /attendance?class_name=&term_id=` and wired the screen to it.
> (2) `GET /weekly-efforts` leaked every school's data to any teacher without
> `assigned_class` set (subject-only teachers had zero school-level
> restriction). (3) `GET/POST /weekly-efforts/:id/feedback` had no ownership
> check at all — any authenticated user could read/would-be-post to any
> other student's feedback thread by id. (4) `PUT /class-records` let any
> teacher set `admin_remark` (the principal's field) directly via the API,
> bypassing the UI-only restriction. (5) Teachers could never post
> weekly-effort feedback at all, including on their own logged efforts —
> `weeklyEfforts.feedback` only existed on the `parent` role, despite the UI
> offering every role a reply box; fixed once the ownership check in (3)
> made it safe to grant.
>
> **Nothing found that needed a product decision this pass** — all five
> were unambiguous bugs (a missing check, a missing endpoint, or a
> permission that didn't match what the UI already offered), not judgment
> calls.

> **Update 2026-07-09 (Pass 4 — Score entry & assessments):** Before starting
> this pass, found this zip had diverged from a snapshot that predated two
> previously-verified fixes from an earlier session — the deactivation-window
> check in `requireAuth` and the `GET /students/me` student-self-lookup route
> were both missing (this branch's own Pass 1 apparently re-tested auth from
> scratch and found different, real issues instead — see its own notes below
> — but without the earlier session's fixes carried forward). **Reapplied
> both**, live-verified again (deactivation takes effect on the very next
> request; student self-lookup → own score report works end to end).
>
> Pass 4 itself found a serious, previously-undiscovered systemic bug:
> **every teacher-write endpoint trusted `requirePerm('X.write')` alone, with
> no check that the student being written actually belongs to the teacher's
> own school/class.** Live-verified by using a primary-school teacher's
> login to silently overwrite a secondary-school student's real score data
> with garbage (`ca1:1,ca2:1,exam:1`) — it succeeded, HTTP 200, no error.
> Same gap existed in attendance, class-record remarks, and weekly efforts.
> Fixed once, in a new shared helper (`backend/src/utils/scope.ts`,
> `checkTeacherStudentScope`) rather than patching each route ad hoc, and
> applied it to: `POST /scores`, `POST /scores/bulk` (checks every distinct
> student_id in the batch before writing any of it), `PUT /attendance`,
> `PUT /attendance/bulk`, `PUT /attendance/class-records`, and
> `POST /weekly-efforts`. Admins remain unrestricted (matches every other
> route). Live-verified: the exact attack above now 403s
> ("You can't write records for a student outside your school"); all four
> routes still work normally for a teacher's own school+class; admin
> writes are unaffected.
>
> Also found and fixed, same pass: `POST /assessments/:id/submit` never
> checked the assessment's `status` (draft/open/closed) or `start_at`/
> `end_at` window — live-verified a student could submit to (and get a full
> auto-graded score on) a still-draft, never-published assessment. Added
> status + time-window + school/class scope checks. Not reachable through
> the normal app flow (`TakeAssessmentScreen.tsx` already lists only
> `?status=open` assessments client-side) but it's the same
> defense-in-depth gap as the write-scoping issue above, and worth closing
> regardless. Also fixed the same missing-scoping pattern on
> `GET /assessments/:id/results` — a teacher from one school could view any
> other school's assessment results by ID; now 404s for out-of-scope IDs
> (matches the "404 not 403" pattern used elsewhere in this app so the
> endpoint doesn't confirm the record exists at all).
>
> Grade auto-calculation (`getGrade`) verified correct at every boundary
> (69→B, 70→A, etc.) and on edit/upsert. Per-school CA1/CA2/exam max
> validation verified against real school config, not just the hardcoded
> default. `tsc --noEmit` clean on backend; mobile import-resolution clean
> (60 files, 0 unresolved).
>
> **Fixed:** `POST /learning/questions` used to always use
> `req.user!.school_code` and ignore any `school_code` in the request body —
> unlike `POST /assessments`, which already had an explicit
> `(school_code && role==='admin') ? school_code : user.school_code` branch
> for exactly this reason. Since admin accounts have `school_code: null`,
> any question an admin created directly ended up with `school_code: null`
> — invisible to every teacher's `GET /questions` (which filters by their
> own non-null school_code). `questions.write` is admin-only per `rbac.ts`
> (see the comment there), so admin-authored questions are exactly the
> intended use case this route was breaking. Now brought in line with
> `/materials` and `/assessments`: accepts an explicit `school_code` in the
> body when the caller is admin.

> **Update 2026-07-09 (Pass 1 — Auth & session):** QA plan resumed at Pass 1,
> tested live against all 4 roles. One bug found and fixed: malformed JSON in
> a request body was returning a generic `500` instead of `400` (not a crash —
> the earlier crash-safety fix held — but mislabeled a client error as a
> server fault). Fixed in `backend/src/index.ts`'s global error handler.
>
> **Fixed (see Pass 4 note below):** the finding directly below — that
> deactivating a user or letting `access_expires_at` lapse only took effect
> at next login/refresh — has since been closed. `requireAuth` in
> `backend/src/middleware/auth.ts` now does one indexed DB lookup per
> request (`is_active`, `access_expires_at`) and rejects immediately with a
> `401` if either check fails, so an already-issued access token no longer
> keeps working after an admin deactivates the account. Left here,
> struck through in spirit rather than deleted, so the original finding and
> its tradeoff discussion stay visible for context.
>
> One real finding, now fixed: deactivating a user (`is_active: false`) or
> letting `access_expires_at` lapse used to only take effect at that user's
> *next login or token refresh* — `requireAuth` checked the JWT's
> signature/expiry but never re-checked `is_active`/`access_expires_at`
> against the DB per-request, so an already-issued access token kept working
> for up to its full remaining lifetime (`JWT_EXPIRES_IN`, 15m default) after
> an admin deactivated the account. Verified live at the time. Fixing it
> meant adding a DB lookup to `requireAuth` on every request — a
> latency/DB-load tradeoff accepted in exchange for immediate revocation.
> below (was: `attendance.ts`'s `/class-records/:student_id/:term_id` had no
> ownership check, and RBAC only granted `classRecord.read` to teacher/admin).
> Fix deliberately did **not** just add `classRecord.read` to student/parent —
> that permission also guards the *bulk* whole-class listing
> (`GET /class-records?class_name=&term_id=`), so granting it would have
> leaked every other student's remarks through that route instead. Instead
> the single-record route now does its own per-request ownership check
> (student → own record only, parent → linked ward only, teacher → own
> school only, admin → all), mirroring the existing pattern in
> `GET /scores/report/:student_id`. Live-tested against a real Postgres 16 +
> running backend: self-access (200), cross-student access (403), ward
> access (200), unrelated-student-as-parent (403), same-school teacher (200),
> cross-school teacher (403), admin (200), nonexistent student (404), and
> confirmed the bulk listing route is still 403 for student accounts
> (no new leak introduced). `tsc --noEmit` clean before and after.

> **Update 2026-07-08:** Session collation (1st + 2nd + 3rd Term → session
> total) is now implemented — see `SESSION_COLLATION.md`. One open question
> from that work: confirm whether `session_average` should be a simple mean
> of terms entered, or weighted/summed differently per your school's actual
> promotion policy.

Genuine open items, carried over from the redesign branch's own notes
(`docs/ARCHIVED_redesign-branch-NOTES.md`) — these are real product/backend
gaps, not merge artifacts. None of them are fixed in either version:

- **Announcements** (Student Home, Parent Home): no announcements/school-notice
  endpoint exists yet in the backend. UI currently shows an honest "no
  announcements yet" placeholder.
- **Teacher "pending marking" count**: there's no graded/ungraded flag on
  submissions yet, so the dashboard currently shows a raw "Open Assessments"
  count rather than a true marking backlog.
- **Teacher Analytics / Calendar, Student Badges, Parent Upcoming
  Tests/Calendar/School Events**: all currently "Coming soon" placeholders —
  no backing data source exists for any of these yet.

## Not a to-do, but worth flagging for DD directly

`backend/.env.example` should be checked to confirm `JWT_SECRET` /
`JWT_REFRESH_SECRET` are set to real random values in every real deployment —
`utils/jwt.ts` will refuse to start in `NODE_ENV=production` if they're left
at their placeholder defaults, which is correct behavior, just noting it here
so it isn't mistaken for a bug during deployment.
