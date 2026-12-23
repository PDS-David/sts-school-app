# SS2 Agricultural Science — assessment source inventory and reconciliation

**Status:** First-pass inventory of the existing school package's assessment records at master baseline `17fcd2d31fc15fe74624a4b0eafaf7692446dce1`. This is an audit of metadata and structure; it is not a final proof that every source question is transcribed verbatim, every answer is correct, or every objective is assessed.

## 1. Inventory scope and counts

Source file: `backend/src/db/ss23/subjects/agricultural-science.json`.

| Measure | Count | Interpretation |
|---|---:|---|
| Existing instructional units | 19 | Current school package baseline. |
| Practice/assessment items | 195 | Items attached to those 19 units. |
| Items labelled `ORIGINAL_SOURCE` | 128 | Their question-origin metadata says they originate from the owner-supplied school source. Textual fidelity still needs page-by-page comparison. |
| Items labelled `AUTHORED_SUPPLEMENT` | 67 | Newly authored practice questions, not represented as verbatim school-source questions. |
| Items with an answer origin | 195 | Every item has an answer-origin field. |
| Items with marking criteria | 195 | Every item has a marking array. This confirms structural presence, not correctness or completeness. |
| Items with provenance metadata | 195 | Every item has at least one provenance record. |
| Items with an explicit NERDC objective ID on the practice object | 0 | Objective-level links exist in the separate 108-objective audit, but the package practice records are not directly mapped to those IDs. |

**Important distinction:** all 195 answer records are labelled `AUTHORED_SUPPLEMENT`. Thus the 128 questions labelled `ORIGINAL_SOURCE` have authored model answers/marking guidance in the current package; those answers must not be described as verbatim original school answer keys.

## 2. Per-unit question-origin counts

| Existing unit | Term/week | Original-source-labelled questions | Authored-supplement questions | Total |
|---|---|---:|---:|---:|
| Soil: meaning, types, composition and properties | T1 W1 | 14 | 5 | 19 |
| Soil formation, texture, structure, pH and profile | T1 W2 | 13 | 5 | 18 |
| Farm machinery and implements | T1 W3 | 17 | 0 | 17 |
| Farm surveying and planning of farmstead | T1 W4–5 | 14 | 2 | 16 |
| Irrigation and drainage | T1 W6 | 17 | 2 | 19 |
| Environmental factors affecting agricultural production | T1 W7 | 16 | 2 | 18 |
| Plant nutrients, nutrient cycles and water in crop production | T1 W8–9 | 18 | 3 | 21 |
| Farming practices and soil nutrient management | T1 W10 | 19 | 3 | 22 |
| Pasture and forage crops | T2 W1–2 | 0 | 4 | 4 |
| Forest management, conservation and regeneration | T2 W3 | 0 | 4 | 4 |
| Floriculture and ornamental plants | T2 W4 | 0 | 4 | 4 |
| Crop diseases | T2 W5–6 | 0 | 4 | 4 |
| Crop pests | T2 W7–8 | 0 | 4 | 4 |
| Prevention and control of crop pests | T2 W9 | 0 | 4 | 4 |
| Common farm weeds | T3 W1–2 | 0 | 4 | 4 |
| Crop improvement | T3 W3–4 | 0 | 4 | 4 |
| Basic agricultural economics | T3 W5–6 | 0 | 5 | 5 |
| Farm records and accounts | T3 W7–8 | 0 | 4 | 4 |
| Animal nutrition | T3 W9–10 | 0 | 4 | 4 |

The source-origin field and provenance role are separate concepts. Some authored questions cite an owner-supplied school lesson as source context; that does not make the authored question verbatim. The final reconciliation must inspect both fields and the actual source page.


## 3. Owner-supplied school source files and availability

The master source registry records three owner-supplied Agricultural Science source documents:

| Term | Source ID | Archive member | SHA-256 | Registry header status |
|---|---|---|---|---|
| First Term | `SS23-SRC-225f920d3751` | `1st Term SS2 /1ST TERM S2 AGRICULTURAL SCIENCE.doc` | `225f920d3751892fcdd870b7c2bfb35ed6d773e70f317a60e72c07445e621316` | HEADER_VERIFIED |
| Second Term | `SS23-SRC-cd612ad10f40` | `2nd Term SS2 /2ND TERM S2 AGRICULTURAL SCIENCE.doc` | `cd612ad10f404af75ceb55b288d606e49ab534388dda2151239b9114180f82b5` | HEADER_VERIFIED |
| Third Term | `SS23-SRC-6abb32818845` | `3rd Term SS2 /3RD TERM S2 AGRICULTURAL SCIENCE.doc` | `6abb32818845fa3739f287d2cc3e274149313bfb381074a623a2bce8c02b2811` | HEADER_VERIFIED |

