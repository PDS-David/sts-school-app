# Evidence ledger

Format per finding: ID, class, subject, finding, paths, commit, verification date, status, uncertainty.

## FINDING-BASE-001
- Class: All. Subject: All.
- Finding: Investigation baseline is master `eef381ddef8671e038ea3f8785570aa028db4f0c`; branch `investigation/student-curriculum-inventory` did not exist before 2026-12-19.
- Evidence: `git ls-remote --heads origin 'investigation/*'` returned nothing.
- Commit: `eef381ddef8671e038ea3f8785570aa028db4f0c`. Verified: 2026-12-19. Status: VERIFIED.

## FINDING-BASE-002
- Class: Primary 1–6. Subject: All.
- Finding: 87 revised-NERDC offering rows; 83 SOURCE_NOT_RETRIEVED, 4 with some verified extraction.
- Evidence: `docs/curriculum/primary1-6/NERDC_PRIMARY1_6_SOURCE_STATUS.csv`.
- Commit: `eef381ddef8671e038ea3f8785570aa028db4f0c`. Verified: 2026-12-19 (counts computed from the file). Status: VERIFIED as a statement about the file; the underlying retrieval status is not independently re-checked.

## FINDING-BASE-003
- Class: JSS1–SS3 and Primary 1–6.
- Finding: Production snapshot (2026-11-30) claims zero live topic rows for JSS1–SS3 and 1,408 for Primary.
- Evidence: `docs/curriculum/PRODUCTION_STUDENT_CURRICULUM_SNAPSHOT_20261130.md`.
- Commit: `eef381ddef8671e038ea3f8785570aa028db4f0c`. Status: UNVERIFIED (inherited; read-only DB access not available to this investigation).

## FINDING-BASE-004
- Finding: Student learning routes exist in `backend/src/routes/learning.ts` for Primary/JSS (`/topics`), SS1 (`/ss1/lessons`) and SS2/SS3 (`/ss23/*`). Existence of routes does not show any package is returned.
- Commit: `eef381ddef8671e038ea3f8785570aa028db4f0c`. Status: VERIFIED (static read of route registration only).
