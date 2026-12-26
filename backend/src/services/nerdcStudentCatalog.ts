import { createHash } from 'node:crypto';
import { SS1_NERDC_PREVIEW } from '../data/nerdcPreviewSS1.js';
import { SS1_OWNER_ARCHIVE_NERDC_PREVIEW } from '../data/nerdcPreviewSS1OwnerArchive.js';
import { SS2_NERDC_PREVIEW } from '../data/nerdcPreviewSS2.js';
import { SS2_OWNER_ARCHIVE_NERDC_PREVIEW } from '../data/nerdcPreviewSS2OwnerArchive.js';

export type SeniorClassName = 'SS 1' | 'SS 2';
export type NerdcStudentTopic = {
  topic_index: number;
  title: string;
  official_page?: string | null;
  theme?: string | null;
  learning_outcome?: string | null;
  [key: string]: unknown;
};
export type NerdcStudentPackage = {
  class_name: string;
  subject_name: string;
  source_id: string;
  source_title: string;
  edition: string;
  source_sha256: string;
  source_url?: string | null;
  topics: NerdcStudentTopic[];
};

const normalize = (value: unknown) => String(value ?? '').replace(/\\s+/g, ' ').trim().toLocaleLowerCase('en');

export function normalizeSeniorClassName(value: unknown): SeniorClassName | null {
  const key = normalize(value).replace(/\\s+/g, '');
  if (key === 'ss1') return 'SS 1';
  if (key === 'ss2') return 'SS 2';
  return null;
}

const catalogues: NerdcStudentPackage[] = [
  ...SS1_NERDC_PREVIEW,
  ...SS1_OWNER_ARCHIVE_NERDC_PREVIEW,
  ...SS2_NERDC_PREVIEW,
  ...SS2_OWNER_ARCHIVE_NERDC_PREVIEW,
] as NerdcStudentPackage[];

export function listNerdcStudentCatalogues(className: SeniorClassName): NerdcStudentPackage[] {
  const key = normalizeSeniorClassName(className);
  if (!key) return [];
  return catalogues.filter(item => normalizeSeniorClassName(item.class_name) === key);
}

export function findNerdcStudentTopic(
  className: SeniorClassName,
  sourceId: string,
  topicIndex: number,
): { catalogue: NerdcStudentPackage; topic: NerdcStudentTopic } | null {
  if (!sourceId.trim() || sourceId.length > 160 || !Number.isSafeInteger(topicIndex) || topicIndex < 1) return null;
  const catalogue = listNerdcStudentCatalogues(className).find(item => item.source_id === sourceId);
  if (!catalogue || !/^[a-f0-9]{64}$/i.test(catalogue.source_sha256)) return null;
  const topic = catalogue.topics.find(item => item.topic_index === topicIndex);
  return topic ? { catalogue, topic } : null;
}

/** Progress resets only when the fingerprinted source/topic identity changes. */
export function nerdcTopicProgressKey(
  className: SeniorClassName,
  sourceId: string,
  topicIndex: number,
  sourceSha256: string,
): string {
  const digest = createHash('sha256').update([
    className, sourceId, String(topicIndex), sourceSha256.toLowerCase(),
  ].join('\\0')).digest('hex');
  return `nerdc:${digest}`;
}

export function nerdcTopicLessonCacheKey(
  className: SeniorClassName,
  sourceId: string,
  topicIndex: number,
  sourceSha256: string,
): string {
  return `nerdc:${className.replace(/\\s+/g, '')}:${sourceId}:${topicIndex}:${sourceSha256.slice(0, 16).toLowerCase()}`;
}
