import AsyncStorage from '@react-native-async-storage/async-storage';
export interface AttendanceConflictScope { accountId: string; schoolCode: string | null | undefined; className: string; termId: number; }
export interface AttendanceConflictResolution { version: 1; status: 'server_accepted_cleanup_pending'; resolvedAt: number; failedWriteIds: string[]; idempotencyKeys: string[]; }
export interface AttendanceConflictRecord extends AttendanceConflictScope { id: string; createdAt: number; entries: Array<{ student_id: string; days_present: number; expected_version: number }>; idempotencyKey: string; resolution?: AttendanceConflictResolution; }
export interface ReplayedAttendanceConflict { id: string; headers?: Record<string, string>; }
export function buildAttendanceConflictRecordFromReplay(scope: AttendanceConflictScope, failedWrites: ReplayedAttendanceConflict[], entries: AttendanceConflictRecord['entries'], createdAt = Date.now(), existing?: AttendanceConflictRecord | null): AttendanceConflictRecord | null {
 const uniqueEntries = new Map<string, AttendanceConflictRecord['entries'][number]>();
 for (const entry of [...(existing?.entries ?? []), ...entries]) if (entry && typeof entry.student_id === 'string' && Number.isFinite(entry.days_present) && Number.isSafeInteger(entry.expected_version)) uniqueEntries.set(entry.student_id, entry);
 if (!uniqueEntries.size) return existing ?? null;
 const keys = failedWrites.map(item => item.headers?.['Idempotency-Key'] ?? item.headers?.['idempotency-key'] ?? item.id).filter(Boolean);
 return { ...scope, id: existing?.id ?? `attendance-replay-conflict-${failedWrites.map(item => item.id).join('-') || createdAt}`, createdAt: existing?.createdAt ?? createdAt, entries: [...uniqueEntries.values()], idempotencyKey: [...new Set([existing?.idempotencyKey, ...keys].filter(Boolean))].join(',') };
}
export interface ConflictStorage { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void>; removeItem(key: string): Promise<void>; getAllKeys(): Promise<readonly string[]>; }
const CONFLICT_PREFIX = 'attendance_conflict:';
const keyFor = (scope: AttendanceConflictScope) => `${CONFLICT_PREFIX}${encodeURIComponent(JSON.stringify([scope.accountId, scope.schoolCode ?? '', scope.className, scope.termId]))}`;
function validResolution(value: any): value is AttendanceConflictResolution {
 return !!value && value.version === 1 && value.status === 'server_accepted_cleanup_pending' && Number.isFinite(value.resolvedAt)
  && Array.isArray(value.failedWriteIds) && value.failedWriteIds.every((id: unknown) => typeof id === 'string' && id.length > 0)
  && Array.isArray(value.idempotencyKeys) && value.idempotencyKeys.every((key: unknown) => typeof key === 'string' && key.length > 0);
}
function validRecordShape(value: any): value is AttendanceConflictRecord {
 return !!value && typeof value.accountId === 'string' && (typeof value.schoolCode === 'string' || value.schoolCode === null || value.schoolCode === undefined)
  && typeof value.className === 'string' && Number.isSafeInteger(value.termId) && value.termId > 0
  && typeof value.id === 'string' && value.id.length > 0 && Array.isArray(value.entries) && value.entries.length > 0
  && value.entries.every((entry: any) => typeof entry?.student_id === 'string' && Number.isFinite(entry.days_present) && Number.isSafeInteger(entry.expected_version))
  && typeof value.idempotencyKey === 'string' && typeof value.createdAt === 'number'
  && (value.resolution === undefined || validResolution(value.resolution));
}
function validRecord(value: any, scope: AttendanceConflictScope): value is AttendanceConflictRecord {
 return validRecordShape(value) && value.accountId === scope.accountId && (value.schoolCode ?? '') === (scope.schoolCode ?? '') && value.className === scope.className && Number(value.termId) === Number(scope.termId);
}
export function markAttendanceConflictResolutionPending(record: AttendanceConflictRecord, failedWriteIds: string[], acceptedIdempotencyKey: string, resolvedAt = Date.now()): AttendanceConflictRecord {
 const failedIds = [...new Set(failedWriteIds.filter(id => typeof id === 'string' && id.length > 0))];
 const keys = [...new Set([...record.idempotencyKey.split(',').map(key => key.trim()).filter(Boolean), acceptedIdempotencyKey].filter(Boolean))];
 return { ...record, resolution: { version: 1, status: 'server_accepted_cleanup_pending', resolvedAt, failedWriteIds: failedIds, idempotencyKeys: keys } };
}
export function createAttendanceConflictStore(storage: ConflictStorage) {
 return {
  async save(record: AttendanceConflictRecord): Promise<void> { if (!validRecordShape(record)) throw new Error('Refusing to persist an invalid attendance conflict record or tombstone.'); await storage.setItem(keyFor(record), JSON.stringify(record)); },
  async get(scope: AttendanceConflictScope): Promise<AttendanceConflictRecord | null> {
   const raw = await storage.getItem(keyFor(scope)); if (!raw) return null;
   let parsed: unknown; try { parsed = JSON.parse(raw); } catch { throw new Error('Attendance conflict storage contains invalid JSON; recovery is blocked.'); }
   if (!validRecord(parsed, scope)) throw new Error('Attendance conflict record or resolution tombstone is invalid or belongs to a different scope; recovery is blocked.');
   return parsed;
  },
  async remove(scope: AttendanceConflictScope): Promise<void> { await storage.removeItem(keyFor(scope)); },
  async hasResolution(accountId: string, failedWriteId?: string, idempotencyKey?: string): Promise<boolean> {
   const keys = await storage.getAllKeys();
   for (const key of keys.filter(value => value.startsWith(CONFLICT_PREFIX))) {
    const raw = await storage.getItem(key); if (!raw) continue;
    let parsed: unknown; try { parsed = JSON.parse(raw); } catch { throw new Error('An attendance recovery record is corrupt; automatic replay is blocked.'); }
    if (!validRecordShape(parsed)) throw new Error('An attendance recovery record or tombstone is invalid; automatic replay is blocked.');
    if (parsed.accountId !== accountId || !parsed.resolution) continue;
    if ((failedWriteId && parsed.resolution.failedWriteIds.includes(failedWriteId)) || (idempotencyKey && parsed.resolution.idempotencyKeys.includes(idempotencyKey))) return true;
   }
   return false;
  },
 };
}
const store = createAttendanceConflictStore(AsyncStorage);
export const saveAttendanceConflict = store.save;
export const getAttendanceConflict = store.get;
export const removeAttendanceConflict = store.remove;
export const isAttendanceFailedWriteResolutionPending = (accountId: string, failedWriteId: string, idempotencyKey?: string) => store.hasResolution(accountId, failedWriteId, idempotencyKey);
export const isAttendanceRequestResolutionPending = (accountId: string, idempotencyKey: string) => store.hasResolution(accountId, undefined, idempotencyKey);
export async function cleanupAttendanceConflictRecovery(failedWriteIds: string[], removeFailedWriteById: (id: string) => Promise<void>, removeConflictRecord: () => Promise<void>): Promise<void> {
 for (const id of failedWriteIds) await removeFailedWriteById(id);
 await removeConflictRecord();
}
export function applyAttendanceConflictServerValues(currentEntries: Record<string, string>, conflictEntries: AttendanceConflictRecord['entries'], serverValues: Record<string, string>): Record<string, string> {
 const next = { ...currentEntries };
 for (const entry of conflictEntries) next[entry.student_id] = Object.prototype.hasOwnProperty.call(serverValues, entry.student_id) ? serverValues[entry.student_id] : '';
 return next;
}
export function buildAttendanceConflictComparison(entries: AttendanceConflictRecord['entries'], serverRows: Array<{ student_id: string; days_present: number }>) {
 const server = new Map(serverRows.map(row => [row.student_id, String(row.days_present)]));
 return entries.map(entry => ({ student_id: entry.student_id, serverValue: server.get(entry.student_id) ?? '', teacherValue: String(entry.days_present), differs: server.get(entry.student_id) !== String(entry.days_present) }));
}
