# Primary 1 former-scheme source reconciliation — corrected extraction

**Authoritative archive:** `BASIC ONE-20260507T065845Z-3-001.zip`  
**Archive SHA-256:** `ef1f88a36002a621357191f7a8d6a3e839c5ac4db021604bcb59f3237ce637b0`

The verified readable source-heading count is **239**: 77 first term, 80 second term, 82 third term. This replaces the earlier 230-heading count. The increase is evidence-based: the second-term Mathematics file yields five source headings, and the previously unparsed third-term `PRY 1 A BASIC SCI.doc` yields four further headings. Both files were already present in the original archive.

| Subject | Term 1 source | Term 1 live | Term 2 source | Term 2 live | Term 3 source | Term 3 live |
|---|---:|---:|---:|---:|---:|---:|
| Agricultural Science | 0 | 0 | 0 | 0 | 8 | 8 |
| Basic Science | 9 | 2 | 10 | 10 | 8 | 8 |
| Basic Technology | 10 | 10 | 10 | 10 | 6 | 7 |
| Civic Education | 9 | 9 | 0 | 0 | 10 | 8 |
| Computer Studies | 10 | 10 | 10 | 10 | 8 | 8 |
| Cultural & Creative Arts | 5 | 1 | 10 | 10 | 10 | 10 |
| English Language | 10 | 2 | 11 | 11 | 10 | 10 |
| Home Economics | 0 | 0 | 10 | 10 | 10 | 10 |
| Mathematics | 7 | 7 | 5 | 5 | 6 | 7 |
| Physical & Health Education | 8 | 8 | 4 | 4 | 0* | 0 |
| Social Studies | 9 | 9 | 10 | 10 | 6 | 6 |
| **Total** | **77** | **58** | **80** | **80** | **82** | **82** |

`0*`: the document labelled third-term PHE is a distinct binary, but its extracted body contains the Computer Studies topic sequence (common IT devices, GSM phones, calculator, and related devices). It is not PHE source evidence and is excluded from PHE coverage. It is not byte-identical to the third-term ICT document.

## Source/live gaps and dispositions

- **First-term English:** 10 source headings vs 2 live rows; eight source headings are not represented.
- **First-term Basic Science:** 9 source headings vs 2 live rows; seven source headings are not represented.
- **First-term CCA:** 5 source headings vs 1 live row; four source headings are not represented.
- **Third-term Civic Education:** 10 source headings vs 8 live rows. `Democratic Rights` is missing from the live crosswalk. `Ruling parties in Nigeria` is represented under the different live title `Define Ruling parties`; this requires source-aware review.
- **Third-term Basic Technology:** six source headings vs seven live rows; title mapping requires review.
- **Third-term Mathematics:** six readable source headings vs seven live rows. The live title `Telling the Time to the Hour` is not present in extracted text; the source's weeks 3–4 block has no readable heading. Inspect the original page layout before deciding whether this is an omission or an image-only source heading.
- **Second-term Mathematics:** five source headings are now extracted and match the five live rows: Measurement of Capacity, Area, Three dimensional shapes, Two dimensional shapes, and Data collection.
- **Third-term Basic Science:** both `PRY 1 BASIC SCI.doc` and `PRY 1 A BASIC SCI.doc` yield four headings each. They are distinct source binaries; all eight source rows map to eight live rows. Repeated titles across the two files are retained rather than deduplicated.
- **Third-term PHE:** no valid PHE topic is established by the mislabelled Computer Studies document. Do not infer PHE topics from it.

## Archive structure and provenance

The ZIP contains 42 entries: 39 top-level Word document entries and three nested term ZIPs. The 39 top-level documents resolve to 30 distinct binary fingerprints plus nine exact duplicate copies. The three nested term archives contain the 30 distinct document binaries. This structure is now checked automatically by `scripts/audit-primary1-source-archive.mjs`.

The archive's 11 legacy subject identities are Agricultural Science, Basic Science, Basic Technology, Civic Education, Computer Studies/ICT, Cultural and Creative Arts, English Language, Home Economics, Mathematics, Physical and Health Education and Social Studies. These remain separate from NERDC's 13 source bundles/178 topic records. Social Studies is not silently equated with Social and Citizenship Studies.

## Release guardrails

This is source reconciliation, not permission to activate packages. No AI lesson or assessment is authored here. No production DB write, import, migration, approval-state change, deployment or permission change is made. Existing approved content remains approved.
