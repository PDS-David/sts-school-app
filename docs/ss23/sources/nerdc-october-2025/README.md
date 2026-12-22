# SS2 October 2025 NERDC source intake

**Received:** 2026-12-22  
**Archive:** owner-uploaded `SS2.zip`  
**Archive SHA-256:** `16be992d5bb390744be23db58b5c0c4ee239dc41d85cde61fbdd0533a1388db7`

## Intake verification

- 31 PDF files; all 31 extracted successfully.
- 1,122 PDF pages.
- 4,448,873 characters extracted using `pdftotext -layout`; all files produced non-empty text.
- 31 per-file SHA-256 values and byte counts are recorded in `manifest.csv`.
- 696 pages contain a subject curriculum theme and topic-table structure. A first-pass column extraction found 611 candidate topic labels; 85 pages are continuation pages or did not yield a reliable first-column label. These are page-level locator counts, **not a verified count of unique curriculum topics**.
- Contents-page locators are recorded in the manifest. Some tables span a continuation page.

The original PDFs are not copied into the repository by this intake. The manifest fingerprints identify the owner-supplied files without redistributing them.

## Relationship to existing SS2 materials

The repository's legacy SS2 source register contains 61 source members across 21 subject slugs. The new NERDC set has 16 exact subject-name overlaps with that legacy register:

Agricultural Science, Biology, Catering and Craft Practice, Chemistry, Commerce, Economics, English, Financial Accounting, Food and Nutrition, French, Geography, Government, Literature-in-English, Mathematics, Physics, and Technical Drawing.

One mapping is a candidate alias only: **Citizenship and Heritage Studies** may relate to the existing **Civic Education** package/source slug. It is not silently treated as an exact subject equivalence.

Fourteen NERDC subjects have no exact subject match in the legacy source register: Christian Religious Studies, Digital Technologies, Health Education, Home Management, Islamic Studies, Marketing, Nigerian History, Computer Hardware and GSM Repairs, Beauty and Cosmetology, Crop Production and Horticulture, Livestock Production, Solar PV Systems, Fashion Design and Garment Making, and Visual Arts.

The legacy source register has known source-availability and identity issues that remain in force until independently resolved: Catering Craft has only one SS2 term source (Term 2); Technical Drawing has only Terms 2 and 3; the apparent SS2 Food and Nutrition Term 2 duplicate is actually identical to Term 1 and carries a First-Term header; and SS2 Geography Term 2 has a document-header SS3 mismatch. The new NERDC PDFs do not silently repair or replace those legacy source records.

## Existing SS2 package snapshot on master

All seven existing packages are `PENDING`; their units remain drafts and none is cleared for student delivery.

| Package | Units (T1/T2/T3) | Coverage rows | Open items | Blocking |
|---|---:|---:|---:|---:|
| Agricultural Science | 19 (8/6/5) | 116 | 47 | 46 |
| Biology | 25 (9/8/8) | 38 | 7 | 7 |
| Chemistry | 28 (10/9/9) | 28 | 4 | 4 |
| Civic Education | 26 (9/9/8) | 8 | 7 | 7 |
| Government | 30 (10/10/10) | 6 | 7 | 7 |
| Mathematics | 31 (10/11/10) | 35 | 9 | 9 |
| Physics | 26 (8/8/10) | 29 | 3 | 3 |

The six exact package overlaps are Agricultural Science, Biology, Chemistry, Government, Mathematics and Physics. Citizenship and Heritage Studies/Civic Education is the one candidate alias. The new PDFs do not alter any package content, approval state, source registry, database, or deployment.

## Source cover and identity review flags

- Citizenship and Heritage Studies, Commerce, and Digital Technologies have cover-series wording **“NEW REVISED BASIC EDUCATION CURRICULUM”** while their cover class labels say SSS 2. Preserve the printed wording and request source-owner confirmation before classifying the discrepancy.
- The Citizenship and Heritage Studies and Commerce covers are copyright September 2025; Geography is also September 2025. The other supplied covers are October 2025.
- The Fashion Design and Garment Making cover prints **“FAHION”**. The manifest preserves the printed cover line and uses the filename/title-page subject candidate separately.
- The Nigerian History filename says Nigerian History, while the cover title line says **“HISTORY SSS 2”**.
- Solar's cover uses **“SS 2”** rather than the “SSS 2” spelling used by most other PDFs. Its full title is Solar Photovoltaic (PV) System Installation and Maintenance.
- The archive contains no non-PDF files.

These are transcription/identity review flags, not evidence that a document is the wrong curriculum.

## Work boundary and next sequence

This is source receipt, fingerprinting, contents-page location and a first-pass comparison with the existing source/package register. It is **not** an objective-level audit, a term/week timetable, or approval to import content.

The active SS23 checkpoint requires Agricultural Science source-fidelity, assessment, practical/safety, rights and subject-lead approval gates to be completed before starting SS2 Biology. Therefore:

