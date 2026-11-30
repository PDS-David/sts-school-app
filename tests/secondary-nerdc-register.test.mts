import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../docs/curriculum/secondary/jss1/', import.meta.url);
function parseCsv(source: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let field = ''; let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) { if (ch === '"' && source[i + 1] === '"') { field += '"'; i++; } else if (ch === '"') quoted = false; else field += ch; }
    else if (ch === '"' && field.length === 0) quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field); if (row.some(value => value.length)) rows.push(row); row = []; field = ''; }
    else if (ch !== '\r') field += ch;
  }
  if (field.length || row.length) { row.push(field); if (row.some(value => value.length)) rows.push(row); }
  return rows;
}

test('JSS1 NERDC Physical & Health Education register contains all 18 official TOC topics', () => {
  const rows = parseCsv(readFileSync(new URL('NERDC_JSS1_PHE_TOC.csv', root), 'utf8'));
  const [header, ...data] = rows;
  assert.deepEqual(header, ['class','subject','theme','topic','official_page','learning_outcome','source_title','edition','source_url','extraction_status','outcome_status','binary_sha256','term_allocation']);
  assert.equal(data.length, 18);
  assert(data.every(row => row.length === header.length));
  assert(data.every(row => row[0] === 'JSS1' && row[1] === 'Physical & Health Education'));
  assert(data.every(row => row[9] === 'TOC_AND_OVERVIEW_VERIFIED'));
  assert(data.every(row => row[10] === 'CONCISE_OVERVIEW_PARAPHRASE'));
  assert(data.every(row => row[11] === 'ad9529230f2ddedb64c35accfdd3b00f5f9967626ff4f987360b23d4e8dfc18a'));
  assert(data.every(row => row[12] === 'NOT_SPECIFIED'));
});


test('JSS1 NERDC Christian Religious Studies register contains all 16 official TOC topics', () => {
  const rows = parseCsv(readFileSync(new URL('NERDC_JSS1_CRS_TOC.csv', root), 'utf8'));
  const [header, ...data] = rows;
  assert.deepEqual(header, ['class','subject','theme','topic','official_page','learning_outcome','source_title','edition','source_url','extraction_status','outcome_status','binary_sha256','term_allocation']);
  assert.equal(data.length, 16);
  assert(data.every(row => row.length === header.length));
  assert(data.every(row => row[0] === 'JSS1' && row[1] === 'CRS'));
  assert(data.every(row => row[9] === 'TOC_AND_OVERVIEW_VERIFIED'));
  assert(data.every(row => row[10] === 'CONCISE_OVERVIEW_PARAPHRASE'));
  assert(data.every(row => row[11] === '6c465aa9d01935c6956ac897fd91066aa112a6e94b9e926e9e6c3a91b2995f2b'));
  assert(data.every(row => row[12] === 'NOT_SPECIFIED'));
});


