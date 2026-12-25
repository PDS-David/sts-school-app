import test from 'node:test';
import assert from 'node:assert/strict';
import { isPrimary3SiblingGroundedTopic, isPrimary3UnsubstantiatedTopic } from '../backend/src/utils/primary3MvpDelivery.js';

const unsubstantiated = {
  school_code: 'primary',
  class_name: 'Primary 3',
  subject_name: 'Computer Studies',
  term_label: '3rd Term',
  source_file: 'THIRD TERM PRY 3 COMPUTER PRY   3.doc',
  title: 'Floppy Disk/Diskette',
};

test('withholds only the P3 Computer Studies row with a title but no lesson body', () => {
  assert.equal(isPrimary3UnsubstantiatedTopic(unsubstantiated), true);
  assert.equal(isPrimary3UnsubstantiatedTopic({ ...unsubstantiated, title: 'Computer storage devices' }), false);
  assert.equal(isPrimary3UnsubstantiatedTopic({ ...unsubstantiated, class_name: 'Primary 2' }), false);
  assert.equal(isPrimary3UnsubstantiatedTopic({ ...unsubstantiated, term_label: '2nd Term' }), false);
  assert.equal(isPrimary3UnsubstantiatedTopic({ ...unsubstantiated, source_file: 'other.doc' }), false);
  assert.equal(isPrimary3UnsubstantiatedTopic({ ...unsubstantiated, subject_name: 'Basic Technology' }), false);
});

test('grounds only the exact P3 Basic Technology Third-Term Revision placeholder in sibling topics', () => {
  const revision = {
    school_code: 'primary',
    class_name: 'Primary 3',
    subject_name: 'Basic Technology',
    term_label: '3rd Term',
    source_file: 'PRY 3 BASIC TECH 3RDTERM.doc',
    title: 'Revision',
  };
  assert.equal(isPrimary3SiblingGroundedTopic(revision), true);
  assert.equal(isPrimary3SiblingGroundedTopic({ ...revision, class_name: 'Primary 2' }), false);
  assert.equal(isPrimary3SiblingGroundedTopic({ ...revision, term_label: '2nd Term' }), false);
  assert.equal(isPrimary3SiblingGroundedTopic({ ...revision, source_file: 'other.doc' }), false);
  assert.equal(isPrimary3SiblingGroundedTopic({ ...revision, title: 'Energy' }), false);
});
