# Render private-network PostgreSQL backup runner

This directory contains the Docker image for a Render Cron Job that runs inside the STS Render workspace in Frankfurt. It connects to PostgreSQL using the database's **internal** connection URL, restores each dump into a disposable PostgreSQL 18 instance inside the same container, encrypts the dump with age, uploads only encrypted data and verification metadata to Cloudflare R2, then downloads the archive and verifies its SHA-256.

The existing GitHub Actions backup workflow remains enabled as a fallback until this path has been deployed, run successfully, and independently downloaded/decrypted/restored from R2. Do not restrict the database IP allowlist while either production workflow still depends on the external URL.

## Render Cron Job configuration

Create the service from the repository after this change is merged:

- Name: `sts-school-private-postgres-backup`
- Repository: `https://github.com/PDS-David/sts-school-app`
- Branch: `master`
- Runtime: Docker
- Region: Frankfurt
- Dockerfile path: `ops/render-private-backup/Dockerfile`
- Docker context: repository root (`.`)
- Schedule: `20 2 * * *` (02:20 UTC daily; 03:20 in Nigeria)
- Docker command: leave blank so the image entrypoint runs
- Attach the Render environment group `sts-school-backup-secrets`

Do not select a paid plan until its current price and the workspace's budget have been reviewed. Render Cron Jobs are billable; the current GitHub-hosted backup must remain enabled until the private service is fully verified.

## Required runtime variables

Attach the environment group containing:

- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `BACKUP_AGE_RECIPIENT` (age public recipient only; starts with `age1`)

Add `DATABASE_URL` to the Cron Job using the **Internal** connection URL shown by the Render database's Connect panel. Never use `RENDER_POSTGRES_EXTERNAL_URL` or the external hostname. Do not copy the database URL into source control, GitHub workflow inputs, or chat.

The R2 bucket, endpoint and region are intentionally fixed in the script to the already provisioned STS backup destination. The job does not need the age private identity; that identity remains offline for recovery.

## First-run acceptance checks

1. Deploy the Cron Job and trigger one manual run.
2. Confirm logs end with `SUCCESS` and report a PostgreSQL 18 disposable restore, encrypted upload, and successful R2 retrieval checksum.
3. Confirm the restored counts match the current production baseline at the time of the run. Counts will naturally change as the school data changes.
4. Download the exact encrypted archive from the reported R2 object prefix to a trusted workstation.
5. Verify its SHA-256, decrypt it using the offline age identity, run `pg_restore --list`, and restore it into a **new** local PostgreSQL 18 UTF-8/template0 database. Never overwrite an existing recovery database.
6. Only after that independent rehearsal passes should the private backup path be treated as verified. Keep the GitHub backup workflow enabled during the migration period.

## Security boundary

The script does not change PostgreSQL networking, allowlists, credentials, roles, or schema. It only reads production data, restores a copy into an isolated temporary local database inside its container, encrypts the archive, and writes encrypted objects/metadata to the configured R2 bucket. Its temporary plaintext dump and temporary restore cluster are removed when the run exits.

**Do not remove `0.0.0.0/0` yet.** The current GitHub-hosted production migration workflow still uses the external database URL. A separate private-network migration execution path must be implemented and tested before the public allowlist can be narrowed safely.
