export interface AttendanceVersionScope { schoolCode: string | null | undefined; className: string; termId: number; accountId?: string; }
export interface VersionedAttendanceEntry { student_id: string; days_present: number; expected_version: number; }
export interface AttendanceVersionRow { student_id: string; version?: number | null; }

export function attendanceVersionKey(scope: AttendanceVersionScope, studentId: string): string {
  return JSON.stringify([scope.accountId ?? '', scope.schoolCode ?? '', scope.className, scope.termId, studentId]);
}

/** Missing rows and legacy GET responses without version data start at version zero. */
export function captureAttendanceVersions(
  rosterStudentIds: string[],
  rows: AttendanceVersionRow[],
  scope: AttendanceVersionScope,
): Record<string, number> {
  const versions: Record<string, number> = {};
  const rosterIds = new Set(rosterStudentIds);
  for (const id of rosterStudentIds) versions[attendanceVersionKey(scope, id)] = 0;
  for (const row of rows) {
    if (row && typeof row.student_id === 'string' && rosterIds.has(row.student_id)) {
      const version = Number(row.version);
      versions[attendanceVersionKey(scope, row.student_id)] =
        Number.isSafeInteger(version) && version >= 0 ? version : 0;
    }
  }
  return versions;
}

export function buildVersionedAttendanceEntries(
  entries: Array<{ student_id: string; days_present: number }>,
  versions: Record<string, number>,
  scope: AttendanceVersionScope,
): VersionedAttendanceEntry[] {
  return entries.map(entry => ({
    ...entry,
    expected_version: versions[attendanceVersionKey(scope, entry.student_id)] ?? 0,
  }));
}

/** A fresh key identifies one logical save; the outbox persists it in request headers for exact retries. */
export function createAttendanceIdempotencyKey(
  now: number = Date.now(),
  random: number = Math.random(),
): string {
  return `attendance-${now.toString(36)}-${random.toString(36).slice(2)}`;
}

export const ATTENDANCE_VERSION_CONFLICT_CODE = 'ATTENDANCE_VERSION_CONFLICT' as const;
export const IDEMPOTENCY_KEY_REUSE_CODE = 'IDEMPOTENCY_KEY_REUSE' as const;

export function isAttendanceVersionConflict(error: unknown): boolean {
  const response = (error as any)?.response;
  return Number(response?.status) === 409 && response?.data?.code === ATTENDANCE_VERSION_CONFLICT_CODE;
}

export function isAttendanceIdempotencyKeyReuse(error: unknown): boolean {
  const response = (error as any)?.response;
  return Number(response?.status) === 409 && response?.data?.code === IDEMPOTENCY_KEY_REUSE_CODE;
}

/** Accept the version-aware bulk response shape and never invent a server revision. */
export function versionsFromAttendanceResponse(
  response: any,
  rosterStudentIds: string[],
  scope: AttendanceVersionScope,
): Record<string, number> {
  const rows = Array.isArray(response?.data?.attendance)
    ? response.data.attendance
    : Array.isArray(response?.data?.versions)
      ? response.data.versions
      : [];
  return captureAttendanceVersions(rosterStudentIds, rows, scope);
}
