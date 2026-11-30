import test from 'node:test';
import assert from 'node:assert/strict';
import { listStudentSs1Lessons, getStudentSs1Lesson, listStudentSs1Assets, readStudentSs1Asset } from '../../backend/src/db/ss1/studentDelivery.js';
import { loadPackages } from '../../backend/src/db/ss1/loader.js';
import { isCompleteGateEntry, isRevisedGateOpen, loadRevisedGate } from '../../backend/src/db/ss1/revisedCurriculumGate.js';

const good = { subject_slug: 'biology', revised_source_id: 'SS1_BIOLOGY', revised_source_sha256: 'a'.repeat(64), topics_reviewed_approved: true as const, lesson_route_validated: true as const, approval_reference: 'REF-1' };

test('committed gate is closed: no SS1 lesson, asset or lookup reaches students from legacy packages', () => {
  assert.deepEqual(loadRevisedGate().approved_subjects, []);
  assert.deepEqual(listStudentSs1Lessons(), []);
  for (const p of loadPackages()) {
    assert.deepEqual(listStudentSs1Lessons(p.canonical_subject), [], p.subject_slug);
    for (const l of p.lessons.slice(0, 3)) { assert.equal(getStudentSs1Lesson(l.id), null); assert.deepEqual(listStudentSs1Assets(l.id), []); }
  }
  assert.equal(readStudentSs1Asset('any-asset-id'), null);
});

test('legacy package_status IMPLEMENTED does not open the gate', () => {
  const implemented = loadPackages().filter(p => p.package_status === 'IMPLEMENTED');
  assert.ok(implemented.length > 0);
  for (const p of implemented) assert.equal(isRevisedGateOpen(p.subject_slug), false, p.subject_slug);
});

test('gate entries need complete evidence; incomplete entries never open it', () => {
  assert.equal(isCompleteGateEntry(good), true);
  const cfg = (e: object) => ({ schema_version: 'ss1-revised-curriculum-gate-v1', approved_subjects: [e as typeof good] });
  assert.equal(isRevisedGateOpen('biology', cfg(good)), true);
  for (const bad of [{ ...good, revised_source_id: '' }, { ...good, revised_source_sha256: 'xyz' }, { ...good, topics_reviewed_approved: false },
    { ...good, lesson_route_validated: false }, { ...good, approval_reference: ' ' }]) assert.equal(isRevisedGateOpen('biology', cfg(bad)), false);
  assert.equal(isRevisedGateOpen('chemistry', cfg(good)), false);
});

test('records are preserved: every legacy package file still loads unchanged in count', () => {
  assert.ok(loadPackages().length >= 21);
});
