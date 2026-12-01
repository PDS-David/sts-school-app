import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PENDING_APPROVAL_MESSAGE as backend } from '../../backend/src/utils/authMessages.js';
import { PENDING_APPROVAL_MESSAGE as mobile } from '../../mobile/src/constants/authMessages.ts';

const EXACT = 'Please see or call the E.O. for your approval';

test('mobile and backend pending-approval wording is the exact required text', () => {
  assert.equal(mobile, EXACT);
  assert.equal(backend, EXACT);
});

test('pending screens render the shared constant, not reworded copy', () => {
  for (const f of ['PendingApprovalScreen', 'SelfRegisterScreen']) {
    const src = readFileSync(new URL(`../../mobile/src/screens/${f}.tsx`, import.meta.url), 'utf8');
    assert.match(src, /PENDING_APPROVAL_MESSAGE/, f);
    assert.doesNotMatch(src, /school admin\s+(still )?(needs|must)/i, f);
    assert.doesNotMatch(src, /waiting on admin approval/i, f);
  }
});
