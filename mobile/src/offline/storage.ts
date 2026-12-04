import AsyncStorage from '@react-native-async-storage/async-storage';
import { createOutboxStore } from './outboxStore';
import { withoutSupersededAttendance, withoutStaleAttendance, attendanceIntentKey, intentOf, type AttendanceIntents } from './attendanceQueue';
import { createSerialQueue } from './serialQueue';
import { isAttendanceFailedWriteResolutionPending } from './attendanceConflicts';

// ── Per-user namespace ──────────────────────────────────────────────────────
// The cache and outbox below are prefixed with whichever user is currently
// signed in. Without this, two different people sharing one device — e.g. a
// staffroom tablet used by more than one teacher, or a parent's phone their
// child also logs into — would see each other's cached report cards,
// messages, and student lists offline (cache keyed only by URL, same URL,
// different data per person), and a write queued offline by one person could
// get replayed under someone else's session/token if they logged in before
// the first person's device reconnected. AuthContext calls setCacheNamespace
// on login, on restoring a saved session, and on logout.
let namespace = 'anon';

export function setCacheNamespace(userId: string | null): void {
  namespace = userId ?? 'anon';
}

export function getCacheNamespace(): string {
  return namespace;
}

// ── GET response cache ────────────────────────────────────────────────────────
// Every successful GET response is cached here, keyed by request URL (and the
// signed-in user), so that screens can keep showing data (materials,
// questions, messages, students…) even with no network connection.

const CACHE_PREFIX = 'offline_cache:';
const cacheKey = (url: string, userNamespace = namespace) => `${CACHE_PREFIX}${userNamespace}:${url}`;

// Caps how many distinct GET responses are kept per user, evicting the
// least-recently-fetched ones first. Without a cap, a device used every
// school day for months would keep accumulating cache entries forever and
// could eventually hit the device's AsyncStorage quota — at which point
// `cacheSet` above starts silently failing (it never throws, by design) and
// offline coverage quietly gets worse with no signal to anyone. 500 distinct
// endpoint+query combinations is generous headroom for how many screens this
// app actually has.
const MAX_CACHE_ENTRIES = 500;
const MANIFEST_PREFIX = 'offline_cache_manifest:';
const manifestKey = (userNamespace = namespace) => `${MANIFEST_PREFIX}${userNamespace}`;

async function touchManifest(url: string, userNamespace: string): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(manifestKey(userNamespace));
    const list: string[] = raw ? JSON.parse(raw) : [];
    const next = list.filter((u) => u !== url);
    next.push(url); // most-recently-fetched goes last
    while (next.length > MAX_CACHE_ENTRIES) {
      const evictUrl = next.shift();
      if (evictUrl) await AsyncStorage.removeItem(cacheKey(evictUrl, userNamespace));
    }
    await AsyncStorage.setItem(manifestKey(userNamespace), JSON.stringify(next));
  } catch {
    // best-effort — the cache entry itself is already saved either way
  }
}

export async function cacheSet(url: string, data: unknown, userNamespace = namespace): Promise<void> {
  try {
    await AsyncStorage.setItem(
      cacheKey(url, userNamespace),
      JSON.stringify({ data, cachedAt: Date.now() }),
    );
    await touchManifest(url, userNamespace);
  } catch {
    // Storage full or unavailable — caching is best-effort, never throw.
  }
}

export async function cacheGet(url: string, userNamespace = namespace): Promise<{ data: unknown; cachedAt: number } | null> {
  try {
    const raw = await AsyncStorage.getItem(cacheKey(url, userNamespace));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// Drops every cached GET whose URL starts with `prefix` (for the current
// user). Called after a write actually reaches the server, so a screen that
// re-fetches right after (e.g. viewing a report right after entering a
// score) gets a live request instead of silently being served the
// pre-write cached copy — until now the cache had no invalidation at all
// and could only go stale on its own schedule (next unrelated fetch to the
// same URL), regardless of writes that had already changed that data.
export async function cacheInvalidatePrefix(prefix: string, userNamespace = namespace): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(manifestKey(userNamespace));
    const list: string[] = raw ? JSON.parse(raw) : [];
    const toDrop = list.filter((u) => u.split('?')[0].startsWith(prefix));
    if (toDrop.length === 0) return;
    await Promise.all(toDrop.map((u) => AsyncStorage.removeItem(cacheKey(u, userNamespace))));
    const remaining = list.filter((u) => !toDrop.includes(u));
    await AsyncStorage.setItem(manifestKey(userNamespace), JSON.stringify(remaining));
  } catch {
    // best-effort — a missed invalidation just means that one cached
    // screen stays stale until its own next fetch, same as before this fix
  }
}

