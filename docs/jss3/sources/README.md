# JSS 3 original source archives

The owner explicitly asked for these three supplied JSS 3 term archives to be uploaded to the repository (2026-11-30). Each file is byte-identical to its upload. Only a random upload prefix was dropped from the filename.

| File | Term | Bytes | Members | SHA-256 |
|---|---|---|---|---|
| `JSS3_1ST_TERM_-20230730T165411Z-001.zip` | 1st Term | 4,591,225 | 14 | `1db47925c9a9e1f05b407266b69c98dc472c9adac115ada86decc53bc6a4a20a` |
| `JSS3_2ND_TERM_-20230730T165414Z-001.zip` | 2nd Term | 3,249,985 | 14 | `aa39de84484f35ae43fe591cda544ac08b244a0b5e2935316fdf7aeb4e70e937` |
| `JSS3_3RD_TERM_-20230730T165421Z-001.zip` | 3rd Term | 12,072,759 | 11 | `c8072c2fac6b19ec19073aa294c9f940b8dae833e13e15db071365638cfaf96b` |

To verify: `cd docs/jss3/sources && sha256sum -c SHA256SUMS`

## Automated archive integrity recheck (2026-11-30)

GitHub Actions workflow run `46352792072` rechecked the SHA-256 values and passed `unzip -t` for all three committed term archives: 14 First-Term members, 14 Second-Term members and 11 Third-Term members.

## Member integrity check (2026-11-30)

Each member was hashed directly from the ZIP bytes and compared with `docs/curriculum/20261129-secondary-audit/JSS3_SOURCE_HASH_COMPARISON.csv`. The CSV's expected hash and nested-ZIP hash both count as a match.

- ZIP integrity (`unzip -t`): passed for all three archives.
- Members: 39 (14 + 14 + 11).
- Matches to the recorded manifest: **38 of 39**.
- **One difference:** `JSS3 1ST TERM /JSS3 Alpha term music Enote.rtf` (sha256 `23473ea2d277…`, 11,518,407 bytes) is present in this archive. The manifest instead records `JSS3 1ST TERM /JSS3 Alpha term music Enote.docx`, which does **not** exist in these archives. Before anyone relies on this archive for JSS 3 1st Term Music, the owner must say which file is authoritative. `ingestTopics.ts` treats RTF as an unsupported format, by design.

## Reusable clause for agents

Retrieve the sources from `docs/jss3/sources/` in your checkout of PDS-David/sts-school-app. Verify the archive SHA-256 values above, then extract only the members your task names into private scratch space outside the repo. Verify each member hash against the JSS3 manifests before reading. Keep extracted files and conversions out of commits. Do not ask for files that are already present here and match their hashes.

**Scope:** this record establishes byte identity only. It does not approve curriculum content, subject mapping, reuse rights or student readiness. All existing JSS 3 gates still apply, including Third Term BECE-preparation handling (`docs/jss3/`).
