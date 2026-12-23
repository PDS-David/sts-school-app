# SS1 Food and Nutrition — October 2025 NERDC performance-objective crosswalk

**NERDC source:** `NERDC-FOOD&NUT-SS1-curriculum.pdf`  
**PDF SHA-256:** `bf1af409679ac22004c5d12e46d8040cebb9b701179b8b9d8db15fd103ec6e11`  
**Source pages:** PDF 13–22; printed topic footers 1–11 (some topic tables continue across pages).  
**Existing package inspected:** `backend/src/db/ss1/subjects/food-and-nutrition.json` on master `17fcd2d31fc15fe74624a4b0eafaf7692446dce1`.

## 1. Scope and evidence standard

This working register transcribes the performance objectives for all seven NERDC topics. The seven topic pages contain **33 performance-objective statements**. Text is normalized for line wrapping. The original PDF has multi-page topic tables and column continuation; rendered page images for all seven topic groups have now been inspected. The objective lists were independently counted from the PDF text layer by topic and matched to the crosswalk, with the repeated Food Preparation page treated as a duplicate rather than a second objective set. This verifies topic-page count structure, not yet every transcribed word or equivalence to legacy lesson text, package coverage, assessments and lesson bodies; those comparisons remain separate work.

A candidate source match is not proof of lesson coverage. The current school package has no authored lessons, and its existing coverage records are legacy-source index entries only. The three legacy source-member hashes now match the package records, but objective-level lesson and practical assessment equivalence remains unverified.

**Current package snapshot on master**
- Package status: `PENDING`.
- Authored lessons: **0**.
- Coverage rows: 36 (21 `PARTIAL`, 14 `UNRESOLVED`, 1 `MARKER`).
- Open items: 12, of which 10 are delivery-blocking.
- First- and Third-Term source alias approvals remain pending.
- Week One and Week Three have no lessons; source assessment gaps and factual claims remain open. No package verification or student delivery is claimed.

## Source-page visual and objective-count check — 2026-12-22

All seven topic groups and their physical source pages were visually inspected. The source and crosswalk objective counts match for every topic.

| Topic | Printed footer / PDF page(s) | Source objectives | Crosswalk objectives |
|---:|---|---:|---:|
| 1 | 1 / 13 | 6 | 6 |
| 2 | 3 / 14 | 7 | 7 |
| 3 | 4 / 15 | 4 | 4 |
| 4 | 5 / 16–17 | 4 | 4 |
| 5 | 6–7 / 18–19 | 4 | 4 |
| 6 | 8–9 / 20–21 | 4 | 4 |
| 7 | 10–11 / 22–23 | 4 | 4 |
| **Total** | **7 topic groups** | **33** | **33** |

**Duplicate-page finding:** PDF pages 20 and 21 reproduce the same Food Preparation table and objective list, with printed footers 8 and 9 respectively. The second page is not an additional objective set. The separate Cooking Methods and Serving topic begins on PDF page 22 (printed footer 10), with its table continuing on PDF page 23.

This check confirms topic-page objective counts and source-page locators. It does not replace a word-for-word transcription check or the separate objective-to-legacy-lesson, package-coverage and assessment evidence review.

## Legacy source archive and scheme/body verification — 2026-12-22

The original 61-member legacy archive was inspected. Its SHA-256 is `024487129a86c3a89e55293b3ad71b0dfe8b8969ea55bbc64dbfdc17565c9a3e`. The three Food and Nutrition source members below were extracted and independently hashed; each hash matches the corresponding `sources[]` record in the current `food-and-nutrition.json` package on `master`.

| Term | Exact archive member | Package source ID | SHA-256 match |
|---|---|---|---|
| First | `SSS 1/1st Term SS1_/F _ N.docx` | `SS1-SRC-de2cdd0b85f6` | `398b0e1f1383e88f7d71148253f8466fbfed95fefdca068907b5ba35083f4ff7` |
| Second | `SSS 1/2nd Term SS1_/F _ N.docx` | `SS1-SRC-0579303326ae` | `ba05f9778cb70c628fc4743e549191d3270b91cd95f1883419ad050d64e93a20` |
| Third | `SSS 1/3rd Term SS1_/FOOD _ NUTRITION.docx` | `SS1-SRC-136db891415d` | `13f16ea0b3b0456275e9d0841d4725a01fa459da50b12c6e1cfb957dd9415dee` |

