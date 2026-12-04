/**
 * Pure rules for the attendance screen. Attendance is one "days present" total per
 * student per term (the backend has no per-date record).
 */
export interface SavedAttendanceRow { student_id: string; days_present: number | null }
export interface AttendanceStudent { id: string; full_name: string }
export interface AttendanceEntry { student_id: string; days_present: number }
export type AttendanceEntries = Record<string, string>;

/** Identifies what the form's values belong to, so they are never shown or saved under another selection. */
export function attendanceSelectionKey(school: string | null | undefined, className: string, termId: number | ''): string {
  return JSON.stringify([school ?? '', className, termId]);
}

/**
 * One field per roster student. Rows for anyone not on the roster are ignored: the
 * server can return them to an administrator (e.g. a removed student) and rejects
 * the whole batch if they are sent back. `pending` (queued on this device) wins.
 */
export function buildAttendanceForm(
  roster: AttendanceStudent[],
  saved: SavedAttendanceRow[],
  pending: AttendanceEntry[] = [],
): AttendanceEntries {
  const form: AttendanceEntries = {};
  for (const student of roster) form[student.id] = '';
  for (const row of [...saved, ...pending]) {
    if (row.student_id in form && row.days_present !== null && row.days_present !== undefined) {
      form[row.student_id] = String(row.days_present);
    }
  }
  return form;
}

export type AttendancePayload =
  | { ok: true; entries: AttendanceEntry[] }
  | { ok: false; title: string; message: string };

export function buildAttendancePayload(
  roster: AttendanceStudent[],
  form: AttendanceEntries,
  loaded: AttendanceEntries,
  daysOpened: number,
): AttendancePayload {
  const entries: AttendanceEntry[] = [];
  for (const student of roster) {
    const value = (form[student.id] ?? '').trim();
    if (value === '') {
      // The server cannot delete a record, so a blanked field would silently keep the old number.
      if ((loaded[student.id] ?? '') !== '') {
        return { ok: false, title: 'Attendance value removed', message: `${student.full_name} already has a recorded value. Enter the correct number (0 if never present) instead of leaving it blank.` };
      }
      continue;
    }
    const days = Number(value);
    if (!/^\d+$/.test(value) || (daysOpened > 0 && days > daysOpened)) {
      return { ok: false, title: 'Invalid attendance value', message: `Enter a whole number between 0 and ${daysOpened || 'the number of days opened'} for ${student.full_name}.` };
    }
    entries.push({ student_id: student.id, days_present: days });
  }
  if (!entries.length) {
    return { ok: false, title: 'No attendance entered', message: 'Enter at least one student attendance value before saving.' };
  }
  return { ok: true, entries };
}
