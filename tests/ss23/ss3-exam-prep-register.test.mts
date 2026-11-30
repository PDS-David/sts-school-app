import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadSs23Packages, registeredSs23ExamSubjects } from '../../backend/src/db/ss23/loader.js';
import { loadRegistry } from '../../backend/src/db/ss23/validateSubjectPackages.js';
import { createSs23StudentDelivery } from '../../backend/src/db/ss23/studentDelivery.js';

const dir = new URL('../../docs/ss23/ss3-exam-prep/', import.meta.url);
const register = JSON.parse(readFileSync(new URL('SS3_EXAM_PREP_SUBJECT_REGISTER.json', dir), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('SS3_SYLLABUS_SOURCE_MANIFEST.json', dir), 'utf8'));
const ss3Slugs = [...new Set(loadRegistry().filter(r => r.class_name === 'SS 3').map(r => r.assigned_subject_slug))].sort();
const sha = /^[a-f0-9]{64}$/;

test('register covers exactly the SS3 school-archive subject slugs, with none dropped or duplicated', () => {
  const slugs = register.subjects.map((s: any) => s.subject_slug);
  assert.equal(new Set(slugs).size, slugs.length);
  assert.deepEqual([...slugs].sort(), ss3Slugs);
  assert.equal(slugs.length, 21);
});

test('register is exam-preparation only and no subject is approved for student delivery', () => {
  assert.equal(register.class_name, 'SS 3');
  assert.equal(register.delivery_mode, 'EXAM_PREPARATION');
  for (const s of register.subjects) assert.equal(s.approved_for_student_delivery, false, s.subject_slug);
});

test('Third Term is never recorded as covered without a verified board syllabus', () => {
  for (const s of register.subjects) {
    assert.equal(s.school_scheme_source_present['3rd Term'], false, s.subject_slug);
    assert.equal(s.term3_status, 'BLOCKED_NO_VERIFIED_BOARD_SYLLABUS', s.subject_slug);
  }
});

test('JAMB applicability is not assumed for any subject', () => {
  for (const s of register.subjects) assert.equal(s.jamb_applicability, 'NOT_ASSESSED', s.subject_slug);
});

test('subjects without board evidence are marked NOT_VERIFIED rather than dropped or assumed', () => {
  for (const s of register.subjects) {
    if (s.examination_board_evidence.length === 0) assert.equal(s.examination_eligibility, 'NOT_VERIFIED', s.subject_slug);
    else assert.equal(s.examination_eligibility, 'EVIDENCE_FOUND_NOT_CONFIRMED', s.subject_slug);
  }
});

test('register package facts match the repository packages and the loader registration', () => {
  const real = loadSs23Packages().filter(p => p.class_name === 'SS 3');
  assert.deepEqual(real.map(p => p.subject_slug).sort(), [...registeredSs23ExamSubjects].sort());
  for (const s of register.subjects) {
    const pkg = real.find(p => p.subject_slug === s.subject_slug);
    assert.equal(s.exam_prep_package.exists, Boolean(pkg), s.subject_slug);
    if (pkg) {
      assert.equal(s.exam_prep_package.package_status, pkg.package_status);
      assert.equal(s.exam_prep_package.package_status, 'PENDING');
      assert.equal(s.exam_prep_package.units, pkg.units.length);
      assert.equal(s.exam_prep_package.open_items_blocking, pkg.open_items.filter(i => i.blocks_delivery).length);
    }
  }
});

test('manifest source ids are unique and every register reference resolves', () => {
  const ids = manifest.sources.map((s: any) => s.source_id);
  assert.equal(new Set(ids).size, ids.length);
  for (const s of register.subjects) {
    for (const e of s.examination_board_evidence) assert.ok(ids.includes(e.manifest_source_id), `${s.subject_slug}: ${e.manifest_source_id}`);
    if (s.official_syllabus_manifest_source_id) assert.ok(ids.includes(s.official_syllabus_manifest_source_id));
  }
});

test('manifest never claims a fingerprint, reuse right, extraction or approval without evidence', () => {
  for (const s of manifest.sources) {
    if (s.sha256 !== null) assert.match(s.sha256, sha, s.source_id);
    assert.equal(s.fingerprint_status === 'VERIFIED', s.sha256 !== null, s.source_id);
    if (s.fingerprint_status !== 'VERIFIED') {
      assert.equal(s.topics_extracted, false, s.source_id);
      assert.equal(s.topics_reviewed_and_approved, false, s.source_id);
    }
    assert.notEqual(s.reuse_terms, 'PERMITTED', s.source_id);
    assert.ok(['WAEC Nigeria', 'NECO', 'JAMB'].includes(s.publisher), s.source_id);
    assert.doesNotMatch(new URL(s.url).hostname, /syllabus\.ng|myschoolgist|schoolregistry|scribd|t\.me/, s.source_id);
  }
});

test('the SS3 student delivery gate stays fail-closed with the committed packages', () => {
  const delivery = createSs23StudentDelivery();
  assert.deepEqual(delivery.listSubjects('SS 3'), []);
  assert.deepEqual(delivery.listUnits('SS 3'), []);
});
