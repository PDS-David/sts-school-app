# Primary (Basic 1–6) source archives

Original curriculum archives as supplied (Google Drive exports, May 2026). Stored for traceability; **archive-byte integrity is verified**, but the content is not imported or approved as student curriculum. Import-preparation only.

| Class | Stored as | Original SHA-256 |
|---|---|---|
| Basic 1 (Primary 1) | `BASIC_ONE-20260507T065845Z-3-001.zip.part000` + `.part001` | ef1f88a36002a621357191f7a8d6a3e839c5ac4db021604bcb59f3237ce637b0 |
| Basic 2 (Primary 2) | `BASIC_TWO-20260507T065903Z-3-001.zip` | cbb5aacb7b4477d2b2eb126ade0a2639f1ad26a92a935bd4658322a56e848b9f |
| Basic 3 (Primary 3) | `BASIC_THREE-20260507T065900Z-3-001.zip.part000` + `.part001` | cdc7c24e669cc464b8a8d37389c4f4f997df5446b0162a33f9fefbe8c22b61f3 |
| Basic 4 (Primary 4) | `BASIC_FOUR-20260507T065839Z-3-001.zip.part000` + `.part001` | 69731806a1c59185a4d5f8f408cb87fb0897778265d654676e134615b88d4da5 |
| Basic 5 (Primary 5) | `BASIC_FIVE-20260506T172525Z-3-001.zip` | 1cb76583aaa8ecf145e1cd394a3c72be06c34432f625b45c61f6d3af4fe8e4b4 |
| Basic 6 (Primary 6) | `BASIC_SIX-20260507T065850Z-3-001.zip` | 59d6cbebc0542f5d6edded151c18499658c101a208fc6c362bec2a2645d2a466 |

## Why some files are split
GitHub rejects files over 100 MB and Git LFS is not set up. Basic 1, 3 and 4 exceeded the limit, so they are split into 90 MiB byte-parts. Rejoin, then check the hash above.

Linux/macOS/Git Bash:
`cat BASIC_ONE-20260507T065845Z-3-001.zip.part* > BASIC_ONE-20260507T065845Z-3-001.zip && sha256sum BASIC_ONE-20260507T065845Z-3-001.zip`

Windows CMD:
`copy /b BASIC_ONE-20260507T065845Z-3-001.zip.part000 + BASIC_ONE-20260507T065845Z-3-001.zip.part001 BASIC_ONE-20260507T065845Z-3-001.zip`
`certutil -hashfile BASIC_ONE-20260507T065845Z-3-001.zip SHA256`

Repeat with the THREE and FOUR names for those classes.


## Automated archive integrity verification — 2026-11-30

GitHub Actions workflow run `46352792072` reconstructed the split Basic 1, Basic 3 and Basic 4 ZIPs in temporary runner storage, verified all six recorded SHA-256 values, and passed `unzip -t` for all six archives. No reconstructed ZIPs or extracted members were committed.

| Class | Verified SHA-256 | ZIP members | Result |
|---|---|---:|---|
| Primary 1 | `ef1f88a36002a621357191f7a8d6a3e839c5ac4db021604bcb59f3237ce637b0` | 42 | SHA-256 + ZIP integrity passed |
| Primary 2 | `cbb5aacb7b4477d2b2eb126ade0a2639f1ad26a92a935bd4658322a56e848b9f` | 52 | SHA-256 + ZIP integrity passed |
| Primary 3 | `cdc7c24e669cc464b8a8d37389c4f4f997df5446b0162a33f9fefbe8c22b61f3` | 46 | SHA-256 + ZIP integrity passed |
| Primary 4 | `69731806a1c59185a4d5f8f408cb87fb0897778265d654676e134615b88d4da5` | 44 | SHA-256 + ZIP integrity passed |
| Primary 5 | `1cb76583aaa8ecf145e1cd394a3c72be06c34432f625b45c61f6d3af4fe8e4b4` | 46 | SHA-256 + ZIP integrity passed |
| Primary 6 | `59d6cbebc0542f5d6edded151c18499658c101a208fc6c362bec2a2645d2a466` | 56 | SHA-256 + ZIP integrity passed |

**Scope:** this confirms archive bytes and ZIP structure only. It does not certify subject mapping, curriculum correctness, reuse rights, term coverage or production readiness.