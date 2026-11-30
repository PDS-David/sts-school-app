# Primary 3 and Primary 6 revised NERDC source retrieval log

**Date checked:** 2026-11-30  
**Repository:** PDS-David/sts-school-app  
**Branch:** curriculum/primary3-6-official-source-retrieval-20261130  
**Parent:** Agent 3 archive closure commit 5136aca5220880f2eca6be7478578bbb369bd28c

## Purpose

Recover the official September 2025 New Revised Basic Education Curriculum (BEC) documents for Primary 3 and Primary 6, verify their identity and bytes, and then add only source-verified curriculum material to the class/subject register.

This log does not treat legacy curriculum PDFs, teacher-authored notes, or heuristic archive topic extraction as substitutes for the revised NERDC documents.

## Official publication routes verified

1. NERDC's official New Revised Basic Education Curriculum index: https://nerdc.gov.ng/content_manager/new_curriculum_home.html
   - The page explicitly lists separate links for Primary School 1, 2, 3, 4, 5 and 6.
   - The Primary 3 and Primary 6 links point to the NERDC LMIS host at https://lmis.nerdcportals.com.ng/pry_3 and https://lmis.nerdcportals.com.ng/pry_6, respectively.
2. NERDC's official approved subject-offerings document: https://www.nerdc.gov.ng/content_manager/Basic%20and%20Senior%20Secondary%20Education%20Curriculum%20Offerings.pdf
   - Primary 1–3 offering: English Studies, Mathematics, one Nigerian Language, Basic Science, Physical & Health Education, CRS for Christian pupils / Islamic Studies for Muslim pupils, Nigerian History, Social and Citizenship Studies, Cultural & Creative Arts, and optional Arabic. Minimum 9, maximum 10.
   - Primary 4–6 offering: English Studies, Mathematics, one Nigerian Language, Basic Science and Technology, Physical & Health Education, Basic Digital Literacy, CRS / Islamic Studies, Nigerian History, Social and Citizenship Studies, Cultural & Creative Arts, Pre-vocational Studies, optional French and optional Arabic. Minimum 11, maximum 12 or 13.
3. The official NERDC curriculum index also links to older combined Primary 1–3 and Primary 4–6 pages. Those pages expose legacy subject-grouped documents and are not accepted as proof of the September 2025 revised class-specific curriculum.

## Rollout timing: material finding

NERDC's 8 September 2025 approved-subject notice states that implementation commences at the beginning of each three-year education cycle: Primary 1, Primary 4, JSS1 and SS1.

- This means the revised primary curriculum's initial entry cohorts were Primary 1 and Primary 4 in the 2025/26 school year.
- Assuming normal annual progression, those cohorts would reach Primary 2 / Primary 5 in 2026/27 and Primary 3 / Primary 6 in 2027/28.
- Therefore, as at 2026-11-30, it is plausible that the Primary 3 and Primary 6 revised class-specific materials have not yet been released for the next rollout stage. This is an inference from the stated cycle and annual progression, not an official confirmation that the documents do not exist.
- The NERDC index's separate P3/P6 links remain evidence of intended class-level navigation, but their current targets did not resolve in this retrieval check.

This rollout finding must be used when deciding which curriculum edition applies to a learner's actual class and school year. Do not prematurely mark P3/P6 legacy curriculum invalid solely because the revised rollout is in progress; equally, do not label legacy materials as the September 2025 revised curriculum.

## Retrieval attempts and outcome

