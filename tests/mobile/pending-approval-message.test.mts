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
  for (const f of ['PendingApprovalScreen', 'SelfRegisterScreen', 'StudentSelfClaimScreen']) {
    const src = readFileSync(new URL(`../../mobile/src/screens/${f}.tsx`, import.meta.url), 'utf8');
    assert.match(src, /PENDING_APPROVAL_MESSAGE/, f);
    assert.doesNotMatch(src, /school admin\s+(still )?(needs|must)/i, f);
    assert.doesNotMatch(src, /waiting on admin approval/i, f);
  }
});

test('student self-claim success screen shows the pending message only when the server says approval is required (DEF-004b)', () => {
  const src = readFileSync(new URL('../../mobile/src/screens/StudentSelfClaimScreen.tsx', import.meta.url), 'utf8');
  assert.match(src, /approvalRequired: data\.approval_required === true/);
  assert.match(src, /done\.approvalRequired \? <Text[^>]*>\{PENDING_APPROVAL_MESSAGE\}<\/Text> : null/);
});
