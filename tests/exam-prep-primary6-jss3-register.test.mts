import test from 'node:test';
import assert from 'node:assert/strict';
import p6 from '../docs/curriculum/exam-prep/PRIMARY6_NCEE_2027_REGISTER.json' with { type: 'json' };
import jss3 from '../docs/curriculum/exam-prep/JSS3_BECE_2026_REGISTER.json' with { type: 'json' };
import manifest from '../docs/curriculum/exam-prep/EXAM_ELIGIBILITY_SOURCE_MANIFEST.json' with { type: 'json' };

test('Primary 6 NCEE eligibility is separate from syllabus and approved preparation', () => {
  assert.equal(p6.delivery_mode, 'EXAM_PREPARATION_ONLY');
  assert.equal(p6.examination, '2027 National Common Entrance Examination (NCEE) into JSS 1 of Federal Unity Colleges');
  assert.equal(p6.official_syllabus_status, 'NOT_RETRIEVED');
  assert.deepEqual(p6.official_syllabus_sources, []);
  assert.deepEqual(p6.approved_preparation_subjects, []);
  assert.equal(p6.exam_style_practice_status, 'NOT_VERIFIED');
  assert.equal(p6.student_delivery_enabled, false);
  assert.equal(p6.examination_structure.length, 4);
});

test('JSS3 BECE recognized subjects are not misrepresented as an official syllabus', () => {
  assert.equal(jss3.delivery_mode, 'EXAM_PREPARATION_ONLY');
  assert.equal(jss3.official_syllabus_status, 'NOT_RETRIEVED');
  assert.deepEqual(jss3.official_syllabus_sources, []);
  assert.deepEqual(jss3.approved_preparation_subjects, []);
  assert.equal(jss3.exam_style_practice_status, 'NOT_VERIFIED');
  assert.equal(jss3.student_delivery_enabled, false);
  assert.equal(jss3.recognized_subjects.length, 12);
});

test('official eligibility PDFs remain separate from syllabus sources', () => {
  assert.equal(manifest.sources.length, 3);
  assert.ok(manifest.sources.every(source => source.syllabus === false));
  assert.deepEqual(manifest.sources.map(source => source.sha256), [
    '95a1d6b44e1d079b7003f46be408f82caa714d1d22c9c5d696840e112365e9b7',
    'e9f0656482b22e4595406ccdb19a4adaf1166fc3ab135094850c465955ff6525',
    '96fb67eee4215f34cda95cc2f36091f3259bd6d2e38f581b0050142834e7adae'
  ]);
  assert.ok(manifest.sources.every(source => source.fingerprint_status === 'VERIFIED'));
  assert.ok(manifest.sources.every(source => source.bytes > 0));
});
