/**
 * T-001: teachers must never be told an academic record is saved unless the
 * server confirmed it. These tests drive the REAL API client (axios
 * interceptors, outbox, replay) against a fake network adapter, then check the
 * result with the same helper the screens use. Run with
 * --experimental-test-module-mocks (see package.json test:mobile:offline).
 */
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import axios from 'axios';
import {
  isServerConfirmedWrite, unconfirmedWriteMessage, UNCONFIRMED_WRITE_TITLE,
  describeQueuedWrite, summarizeQueuedPayload,
} from '../../mobile/src/offline/writeStatus.ts';
import { replayOutbox } from '../../mobile/src/offline/outboxReplay.ts';
import { shouldQuarantineOutboxFailure } from '../../mobile/src/offline/outboxFailurePolicy.ts';

// ── Fake native modules + fake network ──────────────────────────────────────
(globalThis as any).__DEV__ = false;
const kv = new Map<string, string>();
const secure = new Map<string, string>();
mock.module('@react-native-async-storage/async-storage', {
  defaultExport: {
    getItem: async (k: string) => kv.get(k) ?? null,
    setItem: async (k: string, v: string) => { kv.set(k, v); },
    removeItem: async (k: string) => { kv.delete(k); },
  },
});
mock.module('expo-secure-store', {
  namedExports: {
    getItemAsync: async (k: string) => secure.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => { secure.set(k, v); },
    deleteItemAsync: async (k: string) => { secure.delete(k); },
  },
});
mock.module('@react-native-community/netinfo', {
  defaultExport: {
    fetch: async () => ({ isConnected: true, isInternetReachable: true }),
    addEventListener: () => () => {},
  },
});
mock.module('expo-constants', { defaultExport: { expoConfig: { extra: { apiUrl: 'https://api.test' } } } });
mock.module('react-native', { namedExports: { Platform: { OS: 'android' } } });

type Mode = 'network' | 'ok' | number;
const net = { mode: 'ok' as Mode, writes: [] as { method: string; url: string }[] };
function networkError(config: any) {
  return new axios.AxiosError('Network Error', 'ERR_NETWORK', config);
}
const fakeAdapter = async (config: any) => {
  const method = String(config.method ?? 'get').toLowerCase();
  if (method === 'get') return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
  net.writes.push({ method, url: config.url });
  if (net.mode === 'network') throw networkError(config);
  if (net.mode === 'ok') return { data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config };
  const response = { data: { error: `rejected ${net.mode}` }, status: net.mode, statusText: 'ERR', headers: {}, config };
  throw new axios.AxiosError(`HTTP ${net.mode}`, 'ERR_BAD_REQUEST', config, null, response as any);
};
// The client is loaded through tsx as CommonJS, so it holds the CJS build of
// axios while this file holds the ESM build: install the fake on both.
axios.defaults.adapter = fakeAdapter;
(createRequire(import.meta.url)('axios') as typeof axios).defaults.adapter = fakeAdapter;

const { default: api, flushOutbox } = await import('../../mobile/src/api/client.ts');
const { getOutbox, getFailedWrites, requeueFailedWrite, removeFailedWrite, setCacheNamespace } =
  await import('../../mobile/src/offline/storage.ts');

const PAYLOADS = {
  scores: { scores: [{ student_id: 's1', subject_id: 1, term_id: 1, ca1: 5, ca2: 6, exam: 40 }] },
  attendance: { term_id: 1, entries: [{ student_id: 's1', days_present: 50 }] },
  remarks: { student_id: 's1', term_id: 1, class_teacher_remark: 'Good progress' },
};
const WRITES = {
  scores: () => api.post('/scores/bulk', PAYLOADS.scores),
  attendance: () => api.put('/attendance/bulk', PAYLOADS.attendance),
  remarks: () => api.put('/attendance/class-records', PAYLOADS.remarks),
};

async function reset(namespace = 'teacher-1') {
  kv.clear(); net.writes.length = 0; net.mode = 'ok';
  setCacheNamespace(namespace);
}

// ── 1. Confirmed save ───────────────────────────────────────────────────────
test('a server-confirmed academic write is recognised as saved (normal success path)', async () => {
  await reset();
  for (const send of Object.values(WRITES)) {
    const res = await send();
    assert.equal(isServerConfirmedWrite(res), true);
  }
  assert.equal((await getOutbox()).length, 0);
});

// ── 2-4. Queued writes are never "saved" ─────────────────────────────────────
for (const [name, send] of Object.entries(WRITES)) {
  test(`a queued offline ${name} submission is NOT reported as saved, is marked pending, and is kept`, async () => {
    await reset();
    net.mode = 'network';
    const res: any = await send();
    assert.equal(res.queuedOffline, true);
    assert.equal(res.status, 202);
    assert.equal(isServerConfirmedWrite(res), false, 'queued/202 must not count as a confirmed save');
    const queue = await getOutbox();
    assert.equal(queue.length, 1, 'entry must be pending in the outbox, not lost');
    assert.deepEqual(queue[0].data, PAYLOADS[name as keyof typeof PAYLOADS], 'the entered record is preserved verbatim');
  });
}

