# Primary 2 legacy curriculum intake

**Scope:** Primary 2 legacy curriculum only.  
**Original archive:** `BASIC_TWO-20260507T065903Z-3-001.zip`  
**Archive SHA-256:** `cbb5aacb7b4477d2b2eb126ade0a2639f1ad26a92a935bd4658322a56e848b9f`  
**Recorded archive inventory:** 52 ZIP members; SHA-256 and ZIP integrity previously passed in GitHub Actions run [46352792072](https://github.com/PDS-David/sts-school-app/actions/runs/46352792072).

## Evidence baseline

- The Primary 1–6 source hash register contains 49 Primary 2 source-member records, including repeated copies and two explicitly excluded PHE files.
- The 24 December 2026 read-only live crosswalk contains 261 published Primary 2 topic rows across 11 legacy subjects.
- The crosswalk is a historical production snapshot, not a new import plan or evidence that the archive has been fully re-parsed in this workstream.
- The existing importer `backend/src/db/ingestTopics.ts` is the parser of record. This workstream runs it without `--yes`; no database connection or write is permitted.

## Term coverage visible in the existing crosswalk

| Subject | First Term | Second Term | Third Term |
|---|---:|---:|---:|
| Agricultural Science | — | — | 5 |
| Basic Science | 7 | 9 | 9 |
| Basic Technology | 10 | — | 8 |
| Civic Education | 9 | 9 | 8 |
| Computer Studies | 10 | 10 | 8 |
| Cultural & Creative Arts | 7 | 5 | 9 |
| English Language | 10 | 8 | 10 |
| Home Economics | 10 | 9 | — |
| Mathematics | 10 | 10 | 5 |
| Physical & Health Education | 9 | 10 | 9 |
| Social Studies | 10 | 9 | 19 |

A dash means the crosswalk has no published rows for that subject/term bucket; it is not a claim that the school has formally decided the subject is not offered in that term. The source archive and original documents must be checked before classifying a gap.

## Separate NERDC reference curriculum

The revised NERDC Primary 2 source-status register records 11 topic/outcome-verified subject options (125 topics across nine owner-uploaded bundles, plus separately recovered CCA 18 and Social and Citizenship Studies 22 topic sources) and two options without retrieved source binaries (Igbo and optional Arabic). NERDC does not specify school-term allocation. These records must remain separate from the legacy three-term curriculum and may only be staged as read-only student reference material through the existing NERDC preview mechanism. They must not replace or activate the legacy curriculum.

## Acceptance conditions

1. Verify archive SHA-256 and all 52 entries.
2. Run the existing parser against the extracted Primary 2 archive without `--yes`.
3. Reconcile every extracted source file, subject, term, topic count, exact duplicate and exclusion against the hash register and live crosswalk.
4. Review all parser blockers and source anomalies; do not invent missing topics or term assignments.
5. Produce a source-backed P2 reconciliation report and tests.
6. Prepare a P2-only guarded import plan; production import remains prohibited until a separate owner approval follows review of the plan and backup evidence.

**Status:** intake preparation in progress. No production database writes, migrations, curriculum activation or deployment are part of this workstream.
