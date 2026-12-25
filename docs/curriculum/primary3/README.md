# Primary 3 MVP source reconciliation

**Scope:** Primary 3 only. This is a read-only reconciliation and learner-delivery correction; it does not import or rewrite legacy topic rows.

## Verified archive identity

- Original archive: `BASIC_THREE-20260507T065900Z-3-001(1).zip`
- SHA-256: `cdc7c24e669cc464b8a8d37389c4f4f997df5446b0162a33f9fefbe8c22b61f3`
- Size: 128,711,738 bytes
- Previously verified archive integrity: 46 ZIP members, 43 Word-document entries, 27 unique Word-document hashes and three nested term archives (Actions run [46352792072](https://github.com/PDS-David/sts-school-app/actions/runs/46352792072)).

## Read-only production baseline

The connected production database `sts_school_db_2` returned **226 Primary 3 topics across 10 subjects**, with no missing source references. Term totals are First 76, Second 72, Third 78. Every live row maps to an exact Primary 3 / subject / term / basename / SHA-256 source entry in the committed archive hash register. The 226-row crosswalk is in `P3_LIVE_TOPIC_SOURCE_CROSSWALK_20261225.csv`; its source-bucket register is `P3_SOURCE_RECONCILIATION_20261225.csv`, and the two excluded Home Economics duplicate entries are in `P3_SOURCE_EXCLUSIONS_20261225.csv`.

The 43 source-register entries reconcile to 27 unique document hashes. Two Home Economics Second-Term entries are excluded because they are byte-identical to the Primary 4 Home Economics Third-Term source; Primary 3 has no genuine Home Economics source in that archive. No P3 topic is sourced from either excluded file.

## MVP learner delivery decisions

- Keep all existing P3 topics except one unsubstantiated Computer Studies Third-Term row: topic `Floppy Disk/Diskette`, source `THIRD TERM PRY 3 COMPUTER PRY   3.doc`, has only the marker `WEEK 9&10` (9 characters) in its live source reference. It remains in the database for audit but is withheld from student/parent subject discovery, topic lists and direct lesson/progress endpoints. No lesson is generated from a title-only row.
- The Basic Technology Third-Term `Revision` placeholder has a short source reference, but is safely grounded in the other registered P3 Basic Technology Third-Term source topics. Its lesson prompt must use only those same-class, same-subject, same-term sibling sources.
- The two short-reference rows are recorded in `P3_SHORT_SOURCE_REFERENCES_20261225.csv`.
- No missing source content is fabricated. Existing empty legacy source buckets are not treated as an automatic requirement to create extra subjects or terms.

## NERDC preview

No verified Primary 3 NERDC topic/outcome bundles are present in the current source register. P3 must not display Primary 1, 2 or 4 NERDC material under a P3 label. The legacy P3 curriculum remains the active teaching curriculum; P3 NERDC preview remains unavailable until grade-specific source evidence is uploaded and verified.

## Safety

- No production topic rows were inserted, updated or deleted.
- No NERDC package was staged or activated.
- No term assignment or source attribution was inferred from a different class.
- The learner correction is limited to the exact P3 Computer Studies source row above.

**MVP disposition:** the existing P3 legacy curriculum is usable for MVP student learning after the narrow unsubstantiated-row guard and sibling-grounded Revision handling are deployed. One unsubstantiated row is withheld; all other 225 rows remain learner-visible subject to existing access rules.
