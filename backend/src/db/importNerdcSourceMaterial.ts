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

const ACTIVATABLE_SOURCE_IDS = new Set([
  'JSS1_CRS',
  'JSS1_PHE',
  'JSS1_SOCIAL_CITIZENSHIP',
]);

const SOURCES = [
  'P1_CCA',
  'P1_ENGLISH',
  'P1_MATHEMATICS',
  'P1_YORUBA',
  'P1_IGBO',
  'P1_HAUSA',
  'P1_BASIC_SCIENCE',
  'P1_PHYSICAL_HEALTH_EDUCATION',
  'P1_CRS',
  'P1_ISLAMIC_STUDIES',
  'P1_ARABIC',
  'P1_SOCIAL_CITIZENSHIP_STUDIES',
  'P1_NIGERIAN_HISTORY',
  'P2_ENGLISH',
  'P2_MATHEMATICS',
  'P2_YORUBA',
  'P2_HAUSA',
  'P2_NIGERIAN_HISTORY',
  'P2_ISLAMIC_STUDIES',
  'P2_CRS',
  'P2_PHE',
  'P2_BASIC_SCIENCE',
  'P4_CRS',
  'P4_ENGLISH',
  'P4_MATHEMATICS',
  'JSS1_PHE',
  'JSS1_CRS',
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
  pdf_physical_page?: number | null;
  registered_learning_outcome?: string;
  pdf_learning_outcome: string;
  source_material: string;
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
  mapped_topic_count?: number;
  unresolved_topic_count?: number;
  unresolved_topics?: Array<{
    source_id: string;
    topic: string;
    official_page: string;
    match_title: string;
    reason: 'NO_EXACT_TOPIC_HEADING_MATCH' | 'AMBIGUOUS_TOPIC_HEADING_MATCH' | 'INSUFFICIENT_SOURCE_MATERIAL';
    source_material_character_count?: number;
    matching_pdf_page_count: number;
    exact_printed_page_match_count: number;
    previous_printed_page_match_count: number;
    next_printed_page_match_count: number;
  }>;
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
  id?: number;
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
  P1_ENGLISH: { class: 'Primary 1', subject: 'English Studies' },
  P1_MATHEMATICS: { class: 'Primary 1', subject: 'Mathematics' },
  P1_YORUBA: { class: 'Primary 1', subject: 'Nigerian Languages — Yoruba' },
  P1_IGBO: { class: 'Primary 1', subject: 'Nigerian Languages — Igbo' },
  P1_HAUSA: { class: 'Primary 1', subject: 'Nigerian Languages — Hausa' },
  P1_BASIC_SCIENCE: { class: 'Primary 1', subject: 'Basic Science' },
  P1_PHYSICAL_HEALTH_EDUCATION: { class: 'Primary 1', subject: 'Physical and Health Education' },
  P1_CRS: { class: 'Primary 1', subject: 'Christian Religious Studies' },
  P1_ISLAMIC_STUDIES: { class: 'Primary 1', subject: 'Islamic Studies' },
  P1_ARABIC: { class: 'Primary 1', subject: 'Arabic Language (Optional)' },
  P1_SOCIAL_CITIZENSHIP_STUDIES: { class: 'Primary 1', subject: 'Social and Citizenship Studies' },
  P1_NIGERIAN_HISTORY: { class: 'Primary 1', subject: 'Nigerian History' },
  P2_ENGLISH: { class: 'Primary 2', subject: 'English Studies' },
  P2_MATHEMATICS: { class: 'Primary 2', subject: 'Mathematics' },
  P2_YORUBA: { class: 'Primary 2', subject: 'Nigerian Languages — Yoruba' },
  P2_HAUSA: { class: 'Primary 2', subject: 'Nigerian Languages — Hausa' },
  P2_NIGERIAN_HISTORY: { class: 'Primary 2', subject: 'Nigerian History' },
  P2_ISLAMIC_STUDIES: { class: 'Primary 2', subject: 'Islamic Studies (IRK)' },
  P2_CRS: { class: 'Primary 2', subject: 'Christian Religious Studies' },
  P2_PHE: { class: 'Primary 2', subject: 'Physical & Health Education' },
  P2_BASIC_SCIENCE: { class: 'Primary 2', subject: 'Basic Science' },
  P4_CRS: { class: 'Primary 4', subject: 'Christian Religious Studies' },
  P4_ENGLISH: { class: 'Primary 4', subject: 'English Studies' },
  P4_MATHEMATICS: { class: 'Primary 4', subject: 'Mathematics' },
  JSS1_PHE: { class: 'JSS1', subject: 'Physical & Health Education' },
  JSS1_CRS: { class: 'JSS1', subject: 'CRS' },
  JSS1_ENGLISH: { class: 'JSS1', subject: 'English Studies' },
  JSS1_SOCIAL_CITIZENSHIP: { class: 'JSS1', subject: 'Social and Citizenship Studies' },
  JSS2_NIGERIAN_HISTORY: { class: 'JSS2', subject: 'Nigerian History' },
};

