# SS1 unmatched-subject source-index reconciliation (2026-12-23)

**Purpose.** Reconcile the unmatched-subject work queue against the committed October 2025 source manifest and topic/outcome index before authoring more packages. This is an intake-quality correction, not a completed lesson package or an approval to import.

## Verified source inventory

The manifest records 30 October 2025 NERDC PDFs (1,033 pages in total) and the topic/outcome index contains 481 rows overall. The rows below are the exact number of records in that index for each unmatched subject file. They are **not** counts of performance objectives or a guarantee that every topic page has been transcribed.

| Subject | Manifest PDF pages | Topic/outcome-index rows | PDF SHA-256 |
|---|---:|---:|---|
| Home Management | 60 | 17 | `579103712d31a57a69708b2c8511465e3ae9c40b78ab1693b0a0a92c86277633` |
| Visual Arts | 39 | 22 | `1fa6cfc5603ed0118c71acc8bf516eb0062db6e7c02b8508af9beafa599180c0` |
| Islamic Studies | 34 | 28 | `eb2594e336bfb41022fd9a015b5f4d18189250d7b28a6917220a0c74b9e9da20` |
| Christian Religious Studies (CRS) | 34 | 21 | `88b5f2524cc2182800760468c84ef42dd45ee1580ad461e0ab93adad32fc1acd` |
| Nigerian History | 22 | 10 | `b5cd035e46362f84f29b4234e644dbd11c63d19a51829263d3462ac23ed278b4` |
| Crop Production and Horticulture | 34 | 21 | `fcee5b325394d0f9d65d929188138349b533de627693d024b46afd286e8886d9` |
| Computer Hardware and GSM Repairs | 30 | 14 | `e8395e5b0a2b02459d4fab79653de4e5dd64c83788d3914c7873c32303d97f35` |
| Beauty and Cosmetology | 28 | 15 | `bbc8809c0237408b04a32403edfde8ef5f4ffe6eab77c3eb0595edd04c163609` |
| Livestock Farming | 22 | 10 | `67fb068090d802ce31b9e707dda8ce23529d535c5893916456bc56728d209c8b` |
| Fashion Design and Garment Making | 26 | 13 | `f299a24f697abfdc42fa924ed35c5c61386569f808d17fbe2176585208e9b5dd` |
| Solar Photovoltaic System Installation and Maintenance | 23 | 10 | `d92064e7d5c64bb1f7bae0a8ada62f4bb8b830334f33f78374f74d0a44406a47` |

## Corrections and cautions

1. The earlier work queue described Home Management as 45 topics and Islamic Studies as 21 topics. The committed topic/outcome index contains 17 Home Management rows and 28 Islamic Studies rows. Neither figure should be presented as the authoritative topic or objective total until the original PDF contents pages and every topic page have been reconciled.
2. The index is a locator/reconciliation aid. A row can contain one broad outcome phrase for a thematic group; it does not necessarily enumerate all page-level performance objectives. Lesson packages must be authored from the exact topic-page columns: performance objectives, knowledge/skills, competencies/values, learning activities, resources and evaluation guide.
3. The PDF page counts and SHA-256 fingerprints above identify the source artefacts. The PDFs themselves are not committed in this branch. A filename, text-character count or one-line outcome summary is not a substitute for reading/rendering the relevant source pages.
4. Do not use third-party scheme-of-work tables as a substitute for the October 2025 NERDC topic-page source. Such tables may help locate possible topic/week discrepancies, but term/week allocations remain unapproved unless supported by the school timetable.
5. Nigerian History is labelled `NEW REVISED BASIC EDUCATION CURRICULUM` on its cover despite the SSS 1 title. Preserve this discrepancy; do not silently reclassify the source.
6. The six trade subjects remain candidate packages. NERDC's approved SSS offering requires each learner to take one trade subject; the school must decide which trade(s) it will offer. Drafting candidate content does not make all six school offerings.

## Next source-verification actions

- Reconcile the PDF table of contents against every topic-page heading and record both printed footer and physical PDF page.
- Render and inspect every topic page, including continuation pages, before transcribing its objective and content columns.
- Create one objective register row per distinct performance objective, with stable IDs and exact page locators; do not infer objective totals from topic-index rows.
- Draft each lesson only after the full source-page columns have been captured. Include classroom-safe activities, locally appropriate resources, observable learner evidence and objective-matched assessment.
- Preserve any source ambiguity in a decision record; obtain subject-lead input for religious, historical, technical and safety-sensitive interpretations.
- Keep package status pending until source fidelity, assessment, safety/rights, subject-lead and automated validation gates pass.

## Evidence location

Source manifest: `docs/ss1/sources/nerdc-october-2025/manifest.csv`

Topic/outcome index: `docs/ss1/sources/nerdc-october-2025/topic-outcome-index.csv`

Source-intake PR: https://github.com/PDS-David/sts-school-app/pull/1243

## Official NERDC online source locator check

The official NERDC SSS1 Humanities subject catalogue at `https://lmis.nerdcportals.com.ng/s1_humanities` was located and its subject-viewer links followed. It exposes these viewer IDs:

| Subject | Official NERDC LMIS viewer |
|---|---|
| Nigerian History | `https://lmis.nerdcportals.com.ng/viewer/sss_1/15` |
| Christian Religious Studies | `https://lmis.nerdcportals.com.ng/viewer/sss_1/17` |
| Islamic Studies | `https://lmis.nerdcportals.com.ng/viewer/sss_1/18` |
| Visual Arts | `https://lmis.nerdcportals.com.ng/viewer/sss_1/24` |
| Home Management | `https://lmis.nerdcportals.com.ng/viewer/sss_1/27` |

The viewer pages resolve to the official NERDC PDF.js viewer and identify the underlying files as `15.pdf`, `17.pdf`, `18.pdf`, `24.pdf` and `27.pdf` respectively. The current web inspection interface exposes the viewer shell but not the underlying PDF page images/text; direct PDF retrieval also failed in the available runtime. Therefore this step confirms authoritative online source locations, **not** visual verification of the page contents. It does not justify writing lessons from third-party scheme-of-work summaries. The original uploaded PDFs (fingerprinted in the manifest) or accessible rendered page images are still needed for objective-by-objective transcription and visual QA.

Official catalogue page: `https://lmis.nerdcportals.com.ng/s1_humanities`.