**Scheme/body findings:**

- **First Term:** the source covers introduction/importance of food and nutrition, career opportunities, relationships with other subjects, macro- and micronutrients (including carbohydrates, proteins, fats/oils and vitamins), and subsequent nutrient topics. The corresponding week sections are present.
- **Second Term:** the document explicitly labels itself “SIGMA TERM (2nd) — FOOD AND NUTRITION”. Its scheme covers scientific study/measurement of food, food tests, meal planning, reproductive health, malnutrition, kitchen management/layout/equipment, cleaning agents, kitchen safety and hygiene. Reproductive-health and malnutrition material is retained as source content; its precise relationship to the revised topic outcomes requires objective-level review rather than automatic mapping.
- **Third Term:** the source covers food hygiene and food-borne disease, cooking methods, cereals/grains, legumes/pulses, practical cooking, vegetables, fruits and meat cookery. These are candidate sources for the revised food-preparation/cooking topics, not proof of full objective or practical equivalence.

The First-Term source has no explicit subject line and the Third-Term source uses its own subject header; their source-alias approval references remain `PENDING-OWNER`. Hash confirmation and scheme/body inspection do not constitute owner approval, teacher approval or revised-curriculum equivalence.

## 2. Topic-by-topic performance objectives

### 1. Introduction to Foods and Nutrition
- **Locator:** PDF 13; printed footer 1.
- **Theme / outcome:** Food Nutrients for Healthy Living; accurately classify and select locally available foods according to their appropriate nutrient groups.
- **Focal competence:** Applying knowledge of food nutrients based on their composition for healthy meal planning.
- **Performance objectives:**
  1. Explain the meaning and importance of foods and nutrition.
  2. Classify foods based on origin, nutrient content and functions.
  3. Analyse effects of poor nutrition and propose solutions.
  4. Identify the function of foods in the body.
  5. Identify consequences of poor nutrition.
  6. Identify nutrition-related career opportunities.
- **Legacy candidate:** First Term Week One “Introduction to Food and Nutrition”; Weeks Four–Eight nutrient content; Week Two career list; Second Term malnutrition material.
- **Disposition:** **Strong source overlap for meaning, importance, food functions and nutrition-related careers; partial for food classification and nutrition solutions.** No current package lesson exists, and several source health claims require qualified review.

#### First Term Weeks One–Eight / Second Term objective-to-legacy evidence map

| Revised NERDC objective | Legacy source evidence | Disposition |
|---|---|---|
| Explain the meaning and importance of foods and nutrition. | Week One defines food and nutrition and lists the importance of human nutrition, including health, growth/intellectual development and dietary needs. | Direct content overlap; health claims need review. |
| Classify foods based on origin, nutrient content and functions. | Weeks Four–Eight classify macro/micronutrients and describe animal/plant sources and functions. Week One does not provide a clear three-way classification of foods by origin, nutrient content and function. | Partial; the nutrient classification is present, but the full requested food classification is not. |
| Analyse effects of poor nutrition and propose solutions. | Weeks Five–Eight describe selected deficiency consequences; Second Term discusses malnutrition, over-/under-nutrition and related effects. The source does not provide a structured analysis with practical solutions across the full objective. | Partial-to-strong content overlap; solution component needs development. |
| Identify the function of foods in the body. | Week One gives general food functions (energy, growth, tissue repair and regulation); Weeks Four–Eight explain nutrient-specific functions. | Direct content overlap. |
| Identify consequences of poor nutrition. | Weeks Five–Eight describe selected deficiency disorders and effects of excess fat; Second Term includes malnutrition/over- and under-nutrition. | Direct content overlap for examples taught; verify completeness and accuracy. |
| Identify nutrition-related career opportunities. | Week Two lists teaching, dietetics, hospitality/tourism, food science/technology, food engineering, hotel/catering management, research, community/clinical nutrition and media. | Direct list overlap; duties, qualifications and pathways are not explained. |

