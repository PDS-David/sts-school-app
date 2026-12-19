# Recovery and handover guide

You need no earlier conversation. The repository is the source of truth.

1. Fetch; check out `investigation/student-curriculum-inventory`; note master SHA (`git rev-parse origin/master`).
2. Records, all in `docs/curriculum/`:
   - Master: `STUDENT_CURRICULUM_INVENTORY_MASTER.md`
   - Register: `STUDENT_CURRICULUM_COVERAGE_REGISTER.csv`
   - Evidence: `STUDENT_CURRICULUM_EVIDENCE_LEDGER.md`
   - Completion: `STUDENT_CURRICULUM_COMPLETION_LEDGER.csv`
3. Find unfinished work: rows in the completion ledger whose Status is not VERIFIED. Start at the first NOT_STARTED/IN_PROGRESS/BLOCKED row. Secondary classes first need an established subject list.
4. Verify earlier findings: re-run the path/commit check recorded in the evidence ledger; if it fails mark UNVERIFIED, do not delete.
5. Continue: do one subject at a time. Save findings + evidence, update register and ledger, commit, push, then move on. Never mark VERIFIED before evidence is committed.
6. Commit small and focused: `git pull --rebase` on the shared branch first; never overwrite another agent's rows; edit only your rows.
7. Conflicts: keep both findings, add a note in the evidence ledger naming both, mark the register row UNVERIFIED until resolved by direct file inspection.
8. If the branch is unreachable, write `docs/curriculum/inventory-evidence/<class>-<subject>-<id>.md` and reconcile later.
9. Final request: only after all 12 classes are investigated; organise by class and subject; request only genuinely missing items; then stop. No lessons, migrations, approvals, deploys or DB changes.