The October 2025 revised-curriculum `/mnt/data/SS2.zip` is a separate archive containing the 31 NERDC PDFs. The three legacy school-term DOC files listed above are not members of that revised-curriculum ZIP, but they are present in the Library archive `SSS 2-20260507T072840Z-3-001.zip` (archive SHA-256 `a97506c7f030a6e9604a13ae0aab30f59563a1473ec682f647459549dd9e1153`). I materialized that Library archive and independently re-hashed each member; all three member hashes and byte counts exactly match the repository source registry:

| Term | Bytes | Verified member SHA-256 |
|---|---:|---|
| First Term | 10,759,168 | `225f920d3751892fcdd870b7c2bfb35ed6d773e70f317a60e72c07445e621316` |
| Second Term | 344,064 | `cd612ad10f404af75ceb55b288d606e49ab534388dda2151239b9114180f82b5` |
| Third Term | 408,064 | `6abb32818845fa3739f287d2cc3e274149313bfb381074a623a2bce8c02b2811` |

The earlier statement that these school DOCs were unavailable was incorrect: it conflated the revised NERDC `SS2.zip` with the separate legacy school-source archive. The source files are available and no further copy is required. The 128 package questions labelled `ORIGINAL_SOURCE` are now **verifiable against available source bytes**, but they are not yet all page-by-page verified. Only the pages listed in `AGRICULTURAL_SCIENCE_LEGACY_SOURCE_VISUAL_REVIEW_20261223.md` have been visually checked in this pass. Treat the remaining 128-item comparison as a review backlog, not a permanent evidence limitation. Preserve any inconsistencies in the source itself; do not silently correct them or claim a source transcription where the package question is authored.

## 4. Provenance and answer-key findings

- Every practice item has provenance metadata, but a provenance record alone does not establish that the question text is an exact transcription.
- The 128 `ORIGINAL_SOURCE` items still require page-by-page verification. Their owner-supplied legacy source DOCs are now available in the Library archive and hash-match the source registry; selected pages 11–16 were visually inspected in this pass. The legacy label alone still does not prove exact transcription or rights.
- The 195 answer records are authored supplements. Each requires subject review against the question, current technical evidence and the intended mark allocation.
- The existing marking arrays are structurally present for all 195 items. Reviewers must still check whether criteria add up to the stated mark total, whether alternate correct answers are accepted, and whether the expected response matches the cognitive verb in the objective.
- The 108-objective matrix currently maps curriculum objectives to candidate lesson coverage, but none of the 195 practice objects has an explicit `objective_id`/objective-ID array. A question-to-objective mapping is still required before objective-level assessment coverage can be claimed.


## 4. Objective-mapping progress

