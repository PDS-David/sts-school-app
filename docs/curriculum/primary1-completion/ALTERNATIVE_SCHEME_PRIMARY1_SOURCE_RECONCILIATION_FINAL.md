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

The 242 archive-heading count and 220 live-row count are not a one-to-one content comparison. A read-only inspection of the live `source_reference` fields shows that several source-week/topic blocks are already stored together inside a single live topic row. The row-count difference must therefore be separated into absent content, partial references, bundled content and title/body defects; it must not be treated as 22 wholly missing lessons.

- **First-term English:** 10 source headings vs 2 live rows. The **Phonological Awareness** animal-sounds block is absent. Seven other source blocks (Phonemic awareness, Phonemic awareness 3, Phonics, Phonics 2, Phonics 3, Fluency and Fluency 2) are present inside live rows 504 and 505 but are not separately addressable. The two live titles correspond to Phonemic awareness 2 and Phonics 4.
- **First-term Basic Science:** 9 source headings vs 2 live rows. Week 1 classroom observation is absent. Week 2 school observation appears only as a short objective/assessment fragment in row 482; its substantive teaching block is not present. The combined Week 4/5 road-types block, Week 6 walking-safety block and Week 7 crossing-safety block are present but bundled in row 482. Week 9 soil types and Week 10 importance/uses of soil are present but bundled in row 483. The Week 3 home and Week 8 meaning-of-soil blocks correspond to the two live row titles.
- **First-term CCA:** five source lesson blocks vs one live row. Live row 494 contains the Week 2/3 **Functional arts** lesson and examples/subsections (Broom, Cup, Small purse and Craft in the home). Four independently headed blocks are absent from the live source reference: Week 1 **Introduction of art**, Week 4/5 **Meaning of craft**, Week 6/8 **Types of craft**, and Week 9/10 **Drawing of different craft items**. The latter three are confirmed by the exact-binary-hash-pinned source-text override, whose PDF extraction hash is `e7e0eed1b81ce5bd9579202c30eab9cb0a068394d293cb8abfd8eb0148ff8698`; each has its own topic heading, objectives and assessment. The wrapped source heading `Types of` / `Craft` is normalized to **Types of craft** without changing its content. Keep Broom, Cup and Small purse as examples under Functional arts; do not create separate topics for them.
- **Third-term Civic Education:** 10 source week headings vs 8 live rows. Week 1 **Why study Civic Education** and Week 2 **Democratic Rights** are absent. Week 3 **Civic Rights** is present in live row 653's source reference, but the live title repeats `why study civic education`. Week 6 source heading **Ruling parties in Nigeria** is stored under live title `Define Ruling parties` (row 656). Week 7's source heading/content says `Importance of Civic Education`, while its presentation instruction says `Importance of political parties` (row 657). Week 10's Topic field says `why study civic education`, while the source body teaches HIV/AIDS (row 660). Preserve these source/title conflicts for owner review; do not duplicate or silently relabel the content.
- **Third-term Basic Technology:** eight source week blocks vs seven live rows. Week 10 **Generating energy** is present at the end of live row 642's source reference, following the Week 9 Sound Energy block. It is not separately addressable; row 642 is titled `SOUND ENERGY`. This is a bundling issue, not absent source content.
- **Third-term Mathematics:** seven source week blocks vs seven live rows. The original third-term Mathematics Word document was rendered to PDF and visually inspected. Its week 3–4 pages contain clock faces and exercises including “It is 11 o'clock”, confirming the live `Telling the Time to the Hour` row. The text-only Word extractor had missed this image-heavy block; it is not a missing topic.
- **Second-term Mathematics:** five source headings are extracted and match the five live rows: Measurement of Capacity, Area, Three dimensional shapes, Two dimensional shapes, and Data collection.
- **Third-term Basic Science:** both `PRY 1 BASIC SCI.doc` and `PRY 1 A BASIC SCI.doc` yield four source-week blocks each, confirmed by rendering the original documents to PDF. They are distinct source binaries; all eight source rows map to eight live rows. Repeated titles across the two files are retained rather than deduplicated.
- **Third-term PHE:** no valid PHE topic is established by the mislabelled Computer Studies document. Do not infer PHE topics from it.

The row-level disposition is recorded in `PRIMARY1_LEGACY_GAP_LEDGER.csv`: eight confirmed absent lesson blocks (English Phonological Awareness; Basic Science Week 1; CCA Introduction of art, Meaning of craft, Types of craft and Drawing of different craft items; and Civic Education Weeks 1 and 2); one partial Basic Science Week 2 source reference; and 13 source blocks bundled inside existing live rows. Four additional Civic title/body mismatches are recorded with zero additional gap count. These dispositions account for the 22-row-count discrepancy without falsely treating all 22 as absent curriculum content.

## Archive structure and provenance

The ZIP contains 42 entries: 39 top-level Word document entries and three nested term ZIPs. The 39 top-level documents resolve to 30 distinct binary fingerprints plus nine exact duplicate copies. The three nested term archives contain the 30 distinct document binaries. The extraction workflow verifies this structure automatically and retains the original third-term Mathematics, Basic Technology, Civic Education and both Basic Science Word documents in the visual-review artifact.

The archive's 11 legacy subject identities are Agricultural Science, Basic Science, Basic Technology, Civic Education, Computer Studies/ICT, Cultural and Creative Arts, English Language, Home Economics, Mathematics, Physical and Health Education and Social Studies. These remain separate from NERDC's 13 source bundles/178 topic records. Social Studies is not silently equated with Social and Citizenship Studies.

## Release guardrails

This is source reconciliation, not permission to activate packages. No AI lesson or assessment is authored here. No production DB write, import, migration, approval-state change, deployment or permission change is made. Existing approved content remains approved.
