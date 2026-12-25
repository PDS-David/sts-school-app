import test from 'node:test';
import assert from 'node:assert/strict';
import { isPrimary5UnsubstantiatedTopic } from '../backend/src/utils/primary5MvpDelivery.js';

const base = {
  school_code: 'primary',
  class_name: 'Primary 5',
  subject_name: 'Physical & Health Education',
  term_label: '3rd Term',
  source_file: 'Pry 5 PHE 3rd term enote.docx',
};

test('withholds only P5 PHE topic 204 whose source contains only its heading', () => {
  const row = { ...base, id: 204, title: ': WAYS OF TAKING DRUGS', source_reference: 'WEEK 10: WAYS OF TAKING DRUGS' };
  assert.equal(isPrimary5UnsubstantiatedTopic(row), true);
  assert.equal(isPrimary5UnsubstantiatedTopic({ ...row, source_reference: 'WEEK 10: WAYS OF TAKING DRUGS\n\nContent: examples and health effects.' }), false);
});

test('withholds only P5 PHE topic 205 whose source contains only its heading', () => {
  const row = { ...base, id: 205, title: ': ALCOHOL AND TOBACCO', source_reference: 'WEEK 11: ALCOHOL AND TOBACCO' };
  assert.equal(isPrimary5UnsubstantiatedTopic(row), true);
  assert.equal(isPrimary5UnsubstantiatedTopic({ ...row, class_name: 'Primary 4' }), false);
  assert.equal(isPrimary5UnsubstantiatedTopic({ ...row, subject_name: 'Social Studies' }), false);
  assert.equal(isPrimary5UnsubstantiatedTopic({ ...row, term_label: '2nd Term' }), false);
  assert.equal(isPrimary5UnsubstantiatedTopic({ ...row, source_file: 'other.docx' }), false);
  assert.equal(isPrimary5UnsubstantiatedTopic({ ...row, id: 197 }), false);
});

test('keeps P5 PHE topic 197 because its short reference contains a usable lesson outline', () => {
  assert.equal(isPrimary5UnsubstantiatedTopic({
    ...base, id: 197, title: ': MARTIAL ARTS:',
    source_reference: 'WEEK 3: MARTIAL ARTS:\n\nHistory of judo\n\nImportance of Judo',
  }), false);
});
