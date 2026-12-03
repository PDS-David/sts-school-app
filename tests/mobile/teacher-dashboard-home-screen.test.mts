import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  getTeacherDashboardClassNames, startTeacherDashboardClassesLoad,
} from '../../mobile/src/utils/teacherDashboardClasses.ts';

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};

test('dashboard class names come from approved API rows and are deduplicated with empty legacy claims', () => {
  const legacyUser = { assigned_class: '', assigned_class_names: [] as string[] };
  const names = getTeacherDashboardClassNames({ classes: [
    { name: 'Primary 4' }, { name: 'Primary 5' }, { name: 'Primary 4' }, { name: '  ' },
  ] });
  assert.deepEqual(legacyUser, { assigned_class: '', assigned_class_names: [] });
  assert.deepEqual(names, ['Primary 4', 'Primary 5']);
  const screen = readFileSync('mobile/src/screens/teacher/TeacherDashboardHomeScreen.tsx', 'utf8');
  assert.match(screen, /startTeacherDashboardClassesLoad/);
  assert.doesNotMatch(screen, /user\?\.(?:assigned_class|assigned_class_names)/);
  assert.doesNotMatch(screen, /scope:\s*['"]attendance['"]/);
});

test('dashboard class failure followed by retry returns approved classes', async () => {
  const first = deferred<{ data: { classes?: Array<{ name?: string }> } }>();
  const second = deferred<{ data: { classes?: Array<{ name?: string }> } }>();
  let attempts = 0;
  let names: string[] = [];
  let error = '';
  const api = { get: async (url: string) => {
    assert.equal(url, '/academic/classes');
    attempts += 1;
    return attempts === 1 ? first.promise : second.promise;
  } };
  const start = () => startTeacherDashboardClassesLoad(api, value => { names = value; error = ''; }, message => { error = message; });
  start();
  first.reject(new Error('offline'));
  await Promise.resolve();
  await Promise.resolve();
  assert.match(error, /Could not load your approved classes/);
  start();
  second.resolve({ data: { classes: [{ name: 'Primary 4' }, { name: 'Primary 5' }] } });
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(names, ['Primary 4', 'Primary 5']);
  assert.equal(error, '');
  assert.equal(attempts, 2);
});

test('a delayed user-A class response is ignored after switching to user B', async () => {
  const userA = deferred<{ data: { classes?: Array<{ name?: string }> } }>();
  const userB = deferred<{ data: { classes?: Array<{ name?: string }> } }>();
  let currentNames: string[] = [];
  let currentError = '';
  let activeUser = 'A';
  const api = { get: (url: string) => url === '/academic/classes'
    ? (activeUser === 'A' ? userA.promise : userB.promise) : Promise.reject(new Error('unexpected endpoint')) };
  const cancelA = startTeacherDashboardClassesLoad(api, names => { currentNames = names; currentError = ''; }, message => { currentError = message; });
  cancelA();
  activeUser = 'B';
  const cancelB = startTeacherDashboardClassesLoad(api, names => { currentNames = names; currentError = ''; }, message => { currentError = message; });
  userB.resolve({ data: { classes: [{ name: 'Secondary 1' }] } });
  await Promise.resolve();
  await Promise.resolve();
  userA.resolve({ data: { classes: [{ name: 'Primary 6' }] } });
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(currentNames, ['Secondary 1']);
  assert.equal(currentError, '');
  cancelB();
});
