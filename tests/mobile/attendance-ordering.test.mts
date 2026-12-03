/**
 * The latest intentional attendance edit must win, whatever order the network delivers things in.
 * Uses the REAL API client, outbox, replay and attendance lane against a fake network whose requests
 * can be held open, so the in-flight races are reproduced rather than assumed.
 * Run with --experimental-test-module-mocks (see package.json test:mobile:offline).
 */
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import axios from 'axios';

(globalThis as any).__DEV__ = false;
const kv = new Map<string, string>();
mock.module('@react-native-async-storage/async-storage', {
  defaultExport: {
    getItem: async (k: string) => kv.get(k) ?? null,
    setItem: async (k: string, v: string) => { kv.set(k, v); },
    removeItem: async (k: string) => { kv.delete(k); },
    getAllKeys: async () => [...kv.keys()],
  },
});
mock.module('expo-secure-store', {
  namedExports: { getItemAsync: async () => null, setItemAsync: async () => {}, deleteItemAsync: async () => {} },
});
mock.module('@react-native-community/netinfo', {
  defaultExport: { fetch: async () => ({ isConnected: online, isInternetReachable: online }), addEventListener: () => () => {} },
});
mock.module('expo-constants', { defaultExport: { expoConfig: { extra: { apiUrl: 'https://api.test' } } } });
mock.module('react-native', { namedExports: { Platform: { OS: 'android' } } });

/** One value per (term, student); the LAST write to arrive wins, exactly like the backend's UNIQUE constraint. */
const server = new Map<string, number>();
const arrivals: Array<[string, number]> = [];
let online = true;
let rejectBulk = false;
/** When set, the next bulk request signals that it arrived and then waits to be released. */
let hold: { arrived: Promise<void>; release: () => void } | null = null;

function makeHold() {
  let arrive!: () => void; let release!: () => void;
  const arrived = new Promise<void>(r => { arrive = r; });
  const released = new Promise<void>(r => { release = r; });
  return { arrived, release, arrive, released };
}
let pendingHold: ReturnType<typeof makeHold> | null = null;

const fakeAdapter = async (config: any) => {
  const ok = (data: unknown) => ({ data, status: 200, statusText: 'OK', headers: {}, config });
  const url = String(config.url);
  if (url.endsWith('/health/ready')) return ok({});
  if (!online) throw new axios.AxiosError('Network Error', 'ERR_NETWORK', config);
  if (String(config.method).toLowerCase() === 'get') return ok({});
  const body = JSON.parse(config.data);
  if (pendingHold) {
    const h = pendingHold; pendingHold = null; h.arrive();
    await h.released;
  }
  if (rejectBulk) {
    throw new axios.AxiosError('Request failed', 'ERR_BAD_REQUEST', config, {}, { status: 422, statusText: 'Unprocessable', data: { error: 'Rejected by the server' }, headers: {}, config } as any);
  }
  for (const e of body.entries) { server.set(`${body.term_id}:${e.student_id}`, e.days_present); arrivals.push([e.student_id, e.days_present]); }
  return ok({ saved: body.entries.length });
};
axios.defaults.adapter = fakeAdapter;
(createRequire(import.meta.url)('axios') as typeof axios).defaults.adapter = fakeAdapter;

const { default: api, flushOutbox } = await import('../../mobile/src/api/client.ts');
const storage = await import('../../mobile/src/offline/storage.ts');
const { saveAttendanceInOrder, nextAttendanceIntent, runInAttendanceLane } = await import('../../mobile/src/offline/attendanceOrdering.ts');
const { withoutStaleAttendance, intentOf } = await import('../../mobile/src/offline/attendanceQueue.ts');
const { isServerConfirmedWrite } = await import('../../mobile/src/offline/writeStatus.ts');

const NS = 'teacher-1';
function reset() { kv.clear(); server.clear(); arrivals.length = 0; online = true; rejectBulk = false; pendingHold = null; storage.setCacheNamespace(NS); }

