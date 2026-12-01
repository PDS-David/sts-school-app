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

Suggested next item: DEF-002 (teacher registration: class/subject teacher type and requested assignments). It needs a schema design (requested vs approved assignments, new additive migration) — present the design and the production-data impact to the owner for approval BEFORE writing the migration. If approval is not available in-session, take DEF-005 or DEF-006 instead.

Report format: issue ID, role, screen, expected, actual, root cause, fix, tests run, PR link, merge status, deploy status, owner action needed.
