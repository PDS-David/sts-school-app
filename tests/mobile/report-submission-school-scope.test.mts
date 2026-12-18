import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const inbox = readFileSync('mobile/src/screens/admin/ReportSubmissionInboxScreen.tsx', 'utf8');
const teacher = readFileSync('mobile/src/screens/teacher/TeacherReportSubmissionScreen.tsx', 'utf8');

test('web PDF download carries the administrator selected school', () => {
  const start = inbox.indexOf("if (Platform.OS === 'web')");
  const end = inbox.indexOf('const objectUrl', start);
  assert.ok(start >= 0 && end > start);
  const webDownload = inbox.slice(start, end);
  assert.match(webDownload, /params:\s*\{\s*school_code:\s*selectedSchoolCode\s*\}/);
  assert.match(webDownload, /headers:\s*\{\s*'x-school-code':\s*selectedSchoolCode\s*\?\?\s*''\s*\}/);
});

test('native PDF download carries the administrator selected school', () => {
  assert.match(inbox, /\/file\?school_code=' \+ encodeURIComponent\(selectedSchoolCode \?\? ''\)/);
  assert.match(inbox, /'x-school-code': selectedSchoolCode \?\? ''/);
});

test('administrator can refresh the inbox after a teacher submits a report', () => {
  assert.match(inbox, /label={refreshing \? 'Refreshing inbox…' : 'Refresh inbox'}/);
  assert.match(inbox, /onPress=\{\(\) => \{ void load\(true\); \}\}/);
});

test('teacher can refresh the server submission history to see administrator review decisions', () => {
  assert.match(teacher, /label={refreshingHistory \? 'Refreshing…' : 'Refresh status'}/);
  assert.match(teacher, /api\.get\('\/report-submissions\/mine'\)/);
});
