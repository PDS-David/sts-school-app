export const NIGERIAN_STATE_CODES = ["NG-AB","NG-AD","NG-AK","NG-AN","NG-BA","NG-BY","NG-BE","NG-BO","NG-CR","NG-DE","NG-EB","NG-ED","NG-EK","NG-EN","NG-FC","NG-GO","NG-IM","NG-JI","NG-KD","NG-KN","NG-KT","NG-KE","NG-KO","NG-KW","NG-LA","NG-NA","NG-NI","NG-OG","NG-ON","NG-OS","NG-OY","NG-PL","NG-RI","NG-SO","NG-TA","NG-YO","NG-ZA"] as const;

export type ExaminationClass = 'PRIMARY_6' | 'JSS3' | 'SS3';

export interface SchoolJurisdiction {
  schoolCode: string;
  stateCode: string | null;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
}

export interface ExaminationAuthority {
  authorityId: string;
  authorityType: 'NATIONAL_EXAMINATION_BOARD' | 'STATE_EXAMINATION_AUTHORITY';
  stateCode: string | null;
}

export interface ExaminationPathway {
  pathwayId: string;
  authorityId: string;
  authorityType: 'NATIONAL_EXAMINATION_BOARD' | 'STATE_EXAMINATION_AUTHORITY';
  stateCode: string | null;
  examCode: string;
  year: number;
  targetClasses: readonly ExaminationClass[];
  applicabilityStatus: 'PROVISIONAL' | 'PENDING_JURISDICTION' | 'CONFIRMED' | 'NOT_APPLICABLE';
  adoptionStatus: 'REQUIRED_BY_OWNER' | 'ADOPTED_BY_SCHOOL' | 'NOT_ADOPTED' | 'NOT_CONFIRMED';
}

export interface ExaminationSyllabusGate {
  pathwayId: string;
  authorityId: string;
  stateCode: string | null;
  year: number;
  subjectId: string;
  sourceKind: 'OFFICIAL_SYLLABUS' | 'OFFICIAL_BOARD_DOCUMENT' | 'OWNER_SUPPLIED_OFFICIAL_COPY';
  fingerprintStatus: 'NOT_VERIFIED' | 'VERIFIED';
  verificationStatus: 'DISCOVERED' | 'RETRIEVED' | 'FINGERPRINT_VERIFIED' | 'TOPICS_EXTRACTED' | 'REVIEWED';
  packageApprovalStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  curriculumApprovalStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  ownerReleaseStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
}

export interface SchoolPathwayAdoption {
  schoolCode: string;
  pathwayId: string;
  adoptionStatus: 'ADOPTED_BY_SCHOOL' | 'NOT_ADOPTED' | 'NOT_CONFIRMED';
}

export interface ResolveExaminationPathwaysInput {
  schoolCode: string;
  classCode: ExaminationClass;
  authorityId?: string;
  year: number;
  authorities: ExaminationAuthority[];
  schoolJurisdictions: SchoolJurisdiction[];
  pathways: ExaminationPathway[];
  schoolAdoptions: SchoolPathwayAdoption[];
  syllabusGates: ExaminationSyllabusGate[];
}

/**
 * Returns only pathways whose jurisdiction belongs to the requesting school,
 * which match its class/year and which have explicit school adoption plus
 * verified, approved syllabus evidence. This is an eligibility resolver only:
 * it never activates student delivery.
 */
export function resolveExaminationPathways(input: ResolveExaminationPathwaysInput): ExaminationPathway[] {
  const schoolRows = input.schoolJurisdictions.filter(row => row.schoolCode === input.schoolCode);
  if (schoolRows.length > 1) return [];
  // National pathways are independent of state registration. A missing or
  // unresolved state record blocks only state-authority pathways.
  const school = schoolRows[0];
  const schoolState = school?.verificationStatus === 'VERIFIED' && NIGERIAN_STATE_CODES.includes(school.stateCode as typeof NIGERIAN_STATE_CODES[number]) ? school.stateCode : null;

  return input.pathways.filter(pathway => {
    if (pathway.year !== input.year || !pathway.targetClasses.includes(input.classCode)) return false;
    if (input.authorityId && pathway.authorityId !== input.authorityId) return false;
    const authority = input.authorities.find(item => item.authorityId === pathway.authorityId);
    if (!authority || authority.authorityType !== pathway.authorityType || authority.stateCode !== pathway.stateCode) return false;
    if (pathway.applicabilityStatus !== 'CONFIRMED') return false;

    if (pathway.authorityType === 'STATE_EXAMINATION_AUTHORITY') {
      if (!schoolState || pathway.stateCode !== schoolState) return false;
    } else if (pathway.stateCode !== null) {
      return false;
    }

    const adoption = input.schoolAdoptions.find(row =>
      row.schoolCode === input.schoolCode && row.pathwayId === pathway.pathwayId
    );
    if (adoption?.adoptionStatus !== 'ADOPTED_BY_SCHOOL' || pathway.adoptionStatus !== 'ADOPTED_BY_SCHOOL') return false;

    const gates = input.syllabusGates.filter(gate =>
      gate.pathwayId === pathway.pathwayId &&
      gate.authorityId === pathway.authorityId &&
      gate.stateCode === pathway.stateCode &&
      gate.year === pathway.year
    );
    return gates.length > 0 && gates.every(gate =>
      ['OFFICIAL_SYLLABUS', 'OFFICIAL_BOARD_DOCUMENT', 'OWNER_SUPPLIED_OFFICIAL_COPY'].includes(gate.sourceKind) &&
      gate.fingerprintStatus === 'VERIFIED' &&
      gate.packageApprovalStatus === 'APPROVED' &&
      ['FINGERPRINT_VERIFIED', 'TOPICS_EXTRACTED', 'REVIEWED'].includes(gate.verificationStatus) &&
      gate.curriculumApprovalStatus === 'APPROVED' &&
      gate.ownerReleaseStatus === 'APPROVED'
    );
  });
}