/** Exactly what the Attendance screen does when the teacher taps Save. */
function saveLikeTheScreen(termId: number, entries: Array<[string, number]>) {
  const payload = entries.map(([student_id, days_present]) => ({ student_id, days_present }));
  const ids = payload.map(e => e.student_id);
  return saveAttendanceInOrder({
    namespace: NS, termId, entries: payload,
    put: (intentAt) => api.put('/attendance/bulk', { term_id: termId, entries: payload }, { _attendanceIntentAt: intentAt } as any),
    isConfirmed: isServerConfirmedWrite,
    supersedeQueued: () => storage.supersedeQueuedAttendance(termId, ids, NS),
    recordIntent: (intentAt) => storage.recordAttendanceIntent(termId, ids, intentAt, NS),
  });
}
const queueOffline = async (termId: number, entries: Array<[string, number]>) => {
  online = false; const r: any = await saveLikeTheScreen(termId, entries); online = true; return r;
};
/** Leaves one attendance write in the failed list, rejected by the server. */
async function leaveRejected(termId: number, entries: Array<[string, number]>) {
  await queueOffline(termId, entries);
  rejectBulk = true; await flushOutbox(); rejectBulk = false;
  const failed = await storage.getFailedWrites(NS);
  assert.equal(failed.length, 1);
  assert.equal((await storage.getOutbox(NS)).length, 0);
  return failed[0];
}
const settle = () => new Promise(r => setTimeout(r, 20));

// ── Rejected write retried after a newer edit ────────────────────────────────

test('REGRESSION: retrying a rejected write cannot overwrite a newer confirmed value', async () => {
  reset();
  const failed = await leaveRejected(1, [['a', 10]]);
  await saveLikeTheScreen(1, [['a', 25]]);                       // the teacher's newer, intentional value
  assert.equal(server.get('1:a'), 25);
  const result = await storage.requeueFailedWrite(failed.id, NS);
  assert.deepEqual(result, { requeued: false, supersededStudentIds: ['a'] });
  await flushOutbox();
  assert.equal(server.get('1:a'), 25, 'the older rejected value was not sent');
  assert.equal((await storage.getOutbox(NS)).length, 0);
  assert.equal((await storage.getFailedWrites(NS)).length, 0, 'the retry was answered, not left dangling');
});

test('REGRESSION: a retry is trimmed per student; students with no newer value are still retried', async () => {
  reset();
  const failed = await leaveRejected(1, [['a', 10], ['c', 4]]);
  await saveLikeTheScreen(1, [['a', 25]]);
  const result = await storage.requeueFailedWrite(failed.id, NS);
  assert.deepEqual(result, { requeued: true, supersededStudentIds: ['a'] });
  const queued = await storage.getOutbox(NS);
  assert.deepEqual(queued[0].data.entries, [{ student_id: 'c', days_present: 4 }]);
  await flushOutbox();
  assert.equal(server.get('1:a'), 25);
  assert.equal(server.get('1:c'), 4);
});

test('REGRESSION: a newer value that was only queued offline also beats a retried rejection', async () => {
  reset();
  const failed = await leaveRejected(1, [['a', 10]]);
  const newer: any = await queueOffline(1, [['a', 30]]);
  assert.equal(newer.queuedOffline, true);
  await storage.requeueFailedWrite(failed.id, NS);               // Retry pressed while the newer value still waits
  await flushOutbox();
  assert.equal(server.get('1:a'), 30);
  assert.deepEqual(arrivals, [['a', 30]], 'the older value never reached the server');
});

test('a retry with no newer save is delivered, and keeps the age of the original choice', async () => {
  reset();
  const failed = await leaveRejected(1, [['a', 10]]);
  assert.equal(typeof failed.intentAt, 'number');
  const result = await storage.requeueFailedWrite(failed.id, NS);
  assert.deepEqual(result, { requeued: true, supersededStudentIds: [] });
  assert.equal((await storage.getOutbox(NS))[0].intentAt, failed.intentAt, 're-queuing must not make it look newer');
  await flushOutbox();
  assert.equal(server.get('1:a'), 10);
});

