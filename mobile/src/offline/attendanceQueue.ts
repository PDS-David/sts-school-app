/** Attendance writes still waiting in the offline outbox. */
import type { AttendanceEntry } from '../utils/attendance';

interface QueuedLike { id: string; url: string; data?: any }

function entriesFor(item: QueuedLike, termId: number): AttendanceEntry[] | null {
  if (item.url !== '/attendance/bulk' || Number(item.data?.term_id) !== termId) return null;
  return Array.isArray(item.data?.entries) ? item.data.entries : null;
}

/** Queued values for these students in this term, oldest first (so the latest wins). */
export function pendingAttendance(queue: QueuedLike[], termId: number, studentIds: string[]): AttendanceEntry[] {
  const wanted = new Set(studentIds);
  return queue.flatMap(item => (entriesFor(item, termId) ?? []).filter(e => wanted.has(e.student_id)));
}

/**
 * Drops queued values that a newer, server-confirmed save has replaced. Without this
 * an older queued save replays on reconnect and overwrites the newer numbers.
 * Other students, other terms and other kinds of write are untouched.
 */
export function withoutSupersededAttendance<T extends QueuedLike>(queue: T[], termId: number, studentIds: string[]): T[] {
  const saved = new Set(studentIds);
  return queue.flatMap((item): T[] => {
    const entries = entriesFor(item, termId);
    if (!entries) return [item];
    const kept = entries.filter(e => !saved.has(e.student_id));
    if (kept.length === entries.length) return [item];
    return kept.length ? [{ ...item, data: { ...item.data, entries: kept } }] : [];
  });
}
