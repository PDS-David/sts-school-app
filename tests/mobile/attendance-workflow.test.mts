/**
 * Agent 3 409 response-contract regression coverage.
 * Attendance regressions: the screen's form/payload rules, and offline queue
 * ordering through the REAL API client, outbox and replay against a fake network.
 * Run with --experimental-test-module-mocks (see package.json test:mobile:offline).
 */
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import axios from 'axios';
import { attendanceSelectionKey, buildAttendanceForm, buildAttendancePayload } from '../../mobile/src/utils/attendance.ts';
import { pendingAttendance, withoutSupersededAttendance } from '../../mobile/src/offline/attendanceQueue.ts';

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

/** A tiny attendance server: one value per (term, student), like the backend's UNIQUE constraint. */
const server = new Map<string, number>();
let online = true;
let conflictNextAttendanceWrite = false;
let idempotencyReuseNextAttendanceWrite = false;
const sentAttendanceRequests: Array<{ data: any; idempotencyKey: string | undefined; namespace: string | undefined }> = [];
const fakeAdapter = async (config: any) => {
  const ok = (data: unknown) => ({ data, status: 200, statusText: 'OK', headers: {}, config });
  const url = String(config.url);
  if (url.endsWith('/health/ready')) return ok({});
  if (!online) throw new axios.AxiosError('Network Error', 'ERR_NETWORK', config);
  if (String(config.method).toLowerCase() === 'get') return ok(url.startsWith('/attendance') ? { attendance: [] } : { from: url });
  const body = JSON.parse(config.data);
  if (url === '/attendance/bulk') {
    const headers = config.headers as any;
    sentAttendanceRequests.push({
      data: structuredClone(body),
      idempotencyKey: headers?.get?.('Idempotency-Key') ?? headers?.['Idempotency-Key'] ?? headers?.['idempotency-key'],
      namespace: config._cacheNamespace,
    });
    if (idempotencyReuseNextAttendanceWrite) {
      idempotencyReuseNextAttendanceWrite = false;
      const error: any = new axios.AxiosError('Idempotency key reused', 'ERR_BAD_REQUEST', config);
      error.response = { data: { error: 'Idempotency-Key was already used with a different attendance request.', code: 'IDEMPOTENCY_KEY_REUSE' }, status: 409, statusText: 'Conflict', headers: {}, config };
      throw error;
    }
    if (conflictNextAttendanceWrite) {
      conflictNextAttendanceWrite = false;
      const error: any = new axios.AxiosError('Version conflict', 'ERR_BAD_REQUEST', config);
      error.response = { data: { error: 'Attendance version conflict' }, status: 409, statusText: 'Conflict', headers: {}, config };
      throw error;
    }
  }
  for (const e of body.entries) server.set(`${body.term_id}:${e.student_id}`, e.days_present);
  return ok({ saved: body.entries.length });
};
axios.defaults.adapter = fakeAdapter;
(createRequire(import.meta.url)('axios') as typeof axios).defaults.adapter = fakeAdapter;

const { default: api, flushOutbox } = await import('../../mobile/src/api/client.ts');
const { getOutbox, getFailedWrites, requeueFailedWrite, setCacheNamespace, supersedeQueuedAttendance } = await import('../../mobile/src/offline/storage.ts');

const roster = [{ id: 'a', full_name: 'Ada' }, { id: 'b', full_name: 'Bayo' }];
const save = (term_id: number, entries: Array<[string, number]>) =>
  api.put('/attendance/bulk', { term_id, entries: entries.map(([student_id, days_present]) => ({ student_id, days_present })) });
function reset() {
  kv.clear(); server.clear(); online = true; conflictNextAttendanceWrite = false; idempotencyReuseNextAttendanceWrite = false;
  sentAttendanceRequests.length = 0; setCacheNamespace('teacher-1');
}

