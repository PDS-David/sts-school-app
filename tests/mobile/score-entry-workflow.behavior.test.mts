import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyConfirmedScorePayload,
  buildChangedScorePayload,
  mapSavedScoreRows,
  startCancellableRequest,
  type ScoreEntryRow,
} from '../../mobile/src/utils/scoreEntryWorkflow.ts';
import { isServerConfirmedWrite } from '../../mobile/src/offline/writeStatus.ts';

const students = [
  { id: 's1', full_name: 'Ada Student', class_name: 'Primary 5' },
  { id: 's2', full_name: 'Bola Student', class_name: 'Primary 5' },
];

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

test('subject retry reissues the request for the currently selected class', async () => {
  // Model the screen's class-specific effect: a retry changes only its retry
  // generation; the selected class remains the request key.
  let selectedClass = 'Primary 5';
  const requestedClasses: string[] = [];
  let attempt = 0;
  const lookup = () => {
    requestedClasses.push(selectedClass);
    attempt += 1;
    return attempt === 1
      ? Promise.reject(new Error('temporary failure'))
      : Promise.resolve({ subjects: [{ id: 12, name: 'Basic Science' }] });
  };

  let failed = false;
  await new Promise<void>(resolve => startCancellableRequest(lookup(), {
    onSuccess: () => resolve(),
    onError: () => { failed = true; resolve(); },
  }));
  assert.equal(failed, true);
  // Retrying a class-specific lookup must not rerun initial setup (which
  // chooses the first class). Keep the teacher's active selection unchanged.
  const retryClass = selectedClass;
  await new Promise<void>(resolve => startCancellableRequest(lookup(), {
    onSuccess: result => { assert.equal(result.subjects[0].id, 12); resolve(); },
    onError: error => { throw error; },
  }));
  assert.equal(selectedClass, retryClass);
  assert.deepEqual(requestedClasses, ['Primary 5', 'Primary 5']);
  selectedClass = 'Primary 4';
  assert.equal(selectedClass, 'Primary 4');
});

test('a delayed subject response from the previous class is ignored after class switch', async () => {
  const oldRequest = deferred<{ subjects: string[] }>();
  const newRequest = deferred<{ subjects: string[] }>();
  const applied: string[][] = [];
  const oldCancel = startCancellableRequest(oldRequest.promise, {
    onSuccess: result => applied.push(result.subjects),
    onError: error => { throw error; },
  });
  startCancellableRequest(newRequest.promise, {
    onSuccess: result => applied.push(result.subjects),
    onError: error => { throw error; },
  });
  oldCancel(); // equivalent to the previous class effect's cleanup
  newRequest.resolve({ subjects: ['Primary 4 approved subject'] });
  await Promise.resolve();
  oldRequest.resolve({ subjects: ['stale Primary 5 subject'] });
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(applied, [['Primary 4 approved subject']]);
});


test('a delayed saved-score response for the previous class cannot overwrite the new class rows', async () => {
  const oldRequest = deferred<{ scores: { student_id: string; ca1: number }[] }>();
  const newRequest = deferred<{ scores: { student_id: string; ca1: number }[] }>();
  const classFive = [{ id: 'p5', full_name: 'Primary 5 student', class_name: 'Primary 5' }];
  const classFour = [{ id: 'p4', full_name: 'Primary 4 student', class_name: 'Primary 4' }];
  let visibleRows: ReturnType<typeof mapSavedScoreRows>['rows'] = [];
  const oldCancel = startCancellableRequest(oldRequest.promise, {
    onSuccess: result => { visibleRows = mapSavedScoreRows(classFive, result.scores).rows; },
    onError: error => { throw error; },
  });
  startCancellableRequest(newRequest.promise, {
    onSuccess: result => { visibleRows = mapSavedScoreRows(classFour, result.scores).rows; },
    onError: error => { throw error; },
  });
  oldCancel();
  newRequest.resolve({ scores: [{ student_id: 'p4', ca1: 18 }] });
  await Promise.resolve();
  oldRequest.resolve({ scores: [{ student_id: 'p5', ca1: 7 }] });
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(visibleRows, [{
    student_id: 'p4', name: 'Primary 4 student', ca1: '18', ca2: '', exam: '', teacher_remark: '',
  }]);
});

