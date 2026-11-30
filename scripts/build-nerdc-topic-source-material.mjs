import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const value = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
};
const textDir = value('--text-dir', '');
const outputDir = value('--output-dir', 'docs/curriculum/nerdc-source-material');
if (!textDir) throw new Error('Usage: node scripts/build-nerdc-topic-source-material.mjs --text-dir <directory> [--output-dir <directory>]');

function parseCsv(source) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { field += '"'; i++; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && field.length === 0) quoted = true;
    else if (char === ',') { row.push(field); field = ''; }
    else if (char === '\n') { row.push(field); if (row.some(value => value.length)) rows.push(row); row = []; field = ''; }
    else if (char !== '\r') field += char;
  }
  if (field.length || row.length) { row.push(field); if (row.some(value => value.length)) rows.push(row); }
  return rows;
}

const normalize = value => value.normalize('NFKC').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();

function containsTopicTitle(block, topic) {
  const ignored = new Set(['a', 'an', 'and', 'are', 'as', 'at', 'by', 'for', 'from', 'in', 'into', 'of', 'on', 'or', 'the', 'to', 'with']);
  const wanted = normalize(topic).split(' ').filter(word => !ignored.has(word));
  const available = normalize(block).split(' ');
  if (wanted.length === 0) return false;
  let cursor = 0;
  for (const word of wanted) {
    const found = available.indexOf(word, cursor);
    if (found < 0) return false;
    cursor = found + 1;
  }
  return true;
}

function sourceHeadingFor(sourceId, topic, officialPage) {
  if (sourceId === 'JSS2_ENGLISH' && officialPage === '18') return 'Reading and Appreciating class-appropriate plays';
  if (sourceId === 'JSS2_ENGLISH' && officialPage === '19') return 'Skit-making';
  return topic;
}

function extractTopicBlocks(source) {
  const matches = [...source.matchAll(/^\s*Learning\s+Outcome\s*:/gim)];
  return matches.map((match, index) => {
    const end = index + 1 < matches.length ? matches[index + 1].index : source.length;
    return source.slice(match.index, end).trim();
  });
}

const sources = [
  { id: 'P1_CCA', csv: 'docs/curriculum/primary1-6/NERDC_PRIMARY1_CCA_TOC.csv', count: 16 },
  { id: 'P4_CRS', csv: 'docs/curriculum/primary1-6/NERDC_PRIMARY4_CRS_TOPICS_OUTCOMES.csv', count: 11 },
  { id: 'JSS1_PHE', csv: 'docs/curriculum/secondary/jss1/NERDC_JSS1_PHE_TOC.csv', count: 18 },
  { id: 'JSS1_ENGLISH', csv: 'docs/curriculum/secondary/jss1/NERDC_JSS1_ENGLISH_STUDIES_TOC.csv', count: 17 },
  { id: 'JSS1_SOCIAL_CITIZENSHIP', csv: 'docs/curriculum/secondary/jss1/NERDC_JSS1_SOCIAL_AND_CITIZENSHIP_STUDIES_TOC.csv', count: 29 },
  { id: 'JSS2_NIGERIAN_HISTORY', csv: 'docs/curriculum/secondary/jss2/NERDC_JSS2_NIGERIAN_HISTORY_TOC.csv', count: 7 },
  { id: 'SS1_BIOLOGY', csv: 'docs/curriculum/secondary/ss1/NERDC_SS1_BIOLOGY_TOC.csv', count: 20 },
  { id: 'JSS2_ENGLISH', csv: 'docs/curriculum/secondary/jss2/NERDC_JSS2_ENGLISH_STUDIES_TOC.csv', count: 20 },
  { id: 'SS1_ENGLISH', csv: 'docs/curriculum/secondary/ss1/NERDC_SS1_ENGLISH_LANGUAGE_TOC.csv', count: 40 },
  { id: 'SS1_DIGITAL_TECHNOLOGIES', csv: 'docs/curriculum/secondary/ss1/NERDC_SS1_DIGITAL_TECHNOLOGIES_TOC.csv', count: 17 },
  { id: 'SS2_VISUAL_ARTS', csv: 'docs/curriculum/secondary/ss2/NERDC_SS2_VISUAL_ARTS_TOC.csv', count: 22 },
];

