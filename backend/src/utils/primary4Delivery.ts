import { createHash } from 'node:crypto';
import manifestData from '../db/primary4/sourceManifest.json' with { type: 'json' };
import { getPrimary4SupplementRecords } from '../db/primary4/primary4Supplements.js';
import archiveCorrectionData from '../db/primary4/researched/archiveLessonCorrections.json' with { type: 'json' };

type ReviewFlag = 'HIGH_SHORT_SOURCE' | 'SHORT_SOURCE_REVIEW' | 'CONTENT_PRESENT' | 'RESEARCHED_VERIFIED' | 'APPROVED_VERIFIED';
type ManifestRecord = {
  id: number;
  subject: string;
  term: string;
  order_index: number;
  title: string;
  source_sha256: string;
  source_chars: number;
  source_words: number;
  review_flag: ReviewFlag;
  source_provenance?: {
    status: string;
    archive_sha256: string;
    archive_member: string;
    archive_member_aliases?: string[];
    archive_member_sha256: string;
    extracted_text_path: string;
    extracted_text_sha256: string;
    source_reference_sha256: string;
    match_method: string;
    match_fixture: string;
    matched: boolean;
  };
};
type ArchiveCorrection = {
  topic_id: number;
  subject: string;
  term: string;
  order_index: number;
  title: string;
  source_title?: string;
  source_order_index?: number;
  source_archive_file: string;
  material_type: string;
  content_approval: string;
  pedagogical_verification: string;
  assessment_rebuild_status: string;
  objectives: string[];
  lesson: string;
  examples: string[];
  activity: string;
  evaluation: string[];
};
type ArchiveCorrectionPackage = {
  provenance: Record<string, string>;
  hidden_topic_ids: number[];
  corrections: ArchiveCorrection[];
};
type ResearchedRecord = {
  stable_key: string;
  subject: string;
  term: string;
  order_index: number;
  title: string;
  source_sha256: string;
  source_file: string;
};
type Primary4Topic = {
  id?: unknown;
  school_code?: unknown;
  class_name?: unknown;
  subject_name?: unknown;
  term_label?: unknown;
  order_index?: unknown;
  title?: unknown;
  source_reference?: unknown;
  source_file?: unknown;
  summary?: unknown;
  generated_assessment_id?: unknown;
  [key: string]: unknown;
};

