import { createHash } from 'node:crypto';
import manifestData from '../db/primary5/sourceManifest.json' with { type: 'json' };

type Primary5ManifestRecord = {
  id: number;
  subject: string;
  term: string;
  order_index: number;
  title: string;
  source_sha256: string;
  review_flag: 'CONTENT_PRESENT' | 'SHORT_SOURCE_REVIEW' | 'HIGH_SHORT_SOURCE' | 'APPROVED_VERIFIED';
};
type Primary5Topic = {
  id?: unknown; school_code?: unknown; class_name?: unknown; subject_name?: unknown;
  term_label?: unknown; order_index?: unknown; title?: unknown; source_reference?: unknown;
  summary?: unknown; generated_assessment_id?: unknown; [key: string]: unknown;
};
const manifest = manifestData as { records: Primary5ManifestRecord[] };
const records = new Map(manifest.records.map(record => [record.id, record]));
const normalize = (value: unknown) => String(value ?? '').replace(/\\s+/g, ' ').trim().toLocaleLowerCase('en');
const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');

export type Primary5SourceDelivery =
  | { kind: 'matched'; topicId: number; sourceHash: string; reviewRequired: boolean; reviewFlag: Primary5ManifestRecord['review_flag'] }
  | { kind: 'withheld'; topicId: number | null; reason: string };

/** Bind each Primary 5 topic to its own extracted, fingerprinted source record.
 * The verified ZIP hash alone is not treated as topic-level source provenance.
 */
export function resolvePrimary5SourceDeliveryAgainstRecords(
  topic: Primary5Topic,
  sourceRecords: Primary5ManifestRecord[],
): Primary5SourceDelivery | null {
  if (topic.school_code !== 'primary' || normalize(topic.class_name) !== 'primary 5') return null;
  const id = Number(topic.id);
  const topicId = Number.isSafeInteger(id) && id > 0 ? id : null;
  const withheld = (reason: string): Primary5SourceDelivery => ({ kind: 'withheld', topicId, reason });
  if (topicId === null) return withheld('Primary 5 topic has no stable database identity');
  const record = new Map(sourceRecords.map(item => [item.id, item])).get(topicId);
  if (!record) return withheld('Primary 5 source-to-topic mapping has not been verified');
  if (normalize(topic.subject_name) !== normalize(record.subject) ||
      normalize(topic.term_label) !== normalize(record.term) ||
      Number(topic.order_index) !== record.order_index ||
      normalize(topic.title) !== normalize(record.title)) {
    return withheld('Primary 5 topic identity differs from the verified source manifest');
  }
  const source = typeof topic.source_reference === 'string' ? topic.source_reference : '';
  if (!source) return withheld('Primary 5 source text is missing');
  const sourceHash = sha256(source);
  if (sourceHash !== record.source_sha256) return withheld('Primary 5 source text fingerprint mismatch');
  return {
    kind: 'matched',
    topicId,
    sourceHash,
    reviewRequired: record.review_flag !== 'APPROVED_VERIFIED',
    reviewFlag: record.review_flag,
  };
}

export function resolvePrimary5SourceDelivery(topic: Primary5Topic): Primary5SourceDelivery | null {
  return resolvePrimary5SourceDeliveryAgainstRecords(topic, [...records.values()]);
}

/** Remove cached content and assessment references whenever Primary 5 provenance fails. */
export function safePrimary5Topic<T extends Primary5Topic>(topic: T): T {
  const delivery = resolvePrimary5SourceDelivery(topic);
  if (!delivery) return topic;
  if (delivery.kind === 'matched' && !delivery.reviewRequired) {
    return {
      ...topic,
      primary5_delivery: { status: 'source-match', review_required: false, review_flag: delivery.reviewFlag },
    } as T;
  }
  if (delivery.kind === 'matched') {
    return {
      ...topic,
      source_reference: null,
      summary: null,
      generated_assessment_id: null,
      description: 'This Primary 5 lesson is awaiting owner release approval.',
      primary5_delivery: {
        status: 'source-match',
        review_required: true,
        review_flag: delivery.reviewFlag,
      },
    } as T;
  }
  return {
    ...topic,
    source_reference: null,
    summary: null,
    generated_assessment_id: null,
    description: 'This Primary 5 lesson is temporarily unavailable while its source is verified and approved.',
    primary5_delivery: { status: 'withheld', reason: delivery.reason },
  } as T;
}