**Assessment and source-quality evidence:** Week One includes an evaluation question on the importance of nutrition; later nutrient weeks contain questions on sources/functions/deficiencies, and Second Term includes food tests and malnutrition material. No complete answer key or career-pathway assessment is supplied. Several health/nutrient statements in the legacy text (including vitamin-deficiency and vitamin-source claims) require qualified fact review before reuse. The current Food and Nutrition package has no authored lesson for this topic.

### 2. Concept of Food Nutrients
- **Locator:** PDF 14; printed footer 3.
- **Theme / outcome:** Food Nutrients for Healthy Living; explain the basic concept of food nutrients.
- **Focal competence:** Identifying the sources and functions of food nutrients.
- **Performance objectives:**
  1. Explain food and food nutrients.
  2. Identify the various classes of food nutrients.
  3. Discuss sources of food nutrients.
  4. Explain the functions of food nutrients in the body.
  5. Distinguish between nutrient-deficiency and excess disorders.
  6. Select appropriate food based on its nutrients.
  7. Identify diet-related diseases and their prevention.
- **Legacy candidate:** First Term Weeks Four–Eight (basic food nutrients, carbohydrates, proteins, fats/oils, vitamins, minerals and water); Second Term food tests.
- **Disposition:** **Strong legacy-source overlap for classes, sources and functions; partial for excess disorders, food selection and disease prevention.** No current package lesson exists, and multiple nutrient/health claims require fact review.

#### First Term Weeks Four–Eight / Second Term objective-to-legacy evidence map

| Revised NERDC objective | Legacy source evidence | Disposition |
|---|---|---|
| Explain food and food nutrients. | Week One defines food and nutrients; Weeks Four–Eight explain macro- and micronutrients and nutrient groups. | Direct content overlap. |
| Identify the various classes of food nutrients. | The source covers carbohydrates, proteins, fats/oils, vitamins, minerals and water and distinguishes macro/micronutrients. | Direct content overlap; source classification terminology needs review. |
| Discuss sources of food nutrients. | Each nutrient section lists food sources, including grains/tubers, legumes, animal products, oils, fruits, vegetables, dairy and water. Second Term food tests add practical identification of nutrient groups. | Direct content overlap; local examples and accuracy need review. |
| Explain the functions of food nutrients in the body. | Weeks Four–Eight describe energy, growth, tissue repair, immunity, blood formation, bone/teeth development, regulation and other nutrient functions. | Direct content overlap; some claims require qualified review. |
| Distinguish between nutrient-deficiency and excess disorders. | The source describes protein-deficiency disorders (kwashiorkor/marasmus), vitamin/mineral deficiency effects and obesity from excess fat intake. It does not systematically compare deficiency and excess disorders across all nutrient groups. | Partial. |
| Select appropriate food based on its nutrients. | The source provides nutrient-source lists but no structured food-selection scenario or meal-choice activity based on nutrient requirements. | Partial. |
| Identify diet-related diseases and their prevention. | The source names selected deficiency disorders and obesity but does not systematically cover diet-related diseases and prevention strategies. | Partial. |

**Assessment and source-quality evidence:** the source includes questions on nutrient classes, sources, functions and selected deficiency disorders; Second Term food tests provide practical identification. No complete answer key or food-selection/disease-prevention assessment is supplied. Nutrient classifications and health claims (including some vitamin/mineral statements) require qualified fact review before reuse. The current Food and Nutrition package has no authored Concept of Food Nutrients lesson.

### 3. Local Nigerian Foods and Their Nutritive Values
- **Locator:** PDF 15; printed footer 4.
- **Theme / outcome:** Food Nutrients for Healthy Living; explain the basic concept of food nutrients.
- **Focal competence:** Choosing appropriate local foods based on nutritive value.
- **Performance objectives:**
  1. Identify different types of Nigerian foods.
  2. Classify Nigerian foods based on their role in the body.
  3. Explain major nutrients in different types of Nigerian foods.
  4. Relate food-nutrition knowledge to familiar, culturally relevant foods.
- **Legacy candidate:** First Term Weeks Four–Eight nutrient-source lists; Third Term Weeks Four–Ten cereals/grains, legumes/pulses, vegetables, fruits, meat and practical local dishes.
- **Disposition:** **Strong local-food source overlap; partial for explicit nutritive-value analysis.** The legacy sources name many familiar foods and nutrient sources but do not provide a complete food-by-food nutrient-value reference or a systematic role classification.

