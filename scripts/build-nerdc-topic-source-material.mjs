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

function sourceLabel(block, labelPattern) {
  const match = block.match(new RegExp('^\\s*' + labelPattern + '\\s*:\\s*([^\\r\\n]+)', 'im'));
  return match?.[1]?.trim() ?? '';
}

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
  // The Primary 4 BDL PDF text layer splits the final letter of "Programming"
  // into a separate cell fragment on printed page 16; preserve the TOC title
  // while matching that exact source-layout extraction.
  if (sourceId === 'P4_BDL' && officialPage === '17' && topic === 'Programming a Game environment') return 'Programmin g a Game environment';
  if (sourceId === 'JSS2_ENGLISH' && officialPage === '18') return 'Reading and Appreciating class-appropriate plays';
  if (sourceId === 'JSS2_ENGLISH' && officialPage === '19') return 'Skit-making';
  if (sourceId === 'SS1_ENGLISH' && officialPage === '31' && topic === 'Comprehension: Cyber Security/Online Safety') return 'Comprehensio n: Cyber Security/Online Safety';
  if (sourceId === 'SS1_ENGLISH' && officialPage === '28' && topic === 'Noun Phrase') return 'Nouns Phrase';
  return topic;
}

function sourceHeadingMatchFor(sourceId, topic, officialPage) {
  if (sourceId === 'SS1_ENGLISH' && officialPage === '28' && topic === 'Noun Phrase') return 'Nouns Phrase';
  if (sourceId === 'SS1_ENGLISH' && officialPage === '14' && topic === 'Register: Entrepreneurship') {
    return 'Register: Entrepreneurs hip';
  }
  if (sourceId === 'JSS1_CRS' && officialPage === '3' && topic === 'Human Beings Share in God’s Creative Activities') {
    return 'Beings Share';
  }
  if (sourceId === 'JSS1_ENGLISH' && officialPage === '6' && topic === 'Reading Passages to Answer Literal, Inferential and Critical Questions') {
    return 'Answer Literal,';
  }
  if (sourceId === 'JSS1_ENGLISH' && officialPage === '9' && topic === 'Parts of speech: Adverbs, Conjunctions, Prepositions and Interjections') {
    return 'Parts of speech';
  }
  if (sourceId === 'JSS1_SOCIAL_CITIZENSHIP' && officialPage === '10' && topic === 'Family as a Primary Social Group') {
    return 'Family as a';
  }
  if (sourceId === 'JSS2_ENGLISH' && officialPage === '18' && topic === 'Reading and Appreciation of short plays') {
    return 'Reading and';
  }
  if (sourceId === 'JSS2_ENGLISH' && officialPage === '12' && topic === 'Sentence Types (function): Declarative, Interrogative, Imperative (command) and Exclamatory') {
    return 'Sentence Types';
  }
  if (sourceId === 'SS1_ENGLISH' && officialPage === '13' && topic === 'Registers (Houses and homes, Family Relations, Medicine, Banking, Law)') {
    return 'Registers';
  }
  if (sourceId === 'SS1_ENGLISH' && officialPage === '29' && topic === 'Comprehension: Reading to Identify the writer’s mood, tone and purpose and the relationship between purpose and tone') {
    return 'Comprehensio';
  }
  if (sourceId === 'SS1_ENGLISH' && officialPage === '33' && topic === 'Digital Communication (communication on the social media )') {
    return 'Digital Communicatio';
  }
  if (sourceId === 'SS1_ENGLISH' && officialPage === '31' && topic === 'Comprehension: Cyber Security/Online Safety') {
    // The PDF's first-column heading is split across adjacent rows:
    // "Comprehensio" / "n: Cyber" / "Security/Onlin" / "-e Safety".
    // This distinctive intact fragment is in the topic column, not the outcome.
    return 'Security/Onlin';
  }
  if (sourceId === 'SS1_DIGITAL_TECHNOLOGIES' && officialPage === '15' && topic === 'Basic Statistical Measures and Their Graphical Representations') {
    return 'Basic Statistical Measures';
  }
  return sourceHeadingFor(sourceId, topic, officialPage);
}

