import { createRequire } from 'node:module';

type OwnerArchiveRecord = {
  source_id: string;
  subject: string;
  source_title: string;
  edition: string;
  source_sha256: string;
  topic_count: number;
  topics: [string, string][];
};

const require = createRequire(import.meta.url);
const ownerArchiveA = require('./nerdcPreviewSS1OwnerArchiveA.json') as OwnerArchiveRecord[];
const ownerArchiveB = require('./nerdcPreviewSS1OwnerArchiveB.json') as OwnerArchiveRecord[];
const ownerArchiveC = require('./nerdcPreviewSS1OwnerArchiveC.json') as OwnerArchiveRecord[];

/** Fingerprinted SS1 owner-archive TOCs. Reference-only; no term allocation or lesson content. */
export const SS1_OWNER_ARCHIVE_NERDC_PREVIEW = [...ownerArchiveA, ...ownerArchiveB, ...ownerArchiveC].map((item) => ({
  class_name: 'SS1',
  subject_name: item.subject,
  source_id: item.source_id,
  source_title: item.source_title,
  source_url: null,
  edition: item.edition,
  source_sha256: item.source_sha256,
  topic_count: item.topic_count,
  topics: item.topics.map(([title, official_page], index) => ({
    topic_index: index + 1,
    title,
    official_page,
  })),
}));