#### First/Third Term objective-to-legacy evidence map

| Revised NERDC objective | Legacy source evidence | Disposition |
|---|---|---|
| Identify different types of Nigerian foods. | First Term nutrient sections list yam, rice, bread, cassava, maize, cocoyam, millet, plantain, beans, groundnut, fish, meat, poultry, milk, eggs, fruits and vegetables. Third Term covers cereals/grains, legumes/pulses, vegetables, fruits and meat cookery. | Direct source overlap for food examples/groups. |
| Classify Nigerian foods based on their role in the body. | First Term explains nutrient functions and sources; Third Term groups foods by cereals, legumes, vegetables, fruits and meat. The source does not consistently classify the local foods into energy-giving, body-building and protective roles. | Partial. |
| Explain the major nutrients in different types of Nigerian foods. | First Term lists nutrient sources and functions; Third Term names local food groups and preparation examples. It does not provide complete nutrient quantities/values for each Nigerian food. | Partial. |
| Relate food-nutrition knowledge to familiar, culturally relevant foods. | Third Term cooking-method and food-group lessons include local cereals, legumes, vegetables, fruits and meat dishes; First Term examples include common Nigerian staples. | Direct contextual overlap; explicit nutrient analysis for each local dish remains incomplete. |

**Assessment evidence:** the legacy source includes nutrient-source questions, food-group exercises and practical cooking tasks. No complete Nigerian-food nutrient-value chart or assessment requiring learners to classify local foods by body role is supplied. The current Food and Nutrition package has no authored Local Nigerian Foods lesson.

### 4. An Adequate Diet
- **Locator:** PDF 16–17; printed footer 5.
- **Theme / outcome:** Food Nutrients for Healthy Living; describe an adequate diet with its key features, components and influencing factors.
- **Focal competence:** Applying the principles of an adequate diet in promoting good nutrition and health.
- **Performance objectives:**
  1. Explain the meaning and importance of an adequate diet.
  2. Identify the characteristics of an adequate diet.
  3. Identify each component of an adequate diet.
  4. Explain the factors that influence dietary adequacy.
- **Legacy candidate:** First Term Week One factors affecting human nutrition; Weeks Four–Eight nutrient groups; Second Term Week Two food-composition table and Week Four under-/over-nutrition material. The Second Term scheme lists meal planning, but the body only assigns “Read Meal planning” and does not provide the lesson.
- **Disposition:** **Partial legacy-source overlap; no complete adequate-diet lesson.** The sources provide nutrient/RDA context, a balanced-diet reference, nutrition factors and malnutrition, but do not systematically teach all four revised objectives.

#### First Term / Second Term objective-to-legacy evidence map

| Revised NERDC objective | Legacy source evidence | Disposition |
|---|---|---|
| Explain the meaning and importance of an adequate diet. | The source refers to balanced diet, RDA and meal planning for specific groups in the food-composition-table section, but gives no standalone definition of an adequate diet. | Partial. |
| Identify the characteristics of an adequate diet. | Nutrient classes, food-composition tables and balanced-diet references provide context, but the source does not list or explain a complete set of adequate-diet characteristics. | Partial. |
| Identify each component of an adequate diet. | First Term Weeks Four–Eight teach nutrient classes/sources; Second Term food-composition material explains nutrient quantities and RDA comparisons. No complete meal/component framework is taught. | Partial-to-direct nutrient context; complete diet components remain unverified. |
| Explain the factors that influence dietary adequacy. | First Term Week One lists availability, income, seasonality, knowledge/ignorance, storage/preservation and facilities as factors affecting human nutrition. Food-composition material adds soil, variety, animal age/feed, climate and handling/storage factors affecting nutrient values. | Partial: relevant factors are present, but dietary adequacy is not systematically analysed. |

**Assessment and pagination evidence:** the source food-composition section explains comparison of nutrient values and planning meals for groups, and asks learners to state the table's purposes/disadvantages. The Second Term scheme lists meal planning, but the body only assigns it as reading; there is no meal-planning lesson or assessment. The table continues across PDF pages 16–17; both pages were visually checked. The current Food and Nutrition package has no authored Adequate Diet lesson.