const EXPECTED_SOURCE_SHA256: Record<SourceId, string> = {
  P1_CCA: '14401149d1dd2249f1e443d40d771be2bf99dd83ce7536163311cfc2cc0bbe3b',
  P1_ENGLISH: '3a70834c94502d645a53f5ab00737e9492eba15564eb2071e2ead04307843253',
  P1_MATHEMATICS: 'fc2c4084a2d8657c8c973d9edc6ee29dfaf52edaf93490f347ea6448ef34c7bb',
  P1_YORUBA: '34bd37d7df722948e834679752d1a80ca1db67e54c020a6b881e9f062d5eda89',
  P1_IGBO: '2a39b8153b2cacac24f9ba1c426a88c2e0ff9ee46c7842918b8f7d0840aedea9',
  P1_HAUSA: '59d020b7f049f1b466fee02da7b080c377d9cec34fd5a23871d6311a7cd2e76e',
  P1_BASIC_SCIENCE: '8b74b33aa464eedc40059efb75eef127d6fbed9ed68a2f7cd621f6cb1262a0ef',
  P1_PHYSICAL_HEALTH_EDUCATION: '7d8279146d054418a28e227d07c95a7176c1331a08cba66a92c182521f77761b',
  P1_CRS: 'c2e7cd753e86a204fbc83db5fc551c5d9654a17808025ec102302d0be5e626a2',
  P1_ISLAMIC_STUDIES: 'fee8a091d21fccd9386b6da1224af07e7aa6a3939dd6145b92fdebadfbe3cec0',
  P1_ARABIC: '71ffda7cedb4ee1e171d9dbd5e37f847ef2c6db80eda4aa2c7d728a732ca158a',
  P1_SOCIAL_CITIZENSHIP_STUDIES: 'b6cee0bd4336dc1ecf3b08ab6cc69264405266d1bfe81a986c82b04ade73b6c2',
  P1_NIGERIAN_HISTORY: '30e3b44f8a00b98e3916aee219b5c696624f576b7154881b8766346a974920ad',
  P2_ENGLISH: '37c154636cfd079b0a10352697e565875e5429ecc52d913e400b30bdc5c6a736',
  P2_MATHEMATICS: 'f19f2a42729c29d8e200449c70b8fa46822dc3af6c79d63253021a6923ade695',
  P2_YORUBA: '245fe62350872478edc753fc7cdd04a2e4a23871dd894134f39ad592604b1584',
  P2_HAUSA: '21b174e7f06959a6e49a6b90b4f52c263d13db426462ae1ca8ec55f6ac6b2bb3',
  P2_NIGERIAN_HISTORY: '4f748d83467637be60c9cefa99b498f71f08ecb27bb95bc4b4869033d9ef8d11',
  P2_ISLAMIC_STUDIES: '27b1353c9726cd70f1f24ba6dddad6e2b7627afd364bbed893eac98a8142759c',
  P2_CRS: '5eb92dce6301b13d7f6d70cf80d2e2e2784357e5783733ad2da476a5f8f8efa2',
  P2_PHE: '339943bd9bac6c1675e91011b76b250d673292a6a34f3d7ea8071953f1fdebac',
  P2_BASIC_SCIENCE: '88f3c2eaa8adf7657325ae0d1d90dae7258c303d50cf7eeb7aaa774baac6922c',
  P4_CRS: 'e446b1a7c6adae310d520cc4696de4a060a4b9260391ed05e4c3771866e3f3bc',
  P4_ENGLISH: '5178716024e91a9f1b81b474d32724bbc60dbf4ec045940e621a5c3509f6e8a0',
  P4_MATHEMATICS: '88722082b7f69af82cc7a1575488a4fad3917906c30620811037a45a859e7697',
  JSS1_PHE: 'ad9529230f2ddedb64c35accfdd3b00f5f9967626ff4f987360b23d4e8dfc18a',
  JSS1_CRS: '6c465aa9d01935c6956ac897fd91066aa112a6e94b9e926e9e6c3a91b2995f2b',
  JSS1_ENGLISH: 'b7d866a706627d80429a88c0c35654a3138605d8b764d3d57e87f073085673b5',
  JSS1_SOCIAL_CITIZENSHIP: 'f5ec1c33caf64ebc5cac6bd8cc1de00dff5414007dbc734f2127c490ef413aab',
  JSS2_NIGERIAN_HISTORY: 'c38882f938eb5bf2e9ffe31b0496f612270f72d5e3e5fa04b9c15b31ca16f048',
};

