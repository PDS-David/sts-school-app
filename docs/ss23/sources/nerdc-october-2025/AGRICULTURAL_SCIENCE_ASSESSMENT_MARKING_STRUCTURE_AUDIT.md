# SS2 Agricultural Science — assessment marking and stimulus structure audit

**Baseline:** master `17fcd2d31fc15fe74624a4b0eafaf7692446dce1`  
**Source file:** `backend/src/db/ss23/subjects/agricultural-science.json`  
**Scope:** Mechanical/structural audit of all 195 practice items in 19 units. This is not a technical answer-key audit or proof of original-source transcription.

## 1. Structural results

| Check | Result | Interpretation |
|---|---:|---|
| Units | 19 | All existing SS2 Agricultural Science units were included. |
| Practice items | 195 | All questions were inspected. |
| Missing/duplicate question IDs | 0 | All IDs are present and unique. |
| Missing question text | 0 | Every item has a non-empty question field. |
| Missing answer text | 0 | Every item has a non-empty answer field. |
| Missing marking arrays | 0 | Every item has a non-empty marking array. |
| Declared-mark versus marking-criteria sum mismatch | 0 | The sum of marking-criteria marks equals the declared item mark for all 195 items. |
| Invalid/missing question-origin or answer-origin metadata | 0 | Every item has a recognised question-origin label and answer-origin field. |
| Exact repeated prompt groups | 4 groups | See Section 2; preserve until source/teacher review. |

**Important:** a matching mark total does not establish that the criteria assess the right answer, cover every requested subpart, are technically correct or match the source's intended marking scheme. The four-item mapping documents have already identified cases where the prompt and rubric do not align despite the numeric total matching.

## 2. Exact repeated prompt groups

| Prompt | Item IDs | Required review |
|---|---|---|
| “What is weathering?” | `AG2-T1-W01-TH-02B`; `AG2-T1-W02-GE-03` | Confirm intentional retrieval versus duplicate source transcription. |
| “What is farm machinery?” | `AG2-T1-W03-GE-01`; `AG2-T1-W06-GE-09` | Confirm whether the Week 6 occurrence is intentional retrieval or misplaced content. |
| “What is crop rotation?” | `AG2-T1-W10-EV-03`; `AG2-T1-W10-GE-03` | Confirm whether repeated evaluation/general-evaluation prompt is intentional. |
| “List five principles of crop rotation.” | `AG2-T1-W10-EV-04`; `AG2-T1-W10-GE-04` | Confirm whether repeated evaluation/general-evaluation prompt is intentional. |

Do not remove or rewrite repeated items until the original school source pages and intended assessment use are verified.

## 3. Stimulus dependencies — source-verified status

The initial mechanical audit identified five questions whose wording depended on a diagram, output sequence or source table/options that were not embedded in the practice object. The legacy school DOCs have now been located in the Library archive and visually inspected on the pages listed below. The source-dependent values and question wording are available; the package items still require alignment to the verified material.

| Item ID | Source evidence | Required package disposition |
|---|---|---|
| `AG2-T1-W02-SB-01` | First Term, printed p.11, Section B Q1: “Describe the sedimentation experiment with the aid of a diagram.” The adjacent source pages show soil-profile/structure illustrations but no sedimentation-jar diagram. | Keep the source question text. The package's sedimentation-jar SVG is an authored teaching aid, not a recovered source figure; label it accordingly and keep its approval/verification pending. |
| `SUP-SS2-AGRICULTURAL-SCIENCE-T3-W05-06-ECONOMIC-PRINCIPLES-Q2` | Third Term, printed pp.12–13: fertiliser input (bags) 0, 4, 8, 12, 16, 20, 24, 28, 32, 36; maize yield (kg) 8, 24, 48, 80, 120, 150, 170, 180, 180, 170. | Use the exact source table and calculate MP per bag: 4, 6, 8, 10, 7.5, 5, 2.5, 0, −2.5. MP at zero input is undefined. |
| `SUP-SS2-AGRICULTURAL-SCIENCE-T3-W05-06-ECONOMIC-PRINCIPLES-Q3` | Same verified source table, printed pp.12–13. | Use the exact source table and calculate AP at inputs 4–36: 6, 6, 6.67, 7.5, 7.5, 7.08, 6.43, 5.63, 4.72. AP at zero input is undefined. |
| `SUP-SS2-AGRICULTURAL-SCIENCE-T3-W05-06-ECONOMIC-PRINCIPLES-T3-ECONOMICS-MCQ` | Third Term, printed pp.12–13: five Weekend Assignment MCQs; the source wording/options are transcribed in the visual-review report. | Include the five exact source stems/options or clearly label a separately authored variant. Preserve the source's Q4 wording, including its similar B/D variable-factor options, and flag the ambiguity rather than silently editing it. |
| `SUP-SS2-AGRICULTURAL-SCIENCE-T3-W07-08-FARM-RECORDS-ACCOUNTS-T3-FARM-ACCOUNTS-MCQ` | Third Term, printed pp.14–15: Segun Farms P&L data and solution table. Printed source says “Sales of Eggs” ₦2,000 in the data list, but the P&L credit row labels ₦2,000 “Sales of spent layers”; “Value of stick left” ₦600 is also printed. | Include the source table as printed and identify both source-label issues. Do not silently replace “spent layers” with “eggs” or “stick” with “stock”; subject-lead disposition is required. Any MCQs added around the table remain authored supplements. |