| Unit | Package items mapped | Crosswalk | Current limitation |
|---|---:|---|---|
| T1 W1 Soil | 19 | `ASSESSMENT_OBJECTIVE_MAP_T1_W01_SOIL.md` | Objective links are provisional; source printed p.11 was inspected and contains the sedimentation prompt but no jar illustration; the package jar SVG is a separate authored aid. 5% composition, liming and classification-system decisions remain open. |
| T1 W2 Soil formation | 18 | `ASSESSMENT_OBJECTIVE_MAP_T1_W02_SOIL_FORMATION.md` | Objective links are provisional; full MCQ options unavailable; horizon figure/text, pH/productivity and textural-triangle issues remain open. |
| T1 W3 Farm machinery | 17 | `ASSESSMENT_OBJECTIVE_MAP_T1_W03_FARM_MACHINERY.md` | Objective links are provisional; full MCQ options unavailable; attachment/adjustment and practical servicing are not evidenced by written questions. |
| T1 W4–5 Farm survey/planning | 16 | `ASSESSMENT_OBJECTIVE_MAP_T1_W04_05_FARM_SURVEY.md` | Objective links are provisional; full MCQ options unavailable; no GPS practical and no actual theodolite use is evidenced. |
| T1 W6 Irrigation/drainage | 19 | `ASSESSMENT_OBJECTIVE_MAP_T1_W06_IRRIGATION_DRAINAGE.md` | Objective links are provisional; irrigation method classification and method-by-method advantages/disadvantages remain incomplete; sprinkler/drainage practical evidence is absent. |
| T1 W7 Environmental factors | 18 | `ASSESSMENT_OBJECTIVE_MAP_T1_W07_ENVIRONMENTAL_FACTORS.md` | Objective links are provisional; socio-economic factors are absent from this unit; humidity/rainfall explanation and cross-topic irrigation item need review. |
| T1 W8–9 Plant nutrients/cycles | 21 | `ASSESSMENT_OBJECTIVE_MAP_T1_W08_09_PLANT_NUTRIENTS.md` | Objective links are provisional; full carbon/phosphorus-cycle assessment and observed compost application are missing; nitrogen-cycle terminology needs review. |
| T1 W10 Farming practices/soil nutrient management | 22 | `ASSESSMENT_OBJECTIVE_MAP_T1_W10_FARMING_PRACTICES.md` | Objective links are provisional; crop-rotation duplicate prompts, lime/gypsum MCQ options and actual compost-application evidence remain open. |
| T2 W1–2 Pasture/forage | 4 | `ASSESSMENT_OBJECTIVE_MAP_T2_W01_02_PASTURE.md` | All four items are authored; local grass/legume identity, forage safety and pasture establishment evidence remain open. |
| T2 W3 Forest management | 4 | `ASSESSMENT_OBJECTIVE_MAP_T2_W03_FOREST_LEGACY.md` | All four items are authored; no direct NERDC SS2 objective exists. Owner/subject-lead legacy/enrichment disposition remains open. |
| T2 W4 Floriculture | 4 | `ASSESSMENT_OBJECTIVE_MAP_T2_W04_FLORICULTURE_LEGACY.md` | All four items are authored; no direct NERDC SS2 objective exists. Botanical/MCQ answer-key corrections and owner/subject-lead legacy disposition remain open. |
| T2 W5–6 Crop diseases | 4 | `ASSESSMENT_OBJECTIVE_MAP_T2_W05_06_CROP_DISEASES.md` | All four items are authored; marking allocation, pathogen taxonomy and complete specialist-approved disease table remain open. |
| T2 W7–8 Crop pests | 4 | `ASSESSMENT_OBJECTIVE_MAP_T2_W07_08_CROP_PESTS.md` | All four items are authored; mouthpart-versus-damage classification, pest-group wording and local species/control verification remain open. |
| T2 W9 Pest control | 4 | `ASSESSMENT_OBJECTIVE_MAP_T2_W09_PEST_CONTROL.md` | All four items are authored; one question/rubric mark mismatch and current crop/target pesticide-label review remain open. |
| T3 W1–2 Common farm weeds | 4 | `ASSESSMENT_OBJECTIVE_MAP_T3_W01_02_WEEDS.md` | All four items are authored; local botanical identity, human/animal effects, toxicity/forage safety and weed-album practical evidence remain open. |
| T3 W3–4 Crop improvement | 4 | `ASSESSMENT_OBJECTIVE_MAP_T3_W03_04_CROP_IMPROVEMENT_LEGACY.md` | All four items are authored; no standalone NERDC SS2 crop-improvement objective exists. Owner/subject-lead legacy/enrichment disposition remains open. |
| T3 W5–6 Basic agricultural economics | 5 | `ASSESSMENT_OBJECTIVE_MAP_T3_W05_06_AGRICULTURAL_ECONOMICS_LEGACY.md` | All five items are authored; no standalone NERDC SS2 economics objective exists. The source fertiliser/yield table and five Weekend Assignment MCQs are visually verified on printed pp.12–13. Package Q3 now uses the complete source table; a separate structured assessment uses newly authored equivalents for the five MCQ concepts. Source fidelity and subject-lead review remain open for other pages/items. |
| T3 W7–8 Farm records/accounts | 4 | `ASSESSMENT_OBJECTIVE_MAP_T3_W07_08_FARM_RECORDS_LEGACY.md` | All four items are authored; no standalone NERDC SS2 farm-records objective exists. The Segun Farms P&L example is visually verified on printed pp.14–15, including source-label inconsistencies; the package's fourth assessment now uses the complete debit/credit figures and asks learners to identify the discrepancies. Accounting terminology review remains open. |
| T3 W9–10 Animal nutrition | 4 | `ASSESSMENT_OBJECTIVE_MAP_T3_W09_10_ANIMAL_NUTRITION.md` | All four items are authored; PO-26-05 malnutrition and species-specific feed-formulation assessment are missing from package questions; specialist review remains open. |

All 19 existing units and all 195 practice items now have a first-pass item-level assessment disposition: direct/supporting NERDC mapping where applicable, or explicit legacy/enrichment status where no direct objective exists. Source-page fidelity, answer-key correctness, practical evidence and approvals remain open. Do not infer that the 108-objective matrix alone completes question-level coverage.

## 5. Repeated original-source question text requiring review

Four repeated prompt texts occur under different IDs:

