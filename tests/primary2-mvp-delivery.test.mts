import test from 'node:test';
import assert from 'node:assert/strict';
import { isPrimary2MislabelledP6Topic, isPrimary2SiblingGroundedTopic } from '../backend/src/utils/primary2MvpDelivery.js';

const base = {
  school_code: 'primary',
  class_name: 'Primary 2',
  subject_name: 'Social Studies',
  term_label: '3rd Term',
  source_file: 'SOS PRIMARY 2 THIRD TERM.docx',
};

test('withholds the four P6-labelled rows embedded in the P2 Social Studies file', () => {
  for (const title of [
    'PRIMARY 6 – Revision on Week 1 and Week 2',
    'PRIMARY 6 – Revision on Week 3 and Week 4',
    'PRIMARY 6 – Revision Week 5 and Week 6',
    'Lagos state universal basic education.',
  ]) {
    assert.equal(isPrimary2MislabelledP6Topic({ ...base, title }), true, title);
  }
});

test('does not hide genuine P2 Social Studies topics or matching titles in other classes/files', () => {
  assert.equal(isPrimary2MislabelledP6Topic({ ...base, title: 'Family relationships' }), false);
  assert.equal(isPrimary2MislabelledP6Topic({ ...base, title: 'PRIMARY 6 revision', class_name: 'Primary 6' }), false);
  assert.equal(isPrimary2MislabelledP6Topic({ ...base, title: 'PRIMARY 6 revision', source_file: 'SOCIAL STUDIES PRY 6 THIRD TERM.docx' }), false);
  assert.equal(isPrimary2MislabelledP6Topic({ ...base, title: 'PRIMARY 6 revision', subject_name: 'Civic Education' }), false);
});

test('identifies generic P2 revision and PHE practical placeholders for sibling-source grounding', () => {
  assert.equal(isPrimary2SiblingGroundedTopic({ school_code: 'primary', class_name: 'Primary 2', subject_name: 'Mathematics', title: 'Revision' }), true);
  assert.equal(isPrimary2SiblingGroundedTopic({ school_code: 'primary', class_name: 'Primary 2', subject_name: 'Physical & Health Education', title: ': Practical' }), true);
  assert.equal(isPrimary2SiblingGroundedTopic({ school_code: 'primary', class_name: 'Primary 2', subject_name: 'Basic Science', title: 'Plants' }), false);
  assert.equal(isPrimary2SiblingGroundedTopic({ school_code: 'secondary', class_name: 'SS 1', subject_name: 'Physical & Health Education', title: 'Practical' }), false);
});
