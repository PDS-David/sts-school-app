import test from 'node:test';
import assert from 'node:assert/strict';
import { termPinAllowsTopic } from '../backend/src/utils/termPinAccess.ts';

test('term-specific topics still require their matching redeemed PIN', () => {
  const redeemed = new Set(['1st Term']);
  assert.equal(termPinAllowsTopic('1st Term', redeemed, true), true);
  assert.equal(termPinAllowsTopic('2nd Term', redeemed, true), false);
});

test('term-unassigned NERDC topics require a valid redeemed term PIN when enforcement is enabled', () => {
  assert.equal(termPinAllowsTopic(null, new Set(), true, '2nd Term'), false);
  assert.equal(termPinAllowsTopic(null, new Set(['2nd Term']), true, '2nd Term'), true);
  assert.equal(termPinAllowsTopic(undefined, new Set(['1st Term']), true, '2nd Term'), false);
  assert.equal(termPinAllowsTopic('', new Set(['3rd Term']), true, '3rd Term'), true);
  assert.equal(termPinAllowsTopic(null, new Set(['1st Term']), true, null), false);
});

test('free-launch mode retains the existing non-PIN access behaviour', () => {
  assert.equal(termPinAllowsTopic(null, new Set(), false), true);
  assert.equal(termPinAllowsTopic('2nd Term', new Set(), false), true);
});