const OWNER_UPLOADED_SOURCE_IDS = new Set<SourceId>(['P1_ENGLISH', 'P1_MATHEMATICS', 'P1_YORUBA', 'P1_IGBO', 'P1_HAUSA', 'P1_BASIC_SCIENCE', 'P1_PHYSICAL_HEALTH_EDUCATION', 'P1_CRS', 'P1_ISLAMIC_STUDIES', 'P1_ARABIC', 'P1_SOCIAL_CITIZENSHIP_STUDIES', 'P1_NIGERIAN_HISTORY', 'P2_ENGLISH', 'P2_MATHEMATICS', 'P2_YORUBA', 'P2_HAUSA', 'P2_NIGERIAN_HISTORY', 'P2_ISLAMIC_STUDIES', 'P2_CRS', 'P2_PHE', 'P2_BASIC_SCIENCE']);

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
    primary2: 'Primary 2',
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
  const canonical: Partial<Record<SourceId, string>> = {
    P4_CRS: 'CRS',
    P1_YORUBA: 'Yoruba', P2_YORUBA: 'Yoruba',
    P1_IGBO: 'Igbo',
    P1_HAUSA: 'Hausa', P2_HAUSA: 'Hausa',
    P1_PHYSICAL_HEALTH_EDUCATION: 'Physical & Health Education', P2_PHE: 'Physical & Health Education',
    P1_CRS: 'CRS', P2_CRS: 'CRS', JSS1_CRS: 'CRS/IRS',
    P1_ISLAMIC_STUDIES: 'Islamic Studies', P2_ISLAMIC_STUDIES: 'Islamic Studies',
    P1_ARABIC: 'Arabic Language',
  };
  return canonical[sourceId] ?? sourceSubject;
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
): 'ready_to_stage' | 'already_staged' | 'already_active' | 'source_version_conflict' | 'source_mapping_unresolved' {
  if ((document.unresolved_topic_count ?? document.unresolved_topics?.length ?? 0) > 0) return 'source_mapping_unresolved';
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
  const activatePackages: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] !== '--activate-package') continue;
    const value = argv[i + 1];
    if (!value || value.startsWith('--')) throw new Error('--activate-package requires one or more comma-separated JSS1 source IDs.');
    activatePackages.push(...value.split(',').map(item => item.trim()).filter(Boolean));
    i++;
  }
  const uniqueActivations = [...new Set(activatePackages)];
  const unsupported = uniqueActivations.filter(sourceId => !ACTIVATABLE_SOURCE_IDS.has(sourceId));
  if (unsupported.length) throw new Error('Only the requested JSS1 packages can be activated by this command: ' + unsupported.join(', '));
  if (uniqueActivations.length && !apply) throw new Error('--activate-package requires explicit --apply.');
  const dirIndex = argv.indexOf('--source-dir');
  const sourceDir = dirIndex >= 0 ? argv[dirIndex + 1] : '../docs/curriculum/nerdc-source-material';
  if (!sourceDir || sourceDir.startsWith('--')) throw new Error('--source-dir requires a directory path.');
  return { apply, sourceDir: path.resolve(process.cwd(), sourceDir), activatePackages: uniqueActivations };
}

