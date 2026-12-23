# JSS 2 English Studies — package validation

**Validation date:** 2026-12-23  
**Scope:** NERDC JSS 2 English Studies, all 20 topics.  
**Official source:** https://lmis.nerdcportals.com.ng/jss_2/necurrdc/1.pdf  
**Source SHA-256 recorded in the repository:** `4f845ccc7fffe91185b14488bdb3c3763dd9cb978ed29d98a085a66732c00037`  
**Source bundle:** `docs/curriculum/nerdc-source-material/JSS2_ENGLISH.json`.

## 1. Structural validation

| Check | Result |
|---|---:|
| NERDC topics in source bundle | 20 |
| Student lesson files present | 20 |
| Lessons with source page locator | 20/20 |
| Lessons with stated learning objectives | 20/20 |
| Lessons with learner-facing content and/or original passage/model | 20/20 |
| Lessons with learning activities | 20/20 |
| Lessons with assessment | 20/20 |
| Lessons with model answers or performance marking guide | 20/20 |
| Missing lesson files | 0 |

The 20 lesson files are listed in `README.md`; the topic-to-lesson and legacy-note comparison is in `JSS2_ENGLISH_STUDIES_ALIGNMENT.csv`.

## 2. Source and content checks

- The official NERDC PDF identifies the subject as English Studies JSS 2, September 2025, and its overview/contents lists the same 20 topics in the same order as the source bundle.
- The PDF is 34 pages. The 20 topic entries are on printed pages 1–20; each lesson records its printed page.
- The source bundle's recorded binary fingerprint is retained above; the topic-level source text is available in the repository.
- The new passages, sample letters, dialogue, play, skit, model answers and marking guides are original teaching material. They are not represented as verbatim textbook or NERDC prose.
- The lessons address the performance objectives and expected learner actions for each topic. Practical/oral performance tasks include rubrics rather than written recall alone.

## 3. Alignment and delivery status

**Content:** 20/20 NERDC topics have authored lesson content and assessment.

**Term/week sequence:** not yet assigned. The NERDC PDF presents topics by theme and printed page but does not allocate them to terms or weeks. The legacy JSS 2 English source archive has only four First-Term lesson notes (Weeks 2–5), nine Second-Term sections and eleven Third-Term sections; the existing source inventory also flags a duplicate Week Two label in Second Term and several short revision/examination placeholders. The legacy phonics/speech-work notes remain preserved as supplementary school content and are not replaced by these 20 NERDC-aligned lessons.

**Release status:** content package is complete for all 20 NERDC topics, but it is not yet approved for student delivery because term/week sequencing, subject-expert review and school-specific timetable fit remain to be signed off. No production import or database change has occurred.

## 4. Required next validation before release

1. Have the English subject lead review each lesson's content, age appropriateness, examples, assessment and answer key.
2. Agree a three-term/week allocation that preserves the legacy phonics and vocabulary content without overloading the timetable.
3. Check that the approved lesson sequence maps to the school's assessment calendar.
4. Only after approval, prepare the delivery/import representation and validate it in a non-production environment.

## 5. Non-scope confirmation

No teacher reporting, application navigation, authentication, user permissions, database, production data or production import was changed.

## 6. Content-column review — supplementary coverage completed

A second review compared the lesson activities and examples with the NERDC content-knowledge and learning-activity columns, not only the performance-objective headings. It identified three content areas that needed stronger explicit evidence:

- **Oral Comprehension (topic 2):** the first lesson used a budgeting passage but did not provide practice texts for the other listed social themes. Three original passages have now been added for religious tolerance/peaceful coexistence, child-protection awareness (including safe recognition of exploitation), and public taxation/services. Each has questions and model answers. The texts are age-appropriate and do not reproduce graphic or unsafe details.
- **Critical Reading (topic 7):** the original lesson explained source checks but needed a worked misinformation example. A rumour-verification exercise and an unsupported health-claim example have now been added, with model responses that discourage forwarding unverified claims or acting on unsafe health information.
- **Creating Good Skits (topic 19):** the original skit covered bullying prevention but did not explicitly address the NERDC's cultism example. A safe prevention scenario has now been added. It avoids reproducing recruitment symbols, initiation acts or harmful behaviour and focuses on refusal, safe exit and help-seeking.

These additions are original teaching equivalents. They do not claim to be verbatim NERDC passages or textbook extracts.

## 7. Remaining source/approval boundary

- The revised NERDC English Studies PDF lists 20 ordered topics but does not assign them to terms or weeks. The older Lagos State scheme and online 2025 scheme reproductions are useful comparison evidence, but they do not constitute an approved timetable for this revised September 2025 curriculum. No term/week placement has been invented.
- The supplied source archive does not identify a named recommended play. The package uses an original, class-appropriate play to teach the specified reading, appreciation and performance skills; a school-selected recommended text can be added when the English subject lead identifies it.
- Subject-lead review and school timetable approval remain genuine human sign-off items. They do not represent missing lesson content, and must be completed before student delivery.
- No production import, database write, deployment or student-facing release has occurred.
