# JSS 1 Mathematics — NERDC-aligned student lesson package

**Source:** NERDC, *New Revised Basic Education Curriculum — Mathematics, JSS 1*, September 2025.  
**Official source URL:** https://lmis.nerdcportals.com.ng/jss_1/necurrdc/2.pdf  
**Source bundle:** docs/curriculum/nerdc-source-material/JSS1_MATHEMATICS.json  
**PDF SHA-256:** 278b771e2e41fa2101b6b11627eb3df8466cb5994bec457221de128eac7a26e6  
**Extraction:** pdftotext -layout with OCR for pages without a text layer; pdfplumber page-table extraction; printed page numbers preserved separately from PDF page indexes

- `TOPIC_EVIDENCE_COMPLETION_REGISTER.csv`: 24 topic-level evidence records, initially `not_assessed`; the current source register is not a full objective-level enumeration.
- `ASSESSMENT_BANK.md`: 24 topic-level practice prompts; model answers and mark allocations remain pending subject-lead review.

## Coverage

The table of contents identifies 24 topics. This package provides 24 original lessons, each with source locator, learning objectives, explanations, worked examples, learning activities, assessment and answers/marking guidance.

| No. | NERDC topic | Printed page | Lesson file |
|---:|---|---:|---|
| 1 | Whole Numbers | 1 | 01-whole-numbers.md |
| 2 | Lowest Common Multiples (LCM) | 2 | 02-lowest-common-multiples.md |
| 3 | Highest Common Factor (HCF) | 3 | 03-highest-common-factor.md |
| 4 | Counting in twos | 4 | 04-counting-in-twos.md |
| 5 | Conversion of Base-ten numerals to Binary numbers | 5 | 05-base-ten-to-binary.md |
| 6 | Fractions | 6 | 06-fractions.md |
| 7 | Addition and Subtraction | 7 | 07-addition-and-subtraction.md |
| 8 | Addition and Subtraction of Fractions | 8 | 08-addition-and-subtraction-of-fractions.md |
| 9 | Multiplication and Division of Fractions | 9 | 09-multiplication-and-division-of-fractions.md |
| 10 | Estimation | 10 | 10-estimation.md |
| 11 | Approximation | 11 | 11-approximation.md |
| 12 | Addition of numbers in base 2. | 12 | 12-addition-of-binary-numbers.md |
| 13 | Subtraction of numbers in base 2. | 13 | 13-subtraction-of-binary-numbers.md |
| 14 | Multiplication of nu mbers in base 2. | 14 | 14-multiplication-of-binary-numbers.md |
| 15 | Use of Symbols | 15 | 15-use-of-symbols.md |
| 16 | Use of Symbols (contd.) | 16 | 16-use-of-symbols-contd.md |
| 17 | Simplificati on of Algebraic Expressions | 17 | 17-simplification-of-algebraic-expressions.md |
| 18 | Simple Equations | 18 | 18-simple-equations.md |
| 19 | Plane Shapes | 20 | 19-plane-shapes.md |
| 20 | Three dimensional Figures | 21 | 20-three-dimensional-figures.md |
| 21 | Construction | 22 | 21-construction.md |
| 22 | Angles | 23 | 22-angles.md |
| 23 | Needs for statistics | 24 | 23-needs-for-statistics.md |
| 24 | Data representation | 25 | 24-data-representation-and-median.md |

## Source pagination note

The table of contents lists **Plane Shapes** on page 19, but the PDF page marker after printed page 18 is printed page 20. The extraction contains no printed page 19 marker. The Plane Shapes lesson is therefore mapped to printed page 20, while the alignment register retains the table-of-contents page 19. This discrepancy is documented rather than silently corrected.

## Registers

- OBJECTIVE_REGISTER.csv — all 24 source performance-objective rows mapped to lessons.
- JSS1_MATHEMATICS_ALIGNMENT.csv — ordered topic-to-lesson alignment and the page-number discrepancy.

## Release boundary

The source gives topic order but no school term/week allocation. Term/week placement remains unassigned pending school timetable approval. The subject identity is revised NERDC Mathematics and is not silently merged with legacy mathematics packages. No production import, database write, deployment or student-facing release has occurred.