mkdirSync(outputDir, { recursive: true });
const audit = [];
for (const source of sources) {
  const rows = parseCsv(readFileSync(source.csv, 'utf8'));
  const [header, ...data] = rows;
  const index = Object.fromEntries(header.map((name, position) => [name, position]));
  if (data.length !== source.count) throw new Error(`${source.id}: CSV has ${data.length} topics; expected ${source.count}`);
  const pdfText = readFileSync(path.join(textDir, `${source.id}.txt`), 'utf8');
  const blocks = extractTopicBlocks(pdfText);
  const validOffsets = [];
  for (let offset = 0; offset <= blocks.length - data.length; offset++) {
    const matchesInOrder = data.every((row, position) =>
      containsTopicTitle(blocks[offset + position], sourceHeadingFor(source.id, row[index.topic], row[index.official_page])),
    );
    if (matchesInOrder) validOffsets.push(offset);
  }
  if (validOffsets.length !== 1) {
    const preview = blocks.map((block, index) =>
      String(index + 1) + ': ' + block.slice(0, 1400).replace(/\s+/g, ' ')
    ).join('\n');
    const focusedBlock = source.id === 'SS1_ENGLISH' ? `\nSS1_ENGLISH block 14 detail: ${blocks[13]?.slice(0, 6000).replace(/\\s+/g, ' ') ?? 'missing'}` : '';
    throw new Error(`${source.id}: expected one unambiguous ordered mapping for ${data.length} topics across ${blocks.length} learning-outcome blocks; valid offsets: ${validOffsets.join(', ') || 'none'}. Refusing positional guessing. Block preview:\n${preview}${focusedBlock}`);
  }
  const offset = validOffsets[0];
  const usedBlockIndices = new Set(data.map((_, position) => offset + position));
  const topics = data.map((row, position) => {
    const blockIndex = offset + position;
    const block = blocks[blockIndex];
    const topic = row[index.topic];
    const outcomeMatch = block.match(/^\s*Learning\s+Outcome\s*:\s*([^\r\n]+)/im);
    const pdfOutcome = outcomeMatch?.[1]?.trim() ?? '';
    if (!pdfOutcome) throw new Error(`${source.id}: missing PDF learning outcome for ${topic}`);
    return {
      class: row[index.class],
      subject: row[index.subject],
      theme: row[index.theme],
      topic,
      source_heading: sourceHeadingFor(source.id, topic, row[index.official_page]),
      official_page: row[index.official_page],
      registered_learning_outcome: row[index.learning_outcome] ?? '',
      pdf_learning_outcome: pdfOutcome,
      source_material: block,
      source_block_index: blockIndex + 1,
    };
  });
  const unmappedBlocks = blocks.map((sourceMaterial, blockIndex) => ({
    source_block_index: blockIndex + 1,
    source_material: sourceMaterial,
  })).filter(block => !usedBlockIndices.has(block.source_block_index - 1));

  const metadata = data[0];
  const document = {
    schema_version: 'nerdc-topic-source-material-v1',
    source_id: source.id,
    class: metadata[index.class],
    subject: metadata[index.subject],
    source_title: metadata[index.source_title],
    edition: metadata[index.edition],
    source_url: metadata[index.source_url],
    binary_sha256: metadata[index.binary_sha256],
    extraction_method: 'pdftotext -layout; TOC topics are mapped in source order only when exactly one contiguous offset matches every topic title; unmatched PDF blocks are preserved separately for review',
    topic_count: topics.length,
    extracted_block_count: blocks.length,
    unmapped_block_count: unmappedBlocks.length,
    topics,
    unmapped_blocks: unmappedBlocks,
  };
  const outputPath = path.join(outputDir, `${source.id}.json`);
  writeFileSync(outputPath, JSON.stringify(document, null, 2) + '\n');
  audit.push({ source_id: source.id, class: document.class, subject: document.subject, topic_count: topics.length, extracted_block_count: blocks.length, unmapped_block_count: unmappedBlocks.length, binary_sha256: document.binary_sha256, output: outputPath });
}

writeFileSync(path.join(outputDir, 'NERDC_TOPIC_SOURCE_MATERIAL_AUDIT.json'), JSON.stringify({
  schema_version: 'nerdc-topic-source-material-audit-v1',
  generated_at: new Date().toISOString(),
  source_count: audit.length,
  topic_count: audit.reduce((sum, source) => sum + source.topic_count, 0),
  extracted_block_count: audit.reduce((sum, source) => sum + source.extracted_block_count, 0),
  unmapped_block_count: audit.reduce((sum, source) => sum + source.unmapped_block_count, 0),
  sources: audit,
}, null, 2) + '\n');
console.log(`Generated ${audit.length} source-material files for ${audit.reduce((sum, source) => sum + source.topic_count, 0)} topics.`);
