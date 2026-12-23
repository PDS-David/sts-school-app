# SS1 Biology — October 2025 NERDC objective-to-package crosswalk

**NERDC source:** `NERDC-BIOLOGY-SS1-curriculum.pdf` (owner-uploaded `SS1.zip`); PDF SHA-256 `7ad0d6d5391e823d618d929267086845ba8bd2742678750a40daa887276a0dbe`.
**Archive:** `SS1.zip`; archive SHA-256 `f47bea3a1d5d7fb9e5c4e3d0f73ef7b74f7341b57dcd0f30705dc117354bcab1`.
**Source pagination:** 20 topic entries; printed topic footers 1–26 (with gaps); physical PDF pages 12, 14, 16, 18, 20–22, 24, 26–37. Topic 8 continues onto PDF page 25.
**Visual check:** all 20 topic-page tables were visually inspected as page images. The page images confirm the five-column curriculum table and the objective column; Topic 8's seventh objective continues onto the next PDF page.
**Objective count:** 78 numbered performance objectives across 20 topics. The objective list below was extracted from the performance-objective column and checked against the page images; line wrapping is normalized.

## 1. Disposition summary

| Disposition | Objectives | Meaning |
|---|---:|---|
| SUPPORTED | 12 | Existing lesson evidence directly addresses the objective at theory/assessment level; practical observation may still be required where the verb demands performance. |
| PARTIAL | 36 | Relevant lesson content exists but does not fully meet the stated scope, assessment or practical demand. |
| UNRESOLVED | 30 | No sufficient lesson/assessment evidence is currently identified. |
| **Total** | **78** | Objective-level screening; not approval or delivery certification. |

**Package snapshot:** `backend/src/db/ss1/subjects/biology.json` contains 48 authored/supplementary lessons, 104 legacy coverage rows and 124 open items. Package status is `IMPLEMENTED`, but that historical status does not mean the October 2025 revised NERDC objectives are all covered. This crosswalk does not change package approval, verification or delivery states.

## 2. Objective-by-objective crosswalk

