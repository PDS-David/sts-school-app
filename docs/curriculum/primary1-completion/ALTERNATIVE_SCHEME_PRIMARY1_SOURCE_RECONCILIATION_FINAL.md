# Primary 1 former-scheme source reconciliation — complete text and visual extraction

**Authoritative archive:** `BASIC ONE-20260507T065845Z-3-001.zip`  
**Archive SHA-256:** `ef1f88a36002a621357191f7a8d6a3e839c5ac4db021604bcb59f3237ce637b0`

The verified readable and visually confirmed source-heading count is **242**: 77 first term, 80 second term, 85 third term. This supersedes the earlier 230, 239 and 241 intermediate counts. The final correction includes five second-term Mathematics headings, four source-week blocks from each of the two distinct third-term Basic Science documents, the visual-only week 3–4 Mathematics time lesson, and the visual-only week 10 Basic Technology “Generating energy” lesson.

| Subject | Term 1 source | Term 1 live | Term 2 source | Term 2 live | Term 3 source | Term 3 live |
|---|---:|---:|---:|---:|---:|---:|
| Agricultural Science | 0 | 0 | 0 | 0 | 8 | 8 |
| Basic Science | 9 | 2 | 10 | 10 | 8 | 8 |
| Basic Technology | 10 | 10 | 10 | 10 | 8 | 7 |
| Civic Education | 9 | 9 | 0 | 0 | 10 | 8 |
| Computer Studies | 10 | 10 | 10 | 10 | 8 | 8 |
| Cultural & Creative Arts | 5 | 1 | 10 | 10 | 10 | 10 |
| English Language | 10 | 2 | 11 | 11 | 10 | 10 |
| Home Economics | 0 | 0 | 10 | 10 | 10 | 10 |
| Mathematics | 7 | 7 | 5 | 5 | 7 | 7 |
| Physical & Health Education | 8 | 8 | 4 | 4 | 0* | 0 |
| Social Studies | 9 | 9 | 10 | 10 | 6 | 6 |
| **Total** | **77** | **58** | **80** | **80** | **85** | **82** |

`0*`: the third-term PHE-labelled document is a distinct binary, but its extracted body contains Computer Studies material. It is not PHE source evidence and is excluded from PHE coverage. It is not byte-identical to the ICT document.

## Source/live gaps and dispositions

- **First-term English:** 10 source headings vs 2 live rows; eight source headings are not represented.
- **First-term Basic Science:** 9 source headings vs 2 live rows; seven source headings are not represented.
- **First-term CCA:** the source inventory records five heading occurrences vs one live row, but the extracted text exposes an `Introduction of arts` block and a `Functional arts` block with examples/subsections (broom, cup, small purse and craft in the home). The four-occurrence difference is therefore an aggregate structural discrepancy, not yet proof of four distinct missing lessons. Inspect live row 494's stored source reference and the original Word paragraph structure before adding any rows.
- **Third-term Civic Education:** 10 source week headings vs 8 live rows. Week Two's **Democratic Rights** block is absent. Week Three's objectives and body teach **Civic Rights**, although its Topic field repeats `why study civic education`; this distinct week-level content is not represented as a separate live occurrence. Week Seven's source heading says `Importance of Civic Education`, while the presentation instruction says the teacher explains `Importance of political parties`; live row 657 needs source-reference inspection before any correction. `Ruling parties in Nigeria` is represented under `Define Ruling parties`; preserve that source-title mismatch for review. Repeated `why study civic education` and `importance of civic education` week blocks remain separate source occurrences.
- **Third-term Basic Technology:** eight source week blocks vs seven live rows. Visual review of the original Word document confirms the week 10 `Generating energy` lesson, in addition to the week 8 energy and week 9 sound-instrument blocks. The live register has no separate week 10 generating-energy row. Several live rows also use generic/repeated `ENERGY` titles where the source has more specific light- and sound-energy subtopics.
- **Third-term Mathematics:** seven source week blocks vs seven live rows. The original third-term Mathematics Word document was rendered to PDF and visually inspected. Its week 3–4 pages contain clock faces and exercises including “It is 11 o'clock”, confirming the live `Telling the Time to the Hour` row. The text-only Word extractor had missed this image-heavy block; it is not a missing topic.
- **Second-term Mathematics:** five source headings are extracted and match the five live rows: Measurement of Capacity, Area, Three dimensional shapes, Two dimensional shapes, and Data collection.
- **Third-term Basic Science:** both `PRY 1 BASIC SCI.doc` and `PRY 1 A BASIC SCI.doc` yield four source-week blocks each, confirmed by rendering the original documents to PDF. They are distinct source binaries; all eight source rows map to eight live rows. Repeated titles across the two files are retained rather than deduplicated.
- **Third-term PHE:** no valid PHE topic is established by the mislabelled Computer Studies document. Do not infer PHE topics from it.

The row-level disposition is recorded in `PRIMARY1_LEGACY_GAP_LEDGER.csv`: 18 independently identified source lesson blocks are confirmed absent from the live register (eight English, seven Basic Science, two Civic Education and one Basic Technology). The four-count CCA difference remains a separate structure-review item, not four confirmed lesson omissions. The ledger also records the Civic week-seven title/body conflict.\n\n## Archive structure and provenance

The ZIP contains 42 entries: 39 top-level Word document entries and three nested term ZIPs. The 39 top-level documents resolve to 30 distinct binary fingerprints plus nine exact duplicate copies. The three nested term archives contain the 30 distinct document binaries. The extraction workflow verifies this structure automatically and retains the original third-term Mathematics, Basic Technology, Civic Education and both Basic Science Word documents in the visual-review artifact.

The archive's 11 legacy subject identities are Agricultural Science, Basic Science, Basic Technology, Civic Education, Computer Studies/ICT, Cultural and Creative Arts, English Language, Home Economics, Mathematics, Physical and Health Education and Social Studies. These remain separate from NERDC's 13 source bundles/178 topic records. Social Studies is not silently equated with Social and Citizenship Studies.

## Release guardrails

This is source reconciliation, not permission to activate packages. No AI lesson or assessment is authored here. No production DB write, import, migration, approval-state change, deployment or permission change is made. Existing approved content remains approved.