const ownerReleaseApproval = (manifestData as { owner_release_approval?: { topic_ids?: number[] } }).owner_release_approval;
const ownerReleasedOriginalTopicIds = new Set<number>(ownerReleaseApproval?.topic_ids ?? []);
const records = new Map<number, ManifestRecord>(
  (manifestData as { records: ManifestRecord[] }).records.map(record => [record.id, record]),
);
const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');
const normalize = (value: unknown) => String(value ?? '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('en');

// The same source-reference formatter is used by the existing ingestTopics.ts
// pipeline and by student delivery, so the stored source text must match exactly.
const archivePackage = archiveCorrectionData as ArchiveCorrectionPackage;
const archiveCorrections = new Map<number, ArchiveCorrection>(
  archivePackage.corrections.map(record => [record.topic_id, record]),
);
const archiveHiddenTopicIds = new Set<number>(archivePackage.hidden_topic_ids);
const researchedRecords = new Map<string, ResearchedRecord>();
let researchedRegistryUnavailable = false;
try {
  for (const record of getPrimary4SupplementRecords()) {
    researchedRecords.set(record.stable_key, {
      stable_key: record.stable_key,
      subject: record.subject_name,
      term: record.term_label,
      order_index: record.order_index,
      title: record.title,
      source_sha256: sha256(record.source_reference),
      source_file: record.source_file,
    });
  }
} catch (error) {
  // A malformed researched package must not take down existing Primary 4 lessons
  // or the shared learning route. It only disables researched-package delivery.
  researchedRegistryUnavailable = true;
}

export type Primary4SourceDelivery =
  | { source: 'primary4-export' | 'researched-package' | 'archive-correction'; kind: 'matched'; topicId: number; text: string; sourceHash: string; reviewRequired: boolean; reviewFlag: ReviewFlag; displayTitle?: string }
  | { source: 'primary4-export' | 'researched-package' | 'archive-correction'; kind: 'withheld'; topicId: number | null; text: string; reason: string; hideFromStudent?: boolean; displayTitle?: string };

function isPrimary4(topic: Primary4Topic): boolean {
  return topic.school_code === 'primary' && normalize(topic.class_name) === 'primary 4';
}

function pendingApproval(source: string): boolean {
  const approval = /Content approval:\s*([A-Z_]+)/.exec(source)?.[1];
  const verification = /Pedagogical verification:\s*([A-Z_]+)/.exec(source)?.[1];
  const assessmentRebuild = /Assessment rebuild:\s*([A-Z_]+)/.exec(source)?.[1];
  return approval !== 'APPROVED' || verification !== 'VERIFIED' || (assessmentRebuild !== undefined && assessmentRebuild !== 'VERIFIED');
}

function archiveCorrectionSourceReference(record: ArchiveCorrection): string {
  const provenance = archivePackage.provenance;
  return [
    `CURRICULUM_KEY: primary4-archive-correction-${record.topic_id}`,
    'PROVENANCE',
    `Package: ${archiveCorrectionData.package_id}`,
    `Material type: ${record.material_type}`,
    `Source archive: ${record.source_archive_file}`,
    `Archive SHA-256: ${provenance.archive_sha256}`,
    `Curriculum basis: ${provenance.authoring_note}`,
    `Rights status: ${provenance.rights_status}`,
    `Content approval: ${record.content_approval}. Pedagogical verification: ${record.pedagogical_verification}. Assessment rebuild: ${record.assessment_rebuild_status}.`,
    '',
    `LESSON TITLE: ${record.title}`,
    `CLASS: Primary 4 | SUBJECT: ${record.subject} | TERM: ${record.term}`,
    '',
    'LEARNING OBJECTIVES',
    ...record.objectives.map((item, index) => `${index + 1}. ${item}`),
    '',
    'LESSON NOTES',
    record.lesson,
    '',
    'EXAMPLES',
    ...record.examples.map(item => `- ${item}`),
    '',
    'CLASS ACTIVITY',
    record.activity,
    '',
    'EVALUATION',
    ...record.evaluation.map((item, index) => `${index + 1}. ${item}`),
  ].join('\n');
}

function primary4IdentityMatches(topic: Primary4Topic, expected: { subject: string; term: string; order_index: number; title: string; source_title?: string; source_order_index?: number }): boolean {
  return normalize(topic.subject_name) === normalize(expected.subject)
    && normalize(topic.term_label) === normalize(expected.term)
    && Number(topic.order_index) === (expected.source_order_index ?? expected.order_index)
    && normalize(topic.title) === normalize(expected.source_title ?? expected.title);
}

/** Bind a live Primary 4 row to either the read-only export or a deterministic
 * researched package. Export hashes prove export-text identity only; they do
 * not claim that original Word files were independently re-hashed.
 */
export function resolvePrimary4SourceDelivery(topic: Primary4Topic): Primary4SourceDelivery | null {
  if (!isPrimary4(topic)) return null;
  const id = Number(topic.id);
  const topicId = Number.isSafeInteger(id) ? id : null;
  const source = typeof topic.source_reference === 'string' ? topic.source_reference : '';
  const withheld = (reason: string, source: 'primary4-export' | 'researched-package' | 'archive-correction' = 'primary4-export', hideFromStudent = false): Primary4SourceDelivery => ({
    source,
    kind: 'withheld',
    topicId,
    text: '[PRIMARY 4 SOURCE WITHHELD] This topic is temporarily unavailable because its curriculum source is missing, changed or still awaiting approval and verification.',
    reason,
    ...(hideFromStudent ? { hideFromStudent: true } : {}),
  });
  if (topicId !== null) {
    const correction = archiveCorrections.get(topicId);
    if (correction) {
      if (!primary4IdentityMatches(topic, correction)) {
        return withheld('Archive correction identity differs from the exported topic', 'archive-correction');
      }
      const correctionText = archiveCorrectionSourceReference(correction);
      const sourceHash = sha256(correctionText);
      if (pendingApproval(correctionText)) {
        return { ...withheld('Archive-based lesson correction is pending owner approval', 'archive-correction'), displayTitle: correction.title };
      }
      return {
        source: 'archive-correction',
        kind: 'matched',
        topicId,
        text: correctionText,
        sourceHash,
        reviewRequired: false,
        reviewFlag: 'RESEARCHED_VERIFIED',
        displayTitle: correction.title,
      };
    }
    if (archiveHiddenTopicIds.has(topicId)) {
      const originalIdentity = records.get(topicId);
      if (originalIdentity && primary4IdentityMatches(topic, originalIdentity)) {
        return withheld('Superseded outline or merged source row is suppressed from student delivery', 'archive-correction', true);
      }
    }
  }
  if (!source.trim()) return withheld('Curriculum source text is missing');

  const original = topicId === null ? undefined : records.get(topicId);
  const globalArchiveVerified = (manifestData as { provenance: { original_archive_independently_rehashed: boolean; original_archive_sha256?: string } }).provenance.original_archive_independently_rehashed;
  const proof = original?.source_provenance;
  const topicArchiveVerified = Boolean(
    original && proof &&
    proof.status === 'VERIFIED' &&
    proof.archive_sha256 === (manifestData as { provenance: { original_archive_sha256?: string } }).provenance.original_archive_sha256 &&
    proof.archive_member.trim() &&
    (!proof.archive_member_aliases || proof.archive_member_aliases.includes(proof.archive_member)) &&
    /^[a-f0-9]{64}$/.test(proof.archive_member_sha256) &&
    proof.extracted_text_path.trim() &&
    /^[a-f0-9]{64}$/.test(proof.extracted_text_sha256) &&
    proof.source_reference_sha256 === original.source_sha256 &&
    proof.match_method === 'NORMALIZED_CONTIGUOUS_SUBSTRING' &&
    proof.match_fixture.trim() &&
    proof.matched === true
  );
  if (original && !globalArchiveVerified && !topicArchiveVerified) {
    return withheld('Original Primary 4 archive member has not been independently matched to this topic; exported text is not eligible for AI grounding');
  }
  if (original) {
    if (normalize(topic.subject_name) !== normalize(original.subject) ||
        normalize(topic.term_label) !== normalize(original.term) ||
        Number(topic.order_index) !== original.order_index ||
        normalize(topic.title) !== normalize(original.title)) {
      return withheld('Topic identity differs from the exported record');
    }
    const sourceHash = sha256(source);
    if (sourceHash !== original.source_sha256) return withheld('Source text hash differs from the exported record');
    return {
      source: 'primary4-export',
      kind: 'matched',
      topicId: topicId!,
      text: source,
      sourceHash,
      reviewRequired: original.review_flag !== 'APPROVED_VERIFIED' || !ownerReleasedOriginalTopicIds.has(topicId!),
      reviewFlag: original.review_flag,
    };
  }

  const stableKey = /^CURRICULUM_KEY:\s*([^\s]+)/m.exec(source)?.[1];
  if (!stableKey) return withheld('No matching Primary 4 export or researched-package identity');
  const researched = researchedRecords.get(stableKey);
  if (researchedRegistryUnavailable) return withheld('Researched lesson package is temporarily unavailable while its content is checked', 'researched-package');
  if (!researched) return withheld('Researched-package key is not registered', 'researched-package');
  if (normalize(topic.subject_name) !== normalize(researched.subject) ||
      normalize(topic.term_label) !== normalize(researched.term) ||
      normalize(topic.source_file) !== normalize(researched.source_file) ||
      Number(topic.order_index) !== researched.order_index ||
      normalize(topic.title) !== normalize(researched.title)) {
    return withheld('Researched-package topic identity differs from its registered lesson', 'researched-package');
  }
  const sourceHash = sha256(source);
  if (sourceHash !== researched.source_sha256) return withheld('Researched-package source hash mismatch', 'researched-package');
  if (pendingApproval(source)) return withheld('Researched lesson is pending owner approval and independent verification', 'researched-package');
  return {
    source: 'researched-package',
    kind: 'matched',
    topicId: topicId!,
    text: source,
    sourceHash,
    reviewRequired: false,
    reviewFlag: 'RESEARCHED_VERIFIED',
  };
}

/** Hide cached teaching and assessment links if the stored source has drifted
 * or a researched lesson has not passed owner approval and verification.
 */
export function safePrimary4Topic<T extends Primary4Topic>(topic: T): T {
  const delivery = resolvePrimary4SourceDelivery(topic);
  if (!delivery) return topic;
  if (delivery.kind === 'withheld') {
    return {
      ...topic,
      ...(delivery.source === 'archive-correction' && delivery.displayTitle ? { title: delivery.displayTitle } : {}),
      source_reference: null,
      summary: null,
      generated_assessment_id: null,
      description: 'This Primary 4 lesson is being checked. It will become available after its content is approved and verified and its assessment has been rebuilt.',
      primary4_delivery: { status: 'withheld', source: delivery.source, hide_from_student: delivery.hideFromStudent === true },
    } as T;
  }
  if (delivery.reviewRequired) {
    return {
      ...topic,
      source_reference: null,
      summary: null,
      generated_assessment_id: null,
      description: 'This Primary 4 lesson is awaiting owner release approval.',
      primary4_delivery: {
        status: delivery.source === 'primary4-export' ? 'source-export-match' : delivery.source === 'archive-correction' ? 'archive-correction-match' : 'researched-package-match',
        source: delivery.source,
        source_review_required: true,
        source_review_flag: delivery.reviewFlag,
      },
    } as T;
  }
  return {
    ...topic,
    ...(delivery.source === 'archive-correction' ? { title: delivery.displayTitle ?? topic.title, source_reference: delivery.text, summary: null, generated_assessment_id: null } : {}),
    primary4_delivery: {
      status: delivery.source === 'primary4-export' ? 'source-export-match' : delivery.source === 'archive-correction' ? 'archive-correction-match' : 'researched-package-match',
      source: delivery.source,
      source_review_required: false,
      source_review_flag: delivery.reviewFlag,
    },
  } as T;
}

const PRIMARY4_WITHDRAWN_ASSESSMENT_PREFIX = '__PRIMARY4_WITHDRAWN__:'; 
type Primary4Query = (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>;

/** Retire cached notes and topic assessments when a Primary 4 replacement is approved or withheld.
 * The replacement source hash is stored on the newly generated assessment; stale assessments
 * are closed and tagged so they cannot be taken or submitted after a source correction.
 */
export async function retireStalePrimary4Cache(
  query: Primary4Query,
  topicId: unknown,
  delivery: Primary4SourceDelivery,
) {
  const fingerprint = delivery.kind === 'matched' && !delivery.reviewRequired ? delivery.sourceHash : '__withheld__';
  const tombstone = `${PRIMARY4_WITHDRAWN_ASSESSMENT_PREFIX}${String(delivery.topicId ?? topicId)}`;
  const clearSummary = delivery.kind === 'withheld' || delivery.source === 'archive-correction' || (delivery.kind === 'matched' && delivery.reviewRequired);
  const { rows } = await query(
    `WITH target AS MATERIALIZED (
       SELECT t.id, t.generated_assessment_id
       FROM topics t JOIN subjects s ON s.id=t.subject_id
       WHERE t.id=$1 AND t.school_code='primary' AND t.class_name='Primary 4'
       FOR UPDATE OF t
     ),
     stale AS MATERIALIZED (
       SELECT a.id FROM assessments a JOIN target ON a.id=target.generated_assessment_id
       WHERE a.content_fingerprint IS DISTINCT FROM $2
     ),
     closed AS (
       UPDATE assessments a SET status='closed', content_fingerprint=$3
       WHERE a.id IN (SELECT id FROM stale)
         AND a.school_code='primary' AND a.class_name='Primary 4'
       RETURNING a.id
     ),
     updated AS (
       UPDATE topics t SET
         summary=CASE WHEN $4 OR EXISTS (SELECT 1 FROM stale) THEN NULL ELSE t.summary END,
         generated_assessment_id=CASE WHEN EXISTS (SELECT 1 FROM stale) THEN NULL ELSE t.generated_assessment_id END
       FROM target
       WHERE t.id=target.id
         AND ($4 OR EXISTS (SELECT 1 FROM stale))
       RETURNING t.id
     )
     SELECT (SELECT count(*) FROM stale) AS retired,
            (SELECT count(*) FROM closed) AS closed_assessments,
            (SELECT count(*) FROM updated) AS updated_topics`,
    [topicId, fingerprint, tombstone, clearSummary],
  );
  return {
    retired: Number(rows[0]?.retired ?? 0) > 0,
    closedAssessments: Number(rows[0]?.closed_assessments ?? 0),
    updatedTopic: Number(rows[0]?.updated_topics ?? 0) > 0,
  };
}

export async function primary4AssessmentDeliverable(query: Primary4Query, assessmentId: unknown) {
  const { rows: markerRows } = await query(
    'SELECT content_fingerprint FROM assessments WHERE id=$1',
    [assessmentId],
  );
  if (String(markerRows[0]?.content_fingerprint ?? '').startsWith(PRIMARY4_WITHDRAWN_ASSESSMENT_PREFIX)) {
    return { ok: false as const, reason: 'This Primary 4 assessment has been withdrawn because its lesson source was corrected or withheld.' };
  }
  const { rows } = await query(
    `SELECT t.*, sub.name AS subject_name, a.content_fingerprint
       FROM topics t JOIN subjects sub ON sub.id=t.subject_id
       JOIN assessments a ON a.id=t.generated_assessment_id
      WHERE t.generated_assessment_id=$1
        AND t.school_code='primary' AND t.class_name='Primary 4'`,
    [assessmentId],
  );
  for (const topic of rows) {
    const delivery = resolvePrimary4SourceDelivery(topic);
    if (!delivery) continue;
    const current = delivery.kind === 'matched' ? delivery.sourceHash : '__withheld__';
    if (delivery.kind === 'withheld' || (delivery.kind === 'matched' && delivery.reviewRequired) || (delivery.source !== 'primary4-export' && topic.content_fingerprint !== current)) {
      await retireStalePrimary4Cache(query, topic.id, delivery);
      return { ok: false as const, reason: 'This Primary 4 assessment has been withdrawn because its lesson source changed or is awaiting approval.' };
    }
  }
  return { ok: true as const };
}

/** Exclude stale generated assessments whose Primary 4 source no longer matches an approved source. */
export async function primary4WithdrawnAssessmentIds(
  query: Primary4Query,
  assessmentIds: Array<string | number>,
): Promise<Set<string | number>> {
  if (!assessmentIds.length) return new Set();
  const withdrawn = new Set<string | number>();
  const { rows: markedRows } = await query(
    'SELECT id FROM assessments WHERE id=ANY($1) AND left(content_fingerprint, length($2))=$2',
    [assessmentIds, PRIMARY4_WITHDRAWN_ASSESSMENT_PREFIX],
  );
  for (const row of markedRows) withdrawn.add(row.id);
  const { rows } = await query(
    `SELECT t.*, sub.name AS subject_name, a.content_fingerprint
       FROM topics t JOIN subjects sub ON sub.id=t.subject_id
       JOIN assessments a ON a.id=t.generated_assessment_id
      WHERE t.generated_assessment_id=ANY($1)
        AND t.school_code='primary' AND t.class_name='Primary 4'`,
    [assessmentIds],
  );
  for (const topic of rows) {
    const delivery = resolvePrimary4SourceDelivery(topic);
    if (!delivery) continue;
    const current = delivery.kind === 'matched' ? delivery.sourceHash : '__withheld__';
    if (delivery.kind === 'withheld' || (delivery.kind === 'matched' && delivery.reviewRequired) || (delivery.source !== 'primary4-export' && topic.content_fingerprint !== current)) {
      await retireStalePrimary4Cache(query, topic.id, delivery);
      withdrawn.add(topic.generated_assessment_id);
    }
  }
  return withdrawn;
}