| Candidate | Evidence / attempt | Result | Status |
|---|---|---|---|
| Primary 3 official landing route | Linked from NERDC's New Revised BEC index to https://lmis.nerdcportals.com.ng/pry_3 | Link target could not be fetched by the research client (returned 404) | Official route identified; content unresolved |
| Primary 6 official landing route | Linked from NERDC's New Revised BEC index to https://lmis.nerdcportals.com.ng/pry_6 | Link target could not be fetched by the research client (returned 404) | Official route identified; content unresolved |
| Primary 3 direct PDF candidate | https://lmis.nerdcportals.com.ng/pry_3/necurrdc/1.pdf | Not accessible; path inferred from other class folders and not confirmed by NERDC | Unverified candidate; do not register |
| Primary 6 direct PDF candidate | https://lmis.nerdcportals.com.ng/pry_6/necurrdc/1.pdf | Not accessible; path inferred from other class folders and not confirmed by NERDC | Unverified candidate; do not register |
| Search-engine indexed revised PDFs | Targeted searches for Primary 3 / Primary 6, September 2025, and the LMIS host | No matching P3/P6 revised curriculum PDF surfaced | No source recovered |

The same LMIS host serves verifiable September 2025 revised curriculum PDFs for other levels (for example, Primary 4 English Studies at https://lmis.nerdcportals.com.ng/pry_4/necurrdc/1.pdf). That validates the general publication host and document format, but does not validate any guessed Primary 3 or Primary 6 path.

## Register and archive reconciliation

- The existing official-PDF fingerprint manifest on the parent branch contains 14 verified documents, but none is for Primary 3 or Primary 6.
- Agent 3's PR #1116 contains the separate archive identity register and crosswalk. Its teacher-authored legacy notes remain archive evidence only, not NERDC source evidence.
- No P3/P6 document has been added to the official fingerprint manifest from this investigation.
- No topics or outcomes have been promoted from the archive's heuristic/unreviewed extraction into verified curriculum content.

## What is required to close this blocker

1. Confirm the current school-year implementation phase and the curriculum edition applicable to Primary 3 and Primary 6.
2. Obtain a working NERDC publication route or the official P3 and P6 PDFs when released / made accessible.
3. Verify each PDF's cover/title, class, subject, edition, PDF signature, byte size and SHA-256.
4. Extract and review the actual theme, topic and learning-outcome structure.
5. Add fingerprints and reviewed curriculum records only after those checks pass.

## Safety / provenance rule

Until the official source files are recovered and verified, Primary 3 and Primary 6 revised-curriculum source status remains SOURCE NOT VERIFIED. This is not a claim that NERDC has not published the documents; it records that the official landing routes and direct candidate paths could not be retrieved in this investigation.

No production database writes, curriculum imports, student activation, deployment or PR merge were performed.


## Official legacy NERDC class-level content found (separate from 2025 revised BEC)

The NERDC legacy combined-class curriculum PDFs do contain explicit Primary 3 and Primary 6 sections. These are useful authoritative references for the pre-transition curriculum, but they must remain labelled as legacy and must not be fingerprinted or represented as September 2025 revised BEC.

| Class | Subject | Official NERDC source | Confirmed content in source | Status |
|---|---|---|---|---|
| Primary 3 | English Studies | https://www.nerdc.gov.ng/content_manager/primary/pri1-3_english_studies_intro.pdf | Explicit “Contents of the Primary Three Curriculum”: Reading, Writing, Listening and Speaking, Grammatical Accuracy; includes phonemic awareness, phonics, fluency, comprehension, vocabulary, punctuation, short compositions, consonant clusters, dialogues, auxiliary verbs and tenses. | Official legacy combined P1–3 source; not 2025 revised |
| Primary 3 | Mathematics | https://www.nerdc.gov.ng/content_manager/primary/pri1-3_maths.pdf | Explicit Primary Three section under Basic Operations; includes addition of 2-digit/3-digit numbers, addition of three numbers, and fractions with the same denominator. | Official legacy combined P1–3 source; not 2025 revised |
| Primary 6 | English Studies | https://www.nerdc.gov.ng/content_manager/primary/pri4-6_english_studies_intro.pdf | Explicit “Contents of the Primary Six Curriculum”: Reading, Writing, Listening and Speaking, Grammatical Accuracy; includes paragraphs, letters/stories, email/text messages, biographies, intonation, incident reporting, drama, dictionary use, idioms, synonyms/antonyms, verb forms and direct/indirect speech. | Official legacy combined P4–6 source; not 2025 revised |
| Primary 6 | Mathematics | https://www.nerdc.gov.ng/content_manager/primary/pri4-6_maths.pdf | Explicit Primary Six sections include Number and Numeration, Basic Operations, Algebraic Processes, Measurement, Mensuration and Geometry, Everyday Statistics; topics include fractions, ratios/proportions, percentages, open sentences, Pythagoras rule, weights, volume, capacity and speed. | Official legacy combined P4–6 source; not 2025 revised |

The P1–3 English source's foreword/preface describes the 9-Year Basic Education Curriculum and its implementation history beginning in 2008, confirming that this is a legacy curriculum edition rather than the September 2025 revised BEC. The P3 English and P3 Mathematics contents are explicitly class-labelled in their respective documents. The P6 English and P6 Mathematics documents likewise contain explicit Primary Six sections.

**Byte-level verification limitation:** the PDFs were inspected through NERDC-hosted web document text, but the files could not be downloaded into the repository working environment during this pass. Therefore no byte size or SHA-256 is recorded, and these references are not added to the official-PDF fingerprint manifest. Before repository ingestion, download the original PDFs, verify their PDF signatures and hashes, and record the exact edition metadata.

## Official implementation schedule and transition handling

The NERDC Revised 9-Year BEC Implementation Strategy states that the revised curriculum starts at Primary 1, Primary 4 and JSS1, then progresses to the next class levels yearly. It explicitly identifies P2–P3, P5–P6 and JSS2–JSS3 as the later classes that benefit from prior knowledge and skills built during the rollout.

Accordingly, for the 2026/27 school year (the second annual step after the 2025/26 entry cohorts), the expected progression is:
- Primary 1 cohort -> Primary 2; Primary 4 cohort -> Primary 5; JSS1 cohort -> JSS2.
- Primary 3 and Primary 6 have not yet reached their revised-curriculum rollout step under this published schedule. They are expected to transition in 2027/28, subject to NERDC/FME implementation updates.

**This resolves the immediate release interpretation:** P3/P6 are not to be blocked waiting for class-specific September 2025 revised PDFs for 2026/27. Use the applicable existing official curriculum for these classes in the current transition year, while keeping the 2025 revised BEC as a future transition target. The 2025 rollout schedule does not mean P3/P6 should be omitted from the first student release.

For the first student release, keep two distinct source tracks:
- **Current transition/legacy track:** official NERDC combined P1–3 / P4–6 curriculum documents, with the class-specific P3/P6 sections identified and reviewed for the current school year.
- **New revised track:** September 2025 class-specific BEC documents, to be added for P3/P6 when their rollout step is reached and NERDC publishes/serves the relevant class-level materials.

This allows verified official legacy material to be used for the applicable transition cohort without mislabelling it as the new curriculum. Teacher-authored ZIP notes remain archive evidence only and cannot substitute for NERDC curriculum.


## Browser-level verification of the official legacy curriculum PDFs

The four official NERDC PDFs were opened and inspected through the official website's PDF text extraction. The documents expose the following class-specific content:

| Class | Subject | Verified NERDC structure | Source |
|---|---|---|---|
| Primary 3 | English Studies | Reading (phonemic awareness, phonics, fluency, comprehension, vocabulary, concepts of print); Writing (capitalisation/punctuation, 3–4 sentence writing, handwriting, comprehension answers); Listening and Speaking (consonant clusters, stress/intonation, dialogues, oral comprehension, vowels/diphthongs, aural discrimination); Grammatical Accuracy (plural forms, auxiliary verbs, future negatives, past continuous, present perfect). | https://www.nerdc.gov.ng/content_manager/primary/pri1-3_english_studies_intro.pdf |
| Primary 3 | Mathematics | Explicit P3 pages include Basic Operations (division within 48 by 2, 3, 4, 5 and 6 without remainder; factors and missing factors), Algebraic Processes (open sentences), Mensuration and Geometry (money, measures, capacity, symmetry/shapes). | https://www.nerdc.gov.ng/content_manager/primary/pri1-3_maths.pdf |
| Primary 6 | English Studies | Reading (phonemic awareness, phonics, fluency, comprehension, vocabulary, concepts of print); Writing (paragraphs, letters/stories, email/text messages, biographies/autobiographies); Listening and Speaking (intonation, incident reporting, drama, guided speech, listening comprehension, stress); Grammatical Accuracy (dictionary use, idioms, synonyms/antonyms, verb forms, direct/indirect speech, similes/metaphors). | https://www.nerdc.gov.ng/content_manager/primary/pri4-6_english_studies_intro.pdf |
| Primary 6 | Mathematics | Explicit P6 pages include Number and Numeration (whole numbers, fractions, ratios/proportions, percentages), Basic Operations (addition/subtraction and applied ratio/percentage/profit/loss problems), Algebraic Processes (open sentences), Measurement (money, Pythagoras rule, time, perimeter, volume, capacity, speed) and Mensuration/Geometry (shapes, heights and distances). | https://www.nerdc.gov.ng/content_manager/primary/pri4-6_maths.pdf |

The English Studies PDF forewords state that the legacy 9-Year BEC implementation commenced in Primary 1 and JSS1 in September 2008. The P3/P6 class sections are therefore unambiguously part of the older 9-Year BEC edition, not the September 2025 New Revised BEC.

**Retrieval limitation:** the official PDFs are readable through NERDC's web PDF viewer/text extraction, but direct local binary downloads from this execution environment failed. Accordingly, this pass confirms the official URL and readable document content, but does not establish local byte size or SHA-256. The files must not be added to the byte-fingerprint manifest until original bytes are successfully downloaded and hashed.



### Additional P6 legacy source verified: Pre-Vocational Studies

- Official source: https://www.nerdc.gov.ng/content_manager/primary/pri4-6_prevoc.pdf
- The PDF contains explicit Primary Six sections in both Agriculture and Home Economics.
- Agriculture themes include produce preservation, packaging methods, marketing and farm records. Learning outcomes include explaining preservation, giving reasons/methods, identifying packaging materials, explaining agricultural marketing, and maintaining farm records.
- Home Economics includes healthy home environment, stitches and their uses, clothing construction, meal planning for healthy living, and kitchen hygiene / first-aid box contents.
- The PDF's resource-person section confirms NERDC curriculum-development provenance.
- This is another verified legacy source for current transition-year P6 coverage, not a September 2025 revised BEC document.
- No corresponding Primary 1–3 Pre-Vocational Studies PDF was verified in this pass. The P1–3 NERDC legacy landing page lists Pre-Vocational Studies, but its PDF/image links are not exposed as distinct downloadable targets in the current page extraction. Keep P3 Pre-Vocational source unresolved.



### Additional official legacy source verified: Basic Science and Technology (P3 and P6)

Both source documents are hosted on the official NERDC domain and explicitly identify class-specific curriculum content. Their forewords/prefaces identify the older 9-Year BEC, whose nationwide implementation commenced in September 2008; they are **legacy transition-year sources**, not September 2025 revised BEC PDFs.

| Class | Official NERDC source | Explicitly class-labelled content | Status |
|---|---|---|---|
| Primary 3 | https://www.nerdc.gov.ng/content_manager/primary/pri1-3_basic_science_intro.pdf | **Basic Science:** measurement of length and mass; measurement of time; soil; air in motion; quality and uses of water; plants; animals. **Basic Technology:** forms of technology; forms of energy (light). **Physical and Health Education:** moving body parts; athletics; ball games; swimming; health and hygiene; first aid and safety education. **Information Technology:** history of computers; input and output devices; system unit; storage devices. | Official legacy combined P1–3 source; P3 content is explicitly class-labelled in the contents (printed pages xi–xii). Not 2025 revised. |
| Primary 6 | https://www.nerdc.gov.ng/content_manager/primary/pri4-6_basic_science_intro.pdf | **Basic Science:** solar system; Earth and its movements; climate change; force; blood circulation; reproduction; air; mineral resources. **Basic Technology:** primary/secondary colours; drawing instruments (board practice); woodwork hand tools; road maintenance and safety; simple machines (levers, pulleys, inclined plane). **Physical and Health Education:** physical fitness/body conditioning; athletics I/II; ball games; indigenous games; personal/environmental health; use of medicine; effects of drug abuse. **Information Technology:** word processing; computer drawing; computer-use precautions; common IT gadgets; Internet II; IT and society. | Official legacy combined P4–6 source; P6 content is explicitly class-labelled in the contents (printed pages xi–xiii). Not 2025 revised. |

The NERDC PDF text was opened and inspected in the browser. P3 topics are in the P3 contents section; P6 topics are in the P6 contents section. The source forewords identify the 9-Year BEC and its 2008 implementation history. This establishes source identity and readable class-specific contents, but **not local byte-level identity**.

**Byte-level verification limitation:** direct local binary retrieval has not succeeded in this environment. Do not record file sizes or SHA-256 values, and do not add either PDF to the byte-fingerprint manifest until the original bytes are downloaded and checked.

**Curriculum naming caution:** the legacy combined P1–3 / P4–6 documents integrate Basic Science, Basic Technology, Physical and Health Education, and Information Technology. The newer approved subject-offerings table uses class-band-specific subject names (for example, Basic Science in P1–3 and Basic Science and Technology in P4–6). Preserve the source's original component labels and do not silently recast the legacy integrated sections as separate revised-curriculum documents.


### Additional official legacy source verified: Cultural and Creative Arts (P3 and P6)

NERDC's official legacy combined-class CCA PDFs provide explicitly class-labelled Primary 3 and Primary 6 contents. Their forewords identify the 9-Year BEC and its September 2008 implementation history; these are legacy transition-year sources, not the September 2025 revised BEC.

| Class | Official NERDC source | Class-specific themes and topics verified | Status |
|---|---|---|---|
| Primary 3 | https://www.nerdc.gov.ng/content_manager/primary/pri1-3_cca_intro.pdf | **Arts and Crafts / Arts:** introduction to nature drawing; types of flowering plants; use of lines in designs; modelling objects with clay/Plast icine. **Performing Arts and Entertainment / Entertainment:** creating a drama sketch from a story or folk tale; staging. **Customs and Traditions / Fashion and Accessories:** traditional fabrics and dresses; traditional fashion accessories. | Official legacy combined P1–3 source; P3 section explicitly labelled (printed pages vii; detailed content on pp. 13–17). Not 2025 revised. |
| Primary 6 | https://www.nerdc.gov.ng/content_manager/primary/pri4-6_cca_intro.pdf | **Arts and Crafts / Arts:** introduction to life drawing; imaginative and creative drawing. **Craft:** fabric decoration by tie-and-dye methods. **Performing Arts and Entertainment / Music:** rhythmic patterns; choral singing. **Drama:** theatrical elements and personnel; casting and rehearsal; introduction to play production. **Dance:** forms of dance. **Customs and Traditions / Maintenance Culture:** care of tools/equipment used in arts and performing arts; recycling. | Official legacy combined P4–6 source; P6 section explicitly labelled (printed pages viii; detailed content on pp. 23–30). Not 2025 revised. |

The CCA PDFs were opened and their class-specific contents inspected through the NERDC-hosted PDF text. The P3 source explicitly labels the P3 block and its topics; the P6 source explicitly labels the P6 block and its topics. Direct local binary retrieval has not succeeded, so no byte size or SHA-256 is recorded and neither PDF is added to the fingerprint manifest.


### Additional official legacy source verified: Islamic Studies (P3 and P6)

NERDC's official 9-Year Basic Education Curriculum Islamic Studies PDFs are explicitly class-banded and provide detailed P3 and P6 content. The P1–3 document is dated July 2018; the P4–6 document is also an NERDC 9-Year BEC publication. These are legacy transition-year references, not September 2025 revised BEC documents.

| Class | Official NERDC source | Verified class-specific themes and representative topics | Status |
|---|---|---|---|
| Primary 3 | https://www.nerdc.gov.ng/content_manager/primary/pri1-3_islamicf.pdf | Arabic Alphabets (revision of letters with Fat'ha; alif/ya/waw as consonants and vowel prolongation; Tanwin); Qur'an and Qur'anic Text (Suratul-Kauthar, Ma'un and Quraysh); Tawhid (Asma'ul-Husna 11–20, belief in angels, Jinn and Shaytan); Fiqh (things that spoil salaat, Tayammum, Salatul-Jumu'ah); Sirah (Prophet Muhammad's call to Prophethood and Hijrah to Madinah); Tahdhib (human relations and mutual cooperation). | Official NERDC legacy P1–3 source; P3 rows explicitly class-labelled (printed pages 41–57). Not 2025 revised. |
| Primary 6 | https://nerdc.gov.ng/content_manager/primary/pri4-6_islamic.pdf | Qur'an and Qur'anic Text; Hadith (An-Nawawi collections, including intention, perfection of faith and righteousness); Tawhid (Muslim/Mu'min, Prophets and Messengers); Fiqh (including Hajj and its significance); Sirah (Hijrah calendar and notable Nigerian Muslim scholars); Tahdhib (humility and good manners). | Official NERDC legacy P4–6 source; P6 section explicitly labelled (printed pages 46–63 and onward). Not 2025 revised. |

The P3 and P6 documents were opened and inspected through NERDC-hosted PDF text; P3 class-labelled rows and P6 theme headings/topics are visible. The P1–3 foreword records the NERDC separation of CRS and Islamic Studies from Religion and National Values following the 2017 NCE direction, so the source should retain the subject name **Islamic Studies** rather than be relabelled as a different subject. Direct local binary retrieval has not succeeded; no file size or SHA-256 is recorded and neither PDF is added to the fingerprint manifest.

**Coverage caution:** this verifies Islamic Studies only. It does not verify the corresponding CRS class content for Christian pupils, nor does it close Nigerian History, Social and Citizenship Studies, Nigerian Language, Arabic, French, or P3 Pre-Vocational source coverage. Keep each unresolved class/subject pair explicit; do not substitute Islamic Studies for CRS or vice versa.


### Additional official legacy source verified: National Values Curriculum (P3 only)

- Official NERDC source: https://www.nerdc.gov.ng/content_manager/primary/pri1-3_nvc.pdf
- The PDF identifies itself as the 9-Year Basic Education Curriculum, National Values Curriculum for Primary 1–3, published by NERDC in July 2018.
- Its explicitly labelled Primary Three content includes:
  - **Civic Education:** components and dimensions of civic education; national identity, patriotism and national symbols.
  - **Social Studies:** family as the basic unit of society; culture and social values; social and health issues, including common medicines, drug-abuse awareness, prevention of common illnesses, road accidents and first aid.
  - **Security Education:** identification of security agencies and their primary duties.
- The P3 class-labelled sections appear in the source's printed pages 29–39 and onward. This is a legacy cluster source; do not treat it as a standalone September 2025 revised subject PDF.
- The source was opened and its P3 content inspected through NERDC-hosted PDF text. Direct local binary retrieval has not succeeded; no file size or SHA-256 is recorded and it is not added to the fingerprint manifest.

**P6 remains unresolved for this source category:** no P4–6 National Values PDF with class-specific P6 contents was verified in this retrieval pass. Also, legacy National Values combines themes (Civic Education, Social Studies and Security Education); it must not be asserted to fully replace the newer distinct offerings of Nigerian History and Social and Citizenship Studies without an explicit reviewed crosswalk.


### Additional official legacy source verified: French Language (P6)

- Official NERDC source: https://nerdc.gov.ng/content_manager/primary/pri4-6_french.pdf
- The PDF contains explicitly labelled Primary Four, Primary Five and Primary Six sections, with the Primary Six section on printed pages 7–10.
- Verified P6 communicative themes and topics include:
  - **Identité / Identification:** identifying classroom and household objects and describing their uses; identifying and naming public places.
  - **Environnement immédiat:** naming the months of the year; locating places and giving/responding to directions; speaking about young people in the community.
  - **Activités humaines:** identifying items for purchase; asking and stating prices in naira; locating shops and markets; expressing likes, preferences and dislikes.
- The PDF includes an NERDC resource-person/development section. It is an official legacy source for P6 French, not a September 2025 revised BEC document.
- The PDF was opened and its P6 section inspected through NERDC-hosted web PDF text. Direct local binary retrieval has not succeeded; no file size or SHA-256 is recorded and the file is not added to the fingerprint manifest.

No P3 French or P3/P6 Arabic class-specific source was verified in this pass. French is an optional P4–6 offering in the approved subject list; Arabic is optional in the published primary subject offerings, but neither optional subject should be counted as closed for a class without a verified class-specific source and a school-level decision to offer it.


## P3/P6 transition-year source coverage checkpoint

This is a source-retrieval checkpoint, **not a release-complete curriculum sign-off**. The approved subject-offerings list is the control list; legacy source grouping is preserved as published and is not silently renamed to the newer subject names.

| Current offering / coverage area | Primary 3 evidence status | Primary 6 evidence status | Notes |
|---|---|---|---|
| English Studies | Verified legacy P1–3 English | Verified legacy P4–6 English | Class-specific sections inspected; byte fingerprints pending. |
| Mathematics | Verified legacy P1–3 Mathematics | Verified legacy P4–6 Mathematics | Class-specific sections inspected; byte fingerprints pending. |
| Basic Science / Basic Science and Technology | Verified legacy BST Basic Science component | Verified legacy BST Basic Science component | P3/P6 topic sections inspected; retain legacy integrated document label. |
| Physical & Health Education | Verified legacy BST PHE component | Verified legacy BST PHE component | P3/P6 sections inspected within integrated BST PDF; retain component label. |
| Cultural & Creative Arts | Verified legacy P1–3 CCA | Verified legacy P4–6 CCA | Class-specific themes/topics inspected. |
| CRS (Christian pupils) | Not verified | Not verified | Do not substitute Islamic Studies. |
| Islamic Studies (Muslim pupils) | Verified legacy P1–3 Islamic Studies | Verified legacy P4–6 Islamic Studies | Separate standalone religious-study source. |
| Nigerian History | Not verified as a distinct class-specific source | Not verified as a distinct class-specific source | Do not assume the legacy National Values cluster is a complete substitute. |
| Social and Citizenship Studies | Not verified as a distinct current-offering source | Not verified as a distinct current-offering source | P3 legacy National Values includes Civic Education/Social Studies/Security Education; a reviewed crosswalk is still required. |
| Nigerian Language (one selected language) | Not verified for the selected school language | Not verified for the selected school language | Hausa, Igbo or Yoruba must be matched to the school's actual selection; no language may be inferred. |
| Basic Digital Literacy | Not a listed P3 offering | Not verified as a separate P6 source | Legacy BST Information Technology content exists for P6, but that is not automatically equivalent to the newer standalone subject. |
| Pre-Vocational Studies | Not verified | Verified legacy P4–6 Pre-Vocational Studies | P3 source remains unresolved. |
| French (optional P4–6) | Not applicable to P1–3 offering | Verified legacy P4–6 French | P6 section inspected; school adoption still needs confirmation. |
| Arabic (optional) | Not verified | Not verified | No class-specific source recovered in this pass. |
| Revised September 2025 P3/P6 BEC | Not verified / future rollout stage | Not verified / future rollout stage | Current 2026/27 transition-year track uses applicable existing curriculum; monitor 2027/28 rollout and updates. |

**Release gate:** P3 and P6 are not complete for first release merely because some official legacy PDFs have been found. The unresolved class/subject rows must be sourced, reconciled to the actual subject choices made by each school, and reviewed before the release is described as covering all subjects. Optional subjects should be included where a school has elected to offer them; the app must not silently omit a selected language or religion-specific subject.
