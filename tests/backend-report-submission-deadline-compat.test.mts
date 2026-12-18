import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// Source-level contract: report submission, review and download must not depend on the
// reporting-deadline table (migration 0034), so an environment that has not applied it yet
// keeps working with no deadline set.
const route = readFileSync('backend/src/routes/reportSubmissions.ts', 'utf8');

function handler(start: string, end: string): string {
  const from = route.indexOf(start);
  assert.ok(from >= 0, start);
  return route.slice(from, route.indexOf(end, from + start.length));
}

test('deadline table availability is checked with to_regclass, not assumed', () => {
  assert.match(route, /async function deadlinesTableAvailable\(\)/);
  assert.match(route, /to_regclass\('public\.teacher_report_deadlines'\)/);
});

test('teacher and administrator schedule views fall back to no deadline when 0034 is absent', () => {
  const mine = handler("router.get('/mine/schedule'", "router.get('/schedule'");
  assert.match(mine, /hasDeadlines \? 'd\.due_at' : 'NULL::timestamptz AS due_at'/);
  assert.match(mine, /hasDeadlines \? 'LEFT JOIN teacher_report_deadlines/);
  const admin = handler("router.get('/schedule'", "router.put('/schedule'");
  assert.match(admin, /hasDeadlines \? 'd\.due_at' : 'NULL::timestamptz AS due_at'/);
  assert.match(admin, /hasDeadlines \? 'LEFT JOIN teacher_report_deadlines/);
  assert.match(admin, /deadlines_available: hasDeadlines/);
});

test('setting a deadline without 0034 fails clearly (503) and nothing else changes', () => {
  const put = handler("router.put('/schedule'", "router.get('/mine'");
  assert.match(put, /status\(503\)/);
  assert.match(put, /migration \(0034\) has not been applied/);
  assert.ok(put.indexOf('deadlinesTableAvailable()') < put.indexOf('INSERT INTO teacher_report_deadlines'));
});

test('submitting, history, inbox, download and review never touch the deadline table', () => {
  for (const [start, end] of [
    ["router.get('/mine'", "router.post('/'"],
    ["router.post('/'", "router.get('/', requireRole('admin')"],
    ["router.get('/', requireRole('admin')", "router.get('/:id/file'"],
    ["router.get('/:id/file'", "router.patch('/:id/review'"],
  ] as const) {
    assert.doesNotMatch(handler(start, end), /teacher_report_deadlines/, start);
  }
  assert.doesNotMatch(route.slice(route.indexOf("router.patch('/:id/review'")), /teacher_report_deadlines/);
});