### 5. Kitchen Tools/Utensils and Equipment
- **Locator:** PDF 18–19; printed footer 6–7.
- **Theme / outcome:** Culinary Skills Development; identify basic tools/utensils and equipment used in food preparation and cooking.
- **Focal competence:** Selecting and using basic tools/utensils and equipment in food preparation and cooking.
- **Performance objectives:**
  1. Distinguish between kitchen tools, equipment and utensils.
  2. Classify kitchen tools and equipment into cooking equipment and serving utensils with examples.
  3. Identify the correct methods for cleaning, drying and storing various kitchen tools.
  4. Compare the functions, advantages and disadvantages of local and modern utensils.
- **Legacy candidate:** Second Term Weeks Five–Nine “Kitchen Management”, “Kitchen Plans”, “Kitchen Equipment”, “Cleaning Agents and Abrasives” and “Safety in the Kitchen”.
- **Disposition:** **Strong legacy-source overlap for equipment classes, care, cleaning and safety; partial for the revised cooking/serving classification and local-vs-modern utensil comparison.** No current package lesson exists.

#### Second Term Weeks Five–Nine objective-to-legacy evidence map

| Revised NERDC objective | Legacy source evidence | Disposition |
|---|---|---|
| Distinguish between kitchen tools, equipment and utensils. | The source defines kitchen equipment as facilities/tools used in preparation and cooking and distinguishes small, large and mechanical equipment. It does not consistently define the separate terms “tool”, “equipment” and “utensil”. | Partial. |
| Classify kitchen tools and equipment into cooking equipment and serving utensils with examples. | The source lists small equipment (plates, bowls, trays), large equipment (gas/electric cookers, refrigerators) and mechanical equipment (blenders, mixers, mincers, toasters, dishwashers, peelers). It does not organize them specifically into cooking equipment versus serving utensils. | Partial. |
| Identify correct methods for cleaning, drying and storing kitchen tools. | Week Seven gives refrigerator-care instructions; Week Eight covers local/commercial cleaning agents, abrasives, kitchen linen and their uses, and assigns care/cleaning of mechanical equipment. | Strong content overlap; a complete tool-by-tool storage/cleaning chart is not supplied. |
| Compare functions, advantages and disadvantages of local and modern utensils. | The source compares traditional/modern kitchens and local/commercial cleaning agents, and lists materials used in equipment. It does not systematically compare local and modern utensils by function, advantages and disadvantages. | Partial. |

**Assessment evidence:** the source includes evaluation questions on kitchen types, planning factors, equipment classification, local cleaning agents and kitchen linen; assignments on kitchen layouts, materials, and care/cleaning of mechanical equipment. It does not provide a complete local-vs-modern utensil comparison assessment. The current Food and Nutrition package has no Kitchen Tools/Utensils and Equipment lesson.

### 6. Food Preparation
- **Locator:** PDF 20–21; printed footers 8 and 9. The two rendered pages repeat the same Food Preparation table and four-objective list; the second copy adds no new objectives. Preserve both source locators and count the objective list once.
- **Theme / outcome:** Culinary Skills Development; demonstrate simple food preparation and serving techniques for common local dishes.
- **Focal competence:** Applying appropriate tools and methods in preparing and presenting common local dishes effectively.
- **Performance objectives:**
  1. State the meaning and importance of food preparation.
  2. Explain the importance of personal hygiene in food handling.
  3. Discuss safe food handling, hygiene and practices.
  4. Identify the basic steps in food preparation.
- **Legacy candidate:** Third Term Week One “Food Hygiene”, Weeks Two–Three cooking/food preparation methods, Weeks Four–Ten food-group preparation and practical cooking; Second Term kitchen safety/hygiene material.
- **Disposition:** **Strong source overlap for food hygiene and safe handling; partial for the general preparation sequence.** The legacy source contains explicit hygiene rules, food-borne disease content, reasons for cooking and supervised practical topics, but the exact preparation-step sequence requires a learner-facing activity.

#### Third Term Weeks One–Ten / Second Term objective-to-legacy evidence map

