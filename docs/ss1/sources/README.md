# SS1 original source access

The owner explicitly requested repository upload of the supplied SS1 archive. `SSS1-original.zip` is byte-identical to the supplied `SSS 1-20260507T072431Z-3-001 (1)(1).zip`; only its repository filename changed.

- SHA256: `024487129a86c3a89e55293b3ad71b0dfe8b8969ea55bbc64dbfdc17565c9a3e`
- Bytes: 35,828,550
- Exact internal names/hashes: `docs/ss1/IMPLEMENTATION_20261026/SOURCE_ASSIGNMENTS.csv` and each subject source registry/task.

## Reusable clause for every agent

Retrieve the source from `docs/ss1/sources/SSS1-original.zip` in your current checkout of PDS-David/sts-school-app. Verify the archive SHA256 above, then extract only the exact member(s) named by your task into private scratch space. Verify each member's recorded SHA256 before reading/converting. Use existing extraction/locator conventions and inspect original structure where plain text loses tables, underlining, figures or equations. Reuse completed source inventory/evidence. Do not ask for files already present and hash-matching in the repo. Do not infer that a filename match proves byte identity. Keep extracted originals/private conversions out of commits. If a required member is absent or hash-mismatched, report the exact member and expected/observed hash rather than substituting another source.

The explicit archive upload instruction supersedes the earlier contract's archive-placement prohibition for this original ZIP only. It does not authorise additional private extracts, credentials, external textbook reproduction or unrelated content. All curriculum evidence, approval and rights gates remain in force.


## Full source-member integrity audit — 2026-11-13

The owner-attached archive was checked against every row in `docs/ss1/IMPLEMENTATION_20261026/SOURCE_ASSIGNMENTS.csv`.

- Archive SHA-256: `024487129a86c3a89e55293b3ad71b0dfe8b8969ea55bbc64dbfdc17565c9a3e` (matches the archive identity above).
- Archive size: 35,828,550 bytes.
- ZIP integrity: passed; no corrupt member was reported.
- Manifest rows checked: 61.
- Exact archive members found: 61 of 61.
- Member SHA-256 matches: 61 of 61.
- Missing assigned members: 0.
- Hash mismatches: 0.
- Unassigned archive members: 0.

Each member was hashed directly from the uploaded ZIP bytes and compared with its manifest SHA-256. No member was renamed, rewritten or committed as an extracted file.

**Scope boundary:** this establishes byte identity between the supplied archive members and the manifest. It does not independently establish that a filename/header is mapped to the correct subject, that the source curriculum is factually current, that reuse rights are granted, or that a subject is approved or student-ready. Those checks remain separate queue tasks and gates.


## Automated archive integrity recheck — 2026-11-30

GitHub Actions workflow run `46352792072` reverified the archive SHA-256, passed `unzip -t`, and confirmed 61 members. The earlier full source-member audit remains recorded above. This does not approve the legacy SS1 archive for the revised 2026/27 SS1 curriculum.
