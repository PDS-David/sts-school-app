# Primary 1 final reconciliation index

This final addendum supersedes earlier preliminary archive counts.

- Revised NERDC: 13 source bundles, 178 ordered source-sequence topic records, 10 subject categories (two choice groups and optional Arabic), with no invented term allocations.
- Former scheme: original ZIP SHA-256 `ef1f88a36002a621357191f7a8d6a3e839c5ac4db021604bcb59f3237ce637b0`; 42 entries, 39 top-level Word document entries, 30 unique document binaries, nine exact duplicate copies, 11 legacy subjects and **242** readable source headings.
- Corrected former-scheme term counts: 77 first term, 80 second term, 85 third term.
- Current legacy live snapshot: 220 topic rows. This is a different measure from the 242 archive source headings.
- The 220-row former-scheme live topic register, including source filename, source hash, term, order and mapping metadata, is `ALTERNATIVE_SCHEME_PRIMARY1_LIVE_TOPIC_REGISTER.csv`.
- The authoritative term-by-term comparison and remaining discrepancies are in `ALTERNATIVE_SCHEME_PRIMARY1_SOURCE_RECONCILIATION_FINAL.md`.
- The authoritative former-scheme archive fingerprint and structure are in `ALTERNATIVE_SCHEME_PRIMARY1_ARCHIVE_AUDIT_FINAL.md`.
- The row-level source-gap dispositions are in `PRIMARY1_LEGACY_GAP_LEDGER.csv`: eight confirmed missing lesson blocks, one partial Basic Science reference, and 13 source blocks bundled inside existing rows. Four Civic title/body mismatches are also recorded without inflating the gap count. The four missing CCA lessons are verified against the exact-hash-pinned five-block source-text override; the Functional arts examples remain together.
- The corrected NERDC/legacy category matrix is `PRIMARY1_COVERAGE_MATRIX_FINAL.csv`.

The first-term English, Basic Science, CCA and third-term Civic differences are separated into absent, partial, bundled and title/body-review dispositions; Basic Technology week 10 Generating energy is present but bundled inside live row 642. These are not silently resolved. Second-term Mathematics and both third-term Basic Science files now have extracted text and are included in the corrected counts. A read-only production inspection confirmed the existing source_reference bundles; no production content, approval state, database or deployment was changed. Revised NERDC topics remain staged and have not yet been proven in a complete authenticated AI lesson/assessment journey.


## Legacy topic-splitting implementation status

The five affected source files are now fingerprint-pinned in `backend/src/db/primary1/legacySourceManifest.ts`. Their original archive-extracted text resolves to 42 separate lesson blocks: 10 English, 9 Basic Science, 5 CCA, 10 Civic Education and 8 Basic Technology. The no-write reconciliation planner maps 20 existing rows to their own source blocks and prepares 22 new learner-addressable topic rows.

The planner is shared by the read-only CLI and the disposable-PostgreSQL acceptance test. The test consumes the original archive extraction JSON, verifies the outer archive fingerprint and each source-document hash, executes the same guarded SQL renderer against a uniquely named disposable test class, and verifies all 42 rows while preserving existing IDs and titles. Both planner and SQL preflight refuse to alter a topic with any summary, generated assessment, completion, cached lesson, practice set/attempt, concept-performance/remediation record, topic asset, question-bank question, sequence-audit row or NERDC topic link; a fresh read-only production query found zero such linked records on the 20 affected rows. The CLI performs SELECT queries only and can emit a local plan JSON file plus a guarded SQL migration file for review; it does not execute the SQL or apply changes.

**Production status remains unchanged:** the latest read-only snapshot still contains 220 Primary 1 legacy topic rows across 11 subjects. No Primary 1 NERDC package rows are present in the production package table. No production topic updates, inserts, migrations, content activation or deployment have been performed. The 22-row split remains a prepared and tested plan, not a production delivery.

Accordingly, this reconciliation evidence is stronger, but it is not a production-ready declaration. The production import requires separate owner approval, followed by a fresh read-only inventory and authenticated student-learning acceptance against the resulting source-backed rows. Revised NERDC content remains separately staged; P2 remains on hold.


## Integration acceptance update (25 December 2026)

Implementation commit `83aee8aaa88cca8c3115a79268c15cafc2dfc474` passed all seven triggered GitHub Actions checks. This paragraph was added in a documentation-only follow-up commit; no runtime code changed after the verified implementation commit. The PostgreSQL learning-content workflow passed the generated SQL reconciliation against a uniquely named disposable test class (20 existing rows updated, 22 inserted, 42 source blocks verified), the authenticated API discovery test for all 42 fingerprinted source blocks across five affected subjects, and the separate full authenticated learner journey for existing live-register topic 636 (lesson cache, completion, adaptive practice, marking, explanations, weak-area remediation and progress resumption). The test AI adapter is deterministic; no live AI provider claim is made.

The integration branch remains a non-production working branch. The production snapshot still has 220 Primary 1 topic rows (58 first-term, 80 second-term, 82 third-term) and 20 rows in the five affected source buckets. No production import, migration, deployment or NERDC activation has occurred. The 20-update/22-insert SQL is generated only as a review artifact. Therefore this is not yet a production-ready declaration: the production legacy split still requires an approved write path, and four Civic source title/body anomalies remain explicitly flagged for owner disposition. Revised NERDC P1 remains staged separately; P2 remains on hold.
