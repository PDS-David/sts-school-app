# SS1 Home Management — rendered-page source QA

**QA status: sample pages visually inspected; full page-by-page verification remains pending.**

- Source: NERDC SS1 Home Management, October 2025 NERDC PDF.
- SHA-256: `579103712d31a57a69708b2c8511465e3ae9c40b78ab1693b0a0a92c86277633`.
- Source artifact: GitHub Actions run [#51253631848](https://github.com/PDS-David/sts-school-app/actions/runs/51253631848), artifact `ss1-home-management-visual-arts-nerdc-source-review` (PDFs and page-ordered text extraction).

| Physical PDF page | Printed curriculum page | Visible topic | Rendered-page finding |
|---:|---:|---|---|
| 14 | 1 | Meaning and Importance of Home Management | All seven table columns are visible. Five numbered performance objectives appear in the objective column. Learning outcome and focal competence appear above the topic table. |
| 15 | 2 | Continuation of Topic 1 | The page continues the Key Competencies and Values column; the other topic columns are blank. It must be joined to Topic 1, not treated as a new topic. |

## Findings

The Home Management builder groups physical pages 14–15 into Topic 1 and extracts the numbered objective list from the first page. Visual review confirms that the second page is a continuation of the same table row and specifically of the competencies column.

## Remaining QA

- Inspect every topic page and continuation page, including diagrams, images, colour, tables and layout that text extraction cannot preserve.
- Compare all objective wording and column content against the rendered PDF, not only the extracted text.
- Verify lesson grouping, source page locators, objective counts and assessment prompts against subject-lead expectations.
- Subject-lead review, assessment-key approval, school offering confirmation and student-release approval remain pending.
