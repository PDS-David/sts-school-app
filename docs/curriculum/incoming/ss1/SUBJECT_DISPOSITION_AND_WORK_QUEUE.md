# SS1 subject disposition and package work queue

**Owner instruction recorded:** 2026-12-23. Agent 1 is to complete curriculum content and must fill missing gaps using online sources, source inspection or an agreed human arrangement. This instruction authorises drafting incoming curriculum packages for the subjects in the owner-uploaded October 2025 NERDC archive. It does **not** decide which optional/elective subjects the school will offer, approve teacher content, assign terms/weeks or authorise production import.

## Disposition of the 14 subjects with no exact package at source intake

| Subject | NERDC field/role | Current package / source-index evidence | Agent 1 package status | School offering decision |
|---|---|---:|---|---|
| Marketing | Business elective | 15 | Draft package created; 73 objectives mapped | Confirm school pathway |
| Home Management | Humanities elective | 38 topics; 172 objectives; 60-page source fingerprint verified | Draft package generated; PR #1258 | Confirm school pathway, subject lead and practical delivery |
| Visual Arts | Humanities elective | 22 topics; 89 objectives; 39-page source fingerprint verified | Draft package generated; PR #1262 | Confirm school pathway, subject lead and practical safety |
| Islamic Studies | Humanities/religious elective | 21 topics; 82 objectives; 34-page source fingerprint verified | Draft package generated; PR #1261 | Confirm relevant learner offering and subject lead |
| Christian Religious Studies | Humanities/religious elective | 21 topics; 74 objectives; 34-page source fingerprint verified | Draft package generated; PR #1261 | Confirm relevant learner offering and subject lead |
| Nigerian History | Humanities elective; source cover-series discrepancy | 10 topics; 32 objectives; 22-page source fingerprint verified | Draft package generated; PR #1261 | Confirm source/title discrepancy and school pathway |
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

## Trade-option source recovery — Crop Production and Horticulture

**Current evidence:** the October 2025 NERDC source manifest records `NERDC-CROP PRODUCTION-SS1-curriculum.pdf` as a 34-page SSS 1 curriculum, 1,346,142 bytes, SHA-256 `fcee5b325394d0f9d65d929188138349b533de627693d024b46afd286e8886d9`. The topic/outcome index contains 22 topic entries (printed pages 1–22; physical PDF pages 12–33). The official NERDC subject-offering notice confirms that Horticulture and Crop Production is one of six trade options and that each learner chooses one trade subject.

**Not yet source-verified:** the exact downloadable NERDC LMIS PDF URL/file locator and the PDF bytes are not present in the repository branch. The index metadata and a third-party copy are not substitutes for verifying the official PDF fingerprint. No package has been generated from the third-party copy, and no term/week allocation has been inferred.

**Next action:** recover the exact official NERDC LMIS file locator, download the source, verify the recorded byte count/SHA-256/page count, render and inspect the source pages, then generate the topic/objective registers and lesson package. If the official file cannot be recovered, keep this item blocked rather than manufacture source-backed content.

## Next Agent 1 sequence

1. Complete the six trade options as separate candidate packages, starting with Crop Production and Horticulture; preserve the one-trade selection rule and do not infer the school's chosen trade.
2. Reconcile all existing SS1 subject matches against the legacy package evidence and blockers; do not overwrite legacy evidence.
3. Extend the objective-register and validation approach to SS2/SS3 and Primary/JSS levels as the handed-down source packs become available.
