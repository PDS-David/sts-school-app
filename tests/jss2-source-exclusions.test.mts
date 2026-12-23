import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isJss2SourceExcluded } from '../backend/src/db/jss2CurriculumResolutions.js';

const basename = ' 2 MATHEMATICS.docx';
const term = '1st Term';
const sha256 = '98cb11b52861f75ad6ebbfb0a3471a1717f850dd417598c9cd5b224b48bfd332';

test('excludes only the exact fingerprinted corrupt JSS2 T1 Mathematics companion', () => {
  assert.equal(isJss2SourceExcluded(basename, term, sha256), true);
});

test('does not exclude a replacement file with different bytes', () => {
  assert.equal(isJss2SourceExcluded(basename, term, '0'.repeat(64)), false);
});

test('does not exclude the same filename in another term', () => {
  assert.equal(isJss2SourceExcluded(basename, '2nd Term', sha256), false);
});

test('does not exclude a different filename with the same fingerprint', () => {
  assert.equal(isJss2SourceExcluded('JSS 2 MATHEMATICS.docx', term, sha256), false);
});
