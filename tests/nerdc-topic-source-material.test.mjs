import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../docs/curriculum/nerdc-source-material/', import.meta.url);
const expected = [
  { id: 'P1_CCA', count: 16, cls: 'Primary 1', subject: 'Cultural & Creative Arts' },
  { id: 'P2_CCA', count: 18, cls: 'Primary 2', subject: 'Cultural & Creative Arts (CCA)', bytes: 1282937, sha256: '4482028ef5b886f7229d05204fc9228c0bc46f001bd03772f6b11784daa1fed7', file: 'NERDC CCA P2 curriculum.pdf' },
  { id: 'P2_SOCIAL_CITIZENSHIP', count: 22, cls: 'Primary 2', subject: 'Social and Citizenship Studies', bytes: 674526, sha256: '3c262baecd0fc25b66b2a6f88c65a004f2826aecbbc60b1101c34dc45b5a12c9', file: 'NERDC Social And Citizenship P2 curriculum.pdf' },
  { id: 'P4_CRS', count: 11, cls: 'Primary 4', subject: 'Christian Religious Studies' },
  { id: 'JSS1_PHE', count: 18, cls: 'JSS1', subject: 'Physical & Health Education' },
  { id: 'JSS1_CRS', count: 16, cls: 'JSS1', subject: 'CRS' },
  { id: 'JSS1_ENGLISH', count: 17, cls: 'JSS1', subject: 'English Studies' },
  { id: 'JSS1_SOCIAL_CITIZENSHIP', count: 29, cls: 'JSS1', subject: 'Social and Citizenship Studies' },
  { id: 'JSS2_NIGERIAN_HISTORY', count: 7, cls: 'JSS2', subject: 'Nigerian History' },
  { id: 'SS1_BIOLOGY', count: 20, cls: 'SS1', subject: 'Biology' },
  { id: 'JSS2_ENGLISH', count: 20, cls: 'JSS2', subject: 'English Studies' },
  { id: 'SS1_ENGLISH', count: 40, cls: 'SS1', subject: 'English Language' },
  { id: 'SS1_DIGITAL_TECHNOLOGIES', count: 17, cls: 'SS1', subject: 'Digital Technologies' },
  { id: 'SS2_VISUAL_ARTS', count: 22, cls: 'SS2', subject: 'Visual Arts' },
];
const manifestRows = readFileSync(new URL('../docs/curriculum/NERDC_OFFICIAL_PDF_FINGERPRINTS.csv', import.meta.url), 'utf8')
  .trim().split(/\r?\n/).slice(1);
const fingerprintBySource = new Map(manifestRows.map(line => {
  const [sourceId, , , , bytes, sha256] = line.split(',');
  return [sourceId, { bytes: Number(bytes), sha256 }];
}));
const normalize = value => value.normalize('NFKC').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();

