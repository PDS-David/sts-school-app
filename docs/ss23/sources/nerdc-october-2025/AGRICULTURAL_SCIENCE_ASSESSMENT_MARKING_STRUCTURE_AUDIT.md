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

## 3. Stimulus dependencies that need source/package reconciliation

The following questions refer to a diagram, output sequence or source table/options that are not embedded as a separate stimulus in the practice object:

| Item ID | Stimulus reference | Required action |
|---|---|---|
| `AG2-T1-W02-SB-01` | “with the aid of a diagram” for the soil sedimentation experiment. | Confirm whether the original school DOC contains the required diagram; if not, add an approved original/rights-cleared labelled diagram before student use. |
| `SUP-SS2-AGRICULTURAL-SCIENCE-T3-W05-06-ECONOMIC-PRINCIPLES-Q2` | “source's output sequence” for variable inputs 1–8. | Restore the complete source sequence/table or include all necessary values in the question. |
| `SUP-SS2-AGRICULTURAL-SCIENCE-T3-W05-06-ECONOMIC-PRINCIPLES-Q3` | “source table” for fertiliser-input/marginal-product calculation. | Restore the complete table and verify the MP/AP values and units. |
| `SUP-SS2-AGRICULTURAL-SCIENCE-T3-W05-06-ECONOMIC-PRINCIPLES-T3-ECONOMICS-MCQ` | Five source MCQ items and fertiliser MP/AP table. | Include the full options and table; do not rely on answer-key-only data. |
| `SUP-SS2-AGRICULTURAL-SCIENCE-T3-W07-08-FARM-RECORDS-ACCOUNTS-T3-FARM-ACCOUNTS-MCQ` | Five account MCQ items and Segun Farms data table. | Restore the complete table/options and correct the “sales of spent layers” transcription label only through approved source-correction workflow. |

The first four item-level maps for the soil, economics and farm-accounts units record related technical questions. The owner-supplied school DOC files are absent from the complete/final SS2.zip and repository asset directory. Per the owner's 2026-12-23 instruction, no further copy is expected or will be requested. The referenced original diagrams/tables cannot be independently recovered; replace any student-facing dependency with a self-contained, clearly labelled authored stimulus rather than implying source recovery.

## 4. Origin/provenance interpretation

- `question_origin` records whether the question itself is labelled `ORIGINAL_SOURCE` or `AUTHORED_SUPPLEMENT`.
- `answer_origin` is `AUTHORED_SUPPLEMENT` for all 195 items; the package's answers and marking guidance are authored, even where the question is labelled original-source.
- `provenance[].role` records source context used for the question/answer. A question labelled `AUTHORED_SUPPLEMENT` may still cite an owner-supplied school lesson as contextual provenance; this does not make the question verbatim.
- Provenance metadata and a locator do not independently prove exact transcription or correct rights/reuse status. The three source DOC binaries are unavailable for this intake and will not be requested again. Therefore source fidelity for the 128 `ORIGINAL_SOURCE`-labelled questions remains unverified and must not be certified. Any new/replacement question, diagram or table must be explicitly labelled `AUTHORED_SUPPLEMENT`, include all required stimulus content, and pass its own technical, rights and subject review.

## 5. Marking-guide content issues found by the item-level review

The numeric mark totals all match, but several item-level maps flag content-level rubric issues, including:
- T2 W5–6 disease review asks for five effects and five transmission routes, while its rubric does not clearly allocate marks to both sets.
- T2 W9 pest-control review asks for two side effects of each of four methods, while its rubric allocates only four total risk marks.
- T3 W1–2 weed review asks for five benefits and five harmful effects, while the rubric does not clearly require both complete sets.
- Other technical ambiguities include the soil-horizon diagram/key conflict, liming-material MCQ options, the humidity/rainfall explanation, mouthpart-versus-damage classification and table-dependent accounting questions.

These need explicit prompt/rubric reconciliation; the global numeric check alone cannot catch them.

## 6. Disposition

The structural check passes for all 195 items: no missing fields, duplicate IDs or numeric mark-total mismatches. Four exact duplicate prompt groups and five stimulus dependencies are recorded for review. The structural audit does not verify source fidelity, answer correctness, complete rubric alignment, practical observation, rights clearance or subject-lead approval. Source fidelity for legacy-source-labelled questions is permanently unverified against the unavailable school DOCs; authored equivalent assessments may proceed as a separate, clearly labelled evidence stream.

No package JSON, source registry, database, deployment or student-delivery state is changed by this audit. Agricultural Science remains PENDING; units remain DRAFT; verification remains DEFERRED; student delivery remains disabled.
