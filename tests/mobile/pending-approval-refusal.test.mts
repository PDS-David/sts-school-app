import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isPendingApprovalResponse } from '../../mobile/src/api/authPhase.ts';
import { onPendingApproval, emitPendingApproval } from '../../mobile/src/api/authEvents.ts';

const src = (p: string) => readFileSync(new URL(`../../mobile/src/api/${p}`, import.meta.url), 'utf8');

test('recognises only the 403 PENDING_APPROVAL refusal', () => {
  assert.equal(isPendingApprovalResponse(403, { code: 'PENDING_APPROVAL', error: 'x' }), true);
  assert.equal(isPendingApprovalResponse(403, { code: 'PIN_SETUP_REQUIRED' }), false);
  assert.equal(isPendingApprovalResponse(401, { code: 'PENDING_APPROVAL' }), false);
  assert.equal(isPendingApprovalResponse(403, undefined), false);
  assert.equal(isPendingApprovalResponse(undefined, null), false);
});

test('pending event reaches subscribers and unsubscribes cleanly', () => {
  let n = 0;
  const off = onPendingApproval(() => { n += 1; });
  emitPendingApproval();
  off();
  emitPendingApproval();
  assert.equal(n, 1);
});

test('client emits the event and AuthContext switches to the pending screen', () => {
  assert.match(src('client.ts'), /isPendingApprovalResponse\(error\.response\?\.status[\s\S]{0,80}emitPendingApproval\(\)/);
  const ctx = src('AuthContext.tsx');
  assert.match(ctx, /onPendingApproval\(\(\) => \{[\s\S]{0,400}pending_admin_review: true/);
});
