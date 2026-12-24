import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getStudentSs1Lesson, isStudentDeliverableSs1Lesson, isClassroomVerificationPending, listStudentSs1Lessons, listStudentSs1Assets, readStudentSs1Asset, studentSs1LessonPreview, safeStudentSs1Lesson } from '../../backend/src/db/ss1/studentDelivery.js';
import { studentTopicPreview } from '../../backend/src/utils/jss3Sequence.js';
import { loadPackages } from '../../backend/src/db/ss1/loader.js';
import { hasExactOwnerApproval, matchesOwnerApproval } from '../../backend/src/db/ss1/ownerApproval.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('SS1 delivery requires a unique owner approval bound to the exact package Git blob', () => {
  const approvalPath = path.join(repositoryRoot, 'docs/curriculum/approvals/SS1_BIOLOGY_01219f42_OWNER_APPROVAL.json');
  const approval = JSON.parse(readFileSync(approvalPath, 'utf8'));
  const expected = {
    className: 'SS 1',
    subject: 'Biology',
    packagePath: 'backend/src/db/ss1/subjects/biology.json',
    packageBlobSha: approval.package_blob_sha,
  };

  assert.equal(matchesOwnerApproval(approval, expected), true);
  assert.equal(matchesOwnerApproval({ ...approval, package_blob_sha: '0'.repeat(40) }, expected), false);
  assert.equal(matchesOwnerApproval({ ...approval, package_commit: 'not-a-commit' }, expected), false);
  assert.equal(matchesOwnerApproval({ ...approval, decision: 'APPROVED' }, expected), false);
  assert.equal(hasExactOwnerApproval(
    path.join(repositoryRoot, expected.packagePath),
    expected.className,
    expected.subject,
    repositoryRoot,
  ), true);

  const packages = loadPackages();
  for (const subjectPackage of packages.filter(item => item.subject_slug !== 'biology')) {
    const packageFile = path.join(repositoryRoot, 'backend/src/db/ss1/subjects', `${subjectPackage.subject_slug}.json`);
    assert.equal(hasExactOwnerApproval(packageFile, 'SS 1', subjectPackage.canonical_subject, repositoryRoot), false);
    const expected = subjectPackage.package_status === 'IMPLEMENTED' &&
      !subjectPackage.open_items.some(item => item.blocks_delivery)
      ? subjectPackage.lessons.filter(isStudentDeliverableSs1Lesson).map(lesson => lesson.id)
      : [];
    assert.deepEqual(
      listStudentSs1Lessons(subjectPackage.canonical_subject).map(lesson => lesson.id),
      expected,
      `${subjectPackage.canonical_subject} must retain individually owner-approved lessons without requiring a Biology sidecar`,
    );
  }

  assert.ok(listStudentSs1Lessons().length > 0);
  assert.deepEqual(
    [...new Set(listStudentSs1Lessons().map(lesson => lesson.canonical_subject))].sort(),
    [...new Set(packages.flatMap(subjectPackage =>
      subjectPackage.package_status === 'IMPLEMENTED' && !subjectPackage.open_items.some(item => item.blocks_delivery)
        ? subjectPackage.lessons.filter(isStudentDeliverableSs1Lesson).map(() => subjectPackage.canonical_subject)
        : [],
    ))].sort(),
  );
});

test('SS1 student delivery exposes approved implemented lessons without hiding deferred classroom verification', () => {
  const lessons = listStudentSs1Lessons();
  assert.ok(lessons.length > 0, 'at least one individually certified SS1 lesson must be available');
  for (const lesson of lessons) {
    assert.equal(isStudentDeliverableSs1Lesson(lesson), true, lesson.id);
    assert.equal(lesson.state.content_approval, 'APPROVED');
    assert.ok(lesson.state.approval_reference?.trim());
    assert.equal(lesson.state.implementation, 'IMPLEMENTED');
    assert.equal(lesson.package_status, 'IMPLEMENTED');
    if (lesson.state.verification === 'VERIFIED') {
      assert.ok(lesson.state.verification_reference?.trim());
      assert.equal(lesson.classroom_verification_pending, false);
    } else {
      assert.equal(lesson.state.verification, 'DEFERRED');
      assert.equal(lesson.state.verification_reference, null);
      assert.equal(lesson.classroom_verification_pending, true);
    }
    assert.ok(lesson.provenance.length > 0);
    assert.ok(lesson.provenance.every(source => source.reuse_status === 'PERMITTED'));
  }
});