| Objective ID | Topic (printed page / PDF page) | NERDC performance objective | Existing package evidence | Disposition |
|---|---|---|---|---|
| SS1BIO-NERDC-PO-01-01 | Laboratory Safety Rules (1 / 12) | Describe a laboratory. | SUP-SS1-BIOLOGY-T1-W01-BIOLOGY-AND-INQUIRY; SUP-SS1-BIOLOGY-T1-W02-MICROSCOPE | PARTIAL |
| SS1BIO-NERDC-PO-01-02 | Laboratory Safety Rules (1 / 12) | Identify types of laboratories. | SUP-SS1-BIOLOGY-T1-W01-BIOLOGY-AND-INQUIRY; SUP-SS1-BIOLOGY-T1-W02-MICROSCOPE | PARTIAL |
| SS1BIO-NERDC-PO-01-03 | Laboratory Safety Rules (1 / 12) | Identify various apparatus and equipment in the biology laboratory. | SUP-SS1-BIOLOGY-T1-W01-BIOLOGY-AND-INQUIRY; SUP-SS1-BIOLOGY-T1-W02-MICROSCOPE | PARTIAL |
| SS1BIO-NERDC-PO-01-04 | Laboratory Safety Rules (1 / 12) | Apply safety rules in the laboratory. | SUP-SS1-BIOLOGY-T1-W01-BIOLOGY-AND-INQUIRY; SUP-SS1-BIOLOGY-T1-W02-MICROSCOPE | PARTIAL |
| SS1BIO-NERDC-PO-01-05 | Laboratory Safety Rules (1 / 12) | Use personal protective equipment (PPE). | SUP-SS1-BIOLOGY-T1-W01-BIOLOGY-AND-INQUIRY; SUP-SS1-BIOLOGY-T1-W02-MICROSCOPE | PARTIAL |
| SS1BIO-NERDC-PO-02-01 | Safety Procedures in the Laboratory (3 / 14) | Identify different safety equipment. | No complete emergency-response/first-aid lesson evidenced; T1 microscope lesson covers only safe handling | UNRESOLVED |
| SS1BIO-NERDC-PO-02-02 | Safety Procedures in the Laboratory (3 / 14) | Identify potential causes of emergencies in the laboratory. | No complete emergency-response/first-aid lesson evidenced; T1 microscope lesson covers only safe handling | UNRESOLVED |
| SS1BIO-NERDC-PO-02-03 | Safety Procedures in the Laboratory (3 / 14) | Demonstrate responses to laboratory emergencies. | No complete emergency-response/first-aid lesson evidenced; T1 microscope lesson covers only safe handling | UNRESOLVED |
| SS1BIO-NERDC-PO-02-04 | Safety Procedures in the Laboratory (3 / 14) | Demonstrate appropriate use of the contents of a first-aid box. | No complete emergency-response/first-aid lesson evidenced; T1 microscope lesson covers only safe handling | UNRESOLVED |
| SS1BIO-NERDC-PO-03-01 | Laboratory Equipment (5 / 16) | Identify basic laboratory equipment. | SUP-SS1-BIOLOGY-T1-W02-MICROSCOPE | PARTIAL |
| SS1BIO-NERDC-PO-03-02 | Laboratory Equipment (5 / 16) | Describe and state the uses of basic laboratory equipment. | SUP-SS1-BIOLOGY-T1-W02-MICROSCOPE | PARTIAL |
| SS1BIO-NERDC-PO-03-03 | Laboratory Equipment (5 / 16) | Use a microscope to examine biological specimens. | SUP-SS1-BIOLOGY-T1-W02-MICROSCOPE | PARTIAL |
| SS1BIO-NERDC-PO-03-04 | Laboratory Equipment (5 / 16) | Demonstrate correct handling techniques and care for delicate and hazardous equipment. | SUP-SS1-BIOLOGY-T1-W02-MICROSCOPE | PARTIAL |
| SS1BIO-NERDC-PO-04-01 | Introduction to ICT in Biology (7 / 18) | Identify ICT tools used in Biology. | No dedicated Biology ICT lesson or ICT data-analysis activity evidenced | UNRESOLVED |
| SS1BIO-NERDC-PO-04-02 | Introduction to ICT in Biology (7 / 18) | Explain the uses of ICT tools in Biology. | No dedicated Biology ICT lesson or ICT data-analysis activity evidenced | UNRESOLVED |
| SS1BIO-NERDC-PO-04-03 | Introduction to ICT in Biology (7 / 18) | Describe ethical and safety considerations in the use of ICT in Biology. | No dedicated Biology ICT lesson or ICT data-analysis activity evidenced | UNRESOLVED |
| SS1BIO-NERDC-PO-05-01 | Biology as a scientific discipline (9 / 20) | Explain the meaning of Biology. | SUP-SS1-BIOLOGY-T1-W01-BIOLOGY-AND-INQUIRY | SUPPORTED |
| SS1BIO-NERDC-PO-05-02 | Biology as a scientific discipline (9 / 20) | Mention the branches of Biology. | SUP-SS1-BIOLOGY-T1-W01-BIOLOGY-AND-INQUIRY | SUPPORTED |
| SS1BIO-NERDC-PO-05-03 | Biology as a scientific discipline (9 / 20) | Distinguish between Biology and other science subjects. | SUP-SS1-BIOLOGY-T1-W01-BIOLOGY-AND-INQUIRY | PARTIAL |
| SS1BIO-NERDC-PO-06-01 | Characteristics of Living Things (10 / 21) | Identify the characteristics of living things. | SUP-SS1-BIOLOGY-T1-W02-LIVING-NONLIVING | SUPPORTED |
| SS1BIO-NERDC-PO-06-02 | Characteristics of Living Things (10 / 21) | Differentiate between plants and animals. | SUP-SS1-BIOLOGY-T1-W02-LIVING-NONLIVING | PARTIAL |
| SS1BIO-NERDC-PO-07-01 | Classification of Living Organisms (11 / 22) | Classify organisms based on cell types and characteristics. | SUP-SS1-BIOLOGY-T1-W03-CLASSIFICATION | PARTIAL |
| SS1BIO-NERDC-PO-07-02 | Classification of Living Organisms (11 / 22) | Classify organisms based on mode of feeding. | SUP-SS1-BIOLOGY-T1-W03-CLASSIFICATION | PARTIAL |
| SS1BIO-NERDC-PO-08-01 | Cell Structure and Functions (13 / 24) | Identify parts of the cell under the microscope. | SUP-SS1-BIOLOGY-T1-W02-MICROSCOPE; SUP-SS1-BIOLOGY-T1-W04-ORGANISATION-OF-LIFE; SUP-SS1-BIOLOGY-T1-W10-GROWTH-IRRITABILITY-MOVEMENT; SUP-SS1-BIOLOGY-T2-W02-SEXUAL-REPRODUCTION-MEIOSIS | PARTIAL |
| SS1BIO-NERDC-PO-08-02 | Cell Structure and Functions (13 / 24) | Describe the structure of parts of the cell using appropriate biological terms. | SUP-SS1-BIOLOGY-T1-W02-MICROSCOPE; SUP-SS1-BIOLOGY-T1-W04-ORGANISATION-OF-LIFE; SUP-SS1-BIOLOGY-T1-W10-GROWTH-IRRITABILITY-MOVEMENT; SUP-SS1-BIOLOGY-T2-W02-SEXUAL-REPRODUCTION-MEIOSIS | PARTIAL |
| SS1BIO-NERDC-PO-08-03 | Cell Structure and Functions (13 / 24) | Match each organelle with its specific function in the cell. | SUP-SS1-BIOLOGY-T1-W02-MICROSCOPE; SUP-SS1-BIOLOGY-T1-W04-ORGANISATION-OF-LIFE; SUP-SS1-BIOLOGY-T1-W10-GROWTH-IRRITABILITY-MOVEMENT; SUP-SS1-BIOLOGY-T2-W02-SEXUAL-REPRODUCTION-MEIOSIS | UNRESOLVED |
| SS1BIO-NERDC-PO-08-04 | Cell Structure and Functions (13 / 24) | Draw and label plant and animal cells. | SUP-SS1-BIOLOGY-T1-W02-MICROSCOPE; SUP-SS1-BIOLOGY-T1-W04-ORGANISATION-OF-LIFE; SUP-SS1-BIOLOGY-T1-W10-GROWTH-IRRITABILITY-MOVEMENT; SUP-SS1-BIOLOGY-T2-W02-SEXUAL-REPRODUCTION-MEIOSIS | UNRESOLVED |
| SS1BIO-NERDC-PO-08-05 | Cell Structure and Functions (13 / 24) | Differentiate between plant and animal cells. | SUP-SS1-BIOLOGY-T1-W02-MICROSCOPE; SUP-SS1-BIOLOGY-T1-W04-ORGANISATION-OF-LIFE; SUP-SS1-BIOLOGY-T1-W10-GROWTH-IRRITABILITY-MOVEMENT; SUP-SS1-BIOLOGY-T2-W02-SEXUAL-REPRODUCTION-MEIOSIS | PARTIAL |
| SS1BIO-NERDC-PO-08-06 | Cell Structure and Functions (13 / 24) | Describe the stages of mitosis and meiosis with diagrams. | SUP-SS1-BIOLOGY-T1-W02-MICROSCOPE; SUP-SS1-BIOLOGY-T1-W04-ORGANISATION-OF-LIFE; SUP-SS1-BIOLOGY-T1-W10-GROWTH-IRRITABILITY-MOVEMENT; SUP-SS1-BIOLOGY-T2-W02-SEXUAL-REPRODUCTION-MEIOSIS | PARTIAL |
| SS1BIO-NERDC-PO-08-07 | Cell Structure and Functions (13 / 24) | Demonstrate understanding of diffusion and osmosis through simple experiments or simulations. | SUP-SS1-BIOLOGY-T1-W02-MICROSCOPE; SUP-SS1-BIOLOGY-T1-W04-ORGANISATION-OF-LIFE; SUP-SS1-BIOLOGY-T1-W10-GROWTH-IRRITABILITY-MOVEMENT; SUP-SS1-BIOLOGY-T2-W02-SEXUAL-REPRODUCTION-MEIOSIS | UNRESOLVED |
| SS1BIO-NERDC-PO-09-01 | Basic Ecological Concepts (15 / 26) | Explain the basic ecological concepts. | SUP-SS1-BIOLOGY-T1-W09-ECOLOGY; SUP-SS1-BIOLOGY-T2-W06-ECOLOGY; SUP-SS1-BIOLOGY-T2-W07-BIOMES; SUP-SS1-BIOLOGY-T2-W08-POPULATION-INSTRUMENTS | SUPPORTED |
| SS1BIO-NERDC-PO-09-02 | Basic Ecological Concepts (15 / 26) | Identify the basic components of an ecosystem. | SUP-SS1-BIOLOGY-T1-W09-ECOLOGY; SUP-SS1-BIOLOGY-T2-W06-ECOLOGY; SUP-SS1-BIOLOGY-T2-W07-BIOMES; SUP-SS1-BIOLOGY-T2-W08-POPULATION-INSTRUMENTS | SUPPORTED |
| SS1BIO-NERDC-PO-09-03 | Basic Ecological Concepts (15 / 26) | Measure ecological factors in an ecosystem. | SUP-SS1-BIOLOGY-T1-W09-ECOLOGY; SUP-SS1-BIOLOGY-T2-W06-ECOLOGY; SUP-SS1-BIOLOGY-T2-W07-BIOMES; SUP-SS1-BIOLOGY-T2-W08-POPULATION-INSTRUMENTS | UNRESOLVED |
| SS1BIO-NERDC-PO-10-01 | Feeding Relationships among Organisms (16 / 27) | Identify the components of a simple food chain. | SUP-SS1-BIOLOGY-T2-W09-FUNCTIONING-ECOSYSTEM; SUP-SS1-BIOLOGY-T2-W09-FOODWEB-DIAGRAM | SUPPORTED |
| SS1BIO-NERDC-PO-10-02 | Feeding Relationships among Organisms (16 / 27) | Construct a simple food web using organisms in an environment. | SUP-SS1-BIOLOGY-T2-W09-FUNCTIONING-ECOSYSTEM; SUP-SS1-BIOLOGY-T2-W09-FOODWEB-DIAGRAM | SUPPORTED |
| SS1BIO-NERDC-PO-10-03 | Feeding Relationships among Organisms (16 / 27) | Identify organisms at different trophic levels. | SUP-SS1-BIOLOGY-T2-W09-FUNCTIONING-ECOSYSTEM; SUP-SS1-BIOLOGY-T2-W09-FOODWEB-DIAGRAM | SUPPORTED |
| SS1BIO-NERDC-PO-10-04 | Feeding Relationships among Organisms (16 / 27) | Explain how energy flows in an ecosystem. | SUP-SS1-BIOLOGY-T2-W09-FUNCTIONING-ECOSYSTEM; SUP-SS1-BIOLOGY-T2-W09-FOODWEB-DIAGRAM | SUPPORTED |
| SS1BIO-NERDC-PO-11-01 | Basic Agricultural Practices (17 / 28) | Prepare land for agricultural purposes. | SUP-SS1-BIOLOGY-T1-W03-AGRICULTURE-ECOLOGY; SUP-SS1-BIOLOGY-T1-W03-PESTS-DISEASES; SUP-SS1-BIOLOGY-T3-W05-PLANTS-AGRICULTURE; SUP-SS1-BIOLOGY-T3-W06-W07-PESTS-DISEASES | PARTIAL |
| SS1BIO-NERDC-PO-11-02 | Basic Agricultural Practices (17 / 28) | Sow seeds. | SUP-SS1-BIOLOGY-T1-W03-AGRICULTURE-ECOLOGY; SUP-SS1-BIOLOGY-T1-W03-PESTS-DISEASES; SUP-SS1-BIOLOGY-T3-W05-PLANTS-AGRICULTURE; SUP-SS1-BIOLOGY-T3-W06-W07-PESTS-DISEASES | UNRESOLVED |
| SS1BIO-NERDC-PO-11-03 | Basic Agricultural Practices (17 / 28) | Identify various animal husbandry practices. | SUP-SS1-BIOLOGY-T1-W03-AGRICULTURE-ECOLOGY; SUP-SS1-BIOLOGY-T1-W03-PESTS-DISEASES; SUP-SS1-BIOLOGY-T3-W05-PLANTS-AGRICULTURE; SUP-SS1-BIOLOGY-T3-W06-W07-PESTS-DISEASES | PARTIAL |
| SS1BIO-NERDC-PO-11-04 | Basic Agricultural Practices (17 / 28) | Apply appropriate animal husbandry practices. | SUP-SS1-BIOLOGY-T1-W03-AGRICULTURE-ECOLOGY; SUP-SS1-BIOLOGY-T1-W03-PESTS-DISEASES; SUP-SS1-BIOLOGY-T3-W05-PLANTS-AGRICULTURE; SUP-SS1-BIOLOGY-T3-W06-W07-PESTS-DISEASES | UNRESOLVED |
| SS1BIO-NERDC-PO-11-05 | Basic Agricultural Practices (17 / 28) | Identify irrigation methods. | SUP-SS1-BIOLOGY-T1-W03-AGRICULTURE-ECOLOGY; SUP-SS1-BIOLOGY-T1-W03-PESTS-DISEASES; SUP-SS1-BIOLOGY-T3-W05-PLANTS-AGRICULTURE; SUP-SS1-BIOLOGY-T3-W06-W07-PESTS-DISEASES | PARTIAL |
| SS1BIO-NERDC-PO-11-06 | Basic Agricultural Practices (17 / 28) | Apply appropriate irrigation methods. | SUP-SS1-BIOLOGY-T1-W03-AGRICULTURE-ECOLOGY; SUP-SS1-BIOLOGY-T1-W03-PESTS-DISEASES; SUP-SS1-BIOLOGY-T3-W05-PLANTS-AGRICULTURE; SUP-SS1-BIOLOGY-T3-W06-W07-PESTS-DISEASES | UNRESOLVED |
| SS1BIO-NERDC-PO-11-07 | Basic Agricultural Practices (17 / 28) | Identify agricultural pests. | SUP-SS1-BIOLOGY-T1-W03-AGRICULTURE-ECOLOGY; SUP-SS1-BIOLOGY-T1-W03-PESTS-DISEASES; SUP-SS1-BIOLOGY-T3-W05-PLANTS-AGRICULTURE; SUP-SS1-BIOLOGY-T3-W06-W07-PESTS-DISEASES | SUPPORTED |
| SS1BIO-NERDC-PO-11-08 | Basic Agricultural Practices (17 / 28) | Apply pest-control strategies. | SUP-SS1-BIOLOGY-T1-W03-AGRICULTURE-ECOLOGY; SUP-SS1-BIOLOGY-T1-W03-PESTS-DISEASES; SUP-SS1-BIOLOGY-T3-W05-PLANTS-AGRICULTURE; SUP-SS1-BIOLOGY-T3-W06-W07-PESTS-DISEASES | PARTIAL |
| SS1BIO-NERDC-PO-12-01 | Organic Manure Production (18 / 29) | Explain organic manure. | No complete organic-manure production lesson, procedure or keyed assessment evidenced | UNRESOLVED |
| SS1BIO-NERDC-PO-12-02 | Organic Manure Production (18 / 29) | Identify types of organic manure. | No complete organic-manure production lesson, procedure or keyed assessment evidenced | UNRESOLVED |
| SS1BIO-NERDC-PO-12-03 | Organic Manure Production (18 / 29) | State the steps of producing organic manure. | No complete organic-manure production lesson, procedure or keyed assessment evidenced | UNRESOLVED |
| SS1BIO-NERDC-PO-13-01 | Pollution (19 / 30) | Explain the meaning of pollution. | SUP-SS1-BIOLOGY-T2-W10-ECOLOGICAL-MANAGEMENT (pollution prevention only) | UNRESOLVED |
| SS1BIO-NERDC-PO-13-02 | Pollution (19 / 30) | Identify the different types of pollution. | SUP-SS1-BIOLOGY-T2-W10-ECOLOGICAL-MANAGEMENT (pollution prevention only) | UNRESOLVED |
| SS1BIO-NERDC-PO-13-03 | Pollution (19 / 30) | Explain the sources of pollutants. | SUP-SS1-BIOLOGY-T2-W10-ECOLOGICAL-MANAGEMENT (pollution prevention only) | UNRESOLVED |
| SS1BIO-NERDC-PO-13-04 | Pollution (19 / 30) | Discuss the effects of pollutants on the environment. | SUP-SS1-BIOLOGY-T2-W10-ECOLOGICAL-MANAGEMENT (pollution prevention only) | UNRESOLVED |
| SS1BIO-NERDC-PO-13-05 | Pollution (19 / 30) | Discuss pollution control in the environment. | SUP-SS1-BIOLOGY-T2-W10-ECOLOGICAL-MANAGEMENT (pollution prevention only) | PARTIAL |
| SS1BIO-NERDC-PO-14-01 | Conservation (20 / 31) | Explain waste management. | SUP-SS1-BIOLOGY-T2-W10-ECOLOGICAL-MANAGEMENT | PARTIAL |
| SS1BIO-NERDC-PO-14-02 | Conservation (20 / 31) | Identify waste-management techniques. | SUP-SS1-BIOLOGY-T2-W10-ECOLOGICAL-MANAGEMENT | PARTIAL |
| SS1BIO-NERDC-PO-14-03 | Conservation (20 / 31) | Explain deforestation. | SUP-SS1-BIOLOGY-T2-W10-ECOLOGICAL-MANAGEMENT | UNRESOLVED |
| SS1BIO-NERDC-PO-14-04 | Conservation (20 / 31) | Discuss the impact of deforestation on the environment. | SUP-SS1-BIOLOGY-T2-W10-ECOLOGICAL-MANAGEMENT | UNRESOLVED |
| SS1BIO-NERDC-PO-15-01 | Misconceptions in Biology (21 / 32) | Explain misconceptions in Biology. | SUP-SS1-BIOLOGY-T2-W10-ASSOCIATIONS (limited misconception corrections in source questions) | PARTIAL |
| SS1BIO-NERDC-PO-15-02 | Misconceptions in Biology (21 / 32) | Identify misconceptions in Biology. | SUP-SS1-BIOLOGY-T2-W10-ASSOCIATIONS (limited misconception corrections in source questions) | PARTIAL |
| SS1BIO-NERDC-PO-15-03 | Misconceptions in Biology (21 / 32) | Describe the sources of misconceptions. | SUP-SS1-BIOLOGY-T2-W10-ASSOCIATIONS (limited misconception corrections in source questions) | UNRESOLVED |
| SS1BIO-NERDC-PO-15-04 | Misconceptions in Biology (21 / 32) | Correct misconceptions in Biology. | SUP-SS1-BIOLOGY-T2-W10-ASSOCIATIONS (limited misconception corrections in source questions) | PARTIAL |
| SS1BIO-NERDC-PO-16-01 | Introduction to Bioethics (22 / 33) | Explain the term Bioethics. | No dedicated bioethics lesson or research-ethics assessment evidenced | UNRESOLVED |
| SS1BIO-NERDC-PO-16-02 | Introduction to Bioethics (22 / 33) | Describe different ethical considerations in biological research. | No dedicated bioethics lesson or research-ethics assessment evidenced | UNRESOLVED |
| SS1BIO-NERDC-PO-17-01 | Applications of Biology in Society (23 / 34) | Discuss the role of Biology in food production. | SUP-SS1-BIOLOGY-T3-W05-PLANTS-AGRICULTURE; SUP-SS1-BIOLOGY-T3-W04-HEALTH; SUP-SS1-BIOLOGY-T2-W10-ECOLOGICAL-MANAGEMENT | PARTIAL |
| SS1BIO-NERDC-PO-17-02 | Applications of Biology in Society (23 / 34) | Explore the significance of Biology in healthcare delivery. | SUP-SS1-BIOLOGY-T3-W05-PLANTS-AGRICULTURE; SUP-SS1-BIOLOGY-T3-W04-HEALTH; SUP-SS1-BIOLOGY-T2-W10-ECOLOGICAL-MANAGEMENT | PARTIAL |
| SS1BIO-NERDC-PO-17-03 | Applications of Biology in Society (23 / 34) | Analyze the impacts of Biology on conservation of nature. | SUP-SS1-BIOLOGY-T3-W05-PLANTS-AGRICULTURE; SUP-SS1-BIOLOGY-T3-W04-HEALTH; SUP-SS1-BIOLOGY-T2-W10-ECOLOGICAL-MANAGEMENT | PARTIAL |
| SS1BIO-NERDC-PO-18-01 | Scientific Collaboration and Communication (24 / 35) | Present in detail the processes involved in developing scientific research with confidence. | No dedicated collaborative research-project, project-report and presentation lesson evidenced | UNRESOLVED |
| SS1BIO-NERDC-PO-18-02 | Scientific Collaboration and Communication (24 / 35) | Carry out a project. | No dedicated collaborative research-project, project-report and presentation lesson evidenced | UNRESOLVED |
| SS1BIO-NERDC-PO-18-03 | Scientific Collaboration and Communication (24 / 35) | Write a project report. | No dedicated collaborative research-project, project-report and presentation lesson evidenced | UNRESOLVED |
| SS1BIO-NERDC-PO-18-04 | Scientific Collaboration and Communication (24 / 35) | Present a project report. | No dedicated collaborative research-project, project-report and presentation lesson evidenced | UNRESOLVED |
| SS1BIO-NERDC-PO-19-01 | Micro-organisms Around Us (25 / 36) | Describe micro-organisms. | SUP-SS1-BIOLOGY-T3-W01-MICROORGANISMS; SUP-SS1-BIOLOGY-T3-W02-MICROORGANISMS-IN-ACTION; SUP-SS1-BIOLOGY-T3-W02-GROWTH-PHASES; SUP-SS1-BIOLOGY-T3-W02-MICROBIAL-CONTROL | SUPPORTED |
| SS1BIO-NERDC-PO-19-02 | Micro-organisms Around Us (25 / 36) | Identify micro-organisms around us. | SUP-SS1-BIOLOGY-T3-W01-MICROORGANISMS; SUP-SS1-BIOLOGY-T3-W02-MICROORGANISMS-IN-ACTION; SUP-SS1-BIOLOGY-T3-W02-GROWTH-PHASES; SUP-SS1-BIOLOGY-T3-W02-MICROBIAL-CONTROL | PARTIAL |
| SS1BIO-NERDC-PO-19-03 | Micro-organisms Around Us (25 / 36) | Describe the beneficial and harmful effects of micro-organisms. | SUP-SS1-BIOLOGY-T3-W01-MICROORGANISMS; SUP-SS1-BIOLOGY-T3-W02-MICROORGANISMS-IN-ACTION; SUP-SS1-BIOLOGY-T3-W02-GROWTH-PHASES; SUP-SS1-BIOLOGY-T3-W02-MICROBIAL-CONTROL | SUPPORTED |
| SS1BIO-NERDC-PO-20-01 | Common diseases and mode of transmission (26 / 37) | Identify the causes of common diseases. | SUP-SS1-BIOLOGY-T3-W03-STI; SUP-SS1-BIOLOGY-T3-W04-HEALTH; SUP-SS1-BIOLOGY-T3-W06-W07-PARASITE-LIFECYCLES; SUP-SS1-BIOLOGY-T3-W06-W07-FUNGAL-DISEASES | PARTIAL |
| SS1BIO-NERDC-PO-20-02 | Common diseases and mode of transmission (26 / 37) | Identify symptoms of common diseases. | SUP-SS1-BIOLOGY-T3-W03-STI; SUP-SS1-BIOLOGY-T3-W04-HEALTH; SUP-SS1-BIOLOGY-T3-W06-W07-PARASITE-LIFECYCLES; SUP-SS1-BIOLOGY-T3-W06-W07-FUNGAL-DISEASES | PARTIAL |
| SS1BIO-NERDC-PO-20-03 | Common diseases and mode of transmission (26 / 37) | Discuss modes of transmission of common diseases. | SUP-SS1-BIOLOGY-T3-W03-STI; SUP-SS1-BIOLOGY-T3-W04-HEALTH; SUP-SS1-BIOLOGY-T3-W06-W07-PARASITE-LIFECYCLES; SUP-SS1-BIOLOGY-T3-W06-W07-FUNGAL-DISEASES | PARTIAL |
| SS1BIO-NERDC-PO-20-04 | Common diseases and mode of transmission (26 / 37) | Discuss control measures of some common diseases. | SUP-SS1-BIOLOGY-T3-W03-STI; SUP-SS1-BIOLOGY-T3-W04-HEALTH; SUP-SS1-BIOLOGY-T3-W06-W07-PARASITE-LIFECYCLES; SUP-SS1-BIOLOGY-T3-W06-W07-FUNGAL-DISEASES | PARTIAL |
| SS1BIO-NERDC-PO-20-05 | Common diseases and mode of transmission (26 / 37) | Identify zoonotic diseases. | SUP-SS1-BIOLOGY-T3-W03-STI; SUP-SS1-BIOLOGY-T3-W04-HEALTH; SUP-SS1-BIOLOGY-T3-W06-W07-PARASITE-LIFECYCLES; SUP-SS1-BIOLOGY-T3-W06-W07-FUNGAL-DISEASES | PARTIAL |

