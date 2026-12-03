/**
 * Ordering rules that make the LATEST intentional attendance edit win.
 *
 * Attendance is one value per student per term and the server keeps whichever write arrives
 * last, so two things must be true on this device:
 *  1. Attendance writes for an account are delivered one at a time (a "lane"): a background sync
 *     that is mid-send finishes before a newer save is sent, and a sync that has not started yet
 *     re-reads what is still wanted when its turn comes instead of replaying a stale snapshot.
 *  2. Every value carries the time the teacher chose it. A value that a newer intentional save has
 *     replaced is dropped, whether it is replayed from the queue or retried after a rejection.
 */
import { createSerialQueue } from './serialQueue';
import { withoutStaleAttendance, type AttendanceIntents } from './attendanceQueue';
import type { AttendanceEntry } from '../utils/attendance';

const lanes = new Map<string, ReturnType<typeof createSerialQueue>>();

/** Runs `operation` after every earlier attendance operation of this account has settled. */
export function runInAttendanceLane<T>(namespace: string, operation: () => Promise<T>): Promise<T> {
  let lane = lanes.get(namespace);
  if (!lane) { lane = createSerialQueue(); lanes.set(namespace, lane); }
  return lane(operation);
}

let lastIntent = 0;
/** Strictly increasing, so two saves in the same millisecond still have a clear order. */
export function nextAttendanceIntent(now: number = Date.now()): number {
  lastIntent = Math.max(now, lastIntent + 1);
  return lastIntent;
}

export interface AttendanceSaveDeps<R> {
  namespace: string;
  termId: number;
  entries: AttendanceEntry[];
  /** Sends the batch; `intentAt` must travel with it so a queued copy keeps its age. */
  put(intentAt: number): Promise<R>;
  isConfirmed(response: R): boolean;
  /** Drops older queued values for these students once a newer save is confirmed. */
  supersedeQueued(): Promise<void>;
  /** Durably records that this save is now the newest intent for these students. */
  recordIntent(intentAt: number): Promise<void>;
}

/**
 * Sends one save inside the lane. A failed send (rejected, or no way to queue it) records nothing, so it
 * cannot suppress older values that are still the latest the server could receive. A confirmed or queued
 * save becomes the newest intent.
 */
export function saveAttendanceInOrder<R>(deps: AttendanceSaveDeps<R>): Promise<R> {
  return runInAttendanceLane(deps.namespace, async () => {
    const intentAt = nextAttendanceIntent();
    const response = await deps.put(intentAt);
    // Bookkeeping failures must not turn a save the server already accepted into an error.
    await deps.recordIntent(intentAt).catch(() => {});
    if (deps.isConfirmed(response)) await deps.supersedeQueued().catch(() => {});
    return response;
  });
}

export interface GuardedSendDeps<T extends { id: string; url: string; data?: any }> {
  namespace: string;
  /** The item as it is stored NOW (null when a newer save already removed it). */
  current(id: string): Promise<T | null>;
  intents(): Promise<AttendanceIntents>;
  send(item: T): Promise<void>;
}

/**
 * Replays one queued attendance write inside the lane, using the stored copy and the newest intents at
 * the moment of sending. Returns false when nothing needed sending because newer values replaced it all.
 */
export function sendQueuedAttendanceInOrder<T extends { id: string; url: string; data?: any; createdAt?: number; intentAt?: number }>(
  item: T,
  deps: GuardedSendDeps<T>,
): Promise<boolean> {
  return runInAttendanceLane(deps.namespace, async () => {
    const stored = await deps.current(item.id);
    if (!stored) return false;
    const { item: fresh } = withoutStaleAttendance(stored, await deps.intents());
    if (!fresh) return false;
    await deps.send(fresh);
    return true;
  });
}
