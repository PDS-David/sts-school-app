# Prompt for the next agent — STS School App

You are continuing the STS School repair work (repo `PDS-David/sts-school-app`, branch `master`). Read `docs/qa/DEFECT_REGISTER.md` first; it says what was done and what remains. Follow the owner's handover spec (product behaviour document) — roles, approval, school isolation, printing rules.

Rules
1. Work from current `master`. Check open PRs first (several curriculum PRs and the DEF-001 PR exist). Do not duplicate them.
2. Fix ONE defect per session. Pick the highest-priority Open item in the register (Priority order: auth → teacher → admin → parent/student → UI → learning content). Before fixing, re-verify the defect against current master, because several entries came from an older audit.
3. Smallest correct change, with an automated test that fails before and passes after. Branch + PR to `master`. Do not merge unless the owner says to.
4. Never touch Operations Admin authority (`davidadmin`) or production data. No production migrations, deploys or DB changes without explicit approval and a verified backup. Held file `docs/auth/held/0021_global_username_unique.sql.HELD` must not be edited.
5. Never print or commit tokens, PINs or passwords. Use `git -c http.extraheader=...` for authenticated clones instead of putting a token in a URL.
6. Update the register (status, session log) in the same PR. Do not call anything Fixed until merged and verified on the real app.
7. Sandbox note: `npm install` in the repo fails when cdn.sheetjs.com is blocked. Install `tsx` in a scratch folder and run `node --import <scratch>/node_modules/tsx/dist/loader.mjs --test <file>`.

Order of work (owner instruction, Dec 2026)
1. Security and account access first. #1123 is MERGED (session 3). #1125 is MERGED (session 4). #1126 (DEF-006) is MERGED (session 5). DEF-009 is MERGED (#1130 + #1133, session 6). DEF-004b is MERGED (#1135, session 7). DEF-004 is IN PR #1137 (draft, NOT merged, NOT deployed), the replacement implementation for the obsolete #1124 (leave #1124 untouched): pending students are blocked regardless of free-launch mode, and the DEF-004b free-launch test is already enabled in #1137 (do not un-skip anything). Free-launch still waives student access expiry, which is intended. Next: owner decision on merging #1137; a read-only production check on 2026-12-02 found 0 pending students. Original note: get PRs #1124, #1125, #1126 reviewed and their CI green (run the backend integration tests and BOTH typechecks, which were not run in session 2). Do not merge unless the owner says so. Before #1137 is deployed, tell the owner how many pending students will be locked out (0 on 2026-12-02; re-check at deploy time).
2. DEF-009 (Finance Admin verification) and DEF-004b (self-claim; owner decision).
3. DEF-002: the design is in PR #1127. Wait for the owner's answers to its five questions, then implement migration 0026 and the feature, one PR.
4. Then teacher reporting: marks entry/editing, class teachers reporting every subject in every class they run, multi-class teachers, no duplicate marks, honest success/error feedback.
5. Then: Finance Admin permission separation, printing restrictions enforced in the backend (teachers none), school isolation by ID guessing, parent registration with several wards, the screenshots (get them from the owner), student/parent report access.
Do not drift into advanced learning content while these are unreliable. Never claim device verification until it has happened on a real device.

Report format: issue ID, role, screen, expected, actual, root cause, fix, tests run, PR link, merge status, deploy status, owner action needed.

Coordination note: another agent may be working on the same branches. Fetch before every push; never force-push; if the remote branch moved, review and adopt it instead of duplicating.
Local test recipe (worked in session 5): `apt-get update && apt-get install -y postgresql`, start it, then in a scratch copy remove the `xlsx` line from backend/package.json, `npm install --no-package-lock --ignore-scripts`, stub `node_modules/xlsx`, run `db:bootstrap`, `db:migrate`, and `node --import tsx --test <file>` with DATABASE_URL, NODE_ENV=test and PIN_PEPPER as in the workflow.