function containsTopicTitle(block, topic) {
  const lines = block.split(/\r?\n/);
  const wanted = normalize(topic);
  const headerIndex = lines.findIndex(line => /\bTOPIC\b/i.test(line) && /\bPERFORMAN(?:CE)?\b/i.test(line));
  if (lines.some(line => {
    const candidate = normalize(line);
    if (candidate === wanted) return true;
    if (headerIndex >= 0) return false;
    if (wanted.split(' ').length === 1) {
      const raw = line.trimStart();
      return raw.slice(0, wanted.length).toLowerCase() === wanted && /^\s{2,}/.test(raw.slice(wanted.length));
    }
    return candidate.startsWith(wanted + ' ');
  })) return true;

  const header = headerIndex >= 0 ? lines[headerIndex] : '';
  const objectiveStarts = lines.slice(headerIndex + 1).map(line => {
    const matches = ['Pupils should', 'Students should', 'Student should', 'Learners should']
      .map(phrase => line.toLowerCase().indexOf(phrase.toLowerCase()))
      .filter(position => position > 0);
    return matches.length ? Math.min(...matches) : -1;
  }).filter(position => position >= 0);
  const columnEnd = objectiveStarts.length ? Math.min(...objectiveStarts) : (header ? (header.search(/\bPERFORMANCE\b/i) >= 0 ? header.search(/\bPERFORMANCE\b/i) : header.search(/\bPERFORMAN\b/i)) : -1);
  if (columnEnd <= 0) return false;
  const cleanTopicCell = value => {
    let cleaned = value.replace(/\s+(?:able\s+to:|to:)\s*$/i, '').trim();
    if (!/\d$/.test(wanted)) cleaned = cleaned.replace(/\s+\d+\.?\s*$/, '');
    if (!wanted.includes(' a ')) cleaned = cleaned.replace(/\s+a$/i, '');
    return cleaned.trim();
  };
  const cells = lines.map(line => cleanTopicCell(line.slice(0, columnEnd)));
  const compactWanted = wanted.replace(/\s+/g, '');
  for (let start = 0; start < cells.length; start++) {
    if (!cells[start]) continue;
    const fragments = [];
    for (let end = start; end < Math.min(cells.length, start + 32); end++) {
      if (cells[end]) fragments.push(cells[end]);
      const candidate = normalize(fragments.join(' '));
      const compactCandidate = candidate.replace(/\s+/g, '');
      const nextCell = cells.slice(end + 1, Math.min(cells.length, end + 5)).find(Boolean);
      const continuesHeading = Boolean(nextCell && /^[([{]/.test(nextCell));
      if (!continuesHeading && (candidate === wanted || compactCandidate === compactWanted)) return true;
    }
  }
  return false;
}

test('short and wrapped topic names match only their NERDC topic-column headings', () => {
  assert.equal(containsTopicTitle('Learning outcome: create cultural and creative arts activities', 'Arts'), false);
  assert.equal(containsTopicTitle('Learning outcome: create cultural and creative arts activities\nArts', 'Arts'), true);
  assert.equal(containsTopicTitle('Arts Education', 'Arts'), false);
  assert.equal(containsTopicTitle('Arts      Pupils should be able to state the meaning of Arts', 'Arts'), true);
  assert.equal(containsTopicTitle('TOPIC          PERFORMANCE\nScribbling and Pupils should be able\nDrawing        to: draw simple lines', 'Scribbling and Drawing'), true);
  assert.equal(containsTopicTitle(['TOPIC         PERFORMAN        CONTENT', '              CE               KNOWLEDGE', 'Human           Students', 'Beings Share    should be able to:', 'in God’s        to:', 'Creative       1. explain', 'Activities          meaning'].join('\n'), 'Human Beings Share in God’s Creative Activities'), true);
});

test('SS1 English long Registers heading is reconstructed exactly without matching its shorter prefix', () => {
  const officialPage = [
    '   TOPIC       PERFORMANCE           CONTENT-                     KEY COMPETENCIES',
    '               OBJECTIVES            KNOWLEDGE AND                VALUES',
    '                                  SKILLS',
    'Registers    Students should be      Knowledge',
    '(Houses      able to:',
    'and homes,',
    '             1. identify words',
    'Family',
    '             associated with',
    'Relations,',
    '             such fields as',
    'Medicine,',
    '             medicine,',
    'Banking,',
    '             banking, law, etc.',
    'Law)',
  ].join('\n');
  assert.equal(
    containsTopicTitle(officialPage, 'Registers (Houses and homes, Family Relations, Medicine, Banking, Law)'),
    true,
  );
  assert.equal(containsTopicTitle(officialPage, 'Registers'), false);
});

test('JSS1 English interleaved page-6 heading is anchored to its distinctive first-column prefix', () => {
  assert.equal(containsTopicTitle('Answer Literal, passages and', 'Answer Literal,'), true);
});

test('JSS1 English page-9 wrapped heading matches the fingerprinted official PDF topic column exactly', () => {
  const officialPage = [
    '   TOPIC      PERFORMANCE               CONTENT-',
    '               OBJECTIVES          KNOWLEDGE AND',
    '                                         SKILLS',
    '                Students should      Knowledge',
    'Parts of',
    '                be able to:          1. Adverbs: Meaning,',
    'speech:',
    'Adverbs,        1. Explain the',
    'Conjunctions,      meaning and',
    'Prepositions       features of',
    'and                Adverbs,',
    'Interjections',
  ].join('\n');
  assert.equal(
    containsTopicTitle(officialPage, 'Parts of speech: Adverbs, Conjunctions, Prepositions and Interjections'),
    true,
  );
});

test('JSS1 Social and Citizenship Studies reconstructs the split heading before the singular Student should objective', () => {
  const officialPage = [
    '   TOPIC          PERFORMANCE                CONTENT -                    KEY                       LEARNING                  TEACHING AND              EVALUATION',
    'Family as a    Student should be able     Knowledge                  Communication as        Students are guided to:      Relevant pictures   Students to:',
    'Primary        to:                        1. Meaning of              students use correct    1. List different social     Charts              1. explain why the',
    'Social Group   1. state the meaning           primary social         language structure          groups they belong       Posters                 family is considered',
  ].join('\n');
  assert.equal(
    containsTopicTitle(officialPage, 'Family as a Primary Social Group'),
    true,
  );
});

test('NERDC source material audit records all fourteen source PDFs and maps every topic and learning-outcome block', t => {
  const auditUrl = new URL('NERDC_TOPIC_SOURCE_MATERIAL_AUDIT.json', root);
  assert(existsSync(auditUrl), 'aggregate source audit must be committed');
  const audit = JSON.parse(readFileSync(auditUrl, 'utf8'));
  assert.equal(audit.source_count, expected.length);
  assert.equal(audit.topic_count, expected.reduce((sum, source) => sum + source.count, 0));
  assert.equal(audit.schema_version, 'nerdc-topic-source-material-audit-v1');
  assert.equal(audit.source_count, 14);
  assert.equal(audit.topic_count, 273);
  assert.equal(audit.mapped_topic_count, 273, 'all 273 TOC topics must map to exact source material');
  assert.equal(audit.unresolved_topic_count, 0, 'no topic may remain unresolved');
  assert.equal(audit.extracted_block_count, audit.mapped_block_count + audit.unmapped_block_count);
  assert.equal(audit.extracted_block_count, 293, 'all extracted Learning Outcome blocks must remain accounted for');
  assert.equal(audit.mapped_block_count, 293, 'every extracted Learning Outcome block must be mapped to a topic');
  assert.equal(audit.unmapped_block_count, 0, 'no extracted block may remain unmapped');
  assert.equal(audit.sources.length, 14);
  for (const source of audit.sources) {
    assert.equal(
      source.output,
      `docs/curriculum/nerdc-source-material/${source.source_id}.json`,
      `${source.source_id} audit output must be a stable repository-relative path`,
    );
    assert.equal(source.output.startsWith('/'), false);
  }

  const unresolved = audit.sources.flatMap(source => source.unresolved_topics ?? []);
  assert.deepEqual(unresolved, [], 'every official TOC topic must have an exact, substantive source mapping');
});


for (const source of expected) {
  test(`${source.id} source material is correctly tied to its NERDC topics and binary hash`, t => {
    const sourceUrl = new URL(`${source.id}.json`, root);
    assert(existsSync(sourceUrl), `${source.id}: verified source bundle must be committed`);
    const doc = JSON.parse(readFileSync(sourceUrl, 'utf8'));
    assert.equal(doc.topic_count, source.count);
    assert.equal(typeof doc.mapped_block_count, 'number');
    assert.equal(doc.schema_version, 'nerdc-topic-source-material-v1');
    assert.equal(doc.source_id, source.id);
    assert.equal(doc.class, source.cls);
    assert.equal(doc.subject, source.subject);
    assert.equal(doc.topic_count, source.count);
    assert.equal(doc.mapped_topic_count, doc.topics.length);
    assert.equal(doc.unresolved_topic_count, doc.unresolved_topics.length);
    assert.equal(doc.mapped_topic_count + doc.unresolved_topic_count, doc.topic_count);
    assert.equal(doc.extracted_block_count, doc.mapped_block_count + doc.unmapped_block_count);
    assert.equal(doc.unmapped_blocks.length, doc.unmapped_block_count);
    assert.equal(new Set(doc.topics.flatMap(topic => topic.source_block_indices)).size, doc.mapped_block_count);
    assert.match(doc.binary_sha256, /^[a-f0-9]{64}$/);
    if (fingerprintBySource.has(source.id)) {
      assert.equal(doc.binary_sha256, fingerprintBySource.get(source.id).sha256, `${source.id}: bundle must retain the fingerprint-manifest SHA-256`);
      assert.match(doc.source_url, /^https:\/\/lmis\.nerdcportals\.com\.ng\//);
    } else {
      assert.equal(doc.binary_sha256, source.sha256, `${source.id}: owner-upload fingerprint must match the audited original PDF`);
      assert.equal(doc.binary_bytes, source.bytes);
      assert.equal(doc.source_file, source.file);
      assert.match(doc.source_url, /^OWNER_UPLOADED_2026-12-24/);
    }
    assert.equal(doc.topics.length, doc.mapped_topic_count);
    for (const topic of doc.topics) {
      assert(topic.topic.length > 0);
      assert(topic.source_heading.length > 0);
      assert(topic.source_block_indices.length > 0);
      assert.equal(topic.source_block_index, topic.source_block_indices[0]);
      assert.equal(topic.pdf_page_indices.length, topic.pdf_printed_pages.length);
      assert.equal(topic.pdf_page_indices.length, 1 + topic.continuation_page_indices.length);
      assert(topic.pdf_learning_outcome.length > 0);
      assert(topic.source_material.length > 500);
      assert(containsTopicTitle(topic.source_material, topic.source_heading));
      assert.equal(topic.class, source.cls);
      assert.equal(topic.subject, source.subject);
    }
  });
}

test('Primary 2 CCA and Social source bundles retain their audited owner-upload fingerprints and page coverage', t => {
  const cca = JSON.parse(readFileSync(new URL('P2_CCA.json', root), 'utf8'));
  const social = JSON.parse(readFileSync(new URL('P2_SOCIAL_CITIZENSHIP.json', root), 'utf8'));
  assert.equal(cca.topic_count, 18);
  assert.equal(cca.mapped_page_count, 18);
  assert.equal(cca.term_allocation, 'NOT_SPECIFIED');
  assert.equal(social.topic_count, 22);
  assert.equal(social.extracted_block_count, 24);
  assert.equal(social.mapped_block_count, 24);
  assert.equal(social.unmapped_block_count, 0);
  const foods = social.topics.find(topic => topic.topic === 'Indigenous Nigerian Foods and nutritional value');
  const cooking = social.topics.find(topic => topic.topic === 'Healthy cooking');
  assert.deepEqual(foods.pdf_printed_pages, ['11', '12']);
  assert.deepEqual(foods.source_block_indices, [11, 12]);
  assert.deepEqual(foods.continuation_page_indices, [24]);
  assert.deepEqual(cooking.pdf_printed_pages, ['13', '14']);
  assert.deepEqual(cooking.source_block_indices, [13, 14]);
  assert.deepEqual(cooking.continuation_page_indices, [26]);
  assert(containsTopicTitle(foods.source_material, foods.source_heading));
  assert.ok(foods.source_material.toLowerCase().includes('learning outcome'));
  assert(containsTopicTitle(cooking.source_material, cooking.source_heading));
});

test('all previously unmatched NERDC learning-outcome blocks are mapped only as verified adjacent continuations', () => {
  const expectations = [
    { id: 'JSS1_CRS', count: 1 },
    { id: 'SS1_DIGITAL_TECHNOLOGIES', count: 6 },
    { id: 'SS2_VISUAL_ARTS', count: 12 },
    { id: 'P2_SOCIAL_CITIZENSHIP', count: 2 },
  ];
  for (const expectedSource of expectations) {
    const doc = JSON.parse(readFileSync(new URL(expectedSource.id + '.json', root), 'utf8'));
    assert.equal(doc.unmapped_block_count, 0);
    assert.equal(doc.unmapped_blocks.length, 0);
    assert.equal(doc.topics.filter(topic => topic.continuation_page_indices.length > 0).length, expectedSource.count);
  }
});
test('JSS1 PHE preserves TOC page numbers separately from printed PDF pages', t => {
  const sourceUrl = new URL('JSS1_PHE.json', root);
  assert(existsSync(sourceUrl), 'JSS1 PHE source bundle must be committed');
  const doc = JSON.parse(readFileSync(sourceUrl, 'utf8'));
  assert(doc.topics.every(topic => topic.pdf_printed_page));
  const first = doc.topics.find(topic => topic.official_page === '1');
  const last = doc.topics.find(topic => topic.official_page === '18');
  assert.equal(first?.pdf_printed_page, '2');
  assert.equal(last?.pdf_printed_page, '19');
});

test('JSS1 PHE maps Disaster and risk management to substantive official page 17 content', t => {
  const sourceUrl = new URL('JSS1_PHE.json', root);
  assert(existsSync(sourceUrl), 'source-material bundle must be committed');
  const doc = JSON.parse(readFileSync(sourceUrl, 'utf8'));
  const topic = doc.topics.find(item => item.topic === 'Disaster and risk management');
  assert(topic);
  assert.equal(topic.official_page, '17');
  assert(topic.source_material.length > 500);
  assert.match(topic.source_material, /disaster and risk-prone areas|risk associated with disaster|management of disaster/i);
  assert.equal(doc.unresolved_topics.some(item => item.topic === 'Disaster and risk management'), false);
});

test('SS1 English page 14 topics sharing one outcome block retain separate source material', t => {
  const sourceUrl = new URL('SS1_ENGLISH.json', root);
  assert(existsSync(sourceUrl), 'source-material bundle must be committed');
  const doc = JSON.parse(readFileSync(sourceUrl, 'utf8'));
  const entrepreneurship = doc.topics.find(topic => topic.topic === 'Register: Entrepreneurship');
  const capitalMarket = doc.topics.find(topic => topic.topic === 'Capital Market');
  assert(entrepreneurship);
  assert(capitalMarket);
  assert.equal(entrepreneurship.official_page, '14');
  assert.equal(capitalMarket.official_page, '14');
  assert.equal(entrepreneurship.source_block_index, capitalMarket.source_block_index);
  assert.deepEqual(entrepreneurship.source_block_indices, capitalMarket.source_block_indices);
  assert.match(entrepreneurship.source_material, /terminologies relating to/i);
  assert.match(entrepreneurship.source_material, /entrepreneurship/i);
  assert.doesNotMatch(entrepreneurship.source_material, /Stock Exchange/);
  assert.match(capitalMarket.source_material, /Stock Exchange/);
  assert.doesNotMatch(capitalMarket.source_material, /terminologies relating to entrepreneurship/i);
});

test('JSS2 English preserves TOC titles and records the distinct detailed-page headings', t => {
  const sourceUrl = new URL('JSS2_ENGLISH.json', root);
  assert(existsSync(sourceUrl), 'source-material bundle must be committed');
  const doc = JSON.parse(readFileSync(sourceUrl, 'utf8'));
  const page18 = doc.topics.find(topic => topic.official_page === '18');
  const page19 = doc.topics.find(topic => topic.official_page === '19');
  assert.equal(page18?.topic, 'Reading and Appreciation of short plays');
  assert.equal(page18?.source_heading, 'Reading and Appreciating class-appropriate plays');
  assert.equal(page19?.topic, 'Creating good skits');
  assert.equal(page19?.source_heading, 'Skit-making');
});


test('the six outstanding JSS1 and SS1 topics have exact official source-page mappings', t => {
  const expectedTopics = [
    { source: 'JSS1_CRS', cls: 'JSS1', subject: 'CRS', title: 'Call to Repentance', page: '13', printed: '14', pdfIndex: 26, offset: 1, block: 14 },
    { source: 'JSS1_PHE', cls: 'JSS1', subject: 'Physical & Health Education', title: 'Disaster and risk management', page: '17', printed: '18', pdfIndex: 30, offset: 1, block: 17 },
    { source: 'JSS1_SOCIAL_CITIZENSHIP', cls: 'JSS1', subject: 'Social and Citizenship Studies', title: 'Common Crimes and Insecurity', page: '4', printed: '4', pdfIndex: 18, offset: 0, block: 4 },
    { source: 'SS1_ENGLISH', cls: 'SS1', subject: 'English Language', title: 'Idiomatic Expressions', page: '22', printed: '21', pdfIndex: 35, offset: -1, block: 21 },
    { source: 'SS1_ENGLISH', cls: 'SS1', subject: 'English Language', title: 'Noun Phrase', page: '28', printed: '27', pdfIndex: 41, offset: -1, block: 27, heading: 'Nouns Phrase' },
    { source: 'SS1_ENGLISH', cls: 'SS1', subject: 'English Language', title: 'Comprehension: Reading to Identify the writer’s mood, tone and purpose and the relationship between purpose and tone', page: '29', printed: '28', pdfIndex: 42, offset: -1, block: 28 },
  ];
  const sourceDocs = new Map();
  for (const expectedTopic of expectedTopics) {
    const sourceUrl = new URL(`${expectedTopic.source}.json`, root);
    assert(existsSync(sourceUrl), 'source-material bundle must be committed');
    if (!sourceDocs.has(expectedTopic.source)) sourceDocs.set(expectedTopic.source, JSON.parse(readFileSync(sourceUrl, 'utf8')));
    const doc = sourceDocs.get(expectedTopic.source);
    const matches = doc.topics.filter(topic => normalize(topic.topic) === normalize(expectedTopic.title));
    assert.equal(matches.length, 1, `${expectedTopic.source}: expected exactly one ${expectedTopic.title}`);
    const topic = matches[0];
    assert.equal(topic.class, expectedTopic.cls);
    assert.equal(topic.subject, expectedTopic.subject);
    assert.equal(String(topic.official_page), expectedTopic.page);
    assert.equal(String(topic.pdf_printed_page), expectedTopic.printed);
    assert.equal(topic.pdf_page_index, expectedTopic.pdfIndex);
    assert.equal(topic.pdf_page_offset, expectedTopic.offset);
    assert.deepEqual(topic.source_block_indices, [expectedTopic.block]);
    if (expectedTopic.heading) assert.equal(topic.source_heading, expectedTopic.heading);
    assert(topic.source_material.length > 500, `${expectedTopic.title}: source material must be substantive`);
    assert(topic.source_block_indices.length > 0, `${expectedTopic.title}: source block provenance is required`);
    assert(topic.pdf_learning_outcome.length > 0, `${expectedTopic.title}: official learning outcome is required`);
    assert.match(topic.source_material, /Learning\s+Outcomes?/i);
  }
});


test('the six requested topics have student teaching content, activities and assessment coverage', () => {
  const crs = readFileSync(new URL('../docs/curriculum/incoming/jss1/student_packages/christian-religious-studies/13-call-to-repentance.md', import.meta.url), 'utf8');
  const phe = readFileSync(new URL('../docs/curriculum/incoming/jss1/student_packages/physical-health-education/17-disaster-and-risk-management.md', import.meta.url), 'utf8');
  const social = readFileSync(new URL('../docs/curriculum/incoming/jss1/student_packages/social-citizenship-studies/04-common-crimes-and-insecurity.md', import.meta.url), 'utf8');
  const english = JSON.parse(readFileSync(new URL('../backend/src/db/ss1/subjects/english.json', import.meta.url), 'utf8'));
  const mood = english.lessons.find(lesson => lesson.id === 'SUP-SS1-ENGLISH-MOOD-TONE-PURPOSE-T1');
  const idioms = english.lessons.find(lesson => lesson.id === 'SUP-SS1-ENGLISH-IDIOMS-T1');
  const nounPhrase = english.lessons.find(lesson => lesson.id === 'SUP-SS1-ENGLISH-NOUN-PHRASE-FUNCTIONS-T1');

  assert.match(crs, /Call to Repentance/);
  assert.match(crs, /printed page 13/);
  assert.match(crs, /King David/);
  assert.match(crs, /people of Nineveh/);
  assert.match(crs, /John the Baptist/);
  assert.match(crs, /Jesus Christ/);
  assert.match(crs, /Total: 20 marks/);
  assert.match(crs, /Safeguarding and teaching note/);

  assert.match(phe, /Disaster and risk management/i);
  assert.match(phe, /printed page 17/);
  assert.match(phe, /Assessment/);
  assert.match(phe, /Marking/i);
  assert.match(social, /Common Crimes and Insecurity/);
  assert.match(social, /printed page 4/);
  assert.match(social, /Assessment/);
  assert.match(social, /Marking:/);

  for (const lesson of [mood, idioms, nounPhrase]) assert(lesson, 'SS1 English lesson must exist');
  assert.equal(mood.objectives.length, 5);
  assert.equal(mood.practice.length, 6);
  assert.match(mood.body, /MOOD/);
  assert.match(mood.body, /TONE/);
  assert.match(mood.body, /PURPOSE/);
  assert.match(idioms.body, /Idioms for difficulty and endurance/);
  assert.match(nounPhrase.body, /A noun phrase is a group of words/);
});