// ── Outbox: queued writes made while offline ──────────────────────────────────
// Each entry is a request that couldn't reach the server. They're replayed,
// in order, the next time connectivity is confirmed.

export interface QueuedRequest {
  id: string;
  method: 'post' | 'put' | 'patch' | 'delete';
  url: string;
  data?: any;
  /** Tenant context captured at enqueue time; never replay a write under a later school selection. */
  headers?: Record<string, string>;
  createdAt: number;
  /** When the person chose this value (attendance). Kept across a rejection and a retry; see attendanceOrdering.ts. */
  intentAt?: number;
}

function isQueuedRequest(value: unknown): value is QueuedRequest {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === 'string'
    && item.id.length > 0
    && ['post', 'put', 'patch', 'delete'].includes(item.method as string)
    && typeof item.url === 'string'
    && (item.headers === undefined || (typeof item.headers === 'object' && item.headers !== null && Object.values(item.headers as Record<string, unknown>).every(value => typeof value === 'string')))
    && typeof item.createdAt === 'number'
    && (item.intentAt === undefined || typeof item.intentAt === 'number');
}

const outbox = createOutboxStore<QueuedRequest>(
  AsyncStorage,
  () => namespace,
  'offline_outbox:',
  isQueuedRequest,
);

export function getOutbox(userNamespace?: string): Promise<QueuedRequest[]> {
  return outbox.getAll(userNamespace);
}

export function enqueueRequest(
  req: Omit<QueuedRequest, 'id' | 'createdAt'>,
  userNamespace?: string,
): Promise<QueuedRequest> {
  const queued: QueuedRequest = {
    ...req,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    createdAt: Date.now(),
  };
  return outbox.enqueue(queued, userNamespace);
}

export function removeFromOutbox(id: string, userNamespace?: string): Promise<void> {
  return outbox.remove(id, userNamespace);
}

/**
 * Remove only accepted attendance requests covered by a durable resolution tombstone.
 * This runs before the tombstone is deleted, so a restart cannot expose an already
 * accepted request to a later background replay.
 */
export function removeAttendanceOutboxByIdempotencyKeys(keys: string[], userNamespace?: string): Promise<void> {
  const acceptedKeys = new Set(keys.filter(key => typeof key === 'string' && key.length > 0));
  if (acceptedKeys.size === 0) return Promise.resolve();
  return outbox.update(items => items.filter(item => {
    if (item.url !== '/attendance/bulk') return true;
    const key = item.headers?.['Idempotency-Key'] ?? item.headers?.['idempotency-key'];
    return !key || !acceptedKeys.has(key);
  }), userNamespace);
}

export function supersedeQueuedAttendance(termId: number, studentIds: string[], userNamespace?: string): Promise<void> {
  return outbox.update(items => withoutSupersededAttendance(items, termId, studentIds), userNamespace);
}

// ── Attendance intent ledger ──────────────────────────────────────────────────
// The newest intentional save per student and term, per account. Replays and retries consult it so a
// value the teacher has since replaced can never be delivered over the newer one.
const INTENT_PREFIX = 'attendance_intent:';
const intentMutations = createSerialQueue();

export async function getAttendanceIntents(userNamespace: string = namespace): Promise<AttendanceIntents> {
  try {
    const raw = await AsyncStorage.getItem(`${INTENT_PREFIX}${userNamespace}`);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as AttendanceIntents : {};
  } catch {
    return {};
  }
}

export function recordAttendanceIntent(termId: number, studentIds: string[], intentAt: number, userNamespace: string = namespace): Promise<void> {
  return intentMutations(async () => {
    const next = { ...(await getAttendanceIntents(userNamespace)) };
    for (const id of studentIds) {
      const key = attendanceIntentKey(termId, id);
      next[key] = Math.max(next[key] ?? 0, intentAt);
    }
    await AsyncStorage.setItem(`${INTENT_PREFIX}${userNamespace}`, JSON.stringify(next));
  });
}

export function outboxCount(userNamespace?: string): Promise<number> {
  return outbox.count(userNamespace);
}

