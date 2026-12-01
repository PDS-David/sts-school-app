# Render PostgreSQL backup and restore procedure

## Current target

- Render database: `sts_school_db_2`
- Source PostgreSQL major version: 18
- Current compute plan: paid `0.1c-256mb` (Basic 256MB), Frankfurt; the database has a 1 GB disk. The previously recorded Free-plan expiry warning no longer applies.
- Paid Render Postgres includes point-in-time recovery (PITR). The recovery window depends on the Render workspace plan (Hobby: 3 days; Pro or higher: 7 days). On-demand logical exports are retained by Render for 7 days. Confirm the currently available window and latest export on the database's Recovery page; see [Render Postgres Recovery and Backups](https://render.com/docs/postgresql-backups).
- The GitHub Actions workflow `.github/workflows/render-postgres-backup.yml` creates an encrypted custom-format dump daily at 02:20 UTC, on a workflow-file update to `master`, and on manual dispatch.
- Encrypted GitHub artifacts are retained for 90 days. This is an immediate recovery bridge, not a substitute for long-term off-site object storage.

## Required GitHub secrets

### `RENDER_POSTGRES_EXTERNAL_URL` (environment secrets)

The database's **External** connection URL, with `sslmode=require`. Never put the URL in source control, a workflow input, a log or a chat. It is read from GitHub **Environments** (Settings → Environments), with one copy in each:

- `database-backup`: used only by the backup workflow. Deployment branches are restricted to `master`, and no required reviewer is configured because the scheduled backup must run unattended.
- `production`: used only by the manual migration workflow. Its existing protection rules are unchanged.

Add the secret to each environment under **Environment secrets** (not Variables). The repository-level copy of this secret is left in place until both workflows have run successfully using their environment secrets.

### `BACKUP_AGE_RECIPIENT` (repository secret)

Set under **Settings → Secrets and variables → Actions → Repository secrets**: an age public recipient (starts with `age1`). Keep the corresponding private identity offline and outside GitHub.

### Cloudflare R2 credentials (database-backup environment secrets)

Set these under **Settings → Environments → database-backup → Environment secrets**:

- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`

The workflow uploads only age-encrypted backup files and their checksum/manifest/restore summary to the private R2 bucket `sts-school-postgres-backups`. Its S3 endpoint is `https://82d65b797005eaecf399906613fa60d2.r2.cloudflarestorage.com`, with S3 region `auto`. The bucket was created in Western Europe (WEUR). The access token should be scoped to Object Read & Write on this bucket only. Never put either credential in source control, logs, a workflow input or chat.

Generate an age identity on a trusted workstation:

```sh
age-keygen -o backup-identity.txt
```

Store the displayed public recipient in `BACKUP_AGE_RECIPIENT`. Keep `backup-identity.txt` in a secure offline location. Do not commit it or upload it to the repository. Losing the private identity makes every backup encrypted to its public recipient unrecoverable.

## Automated backup and restore verification

The workflow performs these steps against the production database:

1. Connects with TLS and creates a PostgreSQL 18 custom-format `pg_dump`.
2. Starts a disposable PostgreSQL 18 instance.
3. Creates an empty UTF-8 database from `template0`.
4. Runs `pg_restore --list` to inspect the archive.
5. Restores with native `pg_restore --verbose --exit-on-error --single-transaction --no-owner --no-privileges`.
6. Checks the restored database version, public-table count, migration count, student count, physical report-roster membership count and audit-event count.
7. Encrypts the dump with age, removes the plaintext dump from the runner workspace, computes SHA-256 and uploads the encrypted archive, checksum, manifest and restore-verification summary.

The disposable restore is isolated from production. A successful workflow run proves that the archive can be restored into a clean PostgreSQL 18 database. The R2 upload/retrieval step separately verifies that the encrypted object can be downloaded from R2 and that its SHA-256 matches the source; neither check replaces a periodic independent local restore rehearsal or a tested long-term retention policy.

## Run and verify

1. Open **Actions → Render PostgreSQL encrypted backup → Run workflow** on `master`, or wait for the daily schedule.
2. Confirm the run succeeds and produces one `.dump.age`, its SHA-256 file, a manifest and `restore-verification.txt`.
3. Download the artifact and verify it locally:

```sh
unzip sts-school-db-YYYYMMDDTHHMMSSZ.zip
sha256sum --check sts-school-db-*.dump.age.sha256
age --decrypt --identity backup-identity.txt --output restored.dump sts-school-db-*.dump.age
pg_restore --list restored.dump
```

4. For an independent local restore rehearsal, use a **new, empty** PostgreSQL 18 database. Do not reuse or overwrite an existing recovery database:

```sh
createdb --host localhost --port 5433 --username postgres \
  --template=template0 --encoding=UTF8 sts_backup_restore_local
pg_restore --list restored.dump
pg_restore --verbose --exit-on-error --single-transaction \
  --no-owner --no-privileges --host localhost --port 5433 \
  --username postgres --dbname sts_backup_restore_local restored.dump
```

5. Verify expected schemas, tables, constraints, indexes, migration ledger, audit history and representative row counts. Record the restore result and elapsed time.

## Windows operator script: backup verification and initial roster import

The repository includes `scripts/ops/restore-and-import-initial-roster.ps1`. It combines the safe local restore rehearsal and the approved initial physical-roster importer preflight.