The source files are available in `SSS 2-20260507T072840Z-3-001.zip`, a separate legacy archive from the October 2025 revised-curriculum `SS2.zip`. The archive and all three Agricultural Science DOC member hashes match the source registry. The earlier statement that the school DOCs were unavailable is withdrawn. This does not mean all 128 `ORIGINAL_SOURCE` items have been checked; only the listed printed pages have been visually reviewed.

## 4. Origin/provenance interpretation

- `question_origin` records whether the question itself is labelled `ORIGINAL_SOURCE` or `AUTHORED_SUPPLEMENT`.
- `answer_origin` is `AUTHORED_SUPPLEMENT` for all 195 items; the package's answers and marking guidance are authored, even where the question is labelled original-source.
- `provenance[].role` records source context used for the question/answer. A question labelled `AUTHORED_SUPPLEMENT` may still cite an owner-supplied school lesson as contextual provenance; this does not make the question verbatim.
- Provenance metadata and a locator do not independently prove exact transcription or correct rights/reuse status. The three source DOC binaries are available in the separate legacy Library archive and hash-match the source registry. Source fidelity for the 128 `ORIGINAL_SOURCE`-labelled questions remains unverified until page-by-page comparison is complete. Any new/replacement question, diagram or table must be explicitly labelled `AUTHORED_SUPPLEMENT`, include all required stimulus content, and pass its own technical, rights and subject review.

## 5. Marking-guide content issues found by the item-level review

The numeric mark totals all match, but several item-level maps flag content-level rubric issues, including:
- T2 W5–6 disease review asks for five effects and five transmission routes, while its rubric does not clearly allocate marks to both sets.
- T2 W9 pest-control review asks for two side effects of each of four methods, while its rubric allocates only four total risk marks.
- T3 W1–2 weed review asks for five benefits and five harmful effects, while the rubric does not clearly require both complete sets.
- Other technical ambiguities include the soil-horizon diagram/key conflict, liming-material MCQ options, the humidity/rainfall explanation, mouthpart-versus-damage classification and table-dependent accounting questions.

These need explicit prompt/rubric reconciliation; the global numeric check alone cannot catch them.

## 6. Disposition

The structural check passes for all 195 items: no missing fields, duplicate IDs or numeric mark-total mismatches. Four exact duplicate prompt groups remain flagged. The five initial stimulus dependencies now have verified source evidence or an explicitly identified authored aid; the package still needs the source data/options incorporated and the jar asset labelled as authored. The structural audit does not verify all source fidelity, answer correctness, complete rubric alignment, practical observation, rights clearance or subject-lead approval. The source DOCs are available; page-by-page verification of the 128 original-source-labelled items remains incomplete.

No database, deployment or student-delivery state is changed by this audit. Agricultural Science remains PENDING; units remain DRAFT; verification remains DEFERRED; student delivery remains disabled.


## 7. Visual source review correction (2026-12-23)

The earlier source-unavailability statement was caused by conflating the revised NERDC SS2 PDF ZIP with the separate legacy school-source archive. The three school-term Agricultural Science DOC files are present in Library archive `SSS 2-20260507T072840Z-3-001.zip`; archive SHA-256 and all three member SHA-256 values match the repository source registry. Printed pages 11–16 were visually inspected. Exact page observations and calculations are recorded in `AGRICULTURAL_SCIENCE_LEGACY_SOURCE_VISUAL_REVIEW_20261223.md`.
