import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveExaminationPathways } from '../../backend/src/services/examinationPathwayResolver.ts';

const schoolJurisdictions = [
  { schoolCode: 'SCHOOL-LA', stateCode: 'NG-LA', verificationStatus: 'VERIFIED' as const },
  { schoolCode: 'SCHOOL-OY', stateCode: 'NG-OY', verificationStatus: 'VERIFIED' as const },
];
const pathways = [
  { pathwayId: '2027-LA-BECE', authorityId: 'LA-EXAMS', authorityType: 'STATE_EXAMINATION_AUTHORITY' as const, stateCode: 'NG-LA', examCode: 'STATE_BECE', year: 2027, targetClasses: ['JSS3'] as const, applicabilityStatus: 'CONFIRMED' as const, adoptionStatus: 'ADOPTED_BY_SCHOOL' as const },
  { pathwayId: '2027-OY-BECE', authorityId: 'OY-EXAMS', authorityType: 'STATE_EXAMINATION_AUTHORITY' as const, stateCode: 'NG-OY', examCode: 'STATE_BECE', year: 2027, targetClasses: ['JSS3'] as const, applicabilityStatus: 'CONFIRMED' as const, adoptionStatus: 'ADOPTED_BY_SCHOOL' as const },
  { pathwayId: '2027-NECO-BECE', authorityId: 'NECO', authorityType: 'NATIONAL_EXAMINATION_BOARD' as const, stateCode: null, examCode: 'NECO_BECE', year: 2027, targetClasses: ['JSS3'] as const, applicabilityStatus: 'CONFIRMED' as const, adoptionStatus: 'ADOPTED_BY_SCHOOL' as const },
];
const authorities = [
  { authorityId: 'LA-EXAMS', authorityType: 'STATE_EXAMINATION_AUTHORITY' as const, stateCode: 'NG-LA' },
  { authorityId: 'OY-EXAMS', authorityType: 'STATE_EXAMINATION_AUTHORITY' as const, stateCode: 'NG-OY' },
  { authorityId: 'NECO', authorityType: 'NATIONAL_EXAMINATION_BOARD' as const, stateCode: null },
];
const schoolAdoptions = [
  { schoolCode: 'SCHOOL-LA', pathwayId: '2027-LA-BECE', adoptionStatus: 'ADOPTED_BY_SCHOOL' as const },
  { schoolCode: 'SCHOOL-OY', pathwayId: '2027-OY-BECE', adoptionStatus: 'ADOPTED_BY_SCHOOL' as const },
];
const syllabusGates = pathways.map(pathway => ({
  pathwayId: pathway.pathwayId,
  authorityId: pathway.authorityId,
  stateCode: pathway.stateCode,
  year: pathway.year,
  subjectId: 'MATHEMATICS',
  sourceKind: 'OFFICIAL_SYLLABUS' as const,
  fingerprintStatus: 'VERIFIED' as const,
  packageApprovalStatus: 'APPROVED' as const,
  verificationStatus: 'REVIEWED' as const,
  curriculumApprovalStatus: 'APPROVED' as const,
  ownerReleaseStatus: 'APPROVED' as const,
}));

test('two schools in different states resolve only their own state BECE pathway', () => {
  const la = resolveExaminationPathways({ schoolCode: 'SCHOOL-LA', classCode: 'JSS3', year: 2027, authorities, schoolJurisdictions, pathways, schoolAdoptions, syllabusGates });
  const oy = resolveExaminationPathways({ schoolCode: 'SCHOOL-OY', classCode: 'JSS3', year: 2027, authorities, schoolJurisdictions, pathways, schoolAdoptions, syllabusGates });
  assert.deepEqual(la.map(p => p.pathwayId), ['2027-LA-BECE']);
  assert.deepEqual(oy.map(p => p.pathwayId), ['2027-OY-BECE']);
  assert.ok(!la.some(p => p.stateCode === 'NG-OY'));
  assert.ok(!oy.some(p => p.stateCode === 'NG-LA'));
});

