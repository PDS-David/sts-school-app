# Primary 1 former-scheme archive audit

## Exact uploaded archive

- Filename: `BASIC ONE-20260507T065845Z-3-001.zip`
- SHA-256: `ef1f88a36002a621357191f7a8d6a3e839c5ac4db021604bcb59f3237ce637b0`
- Size: 129,930,205 bytes
- ZIP entries: 42 (39 top-level document files and three nested term ZIPs)
- Nested term ZIPs: first term SHA-256 `f0a2c50c12985fb7a0661748f1e45df52d4f754a4e2034794f43a9b1b520091b`; second term `6b8841baef101a1052dd017c19fa1c5ded55433140b2a97eb26b2740097d5f74`; third term `5831fc47567fe5b4b96c3a315a407decf3197c62ed73246e44477858f2fa6b17`.
- The three nested term archives contain 30 documents, all 30 with distinct SHA-256 fingerprints. The top-level 39 document entries represent the same 30 unique document binaries plus nine byte-identical duplicate copies. No source file is double-counted merely because it appears both at the top level and in a nested ZIP.

## Actual former-scheme subject list

The archive contains 11 distinct subject identities: Agricultural Science, Basic Science, Basic Technology, Civic Education, Computer Studies/ICT, Cultural and Creative Arts, English Language, Home Economics, Mathematics, Physical and Health Education, and Social Studies. Subject names are preserved as source identities; ICT is normalized to Computer Studies only for comparison with the existing production label.

## Source topic-heading extraction

Extractable source lesson/topic headings total **232** across the three terms:
- First term: 79 headings across nine subjects.
- Second term: 75 headings across eight readable subject files; the Mathematics file is not text-readable.
- Third term: 78 headings across ten readable subject files; the Basic Science file `A BASIC SCI.doc` is not text-readable, and the file labelled PHE is actually a byte-identical copy of the ICT/Computer Studies file.

These counts preserve repeated topics where the source assigns them to separate weeks (for example, Home Economics and CCA). Obvious duplicate heading occurrences within a single lesson block are not counted twice. They are source-heading counts, not a claim that every heading is a distinct curriculum competency.

## Reconciliation against current live Primary 1 records

The existing source crosswalk contains **220 live topic rows**. It is a live-record count, not a complete source-extraction count. By term, it has 58 first-term rows, 80 second-term rows and 82 third-term rows. The archive has 79, 75 and 78 readable topic headings respectively, with the two unreadable files and the mislabelled PHE file separately flagged.

Material discrepancies requiring resolution:
1. **First-term English:** 10 source headings versus two live rows. Eight source headings are not represented in the crosswalk.
2. **First-term Basic Science:** 10 source headings versus two live rows. Eight source headings are not represented in the crosswalk.
3. **First-term CCA:** six source headings versus one live row. Five source headings are not represented in the crosswalk.
4. **Third-term Civic Education:** 10 source headings versus eight live rows. The source includes `Democratic Rights`; the live crosswalk does not. The source's `Ruling parties in Nigeria` is represented under the different live title `Define Ruling parties`, which needs source-aware review rather than automatic equivalence.
5. **Third-term Basic Technology:** six source topic/subtopic headings versus seven live rows. The source headings and live labels differ; review before any additions or deletion.
6. **Third-term Mathematics:** six readable source headings versus seven live rows. `Telling the Time to the Hour` appears in live records but is not stated in the supplied readable source file. The source's weeks 3–4 section has no readable topic title.
7. **Second-term Mathematics:** five live rows exist, but the archive document `PRY 1 MATHS 2ND TERM.doc` yielded no usable text. Its content and topic allocations cannot be verified from this copy.
8. **Third-term Basic Science:** four headings are readable from `PRY 1 BASIC SCI.doc`. Four live rows point to `PRY 1 A BASIC SCI.doc`, which yielded no usable text. Do not infer its topics.
9. **Third-term PHE:** `PRY 1 PHE 3RD TERM.doc` has the same SHA-256 and same Computer Studies content as the third-term ICT file. It is a mislabelled duplicate, not evidence of a PHE scheme. No PHE topics are inferred from it.
10. **First-term source omissions:** the first-term English, Basic Science and CCA files contain source-supported headings beyond the currently crosswalked rows. These are candidates for a staged reconciliation, not permission to overwrite or downgrade approved content.

## Extraction and quality controls

- The source documents include legacy Word files with ZIP/OOXML containers despite a `.doc` extension. Extraction was performed from their document XML; genuinely unreadable files are called out above.
- The archive and each nested term ZIP are fingerprinted. The 39 top-level document hashes in the pre-existing source-hash register remain the file-level provenance inventory.
- The former-scheme source coverage is reported independently from revised NERDC coverage. No equivalence is assumed between Social Studies and Social and Citizenship Studies.
- No AI lesson or assessment was authored in this audit. No production database write, package activation, approval change or deployment was performed.