test('a newer save the server rejected does not suppress the older value (it never became the latest)', async () => {
  reset();
  const failed = await leaveRejected(1, [['a', 10]]);
  rejectBulk = true;
  await assert.rejects(saveLikeTheScreen(1, [['a', 25]]));
  rejectBulk = false;
  const result = await storage.requeueFailedWrite(failed.id, NS);
  assert.equal(result.requeued, true);
  await flushOutbox();
  assert.equal(server.get('1:a'), 10);
});

test('other terms and other students are not affected by a newer save', async () => {
  reset();
  const failed = await leaveRejected(1, [['a', 10]]);
  await saveLikeTheScreen(2, [['a', 99]]);                       // different term
  await saveLikeTheScreen(1, [['b', 7]]);                        // different student
  const result = await storage.requeueFailedWrite(failed.id, NS);
  assert.deepEqual(result, { requeued: true, supersededStudentIds: [] });
  await flushOutbox();
  assert.equal(server.get('1:a'), 10);
});

test('a failed write from before this fix (no stamp) is judged by when it was first queued', () => {
  const legacy = { id: 'x', url: '/attendance/bulk', createdAt: 100, data: { term_id: 1, entries: [{ student_id: 'a', days_present: 1 }] } };
  assert.equal(intentOf(legacy), 100);
  assert.equal(withoutStaleAttendance(legacy, { '1:a': 200 }).item, null);
  assert.equal(withoutStaleAttendance(legacy, { '1:a': 50 }).item, legacy);
});

// ── Background synchronisation overlapping a newer save ──────────────────────

test('REGRESSION: a sync already sending an older value finishes BEFORE the newer save is sent', async () => {
  reset();
  await queueOffline(1, [['a', 10]]);
  const h = makeHold(); pendingHold = h;
  const sync = flushOutbox();                                    // background sync: the request for 10 is now in flight
  await h.arrived;
  const save = saveLikeTheScreen(1, [['a', 25]]);                // the teacher saves a newer value meanwhile
  await settle();
  assert.equal(arrivals.length, 0, 'the newer save waits its turn instead of racing the in-flight request');
  h.release();
  await Promise.all([sync, save]);
  assert.deepEqual(arrivals, [['a', 10], ['a', 25]]);
  assert.equal(server.get('1:a'), 25, 'the latest intentional edit wins');
  assert.equal((await storage.getOutbox(NS)).length, 0);
});

test('REGRESSION: a sync that has not reached an older value yet does not deliver it after a newer save', async () => {
  reset();
  await queueOffline(1, [['a', 10]]);                            // item 1
  await queueOffline(1, [['c', 4]]);                             // item 2, sent only after item 1 settles
  const h = makeHold(); pendingHold = h;
  const sync = flushOutbox();                                    // snapshot taken: [a=10, c=4]; a=10 is in flight
  await h.arrived;
  const save = saveLikeTheScreen(1, [['c', 9]]);                 // newer value for the student still waiting in the snapshot
  h.release();
  await Promise.all([sync, save]);
  assert.equal(server.get('1:a'), 10);
  assert.equal(server.get('1:c'), 9, 'the stale snapshot value 4 was not delivered over 9');
  assert.ok(!arrivals.some(([id, v]) => id === 'c' && v === 4));
  assert.equal((await storage.getOutbox(NS)).length, 0);
});

test('REGRESSION: a newer save that finishes first leaves nothing stale for the sync to deliver', async () => {
  reset();
  await queueOffline(1, [['a', 10]]);
  const sync1 = flushOutbox();                                   // starts reading its snapshot
  const save = saveLikeTheScreen(1, [['a', 25]]);
  await Promise.all([sync1, save]);
  await flushOutbox();
  assert.equal(server.get('1:a'), 25);
});

