import express from 'express';
import 'express-async-errors';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import rateLimit from 'express-rate-limit';

import authRouter        from './routes/auth.js';
import { assertPinConfiguredAtStartup } from './utils/pin.js';
import studentsRouter    from './routes/students.js';
import scoresRouter      from './routes/scores.js';
import attendanceRouter  from './routes/attendance.js';
import attendanceCalendarRouter from './routes/attendanceCalendar.js';
import academicRouter    from './routes/academic.js';
import messagesRouter    from './routes/messages.js';
import weeklyRouter      from './routes/weeklyEfforts.js';
import learningRouter    from './routes/learning.js';
import nerdcPreviewRouter from './routes/nerdcPreview.js';
import adminRouter       from './routes/admin.js';
import registrationsRouter from './routes/registrations.js';
import adminRosterImportRouter from './routes/adminRosterImport.js';
import financeRouter     from './routes/finance.js';
import aiRouter          from './routes/ai.js';
import announcementsRouter from './routes/announcements.js';
import schoolEventsRouter from './routes/schoolEvents.js';
import healthRouter from './routes/health.js';
import questionBankRouter from './routes/questionBank.js';
import classPracticeRouter from './routes/classPractice.js';
import onlineExamsRouter from './routes/onlineExams.js';
import reportSubmissionsRouter from './routes/reportSubmissions.js';
import { startBackupScheduler } from './utils/backup.js';
import { pool } from './db/pool.js';
import { installFatalProcessHandlers } from './utils/fatalProcessHandlers.js';
import { uniqueViolationMessage } from './utils/dbUniqueErrors.js';
import { compressReplies } from './middleware/compressReplies.js';
import {
  assertRateLimitPostgresConfigured,
  createPostgresRateLimitStore,
  disconnectPostgresRateLimitStore,
} from './utils/postgresRateLimitStore.js';

dotenv.config();
assertPinConfiguredAtStartup(); // production refuses to start without a valid PIN_PEPPER
await assertRateLimitPostgresConfigured();

const app = express();
// Render terminates the public connection at one reverse proxy. Trust that
// single hop so express-rate-limit uses the originating client IP rather than
// collapsing all requests onto the proxy address. Do not use `true`: the hop
// count keeps client-supplied forwarded addresses outside the trusted chain.
app.set('trust proxy', 1);

app.use(cors());
app.use(helmet());
app.use(compressReplies);
app.use(express.json({ limit: '5mb' }));

// Rate limiting on auth routes
// Counts failures only: successful sign-ins and token refreshes (several
// devices, one school Wi-Fi) must not throttle each other. Per-account and
// per-device protection lives in utils/loginThrottle.ts.
app.use('/auth', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  skipSuccessfulRequests: true,
  store: createPostgresRateLimitStore('auth-ip'),
}));

// Routes
app.use('/health', healthRouter);
app.use('/question-bank', questionBankRouter);
app.use('/class-practice', classPracticeRouter);
app.use('/online-exams', onlineExamsRouter);

app.get('/', (_req, res) => res.json({
  status: 'ok',
  app: 'Sow the Seed School API',
  version: '1.0.0',
}));

app.use('/auth',           authRouter);
app.use('/students',       studentsRouter);
app.use('/scores',         scoresRouter);
app.use('/report-submissions', reportSubmissionsRouter);
app.use('/attendance',     attendanceRouter);
app.use('/attendance-calendar', attendanceCalendarRouter);
app.use('/academic',       academicRouter);
app.use('/messages',       messagesRouter);
app.use('/weekly-efforts', weeklyRouter);
app.use('/learning/nerdc', nerdcPreviewRouter);
app.use('/learning',       learningRouter);
app.use('/admin',          adminRouter);
app.use('/registrations',  registrationsRouter);
app.use('/admin/roster/import', adminRosterImportRouter);
app.use('/finance',        financeRouter);
app.use('/ai',              aiRouter);
app.use('/announcements',  announcementsRouter);
app.use('/school-events',  schoolEventsRouter);

// 404
app.use((_req, res) => res.status(404).json({ error: 'Route not found' }));

