import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { auditInTransaction, auditContextFromRequest } from '../utils/audit.js';
import { normalizeDatabaseCalendarDate, validateAttendanceCalendar } from '../utils/attendanceCalendar.js';

const router = Router();
function lagosCalendarDate(): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const part = (type: string) => parts.find(item => item.type === type)?.value ?? '';
  return part('year') + '-' + part('month') + '-' + part('day');
}
router.use(requireAuth);
router.use(requireRole('admin'));
function schoolForRequest(req: Express.Request, requested?: string): string | null {
  const user = req.user!;
  if (user.school_code) return requested && requested !== user.school_code ? null : user.school_code;
  return requested?.trim() || null;
}
router.get('/', async (req, res) => {
  const termId = Number(req.query.term_id);
  const schoolCode = schoolForRequest(req, typeof req.query.school_code === 'string' ? req.query.school_code : undefined);
  if (!schoolCode) return res.status(400).json({ error: 'Select a school before viewing its attendance calendar.' });
  if (!Number.isSafeInteger(termId) || termId <= 0) return res.status(400).json({ error: 'A valid term_id is required.' });
  const today = lagosCalendarDate();
  await query(
    `UPDATE terms t SET days_opened=(SELECT COUNT(*)::int FROM attendance_calendar_days d WHERE d.term_id=t.id AND d.day_type='open' AND d.calendar_date <= $2::date)
      WHERE t.id=$1 AND t.school_code=$3 AND EXISTS (SELECT 1 FROM attendance_calendar_days d WHERE d.term_id=t.id)`,
    [termId, today, schoolCode],
  );
  const { rows: terms } = await query('SELECT id, school_code, name, academic_year, start_date, end_date, days_opened, is_current FROM terms WHERE id=$1 AND school_code=$2', [termId, schoolCode]);
  if (!terms[0]) return res.status(404).json({ error: 'Term not found for the selected school.' });
  const { rows: days } = await query('SELECT calendar_date::text AS date, day_type, note FROM attendance_calendar_days WHERE term_id=$1 AND school_code=$2 ORDER BY calendar_date', [termId, schoolCode]);
  const { rows: summary } = await query(`SELECT
    COUNT(*) FILTER (WHERE day_type='open' AND calendar_date <= $3::date)::int AS days_opened,
    COUNT(*) FILTER (WHERE day_type='open')::int AS scheduled_open_days,
    COUNT(*) FILTER (WHERE day_type='holiday')::int AS holidays,
    COUNT(*) FILTER (WHERE day_type='closed')::int AS closed_days
    FROM attendance_calendar_days WHERE term_id=$1 AND school_code=$2`, [termId, schoolCode, today]);
  return res.json({ term: terms[0], days, summary: summary[0] ?? { days_opened: 0, scheduled_open_days: 0, holidays: 0, closed_days: 0 }, configured: Number(summary[0]?.scheduled_open_days ?? 0) > 0 });
});
const calendarSchema = z.object({
  school_code: z.string().trim().min(1).max(50).optional(),
  term_id: z.number().int().positive(),
  open_days: z.array(z.string()).max(370),
  holidays: z.array(z.string()).max(370),
  closed_days: z.array(z.string()).max(370).optional().default([]),
});
router.put('/', async (req, res) => {
  const parsed = calendarSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid calendar payload. Provide term_id and date lists for open_days, holidays and optional closed_days.' });
  const d = parsed.data;
  const schoolCode = schoolForRequest(req, d.school_code);
  if (!schoolCode) return res.status(403).json({ error: "You can't configure an attendance calendar outside your selected school." });
  const result = await withTransaction(async client => {
    const { rows: terms } = await client.query('SELECT * FROM terms WHERE id=$1 AND school_code=$2 FOR UPDATE', [d.term_id, schoolCode]);
    const term = terms[0];
    if (!term) return { ok: false as const, status: 404, error: 'Term not found for the selected school.' };
    const start = normalizeDatabaseCalendarDate(term.start_date);
    const end = normalizeDatabaseCalendarDate(term.end_date);
    const validated = validateAttendanceCalendar(d, start, end);
    if (!validated.ok) return { ok: false as const, status: 400, error: validated.error };
    const { rows: existing } = await client.query("SELECT calendar_date::text AS date, day_type FROM attendance_calendar_days WHERE term_id=$1 ORDER BY calendar_date FOR UPDATE", [d.term_id]);
    const { rows: attendanceRows } = await client.query('SELECT COUNT(*)::int AS count, COALESCE(MAX(days_present),0)::int AS highest FROM attendance WHERE term_id=$1', [d.term_id]);
    const hasAttendance = Number(attendanceRows[0]?.count ?? 0) > 0;
    const today = lagosCalendarDate();
    if (hasAttendance && existing.some((x: any) => String(x.date) <= today)) {
      const oldPast = new Map(existing.filter((x: any) => String(x.date) <= today).map((x: any) => [String(x.date), x.day_type]));
      const newPast = new Map(validated.days.filter(x => x.date <= today).map(x => [x.date, x.day_type]));
      for (const date of new Set([...oldPast.keys(), ...newPast.keys()])) {
        if (oldPast.get(date) !== newPast.get(date)) return { ok: false as const, status: 409, error: `The calendar date ${date} cannot be changed because this term already has attendance history. Historical attendance and its calendar must remain unchanged.` };
      }
    }
    const openCount = validated.days.filter(x => x.day_type === 'open' && x.date <= today).length;
    const highest = Number(attendanceRows[0]?.highest ?? 0);
    if (openCount < highest) return { ok: false as const, status: 409, error: `The calendar has ${openCount} open day(s), but existing attendance includes ${highest} day(s) present. Add the approved opening dates or correct attendance before reducing the calendar.` };
    const preservePast = hasAttendance && existing.some((x: any) => String(x.date) <= today);
    if (preservePast) {
      // Keep historical rows (including their creator/timestamps) byte-for-byte; only future schedule rows may change.
      await client.query('DELETE FROM attendance_calendar_days WHERE term_id=$1 AND school_code=$2 AND calendar_date>$3::date', [d.term_id, schoolCode, today]);
      for (const day of validated.days.filter(x => x.date > today)) {
        await client.query('INSERT INTO attendance_calendar_days(school_code,term_id,calendar_date,day_type,created_by) VALUES($1,$2,$3,$4,$5)', [schoolCode, d.term_id, day.date, day.day_type, req.user!.id]);
      }
    } else {
      // First-time setup (or a term with no attendance) can replace the full schedule.
      await client.query('DELETE FROM attendance_calendar_days WHERE term_id=$1 AND school_code=$2', [d.term_id, schoolCode]);
      for (const day of validated.days) {
        await client.query('INSERT INTO attendance_calendar_days(school_code,term_id,calendar_date,day_type,created_by) VALUES($1,$2,$3,$4,$5)', [schoolCode, d.term_id, day.date, day.day_type, req.user!.id]);
      }
    }
    await client.query('UPDATE terms SET days_opened=$1 WHERE id=$2 AND school_code=$3', [openCount, d.term_id, schoolCode]);
    await auditInTransaction(client, req.user!, 'configure_attendance_calendar', 'term', String(d.term_id), `${term.name} ${term.academic_year}: ${openCount} opening day(s), ${validated.days.filter(x => x.day_type === 'holiday').length} holiday(s)`, auditContextFromRequest(req, { schoolCode, metadata: { term_id: d.term_id, days_opened: openCount } }));
    return { ok: true as const, days_opened: openCount, days: validated.days };
  });
  if (!result.ok) return res.status(result.status).json({ error: result.error });
  return res.json({ ok: true, days_opened: result.days_opened, days: result.days });
});
export default router;
