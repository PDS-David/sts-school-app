# Primary 1 legacy topic reconciliation plan

**Target integration branch:** `integration/curriculum-release-20261224`  
**Status:** Prepared as a no-write plan; not applied to production.

## Scope and source fingerprints

The five exact source files below contain 42 independently parsed lesson blocks across the affected Primary 1 subject/term buckets.

| Subject | Term | Source file | Source SHA-256 | Parsed blocks | Existing live rows |
|---|---|---|---|---:|---:|
| English Language | 1st | `PRY 1 ENGLISH IST TERM(1).doc` | `59761b3ee5c29a3cb3c0331873117ee0b889e4f3df26375ecb6680e658ddb0a7` | 10 | 2 |
| Basic Science | 1st | `PRY 1 BASIC SCI IST TERM.doc` | `71b8be03cc31d2af62acb9511a95e26ea9cc7a7a72dc35feb83d566be7a19219` | 9 | 2 |
| Cultural & Creative Arts | 1st | `PRY 1 CCA IST TERM.doc` | `a10e6c04693f1a7a9db26634a7c6ebebb22ffc839d006bde4757574b40ddd338` | 5 | 1 |
| Civic Education | 3rd | `PRY 1 Civic 3rd term.doc` | `a88d1973976b206379b0c147e53361993bac360ed6b0af56dd8fd7abd9a455d3` | 10 | 8 |
| Basic Technology | 3rd | `PRY 1 Basci tech. third term.doc` | `7fd9e6b5fa0b85ceb3b8cc2df2bf8e7eff4b7d4beea86132c22d09cce318a351` | 8 | 7 |

The 42 blocks comprise 20 existing rows that can be mapped to their original source lesson plus 22 source blocks that need their own learner-addressable topic row.

## Intended reconciliation

- Preserve the IDs and titles of all 20 existing rows. Update only their source reference and sequence index so each row points to its own source block.
- Insert the remaining 22 blocks as new topics, using the exact source title, source text, subject, term, source filename and source sequence.
- Use temporary sequence indexes before assigning final sequence indexes, avoiding collisions with the existing unique topic-ingestion key.
- Keep the Civic title/body discrepancies visible for owner review. The planner preserves existing Civic titles; it does not silently rename them.
- Keep the revised NERDC package separate and staged. This plan changes only the former-scheme legacy topic records.

The source sequence is not always the same as the printed week number. For example, Basic Science's combined Week 4/5 block is one lesson block; Week 6 and Week 7 are separate lessons. The sequence index follows the source block order, not a fabricated week allocation. Basic Technology's original extracted heading is misspelled `WEEH 10`; the source-hash-guarded resolver normalizes that exact marker to `WEEK 10` before splitting the Generating energy block.

## Safety checks

The fingerprinted source-block builder in `backend/src/db/primary1/legacySourceManifest.ts` is shared by the read-only command-line planner, the pure reconciliation tests and the disposable-PostgreSQL integration test. This prevents the CLI and test suite from using different source parsing logic.

A read-only command-line planner is available at `backend/src/db/primary1/reconcileLegacyTopics.ts`. Run it after the archive audit has produced the fingerprinted extraction JSON, using a read-only database connection:

```bash
cd backend && npx tsx src/db/primary1/reconcileLegacyTopics.ts --extraction-json=/absolute/path/to/primary1-source-extraction.json --out=/absolute/path/to/primary1-legacy-plan.json --emit-sql=/absolute/path/to/primary1-legacy-reconciliation.sql
```

It verifies the original archive hash and five source-document hashes, parses the original Word-derived source text (using the fingerprint-pinned overrides where required), reads the current topic rows, and emits the proposed 20 updates / 22 inserts. It performs SELECT queries only. `--out` writes a local JSON plan and `--emit-sql` writes a guarded SQL migration file for review; neither option executes SQL or changes database rows.

The pure planner in `backend/src/db/primary1/legacyTopicReconciliation.ts`:

- requires the exact source fingerprint and expected parsed block count for each file;
- requires the expected current-row count in each affected subject/term bucket;
- uniquely maps every existing row to one source block;
- refuses to plan an update if an existing topic has a summary, generated assessment, completion, cached lesson, practice set/attempt, concept-performance/remediation record, topic asset, question-bank question, sequence-audit record or NERDC topic link;
- preserves existing topic IDs and titles;
- requires every parsed source block to be accounted for exactly once; and
- expects 20 existing-row updates plus 22 inserts, for 42 resulting rows across these five buckets.

The latest read-only production snapshot still has 220 Primary 1 legacy topic rows across 11 subjects (58 first-term, 80 second-term and 82 third-term). There are currently no Primary 1 NERDC package rows in the production package table; the revised NERDC package remains a repository-side staged artifact. A read-only query of the 20 affected rows found no summaries, generated assessments, topic completions, generated lesson caches, practice sets or attempts, concept-performance/remediation records, topic assets, question-bank questions, sequence-audit rows or NERDC topic links. This is a snapshot, not permission to write.

## What this plan does not do

No production topic rows have been changed. No migration or import has been applied. The planner is not a deployment or activation step.

Before any production change, the plan must be exercised against a disposable PostgreSQL database using the original archive files, the resulting 242-row Primary 1 legacy inventory must be reconciled against the complete source register, and the authenticated student journey must pass against the newly addressable source-backed topics. Production writes, migrations, imports or activation still require separate owner approval.