test('HTTP 202 and a {queued:true} body are never proof of a save, even without the queuedOffline flag', () => {
  assert.equal(isServerConfirmedWrite({ status: 202, data: { ok: true } }), false);
  assert.equal(isServerConfirmedWrite({ status: 200, data: { queued: true } }), false);
  assert.equal(isServerConfirmedWrite({ status: 200, queuedOffline: true }), false);
  assert.equal(isServerConfirmedWrite(undefined), false);
  assert.equal(isServerConfirmedWrite({ status: 200, data: { ok: true } }), true);
  assert.equal(isServerConfirmedWrite({ status: 201, data: {} }), true);
});

test('the unconfirmed-save wording never claims the record was saved', () => {
  const text = `${UNCONFIRMED_WRITE_TITLE} ${unconfirmedWriteMessage('3 score record(s)')}`;
  assert.match(text, /not yet confirmed|NOT saved/i);
  assert.doesNotMatch(text, /saved successfully/i);
  assert.doesNotMatch(UNCONFIRMED_WRITE_TITLE, /^saved/i);
});

// ── 6. Replay success: pending → confirmed ──────────────────────────────────
test('a successfully replayed operation leaves the outbox (pending → confirmed)', async () => {
  await reset();
  net.mode = 'network';
  await WRITES.scores();
  assert.equal((await getOutbox()).length, 1);
  net.mode = 'ok';
  const result = await flushOutbox();
  assert.deepEqual(result, { synced: 1, failed: 0, remaining: 0 });
  assert.equal((await getOutbox()).length, 0);
  assert.equal((await getFailedWrites()).length, 0);
});

// ── 7. Replay rejection: visible, preserved, not retried ────────────────────
for (const status of [400, 403, 409]) {
  test(`a replay rejected with ${status} is reported, preserved, and not retried forever`, async () => {
    await reset();
    net.mode = 'network';
    await WRITES.attendance();
    net.mode = status;
    net.writes.length = 0;
    const first = await flushOutbox();
    assert.deepEqual(first, { synced: 0, failed: 1, remaining: 0 });
    const failed = await getFailedWrites();
    assert.equal(failed.length, 1, 'rejected write must be visible, not discarded');
    assert.equal(failed[0].status, status);
    assert.match(failed[0].error, new RegExp(`rejected ${status}`));
    assert.deepEqual(failed[0].data, { term_id: 1, entries: [{ student_id: 's1', days_present: 50 }] });
    assert.equal(net.writes.length, 1);
    // Next reconnect must not resend it: no retry loop for permanent errors.
    await flushOutbox();
    await flushOutbox();
    assert.equal(net.writes.length, 1, 'permanent failures must not be replayed again automatically');
    assert.equal((await getFailedWrites()).length, 1);
  });
}

test('a failed write can be re-queued by the teacher and then confirmed', async () => {
  await reset();
  net.mode = 'network';
  await WRITES.remarks();
  net.mode = 403;
  await flushOutbox();
  const [failed] = await getFailedWrites();
  net.mode = 'ok';
  await requeueFailedWrite(failed.id);
  assert.equal((await getFailedWrites()).length, 0);
  assert.equal((await getOutbox()).length, 1);
  assert.deepEqual(await flushOutbox(), { synced: 1, failed: 0, remaining: 0 });
});

test('discarding a failed write is an explicit user action only', async () => {
  await reset();
  net.mode = 'network';
  await WRITES.scores();
  net.mode = 400;
  await flushOutbox();
  assert.equal((await getFailedWrites()).length, 1);
  const [failed] = await getFailedWrites();
  await removeFailedWrite(failed.id);
  assert.equal((await getFailedWrites()).length, 0);
});

// ── 8. Transient failures keep the entry ────────────────────────────────────
for (const mode of ['network', 500, 503, 429] as Mode[]) {
  test(`a transient failure (${mode}) during replay keeps the entry queued`, async () => {
    await reset();
    net.mode = 'network';
    await WRITES.scores();
    net.mode = mode;
    const result = await flushOutbox();
    assert.deepEqual(result, { synced: 0, failed: 0, remaining: 1 });
    assert.equal((await getOutbox()).length, 1);
    assert.equal((await getFailedWrites()).length, 0);
  });
}

test('an expired session (401) stops replay and keeps every entry', async () => {
  await reset();
  net.mode = 'network';
  await WRITES.scores();
  await WRITES.remarks();
  net.mode = 401;
  const result = await flushOutbox();
  assert.equal(result.synced, 0);
  assert.equal(result.failed, 0);
  // The forced sign-out switches the active namespace to 'anon'; the teacher's
  // entries must still be waiting in their own namespace for the next sign-in.
  assert.equal((await getOutbox('teacher-1')).length, 2);
  assert.equal((await getFailedWrites('teacher-1')).length, 0);
});