test('official NERDC PDF fingerprint manifest contains 14 unique, valid SHA-256 records', () => {
  const rows = parseCsv(readFileSync(new URL('../docs/curriculum/NERDC_OFFICIAL_PDF_FINGERPRINTS.csv', import.meta.url), 'utf8'));
  const [header, ...data] = rows;
  assert.deepEqual(header, ['source_id','class','subject','source_url','bytes','sha256','verified_workflow_run','verified_date']);
  assert.equal(data.length, 14);
  assert.equal(new Set(data.map(row => row[0])).size, 14);
  assert(data.every(row => row.length === header.length));
  assert(data.every(row => /^[a-f0-9]{64}$/.test(row[5])));
  assert(data.every(row => /^[1-9][0-9]*$/.test(row[4])));
  assert(data.every(row => /^https:\/\/lmis\.nerdcportals\.com\.ng\//.test(row[3])));
});


test('JSS1 PHE and CRS topic registers match the official binary fingerprint manifest', () => {
  const manifest = parseCsv(readFileSync(new URL('../../NERDC_OFFICIAL_PDF_FINGERPRINTS.csv', root), 'utf8'));
  const [header, ...data] = manifest;
  const index = Object.fromEntries(header.map((name, i) => [name, i]));
  for (const sourceId of ['JSS1_PHE', 'JSS1_CRS']) {
    const source = data.find(row => row[index.source_id] === sourceId);
    assert(source, `missing fingerprint manifest entry: ${sourceId}`);
    const registerFile = sourceId === 'JSS1_PHE' ? 'NERDC_JSS1_PHE_TOC.csv' : 'NERDC_JSS1_CRS_TOC.csv';
    const register = parseCsv(readFileSync(new URL(registerFile, root), 'utf8'));
    const registerHeader = register[0];
    const shaIndex = registerHeader.indexOf('binary_sha256');
    const urlIndex = registerHeader.indexOf('source_url');
    assert(register.slice(1).every(row => row[shaIndex] === source[index.sha256]));
    assert(register.slice(1).every(row => row[urlIndex] === source[index.source_url]));
  }
});


const additionalOfficialRegisters = [
  { file: 'NERDC_JSS1_ENGLISH_STUDIES_TOC.csv', cls: 'JSS1', subject: 'English Studies', count: 17, outcomeStatus: 'TOPIC_OUTCOME_VERIFIED', sha: 'b7d866a706627d80429a88c0c35654a3138605d8b764d3d57e87f073085673b5' },
  { file: 'NERDC_JSS1_SOCIAL_AND_CITIZENSHIP_STUDIES_TOC.csv', cls: 'JSS1', subject: 'Social and Citizenship Studies', count: 29, outcomeStatus: 'THEME_OUTCOME_VERIFIED', sha: 'f5ec1c33caf64ebc5cac6bd8cc1de00dff5414007dbc734f2127c490ef413aab' },
  { file: '../jss2/NERDC_JSS2_ENGLISH_STUDIES_TOC.csv', cls: 'JSS2', subject: 'English Studies', count: 20, outcomeStatus: 'TOPIC_OUTCOME_VERIFIED', sha: '4f845ccc7fffe91185b14488bdb3c3763dd9cb978ed29d98a085a66732c00037' },
  { file: '../jss2/NERDC_JSS2_NIGERIAN_HISTORY_TOC.csv', cls: 'JSS2', subject: 'Nigerian History', count: 7, outcomeStatus: 'TOPIC_OUTCOME_VERIFIED', sha: 'c38882f938eb5bf2e9ffe31b0496f612270f72d5e3e5fa04b9c15b31ca16f048' },
  { file: '../ss1/NERDC_SS1_ENGLISH_LANGUAGE_TOC.csv', cls: 'SS1', subject: 'English Language', count: 40, outcomeStatus: 'TOPIC_OUTCOME_VERIFIED', sha: '8aa3b6cbfbc53bb9953d0a5bcc86f736cae2b929280f89bfe40a96f7dd68d709' },
  { file: '../ss1/NERDC_SS1_BIOLOGY_TOC.csv', cls: 'SS1', subject: 'Biology', count: 20, outcomeStatus: 'TOPIC_OUTCOME_VERIFIED', sha: '7ad0d6d5391e823d618d929267086845ba8bd2742678750a40daa887276a0dbe' },
  { file: '../ss1/NERDC_SS1_DIGITAL_TECHNOLOGIES_TOC.csv', cls: 'SS1', subject: 'Digital Technologies', count: 17, outcomeStatus: 'TOPIC_OUTCOME_VERIFIED', sha: '9c7f58956e0f6e32c7b4bd073ea5e536765912538bee525bccaee74212852f36' },
  { file: '../ss2/NERDC_SS2_VISUAL_ARTS_TOC.csv', cls: 'SS2', subject: 'Visual Arts', count: 22, outcomeStatus: 'TOPIC_OUTCOME_VERIFIED', sha: 'd8ecad74842bde568f9906d262286de15abea3b1826f32763acae30bb16eda66' },
];


test('JSS2 English register includes the official page 18 literature topic and exact page 19 title', () => {
  const rows = parseCsv(readFileSync(new URL('../jss2/NERDC_JSS2_ENGLISH_STUDIES_TOC.csv', root), 'utf8'));
  const [header, ...data] = rows;
  const pageIndex = header.indexOf('official_page');
  const topicIndex = header.indexOf('topic');
  const outcomeIndex = header.indexOf('learning_outcome');
  assert.deepEqual(data.map(row => Number(row[pageIndex])), Array.from({ length: 20 }, (_, index) => index + 1));
  const page18 = data.find(row => row[pageIndex] === '18');
  const page19 = data.find(row => row[pageIndex] === '19');
  assert(page18);
  assert(page19);
  assert.equal(page18[topicIndex], 'Reading and Appreciation of short plays');
  assert.equal(page18[outcomeIndex], 'Read, appreciate and act short plays');
  assert.equal(page19[topicIndex], 'Creating good skits');
});

for (const source of additionalOfficialRegisters) {
  test(`${source.cls} ${source.subject} NERDC topic register is complete against the PDF table of contents`, () => {
    const rows = parseCsv(readFileSync(new URL(source.file, root), 'utf8'));
    const [header, ...data] = rows;
    assert.deepEqual(header, ['class','subject','theme','topic','official_page','learning_outcome','source_title','edition','source_url','extraction_status','outcome_status','binary_sha256','term_allocation']);
    assert.equal(data.length, source.count);
    assert(data.every(row => row.length === header.length));
    assert(data.every(row => row[0] === source.cls && row[1] === source.subject));
    assert(data.every(row => row[9] === 'TOC_VERIFIED'));
    assert(data.every(row => row[10] === source.outcomeStatus));
    assert(data.every(row => row[5].trim().length > 0));
    assert(data.every(row => row[11] === source.sha));
    assert(data.every(row => row[12] === 'NOT_SPECIFIED'));
  });
}
