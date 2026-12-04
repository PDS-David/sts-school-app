/** Attendance writes still waiting in the offline outbox. */
import type { AttendanceEntry } from '../utils/attendance';

interface QueuedLike { id: string; url: string; data?: any; createdAt?: number; intentAt?: number }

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

/** Newest intentional save per student and term on this device: `${termId}:${studentId}` -> intent stamp. */
export type AttendanceIntents = Record<string, number>;

export const attendanceIntentKey = (termId: number, studentId: string) => `${termId}:${studentId}`;

/** When the teacher chose this value. Survives a rejection and a retry, unlike the time it was re-queued. */
export const intentOf = (item: { intentAt?: number; createdAt?: number }): number => item.intentAt ?? item.createdAt ?? 0;

/**
 * Removes the entries a newer intentional save has replaced. Returns null when nothing is left to send.
 * This is what stops a retried rejection, or a sync that started earlier, from putting an older value
 * back over the latest one: age is judged by when the teacher chose the value, not by when it is sent.
 */
export function withoutStaleAttendance<T extends QueuedLike>(item: T, intents: AttendanceIntents): { item: T | null; dropped: string[] } {
  const termId = Number(item.data?.term_id);
  const entries = entriesFor(item, termId);
  if (!entries) return { item, dropped: [] };
  const mine = intentOf(item);
  const dropped: string[] = [];
  const kept = entries.filter(e => {
    const newest = intents[attendanceIntentKey(termId, e.student_id)];
    if (newest !== undefined && newest > mine) { dropped.push(e.student_id); return false; }
    return true;
  });
  if (!dropped.length) return { item, dropped };
  return { item: kept.length ? { ...item, data: { ...item.data, entries: kept } } : null, dropped };
}
