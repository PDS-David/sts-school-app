import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  JSS2_SECONDARY_SUBJECTS,
  extendSecondarySubjectCatalogue,
  resolveJss2LegacySubjectAlias,
} from '../backend/src/db/jss2SubjectCatalogue.js';
import { resolveJss2SubjectName } from '../backend/src/db/jss2CurriculumResolutions.js';

const normalize = (value: string) => value.toLocaleLowerCase('en').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');

test('JSS 2 legacy curriculum exposes all 14 source subjects', () => {
  assert.equal(JSS2_SECONDARY_SUBJECTS.length, 14);
  assert.deepEqual([...JSS2_SECONDARY_SUBJECTS].sort(), [
    'Agricultural Science', 'Basic Science', 'Basic Technology', 'Business Studies',
    'Civic Education', 'Computer Studies', 'Cultural & Creative Arts', 'English Language',
    'French', 'Home Economics', 'Mathematics', 'Physical & Health Education',
    'Social Studies', 'Yoruba',
  ].sort());
});

test('secondary catalogue adds only missing JSS 2 subjects and prevents alias duplicates', () => {
  const existing = [
    'Agricultural Science', 'Business Studies', 'Civic Education', 'Computer Studies',
    'English Language', 'French', 'Mathematics', 'Physical & Health Education', 'Yoruba',
    'Cultural and Creative Arts',
  ];
  const result = extendSecondarySubjectCatalogue(existing);
  const keys = result.map(normalize);
  assert.equal(new Set(keys).size, keys.length);
  for (const subject of JSS2_SECONDARY_SUBJECTS) {
    assert.ok(keys.includes(normalize(subject)), 'missing ' + subject);
  }
  assert.equal(result.filter(name => normalize(name) === normalize('Cultural & Creative Arts')).length, 1);
  assert.equal(result.filter(name => normalize(name) === normalize('Business Studies')).length, 1);
});

test('legacy JSS 2 aliases resolve to one canonical subject', () => {
  assert.equal(resolveJss2LegacySubjectAlias('Fine Art'), 'Cultural & Creative Arts');
  assert.equal(resolveJss2LegacySubjectAlias('CCA'), 'Cultural & Creative Arts');
  assert.equal(resolveJss2LegacySubjectAlias('ICT'), 'Computer Studies');
  assert.equal(resolveJss2LegacySubjectAlias('PHE'), 'Physical & Health Education');
});

test('revised NERDC subject labels are not forced into legacy aliases', () => {
  assert.equal(resolveJss2LegacySubjectAlias('English Studies'), null);
  assert.equal(resolveJss2LegacySubjectAlias('Nigerian History'), null);
  assert.equal(resolveJss2LegacySubjectAlias('Intermediate Science'), null);
  assert.equal(resolveJss2LegacySubjectAlias('Digital Technologies'), null);
  assert.equal(resolveJss2LegacySubjectAlias('Social and Citizenship Studies'), null);
});

test('JSS 2 Fine Art source resolves to the canonical CCA subject', () => {
  assert.deepEqual(
    resolveJss2SubjectName('JS 2 FINE ART.docx', '2nd Term', { name: 'Fine Art', fallback: true }),
    { name: 'Cultural & Creative Arts', fallback: false },
  );
  assert.deepEqual(
    resolveJss2SubjectName('FINE ART.docx', '3rd Term', { name: 'Fine Art', fallback: true }),
    { name: 'Cultural & Creative Arts', fallback: false },
  );
});