test('SS1 deferred classroom verification is surfaced explicitly and never relabelled as verified', () => {
  const lesson = listStudentSs1Lessons('Biology')[0];
  assert.ok(lesson, 'the exact owner-approved Biology snapshot must remain available');
  const deferred = structuredClone(lesson);
  deferred.state.verification = 'DEFERRED';
  deferred.state.verification_reference = null;
  assert.equal(isClassroomVerificationPending(deferred), true);
  assert.equal(isStudentDeliverableSs1Lesson(deferred), true, 'deferred classroom verification is a visible status, not a false claim of verification');
  assert.equal(isClassroomVerificationPending(lesson), lesson.state.verification === 'DEFERRED');
});

test('SS1 student delivery filters by canonical subject name', () => {
  const all = listStudentSs1Lessons();
  const subjects = [...new Set(all.map(lesson => lesson.canonical_subject))];
  for (const subject of subjects) {
    const filtered = listStudentSs1Lessons(subject);
    assert.ok(filtered.length > 0, subject);
    assert.ok(filtered.every(lesson => lesson.canonical_subject === subject));
  }
});


test('Agricultural Science is withheld from student delivery until the required independent veterinary sign-off is recorded', () => {
  const subject = loadPackages().find(item => item.subject_slug === 'agricultural-science');
  assert.ok(subject, 'Agricultural Science package must remain registered');
  const gate = subject.open_items.find(item => item.id === 'AGRICULTURAL-SCIENCE-T3-W06-EMBRYO-LAMB');
  assert.equal(gate?.blocks_delivery, true);
  assert.deepEqual(listStudentSs1Lessons('Agricultural Science'), []);
  const withheldLesson = subject.lessons.find(item => item.id === 'SUP-SS1-AGRICULTURAL-SCIENCE-T3-W06-EMBRYO-LAMB-PRESENTATION');
  assert.ok(withheldLesson, 'the reviewed lesson remains preserved in the package for staff review');
  assert.equal(getStudentSs1Lesson(withheldLesson.id), null);
});

test('SS1 student delivery lookup rejects unknown lesson IDs', () => {
  const lesson = listStudentSs1Lessons()[0];
  if (lesson) assert.deepEqual(getStudentSs1Lesson(lesson.id), lesson);
  assert.equal(getStudentSs1Lesson('not-a-real-ss1-lesson'), null);
});

test('SS1 package assets are delivered only for certified lessons and their own verified asset records', () => {
  const lessons = listStudentSs1Lessons();
  const assets = lessons.flatMap(lesson => listStudentSs1Assets(lesson.id));
  assert.ok(assets.length > 0, 'at least one verified SS1 lesson asset must be available');
  for (const asset of assets) {
    assert.ok(lessons.some(lesson => lesson.id === asset.lesson_id));
    const result = readStudentSs1Asset(asset.id);
    assert.ok(result, asset.id);
    assert.equal(result.asset.sha256, asset.sha256);
    assert.equal(result.bytes.length, asset.bytes);
  }
});


test('locked SS1 lesson previews contain metadata only and never expose teaching content or source details', () => {
  const lesson = listStudentSs1Lessons()[0];
  assert.ok(lesson, 'a certified lesson fixture must exist');
  const preview = studentSs1LessonPreview(lesson, true);
  assert.equal(preview.locked, true);
  assert.equal(preview.id, lesson.id);
  assert.equal(preview.practice_count, lesson.practice.length);
  assert.equal('body' in preview, false);
  assert.equal('practice' in preview, false);
  assert.equal('provenance' in preview, false);
  assert.equal('objectives' in preview, false);
  assert.equal('assets' in preview, false);
});


