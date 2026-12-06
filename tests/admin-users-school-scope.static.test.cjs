const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const screen = fs.readFileSync('mobile/src/screens/AdminUsersScreen.tsx', 'utf8');

test('Users screen only loads class/subject options for the selected school', () => {
  assert.match(screen, /useAdminSchool\(\)/);
  assert.match(screen, /selectedSchoolCode \? schools\.filter\(s => s\.code === selectedSchoolCode\) : schools/);
  assert.match(screen, /lookupSchools\.map\(async \(s\)/);
  assert.doesNotMatch(screen, /await Promise\.all\(schools\.map\(/);
  assert.match(screen, /\[schools, lookupRetry, selectedSchoolCode\]/);
});

test('New users default to the selected school and the School field is locked to it', () => {
  assert.match(screen, /school_code: selectedSchoolCode \?\? ''/);
  assert.match(screen, /\{selectedSchoolCode \? \(\s*<View style=\{styles\.pickerWrap\}>\s*<Text style=\{styles\.userMeta\}>/);
});
