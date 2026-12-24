import test from 'node:test';
import assert from 'node:assert/strict';
import { termPinAllowsTopic } from '../backend/src/utils/termPinAccess.ts';

test('term-specific topics still require their matching redeemed PIN', () => {
  const redeemed = new Set(['1st Term']);
  assert.equal(termPinAllowsTopic('1st Term', redeemed, true), true);
  assert.equal(termPinAllowsTopic('2nd Term', redeemed, true), false);
});

test('term-unassigned NERDC topics require a valid redeemed term PIN when enforcement is enabled', () => {
  assert.equal(termPinAllowsTopic(null, new Set(), true), false);
  assert.equal(termPinAllowsTopic(undefined, new Set(['2nd Term']), true), true);
  assert.equal(termPinAllowsTopic('', new Set(['3rd Term']), true), true);
});

test('free-launch mode retains the existing non-PIN access behaviour', () => {
  assert.equal(termPinAllowsTopic(null, new Set(), false), true);
  assert.equal(termPinAllowsTopic('2nd Term', new Set(), false), true);
});
