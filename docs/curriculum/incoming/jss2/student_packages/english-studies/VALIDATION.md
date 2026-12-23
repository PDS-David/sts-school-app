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
