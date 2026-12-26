# Sow the Seed School App: how it works

An Android app (with a web version) and one server for two schools: Sow the Seed Nursery & Primary School (`primary`) and Sow the Seed Model College (`secondary`), Ibadan.

This is the guide to read first. The other files under `docs/` are data that the app, its tests or its automatic checks read.

## Part 1: using the app

### Signing in
- Students, parents and teachers use a six-digit PIN. Admins use a password.
- New users can create an account from the sign-in screen. It waits for approval before it can be used.
- Forgotten PIN: ask a school administrator.

### What each person does
| Role | Main tasks |
| --- | --- |
| Student | Study lessons, take practice and online exams, view results, send messages |
| Parent | Follow a child's results, activities and fee invoices, send messages |
| Teacher | For assigned classes and subjects: scores, attendance, remarks, reports, messages |
| Admin | Users and registrations, classes, terms, subjects, reports, exports, backups |
| Finance admin | Fee items and invoices for the selected school, registration approval. No scores, attendance or messages |

### Working without internet
Screens you opened before can still be read. Many changes are saved on the phone and sent when the connection returns. Signing in, deleting, AI features and file exports need a connection. Sign out only after pending changes have been sent.

### Rules worth remembering
- A locked class term cannot be changed until it is unlocked.
- A deleted student is hidden, not erased, and an admin can restore them.
- Admins, finance admins and parents may print or export reports. Teachers and students can only view them.

## Part 2: how it is built

```
mobile/    Expo React Native app
  src/screens, src/navigation   screens and the tabs for each role
  src/api                       server calls and sign-in
  src/offline                   saved copies and queued changes
backend/   Node.js, Express, TypeScript, PostgreSQL
  src/routes                    one file per area (students, scores, learning, ...)
  src/middleware, src/utils     sign-in checks, permissions, shared rules
  src/db                        database tools and curriculum imports
  schema.sql, migrations/       database structure
tests/     automated tests
docs/      curriculum sources and records used by code and tests
```

A request goes from the app to the server, which checks the sign-in and permission, then reads or writes the database. The server decides permissions; the app's menus are not the protection. A sign-in token lasts 15 minutes by default and is renewed automatically.

### Run it on your computer
1. `npm ci` in the project root.
2. Copy `backend/env.example` to `backend/.env` and fill in at least `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET` and `PIN_PEPPER`.
3. New empty database only: `npm run db:bootstrap --workspace backend`, then `npm run db:migrate --workspace backend`.
4. Server: `npm run backend:dev`. App: `npm run mobile:start`.
5. To point the app at your own server, set `EXPO_PUBLIC_API_URL` in `mobile/.env`. Otherwise it uses the live server.

### Test
`npm test` (quick checks) and `npm run typecheck`. Database tests need a throwaway PostgreSQL database. Never point tests at the live one.

### Release
- Server: hosted on Render, from `master`. The server applies pending migrations when it starts.
- Android app: the GitHub action **EAS teacher and production release** builds the APK. It also runs when `mobile/` changes on `master`.

### Database rules
- Change structure only with a new numbered file in `backend/migrations/`. Never edit an applied one.
- Never run `db:bootstrap`, `db:seed` or `db:migrate:fresh` on the live database.

### Backup and recovery
- The live database is `sts_school_db_2` on Render.
- Back up before any risky change. The server can email an encrypted backup (**Back up now** on the admin dashboard), and a GitHub workflow also makes encrypted backups.
- Keep `BACKUP_PASSPHRASE` (server backups) and the age private key (GitHub backups) somewhere safe and apart from the backups. Without them a backup cannot be restored.
- Restore a server backup: `npm run db:backup-restore --workspace backend -- --file <file>` is a dry run. Add `--apply --confirm-database <name>` only after checking it.
- Practise a restore on a scratch database from time to time.

Produced by Pronoia Digital Services, +2348107551000