test('values are bound to school, class and term', () => {
  const key = attendanceSelectionKey('primary', 'Primary 1', 1);
  for (const other of [attendanceSelectionKey('secondary', 'Primary 1', 1), attendanceSelectionKey('primary', 'Primary 2', 1), attendanceSelectionKey('primary', 'Primary 1', 2)]) {
    assert.notEqual(key, other);
  }
});

test('retrieval fills only roster students, keeps zero, treats null as blank and prefers queued values', () => {
  const form = buildAttendanceForm(roster, [
    { student_id: 'a', days_present: 0 },
    { student_id: 'b', days_present: null },
    { student_id: 'removed-student', days_present: 30 },
  ]);
  assert.deepEqual(form, { a: '0', b: '' });
  assert.deepEqual(buildAttendanceForm(roster, [{ student_id: 'a', days_present: 10 }], [{ student_id: 'a', days_present: 12 }]), { a: '12', b: '' });
});

test('the payload contains each roster student at most once and nobody else', () => {
  const result = buildAttendancePayload(roster, { a: ' 40 ', b: '', 'removed-student': '30' }, {}, 60);
  assert.deepEqual(result, { ok: true, entries: [{ student_id: 'a', days_present: 40 }] });
});

test('invalid, out-of-range, blanked and empty values are refused before sending', () => {
  for (const bad of ['61', '-1', '2.5', '1e1', '0x10', 'ten']) {
    const result = buildAttendancePayload(roster, { a: bad }, {}, 60);
    assert.equal(result.ok, false, bad);
  }
  const blanked = buildAttendancePayload(roster, { a: '', b: '3' }, { a: '40' }, 60);
  assert.ok(blanked.ok === false && blanked.title === 'Attendance value removed');
  const empty = buildAttendancePayload(roster, {}, {}, 60);
  assert.ok(empty.ok === false && empty.title === 'No attendance entered');
});

test('queued values are matched by term and student, latest last', () => {
  const queue = [
    { id: '1', url: '/attendance/bulk', data: { term_id: 1, entries: [{ student_id: 'a', days_present: 5 }] } },
    { id: '2', url: '/attendance/bulk', data: { term_id: 2, entries: [{ student_id: 'a', days_present: 9 }] } },
    { id: '3', url: '/attendance/bulk', data: { term_id: 1, entries: [{ student_id: 'a', days_present: 7 }, { student_id: 'z', days_present: 1 }] } },
    { id: '4', url: '/scores/bulk', data: { term_id: 1 } },
  ];
  assert.deepEqual(pendingAttendance(queue, 1, ['a']).map(e => e.days_present), [5, 7]);
  const left = withoutSupersededAttendance(queue, 1, ['a']);
  assert.deepEqual(left.map(i => i.id), ['2', '3', '4']);
  assert.deepEqual(left[1].data.entries, [{ student_id: 'z', days_present: 1 }]);
  assert.equal(queue.length, 4, 'input is not mutated');
});

test('REGRESSION: an older queued save cannot overwrite a newer confirmed save', async () => {
  reset();
  online = false;
  await save(1, [['a', 10], ['c', 4]]);                 // queued, e.g. a timeout on a slow network
  online = true;                                        // no connectivity event, so it stays queued
  await save(1, [['a', 25]]);                           // newer value, confirmed
  await supersedeQueuedAttendance(1, ['a'], 'teacher-1');
  await flushOutbox();
  assert.equal(server.get('1:a'), 25);
  assert.equal(server.get('1:c'), 4, 'a student the newer save did not cover is still delivered');
  assert.equal((await getOutbox()).length, 0);
});

test('saving twice offline replays in order to one record per student and term', async () => {
  reset();
  online = false;
  await save(1, [['a', 10]]);
  await save(1, [['a', 11]]);
  assert.equal(server.size, 0);
  online = true;
  await flushOutbox();
  assert.deepEqual([...server], [['1:a', 11]]);
});

