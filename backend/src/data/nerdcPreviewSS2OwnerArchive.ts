import { createRequire } from 'node:module';

type OwnerArchiveRecord = {
  class_name: 'SS2';
  subject_name: string;
  source_id: string;
  source_title: string;
  edition: string;
  source_sha256: string;
  topic_count: number;
  topics: { topic_index: number; title: string; official_page: string | null; source_pdf_page: number }[];
};

const require = createRequire(import.meta.url);
const ownerArchive = require('./nerdcPreviewSS2OwnerArchive.json') as OwnerArchiveRecord[];

/** Fingerprinted SS2 owner-archive TOCs; Visual Arts remains in the original richer catalogue. */
export const SS2_OWNER_ARCHIVE_NERDC_PREVIEW = ownerArchive.map(item => ({
  ...item,
  source_url: null,
}));