function findTopicHeading(lines, title) {
  const wanted = normalize(title);
  const compactWanted = wanted.replace(/\s+/g, '');
  // A title is a heading only when it occurs in the first (TOPIC) column.
  // Searching every line creates false positives from learning activities,
  // objectives and evaluation text that repeat the topic phrase.
  const headerIndex = lines.findIndex((line, index) =>
    /\bTOPIC\b/i.test(line) &&
    lines.slice(Math.max(0, index - 2), index + 3).some(candidate => /PERFORMAN/i.test(candidate))
  );
  if (headerIndex < 0) return -1;
  const header = lines.slice(Math.max(0, headerIndex - 2), headerIndex + 3).join(' ');
  const objectiveStarts = lines.slice(headerIndex + 1).map(line => {
    const matches = ['Pupils', 'Students', 'Learners']
      .map(phrase => line.toLowerCase().indexOf(phrase.toLowerCase()))
      .filter(position => position >= 0);
    return matches.length ? Math.min(...matches) : -1;
  }).filter(position => position >= 0);
  const columnEnd = objectiveStarts[0] ?? header.search(/\bPERFORMANCE\b/i);
  if (columnEnd <= 0) return -1;
  const cells = lines.map(line => line.slice(0, columnEnd).trim());
  for (let index = 0; index < cells.length; index++) {
    const candidate = normalize(cells[index]);
    if (!candidate) continue;
    if (candidate === wanted || candidate.startsWith(wanted + ' ')) return index;
    if (wanted.split(' ').length === 1) {
      const raw = cells[index];
      if (raw.toLowerCase().startsWith(wanted) && /^\s{2,}/.test(raw.slice(wanted.length))) return index;
    }
  }
  // Wrapped or split headings are reconstructed only from first-column cells.
  for (let start = 0; start < cells.length; start++) {
    if (!cells[start]) continue;
    const fragments = [];
    for (let end = start; end < Math.min(cells.length, start + 8); end++) {
      if (cells[end]) fragments.push(cells[end]);
      const candidate = normalize(fragments.join(' '));
      const compactCandidate = candidate.replace(/\s+/g, '');
      if (candidate === wanted ||
          (wanted.split(' ').length > 1 && candidate.startsWith(wanted + ' ')) ||
          compactCandidate === compactWanted ||
          compactCandidate.startsWith(compactWanted)) return start;
    }
  }
  return -1;
}
function splitPageBlock(block, rows, sourceId, page, index) {
  const lines = block.split(/\r?\n/);
  if (rows.length === 1) {
    const row = rows[0];
    const matchTitle = sourceHeadingMatchFor(sourceId, row[index.topic], row[index.official_page]);
    if (findTopicHeading(lines, matchTitle) < 0) {
      throw new Error(sourceId + ' page ' + page + ': no unique topic heading found for "' + matchTitle + '". Page text preview: ' + lines.slice(0, 35).join(' | ').slice(0, 2400));
    }
    return [{ row, sourceMaterial: block }];
  }
  const starts = rows.map(row => {
    const topic = row[index.topic];
    const matchTitle = sourceHeadingMatchFor(sourceId, topic, row[index.official_page]);
    const lineIndex = findTopicHeading(lines, matchTitle);
    if (lineIndex < 0) throw new Error(sourceId + ' page ' + page + ': cannot locate topic heading "' + matchTitle + '".');
    return { row, topic, matchTitle, lineIndex };
  });
  if (new Set(starts.map(item => item.lineIndex)).size !== rows.length) {
    throw new Error(sourceId + ' page ' + page + ': topic heading locations are not unique.');
  }
  const ordered = [...starts].sort((a, b) => a.lineIndex - b.lineIndex);
  const outcomes = lines.map((line, lineIndex) => ({ lineIndex, text: line }))
    .filter(item => /Learning\s+Outcomes?\s*:/i.test(item.text));
  return starts.map(item => {
    const position = ordered.findIndex(candidate => candidate.lineIndex === item.lineIndex);
    const nextStart = ordered[position + 1]?.lineIndex ?? lines.length;
    const nearestOutcome = outcomes.filter(outcome => outcome.lineIndex <= item.lineIndex).at(-1);
    const topicText = lines.slice(item.lineIndex, nextStart).join('\n').trim();
    const sourceMaterial = [nearestOutcome?.text ?? '', topicText].filter(Boolean).join('\n');
    const segmentTokens = normalize(topicText).split(' ');
    let segmentCursor = 0;
    const headingTokens = normalize(item.matchTitle).split(' ');
    const headingVerified = headingTokens.every(token => {
      const found = segmentTokens.indexOf(token, segmentCursor);
      if (found < 0) return false;
      segmentCursor = found + 1;
      return true;
    });
    if (!sourceMaterial || !headingVerified) {
      throw new Error(sourceId + ' page ' + page + ': extracted topic segment failed heading verification for "' + item.topic + '".');
    }
    return { row: item.row, sourceMaterial };
  });
}
function extractPdfPages(source) {
  const pages = [];
  let globalBlockIndex = 0;
  for (const [pdfPageIndex, pageText] of source.split('\f').entries()) {
    const matches = [...pageText.matchAll(/Learning\s+Outcomes?\s*:/gim)];
    if (matches.length === 0) continue;
    const footer = pageText.trimEnd().match(/(?:^|\n)\s*(\d{1,3})\s*$/);
    const blocks = matches.map((match, index) => {
      const end = index + 1 < matches.length ? matches[index + 1].index : pageText.length;
      globalBlockIndex += 1;
      return {
        source_block_index: globalBlockIndex,
        source_material: pageText.slice(match.index, end).trim(),
      };
    });
    pages.push({
      printed_page: footer ? String(Number(footer[1])) : null,
      pdf_page_index: pdfPageIndex + 1,
      page_text: pageText.trim(),
      blocks,
    });
  }
  return pages;
}