| Revised NERDC objective | Legacy source evidence | Disposition |
|---|---|---|
| State the meaning and importance of food preparation. | Week Two defines cooking as preparation of food that brings physical/chemical changes and lists reasons for cooking (safety, digestibility, appearance, variety, preservation and destroying microorganisms). | Direct overlap for cooking/preparation purpose; broader preparation definition is partial. |
| Explain the importance of personal hygiene in food handling. | Week One defines food hygiene, distinguishes kitchen/personal hygiene, and explains contamination, food poisoning and food-borne disease prevention. | Direct content overlap; personal-hygiene detail should be expanded and checked. |
| Discuss safe food handling, hygiene and practices. | Week One gives food-hygiene rules (clean purchasing environment, correct storage, covering food, clean water, protecting food during preparation, safe leftovers, avoiding damaged cans) and discusses food poisoning/infection and sanitation law. Second Term covers kitchen safety and safe equipment use. | Strong content overlap; current legal/food-safety claims require review. |
| Identify the basic steps in food preparation. | Weeks Four–Ten describe washing/processing/preparing cereals, legumes, vegetables, fruits and meat and include practical cooking weeks. The source does not give one general sequence of selection, washing, peeling, cutting, measuring, mixing and cooking. | Partial; practical food-group examples exist, but the general step sequence needs an explicit lesson/activity. |

**Assessment and practical boundary:** Week One includes evaluation questions on food poisoning/infection and sanitation law; Weeks Two–Three assess cooking methods and heat transfer; later weeks include practical cooking for cereals/legumes and fruits/vegetables. The practical topics require approved school kitchen facilities, age-appropriate hygiene, allergen/ingredient controls and supervision. The duplicate Food Preparation pages (PDF 20–21) were checked visually; the second copy adds no new objectives. The current package has no authored Food Preparation lesson.

### 7. Cooking Methods and Serving for Local Dishes
- **Locator:** PDF 22–23; printed footer 10–11.
- **Theme / outcome:** Culinary Skills Development; demonstrate simple food preparation and serving techniques for common local dishes.
- **Focal competence:** Preparing and serving common local dishes using basic cooking methods.
- **Performance objectives:**
  1. Identify each cooking method and its purpose.
  2. Identify common kitchen accidents and demonstrate appropriate first-aid responses and preventive measures.
  3. Discuss the importance of selecting fresh, seasonal and locally available ingredients.
  4. Describe methods for minimizing food waste during preparation.
- **Legacy candidate:** Third Term Weeks Two–Three “Cooking Methods”; Weeks Four–Ten cereals, legumes, vegetables, fruits and meat selection/preparation/practical cooking; Second Term Week Nine “Safety in the Kitchen”.
- **Disposition:** **Strong legacy-source overlap for cooking methods and kitchen safety; partial for seasonal ingredient selection; food-waste minimization missing.**

#### Second Term Week Nine / Third Term Weeks Two–Ten objective-to-legacy evidence map

| Revised NERDC objective | Legacy source evidence | Disposition |
|---|---|---|
| Identify each cooking method and its purpose. | Weeks Two–Three explain boiling, steaming, stewing, braising, baking, roasting, grilling and frying methods, with purposes/advantages and examples. | Direct content overlap. |
| Identify common kitchen accidents and demonstrate appropriate first-aid responses and preventive measures. | Second Term Week Nine covers kitchen accidents, causes and first-aid/prevention; Third Term Week One covers food hygiene and safety. | Direct source overlap; first-aid procedures require current qualified review and must remain within approved school safety arrangements. |
| Discuss the importance of selecting fresh, seasonal and locally available ingredients. | Third Term food-group topics discuss selection/purchasing and freshness of cereals, legumes, vegetables, fruits and meat. Seasonal and local-availability criteria are not systematically developed. | Partial. |
| Describe methods for minimizing food waste during preparation. | The source discusses safe storage, preservation and handling of leftovers, but no structured food-waste minimization methods or learner task is present. | Missing / partial context only. |

**Assessment and practical boundary:** Weeks Two–Three include evaluation questions on cooking methods and heat transfer; Second Term Week Nine assesses kitchen safety/accidents; Third Term weeks include practical cooking and food-group selection. No explicit food-waste assessment is supplied. First-aid procedures must be checked by a qualified safety/health educator and taught only within approved school arrangements. The topic table continues across PDF pages 22–23; both pages were checked. The current Food and Nutrition package has no authored lesson for this topic.

