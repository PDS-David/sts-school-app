# HANDOVER: JSS 1 curriculum import preparation

**This is an import-preparation contribution only.** Nothing has been imported. There was no database access, and nothing was migrated, seeded, deployed or merged.

## What arrived
- Archive: `JSS_1-20260507T071057Z-3-001.zip` (sha256 `2d89d37b…858a1`), auto-identified as **JSS 1 only**, with 3 terms.
- The loose `JSS1 1ST TERM_/` folder is a byte-identical duplicate of `JSS1 1ST TERM -….zip`. The 2nd and 3rd Term material exists only inside their nested ZIPs.

## What is in this folder
| File | Purpose |
|---|---|
| `topic_inventory.csv` / `.json` | 407 traceable records. Each one gives class, subject, term, order, source week label, parsed week numbers, title, subtopics/objectives excerpts where present, delivery mode, exam-prep flag (always false for JSS 1), status, review flags and notes, archive path, file sha256, extracted-text line, and the sha256 of the topic body. |
| `subject_coverage_report.csv` | Counts by subject × term, coverage status and gap notes |
| `source_reconciliation.csv` | All 59 archive entries (top level and nested) with sha256, status, rows contributed and duplicates |
| `validation_report.md` | The checks, results, test runs and decisions D1–D14 |
| `import_ready/` | The importer's exact 369-row plan (`PlannedDbRow` format) plus the dry-run log |
| `tools/` | The read-only harness and package builder used to produce all of the above (reproducible; no network or DB) |
| `manifest.sha256` | Checksums of every file in this folder |

How to read `record_status`:
- `importer_plan`: clean
- `importer_plan_title_cleanup`: content fine, title cosmetic
- `importer_plan_needs_review`: carries a substantive flag
- `pending_unsupported_format`: Music RTF, not in the plan
- `not_imported_reviewed_exclusion` / `not_imported_parser_artifact`: kept visible for traceability only

## Decisions the owner or subject experts must make before import
1. **D1/D2 Music and provenance.** The Music T1 handout is RTF and carries a third-party school header (Elias International Schools). The Yoruba T1 W10 essay names the same school. Approve or replace.
2. **D3/D4/D5 scheme rows leaking into the plan.** English T1 (11 rows), Yoruba T3 (9), Agric T3 #1, CCA T3 #1. Each needs an exact-source `lessonBodyStart`-style rule in `jss1CurriculumResolutions.ts`.
3. **D6** Re-map Sigma English weeks 1–2 from Literature-in-English to English Language.
4. **D7** Fix the Business Studies T2 week-9 rule: it compares `'9'`, but the label canonicalises to `'nine'`.
5. **D8/D9** Basic Tech T2 (re-review the whole-file exclusion) and Business Studies T1 (a replacement source is needed). Both terms currently have **0** topics.
6. **D10** Missing term files: CRS T1/T3, Computer Studies T1/T2, Music T2/T3, any IRS, and Yoruba T2 weeks 6+.
7. **D11–D14** Revision/exam weeks, title cleanup, source week gaps, and one possibly off-subject CCA topic.

Items 2–4 change the JSS1 importer's behaviour. They were deliberately **not** changed in this PR. After approval, implement them in `jss1CurriculumResolutions.ts` with tests, re-run the dry run, and regenerate `import_ready/` with `tools/`.

## Reproduce
```bash
# from backend/ with dependencies installed
node --import tsx ../docs/curriculum/incoming/jss1/tools/jss1_harness.mts "$PWD" "<archive-root>" /tmp/harness.json
npx tsx src/db/ingestTopics.ts --root "<canonical-root>" --school-code secondary > /tmp/dryrun.txt   # dry run only
pandoc -f rtf -t plain --wrap=none "<…>/JSS1 ALPHA TERM MUSIC HANDOUT.rtf" -o /tmp/music.txt         # then parseTopics → music_parsed.json
python3 -I ../docs/curriculum/incoming/jss1/tools/build_jss1_package.py /tmp/harness.json /tmp/music_parsed.json <archive.zip> <out_dir> /tmp/dryrun.txt
```

## Not covered here
This archive contains JSS 1 only. Primary 1–6, JSS 2–3 and SS 1–3 (SS 3 exam-prep only) must come from other class packages and other agents' `incoming/<class>/` directories. No other directory was touched.

## 2026-12-23 Agent 1 revised NERDC student-content packages

