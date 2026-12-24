# Primary 1 former-scheme source reconciliation — corrected

**Authoritative archive:** `BASIC ONE-20260507T065845Z-3-001.zip`  
**Archive SHA-256:** `ef1f88a36002a621357191f7a8d6a3e839c5ac4db021604bcb59f3237ce637b0`

The corrected readable source-heading count is **230**: 77 first term, 75 second term, 78 third term. This supersedes the preliminary 232-heading total in the earlier audit. Two repeated document-layout blocks were removed: first-term Basic Science `Types of soil` and first-term CCA `Types of Craft`.

| Subject | Term 1 source | Term 1 live | Term 2 source | Term 2 live | Term 3 source | Term 3 live |
|---|---:|---:|---:|---:|---:|---:|
| Agricultural Science | 0 | 0 | 0 | 0 | 8 | 8 |
| Basic Science | 9 | 2 | 10 | 10 | 4 | 8 |
| Basic Technology | 10 | 10 | 10 | 10 | 6 | 7 |
| Civic Education | 9 | 9 | 0 | 0 | 10 | 8 |
| Computer Studies | 10 | 10 | 10 | 10 | 8 | 8 |
| Cultural & Creative Arts | 5 | 1 | 10 | 10 | 10 | 10 |
| English Language | 10 | 2 | 11 | 11 | 10 | 10 |
| Home Economics | 0 | 0 | 10 | 10 | 10 | 10 |
| Mathematics | 7 | 7 | 0* | 5 | 6 | 7 |
| Physical & Health Education | 8 | 8 | 4 | 4 | 0** | 0 |
| Social Studies | 9 | 9 | 10 | 10 | 6 | 6 |
| **Total** | **77** | **58** | **75*** | **80** | **78** | **82** |

`0*`: the second-term Mathematics file is present but no usable text was extracted; five live rows cannot be validated from this source copy. It does not mean the curriculum contains zero Mathematics topics.

`0**`: the file labelled third-term PHE is byte-identical to the third-term ICT/Computer Studies document and contains Computer Studies material, not PHE evidence.

## Main source/live gaps

- First-term English: 10 source headings vs 2 live rows; eight source headings are not represented.
- First-term Basic Science: 9 source headings vs 2 live rows; seven source headings are not represented.
- First-term CCA: 5 source headings vs 1 live row; four source headings are not represented.
- Third-term Civic Education: 10 source headings vs 8 live rows. `Democratic Rights` is missing from the live crosswalk. `Ruling parties in Nigeria` is represented under the different title `Define Ruling parties`; this requires source-aware review.
- Third-term Basic Technology: six source headings vs seven live rows; title mapping requires review.
- Third-term Mathematics: six readable source headings vs seven live rows. `Telling the Time to the Hour` is not in the readable supplied file.
- Third-term Basic Science: four headings are readable from `PRY 1 BASIC SCI.doc`; the second source file `PRY 1 A BASIC SCI.doc` is unreadable and four live rows reference it.
- No third-term PHE content can be accepted from the mislabelled duplicate ICT file.

## Archive structure

The ZIP contains 42 entries: 39 top-level document files and three nested term ZIPs. The nested archives contain 30 distinct document binaries; the 39 top-level document entries comprise those same 30 binaries plus nine byte-identical duplicates. The archive's 11 legacy subject identities are Agricultural Science, Basic Science, Basic Technology, Civic Education, Computer Studies/ICT, Cultural and Creative Arts, English Language, Home Economics, Mathematics, Physical and Health Education and Social Studies.

These are legacy scheme records and remain separate from NERDC's 13 source bundles/178 topic records. Social Studies is not silently equated with Social and Citizenship Studies.

## Release guardrails

This is source reconciliation, not permission to activate packages. No AI lesson or assessment is authored here. No production DB write, import, migration, approval-state change, deployment or permission change is made. Existing approved content remains approved.
