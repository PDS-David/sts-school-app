# Primary 5 legacy curriculum — MVP reconciliation

**Scope:** Primary 5 only. This is a read-only source-to-production reconciliation. It does not import, rewrite or delete legacy topic rows, stage NERDC packages, or activate a new curriculum.

## Verified archive baseline

- Original archive: `BASIC_FIVE-20260506T172525Z-3-001(1).zip`
- SHA-256: `1cb76583aaa8ecf145e1cd394a3c72be06c34432f625b45c61f6d3af4fe8e4b4`
- Size: 96,065,143 bytes
- Prior archive integrity run: GitHub Actions [46352792072](https://github.com/PDS-David/sts-school-app/actions/runs/46352792072) verified all six Primary 1–6 archive fingerprints and ZIP integrity. The Primary 5 archive has 46 ZIP members, 42 Word-document entries, 30 unique Word-document hashes and three nested term archives.
- The Primary 5 source hash register has 42 registered curriculum-document entries. The ZIP also contains one transient Microsoft Office lock file (`~$Y 5 Maths Ist term.docx`), which is excluded from curriculum parsing and hash matching. Duplicate registered entries are aliases, not additional source lessons.

## Production baseline — read-only, 25 December 2026

The live `sts_school_db_2` database contains **214 Primary 5 topic rows across 10 subjects and 26 subject/term/source buckets**.

| Term | Live topics |
|---|---:|
| First | 66 |
| Second | 74 |
| Third | 74 |
| **Total** | **214** |

The 214-row live crosswalk matches production by topic ID, class, subject, term, order, title, source filename, source-reference presence and character count, normalized term-FK presence, description presence and summary presence. **214/214 match; zero missing, mismatched or extra rows.** This is a read-only verification; no production writes were performed.

The 26 source buckets reconcile to exact archive SHA-256 fingerprints. 207 rows have exact class/term filenames; seven use a legacy `.doc` / `.docx` extension alias but have an exact matching archive hash. The hash, not the extension spelling, is the source identity.

## Source gaps — leave empty, do not fabricate

The following seven subject/term cells have no Primary 5 source in the supplied Basic Five archive:

- Basic Science — First Term
- Computer Studies — Third Term
- Home Economics — First Term
- Home Economics — Second Term
- Basic Technology — First, Second and Third Terms (no Primary 5 Basic Technology source was found)

These are source gaps, not permission to borrow Primary 3/4/6 material or assign NERDC topics to the legacy three-term curriculum. The existing 214 topics remain intact and usable; do not create placeholder topics for absent cells.

## Concise PHE source references

Three Primary 5 Physical & Health Education Third-Term references are shorter than 60 characters (topic IDs 197, 204 and 205). Topic 197 contains a brief martial-arts/judo outline and remains deliverable. Topics 204 (ways of taking drugs) and 205 (alcohol and tobacco) contain only week/topic headings, with no teachable body; they remain in the audit database but are withheld from student/parent subject discovery, topic lists, lesson, asset and progress endpoints. Do not apply a blanket minimum-character rule: make this narrow decision against the exact two source rows.

## Separate NERDC language intake

The owner-uploaded `P5.zip` intake is separately recorded in [FINDING-P5-LANGUAGE-INTAKE-001](../inventory-evidence/FINDING-P5-LANGUAGE-INTAKE-001.md):

- Yoruba: PDF received (30 pages); full ordered topic extraction and page-image verification of tone marks/diacritics remain incomplete.
- Hausa: PDF received (34 pages); full ordered topic extraction remains incomplete. Preserve the printed Waƙa evaluation wording.
- Igbo: no PDF was present in the supplied ZIP.

These are partial intake records only. They are not approved NERDC packages, not mapped to school terms, and not available for student NERDC preview. No Primary 5 NERDC bundle is included in the current verified source register. Do not show P1/P2/P4 NERDC content under a P5 label.

## MVP disposition

**Accept the existing 214 source-matched legacy Primary 5 topics for MVP student learning.** Keep the seven source gaps empty, retain the three meaningful concise PHE references, and keep the language/NERDC intake separate and unavailable until source extraction and review are complete.

No production database writes, imports, migrations, curriculum activation or deployment are part of this P5 workstream.
