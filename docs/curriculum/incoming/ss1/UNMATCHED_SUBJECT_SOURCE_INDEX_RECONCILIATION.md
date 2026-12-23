# SS1 unmatched-subject source reconciliation (2026-12-23)

**Purpose.** Reconcile unmatched subjects against the October 2025 NERDC source manifest, topic/outcome index and official PDF content. Index row counts are kept separate from verified topic and performance-objective counts. This record does not approve optional school offerings or production import.

## Verified source inventory

The manifest records 30 October 2025 NERDC PDFs (1,033 pages total) and the topic/outcome index contains 481 rows overall. Index rows are locator records, not necessarily topic or objective totals.

| Subject | PDF pages | Index rows | Verified topics | Performance-objective locators | PDF SHA-256 |
|---|---:|---:|---:|---:|---|
| Home Management | 60 | 17 | **38** | **172** | `579103712d31a57a69708b2c8511465e3ae9c40b78ab1693b0a0a92c86277633` |
| Visual Arts | 39 | 22 | **22** | **89** | `1fa6cfc5603ed0118c71acc8bf516eb0062db6e7c02b8508af9beafa599180c0` |
| Islamic Studies | 34 | 28 | **21** | **82** | `eb2594e336bfb41022fd9a015b5f4d18189250d7b28a6917220a0c74b9e9da20` |
| Christian Religious Studies | 34 | 21 | **21** | **74** | `88b5f2524cc2182800760468c84ef42dd45ee1580ad461e0ab93adad32fc1acd` |
| Nigerian History | 22 | 10 | **10** | **32** | `b5cd035e46362f84f29b4234e644dbd11c63d19a51829263d3462ac23ed278b4` |
| Crop Production and Horticulture | 34 | 21 | Not yet verified | Not yet verified | `fcee5b325394d0f9d65d929188138349b533de627693d024b46afd286e8886d9` |
| Computer Hardware and GSM Repairs | 30 | 14 | Not yet verified | Not yet verified | `e8395e5b0a2b02459d4fab79653de4e5dd64c83788d3914c7873c32303d97f35` |
| Beauty and Cosmetology | 28 | 15 | Not yet verified | Not yet verified | `bbc8809c0237408b04a32403edfde8ef5f4ffe6eab77c3eb0595edd04c163609` |
| Livestock Farming | 22 | 10 | Not yet verified | Not yet verified | `67fb068090d802ce31b9e707dda8ce23529d535c5893916456bc56728d209c8b` |
| Fashion Design and Garment Making | 26 | 13 | Not yet verified | Not yet verified | `f299a24f697abfdc42fa924ed35c5c61386569f808d17fbe2176585208e9b5dd` |
| Solar Photovoltaic System Installation and Maintenance | 23 | 10 | Not yet verified | Not yet verified | `d92064e7d5c64bb1f7bae0a8ada62f4bb8b830334f33f78374f74d0a44406a47` |

## Corrections and cautions

1. Home Management's previously stated 45-topic count was not verified. The full official PDF establishes **38 topics** and **172 numbered performance-objective locators**.
2. The index is a locator/reconciliation aid. A row may contain one broad outcome phrase for a thematic group; it does not enumerate every page-level performance objective.
3. PDF page counts and SHA-256 fingerprints identify source artefacts. The dedicated GitHub Actions workflows downloaded official NERDC PDFs, verified byte sizes and hashes, checked page counts and extracted page-ordered text. Rendered-page inspection remains required because text extraction does not preserve diagrams, colour, page geometry or table relationships.
4. Do not use third-party scheme-of-work tables as a substitute for the October 2025 NERDC topic-page source. Term/week allocations remain unapproved unless supported by the school timetable.
5. Nigerian History is labelled `NEW REVISED BASIC EDUCATION CURRICULUM` on its cover despite the SSS 1 title. Preserve this discrepancy; do not silently reclassify the source.
6. The six trade subjects remain candidate packages. NERDC's approved SSS offering requires each learner to take one trade subject; the school must decide which trade(s) it actually offers.
7. The five authored packages listed above remain draft candidates. Source fingerprints and counts do not replace rendered-page verification, subject-lead review, local assessment approval or confirmation of school offerings.

## Next source-verification actions

- Complete rendered-page and subject-lead verification for Home Management, Visual Arts, Islamic Studies, CRS and Nigerian History.
- Reconcile the PDF contents and every topic page for the six trade options before authoring their separate candidate packages.
- Verify Nigerian History's official source title/series discrepancy against the full source PDF.
- Preserve source ambiguity in decision records; obtain subject-lead input for religious, historical, technical and safety-sensitive interpretations.
- Keep every package pending until source fidelity, assessment, safety/rights, subject-lead and school approval gates pass.

## Evidence locations

- Source manifest: `docs/ss1/sources/nerdc-october-2025/manifest.csv`
- Topic/outcome index: `docs/ss1/sources/nerdc-october-2025/topic-outcome-index.csv`
- Home Management package: `docs/curriculum/incoming/ss1/student_packages/home-management-nerdc-2025/`
- Visual Arts package: `docs/curriculum/incoming/ss1/student_packages/visual-arts-nerdc-2025/`
- Islamic Studies package: `docs/curriculum/incoming/ss1/student_packages/islamic-studies-nerdc-2025/`
- CRS package: `docs/curriculum/incoming/ss1/student_packages/crs-nerdc-2025/`
- Nigerian History package: `docs/curriculum/incoming/ss1/student_packages/nigerian-history-nerdc-2025/`

## Official NERDC source locator

The official NERDC SSS1 Humanities catalogue is `https://lmis.nerdcportals.com.ng/s1_humanities`. The Home Management viewer resolves to `https://lmis.nerdcportals.com.ng/viewer/sss_1/27`, with underlying PDF `https://lmis.nerdcportals.com.ng/sss_1/necurrdc/27.pdf`.

The direct PDF downloads were verified by dedicated GitHub Actions workflows against the source manifest. The web viewer shell does not expose page text to browser inspection; workflow artifacts provide source-extraction evidence for page-level reconciliation.