// Global error handler
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  // express.json() throws a SyntaxError (with a `status`/`body` marker) when the
  // request body isn't valid JSON. That's a client mistake, not a server fault —
  // report it as 400, and skip the console.error noise for this expected case.
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ error: 'Malformed JSON in request body' });
  }

  if (err?.code === 'AUDIT_PERSISTENCE_FAILED') {
    console.error('[audit] sensitive operation blocked because the audit record could not be persisted', err?.cause ?? err);
    res.set('Retry-After', '5');
    return res.status(503).json({ error: 'Security audit storage is temporarily unavailable. Sensitive changes cannot be completed right now.' });
  }

  if (err?.code === 'RATE_LIMIT_STORE_UNAVAILABLE') {
    console.error('[rate-limit] shared PostgreSQL store unavailable; request denied', err?.cause ?? err);
    res.set('Retry-After', '5');
    return res.status(503).json({ error: 'Request protection is temporarily unavailable. Please retry shortly.' });
  }

  // Postgres constraint violations (via the `pg` driver, which attaches a
  // `code` field per https://www.postgresql.org/docs/current/errcodes-appendix.html).
  // Found in QA Pass 2: these were falling through to a bare "Internal server
  // error" 500 — e.g. a duplicate admission number, or deleting a teacher who
  // has already entered scores/attendance (blocked by FK RESTRICT so the
  // history stays attributable). Neither is a server bug, both are ordinary
  // things an admin will hit, so they get a real 409 with an actionable
  // message instead of a generic crash-shaped error.
  // The message comes from the shared mapper, which classifies by constraint
  // name: reading `detail` with a "Key (column)" regex mangles expression
  // indexes such as lower(username).
  const uniqueMessage = uniqueViolationMessage(err); // 23505 unique_violation
  if (uniqueMessage) {
    return res.status(409).json({ error: uniqueMessage });
  }
  if (err?.code === '23503') { // foreign_key_violation
    // Found in QA Pass 8: this used to assume every FK violation was a blocked
    // DELETE (a row can't be removed because something still points at it),
    // but the same Postgres error code also fires on INSERT/UPDATE when the
    // new row points at a parent that doesn't exist — e.g. POST
    // /admin/finance/invoices with a student_id that isn't real. That case
    // was live-verified returning a nonsensical "This can't be deleted..."
    // message for a create request. Postgres phrases the two cases
    // differently in `detail` ("is not present in table" vs "is still
    // referenced from table"), so branch on that instead of assuming.
    const detail = err.detail ?? '';
    if (detail.includes('is not present in table')) {
      const field = /Key \(([^)]+)\)=\(([^)]*)\)/.exec(detail);
      const refTable = err.table ?? 'the related record';
      return res.status(400).json({
        error: field
          ? `${field[1].replace(/_/g, ' ')} "${field[2]}" doesn't match an existing record.`
          : `That reference doesn't match an existing record (in "${refTable}").`,
      });
    }
    const refTable = err.table ?? 'another record';
    return res.status(409).json({
      error: `This can't be deleted because it still has related records (in "${refTable}"). ` +
             `Deactivate it instead, or remove the related records first.`,
    });
  }
  if (err?.code === '23502') { // not_null_violation
    return res.status(400).json({ error: `Missing required field: ${err.column ?? 'unknown'}.` });
  }
  if (err?.code === '42703' || err?.code === '42P01') {
    // undefined_column / undefined_table — this is a genuine server bug, not
    // an ordinary thing an admin can hit (unlike the constraint violations
    // above), but the class of bug it almost always signals is worth naming
    // specifically rather than leaving it in the generic 500 below: the code
    // references a column/table that schema.sql defines but that was never
    // actually applied to THIS database (schema.sql is re-run in full via
    // `npm run db:migrate`, which is a manual step here — nothing on deploy
    // runs it automatically, confirmed by checking package.json's build/start
    // scripts). `npm run db:check-drift` will name exactly which column/table
    // is missing; `npm run db:migrate` (against the correct EXTERNAL
    // DATABASE_URL) is very likely the actual fix, not a code change.
    console.error('[undefined column/table — likely an unrun migration; see APP_WIDE_AUDIT.md Part 0]', err);
    return res.status(500).json({ error: 'Internal server error' });
  }

  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const port = Number(process.env.PORT ?? 4000);
let stopBackupScheduler: () => Promise<void> = async () => {};

const server = app.listen(port, () => {
  stopBackupScheduler = startBackupScheduler();
  console.log(`🏫 STS School API running on http://localhost:${port}`);
});

installFatalProcessHandlers(server, async () => {
  await stopBackupScheduler();
  disconnectPostgresRateLimitStore();
  await pool.end();
});
