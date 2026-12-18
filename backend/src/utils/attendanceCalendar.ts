export type AttendanceCalendarDayType = 'open' | 'holiday' | 'closed';
export interface AttendanceCalendarInput { open_days: string[]; holidays: string[]; closed_days?: string[]; }
export function isIsoCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
export function validateAttendanceCalendar(input: AttendanceCalendarInput, startDate: string | null, endDate: string | null):
  { ok: true; days: Array<{ date: string; day_type: AttendanceCalendarDayType }> } | { ok: false; error: string } {
  if (!startDate || !endDate) return { ok: false, error: 'Set the approved term start and end dates in Term Settings before configuring the attendance calendar.' };
  if (!isIsoCalendarDate(startDate) || !isIsoCalendarDate(endDate) || startDate > endDate) return { ok: false, error: 'The term must have valid start and end dates before its attendance calendar can be configured.' };
  if (!input || !Array.isArray(input.open_days) || !Array.isArray(input.holidays) || (input.closed_days !== undefined && !Array.isArray(input.closed_days))) return { ok: false, error: 'Provide open_days and holidays as lists of YYYY-MM-DD dates.' };
  const all = new Map<string, AttendanceCalendarDayType>();
  for (const [values, type] of [[input.open_days, 'open'], [input.holidays, 'holiday'], [input.closed_days ?? [], 'closed']] as Array<[unknown[], AttendanceCalendarDayType]>) {
    if (values.length > 370) return { ok: false, error: 'A term calendar cannot contain more than 370 dates in one category.' };
    for (const value of values) {
      if (!isIsoCalendarDate(value)) return { ok: false, error: 'Every calendar date must be a real date in YYYY-MM-DD format.' };
      if (value < startDate || value > endDate) return { ok: false, error: `${value} is outside the approved term date range (${startDate} to ${endDate}).` };
      if (all.has(value)) return { ok: false, error: `${value} appears in more than one calendar category.` };
      all.set(value, type);
    }
  }
  return { ok: true, days: [...all].map(([date, day_type]) => ({ date, day_type })).sort((a,b) => a.date.localeCompare(b.date)) };
}

/** Normalize PostgreSQL DATE values without relying on the configured pg type parser. */
export function normalizeDatabaseCalendarDate(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  const match = String(value).match(/^(\\d{4}-\\d{2}-\\d{2})/);
  return match?.[1] ?? null;
}
