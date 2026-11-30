# First student release — curriculum coverage and source recovery register

**Snapshot:** 2026-11-30 (refreshed after the non-conflicting PR merge sweep)  
**Release scope:** Primary 1–6, JSS 1–3 and SS1–3; every applicable subject and all three school terms. SS3 is exam-preparation only. Primary 6 and JSS3 require their exam-preparation coverage in addition to normal curriculum where applicable.

This is a reconciliation register, not an import approval. Counts below are evidence from existing audits/packages and must not be interpreted as production-ready topic counts.

## Release gates

A class/subject/term is not complete merely because a source ZIP or topic count exists. It must have:
1. identifiable, hash-verified source material and provenance;
2. an approved subject mapping and correct term/class placement;
3. clean extraction with duplicates, scheme-only rows, revision weeks and unsupported formats resolved;
4. student-facing retrieval and correct lesson mode;
5. successful AI lesson generation and assessment generation; and
6. student access/progression/save verification.

The owner has directed that non-conflicting PRs be merged whenever safe. A GitHub merge is not authorization for a production curriculum import, database write or deployment; none of those production actions is authorized by this register.

## Source archive index

| Class | Source location / evidence | Current interpretation |
|---|---|---|
| Primary 1–6 | PR #1085, `docs/curriculum/source-archives/primary/` | All six archive hashes and ZIP structures passed automated verification in workflow run `46352792072`; split Basic 1, 3 and 4 archives were reassembled in temporary storage, not committed. |
| JSS1–2 | PR #1083, `docs/curriculum/sources/` | JSS1 and JSS2 archive hashes and ZIP structures passed automated verification in run `46352792072`; member counts 17 and 46. |
| JSS3 | PR #1084, `docs/jss3/sources/` | All three term archive hashes and ZIP structures reverified in run `46352792072`; member counts 14, 14 and 11. The First Term Music RTF/DOCX discrepancy remains documented. |
| SS1 | `docs/ss1/sources/SSS1-original.zip` | Archive hash and ZIP structure reverified in run `46352792072`; 61 members, with the earlier 61/61 member-level hash audit retained. |
| SS2–SS3 | `docs/ss23/SOURCE_ARCHIVE_RECOVERY_20261117.md` (archives retained in ChatGPT Library, not Git) | Recovery report records verified SHA-256 and ZIP integrity for SS2 (61 members) and SS3 (39 members); four version conflicts remain quarantined. |

The archive and import-preparation PRs are now merged. Their files are preserved in `master`; do not treat a merge as an import approval. Any regenerated extraction must be compared with the committed inventory and source hashes before it replaces an existing artifact.

## SS2/SS3 source registry versus delivery-loader support

The committed SS2/SS3 source registry contains 100 source members (61 SS2 and 39 SS3) mapped across 21 distinct subject slugs. The current `backend/src/db/ss23/loader.ts` registers only seven SS2 instructional subjects (Agricultural Science, Biology, Chemistry, Civic Education, Government, Mathematics and Physics) and two SS3 exam-preparation subjects (Agricultural Science and Biology). The current package directory likewise contains only those seven root packages and two SS3 packages.

This is a confirmed implementation-coverage gap: the presence of source files or a subject in the canonical catalogue does not make it available through the SS2/SS3 student package loader. Each additional subject requires a validated package, explicit registration, delivery-mode enforcement and student-delivery tests. Do not widen the registry alone to make empty or unverified subjects appear complete.

## Class-level status

