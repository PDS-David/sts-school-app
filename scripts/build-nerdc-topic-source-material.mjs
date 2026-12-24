import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const value = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
};
const textDir = value('--text-dir', '');
const outputDir = value('--output-dir', 'docs/curriculum/nerdc-source-material');
if (!textDir) throw new Error('Usage: node scripts/build-nerdc-topic-source-material.mjs --text-dir <directory> [--output-dir <directory>] [--only <source_id,...>]');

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
  // The Primary 4 BDL PDF text layer splits the final letter of "Programming"
  // into a separate cell fragment on printed page 16; preserve the TOC title
  // while matching that exact source-layout extraction.
  if (sourceId === 'P4_BDL' && officialPage === '17' && topic === 'Programming a Game environment') return 'Programmin g a Game environment';
  if (sourceId === 'P2_SOCIAL_CITIZENSHIP' && officialPage === '9' && topic === 'Cultural Awareness') return 'Cultural Awareness (traditional practices)';
  if (sourceId === 'JSS2_ENGLISH' && officialPage === '18') return 'Reading and Appreciating class-appropriate plays';
  if (sourceId === 'JSS2_ENGLISH' && officialPage === '19') return 'Skit-making';
  if (sourceId === 'SS1_ENGLISH' && officialPage === '31' && topic === 'Comprehension: Cyber Security/Online Safety') return 'Comprehensio n: Cyber Security/Online Safety';
  return topic;
}

function sourceHeadingMatchFor(sourceId, topic, officialPage) {
  // JSS1 English page 6's PDF text layer interleaves the first-column topic across
  // multiple table rows. Match its distinctive first-column prefix, then retain
  // the existing exact printed-page and page-uniqueness checks.
  if (sourceId === 'JSS1_ENGLISH' && officialPage === '6' && topic === 'Reading Passages to Answer Literal, Inferential and Critical Questions') {
    return 'Answer Literal,';
  }
  if (sourceId === 'SS1_ENGLISH' && officialPage === '14' && topic === 'Register: Entrepreneurship') {
    return 'Register: Entrepreneurs hip';
  }
  if (sourceId === 'SS1_ENGLISH' && officialPage === '28' && topic === 'Noun Phrase') {
    return 'Nouns Phrase';
  }
  return sourceHeadingFor(sourceId, topic, officialPage);
}

