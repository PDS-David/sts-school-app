# 24 December 2026 reconciliation — supersedes stale “not yet authored” rows below

The table later in this file is the original source-intake snapshot. Its “Not yet authored” labels for the following five subjects are now stale: draft packages have since been generated on closed, unmerged Agent 1 branches. They are **not on master and are not student-ready**.

| SS1 subject | Draft package evidence | Branch / PR | Still required before acceptance |
|---|---|---|---|
| Home Management | 38 topic lessons; 172 extracted performance objectives; October 2025 NERDC PDF fingerprint SHA-256 `579103712d31a57a69708b2c8511465e3ae9c40b78ab1693b0a0a92c86277633` | `curriculum/ss1-home-management-completion-20261223`, PR #1258 (closed unmerged) | Complete visual QA, school offering and subject-lead confirmation, practical safety review, assessment/importer validation, package approval and separate student-release approval. |
| Visual Arts | 22 topic lessons; 89 extracted performance objectives; October 2025 NERDC PDF fingerprint SHA-256 `1fa6cfc5603ed0118c71acc8bf516eb0062db6e7c02b8508af9beafa599180c0` | `curriculum/ss1-home-management-completion-20261223`, PR #1260 (closed unmerged) | Full source-page/title review, visual QA, school offering and subject-lead confirmation, practical safety/copyright review, assessment/importer validation, package approval and separate student-release approval. |
| Islamic Studies | 21 topic lessons; 82 performance objectives; October 2025 NERDC PDF fingerprint SHA-256 `eb2594e336bfb41022fd9a015b5f4d18189250d7b28a6917220a0c74b9e9da20` | `curriculum/ss1-islamic-crs-history-completion-20261223`, PR #1261 (closed unmerged) | School offering/learner-option confirmation, source-page/title review, subject-lead and assessment review, package approval and separate student-release approval. |
| Christian Religious Studies | 21 topic lessons; 74 performance objectives; October 2025 NERDC PDF fingerprint SHA-256 `88b5f2524cc2182800760468c84ef42dd45ee1580ad461e0ab93adad32fc1acd` | `curriculum/ss1-islamic-crs-history-completion-20261223`, PR #1261 (closed unmerged) | School offering/learner-option confirmation, source-page/title review, subject-lead and assessment review, package approval and separate student-release approval. |
| Nigerian History | 10 topic lessons; 32 performance objectives; October 2025 NERDC PDF fingerprint SHA-256 `b5cd035e46362f84f29b4234e644dbd11c63d19a51829263d3462ac23ed278b4` | `curriculum/ss1-islamic-crs-history-completion-20261223`, PR #1261 (closed unmerged) | Resolve the source cover-series discrepancy, confirm school offering, source-page/title review, subject-lead and assessment review, package approval and separate student-release approval. |

The five drafts total 112 topic lessons and 449 extracted objectives. NERDC does not assign school terms/weeks in these source documents; no term/week placement has been inferred. The source workflows deliberately did not import these packages, write a database, migrate, deploy or release student content.

Other status corrections:
- Marketing: draft package created (15 source-index rows and 73 mapped objectives); school pathway/subject-lead and package acceptance remain pending.
- Digital Technologies: draft package created (17 source topic pages and 77 mapped objectives); core-subject timetable/resources and full package acceptance remain pending.
- Citizenship and Heritage Studies: draft package created (34 topics and 145 mapped objectives); core-subject timetable/resources and full package acceptance remain pending.
- Six trade options remain separate candidate pathways; they are not interchangeable and the school must select the trade(s) it can deliver. Their source-index row counts are not validated topic/objective totals. Crop Production and Horticulture still lacks an exact official LMIS binary fingerprint in the recorded source work.
- No one-trade selection, elective offering, religious offering, term/week allocation, teacher assignment, subject-lead approval or student release is implied by the draft package work.

---

# SS1 subject disposition and package work queue

**Owner instruction recorded:** 2026-12-23. Agent 1 is to complete curriculum content and must fill missing gaps using online sources, source inspection or an agreed human arrangement. This instruction authorises drafting incoming curriculum packages for the subjects in the owner-uploaded October 2025 NERDC archive. It does **not** decide which optional/elective subjects the school will offer, approve teacher content, assign terms/weeks or authorise production import.

