/**
 * Import verified NERDC topic source extracts into the existing topics.source_reference
 * field consumed by /learning/topics/:id/lesson.
 *
 * Default mode is READ-ONLY. Every write requires --apply and
 * CONFIRM_NERDC_SOURCE_IMPORT=I_HAVE_REVIEWED_THE_DRY_RUN.
 *
 * Usage from backend/:
 *   npx tsx src/db/importNerdcSourceMaterial.ts --source-dir ../docs/curriculum/nerdc-source-material
 *   CONFIRM_NERDC_SOURCE_IMPORT=I_HAVE_REVIEWED_THE_DRY_RUN npx tsx src/db/importNerdcSourceMaterial.ts --apply --source-dir ../docs/curriculum/nerdc-source-material
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { pool, withTransaction } from './pool.js';

const SOURCES = [
  'P1_CCA',
  'P4_CRS',
  'P4_BDL',
  'JSS1_PHE',
  'JSS1_CRS',
  'JSS1_ENGLISH',
  'JSS1_SOCIAL_CITIZENSHIP',
  'JSS2_NIGERIAN_HISTORY',
  'SS1_BIOLOGY',
  'JSS2_ENGLISH',
  'SS1_ENGLISH',
  'SS1_DIGITAL_TECHNOLOGIES',
  'SS2_VISUAL_ARTS',
] as const;

const EXPECTED_SOURCE_IDENTITY: Record<(typeof SOURCES)[number], { class: string; subject: string }> = {
  P1_CCA: { class: 'Primary 1', subject: 'Cultural & Creative Arts' },
  P4_CRS: { class: 'Primary 4', subject: 'Christian Religious Studies' },
  P4_BDL: { class: 'Primary 4', subject: 'Basic Digital Literacy' },
  JSS1_CRS: { class: 'JSS1', subject: 'CRS' },
  JSS1_PHE: { class: 'JSS1', subject: 'Physical & Health Education' },
  JSS1_ENGLISH: { class: 'JSS1', subject: 'English Studies' },
  JSS1_SOCIAL_CITIZENSHIP: { class: 'JSS1', subject: 'Social and Citizenship Studies' },
  JSS2_NIGERIAN_HISTORY: { class: 'JSS2', subject: 'Nigerian History' },
  SS1_BIOLOGY: { class: 'SS1', subject: 'Biology' },
  JSS2_ENGLISH: { class: 'JSS2', subject: 'English Studies' },
  SS1_ENGLISH: { class: 'SS1', subject: 'English Language' },
  SS1_DIGITAL_TECHNOLOGIES: { class: 'SS1', subject: 'Digital Technologies' },
  SS2_VISUAL_ARTS: { class: 'SS2', subject: 'Visual Arts' },
};

const EXPECTED_SOURCE_SHA256: Record<(typeof SOURCES)[number], string> = {
  P1_CCA: '14401149d1dd2249f1e443d40d771be2bf99dd83ce7536163311cfc2cc0bbe3b',
  P4_CRS: 'e446b1a7c6adae310d520cc4696de4a060a4b9260391ed05e4c3771866e3f3bc',
  P4_BDL: 'beb64ca447ee992ad20cdbc052536e0201372d38346814543d1d9fd58558f82d',
  JSS1_PHE: 'ad9529230f2ddedb64c35accfdd3b00f5f9967626ff4f987360b23d4e8dfc18a',
  JSS1_CRS: '6c465aa9d01935c6956ac897fd91066aa112a6e94b9e926e9e6c3a91b2995f2b',
  JSS1_ENGLISH: 'b7d866a706627d80429a88c0c35654a3138605d8b764d3d57e87f073085673b5',
  JSS1_SOCIAL_CITIZENSHIP: 'f5ec1c33caf64ebc5cac6bd8cc1de00dff5414007dbc734f2127c490ef413aab',
  JSS2_NIGERIAN_HISTORY: 'c38882f938eb5bf2e9ffe31b0496f612270f72d5e3e5fa04b9c15b31ca16f048',
  SS1_BIOLOGY: '7ad0d6d5391e823d618d929267086845ba8bd2742678750a40daa887276a0dbe',
  JSS2_ENGLISH: '4f845ccc7fffe91185b14488bdb3c3763dd9cb978ed29d98a085a66732c00037',
  SS1_ENGLISH: '8aa3b6cbfbc53bb9953d0a5bcc86f736cae2b929280f89bfe40a96f7dd68d709',
  SS1_DIGITAL_TECHNOLOGIES: '9c7f58956e0f6e32c7b4bd073ea5e536765912538bee525bccaee74212852f36',
  SS2_VISUAL_ARTS: 'd8ecad74842bde568f9906d262286de15abea3b1826f32763acae30bb16eda66',
};

type SourceTopic = {
  class: string;
  subject: string;
  theme?: string;
  topic: string;
  source_heading?: string;
  official_page: string;
  pdf_printed_page?: string | null;
  pdf_page_index?: number;
  registered_learning_outcome: string;
  pdf_learning_outcome: string;
  source_material: string;
};
type SourceDocument = {
  schema_version: string;
  source_id: string;
  class: string;
  subject: string;
  source_title: string;
  edition: string;
  source_url: string;
  binary_sha256: string;
  topic_count: number;
  topics: SourceTopic[];
};
type DbTopic = {
  id: number;
  title: string;
  class_name: string | null;
  subject_name: string;
  term_label: string | null;
  source_reference: string | null;
};

export function normalizeCurriculumLabel(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase('en')
    .replace(/[^\p{L}\p{N}]+/gu, '').trim();
}

export function expectedSchoolCode(className: string): 'primary' | 'secondary' {
  return /^primary\s/i.test(className) ? 'primary' : 'secondary';
}

export function sourceReferenceFor(document: SourceDocument, topic: SourceTopic): string {
  if (!topic.source_material?.trim() || topic.source_material.length > 24000) {
    throw new Error(`Invalid or oversized source material for "${topic.topic}".`);
  }
  const reference = [
    'OFFICIAL NERDC CURRICULUM SOURCE',
    `Document: ${document.source_title}`,
    `Edition: ${document.edition}`,
    `Class: ${topic.class}`,
    `Subject: ${topic.subject}`,
    `Theme: ${topic.theme ?? 'Not separately recorded'}`,
    `Canonical TOC topic: ${topic.topic}`,
    `Detailed PDF topic heading: ${topic.source_heading ?? topic.topic}`,
    `Official NERDC TOC page: ${topic.official_page}`,
    `PDF printed page: ${topic.pdf_printed_page ?? 'not separately readable'}`,
    `PDF file page index: ${topic.pdf_page_index ?? 'not recorded'}`,
    `Learning outcome: ${topic.pdf_learning_outcome}`,
    `Official source URL: ${document.source_url}`,
    `Verified source PDF SHA-256: ${document.binary_sha256}`,
    '',
    'EXTRACTED OFFICIAL TOPIC CONTENT',
    topic.source_material.trim(),
  ].join('\n');
  if (reference.length > 24000) throw new Error(`Source reference exceeds lesson grounding limit for "${topic.topic}".`);
  return reference;
}

export function classifySourceTopic(
  source: SourceTopic,
  candidates: DbTopic[],
  document: SourceDocument,
): { status: string; candidate?: DbTopic; sourceReference?: string } {
  const exact = candidates.filter(row =>
    row.class_name !== null && normalizeCurriculumLabel(row.class_name) === normalizeCurriculumLabel(source.class) &&
    normalizeCurriculumLabel(row.subject_name) === normalizeCurriculumLabel(source.subject) &&
    normalizeCurriculumLabel(row.title) === normalizeCurriculumLabel(source.topic),
  );
  if (exact.length === 0) return { status: 'no_exact_database_match' };
  if (exact.length > 1) return { status: 'ambiguous_multiple_terms_or_duplicate_topics' };
  const candidate = exact[0];
  const sourceReference = sourceReferenceFor(document, source);
  if (candidate.source_reference?.trim() === sourceReference) {
    return { status: 'already_imported', candidate, sourceReference };
  }
  if (candidate.source_reference?.trim()) {
    return { status: 'existing_source_reference_conflict', candidate };
  }
  return { status: 'ready_to_import', candidate, sourceReference };
}

function parseArgs(argv: string[]) {
  const apply = argv.includes('--apply');
  const dirIndex = argv.indexOf('--source-dir');
  const sourceDir = dirIndex >= 0 ? argv[dirIndex + 1] : '../docs/curriculum/nerdc-source-material';
  if (!sourceDir || sourceDir.startsWith('--')) throw new Error('--source-dir requires a directory path.');
  return { apply, sourceDir: path.resolve(process.cwd(), sourceDir) };
}

async function readDocuments(sourceDir: string): Promise<SourceDocument[]> {
  const documents: SourceDocument[] = [];
  for (const sourceId of SOURCES) {
    const raw = await readFile(path.join(sourceDir, `${sourceId}.json`), 'utf8');
    const doc = JSON.parse(raw) as SourceDocument;
    const expectedIdentity = EXPECTED_SOURCE_IDENTITY[sourceId];
    if (doc.schema_version !== 'nerdc-topic-source-material-v1' || doc.source_id !== sourceId ||
        doc.class !== expectedIdentity.class || doc.subject !== expectedIdentity.subject ||
        !/^https:\/\/lmis\.nerdcportals\.com\.ng\//.test(doc.source_url) ||
        doc.binary_sha256 !== EXPECTED_SOURCE_SHA256[sourceId] ||
        !Array.isArray(doc.topics) || doc.topic_count !== doc.topics.length) {
      throw new Error(`Source bundle identity/provenance validation failed: ${sourceId}`);
    }
    if (doc.topics.some(topic => topic.class !== doc.class || topic.subject !== doc.subject ||
        !topic.topic?.trim() || !topic.pdf_learning_outcome?.trim())) {
      throw new Error(`Topic identity/outcome validation failed: ${sourceId}`);
    }
    documents.push(doc);
  }
  return documents;
}

async function main() {
  const { apply, sourceDir } = parseArgs(process.argv.slice(2));
  if (apply && process.env.CONFIRM_NERDC_SOURCE_IMPORT !== 'I_HAVE_REVIEWED_THE_DRY_RUN') {
    throw new Error('Import writes blocked. Review the dry-run report, then set CONFIRM_NERDC_SOURCE_IMPORT=I_HAVE_REVIEWED_THE_DRY_RUN explicitly.');
  }

  const documents = await readDocuments(sourceDir);
  const report: Array<Record<string, unknown>> = [];
  const operation = async (client: any) => {
    for (const doc of documents) {
      const schoolCode = expectedSchoolCode(doc.class);
      const normalizedClass = normalizeCurriculumLabel(doc.class);
      const normalizedSubject = normalizeCurriculumLabel(doc.subject);
      const lockClause = apply ? ' FOR UPDATE OF t' : '';
      const { rows } = await client.query(
        `SELECT t.id, t.title, t.class_name, (to_jsonb(t)->>'term_label') AS term_label,
                t.source_reference, s.name AS subject_name
           FROM topics t JOIN subjects s ON s.id=t.subject_id
          WHERE t.school_code=$1
            AND regexp_replace(lower(btrim(t.class_name)), '[^[:alnum:]]', '', 'g')=$2
            AND regexp_replace(lower(btrim(s.name)), '[^[:alnum:]]', '', 'g')=$3${lockClause}`,
        [schoolCode, normalizedClass, normalizedSubject],
      );
      const candidates = rows as DbTopic[];
      for (const topic of doc.topics) {
        const result = classifySourceTopic(topic, candidates, doc);
        let status = result.status;
        if (apply && status === 'ready_to_import' && result.candidate && result.sourceReference) {
          const updated = await client.query(
            `UPDATE topics SET source_reference=$2
              WHERE id=$1 AND (source_reference IS NULL OR btrim(source_reference)='')
              RETURNING id`,
            [result.candidate.id, result.sourceReference],
          );
          status = updated.rowCount === 1 ? 'imported' : 'concurrent_source_reference_conflict';
        }
        report.push({
          source_id: doc.source_id,
          class: doc.class,
          subject: doc.subject,
          topic: topic.topic,
          database_topic_id: result.candidate?.id ?? null,
          database_term: result.candidate?.term_label ?? null,
          status,
        });
      }
    }
  };

  if (apply) await withTransaction(operation);
  else {
    // Explicit read-only path; no transaction is opened for writes and no mutation SQL is executed.
    await operation({ query: (sql: string, params: unknown[]) => pool.query(sql, params) });
  }

  const counts = report.reduce<Record<string, number>>((acc, row) => {
    const status = String(row.status);
    acc[status] = (acc[status] ?? 0) + 1;
    return acc;
  }, {});
  console.log(JSON.stringify({
    mode: apply ? 'APPLY' : 'DRY_RUN_READ_ONLY',
    source_count: documents.length,
    topic_count: report.length,
    status_counts: counts,
    records: report,
  }, null, 2));
  await pool.end();
  if (!apply && (counts.no_exact_database_match || counts.ambiguous_multiple_terms_or_duplicate_topics || counts.existing_source_reference_conflict)) {
    console.log('Review unmatched, ambiguous and conflicting rows. No records were changed.');
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(async error => {
    console.error('[nerdc-source-import]', error);
    await pool.end().catch(() => undefined);
    process.exitCode = 1;
  });
}
