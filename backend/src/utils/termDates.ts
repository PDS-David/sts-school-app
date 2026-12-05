/**
 * Calendar-safe validation for the DATE columns on academic terms.
 * Accepts the app's YYYY-MM-DD format and ISO date-time strings already
 * accepted by PostgreSQL DATE casts; stores the calendar-date portion only.
 */
export type TermDateResult =
  | { ok: true; value: string | null }
  | { ok: false; error: string };

export function normalizeTermDate(input: unknown, fieldName: 'start_date' | 'end_date' = 'start_date'): TermDateResult {
  if (input === undefined || input === null || input === '') return { ok: true, value: null };
  if (input instanceof Date) {
    if (!Number.isFinite(input.getTime())) return { ok: false, error: `${fieldName} must be a valid calendar date in YYYY-MM-DD format.` };
    return { ok: true, value: input.toISOString().slice(0, 10) };
  }
  if (typeof input !== 'string') {
    return { ok: false, error: `${fieldName} must be a valid calendar date in YYYY-MM-DD format.` };
  }

  const value = input.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})(.*)$/.exec(value);
  if (!match) return { ok: false, error: `${fieldName} must be a valid calendar date in YYYY-MM-DD format.` };

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const calendarDate = new Date(Date.UTC(year, month - 1, day));
  if (calendarDate.getUTCFullYear() !== year ||
      calendarDate.getUTCMonth() !== month - 1 ||
      calendarDate.getUTCDate() !== day) {
    return { ok: false, error: `${fieldName} is not a real calendar date.` };
  }

  const suffix = match[4];
  if (suffix) {
    const isoDateTime = /^(?:T| )\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/i;
    if (!isoDateTime.test(suffix) || !Number.isFinite(Date.parse(value.replace(' ', 'T')))) {
      return { ok: false, error: `${fieldName} must be a valid calendar date or ISO date-time.` };
    }
  }

  return { ok: true, value: `${match[1]}-${match[2]}-${match[3]}` };
}

export function validateTermDateOrder(startDate: string | null, endDate: string | null): string | null {
  if (startDate && endDate && endDate < startDate) {
    return 'end_date must be on or after start_date.';
  }
  return null;
}
