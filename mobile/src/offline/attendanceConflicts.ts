import AsyncStorage from '@react-native-async-storage/async-storage';

export interface AttendanceConflictScope {
  accountId: string;
  schoolCode: string | null | undefined;
  className: string;
  termId: number;
}
export interface AttendanceConflictRecord extends AttendanceConflictScope {
  id: string;
  createdAt: number;
  entries: Array<{ student_id: string; days_present: number; expected_version: number }>;
  idempotencyKey: string;
}
export interface ReplayedAttendanceConflict {
  id: string;
  headers?: Record<string, string>;
}

/** Rebuilds a durable conflict from failed-write records after an offline replay returns HTTP 409. */
export function buildAttendanceConflictRecordFromReplay(
  scope: AttendanceConflictScope,
  failedWrites: ReplayedAttendanceConflict[],
  entries: AttendanceConflictRecord['entries'],
  createdAt = Date.now(),
  existing?: AttendanceConflictRecord | null,
): AttendanceConflictRecord | null {
  const uniqueEntries = new Map<string, AttendanceConflictRecord['entries'][number]>();
  for (const entry of [...(existing?.entries ?? []), ...entries]) {
    if (entry && typeof entry.student_id === 'string'
      && Number.isFinite(entry.days_present) && Number.isSafeInteger(entry.expected_version)) {
      uniqueEntries.set(entry.student_id, entry);
    }
  }
  if (!uniqueEntries.size) return existing ?? null;
  const keys = failedWrites.map(item =>
    item.headers?.['Idempotency-Key'] ?? item.headers?.['idempotency-key'] ?? item.id,
  ).filter(Boolean);
  return {
    ...scope,
    id: existing?.id ?? `attendance-replay-conflict-${failedWrites.map(item => item.id).join('-') || createdAt}`,
    createdAt: existing?.createdAt ?? createdAt,
    entries: [...uniqueEntries.values()],
    idempotencyKey: [...new Set([existing?.idempotencyKey, ...keys].filter(Boolean))].join(','),
  };
}

export interface ConflictStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}
const keyFor = (scope: AttendanceConflictScope) =>
  `attendance_conflict:${encodeURIComponent(JSON.stringify([
    scope.accountId, scope.schoolCode ?? '', scope.className, scope.termId,
  ]))}`;

function validRecord(value: any, scope: AttendanceConflictScope): value is AttendanceConflictRecord {
  return !!value && value.accountId === scope.accountId
    && (value.schoolCode ?? '') === (scope.schoolCode ?? '')
    && value.className === scope.className && Number(value.termId) === Number(scope.termId)
    && typeof value.id === 'string' && Array.isArray(value.entries) && value.entries.length > 0
    && value.entries.every((entry: any) => typeof entry?.student_id === 'string'
      && Number.isFinite(entry.days_present) && Number.isSafeInteger(entry.expected_version))
    && typeof value.idempotencyKey === 'string' && typeof value.createdAt === 'number';
}

export function createAttendanceConflictStore(storage: ConflictStorage) {
  return {
    async save(record: AttendanceConflictRecord): Promise<void> {
      await storage.setItem(keyFor(record), JSON.stringify(record));
    },
    async get(scope: AttendanceConflictScope): Promise<AttendanceConflictRecord | null> {
      try {
        const raw = await storage.getItem(keyFor(scope));
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return validRecord(parsed, scope) ? parsed : null;
      } catch { return null; }
    },
    async remove(scope: AttendanceConflictScope): Promise<void> {
      await storage.removeItem(keyFor(scope));
    },
  };
}

const store = createAttendanceConflictStore(AsyncStorage);
export const saveAttendanceConflict = store.save;
export const getAttendanceConflict = store.get;
export const removeAttendanceConflict = store.remove;

/**
 * Removes durable recovery records in a strict order. A failure stops the sequence
 * so callers can keep the visible recovery state and retry without pretending that
 * the discard/cleanup completed.
 */
export async function cleanupAttendanceConflictRecovery(
  failedWriteIds: string[],
  removeFailedWriteById: (id: string) => Promise<void>,
  removeConflictRecord: () => Promise<void>,
): Promise<void> {
  for (const id of failedWriteIds) await removeFailedWriteById(id);
  await removeConflictRecord();
}

/** Applies server values only to the explicitly discarded conflict entries. */
export function applyAttendanceConflictServerValues(
  currentEntries: Record<string, string>,
  conflictEntries: AttendanceConflictRecord['entries'],
  serverValues: Record<string, string>,
): Record<string, string> {
  const next = { ...currentEntries };
  for (const entry of conflictEntries) {
    // A missing server row is the canonical blank value, not permission to
    // leave the rejected teacher value in place after an explicit discard.
    next[entry.student_id] = Object.prototype.hasOwnProperty.call(serverValues, entry.student_id)
      ? serverValues[entry.student_id]
      : '';
  }
  return next;
}

/** Side-by-side values for review; local values are never overwritten by this projection. */
export function buildAttendanceConflictComparison(
  entries: AttendanceConflictRecord['entries'],
  serverRows: Array<{ student_id: string; days_present: number }>,
) {
  const server = new Map(serverRows.map(row => [row.student_id, String(row.days_present)]));
  return entries.map(entry => ({
    student_id: entry.student_id,
    serverValue: server.get(entry.student_id) ?? '',
    teacherValue: String(entry.days_present),
    differs: server.get(entry.student_id) !== String(entry.days_present),
  }));
}