export async function readDocuments(sourceDir: string, requestedSourceIds?: string[]): Promise<SourceDocument[]> {
  const documents: SourceDocument[] = [];
  const sourcesToRead = requestedSourceIds?.length
    ? SOURCES.filter(sourceId => requestedSourceIds.includes(sourceId))
    : SOURCES;
  if (requestedSourceIds?.some(sourceId => !sourcesToRead.includes(sourceId))) {
    throw new Error('One or more requested source IDs are not in the committed source allowlist.');
  }
  for (const sourceId of sourcesToRead) {
    const raw = await readFile(path.join(sourceDir, sourceId + '.json'), 'utf8');
    const doc = JSON.parse(raw) as SourceDocument;
    const expected = EXPECTED_SOURCE_IDENTITY[sourceId];
    if (
      doc.schema_version !== 'nerdc-topic-source-material-v1' ||
      doc.source_id !== sourceId ||
      doc.class !== expected.class ||
      doc.subject !== expected.subject ||
      !(/^https:\/\/lmis\.nerdcportals\.com\.ng\//.test(doc.source_url) || (OWNER_UPLOADED_SOURCE_IDS.has(sourceId) && /^OWNER_UPLOADED_2026-12-19/.test(doc.source_url)) ||
        (sourceId === 'P4_ENGLISH' && doc.source_url === 'OWNER_UPLOADED_2026-12-19 (original portal file number not stated)') ||
        (sourceId === 'P4_MATHEMATICS' && doc.source_url === 'OWNER_UPLOADED_2026-12-22 (original portal file number not stated)')) ||
      doc.binary_sha256 !== EXPECTED_SOURCE_SHA256[sourceId] ||
      !Array.isArray(doc.topics) ||
      (doc.unresolved_topics !== undefined && !Array.isArray(doc.unresolved_topics)) ||
      (doc.mapped_topic_count ?? doc.topics.length) !== doc.topics.length ||
      (doc.unresolved_topic_count ?? doc.unresolved_topics?.length ?? 0) !== (doc.unresolved_topics?.length ?? 0) ||
      doc.topic_count !== doc.topics.length + (doc.unresolved_topics?.length ?? 0)
    ) throw new Error('Source bundle identity/provenance validation failed: ' + sourceId);
    if ((doc.unresolved_topics ?? []).some(topic =>
      topic.source_id !== sourceId ||
      !topic.topic?.trim() ||
      !topic.official_page?.trim() ||
      !topic.match_title?.trim() ||
      !['NO_EXACT_TOPIC_HEADING_MATCH', 'AMBIGUOUS_TOPIC_HEADING_MATCH', 'INSUFFICIENT_SOURCE_MATERIAL'].includes(topic.reason) ||
      !Number.isInteger(topic.matching_pdf_page_count) ||
      topic.matching_pdf_page_count < 0 ||
      (topic.reason === 'INSUFFICIENT_SOURCE_MATERIAL' &&
        (typeof topic.source_material_character_count !== 'number' ||
         !Number.isInteger(topic.source_material_character_count) ||
         topic.source_material_character_count <= 0 ||
         topic.source_material_character_count > 500)) ||
      !Number.isInteger(topic.exact_printed_page_match_count) ||
      topic.exact_printed_page_match_count < 0 ||
      !Number.isInteger(topic.previous_printed_page_match_count) ||
      topic.previous_printed_page_match_count < 0 ||
      !Number.isInteger(topic.next_printed_page_match_count) ||
      topic.next_printed_page_match_count < 0
    )) throw new Error('Unresolved topic audit validation failed: ' + sourceId);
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

export function buildNerdcTopicActivationRows(document: SourceDocument, packageId: number, subjectId: number) {
  if (!ACTIVATABLE_SOURCE_IDS.has(document.source_id)) {
    throw new Error('This source package is not in the explicitly requested JSS1 activation set: ' + document.source_id);
  }
  const schoolCode = schoolCodeForClass(document.class);
  const className = canonicalClassName(document.class);
  const subjectName = canonicalSubjectName(document.source_id, document.subject);
  return document.topics.map((topic, index) => ({
    packageId,
    topicIndex: index + 1,
    schoolCode,
    className,
    subjectId,
    subjectName,
    termId: null,
    termLabel: null,
    orderIndex: index + 1,
    title: topic.topic,
    description: topic.registered_learning_outcome || topic.pdf_learning_outcome,
    sourceReference: sourceMaterialFor(document, topic),
    sourceFile: document.source_url,
  }));
}

export async function activateStagedPackage(client: any, document: SourceDocument) {
  if (!ACTIVATABLE_SOURCE_IDS.has(document.source_id)) {
    throw new Error('This source package is not in the explicitly requested JSS1 activation set: ' + document.source_id);
  }
  if ((document.unresolved_topic_count ?? document.unresolved_topics?.length ?? 0) !== 0) {
    throw new Error(document.source_id + ': unresolved source topics block activation.');
  }
  const schoolCode = schoolCodeForClass(document.class);
  const className = canonicalClassName(document.class);
  const subjectName = canonicalSubjectName(document.source_id, document.subject);
  const packageRow = await readExistingPackage(client, document.source_id, document.binary_sha256);
  if (!packageRow || !['STAGED', 'ACTIVE'].includes(packageRow.status)) {
    throw new Error(document.source_id + ': exact fingerprinted package must be staged before activation.');
  }
  if (classifyExistingPackage(packageRow, document, schoolCode, className, subjectName) === 'source_version_conflict') {
    throw new Error(document.source_id + ': staged package identity conflicts with the source document.');
  }
  const subjectResult = await client.query(
    'SELECT id FROM subjects WHERE school_code=$1 AND lower(trim(name))=lower(trim($2))',
    [schoolCode, subjectName],
  );
  if (subjectResult.rows.length !== 1) {
    throw new Error(document.source_id + ': expected exactly one ' + schoolCode + ' subject row for "' + subjectName + '", found ' + subjectResult.rows.length);
  }
  const subjectId = Number(subjectResult.rows[0].id);
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`nerdc-package:${schoolCode}:${className}:${subjectName}`]);
  const activeConflicts = await client.query(
    `SELECT id, source_id, source_sha256 FROM nerdc_curriculum_packages
      WHERE school_code=$1 AND class_name=$2 AND subject_name=$3 AND status='ACTIVE' AND id<>$4
      FOR UPDATE`,
    [schoolCode, className, subjectName, packageRow.id],
  );
  if (activeConflicts.rows.length) {
    throw new Error(document.source_id + ': another active package already owns this class/subject; no legacy rows were changed.');
  }
  const stagedResult = await client.query(
    `SELECT id, topic_index, title, theme, official_page, pdf_printed_page, pdf_page_index,
            learning_outcome, registered_learning_outcome, source_material, topic_id
       FROM nerdc_curriculum_topics WHERE package_id=$1 ORDER BY topic_index FOR UPDATE`,
    [packageRow.id],
  );
  const stagedTopics = stagedResult.rows as ExistingStagedTopic[];
  if (classifyExistingStagedTopics(document, stagedTopics) !== 'all_topics_match') {
    throw new Error(document.source_id + ': staged topic rows do not exactly match the fingerprinted source bundle.');
  }
  const activationRows = buildNerdcTopicActivationRows(document, packageRow.id, subjectId);
  let linked = 0;
  for (const row of activationRows) {
    const staged = stagedTopics.find(topic => topic.topic_index === row.topicIndex);
    if (!staged) throw new Error(document.source_id + ': missing staged topic index ' + row.topicIndex);
    let topicId: number;
    if (staged.topic_id != null) {
      const existingTopic = await client.query(
        `SELECT id, school_code, subject_id, class_name, term_id, term_label, order_index, title,
                description, source_reference, source_file, curriculum_source, nerdc_package_id
           FROM topics WHERE id=$1 FOR UPDATE`,
        [staged.topic_id],
      );
      const current = existingTopic.rows[0];
      if (!current || current.school_code !== row.schoolCode || Number(current.subject_id) !== row.subjectId ||
          current.class_name !== row.className || current.term_id != null || current.term_label != null ||
          Number(current.order_index) !== row.orderIndex || current.title !== row.title ||
          current.source_reference !== row.sourceReference || current.source_file !== row.sourceFile ||
          current.curriculum_source !== 'NERDC' || Number(current.nerdc_package_id) !== row.packageId) {
        throw new Error(document.source_id + ': linked topic row does not match its staged source at index ' + row.topicIndex);
      }
      topicId = Number(current.id);
    } else {
      const duplicate = await client.query(
        `SELECT id, school_code, subject_id, class_name, term_id, term_label, order_index, title,
                source_reference, source_file, curriculum_source, nerdc_package_id
           FROM topics
          WHERE nerdc_package_id=$1 AND subject_id=$2 AND class_name=$3 AND term_label IS NULL AND order_index=$4
          FOR UPDATE`,
        [row.packageId, row.subjectId, row.className, row.orderIndex],
      );
      let current = duplicate.rows[0];
      if (current && (current.school_code !== row.schoolCode || current.term_id != null ||
          current.title !== row.title || current.source_reference !== row.sourceReference ||
          current.source_file !== row.sourceFile || current.curriculum_source !== 'NERDC')) {
        throw new Error(document.source_id + ': an existing NERDC topic row conflicts at index ' + row.topicIndex);
      }
      if (!current) {
        const inserted = await client.query(
          `INSERT INTO topics
            (school_code, subject_id, class_name, term_id, term_label, order_index, title, description,
             source_reference, source_file, curriculum_source, nerdc_package_id)
           VALUES ($1,$2,$3,NULL,NULL,$4,$5,$6,$7,$8,'NERDC',$9)
           RETURNING id`,
          [row.schoolCode, row.subjectId, row.className, row.orderIndex, row.title, row.description,
           row.sourceReference, row.sourceFile, row.packageId],
        );
        current = inserted.rows[0];
      }
      topicId = Number(current.id);
      const linkedResult = await client.query(
        'UPDATE nerdc_curriculum_topics SET topic_id=$1 WHERE id=$2 AND package_id=$3 AND topic_id IS NULL RETURNING id',
        [topicId, staged.id, row.packageId],
      );
      if (linkedResult.rows.length !== 1) {
        throw new Error(document.source_id + ': staged topic link changed during activation at index ' + row.topicIndex);
      }
    }
    linked++;
  }
  const activated = await client.query(
    `UPDATE nerdc_curriculum_packages SET status='ACTIVE', updated_at=now()
      WHERE id=$1 AND status IN ('STAGED','ACTIVE') RETURNING id`,
    [packageRow.id],
  );
  if (activated.rows.length !== 1) throw new Error(document.source_id + ': package status changed during activation.');
  return {
    source_id: document.source_id,
    package_id: Number(packageRow.id),
    status: 'ACTIVE',
    linked_topic_count: linked,
    term_allocation: 'UNSPECIFIED — term_id and term_label remain NULL',
  };
}

