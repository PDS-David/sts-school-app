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


## Primary 4 recovery checkpoint (2026-12-22)
- Repository: `PDS-David/sts-school-app`; working branch: `investigation/student-curriculum-inventory`.
- Baseline at recovery start: master `4a5ac66c12d4a37071d9ff7931b18ff4d5da1f2c`; inventory branch `3b9e7d14b5ef18749567f9c6ca64b4dab35f1e1e`.
- Primary 4 English Studies was reverified against the attached owner PDF: exact SHA-256 match with existing `P4_ENGLISH.json`; do not duplicate it. Original source commit: `cfab3472854489d2e4a715d67eb5069aabf56bc8`.
- Primary 4 Mathematics source inventory commit: `16b633df40c9d96de5b843362bbb8a8fbe0250cb`; its compressed page-text archive was corrected and verified in `ac07887c5b674ed52b4c4c9ac7e4e86639025cca`; the completion-ledger SHA closeout is `6ffc59fdfcd278fc5463447e856cd50359fb198e`. It contains 22 rows; see `P4_MATHEMATICS.json` and `P4-MATHEMATICS-PDF-TEXT.json.gz`. Source-only; no app package, validation, approval or student delivery confirmed.
- Primary 4 Yoruba, Igbo and Hausa PDFs were not available in the current execution context. Their reported anomalies are in the evidence ledger as unverified. Next action: owner re-uploads those three exact PDFs, then continue with Yoruba, Igbo and Hausa independently.
- Do not start Primary 5. Do not merge into master. No DB, migrations, deployment, curriculum approval or student-access changes.

- Final checked repository state for this recovery pass: master `4a5ac66c12d4a37071d9ff7931b18ff4d5da1f2c`; inventory branch `ac07887c5b674ed52b4c4c9ac7e4e86639025cca` (ahead 9, behind 2 relative to master). The branch was not merged; master was not modified.

- Legacy Mathematics correction (commit `8d8f337a29616326ebc078ec2594d7fe0ed2a574`): `sourceManifest.json` contains 31 P4 Mathematics export records (11/11/9 by term; 24 CONTENT_PRESENT, 7 SHORT_SOURCE_REVIEW). Primary 4 resolver and student topic/lesson/practice routes exist; live availability was not queried. See `FINDING-P4-MAT-LEGACY-001`.

- Extraction archive scope clarification commit: `b440f428b581a625ce3027dedca69ff101a1f26f`. The gzip archive contains physical pages 14–35 only; physical pages 10 and 11 were visually inspected and their anomalies are recorded in the evidence notes.


## Primary 5 language intake checkpoint (2026-12-22)
- Branch: `investigation/student-curriculum-inventory`.
- Partial intake evidence committed: `df45e38d943f123e52b1831fd1a9ece4b48a8e2c` (`FINDING-P5-LANGUAGE-INTAKE-001.md`).
- This checkpoint is explicitly NOT subject completion. The five inventory records were then updated to point to the partial evidence; their individual GitHub content-update commits follow this intake commit in branch history.
- Yoruba and Hausa PDFs were received; their SHA-256 fingerprints and page counts are in the evidence finding. Full page-by-page extraction and verification are still outstanding.
- Igbo PDF was absent from the ZIP; no fingerprint or topic count is claimed. Obtain the exact P5 Igbo source.
- Keep Primary 4 records intact. Do not start Primary 6. Do not merge to master.