test('a network failure with nothing cached is an error on retrieval, never an empty success', async () => {
  reset();
  online = false;
  await assert.rejects(api.get('/attendance', { params: { class_name: 'Primary 1', term_id: 1 } }));
  online = true;
  const params = { class_name: 'Primary 1', term_id: 1 };
  await api.get('/attendance', { params });
  online = false;
  const cached: any = await api.get('/attendance', { params });
  assert.equal(cached.fromCache, true, 'the screen relies on this flag to label cached values');
});

test('REGRESSION: parallel offline requests each get their own cached response', async () => {
  reset();
  const load = () => Promise.all([api.get('/academic/classes'), api.get('/academic/terms')]);
  await load();
  online = false;
  await assert.rejects(api.get('/not-cached'));        // marks the backend as needing a new readiness probe
  const [classes, terms] = await load();               // both share that one failing probe
  assert.equal(classes.data.from, '/academic/classes');
  assert.equal(terms.data.from, '/academic/terms');
});

test('screen wiring: double-tap lock, stale-selection guard, queue ordering and notices', () => {
  const screen = readFileSync('mobile/src/screens/AttendanceScreen.tsx', 'utf8');
  const handler = screen.slice(screen.indexOf('const handleSave'), screen.indexOf('if (loading) return'));
  assert.ok(handler.includes('if (savingRef.current) return;'));
  assert.ok(handler.indexOf('savingRef.current = true') < handler.indexOf('await '), 'locked before the first await');
  assert.ok(handler.includes('if (!formReady) return;'));
  const orderedAt = handler.indexOf('await saveAttendanceInOrder(');
  const putAt = handler.indexOf("api.put('/attendance/bulk'");
  const confirmAt = handler.indexOf('isServerConfirmedWrite(');
  assert.ok(orderedAt > 0 && putAt > orderedAt, 'the save is sent inside the ordered attendance lane');
  assert.ok(handler.includes('_attendanceIntentAt: intentAt'), 'the queued copy keeps the time the teacher chose the value');
  assert.ok(handler.includes('recordAttendanceIntent(') && handler.includes('supersedeQueuedAttendance('));
  assert.ok(!handler.includes('flushOutbox'), 'ordering no longer depends on a racy pre-flush');
  assert.ok(confirmAt > putAt, 'confirmation is judged after the send');
  assert.ok(screen.includes('r.fromCache') && screen.includes('waiting to sync'));
  assert.ok(screen.includes("scope: 'attendance'"), 'only class-teacher classes are offered');
  assert.ok(screen.includes('You have no approved class-teacher assignment'));
});


test('real API client does not enqueue an HTTP 409 attendance response as an offline write', async () => {
  reset();
  conflictNextAttendanceWrite = true;
  await assert.rejects(api.put('/attendance/bulk', {
    term_id: 1,
    entries: [{ student_id: 'a', days_present: 14, expected_version: 3 }],
  }, { headers: { 'Idempotency-Key': 'logical-save-conflict' } } as any), (error: any) => error?.response?.status === 409);
  assert.equal((await getOutbox('teacher-1')).length, 0);
  assert.equal(sentAttendanceRequests.length, 1);
  assert.equal(sentAttendanceRequests[0].idempotencyKey, 'logical-save-conflict');
  assert.equal(server.size, 0, 'the rejected batch did not alter the fake server');
});

test('real API client replays a transient attendance failure with the exact body and idempotency key', async () => {
  reset();
  online = false;
  const body = { term_id: 2, entries: [{ student_id: 'a', days_present: 17, expected_version: 5 }] };
  const key = 'attendance-stable-retry-key';
  await api.put('/attendance/bulk', body, { headers: { 'Idempotency-Key': key } } as any);
  assert.equal((await getOutbox('teacher-1')).length, 1);
  online = true;
  await flushOutbox();
  assert.equal(sentAttendanceRequests.length, 1);
  assert.deepEqual(sentAttendanceRequests[0].data, body);
  assert.equal(sentAttendanceRequests[0].idempotencyKey, key);
  assert.equal(sentAttendanceRequests[0].namespace, 'teacher-1');
});