async function main() {
  const { apply, sourceDir, activatePackages } = parseArgs(process.argv.slice(2));
  if (apply && process.env.NODE_ENV === 'production' &&
      process.env.CONFIRM_NERDC_SOURCE_IMPORT !== 'I_HAVE_REVIEWED_THE_DRY_RUN') {
    throw new Error('Production staging/activation blocked. Set CONFIRM_NERDC_SOURCE_IMPORT=I_HAVE_REVIEWED_THE_DRY_RUN after checking the read-only dry-run report.');
  }
  const documents = await readDocuments(sourceDir, activatePackages.length ? activatePackages : undefined);
  const output = apply
    ? await withTransaction(async (client: any) => {
        const staged = await stageDocuments(client, documents, true);
        const activated = [];
        for (const sourceId of activatePackages) {
          const document = documents.find(item => item.source_id === sourceId);
          if (!document) throw new Error('Requested activation source is not present: ' + sourceId);
          activated.push(await activateStagedPackage(client, document));
        }
        return { staged, activated };
      })
    : await stageDocuments({ query: (sql: string, params: unknown[]) => pool.query(sql, params) }, documents, false);
  console.log(JSON.stringify({
    mode: apply ? (activatePackages.length ? 'STAGE_AND_ACTIVATE_JSS1_PACKAGES' : 'STAGE_PACKAGES') : 'DRY_RUN_READ_ONLY',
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
