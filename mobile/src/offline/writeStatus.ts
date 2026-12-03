/**
 * Distinguishes a write the SERVER has confirmed from one that was merely
 * queued on this device (offline outbox) and has not reached the server.
 *
 * The API client's offline interceptor resolves queued writes with a synthetic
 * response (`queuedOffline: true`, HTTP 202, body `{ queued: true }`) so that
 * callers do not throw. That response is NOT proof of a save: replay can still
 * be rejected later (permissions, validation, conflicts). Teacher-facing
 * academic screens must therefore only show "saved" wording when this returns
 * true.
 */
export interface WriteResponseLike {
  status?: number;
  data?: unknown;
  queuedOffline?: boolean;
}

export function isServerConfirmedWrite(response: WriteResponseLike | null | undefined): boolean {
  if (!response || typeof response !== 'object') return false;
  if (response.queuedOffline === true) return false;
  if (typeof response.status !== 'number' || response.status < 200 || response.status >= 300) return false;
  // 202 Accepted means "received, not completed" — never a confirmed save.
  if (response.status === 202) return false;
  const data = response.data as { queued?: unknown } | null | undefined;
  if (data && typeof data === 'object' && data.queued === true) return false;
  return true;
}

export const UNCONFIRMED_WRITE_TITLE = 'Not yet confirmed as saved';

/** `what` is a short noun phrase, e.g. "3 score record(s)" or "report remarks". */
export function unconfirmedWriteMessage(what: string): string {
  return (
    `Your ${what} could not be confirmed by the server, so they are NOT saved yet. ` +
    'They are held on this device and will sync automatically when you are back online. ' +
    'Watch the sync banner: if the server rejects them you will be told there. ' +
    'Do not treat them as saved until the banner shows no pending changes.'
  );
}

/** Human label for a queued request, used in the sync banner / failed-write review. */
export function describeQueuedWrite(url: string): string {
  const path = url.split('?')[0];
  if (path === '/scores/remarks') return 'Subject remark';
  if (path.startsWith('/scores')) return 'Scores';
  if (path === '/attendance/bulk') return 'Attendance';
  if (path.startsWith('/attendance/class-records')) return 'Report remarks';
  if (/^\/learning\/submissions\/[^/]+\/answers\/[^/]+\/review$/.test(path)) return 'Essay answer score';
  if (/^\/question-bank\/questions\/[^/]+\/review$/.test(path)) return 'Question review';
  if (/^\/weekly-efforts\/[^/]+\/feedback$/.test(path)) return 'Weekly effort feedback comment';
  if (path.startsWith('/weekly-efforts')) return 'Weekly effort record';
  if (path.startsWith('/learning/materials')) return 'Learning material';
  if (/^\/students\/[^/]+$/.test(path)) return 'Student particulars';
  if (path.startsWith('/messages')) return 'Message';
  return 'Change';
}

/** Short count summary of a queued payload, e.g. "12 records". Empty if unknown. */
export function summarizeQueuedPayload(url: string, data: unknown): string {
  const body = data as { scores?: unknown[]; entries?: unknown[] } | null | undefined;
  const list = url.startsWith('/scores') ? body?.scores : url.startsWith('/attendance/bulk') ? body?.entries : undefined;
  return Array.isArray(list) ? `${list.length} record${list.length === 1 ? '' : 's'}` : '';
}
