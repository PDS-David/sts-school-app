import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inferSubjectName } from './ingestTopics.js';

test('Agricultural Science is not misclassified as Cultural & Creative Arts', () => {
  assert.deepEqual(inferSubjectName('AGRICULTURAL SCIENCE'), {
    name: 'Agricultural Science',
    fallback: false,
  });
  assert.deepEqual(inferSubjectName('2ND TERM S2 AGRICULTURAL SCIENCE.doc'), {
    name: 'Agricultural Science',
    fallback: false,
  });
});

test('Cultural & Creative Arts and CCA still resolve correctly', () => {
  assert.deepEqual(inferSubjectName('Cultural & Creative Arts'), {
    name: 'Cultural & Creative Arts',
    fallback: false,
  });
  assert.deepEqual(inferSubjectName('CCA'), {
    name: 'Cultural & Creative Arts',
    fallback: false,
  });
});