test('locked student topic previews expose navigation metadata only', () => {
  const source = {
    id: 42,
    title: 'Quadratic equations',
    school_code: 'secondary',
    subject_id: 7,
    subject_name: 'Mathematics',
    class_name: 'SS 1',
    term_id: 2,
    term_label: '1st Term',
    order_index: 4,
    description: 'Hidden teaching text',
    summary: 'Hidden generated summary',
    source_file: 'private-source.docx',
    source_reference: 'private locator',
  };
  const preview = studentTopicPreview(source, false, {
    locked: true,
    sequence_position: 4,
    is_sequence_first: false,
  });
  assert.equal(preview.id, 42);
  assert.equal(preview.school_code, 'secondary');
  assert.equal(preview.locked, true);
  assert.equal(preview.sequence_position, 4);
  assert.equal('description' in preview, false);
  assert.equal('summary' in preview, false);
  assert.equal('source_file' in preview, false);
  assert.equal('source_reference' in preview, false);
});


test('Technical Drawing is not exposed to students while its package and lesson approvals remain pending', () => {
  const lessons = listStudentSs1Lessons('Technical Drawing');
  assert.deepEqual(lessons, [], 'pending Technical Drawing content must not enter student delivery');
});


test('unapproved Technical Drawing figures are hidden from student asset lists and direct byte lookup', () => {
  const subject = loadPackages().find(item => item.subject_slug === 'technical-drawing');
  assert.ok(subject, 'Technical Drawing package must be registered');
  assert.ok(subject.assets.length > 0, 'Technical Drawing source assets must be covered by this regression');

  for (const lesson of subject.lessons) {
    assert.deepEqual(listStudentSs1Assets(lesson.id), [], `unapproved lesson assets leaked: ${lesson.id}`);
  }
  for (const asset of subject.assets) {
    assert.equal(readStudentSs1Asset(asset.id), null, `unapproved asset bytes leaked: ${asset.id}`);
  }
});


test('SS1 lesson delivery requires an explicit owner content approval and reference', () => {
  const lesson = listStudentSs1Lessons()[0];
  assert.ok(lesson, 'an owner-approved lesson fixture must exist');
  const candidate = structuredClone(lesson);
  candidate.state.content_approval = 'PENDING';
  candidate.state.approval_reference = null;
  assert.equal(isStudentDeliverableSs1Lesson(candidate), false);
  candidate.state.content_approval = 'APPROVED';
  assert.equal(isStudentDeliverableSs1Lesson(candidate), false, 'approval reference is mandatory');
  candidate.state.approval_reference = 'owner-review:exact-package-version';
  assert.equal(isStudentDeliverableSs1Lesson(candidate), true);
});

test('unlocked SS1 student lessons omit teacher answers and internal package state', () => {
  const lesson = listStudentSs1Lessons()[0];
  assert.ok(lesson, 'an implemented SS1 lesson fixture must exist');
  const delivered = safeStudentSs1Lesson(lesson);
  assert.equal(delivered.id, lesson.id);
  assert.equal(delivered.title, lesson.title);
  assert.deepEqual(delivered.objectives, lesson.objectives);
  assert.equal(delivered.body, lesson.body);
  assert.equal('practice' in delivered, false);
  assert.deepEqual(delivered.provenance, lesson.provenance.map(source => ({ title: source.title, locator: source.locator, ...(source.url ? { url: source.url } : {}), rights: source.rights, attribution: source.attribution })));
  assert.equal('state' in delivered.provenance[0], false);
  assert.equal('state' in delivered, false);
  assert.equal('body_sha256' in delivered, false);
  assert.equal('package_status' in delivered, false);
});