// ── Failed writes: queued writes the server permanently rejected on replay ────
// A replayed write that gets a permanent 4xx (400/403/404/409/422…) can never
// succeed unchanged. Rather than retrying forever or silently dropping the
// teacher's entry, it is moved here with the server's reason so the UI can show
// it and the user can retry or explicitly discard it.

export interface FailedRequest extends QueuedRequest {
  failedAt: number;
  status?: number;
  error: string;
  /** Stable backend error code, when the server supplied one. */
  code?: string;
}

function isFailedRequest(value: unknown): value is FailedRequest {
  if (!isQueuedRequest(value)) return false;
  const item = value as unknown as Record<string, unknown>;
  return typeof item.failedAt === 'number' && typeof item.error === 'string'
    && (item.status === undefined || typeof item.status === 'number')
    && (item.code === undefined || typeof item.code === 'string');
}

const failedOutbox = createOutboxStore<FailedRequest>(
  AsyncStorage,
  () => namespace,
  'offline_outbox_failed:',
  isFailedRequest,
);

export function getFailedWrites(userNamespace?: string): Promise<FailedRequest[]> {
  return failedOutbox.getAll(userNamespace);
}

export function failedWriteCount(userNamespace?: string): Promise<number> {
  return failedOutbox.count(userNamespace);
}

export async function addFailedWrite(
  item: QueuedRequest,
  failure: { status?: number; code?: string; message: string },
  userNamespace?: string,
): Promise<FailedRequest> {
  // Idempotent by id: if a previous quarantine succeeded but removing the
  // original from the outbox failed, quarantining again must not list it twice.
  const existing = (await failedOutbox.getAll(userNamespace)).find((f) => f.id === item.id);
  if (existing) return existing;
  return failedOutbox.enqueue(
    { ...item, failedAt: Date.now(), status: failure.status, code: failure.code, error: failure.message },
    userNamespace,
  );
}

export function removeFailedWrite(id: string, userNamespace?: string): Promise<void> {
  return failedOutbox.remove(id, userNamespace);
}

// Concurrent retries of the same failed write (e.g. a double tap on "Retry") share one
// operation. Without this both callers read the failed copy before either removed it and
// each queued a copy, so the write would be sent twice.
const requeueInFlight = new Map<string, Promise<RequeueResult>>();

export interface RequeueResult {
  /** The write went back in the outbox (possibly without the students a newer save replaced). */
  requeued: boolean;
  /** Students whose retried value was NOT re-sent because a newer intentional save replaced it. */
  supersededStudentIds: string[];
}

/**
 * Puts a failed write back in the outbox for another attempt (re-queue first, then drop the failed copy).
 * The retry keeps the time the teacher chose the value, so it can never overwrite a newer one; anything a
 * newer save replaced is reported back to the caller instead of being re-sent or silently lost.
 */
export function requeueFailedWrite(id: string, userNamespace?: string): Promise<RequeueResult> {
  const key = `${userNamespace ?? namespace}:${id}`;
  const existing = requeueInFlight.get(key);
  if (existing) return existing;
  const run = (async (): Promise<RequeueResult> => {
    const item = (await failedOutbox.getAll(userNamespace)).find((f) => f.id === id);
    if (!item) return { requeued: false, supersededStudentIds: [] };
    const idempotencyKey = item.headers?.['Idempotency-Key'] ?? item.headers?.['idempotency-key'];
    if (item.url === '/attendance/bulk' && await isAttendanceFailedWriteResolutionPending(userNamespace ?? namespace, item.id, idempotencyKey)) {
      return { requeued: false, supersededStudentIds: [] };
    }
    // An attendance 409 is a permanent server decision, not a transient retry.
    // Keep the failed payload/key available for screen recovery; a new deliberate save gets a new key.
    if (item.status === 409 && item.url === '/attendance/bulk') {
      return { requeued: false, supersededStudentIds: [] };
    }
    const intentAt = intentOf(item);
    const { item: fresh, dropped } = withoutStaleAttendance({ ...item, intentAt }, await getAttendanceIntents(userNamespace));
    if (fresh) {
      await enqueueRequest({ method: item.method, url: item.url, data: fresh.data, headers: item.headers, ...(item.url === '/attendance/bulk' ? { intentAt } : {}) }, userNamespace);
    }
    await failedOutbox.remove(id, userNamespace);
    return { requeued: !!fresh, supersededStudentIds: dropped };
  })();
  requeueInFlight.set(key, run);
  const done = () => { if (requeueInFlight.get(key) === run) requeueInFlight.delete(key); };
  run.then(done, done);
  return run;
}