// ── 9. Existing replay behaviour ────────────────────────────────────────────
test('replay preserves order, continues past a rejected item, and stops if the account changed', async () => {
  const sent: string[] = [];
  const queue = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const quarantined: string[] = [];
  const result = await replayOutbox({
    getQueue: async () => queue.slice(),
    send: async (item) => {
      sent.push(item.id);
      if (item.id === 'b') throw Object.assign(new Error('x'), { response: { status: 409, data: { error: 'conflict' } } });
    },
    remove: async (id) => { const i = queue.findIndex(q => q.id === id); if (i >= 0) queue.splice(i, 1); },
    quarantine: async (item) => { quarantined.push(item.id); },
    isStillCurrent: () => true,
  });
  assert.deepEqual(sent, ['a', 'b', 'c']);
  assert.deepEqual(quarantined, ['b']);
  assert.deepEqual(result, { synced: 2, failed: 1, remaining: 0 });

  const sent2: string[] = [];
  await replayOutbox({
    getQueue: async () => [{ id: 'x' }],
    send: async (i) => { sent2.push(i.id); },
    remove: async () => {}, quarantine: async () => {},
    isStillCurrent: () => false,
  });
  assert.deepEqual(sent2, []);
});

test('if a rejected write cannot be recorded as failed it stays in the outbox (never lost)', async () => {
  const queue = [{ id: 'a' }];
  const result = await replayOutbox({
    getQueue: async () => queue.slice(),
    send: async () => { throw Object.assign(new Error('x'), { response: { status: 400, data: {} } }); },
    remove: async () => { queue.length = 0; },
    quarantine: async () => { throw new Error('disk full'); },
    isStillCurrent: () => true,
  });
  assert.equal(queue.length, 1);
  assert.equal(result.remaining, 1);
});

test('failure policy: permanent 4xx are quarantined; auth, transient and server errors are not', () => {
  for (const s of [400, 403, 404, 409, 422]) assert.equal(shouldQuarantineOutboxFailure(s), true, String(s));
  for (const s of [401, 408, 429, 500, 502, 503, undefined]) assert.equal(shouldQuarantineOutboxFailure(s as any), false, String(s));
});

test('queued writes are labelled for the sync banner', () => {
  assert.equal(describeQueuedWrite('/scores/bulk'), 'Scores');
  assert.equal(describeQueuedWrite('/attendance/bulk'), 'Attendance');
  assert.equal(describeQueuedWrite('/attendance/class-records'), 'Report remarks');
  assert.equal(summarizeQueuedPayload('/scores/bulk', { scores: [1, 2] }), '2 records');
  assert.equal(summarizeQueuedPayload('/attendance/bulk', { entries: [1] }), '1 record');
});

// ── Screen wiring: every teacher-facing academic write checks confirmation ──
const read = (p: string) => readFileSync(p, 'utf8');
const SCREENS: Array<[string, string, string]> = [
  ['mobile/src/screens/ScoreEntryScreen.tsx', "api.post('/scores/bulk'", "'Scores saved'"],
  ['mobile/src/screens/AttendanceScreen.tsx', "api.put('/attendance/bulk'", "'Attendance saved'"],
  ['mobile/src/screens/teacher/ReportRemarksScreen.tsx', "api.put('/attendance/class-records'", 'Report remarks saved successfully.'],
  ['mobile/src/screens/StudentDetailScreen.tsx', "api.put('/attendance/class-records'", "'Remarks saved successfully.'"],
  ['mobile/src/screens/EssayAnswerReviewScreen.tsx', 'answers/${answer.id}/review', 'await load();'],
  ['mobile/src/screens/teacher/TeacherQuestionReviewScreen.tsx', "'/review',{decision,notes:note}", 'Question approved for use'],
  ['mobile/src/screens/WeeklyEffortsScreen.tsx', "api.post('/weekly-efforts', {", 'setModal(false);\n      fetch();'],
];
for (const [file, call, successMarker] of SCREENS) {
  test(`${file.split('/').pop()} checks server confirmation before any success outcome`, () => {
    const src = read(file);
    const callAt = src.indexOf(call);
    const checkAt = src.indexOf('isServerConfirmedWrite(', callAt);
    const successAt = src.indexOf(successMarker, callAt);
    assert.ok(callAt >= 0, 'write call present');
    assert.ok(checkAt > callAt, 'confirmation check follows the write');
    assert.ok(successAt > checkAt, 'success outcome comes only after the confirmation check');
    assert.ok(src.includes('UNCONFIRMED_WRITE_TITLE'), 'shows the not-yet-confirmed state');
  });
}
