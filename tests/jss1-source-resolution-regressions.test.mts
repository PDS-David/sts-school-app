import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyJss1SourceTextResolution,
  resolveJss1ParsedTopic,
  resolveJss1SubjectName,
} from '../backend/src/db/jss1CurriculumResolutions.ts';

test('JSS1 English Studies First Term starts at the lesson body, not the 11-row scheme', () => {
  const scheme = Array.from({ length: 11 }, (_, i) => `WEEK ${i + 1}\\nScheme row ${i + 1}`).join('\\n');
  const source = `${scheme}\\nWEEK 1\\nINTRODUCTION TO SPEECH\\nLesson body`;
  const resolved = applyJss1SourceTextResolution('ENGLISH STUDIES.docx', '1st Term', source);
  assert.equal(resolved.includes('Scheme row 1'), false);
  assert.equal(resolved.includes('Scheme row 11'), false);
  assert.match(resolved, /INTRODUCTION TO SPEECH/);
});

test('JSS1 Sigma English source is assigned to English Language, not Literature-in-English', () => {
  const resolved = resolveJss1SubjectName('Sigma Term 2018 Eng JSS1.docx', '2nd Term', {
    name: 'Literature-in-English', fallback: false,
  });
  assert.equal(resolved.name, 'English Language');
});

test('JSS1 Business Studies Week NINE anomaly is excluded as well as numeric Week 9', () => {
  const topic = { weekLabel: 'WEEK NINE', title: 'Chemicals', body: 'Reviewed anomalous source row' };
  assert.equal(resolveJss1ParsedTopic('business_studies JSS1.docx', '2nd Term', topic), null);
  assert.equal(resolveJss1ParsedTopic('business_studies JSS1.docx', '2nd Term', {
    ...topic, weekLabel: 'WEEK 8',
  })?.title, 'Chemicals');
});

test('JSS1 Yoruba Third Term drops scheme rows and corrects the repeated LITIRESO week', () => {
  const scheme = { weekLabel: 'WEEK 1', title: 'ATUNYEWO ISE SAA KEJI', body: 'short scheme row '.repeat(4) };
  assert.equal(resolveJss1ParsedTopic('YORUBA.docx', '3rd Term', scheme), null);
  const lesson = { weekLabel: 'WEEK 2', title: 'EKA ISE: LITIRESO', body: 'substantive lesson body '.repeat(60) };
  assert.equal(resolveJss1ParsedTopic('YORUBA.docx', '3rd Term', lesson)?.weekLabel, 'WEEK 3');
});

test('JSS1 Third Term Agricultural Science and CCA scheme-table rows are excluded', () => {
  const agric = { weekLabel: 'WEEK 1', title: 'Factor of production ; Land', body: 'short scheme '.repeat(20) };
  const cca = { weekLabel: 'WEEK 1', title: '. COSTUME IN DRAMA.', body: 'short scheme '.repeat(20) };
  assert.equal(resolveJss1ParsedTopic('AGRIC SCIENCE.docx', '3rd Term', agric), null);
  assert.equal(resolveJss1ParsedTopic('FINE ART.docx', '3rd Term', cca), null);
  assert.ok(resolveJss1ParsedTopic('AGRIC SCIENCE.docx', '3rd Term', {
    ...agric, title: 'FACTORS OF PRODUCTION', body: 'substantive lesson '.repeat(100),
  }));
  assert.ok(resolveJss1ParsedTopic('FINE ART.docx', '3rd Term', {
    ...cca, title: 'TOPIC; COSTUME IN DRAMA.', body: 'substantive lesson '.repeat(100),
  }));
});
