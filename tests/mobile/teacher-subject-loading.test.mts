import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { startTeacherSubjectsLoad } from '../../mobile/src/utils/teacherSubjectLoading.ts';

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};

test('subject failure retries only the subject endpoint and clears the error after success', async () => {
  const calls: string[] = [];
  let error = '';
  let subjects: any[] = [];
  const first = deferred<{ data: { subjects?: any[] } }>();
  const second = deferred<{ data: { subjects?: any[] } }>();
  const api = { get: async (url: string) => {
    calls.push(url);
    return calls.filter(path => path === '/academic/subjects').length === 1 ? first.promise : second.promise;
  } };
  const start = () => startTeacherSubjectsLoad(api, 'Primary 4', value => { subjects = value; error = ''; }, message => { error = message; });
  start();
  first.reject(new Error('offline'));
  await Promise.resolve();
  await Promise.resolve();
  assert.match(error, /Could not load the subjects/);
  start();
  second.resolve({ data: { subjects: [{ id: 8, name: 'Mathematics' }] } });
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(subjects.map(item => item.name), ['Mathematics']);
  assert.equal(error, '');
  assert.deepEqual(calls, ['/academic/subjects', '/academic/subjects']);
  const screen = readFileSync('mobile/src/screens/teacher/SubjectRemarksScreen.tsx', 'utf8');
  assert.match(screen, /\[selClass, subjectRetry\]/);
  assert.match(screen, /\[retry\]/);
  assert.match(screen, /Retry subjects/);
  assert.match(screen, /setSelTerm\(cur\?\.id \?\? ''\)/);
});

test('a late response from a previous class cannot replace current subjects or error', async () => {
  const oldRequest = deferred<{ data: { subjects?: any[] } }>();
  const currentRequest = deferred<{ data: { subjects?: any[] } }>();
  let subjects: any[] = [];
  let error = '';
  const api = { get: (url: string, config?: { params?: Record<string, string> }) =>
    config?.params?.class_name === 'Primary 4' ? oldRequest.promise : currentRequest.promise };
  const cancelOld = startTeacherSubjectsLoad(api, 'Primary 4', value => { subjects = value; error = ''; }, message => { error = message; });
  const cancelCurrent = startTeacherSubjectsLoad(api, 'Primary 5', value => { subjects = value; error = ''; }, message => { error = message; });
  cancelOld();
  currentRequest.resolve({ data: { subjects: [{ id: 5, name: 'English' }] } });
  await Promise.resolve();
  await Promise.resolve();
  oldRequest.reject(new Error('old class failed'));
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(subjects.map(item => item.name), ['English']);
  assert.equal(error, '');
  cancelCurrent();
});