The verified recovery artifact created on 2026-11-18 is the GitHub Actions artifact from [backup run 44274818217](https://github.com/PDS-David/sts-school-app/actions/runs/44274818217) (artifact ID `14412904587`). Its downloaded ZIP SHA-256 is:

```text
4e1d081a1cab969705bf225edfd366e55bda1390ae60683822f51121bb4d5724
```

The archive manifest records a PostgreSQL 18.6 production client dump and a successful restore into PostgreSQL 18.7. The disposable restore summary records 45 public tables, 6 migrations, 0 students, 0 report-roster memberships and 4 audit events. The artifact is retained by GitHub Actions for 90 days; download it to a protected local folder before its expiry.

On the Windows operator computer:

1. Download the backup artifact ZIP from the successful **Render PostgreSQL encrypted backup** workflow run.
2. Download the exact owner-approved workbook `Student_Roster_Initial_Launch_Approved.xlsx` from the ChatGPT Library. Do not edit or resave it; the script checks its SHA-256.
3. Ensure the matching age private identity is stored locally and the `age` CLI is installed. Never put the private identity in the repository or send it to anyone.
4. Ensure PostgreSQL 18 client tools are installed at `C:\Program Files\PostgreSQL\18\bin`, and the local PostgreSQL 18 server accepts connections on `localhost:5433` as `postgres`.
5. Clone/pull current `master`, open PowerShell at the repository root, then run a **dry-run first**:

```powershell
.\scripts\ops\restore-and-import-initial-roster.ps1 `
  -WorkbookPath "C:\path\Student_Roster_Initial_Launch_Approved.xlsx" `
  -BackupArtifactPath "C:\path\sts-school-db-20261118T091957Z.zip" `
  -AgeIdentityPath "C:\secure\backup-identity.txt"
```

The script verifies the workbook and encrypted archive checksums, decrypts the archive locally, inspects it with `pg_restore --list`, and restores it into a **new, uniquely named** UTF-8/`template0` database. It never overwrites or drops an existing local database. It then clones current `master`, runs the workbook parser tests, and performs a read-only production importer dry-run. Database URLs and the age identity are entered locally; do not paste them into chat or commit them.

Only after reviewing a successful dry-run and deciding to create the initial physical reporting roster, run the same command with `-Apply`. The script asks for the exact confirmation `IMPORT 104` before enabling the importer write flags. It expects 104 physical report-roster students and 104 memberships; it creates no admission numbers, online accounts or online-learning student records. If any precondition or count differs, it stops. The local restored database is intentionally left in place for inspection.

**Important:** The script is pinned to the SHA-256 of this exact approved workbook and checks the restore evidence from this exact 2026-11-18 backup snapshot. For a later backup or a revised workbook, update and review the corresponding expected evidence before reusing it. Never use a stale backup as the only recovery point before a production write.

## Cloudflare R2 off-site copy

The first live production run using R2 succeeded on 2026-12-01: [workflow run 46555293381](https://github.com/PDS-David/sts-school-app/actions/runs/46555293381). It completed the PostgreSQL 18 disposable restore, uploaded the GitHub artifact, uploaded the encrypted archive and metadata to R2, then downloaded the encrypted archive from R2 and verified the SHA-256 match. The GitHub artifact is `render-postgres-backup-20261201T014129Z` (artifact ID `15443231407`, 1,147,228 bytes; GitHub retention expires 2027-03-01). The R2 object prefix for this run is `sts-school-db/2026/12/01/46555293381-1/`.

After the GitHub artifact upload, the workflow uploads the encrypted archive, checksum, manifest and restore-verification summary to the private Cloudflare R2 bucket. It then downloads the encrypted archive from R2 and compares its SHA-256 with the source file. A successful workflow run therefore confirms both upload and retrieval integrity for that archive.

R2 object keys use the prefix `sts-school-db/YYYY/MM/DD/GITHUB_RUN_ID-GITHUB_RUN_ATTEMPT/`. The GitHub artifact remains as a 90-day fallback. R2 lifecycle/retention rules are not configured by this workflow; configure and verify a bucket lifecycle policy separately before treating R2 retention as a guaranteed long-term policy. Keep at least eight weekly backups and twelve month-end backups, plus a pre-release backup before schema migrations or high-risk deployments. Keep the age private identity separate from the backup files and the R2 access credentials.

## Retention and next step

- GitHub artifact retention is 90 days; it is not permanent storage. The R2 copy provides a separate off-site destination, but retention depends on the bucket's lifecycle settings.
- The R2 upload is still performed by GitHub-hosted Actions and therefore still uses the PostgreSQL external connection. It does **not** yet permit removal of the database's `0.0.0.0/0` public allowlist rule.
- Next, test a successful workflow run, verify R2 retrieval and a local decrypt/restore rehearsal, then migrate backup and manual migration execution to Render's private network before restricting public database access.
- The database has already been upgraded from Free to the paid `0.1c-256mb` plan. The old Free-instance expiry deadline of 2026-12-12 01:30:29 UTC is obsolete; retain this note only as historical context, not as an upcoming deadline.
- Do not remove the current database or run production schema migrations until a fresh backup has been downloaded and a restore rehearsal has passed.