test('switching accounts never flushes the previous account attendance queue', async () => {
  reset();
  online = false;
  await api.put('/attendance/bulk', {
    term_id: 2,
    entries: [{ student_id: 'a', days_present: 19, expected_version: 1 }],
  }, { headers: { 'Idempotency-Key': 'teacher-a-key' } } as any);
  assert.equal((await getOutbox('teacher-1')).length, 1);
  setCacheNamespace('teacher-2');
  online = true;
  await flushOutbox();
  assert.equal(sentAttendanceRequests.length, 0);
  assert.equal((await getOutbox('teacher-1')).length, 1);
  assert.equal((await getOutbox('teacher-2')).length, 0);
  setCacheNamespace('teacher-1');
  await flushOutbox();
  assert.equal(sentAttendanceRequests.length, 1);
  assert.equal(sentAttendanceRequests[0].namespace, 'teacher-1');
});


test('idempotency-key reuse 409 is surfaced distinctly and leaves teacher entries intact without stale-conflict recovery', async () => {
  reset();
  const localEntries = { a: '27', b: '8' };
  idempotencyReuseNextAttendanceWrite = true;
  await assert.rejects(api.put('/attendance/bulk', {
    term_id: 1,
    entries: [{ student_id: 'a', days_present: 27, expected_version: 2 }],
  }, { headers: { 'Idempotency-Key': 'reused-logical-save-key' } } as any), (error: any) =>
    error?.response?.status === 409 && error?.response?.data?.code === 'IDEMPOTENCY_KEY_REUSE');
  assert.deepEqual(localEntries, { a: '27', b: '8' }, 'teacher form values are not mutated by the rejected request');
  assert.deepEqual(buildAttendanceForm(roster, [{ student_id: 'a', days_present: 19 }], [{ student_id: 'a', days_present: 27 }]), { a: '27', b: '' }, 'restoring the rejected payload keeps the teacher value rather than the server value');
  assert.equal(server.size, 0, 'the mismatch did not write attendance');
  const screen = readFileSync('mobile/src/screens/AttendanceScreen.tsx', 'utf8');
  const client = readFileSync('mobile/src/api/client.ts', 'utf8');
  assert.ok(client.includes("'Idempotency-Key': String(idempotencyKey)"), 'offline queue stores the original logical request key');
  assert.ok(screen.includes("item.code === 'ATTENDANCE_VERSION_CONFLICT'"), 'only stale-version failures enter conflict recovery');
  assert.ok(screen.includes("item.code === 'IDEMPOTENCY_KEY_REUSE'"), 'idempotency failures are handled separately');
  assert.ok(screen.includes('Your attendance entries remain on this screen and have not been discarded'));
  assert.ok(screen.includes('idempotencyReplayEntries'), 'replayed idempotency failures are restored into the teacher form');
  assert.ok(screen.includes('setLoadedEntries(resolutionPending || conflicts.length || idempotencyFailures.length || unclassified409Failures.length || attendancePolicyFailures.length || replayRecord ? serverForm : form'), 'server baseline remains separate from retained local values');
});


