import test from 'node:test';
import assert from 'node:assert/strict';
import { isPrimary6UnsubstantiatedTopic } from '../backend/src/utils/primary6MvpDelivery.js';

const base = {
  school_code: 'primary',
  class_name: 'Primary 6',
  subject_name: 'Mathematics',
  term_label: '1st Term',
  source_file: 'PRY 6 MATHS IST TERM_1.doc',
  id: 763,
  title: 'Binary Numbers',
  source_reference: 'WEEK 2',
};

test('withholds only the exact P6 Mathematics Binary Numbers row absent from all registered source documents', () => {
  assert.equal(isPrimary6UnsubstantiatedTopic(base), true);
});

test('does not hide another class, subject, term, source file, topic or row with additional source material', () => {
  assert.equal(isPrimary6UnsubstantiatedTopic({ ...base, class_name: 'Primary 5' }), false);
  assert.equal(isPrimary6UnsubstantiatedTopic({ ...base, subject_name: 'Computer Studies' }), false);
  assert.equal(isPrimary6UnsubstantiatedTopic({ ...base, term_label: '2nd Term' }), false);
  assert.equal(isPrimary6UnsubstantiatedTopic({ ...base, source_file: 'PRY 6 MATHS IST TERM.doc' }), false);
  assert.equal(isPrimary6UnsubstantiatedTopic({ ...base, id: 764, title: 'PLACE VALUE', source_reference: 'WEEK 3 PLACE VALUE' }), false);
  assert.equal(isPrimary6UnsubstantiatedTopic({ ...base, source_reference: 'WEEK 2: Binary Numbers — lesson notes and examples' }), false);
});