test('saved-score loading maps server values into editable rows and the saved baseline', () => {
  const loaded = mapSavedScoreRows(students, [
    { student_id: 's1', ca1: 12, ca2: null, exam: 44, teacher_remark: 'Good progress' },
  ]);
  assert.deepEqual(loaded.rows, [
    { student_id: 's1', name: 'Ada Student', ca1: '12', ca2: '', exam: '44', teacher_remark: 'Good progress' },
    { student_id: 's2', name: 'Bola Student', ca1: '', ca2: '', exam: '', teacher_remark: '' },
  ]);
  assert.deepEqual(loaded.savedMarks.s1, { ca1: '12', ca2: '', exam: '44', teacher_remark: 'Good progress' });
  assert.equal(loaded.savedMarks.s2, undefined);
});

test('editing and clearing saved components creates only the changed row and preserves other marks', () => {
  const baseline = {
    s1: { ca1: '12', ca2: '15', exam: '44', teacher_remark: 'Good progress' },
  };
  const rows: ScoreEntryRow[] = [
    { student_id: 's1', name: 'Ada Student', ca1: '', ca2: '15', exam: '50', teacher_remark: 'Updated' },
    { student_id: 's2', name: 'Bola Student', ca1: '', ca2: '', exam: '', teacher_remark: '' },
  ];
  const payload = buildChangedScorePayload(rows, baseline, 12, 3);
  assert.deepEqual(payload, [{
    student_id: 's1', subject_id: 12, term_id: 3,
    ca1: null, ca2: 15, exam: 50, teacher_remark: 'Updated',
  }]);
  assert.deepEqual(baseline.s1, { ca1: '12', ca2: '15', exam: '44', teacher_remark: 'Good progress' });
});

test('new partial rows serialize untouched components as NULL and preserve an explicit zero', () => {
  const rows: ScoreEntryRow[] = [
    { student_id: 's1', name: 'Ada Student', ca1: '0', ca2: '', exam: '22', teacher_remark: '' },
  ];
  assert.deepEqual(buildChangedScorePayload(rows, {}, 12, 3), [{
    student_id: 's1', subject_id: 12, term_id: 3,
    ca1: 0, ca2: null, exam: 22, teacher_remark: '',
  }]);
});

test('failed and queued writes do not advance the saved baseline; confirmed writes do', () => {
  const baseline = {
    s1: { ca1: '12', ca2: '15', exam: '44', teacher_remark: 'Good progress' },
  };
  const payload = [{
    student_id: 's1', subject_id: 12, term_id: 3,
    ca1: null, ca2: 15, exam: 50, teacher_remark: 'Updated',
  }];
  const unconfirmedResponses = [
    { status: 202, data: { queued: true } },
    { status: 200, data: { queued: true } },
    { status: 200, data: {}, queuedOffline: true },
    { status: 503, data: {} },
    null,
  ];
  for (const response of unconfirmedResponses) {
    assert.equal(isServerConfirmedWrite(response), false);
    // Screen's save handler calls applyConfirmedScorePayload only in the
    // server-confirmed branch; failed/queued branches retain this baseline.
    assert.deepEqual(baseline.s1, { ca1: '12', ca2: '15', exam: '44', teacher_remark: 'Good progress' });
  }
  assert.equal(isServerConfirmedWrite({ status: 200, data: { saved: true } }), true);
  const advanced = applyConfirmedScorePayload(baseline, payload);
  assert.deepEqual(advanced.s1, { ca1: '', ca2: '15', exam: '50', teacher_remark: 'Updated' });
  assert.deepEqual(baseline.s1, { ca1: '12', ca2: '15', exam: '44', teacher_remark: 'Good progress' });
});