| Class | Existing evidence | Known blockers / gaps | Status |
|---|---|---|---|
| Primary 1 | Production topic rows exist; a historical 198-cell crosswalk records the old school archive. | The old 11-subject assumption is superseded. Rebuild the denominator from the latest applicable NERDC Primary 1 package and approved subject options; map legacy material by actual content. Historical blank cells/duplicate holds are not NERDC gaps by themselves. | Partial; NERDC mapping required |
| Primary 2 | Production topic rows exist. | Rebuild the denominator from the latest applicable NERDC Primary 2 package and approved subject options; map legacy material by actual content. Historical blank cells/duplicate holds are not NERDC gaps by themselves. | Partial; NERDC mapping required |
| Primary 3 | Production topic rows exist. | Rebuild the denominator from the latest applicable NERDC Primary 3 package and approved subject options; map legacy material by actual content. Historical blank cells/duplicate holds are not NERDC gaps by themselves. | Partial; NERDC mapping required |
| Primary 4 | Production topic rows exist; separate P4 curriculum tests/workflows exist. | Rebuild the denominator from the applicable NERDC Primary 4 package and approved subject options; verify edition/cohort applicability and map legacy material by actual content. Historical 11-subject counts are not the compliance denominator. | Partial; NERDC mapping required |
| Primary 5 | Production topic rows exist. | Rebuild the denominator from the latest applicable NERDC Primary 5 package and approved subject options; map legacy material by actual content. Historical blank cells/duplicate holds are not NERDC gaps by themselves. | Partial; NERDC mapping required |
| Primary 6 | Production topic rows exist. | Rebuild the denominator from the latest applicable NERDC Primary 6 package and approved subject options; map legacy material by actual content and include required exam-preparation aspects. Historical blank cells/duplicate holds are not NERDC gaps by themselves. | Partial; NERDC mapping required |
| JSS1 | PR #1082: 369 legacy import-preparation rows across 16 source subjects (T1 120, T2 112, T3 137). | In 2026/27 JSS1 is a revised-NERDC cohort. The ZIP package is legacy, not the current revised subject structure. Selected official revised JSS1 documents have been found for English Studies, Physical & Health Education (18 topics), CRS (16 topics) and Social & Citizenship Studies; remaining subjects, full per-topic objectives and source hashes are missing. Legacy extraction anomalies still require resolution before any historical use. | Blocked; revised NERDC sources required |
| JSS2 | PR #1080: 372 legacy import-preparation rows across 14 subjects (T1 114, T2 133, T3 125). | In 2026/27 JSS2 follows the revised JSS1 cohort. The legacy ZIP package is not current revised curriculum. Official revised JSS2 English Studies and Nigerian History leads are found; the remaining required/optional subjects and full outcomes are missing. | Blocked; revised NERDC sources required |
| JSS3 | PR #1081: 305 legacy candidate rows across 14 subjects; source inventory records 345 entries including held/revision/duplicate candidates. | JSS3 remains the legacy cohort in 2026/27. Third-term material is folded into the existing two-term BECE-prep structure; 40 inventory entries are held/excluded. No separate JSS3 exam-prep source was found. First Term Music RTF is preserved as the source-of-record; gated conversion is merged but remains disabled pending independent sign-off. | Partial; legacy content review and BECE prep missing |
| SS1 | PR #1075 read-only audit: 463 legacy candidate rows across seven subjects. | In 2026/27 SS1 is a revised-NERDC cohort. The legacy ZIP package is not current revised curriculum. Official revised SS1 English Language, Biology and Digital Technologies leads are found; the remaining required/optional field subjects and full outcomes are missing. | Blocked; revised NERDC sources required |
| SS2 | Prior raw importer dry-run: 523 legacy rows from 58 files. | In 2026/27 SS2 follows the revised SS1 cohort. The legacy package is not current revised curriculum. Only selected revised SS2 document leads are found; the 8–9-subject learner pathways and remaining subject packages are incomplete. | Blocked; revised NERDC sources required |
| SS3 | Prior scheme inventory: 384 records; 52 candidate exam-prep rows and 332 held. | SS3 remains the legacy cohort and app delivery is exam-preparation only. Only Agricultural Science and Biology currently have candidate packages; no T3 source and 19 subject slugs remain unrepresented. | Blocked; exam-prep subject coverage incomplete |

## Known production topic-table baseline

A prior read-only production query found topic rows only for Primary 1–6:

| Class | Topic rows | Subjects represented | Terms represented |
|---|---:|---:|---:|
| Primary 1 | 220 | 11 | 3 |
| Primary 2 | 261 | 11 | 3 |
| Primary 3 | 226 | 10 | 3 |
| Primary 4 | 248 | 11 | 3 |
| Primary 5 | 214 | 10 | 3 |
| Primary 6 | 239 | 10 | 3 |
| **Total** | **1,408** | — | — |

