# SS1 subject disposition and package work queue

**Owner instruction recorded:** 2026-12-23. Agent 1 is to complete curriculum content and fill missing gaps using online sources, source inspection or an agreed human arrangement. This authorises drafting incoming packages for subjects in the owner-uploaded October 2025 NERDC archive. It does **not** decide which optional/elective subjects the school will offer, approve teacher content, assign terms/weeks or authorise production import.

## SS1 authored package inventory

| Subject | Topics | Source objective rows | Evidence/completion register | Assessment resource | Current status |
|---|---:|---:|---:|---|---|
| Biology | 20 | Not yet enumerated at objective level | 20 topic-level records | 20 topic practice prompts | Topic package exists; full source-objective extraction and rendered-page review remain open |
| Citizenship and Heritage Studies | 34 | 145 | 145 objective rows | 145 objective-led prompts | Incoming draft; approval pending |
| Commerce | 27 | 143 | 143 objective rows | 143 objective-led prompts | Incoming draft; legacy alias reconciliation and approval pending |
| Digital Technologies | 17 | 77 | 77 objective rows | 77 objective-led prompts | Incoming draft; approval pending |
| Economics | 15 | 63 | 63 objective rows | 63 objective-led prompts | Incoming draft; approval pending |
| Financial Accounting | 17 | 87 | 87 objective rows | 87 objective-led prompts | Incoming draft; legacy alias reconciliation and approval pending |
| Food and Nutrition | 7 | 33 | 33 objective rows | 33 objective-led prompts | Incoming draft; approval pending |
| Marketing | 15 | 73 | 73 objective rows | 73 objective-led prompts | Incoming draft; approval pending |
| Home Management | 38 | 172 | 172 objective rows | 38 topic prompts | Incoming draft; official PDF fingerprint/build passed; sample rendered pages checked; full visual QA and approval pending |
| Visual Arts | 22 | 89 | 89 objective rows | 22 topic prompts | Incoming draft; official PDF fingerprint/build passed; sample rendered pages checked; full visual QA and approval pending |
| Islamic Studies | 21 | 82 | 82 objective rows | Objective-led bank | Incoming draft; source workflow passed; religious-content and subject-lead review pending |
| Christian Religious Studies | 21 | 74 | 74 objective rows | Objective-led bank | Incoming draft; source workflow passed; religious-content and subject-lead review pending |
| Nigerian History | 10 | 32 | 32 objective rows | Objective-led bank | Incoming draft; source workflow passed; source cover-series discrepancy and subject-lead review pending |

**Coverage totals:** 13 SS1 packages; 1,070 objective-level evidence records across 12 packages, plus 20 Biology topic-level evidence records. The seven packages added from the October 2025 source intake carry 621 objective-led practice prompts. Home Management and Visual Arts have 60 topic prompts; Biology has 20 topic-level prompts. Prompt banks are practice resources, not approved examination papers; model answers and mark allocations remain subject to subject-lead verification.

## Six approved trade options — not yet authored

NERDC's approved trade options include one trade subject per learner. The school must confirm which trade(s) it actually offers and can staff/equip. The source manifest has the following official source fingerprints and page counts, but topic/objective totals have not yet been verified from the full rendered PDFs:

| Trade option | PDF pages | Source SHA-256 | Package status |
|---|---:|---|---|
| Crop Production and Horticulture | 34 | `fcee5b325394d0f9d65d929188138349b533de627693d024b46afd286e8886d9` | Source fingerprint known; content extraction and package not yet complete |
| Computer Hardware and GSM Repairs | 30 | `e8395e5b0a2b02459d4fab79653de4e5dd64c83788d3914c7873c32303d97f35` | Source fingerprint known; content extraction and package not yet complete |
| Beauty and Cosmetology | 28 | `bbc8809c0237408b04a32403edfde8ef5f4ffe6eab77c3eb0595edd04c163609` | Source fingerprint known; content extraction and package not yet complete |
| Livestock Farming | 22 | `67fb068090d802ce31b9e707dda8ce23529d535c5893916456bc56728d209c8b` | Source fingerprint known; content extraction and package not yet complete |
| Fashion Design and Garment Making | 26 | `f299a24f697abfdc42fa924ed35c5c61386569f808d17fbe2176585208e9b5dd` | Source fingerprint known; content extraction and package not yet complete |
| Solar Photovoltaic System Installation and Maintenance | 23 | `d92064e7d5c64bb1f7bae0a8ada62f4bb8b830334f33f78374f74d0a44406a47` | Source fingerprint known; content extraction and package not yet complete |

The SSS1 trade catalogue/source route was not accessible during this work window. Do not substitute JSS trade curriculum PDFs or third-party schemes for the official SSS1 source. Continue when the official SSS1 PDFs can be retrieved or supplied.

## Source and alignment rules

1. Source-index row counts are locator records, not automatically topic or performance-objective totals. Verified totals above come from the subject package registers and full-PDF extraction records.
2. Exact filenames, page counts and fingerprints are in `docs/ss1/sources/nerdc-october-2025/manifest.csv` and each package's README/VALIDATION record.
3. No term/week assignment is invented where the NERDC PDF gives topic order only.
4. Economics and Food and Nutrition now have stable objective IDs in their objective registers so evidence rows can reconcile one-to-one.
5. Biology's current register records topic-level outcomes and focal competencies rather than a complete enumerated objective list. Its evidence register is therefore explicitly topic-level.
6. Nigerian History's source cover-series label discrepancy remains visible and must be checked against the full official PDF.
7. Home Management and Visual Arts source PDFs were downloaded and fingerprint-verified in workflow run #51253631848. The artifact includes both PDFs and page-ordered text. Rendered-page QA currently covers sample pages only, not the full PDFs.
8. No package is treated as approved for student delivery merely because its content or tests are complete.

## Decision and approval rules

1. Drafting an official NERDC subject package is not the same as activating it as a school offering.
2. Digital Technologies and Citizenship and Heritage Studies are core compulsory subjects.
3. Students select one trade subject from the six approved options; the school must identify which trade(s) it offers and has resources/teachers to deliver. Candidate packages do not make all six school offerings.
4. Humanities and Business electives remain subject to school/student pathway decisions; no learner's religious identity or personal belief is inferred.
5. Religious content must use school-approved texts/translations and must not require learners to disclose personal beliefs.
6. Practical subjects require school safety review, age-appropriate equipment and teacher supervision.
7. All incoming packages remain drafts until source-page/objective verification, subject-lead review, assessment review, safety/rights review where applicable, and school approval.
8. No production import, database write, migration, deployment or student-facing release has occurred under this work item.

## Next Agent 1 sequence

1. Complete full rendered-page verification and subject-lead review for the authored SS1 packages; reconcile Biology's objective-level source text.
2. Retrieve the official SSS1 PDFs for the six trade options, verify fingerprints and page counts, extract every topic and objective, then author six separate candidate packages with practical safety gates.
3. Reconcile existing SS1 subject matches against legacy package evidence and blockers without overwriting legacy evidence.
4. Reconcile JSS2 source/importer branch #1235 with the recovered content branch #1253 without importing unrelated branch changes.
5. Extend objective-level registers, assessment banks and evidence coverage to remaining SS2/SS3 and Primary/JSS subjects using available official sources.
