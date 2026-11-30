# First student release — curriculum coverage and source recovery register

**Snapshot:** 2026-11-30  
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

No production imports, database writes, merges or deployments are authorized by this register.

## Source archive index

| Class | Source location / evidence | Current interpretation |
|---|---|---|
| Primary 1–6 | PR #1085, `docs/curriculum/source-archives/primary/` | Original archives stored. Basic 1, 3 and 4 are split into parts and must be reassembled and hash-checked before extraction. |
| JSS1–2 | PR #1083, `docs/curriculum/sources/` | Original JSS1 and JSS2 ZIPs stored with SHA256SUMS. |
| JSS3 | PR #1084, `docs/jss3/sources/` | Three term ZIPs stored and ZIP integrity checked. One source mismatch: First Term Music is RTF, while an older manifest expects DOCX. |
| SS1 | `docs/ss1/sources/SSS1-original.zip` | Original archive is in repository; prior archive check reported 61 members matching recorded hashes. |
| SS2–SS3 | `docs/ss23/sources/` and `docs/ss23/SOURCE_ARCHIVE_RECOVERY_20261117.md` (verify exact current paths before extraction) | Prior recovery record reports SS2 61 files and SS3 39 files, checksum-verified. |

The source-archive PRs #1083–#1085 and import-preparation PRs #1080–#1082 are independent. Keep extraction outputs on coordinated branches to avoid overlapping writes to `docs/curriculum/incoming/jss1/` and `jss2/`.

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
| JSS1 | PR #1082: 369 import-ready rows reported across 16 source subjects (T1 120, T2 112, T3 137). | Nine Music candidates held due RTF; missing CRS T1/T3, Computer Studies T1/T2, IRS and Music T2/T3; Business Studies T1 source appears to be JSS3; Basic Technology T2 importer exclusion; scheme rows, misfiled English/Literature rows, revision weeks and title/week anomalies require resolution. | Partial; not import-ready |
| JSS2 | PR #1080: 372 import-ready rows reported across 14 subjects (T1 114, T2 133, T3 125). | Eleven Computer Studies T1 candidates held because source is PPTX; corrupt Mathematics T1 duplicate; English T1 only weeks 2–5; week-label anomalies; six subjects absent from current canonical secondary catalogue; source gaps and missing Music source require owner/source review. | Partial; not import-ready |
| JSS3 | PR #1081: 305 import-ready rows reported across 14 subjects; source inventory records 345 entries including held/revision/duplicate candidates. | Third-term material is folded into the existing two-term BECE-prep structure; 40 inventory entries are held/excluded. No separate JSS3 exam-prep material was found in the reviewed archive. First Term Music RTF is the supplied source; preserve it as source-of-record pending conversion and content verification, do not silently substitute a DOCX. | Partial; not import-ready |
| SS1 | PR #1075 read-only audit: 463 candidate rows across seven subjects. | Zero rows cleared for production import. Additional original-archive extraction identified parser/coverage anomalies including Bookkeeping T3 empty-pass and Physics T3 review holds. | Blocked; audit/reconciliation |
| SS2 | Prior raw importer dry-run: 523 rows from 58 files. | Agricultural Science misclassified as CCA by regex precedence; Yoruba files and PPTX unsupported; Further Mathematics source mismatch; duplicated Food & Nutrition term file; Bookkeeping T3 collapsed to one oversized row; scheme-table artifacts and term gaps. | Blocked; extraction/parser repair |
| SS3 | Prior scheme inventory: 384 records; 52 candidate exam-prep rows and 332 held. | Only Terms 1–2 source files were found; no T3 source. Ordinary instructional topics must remain held; importer misclassifies Agricultural Science and Chemistry title. SS3 must expose exam-prep content only. | Blocked; exam-prep only |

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

1. Verify source-archive PRs #1083–#1085 and reassemble/hash-check split Primary archives without merging or deploying.
2. Reconcile each source archive against the corresponding extraction manifests; coordinate JSS1/JSS2 work to avoid branch collisions.
3. Resolve parser defects with focused tests (first: Agricultural Science being matched as Cultural & Creative Arts).
4. Complete SS1/SS2/SS3 extraction evidence and class/subject/term mapping; keep all SS3 instructional material held.
5. Build the Primary 1–6 NERDC grade/subject/topic/outcome denominator first; then map the historical archive crosswalk to it and resolve only genuine NERDC gaps or source-attribution questions.
6. Verify loaders/routes for every required class/subject and correct lesson mode.
7. Run end-to-end student checks for topic retrieval, AI lesson creation, assessments, progression and save behavior.
8. Present unresolved source/content decisions to the owner before import. Obtain explicit approval before production import, merge or deployment.

## Owner intervention register

No new source upload is requested at this point. Owner decisions will be requested only for specific unresolved content/rights/subject questions. In particular, JSS3 First Term Music will use the supplied RTF as the authoritative source candidate; conversion is a derived working copy only, with original RTF retained and provenance recorded. This does not authorize a production import.


## Latest production evidence (30 November 2026)

- [Production student curriculum snapshot](PRODUCTION_STUDENT_CURRICULUM_SNAPSHOT_20261130.md): read-only live DB confirms 1,408 Primary 1–6 topic rows and zero topic rows for JSS1–3 / SS1–3; all Primary rows have source references/files, but none has a cached generated lesson, summary, description, linked assessment or displayed topic asset. The student route is designed to generate validated lessons on demand from source material; no paid production generation call was made.
- [SS2/SS3 source-to-student-delivery gap audit](SS23_SOURCE_TO_STUDENT_DELIVERY_GAP_AUDIT.md): 21 source subject slugs per class versus only seven SS2 instructional and two SS3 exam-preparation packages registered; all packages pending.
- [Primary 1–6 legacy archive audit](PRIMARY1_6_OWNER_DECISIONS_AND_SOURCE_GAPS.md): preserves the old 198-cell crosswalk, 28 empty archive cells and four duplicate-attribution holds as historical evidence only; it is superseded as the NERDC compliance denominator.



## Engineering checkpoint — 30 November 2026

- PR #1087 Agricultural Science subject-inference regression: focused Primary source audit, resolver, backend build and SS23 integrity workflow all passed. In particular, the SS23 integrity job confirms the new Agricultural Science inference regression tests ran and passed. The PR remains draft/open; no merge.
- PR #1088 SS1 Agricultural Science veterinary release gate: after correcting the test to preserve other existing package blockers, Agricultural Science verification and SS1 package integrity passed. The test confirms the package remains blocked by the required independent veterinary sign-off. Its 40 visual assets remain independently withheld pending rendering verification. PR remains draft/open; no merge.
- PR #1086 remains draft/open. Its latest SS23 package integrity and SS1 package integrity jobs are running; JSS3 implementation/assets checks are also running.
- SS2/SS3 live production cross-check remains zero topic rows. The nine repository packages remain pending; see [SS2/SS3 source-to-student-delivery gap audit](SS23_SOURCE_TO_STUDENT_DELIVERY_GAP_AUDIT.md).