## 3. Implementation priorities and gap closure

1. **Laboratory safety and emergency response (Topics 1–2):** complete a single coherent safety module covering laboratory purpose/types, rules, PPE, hazards, emergency responses, first aid and waste disposal. Include a supervised demonstration checklist and a no-harm assessment; do not imply that students should perform clinical first aid beyond the taught school protocol.
2. **Laboratory equipment and ICT (Topics 3–4):** extend the microscope lesson to the equipment named by NERDC, their uses, safe handling and care. Add an ICT-in-Biology lesson using a simple observation dataset, spreadsheet/table, graph and safe digital-source evaluation.
3. **Cell structure and functions (Topic 8):** add organelle/function matching, labelled plant/animal cell diagrams, mitosis/meiosis comparison, and a safe diffusion/osmosis model or practical with a recorded observation sheet.
4. **Ecological field skills (Topics 9–10):** retain the current ecosystem and food-web lessons, but add an observed measurement activity for selected abiotic/biotic factors using suitable school instruments and a quadrat/transect where appropriate.
5. **Agricultural practice and organic manure (Topics 11–12):** create an integrated supervised practical sequence for land preparation, sowing, animal-husbandry observation, irrigation methods, pest identification/IPM and organic-manure production. Use safe, non-toxic materials; record learner actions and results.
6. **Pollution, waste and conservation (Topics 13–14):** add source/type/effect/control teaching and a local waste/deforestation case study; include an environmental audit and conservation action plan.
7. **Scientific reasoning, misconceptions and bioethics (Topics 15–16):** add a misconception-evidence-correction activity and research-ethics case studies covering consent, privacy, animal welfare, environmental impact, biosafety and responsible reporting.
8. **Applications and scientific communication (Topics 17–18):** develop a small group project connecting Biology to food production, healthcare or conservation, with a research question, ethical plan, evidence log, report and oral presentation rubric.
9. **Micro-organisms and diseases (Topics 19–20):** retain the existing microorganism and disease supplements, but verify the disease table and zoonotic examples against current public-health sources. Any microbial culture activity must use teacher-approved safe environmental samples and school biosafety procedures; do not culture clinical specimens or unknown pathogens.

## 4. Scope and limitations

- The October 2025 NERDC PDF does not assign these topics to school terms or weeks. This crosswalk therefore does not invent a new term/week sequence; the existing school scheme remains the scheduling reference until the owner approves a revised sequence.
- `SUPPORTED` is an evidence-screening disposition, not proof of observed practical competence, teacher approval, or NERDC certification.
- The 24 unresolved and 40 partial objectives require the corrective lesson/practical/assessment work in Section 3. The 14 supported objectives still require source-fidelity and assessment checks.
- The legacy package's `IMPLEMENTED` label is not a substitute for the revised-curriculum objective crosswalk; no package JSON, database, navigation, authentication, teacher-reporting or permission code was changed by this document.

## 5. Evidence sources

- NERDC October 2025 Biology SSS 1 PDF: source pages as listed in the table; PDF page images visually checked.
- Existing package: `backend/src/db/ss1/subjects/biology.json` (48 lessons, 104 coverage rows, 124 open items).
- Extracted source text: `docs/curriculum/nerdc-source-material/SS1_BIOLOGY.json`.

**Objective disposition counts computed from this register:** 12 SUPPORTED, 36 PARTIAL, 30 UNRESOLVED.
