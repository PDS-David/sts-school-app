import { shouldQuarantineOutboxFailure } from './outboxFailurePolicy';
import { shouldStopOutboxFlush } from './outboxFlushPolicy';

export interface ReplayItem { id: string }

export interface ReplayFailure { status?: number; code?: string; message: string }

export interface ReplayDeps<T extends ReplayItem> {
  getQueue(): Promise<T[]>;
  /** Re-send one queued write. Must reject with an axios-style error on failure. */
  send(item: T): Promise<void>;
  remove(id: string): Promise<void>;
  /** Durably record a permanently rejected write so the user can review it. */
  quarantine(item: T, failure: ReplayFailure): Promise<void>;
  /** False once the account that owns this queue is no longer signed in. */
  isStillCurrent(): boolean;
  /**
   * Ids the server has already accepted during this app session but that could
   * not yet be removed from local storage. They are never re-sent; only the
   * local removal is retried. This is a best-effort in-memory guard, NOT an
   * exactly-once guarantee: it is lost if the app restarts before removal succeeds.
   */
  acknowledged?: Set<string>;
  isSuppressed?: (item: T) => Promise<boolean>;
}

export interface ReplayResult {
  /** Items the server accepted (now confirmed) and that left the outbox. */
  synced: number;
  /** Items the server permanently rejected; moved to the failed-writes list, never discarded. */
  failed: number;
  /** Items still waiting in the outbox (transient failure, expired session, not yet tried). */
  remaining: number;
}

function failureMessage(e: any, status: number | undefined): string {
  const serverMessage = e?.response?.data?.error;
  if (typeof serverMessage === 'string' && serverMessage.trim()) return serverMessage;
  return status ? `The server rejected this change (HTTP ${status}).` : 'The change could not be sent.';
}

/**
 * Replays the outbox in order.
 *  - 2xx: confirmed → removed from the outbox.
 *  - permanent 4xx (400/403/404/409/422…): moved to the failed-writes list with
 *    the server's reason. Never retried automatically (no retry loop) and never
 *    silently dropped; the user can retry or discard from the sync banner.
 *  - 401: stop; everything stays queued until the next sign-in.
 *  - network errors / 5xx / 408 / 429: stay queued for the next attempt.
 */
export async function replayOutbox<T extends ReplayItem>(deps: ReplayDeps<T>): Promise<ReplayResult> {
  const queue = await deps.getQueue();
  let synced = 0;
  let failed = 0;
  for (const item of queue) {
    if (!deps.isStillCurrent()) break;
    if (await deps.isSuppressed?.(item)) {
      try { await deps.remove(item.id); deps.acknowledged?.delete(item.id); synced++; } catch { break; }
      continue;
    }
    if (!deps.acknowledged?.has(item.id)) {
      try {
        await deps.send(item);
      } catch (e: any) {
        const status: number | undefined = e?.response?.status;
        if (shouldQuarantineOutboxFailure(status)) {
          try {
            // Persist the failed copy BEFORE removing the original so a storage
            // error can never lose the teacher's entry.
            await deps.quarantine(item, {
              status,
              code: typeof e?.response?.data?.code === 'string' ? e.response.data.code : undefined,
              message: failureMessage(e, status),
            });
            await deps.remove(item.id);
            failed++;
          } catch {
            // Could not record the failure durably: leave the item queued.
          }
        }
        if (shouldStopOutboxFlush(status)) break;
        continue;
      }
      // The server has accepted this write. Remember that BEFORE touching local
      // storage so a failed removal can never cause the same write to be sent again.
      deps.acknowledged?.add(item.id);
    }
    try {
      await deps.remove(item.id);
      deps.acknowledged?.delete(item.id);
      synced++;
    } catch {
      // Accepted by the server but still in local storage (storage fault). Do not
      // re-send it; stop so the next flush only retries the removal.
      break;
    }
  }
  const remaining = (await deps.getQueue()).length;
  return { synced, failed, remaining };
}
