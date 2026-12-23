# SS 1 Visual Arts — October 2025 NERDC source-backed candidate package

**Status: source-topic package drafted; school offering and term/week allocation remain unconfirmed.**

## Official source provenance

- Issuer: Nigerian Educational Research and Development Council (NERDC).
- Curriculum: *New Revised Visual Arts Curriculum*, SSS 1, October 2025.
- Official PDF: https://lmis.nerdcportals.com.ng/sss_1/necurrdc/24.pdf
- File size: 2,068,044 bytes.
- SHA-256: `1fa6cfc5603ed0118c71acc8bf516eb0062db6e7c02b8508af9beafa599180c0`.
- PDF page count: 39.
- Contents page: physical PDF page 11.
- Topic curriculum pages: physical PDF pages 12–38, corresponding to printed pages 1–27.
- Verified topic count: 22.
- Verified performance-objective locator count: 89.
- The existing topic/outcome index contains 22 rows matching the 22-topic sequence; it does not enumerate all 89 performance objectives.

## Package contents

- 22 original lesson drafts, one for each NERDC topic.
- `TOPIC_REGISTER.csv`: 22 topic rows with printed and physical page locators and objective counts.
- `OBJECTIVE_REGISTER.csv`: 89 stable IDs, one per numbered performance objective, with exact printed/physical page and item locators. The source wording is not reproduced.
- `TOPIC_ALIGNMENT.csv`: school term/week and offering status remain unassigned/unconfirmed.
- `EVIDENCE_COMPLETION_REGISTER.csv`: 89 rows, initially `not_assessed`.
- `ASSESSMENT_BANK.md`: one draft assessment prompt per topic with marking guidance.
- `SOURCE_RECONCILIATION.md`, `VALIDATION.md` and `COVERAGE_GAP_REPORT.md`.

The objective register is a locator/evidence register, not a verbatim or paraphrased reproduction of source objective wording. Subject-lead review must confirm that the original performance objectives are explicitly covered by authored lesson outcomes and assessments before sign-off.

## School alignment

Visual Arts is listed as a Humanities elective/candidate pathway in the SS1 subject disposition work queue, but the school has not confirmed that it offers the subject or assigned a teacher. NERDC topic order is not a school timetable. All 22 topics remain `NOT_ASSIGNED` to a school term/week until the school confirms the subject pathway and timetable.

## Safety, rights and cultural respect

- Use non-toxic, water-based media and age-appropriate tools.
- No unsupervised blades, solvents, aerosol sprays, unknown chemicals or unsafe electrical equipment.
- Use clean, safe recyclable materials only for improvisation.
- Do not copy sacred/restricted motifs without permission or context.
- Do not reproduce source-PDF artwork or copyrighted contemporary artworks in the package. Use teacher-approved, public-domain or licensed images.
- Distinguish documented individual artists from anonymous workshops, guilds and collective traditions.
- Consumer-facing art entrepreneurship examples must respect copyright, attribution and consent.

## Teacher research sources for artist topics

- Ladi Kwali — [LACMA collection record](https://collections.lacma.org/object/284467) and [Smithsonian National Museum of African Art](https://africa.si.edu/collection/object/nmafa_2008-5-21).
- Katsushika Hokusai — [Sumida Hokusai Museum](https://hokusai-museum.jp/at-hokusaiEN/).
- Bruce Onobrakpeya — [High Museum of Art](https://high.org/press-release/high-museum-of-art-to-present-first-us-museum-exhibition-devoted-to-nigerian-artist-bruce-onobrakpeya/).
- Nike Davies-Okundaye — [Smithsonian National Museum of African Art](https://www.si.edu/object/nmafa_2012-14-2).
- El Anatsui — [Smithsonian National Museum of African Art](https://africa.si.edu/exhibitions/earth-matters-land-material-and-metaphor-arts-africa/artists). Note: born in Ghana; long associated with Nigeria.
- Yayoi Kusama — [San Francisco Museum of Modern Art](https://www.sfmoma.org/artist/Yayoi_Kusama/).
- Ai Weiwei — [Fondation Louis Vuitton](https://www.fondationlouisvuitton.fr/en/collection/artists/ai-weiwei).
- Kehinde Wiley — [Smithsonian National Museum of African American History and Culture](https://nmaahc.si.edu/kehinde-wiley).

## Source extraction and limitations

The source-extraction workflow downloads the official PDF, verifies exact byte size and SHA-256, checks the 39-page count, and extracts page-ordered text. The source-review artifact includes the verified PDF and text extraction for seven days. Text extraction does not preserve all artworks, diagrams, colour, page geometry or table relationships; rendered-page inspection of every topic page remains required for final approval.

## Approval gates

1. Confirm whether the school offers Visual Arts in SS1 and identify the subject lead.
2. Approve a term/week scheme; do not infer one from PDF page order.
3. Review all 89 source-objective locators against the original performance-objective column and map them to lesson outcomes and assessment tasks.
4. Review all artwork examples, cultural attribution, image rights, studio safety, resources and assessment rubrics.
5. Complete teacher evidence and sign-off before any import or student-facing release.

No teacher approval, production import, database write, deployment or student-facing release is claimed.
