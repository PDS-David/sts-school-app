// Run: node --import tsx --test tests/ingest-subject-canonicalization.test.mts
//
// Keeps the legacy curriculum importer aligned with the approved secondary
// subject catalogue so aliases cannot silently create near-duplicate subjects.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inferSubjectName } from '../backend/src/db/ingestTopics.ts';

const canonical = (source: string) => inferSubjectName(source);

test('Data Processing remains distinct from Computer Studies', () => {
  assert.deepEqual(canonical('Data Processing'), { name: 'Data Processing', fallback: false });
  assert.deepEqual(canonical('DATA_PROCESSING SS1.docx'), { name: 'Data Processing', fallback: false });
  assert.deepEqual(canonical('Computer Studies'), { name: 'Computer Studies', fallback: false });
  assert.deepEqual(canonical('ICT'), { name: 'Computer Studies', fallback: false });
});

test('Book Keeping aliases resolve to canonical Bookkeeping', () => {
  for (const source of ['Bookkeeping', 'Book Keeping', 'BOOK_KEEPING SS1.docx']) {
    assert.deepEqual(canonical(source), { name: 'Bookkeeping', fallback: false });
  }
});

test('Catering aliases resolve to canonical Catering Craft', () => {
  for (const source of ['Catering', 'Catering Craft', 'Catering Craft Practices']) {
    assert.deepEqual(canonical(source), { name: 'Catering Craft', fallback: false });
  }
});

test('Food and Nutrition aliases resolve to canonical Food and Nutrition', () => {
  for (const source of ['Food and Nutrition', 'Food & Nutrition', 'F_N SS1.docx']) {
    assert.deepEqual(canonical(source), { name: 'Food and Nutrition', fallback: false });
  }
});

test('existing canonical English and Literature names remain stable', () => {
  assert.deepEqual(canonical('English'), { name: 'English Language', fallback: false });
  assert.deepEqual(canonical('Literature'), { name: 'Literature-in-English', fallback: false });
});
