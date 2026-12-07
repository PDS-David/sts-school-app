import test from 'node:test';
import assert from 'node:assert/strict';
import { normaliseSubjectName, resolveExistingSubject, suggestSubjects } from '../backend/src/utils/subjectMatching.ts';

const school = [
  { id: 1, name: 'Mathematics' }, { id: 2, name: 'English Language' }, { id: 3, name: 'Basic Science' },
  { id: 4, name: 'Civic Education' }, { id: 5, name: 'Agricultural Science' }, { id: 6, name: 'Christian Religious Studies' },
  { id: 7, name: 'Business Studies' },
];

test('wording mismatches resolve to the real school subject', () => {
  assert.equal(resolveExistingSubject('Maths', school)?.id, 1);
  assert.equal(resolveExistingSubject('mathematics ', school)?.id, 1);
  assert.equal(resolveExistingSubject('English Lang', school)?.id, 2);
  assert.equal(resolveExistingSubject('Basic Sci.', school)?.id, 3);
  assert.equal(resolveExistingSubject('Agric Science', school)?.id, 5);
  assert.equal(resolveExistingSubject('Civic Educaton', school)?.id, 4);
  assert.equal(resolveExistingSubject('Business & Studies', school)?.id, 7);
});

test('genuinely new subjects are not forced onto an existing one', () => {
  assert.equal(resolveExistingSubject('Robotics', school), null);
  assert.equal(resolveExistingSubject('Music', school), null);
});

test('suggestions are ranked and capped', () => {
  const s = suggestSubjects('Eng', school);
  assert.equal(s[0]?.id, 2);
  assert.ok(suggestSubjects('science', school).map(x => x.id).includes(3));
  assert.ok(suggestSubjects('science', school, 1).length <= 1);
  assert.equal(normaliseSubjectName('Maths & English'), 'mathematics english');
});