test('the older queued copy of a student already replaced is trimmed at send time, others still go', async () => {
  reset();
  await queueOffline(1, [['a', 10], ['c', 4]]);
  online = true;
  await saveLikeTheScreen(1, [['a', 25]]);
  await flushOutbox();
  assert.equal(server.get('1:a'), 25);
  assert.equal(server.get('1:c'), 4);
  assert.deepEqual(arrivals.filter(([id]) => id === 'a').map(([, v]) => v), [25]);
});

test('saving twice offline still replays to the later value', async () => {
  reset();
  await queueOffline(1, [['a', 10]]);
  await queueOffline(1, [['a', 11]]);
  await flushOutbox();
  assert.equal(server.get('1:a'), 11);
});

// ── The lane itself ──────────────────────────────────────────────────────────

test('a failed attendance operation does not block the next one, and operations run one at a time', async () => {
  const order: string[] = [];
  const first = runInAttendanceLane('lane-test', async () => { order.push('start1'); await settle(); order.push('end1'); throw new Error('boom'); });
  const second = runInAttendanceLane('lane-test', async () => { order.push('start2'); order.push('end2'); });
  await assert.rejects(first);
  await second;
  assert.deepEqual(order, ['start1', 'end1', 'start2', 'end2']);
});

test('different accounts do not wait for each other', async () => {
  const order: string[] = [];
  const slow = runInAttendanceLane('acct-a', async () => { await settle(); order.push('a'); });
  const fast = runInAttendanceLane('acct-b', async () => { order.push('b'); });
  await Promise.all([slow, fast]);
  assert.deepEqual(order, ['b', 'a']);
});

test('intent stamps strictly increase even within one millisecond', () => {
  const a = nextAttendanceIntent(5000); const b = nextAttendanceIntent(5000); const c = nextAttendanceIntent(1);
  assert.ok(a < b && b < c);
});


test('offline attendance intent persists across account switches and remains isolated by account', async () => {
  reset();
  const queued: any = await queueOffline(3, [['persisted-student', 17]]);
  assert.equal(queued.queuedOffline, true);
  const firstAccountQueue = await storage.getOutbox(NS);
  assert.equal(firstAccountQueue.length, 1);
  const originalIntentAt = firstAccountQueue[0].intentAt;
  assert.equal(typeof originalIntentAt, 'number');

  storage.setCacheNamespace('teacher-2');
  assert.deepEqual(await storage.getOutbox('teacher-2'), [], 'another account cannot see this teacher\'s queued attendance');
  storage.setCacheNamespace(NS);
  const restored = await storage.getOutbox(NS);
  assert.equal(restored.length, 1, 'the durable queue remains available after returning to the account');
  assert.deepEqual(restored[0].data.entries, [{ student_id: 'persisted-student', days_present: 17 }]);
  assert.equal(restored[0].intentAt, originalIntentAt, 'the original intent timestamp survives restoration');

  await flushOutbox();
  assert.equal(server.get('3:persisted-student'), 17);
  assert.equal((await storage.getOutbox(NS)).length, 0);
});

test('accepted attendance tombstone cleanup removes only matching queued idempotency keys', async () => {
  reset();
  await storage.enqueueRequest({ method: 'put', url: '/attendance/bulk', data: { term_id: 3, entries: [] }, headers: { 'Idempotency-Key': 'accepted-attendance-key' } }, NS);
  await storage.enqueueRequest({ method: 'put', url: '/attendance/bulk', data: { term_id: 3, entries: [] }, headers: { 'Idempotency-Key': 'newer-attendance-key' } }, NS);
  await storage.enqueueRequest({ method: 'post', url: '/scores/bulk', data: {}, headers: { 'Idempotency-Key': 'accepted-attendance-key' } }, NS);
  await storage.removeAttendanceOutboxByIdempotencyKeys(['accepted-attendance-key'], NS);
  const queue = await storage.getOutbox(NS);
  assert.deepEqual(queue.map(item => item.headers?.['Idempotency-Key']), ['newer-attendance-key', 'accepted-attendance-key']);
  assert.deepEqual(queue.map(item => item.url), ['/attendance/bulk', '/scores/bulk']);
});
