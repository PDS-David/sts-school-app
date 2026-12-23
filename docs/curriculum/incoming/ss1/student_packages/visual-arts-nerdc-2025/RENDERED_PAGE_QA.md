# SS1 Visual Arts — rendered-page source QA

**QA status: sample pages visually inspected; full page-by-page verification remains pending.**

- Source: NERDC SS1 Visual Arts, October 2025 NERDC PDF.
- SHA-256: `1fa6cfc5603ed0118c71acc8bf516eb0062db6e7c02b8508af9beafa599180c0`.
- Source artifact: GitHub Actions run [#51253631848](https://github.com/PDS-David/sts-school-app/actions/runs/51253631848), artifact `ss1-home-management-visual-arts-nerdc-source-review` (PDFs and page-ordered text extraction).

| Physical PDF page | Printed curriculum page | Visible topic | Rendered-page finding |
|---:|---:|---|---|
| 12 | 1 | Introduction to Visual Arts | The seven-column table is visible. Three numbered performance objectives, knowledge and skills, key competencies and values, activities, resources and evaluation are aligned in the expected columns. |
| 13 | 2 | Elements and Principles of Art and Design | The next topic begins on this page with three performance objectives and corresponding content, competencies, activities, resources and evaluation. |

## Findings

Visual Arts page 12 is the first topic and page 13 begins the second topic. The rendered page confirms the objective and teaching columns used by the extraction builder. The source builder also verifies the official PDF fingerprint, page count and 22 topic index rows.

## Remaining QA

- Inspect every topic page and continuation page, including diagrams, images, colour, tables and layout that text extraction cannot preserve.
- Compare all objective wording and column content against the rendered PDF, not only the extracted text.
- Verify lesson grouping, source page locators, objective counts and assessment prompts against subject-lead expectations.
- Subject-lead review, assessment-key approval, school offering confirmation and student-release approval remain pending.