No secondary topic rows appeared in that query. Migration 0024 added/verified the canonical subject catalogue (24 secondary and 12 primary subjects) but did not import secondary topics. Earlier JSS1/JSS2 counts from separate package storage must not be represented as production topic rows.

## Import-preparation PRs — do not confuse with production approval

- JSS1: [#1082](https://github.com/PDS-David/sts-school-app/pull/1082)
- JSS2: [#1080](https://github.com/PDS-David/sts-school-app/pull/1080)
- JSS3: [#1081](https://github.com/PDS-David/sts-school-app/pull/1081)
- SS1 read-only audit: [#1075](https://github.com/PDS-David/sts-school-app/pull/1075)
- JSS3 Music RTF reconciliation: [#1073](https://github.com/PDS-David/sts-school-app/pull/1073); any route activation work in #1074 remains owner-gated.

These PRs contain source preparation, audits or proposed code. Their existence does not approve their data for production.

## Immediate work sequence

1. Retrieve and hash-verify the 83 currently missing Primary 1–6 NERDC class/subject-option source slots; preserve the four partial official source leads and complete their objectives/term mapping.
2. Obtain the revised NERDC JSS1/JSS2 and SS1/SS2 packages for the 2026/27 cohorts; do not import the legacy ZIP extractions as current student curriculum.
3. Reconcile the JSS3 legacy archive, resolve held items (including Music RTF sign-off), and add the required BECE-preparation coverage.
4. Complete SS3 exam-preparation coverage for all applicable exam subjects; keep ordinary instructional content hidden.
5. Complete SS2/SS3 subject packages and explicit loader registration; do not expose empty/unverified packages.
6. After all class/subject/term sources and mappings pass, prepare a single auditable import, obtain explicit production-import approval, then run end-to-end student checks for topic retrieval, AI lessons, assessments, progression and save behavior.
7. Deploy only after the owner explicitly approves deployment and the student-release coverage gate passes.

## Owner intervention register

No new source upload is requested at this point. Owner decisions will be requested only for specific unresolved content/rights/subject questions. In particular, JSS3 First Term Music will use the supplied RTF as the authoritative source candidate; conversion is a derived working copy only, with original RTF retained and provenance recorded. This does not authorize a production import.


## Latest production evidence (30 November 2026)

- [Production student curriculum snapshot](PRODUCTION_STUDENT_CURRICULUM_SNAPSHOT_20261130.md): read-only live DB confirms 1,408 Primary 1–6 topic rows and zero topic rows for JSS1–3 / SS1–3; all Primary rows have source references/files, but none has a cached generated lesson, summary, description, linked assessment or displayed topic asset. The student route is designed to generate validated lessons on demand from source material; no paid production generation call was made.
- [SS2/SS3 source-to-student-delivery gap audit](SS23_SOURCE_TO_STUDENT_DELIVERY_GAP_AUDIT.md): 21 source subject slugs per class versus only seven SS2 instructional and two SS3 exam-preparation packages registered; all packages pending.
- [Primary 1–6 legacy archive audit](PRIMARY1_6_OWNER_DECISIONS_AND_SOURCE_GAPS.md): preserves the old 198-cell crosswalk, 28 empty archive cells and four duplicate-attribution holds as historical evidence only; it is superseded as the NERDC compliance denominator.




## Current verified status after the 30 November 2026 merge sweep

- **All non-conflicting PRs reviewed in the merge sweep were merged; no open PRs remained after the sweep.** Source, audit, gate and curriculum-register PRs are committed to `master`. PR #1089 and the superseded first attempt at the Primary gap matrix were closed as duplicate/replaced branches.
- **Archive-byte integrity:** 12 committed Primary/JSS/SS1 source ZIPs passed SHA-256 and ZIP-structure checks in workflow run `46352792072`; the three split Primary ZIPs were reassembled in temporary storage. The SS2/SS3 Library archives were separately verified in the 2026-11-17 recovery report. This verifies source bytes only, not curriculum correctness or import approval.\n- **Primary NERDC source status:** the official subject offering register has 87 class/subject-option rows. Four have partial official source evidence (P1 CCA: 16 topics; P4 English Studies: 19 topics; P4 Basic Digital Literacy: 23 TOC entries; P4 CRS: 11 topics with grouped outcomes). The remaining **83 rows are SOURCE_NOT_RETRIEVED**. All four retrieved source leads still have binary SHA-256 NOT_RETRIEVED; full objectives and term allocation are not complete.
- **Production remains unchanged:** the last read-only snapshot records 1,408 Primary 1–6 topics and zero JSS1–3 / SS1–3 topics. GitHub source/validation merges did not create production records.
- **Secondary cohort rule:** for 2026/27, revised NERDC applies to JSS1/JSS2 and SS1/SS2 cohorts; JSS3/SS3 remain legacy cohorts. The project owner separately requires revised NERDC subject/topic coverage for all Primary 1–6. See `NERDC_SECONDARY_SOURCE_DISCOVERY.md` and `primary1-6/NERDC_PRIMARY1_6_SOURCE_STATUS.csv`.
- **Secondary official document leads:** JSS1 English Studies, PHE, CRS and Social & Citizenship Studies; JSS2 English Studies and Nigerian History; SS1 English Language, Biology and Digital Technologies; SS2 Visual Arts. These are partial source leads, not complete class/subject packages.
- **JSS1 structured NERDC topic registers:** Physical & Health Education has 18 TOC topics and Christian Religious Studies has 16 TOC topics; both have overview-outcome summaries, but binary SHA-256 values are now recorded for both documents; full per-topic performance objectives and term allocation remain pending.
- **Secondary TOC and outcome transcription:** eight additional official PDF TOCs have been transcribed: JSS1 English Studies (17), JSS1 Social and Citizenship Studies (29), JSS2 English Studies (19), JSS2 Nigerian History (7), SS1 English Language (40), SS1 Biology (20), SS1 Digital Technologies (17), and SS2 Visual Arts (22). With JSS1 PHE and CRS, 205 topics are indexed across ten official secondary documents. Seven of the eight new registers now contain extracted topic/theme-level learning outcomes (149 topic rows); SS2 Visual Arts remains TOC-only. Full performance objectives and detailed content still need extraction, so these are not yet lesson-ready.
- **No production import, database write or deployment has been performed.** The Render `sts-school-app` service was listed with automatic deploy disabled; repository merges do not publish a new app build.

## Engineering checkpoint — 30 November 2026 (post-merge)

- **Merged code/data-quality fixes:** #1087 Agricultural Science subject-classification fix; #1088 SS1 veterinary release gate; #1073 JSS3 Music RTF reconciliation audit; #1074 gated RTF conversion route (still disabled by ownerApproved=false).
- **Merged source and preparation evidence:** #1080 JSS2, #1081 JSS3, #1082 JSS1 import-preparation packages; #1083 JSS1/JSS2 archives; #1084 JSS3 archives; #1085 Primary 1–6 archives; #1075 SS1 read-only audit. None of these merges is a production import.
- **Merged curriculum authority and registers:** #1086 first-release coverage register; #1090 Primary NERDC alignment/source discovery; #1092 official secondary NERDC subject offerings; #1093 refreshed production snapshot; #1094 Primary 4 English Studies 19-topic register; #1095 2026/27 cohort transition; #1097 Primary legacy-to-NERDC gap matrix; #1098 Primary 1 CCA 16-topic register; #1099 87-row Primary source-status matrix; #1100 refreshed this first-release register.
- **Source integrity and secondary NERDC work:** #1102 automated SHA-256/ZIP integrity checks for 12 stored source archives; #1105 adds 14 official NERDC PDF fingerprints, searchable text extraction artifacts, eight new TOC registers plus JSS1 PHE/CRS registers (205 indexed topics across ten secondary PDFs), and repeatable CI checks. Learning outcomes and per-topic performance objectives remain pending where explicitly marked. #1105 remains open pending final CI.
- **Merged JSS1 parser correction:** #1091 fixes five audited source-extraction defects; 22 combined Primary audit tests passed, along with backend build and associated SS1/SS23/JSS3/formal-exam workflow groups.
- **Open PRs:** #1105 is in validation; no production import has been authorized. The student-release requirement is not met: 83 of 87 Primary NERDC subject-option source rows remain missing, and the production database has zero secondary topic rows.
- **Deployment status:** no deployment was initiated. The Render web service was listed with autoDeploy=no; a repository merge does not make the student app live.
