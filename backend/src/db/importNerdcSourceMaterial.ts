/**
 * Stage verified NERDC curriculum packages without touching legacy topics.
 *
 * Read-only staging plan:
 *   npm run db:nerdc-source-material --workspace backend
 *
 * Stage the packages after reviewing the plan:
 *   CONFIRM_NERDC_SOURCE_IMPORT=I_HAVE_REVIEWED_THE_DRY_RUN npm run db:nerdc-source-material --workspace backend -- --apply
 *
 * This increment is staging-only. Package activation is deliberately not
 * implemented here: it requires a separate reviewed approval workflow that
 * validates curriculum review, lesson routes, terms and student-delivery
 * acceptance. Existing topics.source_reference and legacy topic rows remain
 * untouched by this tool.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { pool, withTransaction } from './pool.js';

const SOURCES = [
  'P1_CCA',
  'P4_CRS',
  'P4_ENGLISH',
  'P4_MATHEMATICS',
  'JSS1_PHE',
  'JSS1_ENGLISH',
  'JSS1_SOCIAL_CITIZENSHIP',
  'JSS2_NIGERIAN_HISTORY',
] as const;

type SourceId = (typeof SOURCES)[number];

type SourceTopic = {
  class: string;
  subject: string;
  theme?: string;
  topic: string;
  official_page: string;
  pdf_printed_page?: string | null;
  pdf_page_index?: number | null;
  registered_learning_outcome?: string;
  pdf_learning_outcome: string;
  source_material: string;
  pdf_physical_page?: number | null;
};

type SourceDocument = {
  schema_version: string;
  source_id: SourceId;
  class: string;
  subject: string;
  source_title: string;
  edition: string;
  source_url: string;
  binary_sha256: string;
  topic_count: number;
  topics: SourceTopic[];
};

type ExistingPackage = {
  id: number;
  school_code: string;
  class_name: string;
  subject_name: string;
  source_id: string;
  source_title: string;
  edition: string;
  source_url: string;
  source_sha256: string;
  topic_count: number;
  status: 'STAGED' | 'ACTIVE' | 'RETIRED';
};

type ExistingStagedTopic = {
  topic_index: number;
  title: string;
  theme: string | null;
  official_page: string;
  pdf_printed_page: string | null;
  pdf_page_index: number | null;
  learning_outcome: string;
  registered_learning_outcome: string | null;
  source_material: string;
  topic_id: number | null;
};

const EXPECTED_SOURCE_IDENTITY: Record<SourceId, { class: string; subject: string }> = {
  P1_CCA: { class: 'Primary 1', subject: 'Cultural & Creative Arts' },
  P4_CRS: { class: 'Primary 4', subject: 'Christian Religious Studies' },
  P4_ENGLISH: { class: 'Primary 4', subject: 'English Studies' },
  P4_MATHEMATICS: { class: 'Primary 4', subject: 'Mathematics' },
  JSS1_PHE: { class: 'JSS1', subject: 'Physical & Health Education' },
  JSS1_ENGLISH: { class: 'JSS1', subject: 'English Studies' },
  JSS1_SOCIAL_CITIZENSHIP: { class: 'JSS1', subject: 'Social and Citizenship Studies' },
  JSS2_NIGERIAN_HISTORY: { class: 'JSS2', subject: 'Nigerian History' },
};

const EXPECTED_SOURCE_SHA256: Record<SourceId, string> = {
  P1_CCA: '14401149d1dd2249f1e443d40d771be2bf99dd83ce7536163311cfc2cc0bbe3b',
  P4_CRS: 'e446b1a7c6adae310d520cc4696de4a060a4b9260391ed05e4c3771866e3f3bc',
  P4_ENGLISH: '5178716024e91a9f1b81b474d32724bbc60dbf4ec045940e621a5c3509f6e8a0',
  P4_MATHEMATICS: '88722082b7f69af82cc7a1575488a4fad3917906c30620811037a45a859e7697',
  JSS1_PHE: 'ad9529230f2ddedb64c35accfdd3b00f5f9967626ff4f987360b23d4e8dfc18a',
  JSS1_ENGLISH: 'b7d866a706627d80429a88c0c35654a3138605d8b764d3d57e87f073085673b5',
  JSS1_SOCIAL_CITIZENSHIP: 'f5ec1c33caf64ebc5cac6bd8cc1de00dff5414007dbc734f2127c490ef413aab',
  JSS2_NIGERIAN_HISTORY: 'c38882f938eb5bf2e9ffe31b0496f612270f72d5e3e5fa04b9c15b31ca16f048',
};

export function normalizeCurriculumLabel(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase('en')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\b(jss|primary)\s*(\d+)\b/g, '$1 $2')
    .replace(/\s+/g, ' ').trim();
}

export function canonicalClassName(value: string): string {
  const normalized = normalizeCurriculumLabel(value).replace(/\s/g, '');
  const known: Record<string, string> = {
    primary1: 'Primary 1',
    primary4: 'Primary 4',
    primary5: 'Primary 5',
    jss1: 'JSS 1',
    jss2: 'JSS 2',
  };
  const result = known[normalized];
  if (!result) throw new Error('Unsupported NERDC class label: ' + value);
  return result;
}

export function canonicalSubjectName(sourceId: SourceId, sourceSubject: string): string {
  if (sourceId === 'P4_CRS') return 'CRS';
  return sourceSubject;
}

export function schoolCodeForClass(className: string): 'primary' | 'secondary' {
  return /^Primary\s/i.test(className) ? 'primary' : 'secondary';
}

export function sourceMaterialFor(document: SourceDocument, topic: SourceTopic): string {
  if (!topic.source_material?.trim() || topic.source_material.length > 24000) {
    throw new Error('Invalid or oversized source material for "' + topic.topic + '".');
  }
  const material = [
    'OFFICIAL NERDC CURRICULUM SOURCE',
    'Document: ' + document.source_title,
    'Edition: ' + document.edition,
    'Class: ' + topic.class,
    'Subject: ' + topic.subject,
    'Theme: ' + (topic.theme || 'Not separately recorded'),
    'Topic: ' + topic.topic,
    'Official TOC page: ' + topic.official_page,
    'PDF printed page: ' + (topic.pdf_printed_page || 'Not captured'),
    'PDF physical page index: ' + (topic.pdf_page_index ?? (topic.pdf_physical_page ? topic.pdf_physical_page - 1 : 'Not captured')),
    'Learning outcome: ' + topic.pdf_learning_outcome,
    'Official source URL: ' + document.source_url,
    'Verified source PDF SHA-256: ' + document.binary_sha256,
    '',
    'EXTRACTED OFFICIAL TOPIC CONTENT',
    topic.source_material.trim(),
  ].join('\n');
  if (material.length > 24000) {
    throw new Error('Source material exceeds lesson-grounding limit for "' + topic.topic + '".');
  }
  return material;
}

export function classifyExistingPackage(
  existing: ExistingPackage | null,
  document: SourceDocument,
  schoolCode: string,
  className: string,
  subjectName: string,
): 'ready_to_stage' | 'already_staged' | 'already_active' | 'source_version_conflict' {
  if (!existing) return 'ready_to_stage';
  if (
    existing.school_code !== schoolCode ||
    existing.class_name !== className ||
    existing.subject_name !== subjectName ||
    existing.source_id !== document.source_id ||
    existing.source_title !== document.source_title ||
    existing.edition !== document.edition ||
    existing.source_url !== document.source_url ||
    existing.source_sha256 !== document.binary_sha256 ||
    existing.topic_count !== document.topic_count
  ) return 'source_version_conflict';
  if (existing.status === 'ACTIVE') return 'already_active';
  if (existing.status === 'STAGED') return 'already_staged';
  return 'source_version_conflict';
}

export function classifyExistingStagedTopics(
  document: SourceDocument,
  existingTopics: ExistingStagedTopic[],
): 'all_topics_match' | 'topic_count_conflict' | 'topic_content_conflict' {
  if (existingTopics.length !== document.topics.length) return 'topic_count_conflict';
  for (let i = 0; i < document.topics.length; i++) {
    const source = document.topics[i];
    const existing = existingTopics.find(topic => topic.topic_index === i + 1);
    if (!existing) return 'topic_count_conflict';
    if (
      existing.title !== source.topic ||
      existing.theme !== (source.theme || null) ||
      existing.official_page !== String(source.official_page) ||
      existing.pdf_printed_page !== (source.pdf_printed_page || null) ||
      existing.pdf_page_index !== (source.pdf_page_index ?? (source.pdf_physical_page ? source.pdf_physical_page - 1 : null)) ||
      existing.learning_outcome !== source.pdf_learning_outcome ||
      existing.registered_learning_outcome !== (source.registered_learning_outcome || null) ||
      existing.source_material !== sourceMaterialFor(document, source)
    ) return 'topic_content_conflict';
  }
  return 'all_topics_match';
}

export function parseArgs(argv: string[]) {
  const apply = argv.includes('--apply');
  if (argv.includes('--activate-package')) {
    throw new Error('Package activation is disabled in this staging-only increment; it requires a separate reviewed approval workflow.');
  }
  const dirIndex = argv.indexOf('--source-dir');
  const sourceDir = dirIndex >= 0 ? argv[dirIndex + 1] : '../docs/curriculum/nerdc-source-material';
  if (!sourceDir || sourceDir.startsWith('--')) throw new Error('--source-dir requires a directory path.');
  return { apply, sourceDir: path.resolve(process.cwd(), sourceDir) };
}

export async function readDocuments(sourceDir: string): Promise<SourceDocument[]> {
  const documents: SourceDocument[] = [];
  for (const sourceId of SOURCES) {
    const raw = await readFile(path.join(sourceDir, sourceId + '.json'), 'utf8');
    const doc = JSON.parse(raw) as SourceDocument;
    const expected = EXPECTED_SOURCE_IDENTITY[sourceId];
    if (
      doc.schema_version !== 'nerdc-topic-source-material-v1' ||
      doc.source_id !== sourceId ||
      doc.class !== expected.class ||
      doc.subject !== expected.subject ||
      !(/^https:\/\/lmis\.nerdcportals\.com\.ng\//.test(doc.source_url) ||
        (sourceId === 'P4_ENGLISH' && doc.source_url === 'OWNER_UPLOADED_2026-12-19 (original portal file number not stated)') ||
        (sourceId === 'P4_MATHEMATICS' && doc.source_url === 'OWNER_UPLOADED_2026-12-22 (original portal file number not stated)')) ||
      doc.binary_sha256 !== EXPECTED_SOURCE_SHA256[sourceId] ||
      !Array.isArray(doc.topics) ||
      doc.topic_count !== doc.topics.length
    ) throw new Error('Source bundle identity/provenance validation failed: ' + sourceId);
    if (doc.topics.some(topic =>
      topic.class !== doc.class ||
      topic.subject !== doc.subject ||
      !topic.topic?.trim() ||
      !topic.official_page?.trim() ||
      !topic.pdf_learning_outcome?.trim() ||
      !topic.source_material?.trim()
    )) throw new Error('Topic identity/outcome validation failed: ' + sourceId);
    documents.push(doc);
  }
  return documents;
}

async function readExistingPackage(client: any, sourceId: string, sha256: string): Promise<ExistingPackage | null> {
  const result = await client.query(
    'SELECT id, school_code, class_name, subject_name, source_id, source_title, edition, source_url, source_sha256, topic_count, status FROM nerdc_curriculum_packages WHERE source_id=$1 AND source_sha256=$2',
    [sourceId, sha256],
  );
  return (result.rows[0] as ExistingPackage | undefined) ?? null;
}

async function stageDocuments(client: any, documents: SourceDocument[], apply: boolean) {
  const report: Array<Record<string, unknown>> = [];
  for (const document of documents) {
    let currentPackageId: number | null = null;
    const schoolCode = schoolCodeForClass(document.class);
    const className = canonicalClassName(document.class);
    const subjectName = canonicalSubjectName(document.source_id, document.subject);
    const existing = await readExistingPackage(client, document.source_id, document.binary_sha256);
    const classification = classifyExistingPackage(existing, document, schoolCode, className, subjectName);
    let status: string = classification;
    if (existing && (classification === 'already_staged' || classification === 'already_active')) {
      const result = await client.query(
        'SELECT topic_index, title, theme, official_page, pdf_printed_page, pdf_page_index, learning_outcome, registered_learning_outcome, source_material, topic_id FROM nerdc_curriculum_topics WHERE package_id=$1 ORDER BY topic_index',
        [existing.id],
      );
      const topicState = classifyExistingStagedTopics(document, result.rows as ExistingStagedTopic[]);
      status = topicState === 'all_topics_match' ? classification : topicState;
    } else if (apply && classification === 'ready_to_stage') {
      const result = await client.query(
        'INSERT INTO nerdc_curriculum_packages (school_code, class_name, subject_name, source_id, source_title, edition, source_url, source_sha256, topic_count, status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id',
        [schoolCode, className, subjectName, document.source_id, document.source_title, document.edition, document.source_url, document.binary_sha256, document.topic_count, 'STAGED'],
      );
      const packageId = Number(result.rows[0].id);
      currentPackageId = packageId;
      for (const [index, topic] of document.topics.entries()) {
        await client.query(
          'INSERT INTO nerdc_curriculum_topics (package_id, topic_index, title, theme, official_page, pdf_printed_page, pdf_page_index, learning_outcome, registered_learning_outcome, source_material) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
          [
            packageId, index + 1, topic.topic, topic.theme || null, String(topic.official_page),
            topic.pdf_printed_page || null, topic.pdf_page_index ?? null, topic.pdf_learning_outcome,
            topic.registered_learning_outcome || null, sourceMaterialFor(document, topic),
          ],
        );
      }
      status = 'staged';
    }
    report.push({
      source_id: document.source_id,
      class: className,
      subject: subjectName,
      topic_count: document.topic_count,
      package_id: existing?.id ?? currentPackageId,
      status,
    });
  }
  return report;
}

async function main() {
  const { apply, sourceDir } = parseArgs(process.argv.slice(2));
  if (apply && process.env.NODE_ENV === 'production' &&
      process.env.CONFIRM_NERDC_SOURCE_IMPORT !== 'I_HAVE_REVIEWED_THE_DRY_RUN') {
    throw new Error('Production staging/activation blocked. Review the dry-run report, then set CONFIRM_NERDC_SOURCE_IMPORT=I_HAVE_REVIEWED_THE_DRY_RUN explicitly.');
  }
  const documents = await readDocuments(sourceDir);
  const output = apply
    ? await withTransaction((client: any) => stageDocuments(client, documents, true))
    : await stageDocuments({ query: (sql: string, params: unknown[]) => pool.query(sql, params) }, documents, false);
  console.log(JSON.stringify({
    mode: apply ? 'STAGE_PACKAGES' : 'DRY_RUN_READ_ONLY',
    result: output,
  }, null, 2));
  await pool.end();
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(async error => {
    console.error('[nerdc-source-stage]', error);
    await pool.end().catch(() => undefined);
    process.exitCode = 1;
  });
}
