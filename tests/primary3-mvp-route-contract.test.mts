import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const route = readFileSync(new URL('../backend/src/routes/learning.ts', import.meta.url), 'utf8');

test('P3 unsubstantiated source row is filtered from subjects and topic lists', () => {
  assert.match(route, /filter\(\(topic: any\) => !isPrimary2MislabelledP6Topic\(topic\) && !isPrimary3UnsubstantiatedTopic\(topic\) && !isPrimary5UnsubstantiatedTopic\(topic\) && !isPrimary6UnsubstantiatedTopic\(topic\)\)/);
  assert.match(route, /rawRows\.filter\(\(row: any\) => !isPrimary2MislabelledP6Topic\(row\) && !isPrimary3UnsubstantiatedTopic\(row\) && !isPrimary5UnsubstantiatedTopic\(row\) && !isPrimary6UnsubstantiatedTopic\(row\)\)/);
});

test('P3 unsubstantiated source row cannot be opened directly or expose assets/progress', () => {
    const directGuards = route.match(/isPrimary2MislabelledP6Topic\(topic\) \|\| isPrimary3UnsubstantiatedTopic\(topic\) \|\| isPrimary5UnsubstantiatedTopic\(topic\) \|\| isPrimary6UnsubstantiatedTopic\(topic\)/g) ?? [];
  assert.equal(directGuards.length, 3, 'lesson, progress and compatibility completion endpoints must all fail closed');
    assert.match(route, /isPrimary2MislabelledP6Topic\(visible\[0\]\) \|\| isPrimary3UnsubstantiatedTopic\(visible\[0\]\) \|\| isPrimary5UnsubstantiatedTopic\(visible\[0\]\) \|\| isPrimary6UnsubstantiatedTopic\(visible\[0\]\)/);
});

test('P3 Revision lessons use same-class, same-subject and same-term sibling grounding', () => {
  assert.match(route, /isPrimary2SiblingGroundedTopic\(topic\) \|\| isPrimary3SiblingGroundedTopic\(topic\)/);
  assert.match(route, /\$\{student\.class_name\} \$\{topic\.subject_name\} \$\{topic\.term_label\}/);
});