test('national pathways remain separate and require explicit adoption by that school', () => {
  const result = resolveExaminationPathways({ schoolCode: 'SCHOOL-LA', classCode: 'JSS3', year: 2027, authorities, schoolJurisdictions, pathways, schoolAdoptions: [...schoolAdoptions, { schoolCode: 'SCHOOL-LA', pathwayId: '2027-NECO-BECE', adoptionStatus: 'ADOPTED_BY_SCHOOL' }], syllabusGates });
  assert.deepEqual(result.map(p => p.pathwayId).sort(), ['2027-LA-BECE', '2027-NECO-BECE']);
  const withoutAdoption = resolveExaminationPathways({ schoolCode: 'SCHOOL-OY', classCode: 'JSS3', year: 2027, authorities, schoolJurisdictions, pathways, schoolAdoptions, syllabusGates });
  assert.ok(!withoutAdoption.some(p => p.pathwayId === '2027-NECO-BECE'));
});

test('unknown or unverified school jurisdiction cannot resolve a state pathway', () => {
  const unresolved = [{ schoolCode: 'SCHOOL-LA', stateCode: null, verificationStatus: 'PENDING' as const }];
  const result = resolveExaminationPathways({ schoolCode: 'SCHOOL-LA', classCode: 'JSS3', year: 2027, authorities, schoolJurisdictions: unresolved, pathways, schoolAdoptions, syllabusGates });
  assert.deepEqual(result, []);
});

test('class, year, and approval gates prevent ineligible pathway assignment', () => {
  const wrongClass = resolveExaminationPathways({ schoolCode: 'SCHOOL-LA', classCode: 'SS3', year: 2027, authorities, schoolJurisdictions, pathways, schoolAdoptions, syllabusGates });
  const wrongYear = resolveExaminationPathways({ schoolCode: 'SCHOOL-LA', classCode: 'JSS3', year: 2028, authorities, schoolJurisdictions, pathways, schoolAdoptions, syllabusGates });
  const blockedGates = syllabusGates.map(g => g.pathwayId === '2027-LA-BECE' ? { ...g, ownerReleaseStatus: 'PENDING' as const } : g);
  const blocked = resolveExaminationPathways({ schoolCode: 'SCHOOL-LA', classCode: 'JSS3', year: 2027, authorities, schoolJurisdictions, pathways, schoolAdoptions, syllabusGates: blockedGates });
  assert.deepEqual(wrongClass, []);
  assert.deepEqual(wrongYear, []);
  assert.deepEqual(blocked, []);
});

test('authority selection is explicit and the authority record must match the pathway jurisdiction', () => {
  const la = resolveExaminationPathways({ schoolCode: 'SCHOOL-LA', classCode: 'JSS3', authorityId: 'LA-EXAMS', year: 2027, authorities, schoolJurisdictions, pathways, schoolAdoptions, syllabusGates });
  assert.deepEqual(la.map(p => p.pathwayId), ['2027-LA-BECE']);
  const mismatchedAuthorities = authorities.map(a => a.authorityId === 'OY-EXAMS' ? { ...a, stateCode: 'NG-LA' } : a);
  const blocked = resolveExaminationPathways({ schoolCode: 'SCHOOL-OY', classCode: 'JSS3', authorityId: 'OY-EXAMS', year: 2027, authorities: mismatchedAuthorities, schoolJurisdictions, pathways, schoolAdoptions, syllabusGates });
  assert.deepEqual(blocked, []);
});

test('unsupported state jurisdiction codes fail closed', () => {
  const unsupported = [{ schoolCode: 'SCHOOL-LA', stateCode: 'NG-ZZ', verificationStatus: 'VERIFIED' as const }];
  const result = resolveExaminationPathways({ schoolCode: 'SCHOOL-LA', classCode: 'JSS3', year: 2027, authorities, schoolJurisdictions: unsupported, pathways, schoolAdoptions, syllabusGates });
  assert.deepEqual(result, []);
});

