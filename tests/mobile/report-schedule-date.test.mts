import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const screen = readFileSync('mobile/src/screens/admin/AdminReportScheduleScreen.tsx', 'utf8');
const route = readFileSync('backend/src/routes/reportSubmissions.ts', 'utf8');

test('deadline input accepts a normal ISO calendar date', () => {
  const pattern = screen.match(/if \(dueDate && !(\/.*?\/)\.test\(dueDate\)\)/)?.[1];
  assert.ok(pattern);
  const regex = new RegExp(pattern.slice(1, -1));
  assert.equal(regex.test('2026-12-18'), true);
  assert.equal(regex.test('18-12-2026'), false);
});

test('server rejects dates that JavaScript rolls into another month', () => {
  assert.match(route, /toISOString\(\)\.slice\(0, 10\) !== body\.due_at/);
});
