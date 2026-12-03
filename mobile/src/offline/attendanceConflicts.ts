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

const keyFor = (scope: AttendanceConflictScope) =>
  `attendance_conflict:${encodeURIComponent(JSON.stringify([
    scope.accountId, scope.schoolCode ?? '', scope.className, scope.termId,
  ]))}`;

function validRecord(value: any, scope: AttendanceConflictScope): value is AttendanceConflictRecord {
  return !!value && value.accountId === scope.accountId
    && (value.schoolCode ?? '') === (scope.schoolCode ?? '')
    && value.className === scope.className && Number(value.termId) === Number(scope.termId)
    && typeof value.id === 'string' && Array.isArray(value.entries)
    && value.entries.every((entry: any) => typeof entry?.student_id === 'string'
      && Number.isFinite(entry.days_present) && Number.isSafeInteger(entry.expected_version))
    && typeof value.idempotencyKey === 'string';
}

/** Durable local recovery record. Scope is encoded into the key and revalidated on read. */
export async function saveAttendanceConflict(record: AttendanceConflictRecord): Promise<void> {
  await AsyncStorage.setItem(keyFor(record), JSON.stringify(record));
}

export async function getAttendanceConflict(scope: AttendanceConflictScope): Promise<AttendanceConflictRecord | null> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(scope));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return validRecord(parsed, scope) ? parsed : null;
  } catch {
    return null;
  }
}

export async function removeAttendanceConflict(scope: AttendanceConflictScope): Promise<void> {
  await AsyncStorage.removeItem(keyFor(scope));
}