## 3. Consolidated objective-to-legacy mapping status — 2026-12-22

| NERDC topic | Verified legacy candidate(s) | Current disposition |
|---|---|---|
| 1 Introduction to Foods and Nutrition | T1 W1–2 introduction/careers; T1 W4–8 nutrients; T2 malnutrition | Strong source overlap for meaning/functions/careers; partial food classification/solutions |
| 2 Concept of Food Nutrients | T1 W4–8 nutrient groups; T2 food tests | Strong source overlap for classes/sources/functions; excess disorders/disease prevention partial |
| 3 Local Nigerian Foods and Their Nutritive Values | T1 W4–8 nutrient sources; T3 W4–10 local food groups and dishes | Strong food examples; nutritive-value analysis/role classification partial |
| 4 An Adequate Diet | T1 W1 nutrition factors; T1 W4–8 nutrients; T2 food-composition table/malnutrition | Partial; no complete meal-planning/adequate-diet lesson |
| 5 Kitchen Tools/Utensils and Equipment | T2 W5–9 kitchen management/equipment/cleaning/safety | Strong equipment-care/cleaning overlap; local-vs-modern utensil comparison partial |
| 6 Food Preparation | T3 W1–10 food hygiene/cooking/preparation; T2 W9 kitchen safety | Strong hygiene/safety overlap; general preparation sequence partial |
| 7 Cooking Methods and Serving for Local Dishes | T3 W2–10 cooking methods/food groups/practical cooking; T2 W9 safety | Strong cooking-method/safety overlap; seasonal selection partial; food-waste minimization missing |

This is not a recommendation to create a new package: an exact subject package already exists. It is a statement that the current package has zero authored lessons, so no revised NERDC objective can presently be claimed as delivered in the app, even where the legacy source contains substantial candidate teaching material.

## 4. Source/package discrepancies and blockers retained

1. **No lessons:** the package has 36 coverage rows but zero authored lessons. Coverage indexing is not delivery evidence.
2. **Week One thin teaching:** importance points and factors are largely labels without explanation or examples. Any added explanation must be clearly marked as authored supplementary teaching and fact-checked.
3. **Week One health claims:** source statements about nutrition and intellectual development, disease resistance and food quantity/effects remain factual-review items; do not teach them as verified claims without authoritative support.
4. **Week One assessment:** the source has no Week One assessment. The only evaluation line appears at the end of Week Two and asks about the importance of human nutrition. Do not invent a source assessment or misattribute the Week Two line.
5. **Week Two careers:** twelve career names are listed without role descriptions, qualifications or pathways. Any descriptions require dated authoritative sources and must distinguish regulated professional roles from broader job fields.
6. **Week Two misfiled evaluation:** the single evaluation assesses Week One content, not the Week Two careers list.
7. **Week Three relationship:** the source names thirteen related disciplines but does not explain the relationship with each. The broad objective remains partial/unresolved.
8. **Week Three no assessment:** no evaluation or practice questions are supplied; any new assessment must be clearly labelled as authored.
9. **FAO claim:** the legacy source's statement about Food and Nutrition and FAO requires primary-source verification.
10. **Source aliases:** First- and Third-Term alias approvals remain pending. Do not fabricate owner approval references.

## 5. Required next steps

- Visually inspect all topic pages, including continuation pages, and confirm all 33 objectives and complete content/evaluation columns.
- For each of the 33 objectives, record the exact legacy source member/term/week/line locator, package coverage ID, lesson objective/body locator, assessment locator and disposition: verified / partial / missing / conflicting / unresolved.
- Inspect all legacy term sources before making a final missing-topic statement. Preserve the distinction between Food and Nutrition and Catering Craft Practice; do not merge subject identities.
- Complete the 10 delivery-blocking open items, including source aliases, factual claims, career-role descriptions, missing assessments and safe practical procedures.
- Keep package status PENDING and student delivery disabled until content, assessment, rights, approval and verification gates pass.

**Current decision:** this crosswalk is an audit aid only. It does not approve or create lessons, establish term/week placement, clear package blockers, alter package JSON, import database rows or authorize student delivery.