const sources = [
  { id: 'P1_CCA', csv: 'docs/curriculum/primary1-6/NERDC_PRIMARY1_CCA_TOC.csv', count: 16 },
  { id: 'P4_CRS', csv: 'docs/curriculum/primary1-6/NERDC_PRIMARY4_CRS_TOPICS_OUTCOMES.csv', count: 11 },
  { id: 'JSS1_PHE', csv: 'docs/curriculum/secondary/jss1/NERDC_JSS1_PHE_TOC.csv', count: 18 },
  { id: 'JSS1_CRS', csv: 'docs/curriculum/secondary/jss1/NERDC_JSS1_CRS_TOC.csv', count: 16 },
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
  const pdfPages = extractPdfPages(pdfText);
  const pageAssignments = data.map(row => {
    const topic = row[index.topic];
    const tocPage = row[index.official_page];
    const matchTitle = sourceHeadingMatchFor(source.id, topic, tocPage);
    const matchingPages = pdfPages.filter(pdfPage => {
      return findTopicHeading(pdfPage.page_text.split(/\r?\n/), matchTitle) >= 0;
    });
    // A short topic label can legitimately recur in explanatory text on another
    // page. When that happens, prefer the unique page whose printed page number
    // agrees with the official TOC page; otherwise retain strict unique matching.
    const printedPageMatches = matchingPages.filter(pdfPage =>
      String(pdfPage.printed_page ?? '').trim() === String(tocPage).trim()
    );
    const previousPrintedPageMatches = matchingPages.filter(pdfPage =>
      Number(pdfPage.printed_page) === Number(tocPage) - 1
    );
    const nextPrintedPageMatches = matchingPages.filter(pdfPage =>
      Number(pdfPage.printed_page) === Number(tocPage) + 1
    );
    const selectedPages = printedPageMatches.length === 1 ? printedPageMatches
      : previousPrintedPageMatches.length === 1 ? previousPrintedPageMatches
      : nextPrintedPageMatches.length === 1 ? nextPrintedPageMatches
      : matchingPages;
    if (selectedPages.length !== 1) {
      throw new Error(source.id + ': topic "' + topic + '" on TOC page ' + tocPage +
        ' matched ' + matchingPages.length + ' PDF pages by exact topic-column heading; printed-page matches: ' +
        printedPageMatches.length + ' exact, ' + previousPrintedPageMatches.length + ' one page earlier, ' +
        nextPrintedPageMatches.length + ' one page later. Refusing ambiguous or missing mapping.');
    }
    return { row, pageMaterial: selectedPages[0], matchTitle };
  });

  const pageGroups = new Map();
  for (const assignment of pageAssignments) {
    const key = assignment.pageMaterial.pdf_page_index;
    const group = pageGroups.get(key) ?? [];
    group.push(assignment);
    pageGroups.set(key, group);
  }

  const topics = [];
  const mappedBlockIndices = new Set();
  const mappedPageIndices = new Set();
  for (const [pdfPageIndex, assignments] of pageGroups) {
    const pageMaterial = assignments[0].pageMaterial;
    const pageRows = assignments.map(assignment => assignment.row);
    const tocPage = pageRows[0][index.official_page];
    const combinedMaterial = pageMaterial.page_text;
    const mapped = splitPageBlock(combinedMaterial, pageRows, source.id, tocPage, index);
    const blockIndices = pageMaterial.blocks.map(block => block.source_block_index);
    blockIndices.forEach(blockIndex => mappedBlockIndices.add(blockIndex));
    mappedPageIndices.add(pdfPageIndex);
    for (const item of mapped) {
      const row = item.row;
      const topic = row[index.topic];
      const sourceHeading = sourceHeadingFor(source.id, topic, row[index.official_page]);
      const sourceHeadingMatch = sourceHeadingMatchFor(source.id, topic, row[index.official_page]);
      const outcomeMatches = [...item.sourceMaterial.matchAll(/^\s*Learning\s+Outcomes?\s*:\s*([^\r\n]+)/gim)];
      const pdfOutcome = [...new Set(outcomeMatches.map(match => match[1].trim()).filter(Boolean))].join('; ');
      if (!pdfOutcome) throw new Error(source.id + ': missing PDF learning outcome for ' + topic);
      topics.push({
        class: row[index.class],
        subject: row[index.subject],
        theme: row[index.theme],
        topic,
        source_heading: sourceHeading,
        source_heading_match: sourceHeadingMatch,
        source_heading_match_kind: sourceHeadingMatch === sourceHeading ? 'EXACT_SOURCE_HEADING' : 'PDF_LAYOUT_FRAGMENT',
        official_page: row[index.official_page],
        pdf_printed_page: pageMaterial.printed_page,
        pdf_page_offset: Number(pageMaterial.printed_page) - Number(row[index.official_page]),
        pdf_page_index: pageMaterial.pdf_page_index,
        registered_learning_outcome: row[index.learning_outcome] ?? '',
        pdf_learning_outcome: pdfOutcome,
        source_material: item.sourceMaterial,
        source_block_index: blockIndices[0],
        source_block_indices: blockIndices,
      });
    }
  }

  // Continuation pages often repeat the same learning outcome and focal
  // competence but omit the topic heading. Attach one only when that exact
  // pair identifies a single prior topic on the immediately preceding
  // printed page. Ambiguous or unregistered blocks remain explicitly unmapped.
  let continuationBlockCount = 0;
  for (const page of pdfPages) {
    for (const block of page.blocks) {
      if (mappedBlockIndices.has(block.source_block_index)) continue;
      const learningOutcome = sourceLabel(block.source_material, 'Learning\\s+Outcomes?');
      const focalCompetence = sourceLabel(block.source_material, 'Focal\\s+Competenc(?:e|y)');
      const matchingTopics = topics.filter(topic =>
        learningOutcome && focalCompetence &&
        normalize(sourceLabel(topic.source_material, 'Learning\\s+Outcomes?')) === normalize(learningOutcome) &&
        normalize(sourceLabel(topic.source_material, 'Focal\\s+Competenc(?:e|y)')) === normalize(focalCompetence)
      );
      const adjacentTopics = matchingTopics.filter(topic =>
        Number(page.printed_page) === Number(topic.pdf_printed_page) + 1
      );
      if (adjacentTopics.length === 1) {
        const topic = adjacentTopics[0];
        topic.source_material += '\\n\\n[CONTINUATION PAGE ' + page.printed_page + ']\\n\\n' + block.source_material;
        topic.source_block_indices = [...new Set([...(topic.source_block_indices ?? []), block.source_block_index])];
        topic.continuation_source_pages = [...new Set([...(topic.continuation_source_pages ?? []), page.printed_page])];
        mappedBlockIndices.add(block.source_block_index);
        mappedPageIndices.add(page.pdf_page_index);
        continuationBlockCount += 1;
      }
    }
  }

  const allBlocks = pdfPages.flatMap(page => page.blocks.map(block => ({
    source_page: page.printed_page,
    pdf_page_index: page.pdf_page_index,
    source_block_index: block.source_block_index,
    source_material: block.source_material,
  })));
  const unmappedBlocks = allBlocks
    .filter(block => !mappedBlockIndices.has(block.source_block_index))
    .map(block => {
      const learningOutcome = sourceLabel(block.source_material, 'Learning\\s+Outcomes?');
      const focalCompetence = sourceLabel(block.source_material, 'Focal\\s+Competenc(?:e|y)');
      const matchingTopics = topics.filter(topic =>
        learningOutcome && focalCompetence &&
        normalize(sourceLabel(topic.source_material, 'Learning\\s+Outcomes?')) === normalize(learningOutcome) &&
        normalize(sourceLabel(topic.source_material, 'Focal\\s+Competenc(?:e|y)')) === normalize(focalCompetence)
      );
      return {
        ...block,
        disposition: matchingTopics.length
          ? 'AMBIGUOUS_CONTINUATION_TOPIC_OR_PAGE'
          : learningOutcome && focalCompetence
            ? 'NO_EXACT_TOPIC_LEARNING_OUTCOME_AND_FOCAL_COMPETENCE_MATCH'
            : 'MISSING_LEARNING_OUTCOME_OR_FOCAL_COMPETENCE',
      };
    });
  const extractedBlockCount = allBlocks.length;
  const mappedBlockCount = mappedBlockIndices.size;
  const headingDiscrepancies = topics
    .filter(topic => normalize(topic.topic) !== normalize(topic.source_heading))
    .map(topic => ({
      official_page: topic.official_page,
      official_toc_title: topic.topic,
      detailed_pdf_heading: topic.source_heading,
      source_heading_match: topic.source_heading_match,
      disposition: 'PRESERVE_OFFICIAL_TOC_TITLE_AND_RECORD_DETAILED_PDF_HEADING',
    }));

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
    extraction_method: 'pdftotext -layout; TOC topics are mapped by exact topic-column heading; shared pages are split at distinct headings; continuation blocks are appended only when Learning Outcome and Focal Competence exactly match a topic on the immediately preceding printed page; unmatched blocks remain separately reported',
    topic_count: topics.length,
    mapped_page_count: mappedPageIndices.size,
    extracted_block_count: extractedBlockCount,
    mapped_block_count: mappedBlockCount,
    continuation_block_count: continuationBlockCount,
    unmapped_block_count: unmappedBlocks.length,
    source_heading_discrepancies: headingDiscrepancies,
    topics,
    unmapped_blocks: unmappedBlocks,
  };
  const outputPath = path.join(outputDir, `${source.id}.json`);
  writeFileSync(outputPath, JSON.stringify(document, null, 2) + '\n');
  audit.push({ source_id: source.id, class: document.class, subject: document.subject, topic_count: topics.length, mapped_page_count: mappedPageIndices.size, extracted_block_count: extractedBlockCount, mapped_block_count: mappedBlockCount, continuation_block_count: continuationBlockCount, unmapped_block_count: unmappedBlocks.length, source_heading_discrepancies: headingDiscrepancies, binary_sha256: document.binary_sha256, output: outputPath });
}

writeFileSync(path.join(outputDir, 'NERDC_TOPIC_SOURCE_MATERIAL_AUDIT.json'), JSON.stringify({
  schema_version: 'nerdc-topic-source-material-audit-v1',
  generated_at: new Date().toISOString(),
  source_count: audit.length,
  topic_count: audit.reduce((sum, source) => sum + source.topic_count, 0),
  extracted_block_count: audit.reduce((sum, source) => sum + source.extracted_block_count, 0),
  mapped_block_count: audit.reduce((sum, source) => sum + source.mapped_block_count, 0),
  continuation_block_count: audit.reduce((sum, source) => sum + source.continuation_block_count, 0),
  unmapped_block_count: audit.reduce((sum, source) => sum + source.unmapped_block_count, 0),
  source_heading_discrepancies: audit.flatMap(source => source.source_heading_discrepancies),
  sources: audit,
}, null, 2) + '\n');
console.log(`Generated ${audit.length} source-material files for ${audit.reduce((sum, source) => sum + source.topic_count, 0)} topics.`);
