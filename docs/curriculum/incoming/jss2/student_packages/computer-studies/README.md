# JSS 2 Computer Studies — First Term draft package

**Package status: incoming draft; not approved for student delivery or database import.**


- `EVIDENCE_COMPLETION_REGISTER.csv` contains 30 objective-level evidence rows. Every row starts as `not_assessed`; teacher/subject review remains pending.

## Source and coverage

- Original source: `E- note Jss 2.pptx` in `docs/curriculum/sources/JSS2-original.zip`.
- Original archive SHA-256: `c11ac3cc76b958f6b20f3ba21f44077a89ef4a82a192443fae5266f672076627`.
- PPTX member SHA-256: `055791a007d36d0a3b8217821a293fcdc6874b855563ffba72649c26554ba77c`.
- Source extraction: `../../computer-studies-t1-source-extract.md` (94 slides, 454 text paragraphs/table rows).
- Authored lesson drafts: 10 (Weeks 1–10 source sequence).
- Authored objective register: 30 objective rows. These are **not** claimed to be verbatim NERDC performance objectives.
- Revision/assessment draft: `REVISION_AND_ASSESSMENT.md`.
- Alignment: `JSS2_COMPUTER_STUDIES_ALIGNMENT.csv`.

## Important source reconciliation findings

1. The scheme on source slide 2 lists Week 9 as “Conversion of Number Bases”, but the lesson slides 76–84 label Week 9 “Binary Addition & Subtraction” and teach addition, subtraction and multiplication. The mismatch is held for subject-teacher confirmation; the package preserves the lesson-slide content without silently changing its week.
2. The source combines number bases under “Week 7/8”. The authored package splits this into two teaching units within the same combined source-week group; it does not invent a separate scheme boundary.
3. The source says both 1,000 bytes and 1,024 bytes make a kilobyte. This is clarified using decimal and IEC binary prefixes: kB/MB/GB use powers of 1,000; KiB/MiB/GiB use powers of 1,024. See the references below.
4. The source says a word is two bytes. Word size depends on processor architecture; the lesson avoids presenting 16 bits as a universal rule.
5. The source's ROM description is overgeneralised. Different ROM technologies have different programming/update properties; the lesson avoids saying all ROM is permanently unchangeable.
6. The source's operating-system list includes old releases. These are retained as historical examples; contemporary examples are added without implying that the source itself named them.

## References used for factual clarification

- NIST, *Definitions of the SI units: The binary prefixes*: https://pml.nist.gov/cuu/Units/binary.html
- International Electrotechnical Commission, *Prefixes for binary multiples*: https://www.iec.ch/prefixes-binary-multiples

## Approval gates

- Computer Studies subject lead to confirm Week 9 alignment and any school scheme correction.
- Subject lead to review authored objectives, lesson explanations, worked examples and assessment answer guide.
- Teacher to confirm the available software, hardware and practical activities.
- Visual inspection of all original slides, including diagrams, pictures and animations, remains necessary; text extraction cannot capture those assets.
- No term approval, production import, database write or student-facing release is authorised by this package.