1. Reconcile the new NERDC Agricultural Science SS2 PDF topic pages, outcomes, competencies, teaching activities and evaluation guide against the existing SS2 Agricultural Science package and all three legacy term sources.
2. Resolve source/version and coverage conflicts without inventing week allocations or replacing legacy content silently.
3. Complete the existing Agricultural Science blockers and approval workflow.
4. Only then proceed to Biology and the remaining SS2 subjects in the established sequence.

No new SS2 lessons are authored by this intake. The detailed topic-page extraction and outcome-by-outcome reconciliation remain in progress. `AGRICULTURAL_SCIENCE_CONTENT_COLUMN_REVIEW_01.md` through `_05.md` record page-column comparisons for all 27 topics. `AGRICULTURAL_SCIENCE_108_OBJECTIVE_EVIDENCE_MATRIX.md` assigns stable IDs and preliminary evidence status to all 108 NERDC performance objectives. `AGRICULTURAL_SCIENCE_OBJECTIVE_EVIDENCE_REVIEW_01.md` records the first lesson-body, practical and assessment audit for topics 1–5 (21 objectives); `_02.md` does the same for topics 6–10 (21 objectives); `_03.md` records the lesson-body and assessment audit for topics 11–15 (20 objectives); `_04.md` covers topics 16–21 (22 objectives); `_05.md` covers topics 22–27 (24 objectives). Together the five objective-evidence reviews inspect all 108 NERDC performance objectives against the current lesson bodies, practical sections and assessment records. Both cover competencies, activities, resources and evaluation guides against current school units, and distinguish actual lesson evidence from legacy coverage labels. `AGRICULTURAL_SCIENCE_CORRECTIVE_LESSON_ASSESSMENT_PLAN.md` turns these findings into an unsequenced, objective-linked proposal for corrective lesson, practical and assessment work. `DECISION_SOIL_COMPOSITION_FIVE_PERCENT.md` records the technical finding that the conventional 5% fraction is organic matter, not living organisms, while preserving the subject-lead and package-correction gate. `DECISION_SOIL_PARTICLE_SIZE_CONVENTION.md` identifies the existing school table as International/Atterberg and records why the matching textural triangle must be selected consistently by the subject lead. `DECISION_SOIL_HORIZON_TERMINOLOGY.md` documents the conflict between A–D text and O/A/B/C/R figures and recommends consistent standard horizon labels, with R for bedrock. `DECISION_GYPSUM_AND_SOIL_ACIDITY.md` records that gypsum is not a general liming material for raising soil pH and must be distinguished from agricultural lime and its specialist uses. `DECISION_FERTILIZER_CLASSIFICATION_WORDING.md` preserves the NERDC mismatch between “according to purpose” and “sources, nutrient composition”; the exact purpose categories require subject-lead confirmation. `DECISION_MECHANIZATION_SOLUTIONS_VERB_LEVEL.md` records a two-stage identify-then-describe assessment for the mechanization-solutions objective/evaluation wording difference. `DECISION_NERDC_TOPIC_PAGE_LOCATORS.md` maps the one-page TOC/footer offset for Topics 5–27 and establishes physical PDF page plus printed footer as the source citation convention. `DECISION_CROP_DISEASE_TAXONOMY.md` records the confirmed armyworm/pest and Phytophthora/oomycete distinctions, plus the need for specialist review of the full disease table. `DECISION_CROP_DISEASE_TABLE_RECONCILIATION.md` maps all NERDC Topic 14 crop/disease examples, preserves verified agents and synonyms, and explicitly flags unresolved host/species rows for plant-pathology sign-off. `DECISION_WEED_BOTANICAL_IDENTITIES.md` records a Nigerian-source weed example set and the additional local-name, field-identification and toxicity verification required before student use. `DECISION_CROP_PEST_MOUTHPARTS.md` distinguishes true insect mouthpart types from feeding damage/boring behaviour and records the armyworm cross-reference into the crop-pest topic. `DECISION_CROP_PEST_TABLE_RECONCILIATION.md` maps the NERDC stem-borer, pod-borer, aphid and cocoa-mirid/capsid examples to pest class, mouthpart, damage and economic importance, while leaving exact species/host matches for entomology review. `DECISION_PASTURE_FORAGE_SPECIES.md` reconciles the school's grass/legume names against Kew POWO, preserves synonyms and records the remaining local cultivar and animal-nutrition checks. `DECISION_FEED_FIBRE_AND_ANTIBIOTICS.md` records the 18% dry-matter crude-fibre convention and separates veterinary antibiotics from feed nutrients, pending subject-lead placement and assessment review. `DRAFT_LESSON_ROCK_FORMATION.md` is the first unsequenced authored corrective lesson, with NERDC traceability, safe activity and an assessment/answer guide. `DRAFT_LESSON_NURSERY_ESTABLISHMENT.md` is the second, with site-selection guidance, propagation methods, a safe transplanting procedure, a practical checklist and an authored assessment. `DRAFT_LESSON_AGRICULTURAL_POLLUTION.md` is the third, with source-linked pollution classifications, causes/effects, prevention/control, a safe runoff model and authored assessment. `DRAFT_SUPPLEMENT_PHOSPHORUS_CYCLE_AND_COMPOST_APPLICATION.md` is an unsequenced supplement for Topic 9, adding the missing phosphorus-cycle pathway and a safe, measured compost-application activity with a practical checklist; it does not close the observed-performance objective without a learner record. `DRAFT_LESSON_SELECTED_CROP_CLASSIFICATION.md` is the fourth, with separate use, life-cycle and monocot/dicot classification bases and an authored assessment. `DRAFT_LESSON_CULTIVATION_SELECTED_CROPS.md` is the fifth, using maize and cassava case studies to cover agronomical requirements, land preparation, propagation and responsible input management; it preserves the NERDC agrochemical/agronomical wording issue. `DRAFT_SUPPLEMENT_SOCIO_ECONOMIC_CROP_FACTORS.md` supplements the existing crop-production factors lesson with the five NERDC socio-economic factors and an authored case-based assessment. `DRAFT_SUPPLEMENT_PASTURE_IDENTIFICATION_ESTABLISHMENT.md` supplements the T2 pasture lesson with POWO-reconciled grass/legume names, a local identification activity and an establishment sequence; local specimen, cultivar, feed-safety and management review remain open. `DRAFT_SUPPLEMENT_IRRIGATION_SPRINKLER_PRACTICAL.md` supplements T1 W6 with a full method comparison, irrigation problems and a safe low-pressure sprinkler observation checklist; actual learner performance and irrigation-specialist approval remain required. `DRAFT_SUPPLEMENT_DRAINAGE_COMPARISON_PRACTICAL.md` provides a separate surface/subsurface drainage comparison and a clean-water tray model; it does not claim field drainage construction competence. `DRAFT_SUPPLEMENT_IMPLEMENT_IDENTIFICATION_MAINTENANCE.md` adds implement identification, a conceptual isolated attachment/adjustment sequence and a safe maintenance inspection checklist; it does not authorise learner operation or coupling of powered machinery. `DRAFT_SUPPLEMENT_MACHINERY_MAINTENANCE_SAFETY.md` separately addresses cleaning, sharpening, lubrication, tightening, adjustment, maintenance records and safety; sharp-tool and powered servicing remain competent-adult tasks. `DRAFT_LESSON_SOURCES_FARM_POWER.md` adds the missing human, animal and solar power comparisons alongside mechanical power, with task-selection assessment and a safe demonstration boundary. `DRAFT_LESSON_PROBLEMS_AGRICULTURAL_MECHANIZATION.md` is an unsequenced draft for the uncovered mechanization-problems topic, with problem categories, productivity effects, context-appropriate solutions and an authored assessment. `DRAFT_SUPPLEMENT_SOURCES_FARM_POWER.md` supplements the existing farm-machinery lesson with human, animal, mechanical and solar power sources, a comparative table, a safe demonstration checklist and an authored assessment. `DRAFT_LESSON_CLASSIFICATION_FARM_ANIMALS.md` is an unsequenced new lesson covering the four NERDC classification bases, importance and challenges, with an authored assessment. `DRAFT_LESSON_ANATOMY_PHYSIOLOGY_FARM_ANIMALS.md` is an unsequenced draft using labelled diagrams/models and simulated physiological records, with no learner-led live-animal measurements. `DRAFT_LESSON_ANIMAL_REPRODUCTION.md` is an unsequenced draft covering reproductive organs, process, lactation/colostrum and reproductive factors, using diagrams and sequencing activities rather than live breeding or invasive work. `DRAFT_LESSON_LIVESTOCK_MANAGEMENT.md` is an unsequenced draft covering ruminant/non-ruminant management, welfare, housing, feeding, biosecurity and professional boundaries for veterinary procedures. It preserves unresolved source/technical decisions, legacy-only topics, rights/safety gates and the rule that no term/week allocation is inferred.

## First subject reconciliation — Agricultural Science

The first detailed subject pass is recorded in `AGRICULTURAL_SCIENCE_RECONCILIATION.md`. The NERDC contents list contains 27 topics. Its TOC page references are one page ahead of the printed topic-page footers for topics 5–27 (23 of 27 topics); the topic pages themselves are present. The existing school package has 19 draft units, 116 coverage rows, 47 open items (46 blocking), and remains PENDING. The crosswalk identifies strong overlaps, partial/new topic areas and five school-package topic titles not listed in the NERDC SS2 contents. No package content or approval state was changed.

The companion `AGRICULTURAL_SCIENCE_TOPIC_INDEX.csv` records all 27 NERDC topic titles, themes, learning outcomes, focal competences, PDF pages, printed footer numbers and TOC/footer offsets. It preserves the exact header wording and makes the one-page offset machine-checkable.