| Repeated prompt | Item IDs | Required disposition |
|---|---|---|
| “What is weathering?” | `AG2-T1-W01-TH-02B`; `AG2-T1-W02-GE-03` | Confirm whether the repeat is intentional reinforcement, a source duplication or a misplaced question. Preserve both until reviewed. |
| “What is farm machinery?” | `AG2-T1-W03-GE-01`; `AG2-T1-W06-GE-09` | Confirm whether the second occurrence is intended retrieval practice or a copy error. |
| “What is crop rotation?” | `AG2-T1-W10-EV-03`; `AG2-T1-W10-GE-03` | Check source pages and whether the same prompt is deliberately repeated in evaluation and general evaluation. |
| “List five principles of crop rotation.” | `AG2-T1-W10-EV-04`; `AG2-T1-W10-GE-04` | Check source pages and retain both until teacher/subject-lead disposition. |

Repeated wording is not automatically an error. It must be checked against the source and instructional intent before any item is removed or rewritten.

## 6. Required reconciliation workflow

For each of the 195 items:

1. Open the exact owner-supplied source page/section recorded in its provenance.
2. Compare the question wording, punctuation, numbering and any data/table/diagram with the source.
3. Confirm the item’s `question_origin`: exact source transcription or authored supplement. Do not use `ORIGINAL_SOURCE` for paraphrases or newly written questions.
4. Preserve the original-source question separately from any authored clarification, variant or extension.
5. Check the answer against the source, technical references and current curriculum. Record when an authored answer corrects or qualifies a source answer.
6. Verify that marking criteria sum to the stated mark total and accept scientifically valid alternatives.
7. Map the item to one or more of the 108 stable NERDC objective IDs, or explicitly record that it is enrichment/retrieval rather than direct objective evidence.
8. Check the cognitive demand: identify, describe, explain, discuss, demonstrate, apply and formulate are not interchangeable.
9. For practical objectives, require an actual observation record or state that the item assesses theory/model understanding only.
10. Obtain subject-lead approval and preserve reviewer/date/evidence before changing package status.

## 7. Priority order

1. **High-risk technical answer keys:** soil horizons/texture and liming; fertilizer classification/application; crop disease/pest taxonomy and control; weeds/toxicity; irrigation/drainage; machinery safety; animal nutrition/antibiotics.
2. **Objective gaps:** all 108 objective IDs must be mapped to the questions that genuinely assess them; avoid mapping one broad question to unrelated objectives.
3. **Practical evidence:** sprinkler use, transplanting, compost application, field identification, machinery maintenance and other skill verbs need an observation record or an explicit theory-only status.
4. **Legacy-only topics:** preserve Forest Management, Floriculture, Crop Improvement, Basic Agricultural Economics and Farm Records and Accounts pending owner/subject-lead decisions; do not silently treat them as NERDC SS2 objectives or delete them.
5. **Assessment duplication and source locators:** resolve the four repeated prompt pairs and confirm exact printed page/section references.

## 8. Disposition

This inventory completes a metadata pass over all 195 existing practice items and records first-pass item-level objective mapping or legacy/enrichment disposition for all 19 units. It does **not** complete source transcription verification, approved objective mapping, answer-key correctness review, practical evidence or subject-lead approval. Full original-source transcription verification remains incomplete, but the source docs are available; selected pages are documented in the visual-review report. Use an authored assessment aid only where the original source itself lacks a required diagram or other stimulus.

The assessment reconciliation commit updated the Agricultural Science package JSON and the corresponding two assessment maps; this inventory itself is documentation-only. No source registry, database, deployment or student-delivery state changed. Agricultural Science remains PENDING; units remain DRAFT; verification remains DEFERRED; student delivery remains disabled; SS2 Biology remains gated.


## 9. Global marking/stimulus audit

`AGRICULTURAL_SCIENCE_ASSESSMENT_MARKING_STRUCTURE_AUDIT.md` records the mechanical audit: all 195 items have unique IDs, non-empty questions/answers/marking arrays and numeric marking totals matching the declared marks. It also records the four exact duplicate prompt groups, five diagram/table stimulus dependencies and the distinction between question-origin labels and authored answer origins. Numeric mark agreement does not prove rubric completeness or technical correctness.


## 10. Visual source review update (2026-12-23)

The source-file recovery and selected page-by-page observations are recorded in `AGRICULTURAL_SCIENCE_LEGACY_SOURCE_VISUAL_REVIEW_20261223.md`. The revised NERDC SS2 PDF archive and the legacy school-term DOC archive are separate collections. The legacy DOC member hashes match the source registry exactly. This corrects the earlier unavailability statement without implying that all 128 original-source-labelled questions have been fully compared.