function findTopicHeading(lines, title) {
  const wanted = normalize(title);
  const compactWanted = wanted.replace(/\s+/g, '');
  const headerIndex = lines.findIndex(line => /\bTOPIC\b/i.test(line) && /\bPERFORMAN(?:CE)?\b/i.test(line));
  const header = headerIndex >= 0 ? lines[headerIndex] : '';

  // A plain line may contain the heading followed by another column only
  // when no TOPIC/PERFORMANCE table header is available to isolate columns.
  const direct = lines.findIndex(line => {
    const candidate = normalize(line);
    if (!candidate) return false;
    if (headerIndex >= 0) return false;
    if (candidate === wanted) return true;
    if (wanted.split(' ').length === 1) {
      const raw = line.trimStart();
      return raw.slice(0, wanted.length).toLowerCase() === wanted && /^\s{2,}/.test(raw.slice(wanted.length));
    }
    return candidate.startsWith(wanted + ' ');
  });
  if (direct >= 0) return direct;

  // Reassemble only the TOPIC column. Exact equality and the continuation
  // guard prevent a short heading such as "Registers" matching a longer
  // heading whose next first-column fragment begins with "(...)".
  const objectiveStarts = lines.slice(headerIndex + 1).map(line => {
    const matches = ['Pupils should', 'Students should', 'Student should', 'Learners should']
      .map(phrase => line.toLowerCase().indexOf(phrase.toLowerCase()))
      .filter(position => position > 0);
    return matches.length ? Math.min(...matches) : -1;
  }).filter(position => position >= 0);
  const columnEnd = objectiveStarts.length ? Math.min(...objectiveStarts) : (header ? (header.search(/\bPERFORMANCE\b/i) >= 0 ? header.search(/\bPERFORMANCE\b/i) : header.search(/\bPERFORMAN\b/i)) : -1);
  if (columnEnd <= 0) return -1;
  const cleanTopicCell = value => {
    let cleaned = value.replace(/\s+(?:able\s+to:|to:)\s*$/i, '').trim();
    if (!/\d$/.test(wanted)) cleaned = cleaned.replace(/\s+\d+\.?\s*$/, '');
    if (!wanted.includes(' a ')) cleaned = cleaned.replace(/\s+a$/i, '');
    return cleaned.trim();
  };
  const cells = lines.map(line => cleanTopicCell(line.slice(0, columnEnd)));
  for (let start = 0; start < cells.length; start++) {
    if (!cells[start]) continue;
    const fragments = [];
    for (let end = start; end < Math.min(cells.length, start + 32); end++) {
      if (cells[end]) fragments.push(cells[end]);
      const candidate = normalize(fragments.join(' '));
      const compactCandidate = candidate.replace(/\s+/g, '');
      const nextCell = cells.slice(end + 1, Math.min(cells.length, end + 5)).find(Boolean);
      const continuesHeading = Boolean(nextCell && /^[([{]/.test(nextCell));
      if (!continuesHeading && (candidate === wanted || compactCandidate === compactWanted)) return start;
    }
  }

  // Fallback for text layers that split a word across adjacent lines. It is
  // still exact after whitespace removal; prefix-only matches are rejected.
  for (let start = 0; start < lines.length; start++) {
    const fragments = [];
    for (let end = start; end < Math.min(lines.length, start + 6); end++) {
      if (lines[end].trim()) fragments.push(lines[end].trim());
      const candidate = normalize(fragments.join(' ')).replace(/\s+/g, '');
      if (candidate === compactWanted) return start;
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
    if (!sourceMaterial || findTopicHeading(topicText.split(/\r?\n/), item.matchTitle) < 0) {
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
  { id: 'P2_CCA', csv: 'docs/curriculum/primary1-6/NERDC_PRIMARY2_CCA_TOC.csv', count: 18 },
  { id: 'P2_SOCIAL_CITIZENSHIP', csv: 'docs/curriculum/primary1-6/NERDC_PRIMARY2_SOCIAL_AND_CITIZENSHIP_STUDIES_TOC.csv', count: 22 },
  { id: 'P4_CRS', csv: 'docs/curriculum/primary1-6/NERDC_PRIMARY4_CRS_TOPICS_OUTCOMES.csv', count: 11 },
  { id: 'P4_BDL', csv: 'docs/curriculum/primary1-6/NERDC_PRIMARY4_BASIC_DIGITAL_LITERACY_TOC.csv', count: 23 },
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

const onlySources = value('--only', '').split(',').map(item => item.trim()).filter(Boolean);
const selectedSources = onlySources.length ? sources.filter(source => onlySources.includes(source.id)) : sources;
if (onlySources.length !== selectedSources.length) throw new Error('Unknown --only source id: ' + onlySources.filter(id => !selectedSources.some(source => source.id === id)).join(', '));

mkdirSync(outputDir, { recursive: true });
const audit = [];
for (const source of selectedSources) {
  const rows = parseCsv(readFileSync(source.csv, 'utf8'));
  const [header, ...data] = rows;
  const index = Object.fromEntries(header.map((name, position) => [name, position]));
  if (data.length !== source.count) throw new Error(`${source.id}: CSV has ${data.length} topics; expected ${source.count}`);
  const pdfText = readFileSync(path.join(textDir, `${source.id}.txt`), 'utf8');
  const pdfPages = extractPdfPages(pdfText);
  const unresolvedTopics = [];
  const pageAssignments = [];
  for (const row of data) {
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
    // Prefer a detailed teaching page over a TOC/overview page that repeats
    // the title but contains no substantive Learning Outcome material.
    const substantivePages = matchingPages.filter(pdfPage =>
      pdfPage.page_text.length > 500 &&
      pdfPage.blocks.some(block => block.source_material.trim().length > 500)
    );
    const candidatePages = substantivePages.length ? substantivePages : matchingPages;
    const substantiveExact = candidatePages.filter(pdfPage =>
      String(pdfPage.printed_page ?? '').trim() === String(tocPage).trim()
    );
    const substantivePrevious = candidatePages.filter(pdfPage =>
      Number(pdfPage.printed_page) === Number(tocPage) - 1
    );
    const substantiveNext = candidatePages.filter(pdfPage =>
      Number(pdfPage.printed_page) === Number(tocPage) + 1
    );
    const selectedPages = substantiveExact.length === 1 ? substantiveExact
      : substantivePrevious.length === 1 ? substantivePrevious
      : substantiveNext.length === 1 ? substantiveNext
      : candidatePages;
    if (selectedPages.length !== 1) {
      unresolvedTopics.push({
        source_id: source.id,
        topic,
        official_page: tocPage,
        match_title: matchTitle,
        reason: matchingPages.length === 0 ? 'NO_EXACT_TOPIC_HEADING_MATCH' : 'AMBIGUOUS_TOPIC_HEADING_MATCH',
        matching_pdf_page_count: candidatePages.length,
        exact_printed_page_match_count: substantiveExact.length,
        previous_printed_page_match_count: substantivePrevious.length,
        next_printed_page_match_count: substantiveNext.length,
      });
      continue;
    }
    pageAssignments.push({ row, pageMaterial: selectedPages[0], matchTitle });
  }

  const pageGroups = new Map();
  for (const assignment of pageAssignments) {
    const key = assignment.pageMaterial.pdf_page_index;
    const group = pageGroups.get(key) ?? [];
    group.push(assignment);
    pageGroups.set(key, group);
  }

  // Some NERDC topic entries continue onto the immediately following PDF page.
  // A continuation is attached only when the preceding page has exactly one
  // mapped topic and one Learning Outcome block, the next page has exactly one
  // block with the same outcome, no TOC topic heading, and is physically
  // adjacent. Ambiguous pages remain unmapped for explicit review.
  const continuationPages = new Map();
  const sortedPdfPages = [...pdfPages].sort((left, right) => left.pdf_page_index - right.pdf_page_index);
  let lastMappedGroup = null;
  let lastMappedPageIndex = null;
  let lastMappedOutcome = null;
  const learningOutcomeFrom = material => {
    const matches = [...String(material).matchAll(/^\s*Learning\s+Outcomes?\s*:\s*([^\r\n]+)/gim)];
    return matches.length === 1 ? matches[0][1].trim() : null;
  };
  const normalizeOutcome = value => String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  for (const page of sortedPdfPages) {
    const assignments = pageGroups.get(page.pdf_page_index);
    if (assignments) {
      if (assignments.length === 1 && page.blocks.length === 1) {
        lastMappedGroup = assignments;
        lastMappedPageIndex = page.pdf_page_index;
        lastMappedOutcome = learningOutcomeFrom(page.blocks[0].source_material);
      } else {
        lastMappedGroup = null;
        lastMappedPageIndex = null;
        lastMappedOutcome = null;
      }
      continue;
    }
    const nextOutcome = page.blocks.length === 1
      ? learningOutcomeFrom(page.blocks[0].source_material)
      : null;
    const hasKnownTopicHeading = data.some(row =>
      findTopicHeading(
        page.page_text.split(/\r?\n/),
        sourceHeadingMatchFor(source.id, row[index.topic], row[index.official_page]),
      ) >= 0
    );
    if (
      lastMappedGroup &&
      page.pdf_page_index === lastMappedPageIndex + 1 &&
      page.blocks.length === 1 &&
      !hasKnownTopicHeading &&
      nextOutcome &&
      normalizeOutcome(nextOutcome) === normalizeOutcome(lastMappedOutcome)
    ) {
      const rootPageIndex = lastMappedGroup[0].pageMaterial.pdf_page_index;
      const continuations = continuationPages.get(rootPageIndex) ?? [];
      continuations.push(page);
      continuationPages.set(rootPageIndex, continuations);
      lastMappedPageIndex = page.pdf_page_index;
      continue;
    }
    lastMappedGroup = null;
    lastMappedPageIndex = null;
    lastMappedOutcome = null;
  }

  const topics = [];
  const mappedBlockIndices = new Set();
  const mappedPageIndices = new Set();
  for (const [pdfPageIndex, assignments] of pageGroups) {
    const pageMaterial = assignments[0].pageMaterial;
    const continuations = continuationPages.get(pdfPageIndex) ?? [];
    const pageRows = assignments.map(assignment => assignment.row);
    const tocPage = pageRows[0][index.official_page];
    const combinedMaterial = [pageMaterial.page_text, ...continuations.map(page => page.blocks.map(block => block.source_material).join('\n\n'))].join('\n\n');
    const mapped = splitPageBlock(combinedMaterial, pageRows, source.id, tocPage, index);
    const usable = mapped.filter(item => item.sourceMaterial.trim().length > 500);
    for (const item of mapped.filter(item => item.sourceMaterial.trim().length <= 500)) {
      const row = item.row;
      const topic = row[index.topic];
      const officialPage = row[index.official_page];
      const printedPage = String(pageMaterial.printed_page ?? '').trim();
      unresolvedTopics.push({
        source_id: source.id,
        topic,
        official_page: officialPage,
        match_title: sourceHeadingMatchFor(source.id, topic, officialPage),
        reason: 'INSUFFICIENT_SOURCE_MATERIAL',
        matching_pdf_page_count: 1,
        exact_printed_page_match_count: printedPage === String(officialPage).trim() ? 1 : 0,
        previous_printed_page_match_count: Number(printedPage) === Number(officialPage) - 1 ? 1 : 0,
        next_printed_page_match_count: Number(printedPage) === Number(officialPage) + 1 ? 1 : 0,
        source_material_character_count: item.sourceMaterial.trim().length,
      });
    }
    if (usable.length === 0) continue;
    const blockIndices = [
      ...pageMaterial.blocks,
      ...continuations.flatMap(page => page.blocks),
    ].map(block => block.source_block_index);
    blockIndices.forEach(blockIndex => mappedBlockIndices.add(blockIndex));
    mappedPageIndices.add(pdfPageIndex);
    continuations.forEach(page => mappedPageIndices.add(page.pdf_page_index));
    for (const item of usable) {
      const row = item.row;
      const topic = row[index.topic];
      const outcomeMatches = [...item.sourceMaterial.matchAll(/^\s*Learning\s+Outcomes?\s*:\s*([^\r\n]+)/gim)];
      const pdfOutcome = [...new Set(outcomeMatches.map(match => match[1].trim()).filter(Boolean))].join('; ');
      if (!pdfOutcome) throw new Error(source.id + ': missing PDF learning outcome for ' + topic);
      topics.push({
        class: row[index.class],
        subject: row[index.subject],
        theme: row[index.theme],
        topic,
        source_heading: sourceHeadingFor(source.id, topic, row[index.official_page]),
        official_page: row[index.official_page],
        pdf_printed_page: pageMaterial.printed_page,
        pdf_page_offset: Number(pageMaterial.printed_page) - Number(row[index.official_page]),
        pdf_page_index: pageMaterial.pdf_page_index,
        pdf_page_indices: [pdfPageIndex, ...continuations.map(page => page.pdf_page_index)],
        pdf_printed_pages: [pageMaterial.printed_page, ...continuations.map(page => page.printed_page)],
        continuation_page_indices: continuations.map(page => page.pdf_page_index),
        registered_learning_outcome: row[index.learning_outcome] ?? '',
        pdf_learning_outcome: pdfOutcome,
        source_material: item.sourceMaterial,
        source_block_index: blockIndices[0],
        source_block_indices: blockIndices,
      });
    }
  }

  const unmappedBlocks = pdfPages
    .filter(page => !mappedPageIndices.has(page.pdf_page_index))
    .flatMap(page => page.blocks.map(block => ({
      source_page: page.printed_page,
      source_block_index: block.source_block_index,
      source_material: block.source_material,
    })));
  const extractedBlockCount = pdfPages.reduce((sum, page) => sum + page.blocks.length, 0);
  const mappedBlockCount = mappedBlockIndices.size;

  const metadata = data[0];
  const baseExtractionMethod = metadata[index.extraction_method] ||
    'pdftotext -layout; each mapped TOC topic is assigned only by an exact topic-column heading and unique printed-page match; unresolved topics are recorded separately and never assigned to a page without an exact match; all Learning Outcome blocks on mapped pages are retained';
  const hasContinuationPages = [...continuationPages.values()].some(pages => pages.length > 0);
  const extractionMethod = hasContinuationPages && !/continuation page/i.test(baseExtractionMethod)
    ? baseExtractionMethod + '; adjacent continuation pages are appended only when the page is physically adjacent, has one Learning Outcome block matching the preceding mapped topic, contains no new TOC topic heading, and follows a single-topic page'
    : baseExtractionMethod;
  const document = {
    schema_version: 'nerdc-topic-source-material-v1',
    source_id: source.id,
    class: metadata[index.class],
    subject: metadata[index.subject],
    source_title: metadata[index.source_title],
    edition: metadata[index.edition],
    source_url: metadata[index.source_url],
    binary_sha256: metadata[index.binary_sha256],
    ...(metadata[index.binary_bytes] ? { binary_bytes: Number(metadata[index.binary_bytes]) } : {}),
    ...(metadata[index.source_file] ? { source_file: metadata[index.source_file] } : {}),
    ...(metadata[index.term_allocation] ? { term_allocation: metadata[index.term_allocation] } : {}),
    extraction_method: extractionMethod,
    topic_count: data.length,
    mapped_topic_count: topics.length,
    unresolved_topic_count: unresolvedTopics.length,
    unresolved_topics: unresolvedTopics,
    mapped_page_count: mappedPageIndices.size,
    extracted_block_count: extractedBlockCount,
    mapped_block_count: mappedBlockCount,
    unmapped_block_count: unmappedBlocks.length,
    topics,
    unmapped_blocks: unmappedBlocks,
  };
  const outputPath = path.join(outputDir, `${source.id}.json`);
  writeFileSync(outputPath, JSON.stringify(document, null, 2) + '\n');
  audit.push({ source_id: source.id, class: document.class, subject: document.subject, topic_count: data.length, mapped_topic_count: topics.length, unresolved_topic_count: unresolvedTopics.length, unresolved_topics: unresolvedTopics, mapped_page_count: mappedPageIndices.size, extracted_block_count: extractedBlockCount, mapped_block_count: mappedBlockCount, unmapped_block_count: unmappedBlocks.length, binary_sha256: document.binary_sha256, ...(document.binary_bytes ? { binary_bytes: document.binary_bytes } : {}), ...(document.source_file ? { source_file: document.source_file } : {}), output: path.posix.join('docs/curriculum/nerdc-source-material', `${source.id}.json`) });
}

writeFileSync(path.join(outputDir, 'NERDC_TOPIC_SOURCE_MATERIAL_AUDIT.json'), JSON.stringify({
  schema_version: 'nerdc-topic-source-material-audit-v1',
  generated_at: new Date().toISOString(),
  source_count: audit.length,
  topic_count: audit.reduce((sum, source) => sum + source.topic_count, 0),
  mapped_topic_count: audit.reduce((sum, source) => sum + source.mapped_topic_count, 0),
  unresolved_topic_count: audit.reduce((sum, source) => sum + source.unresolved_topic_count, 0),
  extracted_block_count: audit.reduce((sum, source) => sum + source.extracted_block_count, 0),
  mapped_block_count: audit.reduce((sum, source) => sum + source.mapped_block_count, 0),
  unmapped_block_count: audit.reduce((sum, source) => sum + source.unmapped_block_count, 0),
  sources: audit,
}, null, 2) + '\n');
console.log(`Generated ${audit.length} source-material files for ${audit.reduce((sum, source) => sum + source.topic_count, 0)} topic records: ${audit.reduce((sum, source) => sum + source.mapped_topic_count, 0)} mapped and ${audit.reduce((sum, source) => sum + source.unresolved_topic_count, 0)} unresolved.`);
