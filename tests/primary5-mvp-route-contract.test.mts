import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const route = readFileSync(new URL('../backend/src/routes/learning.ts', import.meta.url), 'utf8');

test('P5 heading-only PHE rows are excluded from learner subject and topic discovery', () => {
  assert.match(route, /filter\(\(topic: any\) => !isPrimary2MislabelledP6Topic\(topic\) && !isPrimary3UnsubstantiatedTopic\(topic\) && !isPrimary5UnsubstantiatedTopic\(topic\) && !isPrimary6UnsubstantiatedTopic\(topic\)\)/);
  assert.match(route, /rawRows\.filter\(\(row: any\) => !isPrimary2MislabelledP6Topic\(row\) && !isPrimary3UnsubstantiatedTopic\(row\) && !isPrimary5UnsubstantiatedTopic\(row\) && !isPrimary6UnsubstantiatedTopic\(row\)\)/);
});

test('P5 heading-only PHE rows cannot be opened directly or expose assets/progress', () => {
  const guards = route.match(/isPrimary5UnsubstantiatedTopic\(topic\) \|\| isPrimary6UnsubstantiatedTopic\(topic\)/g) ?? [];
  assert.equal(guards.length, 4, 'two list filters plus lesson, progress and completion guards are expected');
  assert.match(route, /isPrimary2MislabelledP6Topic\(visible\[0\]\) \|\| isPrimary3UnsubstantiatedTopic\(visible\[0\]\) \|\| isPrimary5UnsubstantiatedTopic\(visible\[0\]\) \|\| isPrimary6UnsubstantiatedTopic\(visible\[0\]\)/);
});
