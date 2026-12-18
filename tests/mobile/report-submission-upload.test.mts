import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const teacher = readFileSync('mobile/src/screens/teacher/TeacherReportSubmissionScreen.tsx', 'utf8');
const inbox = readFileSync('mobile/src/screens/admin/ReportSubmissionInboxScreen.tsx', 'utf8');
const client = readFileSync('mobile/src/api/client.ts', 'utf8');

test('PDF upload uses its own generous timeout instead of the shared 15 s API timeout', () => {
  assert.match(teacher, /const UPLOAD_TIMEOUT_MS = 180000;/);
  assert.match(teacher, /api\.post\('\/report-submissions', form, \{ timeout: UPLOAD_TIMEOUT_MS \}\)/);
  assert.match(client, /axios\.create\(\{ baseURL: BASE_URL, timeout: 15000 \}\)/, 'the shared default is unchanged');
});

test('the teacher is told "received" only after the server confirms a saved submission', () => {
  const confirm = teacher.indexOf("if (!data?.submission?.id) throw new Error('The server did not confirm that your report was saved");
  const notice = teacher.indexOf("The administrator has received your report file.");
  assert.ok(confirm > 0 && notice > confirm, 'confirmation check comes before the success notice');
});

test('report submissions are never queued offline or reported as successful without the server', () => {
  assert.match(client, /url\.startsWith\('\/report-submissions'\)/);
});

test('administrator web download of a stored PDF has a longer timeout too', () => {
  assert.match(inbox, /responseType: 'blob',\\s*timeout: 120000/);
});
