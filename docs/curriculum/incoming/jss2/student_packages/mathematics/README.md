# JSS 2 Mathematics — NERDC-aligned student lesson package

**Source:** NERDC, *New Revised Basic Education Curriculum: Mathematics, JSS 2*, September 2025.  
**Official source URL:** https://lmis.nerdcportals.com.ng/jss_2/necurrdc/2.pdf  
**Source PDF SHA-256:** `7e2f1bd5423659cc470544bc5e8df88da34fbbcb829bd6015fbdd91222c17021`  
**Owner-upload archive:** `JS2.zip`; SHA-256 `4e1801af1b4dbb27ae39aa0a866eff11e27fa13a74d6e47feefade1dc73ab51a`.

## Scope and source inspection

The revised NERDC PDF contains 16 topics and 65 tracked performance objectives. All 16 topic tables (including the continuation page for Angles) were visually inspected. The topic-by-topic objective register is `OBJECTIVE_REGISTER.csv`; the legacy school-note comparison is `JSS2_MATHEMATICS_ALIGNMENT.csv`.

## Package status

The package now contains original, student-facing lessons aligned to all 16 NERDC topics. Each lesson includes worked examples, practice tasks and keyed answers or a construction/performance marking guide. They are authored equivalents, not verbatim copies of the NERDC PDF.

The NERDC PDF does not allocate the topics to terms or weeks. The existing school source inventory provides a proposed term/week alignment for most topics. Where a topic is not covered by a legacy note (notably square roots, simple equations, bearings and geometrical construction), a supplementary lesson is required. Proposed week placements are marked as proposed and must not be treated as an approved school timetable until the subject lead confirms them.

## First-Term Mathematics source-file resolution

The 162-byte file `JSS2 1ST TERM_/ 2 MATHEMATICS.docx` is corrupt and contains no recoverable lesson text. The same archive contains a valid sibling `JSS 2 MATHEMATICS.docx` with nine parsed sections covering Weeks 1&2, 3, 4, 5, 6, 7 (mid-term examination placeholder), 8, 9 and 10. Those instructional headings align with the revised NERDC JSS 2 Mathematics topics: whole numbers/decimals, HCF/LCM, fractions/ratios/percentages, commercial arithmetic, approximation, directed numbers and algebraic expressions/fractions. The corrupt file is therefore treated as a damaged duplicate artifact, not as an unfilled curriculum gap; the valid sibling remains the source of record, with the NERDC PDF providing independent topic-level corroboration.

## Known additions required

- Square roots: add a complete lesson and exercises; the legacy term inventory does not identify a dedicated week.
- Simple equations: add a self-contained lesson; proposed as a replacement for the missing Second-Term Week 1 source note.
- Bearings: add cardinal directions, three-figure bearings, scale diagrams and distance problems.
- Geometrical construction: add triangle construction and angle bisectors. The uploaded PDF extraction uses the phrase “secluded angle”; the lesson will explicitly flag the likely intended term “included angle” for subject-lead confirmation rather than silently rewriting the source.
- Data presentation: ensure ordered data, frequency tables, pie charts, interquartile range and box plots are all taught and assessed, not only general statistics.

## Delivery controls

Content must be validated against all 65 tracked objective/sub-objective rows, with every calculation checked and each assessment keyed. Term/week placements remain proposed until subject-lead review. No production import, database write, application navigation, teacher reporting, authentication or permission change is included.

## Lesson inventory

| File | NERDC topic | Printed page | Validation |
|---|---|---:|---|
| 01-whole-numbers.md | Whole Numbers | 1 | Lesson, examples, exercises and answers |
| 02-square-roots.md | Square Root of Numbers | 2 | Lesson, factor method, table/estimation and answers |
| 03-fractions-ratios-decimals-percentages.md | Fractions | 3 | Conversion examples and answers |
| 04-commercial-arithmetic.md | Commercial Arithmetic | 4 | Profit/loss, interest, discount, commission and answers |
| 05-approximation.md | Approximation | 5 | Rounding, significant figures and estimation |
| 06-directed-numbers.md | Multiplication and Division of Directed Numbers | 6 | Sign rules, square-root tables and data interpretation |
| 07-algebraic-expressions.md | Algebraic Expressions | 7 | Expansion, factorisation and algebraic fractions |
| 08-simple-equations.md | Simple Equations | 8 | One-variable equations and word problems |
| 09-linear-inequalities.md | Linear Inequalities | 9 | Solving, number lines and word problems |
| 10-graphs.md | Graph | 10 | Cartesian plane, linear and real-life graphs |
| 11-plane-figures-and-scale-drawing.md | Plane Figures / Shapes | 11 | Shape properties, scale drawing and quantitative reasoning |
| 12-angles-and-elevation-depression.md | Angles | 12–13 | Polygon angle sums and elevation/depression |
| 13-bearing-and-distance.md | Bearing | 14 | Cardinal points, three-figure bearings and scale distances |
| 14-geometrical-construction.md | Construction | 15 | SAS, ASA, SSS triangle construction and angle bisection |
| 15-data-presentation-and-box-plots.md | Data Presentation | 16 | Frequency tables, pie charts, quartiles, IQR and box plots |
| 16-probability.md | Probability | 17 | Chance events and simple probability |

**Content completion:** 16/16 NERDC topics have a lesson. The objective register has 65 tracked objective/sub-objective rows; construction sub-cases (SAS, ASA, SSS and angle bisection) are split out for verification. See `VALIDATION.md`.
