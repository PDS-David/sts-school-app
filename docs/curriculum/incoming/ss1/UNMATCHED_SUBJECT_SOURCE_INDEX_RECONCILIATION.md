# SS1 unmatched-subject source-index reconciliation (2026-12-23)

**Purpose.** Reconcile unmatched subjects against the October 2025 NERDC source manifest, topic/outcome index and official PDF page content. Index row counts are kept separate from verified topic and performance-objective counts. This record does not approve optional school offerings or production import.

## Verified source inventory

The manifest records 30 October 2025 NERDC PDFs (1,033 pages in total) and the topic/outcome index contains 481 rows overall. The index rows below are locator/index records, not necessarily topic or performance-objective totals.

| Subject | Manifest PDF pages | Topic/outcome-index rows | Verified PDF topics | Verified performance-objective locators | PDF SHA-256 |
|---|---:|---:|---:|---:|---|
| Home Management | 60 | 17 | **38** | **172** | `579103712d31a57a69708b2c8511465e3ae9c40b78ab1693b0a0a92c86277633` |
| Visual Arts | 39 | 22 | Not yet verified | Not yet verified | `1fa6cfc5603ed0118c71acc8bf516eb0062db6e7c02b8508af9beafa599180c0` |
| Islamic Studies | 34 | 28 | Not yet verified | Not yet verified | `eb2594e336bfb41022fd9a015b5f4d18189250d7b28a6917220a0c74b9e9da20` |
| Christian Religious Studies (CRS) | 34 | 21 | Not yet verified | Not yet verified | `88b5f2524cc2182800760468c84ef42dd45ee1580ad461e0ab93adad32fc1acd` |
| Nigerian History | 22 | 10 | Not yet verified | Not yet verified | `b5cd035e46362f84f29b4234e644dbd11c63d19a51829263d3462ac23ed278b4` |
| Crop Production and Horticulture | 34 | 21 | Not yet verified | Not yet verified | `fcee5b325394d0f9d65d929188138349b533de627693d024b46afd286e8886d9` |
| Computer Hardware and GSM Repairs | 30 | 14 | Not yet verified | Not yet verified | `e8395e5b0a2b02459d4fab79653de4e5dd64c83788d3914c7873c32303d97f35` |
| Beauty and Cosmetology | 28 | 15 | Not yet verified | Not yet verified | `bbc8809c0237408b04a32403edfde8ef5f4ffe6eab77c3eb0595edd04c163609` |
| Livestock Farming | 22 | 10 | Not yet verified | Not yet verified | `67fb068090d802ce31b9e707dda8ce23529d535c5893916456bc56728d209c8b` |
| Fashion Design and Garment Making | 26 | 13 | Not yet verified | Not yet verified | `f299a24f697abfdc42fa924ed35c5c61386569f808d17fbe2176585208e9b5dd` |
| Solar Photovoltaic System Installation and Maintenance | 23 | 10 | Not yet verified | Not yet verified | `d92064e7d5c64bb1f7bae0a8ada62f4bb8b830334f33f78374f74d0a44406a47` |

## Corrections and cautions

1. The earlier work queue described Home Management as 45 topics. That was not a verified topic count. The official 60-page PDF's contents and topic pages establish **38 topics** across printed pages 1–46 (physical PDF pages 14–59). The source has **172 numbered performance objectives**. The 17 topic/outcome-index rows are index records and must not be used as the topic or objective total.
2. The index is a locator/reconciliation aid. A row can contain one broad outcome phrase for a thematic group; it does not necessarily enumerate all page-level performance objectives. Home Management now has one stable locator row per numbered source objective, with printed and physical page ranges. The wording is not reproduced in the register.
3. The PDF page counts and SHA-256 fingerprints identify the source artefacts. The PDF is not committed to the repository. A dedicated GitHub Actions workflow downloaded the official NERDC PDF, verified its exact byte size and SHA-256, checked its 60-page count and extracted page-ordered text. The source-review artifact contains the PDF and extraction for seven days.
4. Text extraction does not preserve all diagrams, colour, page geometry or table relationships. Rendered-page inspection remains required before final lesson approval.
5. Do not use third-party scheme-of-work tables as a substitute for the October 2025 NERDC topic-page source. Term/week allocations remain unapproved unless supported by the school timetable.
6. Nigerian History is labelled `NEW REVISED BASIC EDUCATION CURRICULUM` on its cover despite the SSS 1 title. Preserve this discrepancy; do not silently reclassify the source.
7. The six trade subjects remain candidate packages. NERDC's approved SSS offering requires each learner to take one trade subject; the school must decide which trade(s) it actually offers. Drafting candidate content does not make all six school offerings.

## Next source-verification actions

- Home Management: source reconciliation complete (38 topics, 172 objective locators, 38 draft lessons); school offering, term/week allocation, visual QA and subject-lead approval remain open.
- Reconcile the PDF contents and every topic page for Visual Arts, Islamic Studies and CRS before authoring those packages.
- Verify Nigerian History's official source title/series discrepancy against its full source PDF.
- Complete the six trade options as separate candidate packages, preserving the one-trade selection rule.
- Preserve source ambiguity in decision records; obtain subject-lead input for religious, historical, technical and safety-sensitive interpretations.
- Keep every package pending until source fidelity, assessment, safety/rights, subject-lead and school approval gates pass.

## Evidence locations

- Source manifest: `docs/ss1/sources/nerdc-october-2025/manifest.csv`
- Topic/outcome index: `docs/ss1/sources/nerdc-october-2025/topic-outcome-index.csv`
- Home Management package: `docs/curriculum/incoming/ss1/student_packages/home-management-nerdc-2025/`
- Home Management source extraction workflow run: https://github.com/PDS-David/sts-school-app/actions/runs/51239472336
- Source-intake PR: https://github.com/PDS-David/sts-school-app/pull/1243

## Official NERDC online source locator

The official NERDC SSS1 Humanities catalogue is `https://lmis.nerdcportals.com.ng/s1_humanities`. The Home Management viewer resolves to `https://lmis.nerdcportals.com.ng/viewer/sss_1/27`, with underlying PDF `https://lmis.nerdcportals.com.ng/sss_1/necurrdc/27.pdf`.

The direct PDF was successfully downloaded by the dedicated GitHub Actions workflow and verified against the source manifest. The web viewer shell itself does not expose page text to the browser inspection interface; the verified workflow artifact is therefore the source-extraction evidence used for page-level reconciliation.
