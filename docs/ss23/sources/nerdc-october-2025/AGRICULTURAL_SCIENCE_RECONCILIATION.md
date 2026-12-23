# SS2 Agricultural Science — October 2025 NERDC reconciliation (first pass)

**Source:** `NERDC-AGSC-SS2-curriculum.pdf`  
**Source SHA-256:** `1bcb077f597f7ba464fe5989de82352bc52ce0e01887ee2d635a36c8de476470`  
**PDF length:** 41 pages; curriculum topic pages are printed 1–27 on PDF pages 14–40.  
**Existing package:** `backend/src/db/ss23/subjects/agricultural-science.json` on master.

This is a source-based first-pass crosswalk. It does not approve the existing draft or authorize replacement, removal or import of lesson content.

## 1. NERDC contents list and pagination discrepancy

The NERDC contents page lists 27 topics. The topic-page footer numbers agree with the TOC for the first four entries only. Starting with “Farm survey and planning”, the TOC page number is consistently one greater than the printed footer through the final topic. The TOC jumps from page 4 to page 6; the topic body has a printed page 5.

| # | NERDC theme | Topic as printed in contents | TOC page | Topic-page footer |
|---:|---|---|---:|---:|
| 1 | Fundamentals of Agriculture | Soil formation and profile description | 1 | 1 |
| 2 | Fundamentals of Agriculture | Types, composition and properties of soil | 2 | 2 |
| 3 | Fundamentals of Agriculture | Rock formation | 3 | 3 |
| 4 | Fundamentals of Agriculture | Fertilizer technology | 4 | 4 |
| 5 | Fundamentals of Agriculture | Farm survey and planning | 6 | 5 |
| 6 | Agricultural management | Nursery establishment | 7 | 6 |
| 7 | Agricultural management | Weed management | 8 | 7 |
| 8 | Agricultural management | Agricultural pollution | 9 | 8 |
| 9 | Agricultural management | Plant nutrients and nutrient cycling | 10 | 9 |
| 10 | Agricultural management | Classification of selected crops | 11 | 10 |
| 11 | Agricultural management | Cultivation of selected crops | 12 | 11 |
| 12 | Agricultural management | Factors Affecting Crop Production | 13 | 12 |
| 13 | Agricultural management | Pasture and forage crops | 14 | 13 |
| 14 | Agricultural management | Crop diseases | 15 | 14 |
| 15 | Agricultural management | Crop pests | 16 | 15 |
| 16 | Simple tools and farm Machinery | Irrigation system | 17 | 16 |
| 17 | Simple tools and farm Machinery | Drainage system | 18 | 17 |
| 18 | Simple tools and farm Machinery | Farm machinery and implements | 19 | 18 |
| 19 | Simple tools and farm Machinery | Maintenance practice and measures | 20 | 19 |
| 20 | Simple tools and farm Machinery | Problems of agricultural mechanization | 21 | 20 |
| 21 | Simple tools and farm Machinery | Sources of farm power | 22 | 21 |
| 22 | Agricultural value chain | Classification of Farm Animals | 23 | 22 |
| 23 | Agricultural value chain | Anatomy and physiology of farm animals | 24 | 23 |
| 24 | Agricultural value chain | Animal reproduction | 25 | 24 |
| 25 | Agricultural value chain | Livestock management | 26 | 25 |
| 26 | Agricultural value chain | Animal nutrition | 27 | 26 |
| 27 | Agricultural entrepreneurship | Entrepreneurship in agriculture | 28 | 27 |

**Flag:** 23/27 TOC page references (topics 5–27) are one page ahead of the printed topic-page footer. The topic body itself is present; do not use the TOC page numbers as PDF page numbers or infer that a topic is missing. Use the PDF page locator and printed footer together.

## 2. Existing school package snapshot

The existing package has 19 draft units:
- First Term: 8 units (Weeks 1, 2, 3, combined 4–5, 6, 7, combined 8–9, 10).
- Second Term: 6 units (Weeks 1–2, 3, 4, 5–6, 7–8, 9).
- Third Term: 5 units (Weeks 1–2, 3–4, 5–6, 7–8, 9–10).

It has 116 coverage rows: 82 SUPPORTED, 25 PARTIAL, 5 UNRESOLVED and 4 MARKER. There are 47 open items, 46 of them delivery-blocking. Package status is PENDING; all units are DRAFT; student delivery remains disabled.

## 3. Topic crosswalk against the existing 19 units