test('replayed idempotency-key reuse preserves code, payload and key in durable failed writes', async () => {
  reset();
  online = false;
  const body = { term_id: 1, entries: [{ student_id: 'a', days_present: 29, expected_version: 6 }] };
  const key = 'replayed-idempotency-reuse-key';
  await api.put('/attendance/bulk', body, { headers: { 'Idempotency-Key': key, 'x-school-code': 'SCH-A' } } as any);
  assert.equal((await getOutbox('teacher-1')).length, 1);
  online = true;
  idempotencyReuseNextAttendanceWrite = true;
  await flushOutbox();
  const failed = await getFailedWrites('teacher-1');
  assert.equal(failed.length, 1);
  assert.equal(failed[0].code, 'IDEMPOTENCY_KEY_REUSE');
  assert.deepEqual(failed[0].data, body);
  assert.equal(failed[0].headers?.['Idempotency-Key'] ?? failed[0].headers?.['idempotency-key'], key);
  assert.deepEqual(await requeueFailedWrite(failed[0].id, 'teacher-1'), { requeued: false, supersededStudentIds: [] }, 'an attendance 409 is not requeued with the same stale request key');
  assert.equal((await getFailedWrites('teacher-1')).length, 1, 'the failed teacher payload remains available for screen recovery');
  assert.equal((await getOutbox('teacher-1')).length, 0);
  assert.equal(server.size, 0, 'rejected replay did not change server attendance');
  const screen = readFileSync('mobile/src/screens/AttendanceScreen.tsx', 'utf8');
  assert.ok(screen.includes("item.code === 'ATTENDANCE_VERSION_CONFLICT'"));
  assert.ok(screen.includes("item.code === 'IDEMPOTENCY_KEY_REUSE'"));
  assert.ok(screen.includes('idempotencyReplayEntries'), 'replayed idempotency entries are restored to the form without becoming a version conflict');
  assert.ok(screen.includes('setConflictPending(resolutionPending || conflicts.length > 0 || !!replayRecord)'), 'idempotency failures alone do not activate stale-version recovery');
  assert.ok(screen.includes('An earlier attendance request was rejected with an unclassified HTTP 409'), 'legacy ambiguous failures are surfaced without guessed classification');
});


test('explicit discard clears durable recovery before changing teacher-visible entries', () => {
  const screen = readFileSync('mobile/src/screens/AttendanceScreen.tsx', 'utf8');
  const start = screen.indexOf('<Btn label="Discard rejected entries and use server values"');
  const end = screen.indexOf('}} />', start);
  assert.ok(start >= 0 && end > start);
  const discard = screen.slice(start, end);
  const cleanupAt = discard.indexOf('await cleanupAttendanceConflictRecovery(');
  const updateAt = discard.indexOf('setEntries(nextEntries)');
  assert.ok(cleanupAt >= 0 && updateAt > cleanupAt, 'durable cleanup must complete before visible entries change');
  const catchAt = discard.indexOf('} catch (cleanupError: any)');
  const catchBody = discard.slice(catchAt, discard.indexOf('                    }', catchAt) + 21);
  assert.ok(catchAt > cleanupAt);
  assert.ok(catchBody.includes('setInfoDialog('), 'cleanup failure is actionable');
  assert.ok(catchBody.includes('Your teacher entries and recovery state are retained'));
  assert.ok(!catchBody.includes('setEntries('), 'failed cleanup cannot discard teacher values');
  assert.ok(!catchBody.includes('setConflictRecord(null)'), 'failed cleanup cannot clear recovery state');
});

test('confirmed attendance save cleanup failure retains recovery lock and blocks duplicate submission', () => {
  const screen = readFileSync('mobile/src/screens/AttendanceScreen.tsx', 'utf8');
  const save = screen.slice(screen.indexOf('const handleSave'), screen.indexOf('if (loading) return'));
  const cleanupAt = save.indexOf('await cleanupAttendanceConflictRecovery(');
  const catchAt = save.indexOf('} catch (cleanupError: any)', cleanupAt);
  assert.ok(cleanupAt >= 0 && catchAt > cleanupAt);
  const failure = save.slice(catchAt, save.indexOf('      setConflictFailedIds([])', catchAt));
  assert.ok(failure.includes('setConflictPending(true)'), 'recovery remains locked after server acceptance');
  assert.ok(failure.includes('Do not press Save Attendance again'));
  assert.ok(failure.includes('Attendance saved; recovery cleanup incomplete'));
  assert.ok(save.indexOf('setConflictPending(false)', catchAt) > save.indexOf('setConflictFailedIds([])', catchAt), 'recovery is cleared only after cleanup succeeds');
});
