# SS2 Agricultural Science — legacy source visual review (2026-12-23)

**Repository:** `PDS-David/sts-school-app`  
**Pull request:** [#1244](https://github.com/PDS-David/sts-school-app/pull/1244)  
**Scope:** Verify the availability of three owner-supplied legacy school DOC files and visually inspect selected pages relevant to soil sedimentation, agricultural economics, and farm records/accounts. This is not a complete page-by-page verification of all 128 original-source-labelled questions.

## 1. Source archive and hash verification

The October 2025 revised-curriculum `SS2.zip` (31 NERDC PDFs) and the legacy school-source archive are separate collections. The legacy archive was found in the user's Library as `SSS 2-20260507T072840Z-3-001.zip`.

- Archive SHA-256: `a97506c7f030a6e9604a13ae0aab30f59563a1473ec682f647459549dd9e1153`
- The archive SHA-256 matches the value already recorded in `docs/ss23/subjects/agricultural-science/SOURCE_MAP.json`.
- Each of the three Agricultural Science DOC members was extracted and independently re-hashed. All byte counts and SHA-256 values match `backend/src/db/ss23/sourceRegistry.json`.

| Term | Archive member | Bytes | SHA-256 |
|---|---|---:|---|
| First Term | `SSS 2/1st Term SS2_/1ST TERM S2 AGRICULTURAL SCIENCE.doc` | 10,759,168 | `225f920d3751892fcdd870b7c2bfb35ed6d773e70f317a60e72c07445e621316` |
| Second Term | `SSS 2/2nd Term SS2_/2ND TERM S2 AGRICULTURAL SCIENCE.doc` | 344,064 | `cd612ad10f404af75ceb55b288d606e49ab534388dda2151239b9114180f82b5` |
| Third Term | `SSS 2/3rd Term SS2_/3RD TERM S2 AGRICULTURAL SCIENCE.doc` | 408,064 | `6abb32818845fa3739f287d2cc3e274149313bfb381074a623a2bce8c02b2811` |

**Correction:** the previous audit statement that the three school DOCs were unavailable was incorrect. It conflated the revised NERDC PDF ZIP with the separate legacy school-source archive. The source DOCs are available; no additional copy is required.

## 2. First Term — soil sedimentation prompt and diagrams

The First Term DOC was converted to PDF for visual inspection. Printed pages 8–11 were reviewed.

- Printed p.8 contains soil-structure images/diagrams (granular, blocky, platy, massive, single-grain and related forms).
- Printed p.10 contains soil-profile illustrations and a soil-profile photograph.
- Printed p.11 lists six soil experiments and includes Section B Q1: “Describe sedimentation experiment with the aid of appropriate diagram.”
- The reviewed source pages do **not** contain a sedimentation-jar diagram. The package's registered jar SVG is therefore an authored teaching aid, not a source-recovered figure.
- Preserve the original source question wording. Keep the SVG labelled as an authored supplement and its content approval/verification pending.

## 3. Third Term — agricultural economics

Third Term printed pp.12–13 were visually inspected.

### Source table (printed pp.12–13)

| Fertiliser input (bags) | 0 | 4 | 8 | 12 | 16 | 20 | 24 | 28 | 32 | 36 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Maize yield (kg) | 8 | 24 | 48 | 80 | 120 | 150 | 170 | 180 | 180 | 170 |

Calculated marginal product per additional bag for inputs 4–36 is **4, 6, 8, 10, 7.5, 5, 2.5, 0, −2.5 kg/bag**. Marginal product at zero input is undefined.

Calculated average product at inputs 4–36 is **6, 6, 6.67, 7.5, 7.5, 7.08, 6.43, 5.63, 4.72 kg/bag**. Average product at zero input is undefined.

The source also includes a graph demonstrating the law of diminishing returns and a theory task to complete the MP/AP rows.

### Weekend Assignment MCQs (printed pp.12–13)

The five source stems/options are:

1. “The higher the price, the ____ the quantity demanded” — A. higher; B. lower; C. up; D. down.
2. “Increase in population will lead to _____ demand” — A. high; B. low; C. medium; D. long.
3. “The real cost of an item is the ____” — A. cost of forgone alternative; B. amount spent to acquire the item; C. cost of substitute item; D. money cost of the item.
4. “Short run in production refers to ____” — A. a period in which there is at least one fixed factor of production; B. a period in which there is at least one variable factor of production; C. a period in which there is no fixed factor of production; D. a period in which there is variable factor of production.
5. “An example of variable input in poultry production is?” — A. Land; B. Feed; C. Fertilizer or manure; D. Incubator.

The source wording is preserved above, including the similar B/D wording in question 4. Do not silently rewrite source options; flag the ambiguity for subject-lead review. The supported answer key is 1-B, 2-A, 3-A, 4-A, 5-B.

## 4. Third Term — farm records and accounts

Third Term printed pp.14–16 were visually inspected.

### Segun Farms P&L example (printed pp.14–15)

The preceding data list on p.14 includes:

- Cost of feed ₦500; cost of drugs ₦200.
- Sales of Eggs ₦2,000; eggs for domestic use ₦200.
- Loss due to mortality ₦300; “Value of stick left” ₦600.
- Farm wages ₦400; sales of spent layers ₦1,000.
- Transportation cost ₦300; depreciation ₦200; electricity bill ₦300.
- Net profit ₦1,600.

The solution table on p.15 shows:

| Debit item | ₦ | Credit item (as printed) | ₦ |
|---|---:|---|---:|
| Cost of feed | 500 | Sales of spent layers | 2,000 |
| Cost of drugs | 200 | Eggs for domestic use | 200 |
| Loss due to mortality | 300 | Value of stick left | 600 |
| Farm wages | 400 | Sales of spent layers | 1,000 |
| Transportation cost | 300 |  |  |
| Depreciation | 200 |  |  |
| Electricity bill | 300 |  |  |
| Net profit | 1,600 |  |  |
| **Grand total** | **3,800** | **Grand total** | **3,800** |

**Source inconsistencies to preserve:**
- The p.14 data list says the ₦2,000 receipt is “Sales of Eggs”, while the p.15 P&L credit table labels that same ₦2,000 line “Sales of spent layers”. This is an internal source inconsistency; do not silently correct it.
- The source prints “Value of stick left” for ₦600. “Stock left” may have been intended, but that correction is not verified; retain the printed phrase and request subject-lead disposition.

### Depreciation (printed p.16)

The source gives total depreciation = cost price − salvage value and annual depreciation = (cost price − salvage value) ÷ number of years in use. Its plough example uses cost ₦6,000, salvage value ₦1,000 and useful life of five years: total depreciation ₦5,000 and annual depreciation ₦1,000.

## 5. Required package correction and limits

The package currently has authored economics and farm-account assessment items that were created while the school DOCs were believed unavailable. Their current worker/output example and farm asset/liability scenario should not be represented as school-source data. The package should use the verified source table and Segun Farms data where the lesson intends to assess those source examples; the question wrapper and model answers/marking may remain clearly labelled authored supplements.

The five source-linked stimulus points are now understood:
- The soil prompt's original source does not supply a jar diagram; retain the package's authored SVG as a separate teaching aid.
- The economics source table and all five source MCQs are available on pp.12–13.
- The Segun Farms P&L data/table is available on pp.14–15, with the two source-label issues above.

This review verifies only the specified pages. The other source pages, the remaining original-source-labelled questions, all answer keys, NERDC objective mapping, practical evidence, asset rights and subject-lead approvals remain open. The package remains `PENDING`; all units remain `DRAFT`; verification remains `DEFERRED`; student delivery remains disabled.