| NERDC 2025 topic | Existing package candidate | First-pass relationship |
|---|---|---|
| Soil formation and profile description | T1 W2 Soil Formation, Texture, Structure, pH and Profile | Strong overlap; verify each outcome and source figure |
| Types, composition and properties of soil | T1 W1 Soil Meaning, Types, Composition and Properties | Strong overlap; existing soil-composition label discrepancy remains open |
| Rock formation | T1 W2 soil formation/weathering content | Partial at most; rock formation is a distinct NERDC topic and needs explicit coverage review |
| Fertilizer technology | T1 W8–9 nutrients/cycles; T1 W10 nutrient management | Partial; verify fertilizer types, selection, application, storage and handling against NERDC page |
| Farm survey and planning | T1 W4–5 Farm Surveying and Planning of Farmstead | Strong overlap |
| Nursery establishment | No distinct current unit | New/unclear coverage |
| Weed management | T3 W1–2 Common Farm Weeds | Strong overlap; compare control methods and evaluation |
| Agricultural pollution | T1 W7 environmental factors; T1 W10 farming practices | Partial/unclear; verify pollution sources, effects and prevention |
| Plant nutrients and nutrient cycling | T1 W8–9 Plant Nutrients and Nutrient Cycles | Strong overlap; detailed outcomes and diagrams still require review |
| Classification of selected crops | No distinct current unit | New/unclear coverage |
| Cultivation of selected crops | No distinct current unit | New/unclear coverage |
| Factors Affecting Crop Production | T1 W7 Environmental Factors Affecting Agricultural Production | Strong overlap, but compare the NERDC crop-production framing and performance objectives |
| Pasture and forage crops | T2 W1–2 Pasture and Forage Crops | Strong overlap |
| Crop diseases | T2 W5–6 Crop Diseases | Strong overlap; taxonomy and assessment blockers remain |
| Crop pests | T2 W7–8 Crop Pests; T2 W9 Prevention and Control | Strong overlap; pest table and chemical/IPM blockers remain |
| Irrigation system | T1 W6 Irrigation and Drainage | Strong overlap; separate from drainage for NERDC crosswalk |
| Drainage system | T1 W6 Irrigation and Drainage | Strong overlap; separate from irrigation for NERDC crosswalk |
| Farm machinery and implements | T1 W3 Farm Machinery and Implements | Strong overlap |
| Maintenance practice and measures | T1 W3 Farm Machinery and Implements | Partial; check maintenance objectives and measures explicitly |
| Problems of agricultural mechanization | T1 W3 Farm Machinery and Implements | Partial/unclear; explicit NERDC topic requires review |
| Sources of farm power | T1 W3 Farm Machinery and Implements | Partial; verify all power sources and related objectives |
| Classification of Farm Animals | No distinct current unit | New/unclear coverage |
| Anatomy and physiology of farm animals | No distinct current unit | New/unclear coverage |
| Animal reproduction | No distinct current unit | New/unclear coverage |
| Livestock management | No distinct current unit | New/unclear coverage |
| Animal nutrition | T3 W9–10 Animal Nutrition | Strong overlap |
| Entrepreneurship in agriculture | No distinct current unit | New/unclear coverage |

“Strong overlap” is a title/topic-level screening result, not verified objective coverage. Detailed learning outcomes, performance objectives, knowledge/skills, key competencies/values, learning activities, resources and evaluation guides still need row-by-row review.

## 4. Existing school topics not listed in the NERDC SS2 contents

The current school package includes distinct units for Forest Management, Floriculture, Crop Improvement, Basic Agricultural Economics, and Farm Records and Accounts. Those topic titles do not appear in the 27-topic NERDC SS2 contents list.

This is a curriculum-version difference to resolve with the owner/subject lead. It is not authority to delete those school units, move them to another class/term, or treat them as obsolete. The NERDC PDF does not allocate these topics to a school term/week.

## 5. Immediate blockers and required work

1. Reconcile every NERDC topic-page performance objective and detailed content against the current unit bodies and the exact legacy school-source material.
2. Resolve the 23-page TOC/footer offset and use the printed topic-page footer plus PDF page number as the source locator.
3. Identify explicit new/unclear coverage for nursery establishment, crop classification/cultivation, animal production topics and agricultural entrepreneurship.
4. Resolve the legacy-only topics with the owner/subject lead; do not silently remove them or infer their new class placement.
5. Complete the existing 46 delivery-blocking open items, including subject-specialist corrections, source assessment answer/mark reconciliation, practical safety, asset rights and teacher approvals.
6. Keep package status PENDING and all units DRAFT until actual approval and verification evidence is recorded.

## 6. Sequence

The live SS23 checkpoint explicitly requires Agricultural Science to pass its source-fidelity, assessment, practical/safety, rights, specialist-correction and teacher-approval gates before SS2 Biology begins. This new NERDC source does not waive those gates. Biology and other subjects remain queued, not started for lesson implementation.

## 7. Topic index

`AGRICULTURAL_SCIENCE_TOPIC_INDEX.csv` preserves all 27 topic names as printed in the TOC, their theme, learning outcome and focal competence as printed on the topic page, the TOC page number, actual topic-page footer and PDF page locator. It records a delta of 0 for topics 1–4 and +1 for topics 5–27. This index is an extraction aid; performance objectives, detailed knowledge/skills, competencies/values, teaching activities, resources and evaluation guide still require page-by-page verification against the PDF page images.