test('a jurisdiction change invalidates old state eligibility until the new state is adopted', () => {
  const changed = [{ schoolCode: 'SCHOOL-LA', stateCode: 'NG-OY', verificationStatus: 'VERIFIED' as const }];
  const withoutNewAdoption = resolveExaminationPathways({ schoolCode: 'SCHOOL-LA', classCode: 'JSS3', year: 2027, authorities, schoolJurisdictions: changed, pathways, schoolAdoptions, syllabusGates });
  assert.deepEqual(withoutNewAdoption, []);
  const withNewAdoption = resolveExaminationPathways({ schoolCode: 'SCHOOL-LA', classCode: 'JSS3', year: 2027, authorities, schoolJurisdictions: changed, pathways, schoolAdoptions: [...schoolAdoptions, { schoolCode: 'SCHOOL-LA', pathwayId: '2027-OY-BECE', adoptionStatus: 'ADOPTED_BY_SCHOOL' }], syllabusGates });
  assert.deepEqual(withNewAdoption.map(p => p.pathwayId), ['2027-OY-BECE']);
});

test('national examination pathways resolve without any state-jurisdiction record', () => {
  const nationalOnly = resolveExaminationPathways({
    schoolCode: 'SCHOOL-NO-STATE', classCode: 'JSS3', year: 2027, authorities,
    schoolJurisdictions: [], pathways, schoolAdoptions: [
      { schoolCode: 'SCHOOL-NO-STATE', pathwayId: '2027-NECO-BECE', adoptionStatus: 'ADOPTED_BY_SCHOOL' },
    ], syllabusGates,
  });
  assert.deepEqual(nationalOnly.map(p => p.pathwayId), ['2027-NECO-BECE']);
});

test('a missing jurisdiction blocks state pathways but does not block adopted national pathways', () => {
  const result = resolveExaminationPathways({
    schoolCode: 'SCHOOL-LA', classCode: 'JSS3', year: 2027, authorities,
    schoolJurisdictions: [], pathways,
    schoolAdoptions: [{ schoolCode: 'SCHOOL-LA', pathwayId: '2027-NECO-BECE', adoptionStatus: 'ADOPTED_BY_SCHOOL' }],
    syllabusGates,
  });
  assert.deepEqual(result.map(p => p.pathwayId), ['2027-NECO-BECE']);
});

test('missing school jurisdiction fails closed for state-authority pathways', () => {
  const result = resolveExaminationPathways({
    schoolCode: 'SCHOOL-NO-STATE', classCode: 'JSS3', year: 2027, authorities,
    schoolJurisdictions: [], pathways: [pathways[0]],
    schoolAdoptions: [{ schoolCode: 'SCHOOL-NO-STATE', pathwayId: '2027-LA-BECE', adoptionStatus: 'ADOPTED_BY_SCHOOL' }],
    syllabusGates,
  });
  assert.deepEqual(result, []);
});

test('official source fingerprint and package approval are mandatory before pathway eligibility', () => {
  const pendingPackage = syllabusGates.map(g => g.pathwayId === '2027-LA-BECE' ? { ...g, packageApprovalStatus: 'PENDING' as const } : g);
  const packageBlocked = resolveExaminationPathways({ schoolCode: 'SCHOOL-LA', classCode: 'JSS3', year: 2027, authorities, schoolJurisdictions, pathways, schoolAdoptions, syllabusGates: pendingPackage });
  assert.deepEqual(packageBlocked, []);
  const nonOfficial = syllabusGates.map(g => g.pathwayId === '2027-LA-BECE' ? { ...g, sourceKind: 'OWNER_SUPPLIED_OFFICIAL_COPY' as const, fingerprintStatus: 'NOT_VERIFIED' as const } : g);
  const sourceBlocked = resolveExaminationPathways({ schoolCode: 'SCHOOL-LA', classCode: 'JSS3', year: 2027, authorities, schoolJurisdictions, pathways, schoolAdoptions, syllabusGates: nonOfficial });
  assert.deepEqual(sourceBlocked, []);
});
