# SS2 Agricultural Science — package and assessment gap audit (2026-12-23)

**Branch:** `curriculum/ss2-nerdc-source-intake-20261222`  
**Pull request:** [#1244](https://github.com/PDS-David/sts-school-app/pull/1244) — merged to `master` as a source-audit/corrective-planning checkpoint; the package remains `PENDING` and is not approved for student delivery  
**Package:** `backend/src/db/ss23/subjects/agricultural-science.json`  
**Purpose:** implementation-stage inventory of the current package; this is not approval or student-delivery clearance.

## 1. Current package inventory

The current branch package contains:

| Area | Count | Interpretation |
|---|---:|---|
| Lesson units | 19 | All remain `DRAFT`; content approval is `PENDING`; verification is `DEFERRED`. |
| Practice items | 195 | 128 retain the historical `ORIGINAL_SOURCE` question-origin label; 67 are explicitly `AUTHORED_SUPPLEMENT`. |
| Answer origins | 195 authored supplements | The answers, explanations and marking guides are authored; they are not certified as verbatim school-source answer keys. |
| Coverage records | 116 | These include school-source mappings, external-reference mappings and issue/asset records; they are not 116 NERDC performance objectives. |
| Coverage records marked `PARTIAL` | 25 | Evidence gaps remain. |
| Coverage records marked `UNRESOLVED` | 5 | Decisions or technical reconciliation remain open. |
| Coverage records marked `MARKER` | 4 | Administrative/source markers, not completed lesson objectives. |
| Open items | 48 | These remain explicit blockers or review actions. |
| Registered assets | 52 | Registration does not itself establish that an asset is rights-cleared or approved for student use. |
| External reference records | 48 | Factual references support technical reconciliation; they do not substitute for subject-lead review. |

A structural check of all 195 practice records found no missing ID, question, answer, numeric mark total or mark-by-mark allocation whose sum differs from the stated marks. This is a data-shape check only; it does not certify subject accuracy, source fidelity or assessment validity.

## 2. Source-fidelity limitation

The revised-curriculum `SS2.zip` and the legacy school-source archive are separate collections. The three legacy Agricultural Science DOC files were recovered from the Library archive `SSS 2-20260507T072840Z-3-001.zip` (archive SHA-256 `a97506c7f030a6e9604a13ae0aab30f59563a1473ec682f647459549dd9e1153`). Each extracted member's byte count and SHA-256 independently match `backend/src/db/ss23/sourceRegistry.json`; see `AGRICULTURAL_SCIENCE_LEGACY_SOURCE_VISUAL_REVIEW_20261223.md` and `AGRICULTURAL_SCIENCE_ASSESSMENT_SOURCE_INVENTORY.md`.

Accordingly:

- The 128 questions carrying the legacy `ORIGINAL_SOURCE` label are now **verifiable against available source bytes**, but they are not all page-by-page verified. Only First Term printed pp.8–11 and Third Term printed pp.12–16 were visually inspected in the current pass; Second Term and the remaining pages still need comparison.
- The archive/member hashes and byte counts are independently reverified and match the source registry; this establishes source availability and identity, not question-level fidelity.
- The 195 authored answer records are authored model answers and marking guides, not recovered original school answer keys.
- Where a source stimulus is available and visually verified, use its actual values and preserve source inconsistencies; authored question wording, answer explanations and rubrics must remain clearly labelled `AUTHORED_SUPPLEMENT`. Where a source stimulus is not available or not yet verified, provide a self-contained authored equivalent with all required data/table/diagram and never present it as a source transcription.
- Do not fabricate original wording, page references, image contents or source provenance.

## 3. Delivery and curriculum interpretation

The package has 19 units against a 27-topic, 108-performance-objective NERDC curriculum. Eight units form the more detailed first-term package sequence; the remaining eleven later-term units are short candidate units, generally carrying only a small practice set. Their presence is not evidence that the complete topic content, practical skills or assessment coverage has been implemented.

The objective matrix and five objective-evidence reviews remain the controlling audit records. A candidate topic title or a coverage row marked `SUPPORTED` does not, by itself, close an objective. Closure still requires a precise lesson locator, objective-specific teaching evidence, appropriate practical/activity evidence where required, and a matching assessment with a reviewed answer and marking guide.

## 4. Assessment and implementation priorities

1. **First-term assessment reconciliation:** verify the question-to-objective map for each existing unit; ensure each question is self-contained and that no student-facing item depends on an absent diagram, table or unprovided page.
2. **Unresolved source-dependent item:** retain the malformed Week 4–5 question as ungraded/unresolved; do not infer its intended wording.
3. **Later-term coverage:** convert the detailed corrective lesson drafts into package-ready units and assessments only after technical checks, preserving their unsequenced status until school term/week placement is confirmed.
4. **Specialist-sensitive assessment:** keep crop disease, pest identification/control, pasture species, animal nutrition and practical tasks blocked pending appropriate subject/technical review.
5. **Rights and safety:** exclude watermarked or third-party figures from student delivery unless reuse rights are documented; keep hazardous machinery, chemical handling and veterinary procedures within the existing supervision restrictions.
6. **Package validation:** rerun package schema, integrity, source-validation and student-delivery tests after each package change. Do not change any unit to approved/verified or enable delivery merely because automated checks pass.

## 5. Verification status at this checkpoint

At the latest observed PR head, `ce7006e77d399eac2be7794c7284a626962cb364`, the SS23 package contract tests and SS23 package integrity gate had completed successfully. The combined teacher workflow validation was still in progress, and SS2/SS3 source validation was pending. These are not yet a complete green check set.

**Disposition:** keep PR #1244 open and draft; keep the package `PENDING`, all units `DRAFT`, and student delivery disabled. No merge or deployment is authorised by this audit.

## 6. NERDC objective-to-lesson status baseline

The 108-objective matrix classifies the 27 NERDC topics as follows:

| Matrix disposition | Topics | Performance objectives |
|---|---:|---:|
| Candidate — not verified | 13 | 59 |
| Partial — gap | 6 | 19 |
| Uncovered | 8 | 30 |
| **Total** | **27** | **108** |

These are the matrix's preliminary topic-level dispositions, not a fresh claim that each individual objective has been verified in the package. In particular, the 59 candidate objectives still require lesson-body, activity/practical and assessment inspection. The 30 uncovered objectives need distinct lesson coverage, while the 19 partial objectives need completion of specific gaps. The package currently has 19 units, but the count must not be interpreted as one complete unit per NERDC topic.

The next implementation sequence is therefore: (a) complete objective-by-objective verification for the 13 candidate topics, (b) close partial-topic content and assessment gaps, and (c) prepare distinct package-ready lesson units for the eight uncovered topics, without assigning new term/week placement until the school owner confirms sequencing.

## 7. Assessment reconciliation completed in this pass

The later-term assessment records were inspected at question level. All 45 Second- and Third-Term practice records are authored supplements, not verbatim transcriptions. Their question and answer locators, and their school-source provenance locators, have now been normalised to say explicitly that they are aligned to the topic/week only; the unavailable school DOC does not support a claim of original question wording, printed-page verification or recovered answer-key wording.

Four assessment records have been reconciled as authored supplements, with the recovered source now used where selected source data were visually verified:

- **Third Term, Weeks 5–6 — marginal and average product:** the package question now includes the complete legacy fertiliser/yield table (printed pp.12–13) and calculates MP/AP from its actual values. The separate worker/output exercise remains an authored example.
- **Third Term, Weeks 5–6 — fertiliser productivity:** the calculation is self-contained and uses the source's verified values and units.
- **Third Term, Weeks 5–6 — diminishing returns:** the structured assessment contains five newly authored equivalent MCQs for the concepts in the source Weekend Assignment, plus a calculation using verified table values; it does not reproduce the source stems/options.
- **Third Term, Weeks 7–8 — farm accounts:** the package assessment now uses the visually inspected Segun Farms debit/credit figures (printed pp.14–15), calculates expenses of ₦2,200, credits of ₦3,800 and net profit of ₦1,600, and explicitly preserves the source's “Sales of Eggs”/“Sales of spent layers” and “stick”/“stock” wording issues.

The questions, answer explanations and rubrics are authored supplements, not recovered school answer keys. Values and printed labels are source-derived only where the cited pages were visually inspected. Remaining source pages and question records still require comparison.

### First-term source-dependent assessment points retained for review

- The soil sedimentation question refers to a labelled jar diagram. A school-authored SVG is registered in the package and contains the requested layers; the asset is implemented as a file but its content approval and verification remain pending. It is not the absent source figure.
- The soil-profile horizon question has a conflict between the written expected answer (A horizon) and figures showing an O organic horizon. It remains unresolved for teacher reconciliation; no single answer is being silently imposed.
- The soil-composition question preserves the source's 45/25/25/5 figures but flags the 5% "living organisms" label against the commonly used mineral-soil model. Subject-lead direction is still required.
- The legacy First Term DOC is available and hash-matched to the registry. Printed pp.8–11 were visually inspected; the sedimentation prompt on p.11 is present but the source does not contain a jar diagram. The package SVG remains an authored teaching aid. The other First-Term questions/pages have not all been compared, so their source labels and locators are not blanket proof of fidelity.

The schema requires authored answer explanations and marking criteria to total the declared marks. The package was restructured without changing lesson approval, implementation or verification states. Automated CI validation is required to confirm the edited package; successful structural checks alone will not clear subject, safety, rights or owner approval gates.

A further nine later-term assessment bundles were converted from answer keys that referred to missing source multiple-choice stems/options into self-contained authored structured questions:

- Second Term: pasture/forage; forest management; floriculture; crop diseases; crop pests; pest control.
- Third Term: weeds; crop improvement; animal nutrition.

The revised questions state the task directly, provide any data needed, include authored answers and retain mark totals/rubrics. They no longer ask students to answer unseen source MCQs or memorise source answer letters. The unresolved botanical spelling and classification issues, disease taxonomy review, pest-control registration/safety review and animal-nutrition specialist review remain open; the new question wording does not close those technical gates.

## 8. Package-level structural check after assessment edits

A fresh structural pass over the edited package found:

- 19 units and 195 practice items remain present.
- All 195 question IDs are unique.
- Every item has a non-empty question, answer and substantive explanation.
- Every mark-by-mark rubric sums exactly to the declared item mark total.
- Every practice provenance reference resolves to a registered source with a matching recorded SHA-256, class and term.
- Every `ORIGINAL_SOURCE`-labelled item has an `ORIGINAL_SOURCE` provenance reference.
- Package remains `PENDING`; all 19 units remain `DRAFT`, approval `PENDING`, verification `DEFERRED`; 48 open items remain.

This is an independent structural consistency check, not execution of the repository's Zod schema tests, source-integrity gate or full CI suite.

At the latest head `7484bb8065e88e44f49d6db2d5e4c63e31d997e9`, GitHub Actions had created the SS23 package contract, SS23 package integrity, SS1 package integrity, combined teacher workflow, JSS3 asset and SS2/SS3 source-validation runs, all still pending when checked. No green CI result is claimed at this checkpoint.

## 9. Technical consistency review and updated blocker count

The draft technical corrections and the remaining subject-specialist, safety and rights gates are consolidated in [`AGRICULTURAL_SCIENCE_TECHNICAL_CONSISTENCY_REVIEW_20261223.md`](AGRICULTURAL_SCIENCE_TECHNICAL_CONSISTENCY_REVIEW_20261223.md).

A new blocker, `AG2-T2-PASTURE-SPECIES`, was added because the botanical identity and local suitability of the pasture grass/legume list cannot be safely inferred from the unavailable school DOC. The assessment now uses common names only and asks for specialist verification before any planting recommendation. The package now has **48 open items**.

A repeat structural check after the latest package edit confirms 19 units, 195 practice items, 195 unique question IDs, matching mark totals and valid registered provenance references. Package and unit states remain unchanged: `PENDING`, `DRAFT`, `PENDING` approval and `DEFERRED` verification.

At PR head `effaa17c64d3d736d6124e17ce7deafb021097d0`, GitHub Actions had queued/pending the available workflow runs. No formal test or integrity-gate success is claimed yet.

## 10. Practical, visual, safety and rights checkpoint

The 52 registered assets comprise 42 source-derived assets with reuse `PENDING` and 10 original authored SVGs with reuse `PERMITTED`. All 52 remain content-approval `PENDING` and verification `DEFERRED`; none is cleared for student delivery. The practical/asset restrictions and area-by-area review are recorded in [`AGRICULTURAL_SCIENCE_PRACTICAL_VISUAL_SAFETY_RIGHTS_REVIEW_20261223.md`](AGRICULTURAL_SCIENCE_PRACTICAL_VISUAL_SAFETY_RIGHTS_REVIEW_20261223.md).

The review distinguishes lesson descriptions from demonstrated learner competence. Soil tests, sprinkler use, nursery transplanting, machinery maintenance, feed formulation and disease/pest identification each require approved procedures, apparatus, safety controls and observable assessment evidence. No practical or visual asset is cleared by the present audit.

## 10. Full package practice-item mapping reconciliation

All **195 package practice items** now have an item-level assessment disposition in the 19 term/week assessment-map documents:

| Term | Assessment-map files | Practice items mapped |
|---|---:|---:|
| First Term | 8 | 150 |
| Second Term | 6 | 24 |
| Third Term | 5 | 21 |
| **Total** | **19** | **195** |

A direct ID-set comparison found 195 unique package practice IDs, 195 unique mapped IDs, no package item without a map row and no map row pointing to a nonexistent package item. The map rows distinguish direct NERDC evidence, supporting evidence, partial evidence, legacy/enrichment and items that remain unverified; mapping presence does not mean that every objective is fully assessed or approved.

The four affected maps were reconciled after the latest question edits: pasture uses common-name examples with an explicit species-verification gate; crop pests now distinguish mouthpart anatomy from feeding damage; agricultural economics calculations include complete authored data; and the farm-accounts question contains its complete scenario rather than relying on an absent source table.

A repository test now asserts this 195-to-195 item-level mapping. Formal CI remains the final executable confirmation.


## 2026-12-23 draft correction — soil composition

The Week 1 soil lesson body and authored assessment now distinguish the revised NERDC component list from the legacy school-source wording. The NERDC page lists mineral matter, organic matter, soil air and soil water without prescribing percentages. The approximate mineral-topsoil model is presented as 45% mineral matter, 5% organic matter, 25% water and 25% air; the legacy “5% living organisms” label remains documented as a source discrepancy. Coverage `COV-SS2-AG-T1-COMPOSITION` remains `UNRESOLVED` and open item `AG2-T1-SOIL-COMPOSITION` still blocks delivery pending subject-lead approval. No unit approval, verification or student release was granted.