Two separate JSS 1 student-content packages have been authored from the verified September 2025 NERDC source bundles:

- **English Studies:** 17 original lessons covering all 17 source topics; includes a 17-row topic/objective coverage register and ordered alignment register.
- **Physical and Health Education:** 18 original lessons covering all 18 source topics; includes an 18-row topic/objective coverage register and ordered alignment register.

Both packages preserve the revised NERDC subject identities and do not silently merge them with legacy English Language or PHE. Term/week placement is not specified by the NERDC source bundles and remains unassigned pending school timetable approval.

PHE lessons include specific safety boundaries for menstrual health, physical conditioning, contact sports, gymnastics, swimming, athletics, first aid and disaster response. Advanced or hazardous skills require qualified supervision and appropriate facilities; first aid content is not a substitute for professional medical care.

The legacy JSS 1 archive issues listed earlier in this handover remain separate and unresolved; these revised NERDC lesson packages do not automatically repair missing legacy archive files or import records. No production import, database write, deployment or student-facing release occurred.

## 2026-12-23 Agent 1 additional revised NERDC package

- **Social and Citizenship Studies:** 29 original lessons for all 29 topics in the September 2025 NERDC source bundle; includes a 29-row topic-level outcome/performance-objective coverage register and ordered topic alignment register.
- The package covers civic responsibilities, social vices and conflict, peace education, citizenship and rights, family/culture/socialization, harmful practices, climate/disaster/environmental safety, digital security, financial literacy, migration, trafficking and international relations.
- Sensitive content is age-appropriate and non-graphic, with privacy, non-stigmatisation and safe reporting boundaries. Migration, smuggling and trafficking are distinguished using IOM and UNODC sources.
- The international relations lesson explicitly includes international cooperation against trafficking and the protection of migrants.
- The three revised JSS 1 packages now present are English Studies (17 topics), Physical and Health Education (18 topics) and Social and Citizenship Studies (29 topics). These do not automatically repair or replace legacy JSS1 source files or import records.
- Term/week placement and mapping to legacy subject names remain subject-lead/school approval items. No production import, database write, deployment or student-facing release occurred.

## 2026-12-23 Agent 1 revised NERDC Mathematics package

- **Mathematics:** a source bundle has been extracted from the September 2025 NERDC PDF and registered in the topic-source audit (24 topics). All 24 topic lessons, the source performance-objective register and ordered alignment register have been authored.
- The source table of contents lists Plane Shapes on printed page 19, but the extracted PDF page marker is printed page 20 immediately after page 18. This pagination anomaly is documented in the bundle and package validation; the lesson uses printed page 20. It is not silently corrected.
- The subject register now records source extraction complete, but topic approval remains NOT_APPROVED and legacy archive disposition remains NOT_REVIEWED.
- Revised JSS 1 student-content packages now include English Studies (17 topics), Mathematics (24 topics), Physical and Health Education (18 topics) and Social and Citizenship Studies (29 topics). Their term/week allocations remain unassigned pending school timetable approval.
- These revised packages do not automatically repair legacy JSS1 archive files or import records. No production import, database write, deployment or student-facing release occurred.


## 2026-12-23 Agent 1 topic-level evidence and examination-practice completion

Added a `TOPIC_EVIDENCE_COMPLETION_REGISTER.csv` and `ASSESSMENT_BANK.md` to each of the four revised JSS1 NERDC student-content packages:

| Subject | Source topics | Topic evidence records | Practice prompts |
|---|---:|---:|---:|
| English Studies | 17 | 17 | 17 |
| Mathematics | 24 | 24 | 24 |
| Physical and Health Education | 18 | 18 | 18 |
| Social and Citizenship Studies | 29 | 29 | 29 |
| **Total** | **88** | **88** | **88** |

These source registers summarize learning outcomes and objective coverage by topic; they do not enumerate every performance objective individually. Accordingly, these are explicitly topic-level evidence and practice resources, not a claim of 88 objective-level registers. Every topic starts `not_assessed`, with subject-lead review pending. Each evidence row points to its actual lesson file. Term/week assignment remains unassigned where the source does not specify it. Model answers and mark allocations require subject-lead review.

The new regression test checks all 88 topic IDs, evidence references, lesson-file locators, unassessed states, practice prompts and topic counts. It is included in the existing SS1 integrity workflow on this branch; verification will be reported after the PR workflow completes.
