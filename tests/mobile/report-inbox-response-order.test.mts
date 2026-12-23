import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const inbox = readFileSync('mobile/src/screens/admin/ReportSubmissionInboxScreen.tsx', 'utf8');

test('inbox invalidates outstanding requests on school or filter change and unmount', () => {
  assert.match(inbox, /const version = \+\+loadVersion\.current/);
  assert.match(inbox, /return \(\) => \{ \+\+loadVersion\.current; \}/);
  assert.match(inbox, /\}, \[selectedSchoolCode, statusFilter\]\)/);
});

test('stale inbox responses cannot replace results or errors', () => {
  assert.match(inbox, /if \(version !== loadVersion\.current\) return;\s*setSubmissions/);
  assert.match(inbox, /if \(version !== loadVersion\.current\) return;\s*setError/);
  assert.match(inbox, /if \(version === loadVersion\.current\) \{\s*setRefreshing\(false\);\s*setLoading\(false\);/);
});