## Disposition of the 14 subjects with no exact package at source intake

| Subject | NERDC field/role | Current package / source-index evidence | Agent 1 package status | School offering decision |
|---|---|---:|---|---|
| Marketing | Business elective | 15 | Draft package created; 73 objectives mapped | Confirm school pathway |
| Home Management | Humanities elective | 17 index rows; topic/objective total unverified | Not yet authored | Confirm school pathway |
| Visual Arts | Humanities elective | 22 index rows; objective total unverified | Not yet authored | Confirm school pathway |
| Islamic Studies | Humanities/religious elective | 28 index rows; objective total unverified | Not yet authored | Confirm relevant learner offering |
| Christian Religious Studies | Humanities/religious elective | 21 index rows; objective total unverified | Not yet authored | Confirm relevant learner offering |
| Nigerian History | Humanities elective; source cover-series discrepancy | 10 index rows; objective total unverified | Not yet authored | Confirm source/title discrepancy and school pathway |
| Crop Production and Horticulture | One of six approved trade options | 21 index rows; objective total unverified | Not yet authored | Keep as an option; school selects trade offered |
| Computer Hardware and GSM Repairs | One of six approved trade options | 14 index rows; objective total unverified | Not yet authored | Keep as an option; school selects trade offered |
| Beauty and Cosmetology | One of six approved trade options | 15 index rows; objective total unverified | Not yet authored | Keep as an option; school selects trade offered |
| Livestock Farming | One of six approved trade options | 10 index rows; objective total unverified | Not yet authored | Keep as an option; school selects trade offered |
| Fashion Design and Garment Making | One of six approved trade options | 13 index rows; objective total unverified | Not yet authored | Keep as an option; school selects trade offered |
| Solar Photovoltaic System Installation and Maintenance | One of six approved trade options | 10 index rows; objective total unverified | Not yet authored | Keep as an option; school selects trade offered |
| Digital Technologies | Core compulsory subject | 17 source topic pages | Draft package created; 77 objectives mapped | Core requirement; school timetable/resources still required |
| Citizenship and Heritage Studies | Core compulsory subject | 34 topics | Draft package created; 145 objectives mapped | Core requirement; school timetable/resources still required |

For unmatched subjects, the figures above are current row counts in `topic-outcome-index.csv`, not validated counts of topics or performance objectives. A row may summarize a thematic unit rather than one objective. Reconcile the original PDF contents and every topic page before publishing topic/objective totals. Exact source filenames, page counts and SHA-256 fingerprints are recorded in `docs/ss1/sources/nerdc-october-2025/manifest.csv`. See `UNMATCHED_SUBJECT_SOURCE_INDEX_RECONCILIATION.md` for the detailed counts and verification rules.

## Decision rules

1. Drafting a package for an official NERDC subject is not the same as making it an active school offering.
2. Digital Technologies and Citizenship and Heritage Studies are included in the five core compulsory SSS subjects in the NERDC-approved subject notice.
3. Students select one trade subject from the six approved trade options; the school must identify which trade(s) it actually offers and has resources/teachers to deliver. Until then, each trade package is a candidate option, not a timetable commitment.
4. Humanities and Business electives remain available for school/student pathway decisions; no learner's religious identity or personal belief is inferred by this register.
5. Nigerian History's cover-series label conflict remains visible and must be checked against the official source.
6. No term/week assignment is invented where the NERDC PDF gives topic order only.
7. All packages remain incoming drafts until subject-lead review, source-page/objective verification, assessment review and school approval.
8. No package is imported to production under this work item.

## Next Agent 1 sequence

1. Reconcile the PDF contents and topic pages for Home Management, Visual Arts, Islamic Studies, Christian Religious Studies and Nigerian History; do not use index-row counts as topic/objective totals.
2. Complete the six trade options as separate candidate packages, preserving the one-trade selection rule.
3. Reconcile all existing SS1 subject matches against the legacy package evidence and blockers; do not overwrite legacy evidence.
4. Extend the same objective-register and validation approach to SS2/SS3 and Primary/JSS levels as the handed-down source packs become available.
