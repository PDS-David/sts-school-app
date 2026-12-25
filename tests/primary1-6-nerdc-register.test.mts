import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

function parseCsv(source: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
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
    else if (char === '\n') {
      row.push(field);
      if (row.some(value => value.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else if (char !== '\r') field += char;
  }
  assert.equal(quoted, false, 'CSV must not end inside a quoted field');
  if (row.length || field.length) { row.push(field); if (row.some(value => value.length > 0)) rows.push(row); }
  return rows;
}

const root = new URL('../docs/curriculum/primary1-6/', import.meta.url);

test('Primary 4 NERDC Basic Digital Literacy TOC register is structurally valid and remains TOC-only', () => {
  const rows = parseCsv(readFileSync(new URL('NERDC_PRIMARY4_BASIC_DIGITAL_LITERACY_TOC.csv', root), 'utf8'));
  const [header, ...data] = rows;
  assert.deepEqual(header, ['class','subject','theme','topic','official_page','source_title','edition','source_url','topic_status','outcome_status','binary_sha256','term_allocation']);
  assert.equal(data.length, 23);
  assert(data.every(row => row.length === header.length), 'every CSV row must match the header width');
  assert(data.every(row => row[0] === 'Primary 4' && row[1] === 'Basic Digital Literacy'));
  assert.equal(new Set(data.map(row => row[4])).size, 23, 'TOC page references must be unique');
  assert(data.every(row => row[8] === 'TOC_VERIFIED'));
  assert(data.every(row => row[9] === 'NOT_YET_EXTRACTED'));
  assert(data.every(row => row[10] === 'beb64ca447ee992ad20cdbc052536e0201372d38346814543d1d9fd58558f82d'));
  assert(data.every(row => row[11] === 'NOT_SPECIFIED'));
});

test('Primary 4 NERDC CRS register contains all 11 official topics and grouped outcomes', () => {
  const rows = parseCsv(readFileSync(new URL('NERDC_PRIMARY4_CRS_TOPICS_OUTCOMES.csv', root), 'utf8'));
  const [header, ...data] = rows;
  assert.deepEqual(header, ['class','subject','theme','topic','official_page','learning_outcome','performance_objectives_summary','source_title','edition','source_url','extraction_status','binary_sha256','term_allocation']);
  assert.equal(data.length, 11);
  assert(data.every(row => row.length === header.length), 'every CSV row must match the header width');
  assert(data.every(row => row[0] === 'Primary 4' && row[1] === 'Christian Religious Studies'));
  assert.equal(new Set(data.map(row => row[4])).size, 11, 'topic page references must be unique');
  assert(data.every(row => row[5].length > 0 && row[6].length > 0));
  assert(data.every(row => row[10] === 'TOPIC_AND_OUTCOME_VERIFIED'));
  assert(data.every(row => row[11] === 'e446b1a7c6adae310d520cc4696de4a060a4b9260391ed05e4c3771866e3f3bc'));
  assert(data.every(row => row[12] === 'NOT_SPECIFIED'));
});

test('Primary 1–6 NERDC subject offering denominator preserves optional and pupil-choice rules', () => {
  const rows = parseCsv(readFileSync(new URL('../docs/curriculum/primary1-6/NERDC_PRIMARY1_6_SUBJECT_OFFERINGS.csv', import.meta.url), 'utf8'));
  const [header, ...data] = rows;
  assert.deepEqual(header, ['class','class_band','subject_as_listed_by_nerdc','offering_status','subject_slot','choice_group','choice_option','source_document','source_date','source_url']);
  assert.equal(data.length, 87);
  assert(data.every(row => row.length === header.length), 'every subject-offering row must match the header width');
  for (let grade = 1; grade <= 6; grade++) {
    const cls = `Primary ${grade}`;
    const entries = data.filter(row => row[0] === cls);
    const lower = grade <= 3;
    assert.equal(entries.length, lower ? 13 : 16);
    const requiredSlots = new Set(entries.filter(row => row[3] !== 'OPTIONAL').map(row => row[4]));
    const optionalSlots = new Set(entries.filter(row => row[3] === 'OPTIONAL').map(row => row[4]));
    assert.equal(requiredSlots.size, lower ? 9 : 11);
    assert.equal(optionalSlots.size, lower ? 1 : 2);
    const optionalNames = entries.filter(row => row[3] === 'OPTIONAL').map(row => row[2]).sort();
    assert.deepEqual(optionalNames, lower
      ? ['Arabic Language (Optional)']
      : ['Arabic Language (Optional)', 'French (Optional)']);
    const languages = entries.filter(row => row[5] === 'NIGERIAN_LANGUAGE');
    const religion = entries.filter(row => row[5] === 'RELIGIOUS_STUDY');
    assert.deepEqual(languages.map(row => row[6]).sort(), ['Hausa','Igbo','Yoruba']);
    assert.deepEqual(religion.map(row => row[6]).sort(), ['CRS','IS']);
    assert(entries.every(row => row[8] === '2025-09-08'));
  }
});


test('Primary 1 and Primary 2 owner-uploaded bundles are reconciled without overstating absent bundles', () => {
  const rows = parseCsv(readFileSync(new URL('NERDC_PRIMARY1_6_SOURCE_STATUS.csv', root), 'utf8'));
  const status = (cls: string, subject: string, option = '') => rows.slice(1).find(row =>
    row[0] === cls && row[2] === subject && row[6] === option
  );
  const p1 = rows.slice(1).filter(row => row[0] === 'Primary 1' && row[7] === 'TOPIC_AND_OUTCOME_VERIFIED');
  const p2 = rows.slice(1).filter(row => row[0] === 'Primary 2' && row[7] === 'TOPIC_AND_OUTCOME_VERIFIED');
  assert.equal(p1.length, 13);
  assert.equal(p2.length, 11);
  assert.equal(status('Primary 2', 'Nigerian Languages (One Nigerian Language)', 'Igbo')?.[7], 'SOURCE_NOT_RETRIEVED');
  assert.equal(status('Primary 2', 'Cultural & Creative Arts (CCA)')?.[7], 'TOPIC_AND_OUTCOME_VERIFIED');
  assert.equal(status('Primary 2', 'Cultural & Creative Arts (CCA)')?.[12], 'OWNER_UPLOADED_2026-12-24');
  assert.equal(status('Primary 2', 'Social and Citizenship Studies')?.[7], 'TOPIC_AND_OUTCOME_VERIFIED');
  assert.equal(status('Primary 2', 'Social and Citizenship Studies')?.[12], 'OWNER_UPLOADED_2026-12-24');
  assert.equal(status('Primary 2', 'Arabic Language (Optional)')?.[7], 'SOURCE_NOT_RETRIEVED');
  for (const row of [...p1, ...p2]) {
    assert.match(row[10], /^[a-f0-9]{64}$/);
    assert.equal(row[9], 'TOPIC_LEVEL_OUTCOMES_VERIFIED');
  }
});

test('Primary 4 NERDC English Studies register contains all 19 official TOC topics', () => {
  const rows = parseCsv(readFileSync(new URL('NERDC_PRIMARY4_ENGLISH_STUDIES_TOC.csv', root), 'utf8'));
  const [header, ...data] = rows;
  assert.deepEqual(header, ['class','subject','theme','topic','official_page','learning_outcome','source_title','edition','source_url','extraction_status','outcome_status','binary_sha256','term_allocation']);
  assert.equal(data.length, 19);
  assert(data.every(row => row.length === header.length));
  assert(data.every(row => row[0] === 'Primary 4' && row[1] === 'English Studies'));
  assert(data.every(row => row[9] === 'TOC_AND_OVERVIEW_VERIFIED'));
  assert(data.every(row => row[10] === 'OVERVIEW_ONLY'));
  assert(data.every(row => row[11] === '5178716024e91a9f1b81b474d32724bbc60dbf4ec045940e621a5c3509f6e8a0'));
  assert(data.every(row => row[12] === 'NOT_SPECIFIED'));
});


test('Primary 1-6 NERDC gap matrix covers every required and optional subject slot', () => {
  const rows = parseCsv(readFileSync(new URL('NERDC_PRIMARY1_6_LEGACY_SUBJECT_GAP_MATRIX.csv', root), 'utf8'));
  const [header, ...data] = rows;
  assert.deepEqual(header, ['class_band','nerdc_subject_or_option','offering_status','candidate_legacy_subjects','mapping_status','required_action','source_authority']);
  assert.equal(data.length, 23);
  const lower = data.filter(row => row[0] === 'Primary 1-3');
  const upper = data.filter(row => row[0] === 'Primary 4-6');
  assert.equal(lower.length, 10);
  assert.equal(upper.length, 13);
  assert.equal(lower.filter(row => row[2].startsWith('REQUIRED')).length, 9);
  assert.equal(upper.filter(row => row[2].startsWith('REQUIRED')).length, 11);
  assert(lower.some(row => row[1] === 'Nigerian History' && row[4] === 'MISSING_SOURCE'));
  assert(upper.some(row => row[1] === 'Basic Digital Literacy' && row[3] === 'Computer Studies'));
  assert(upper.every(row => row[5].length > 0));
});


test('Primary 1 NERDC CCA register contains all 16 official TOC topics', () => {
  const rows = parseCsv(readFileSync(new URL('NERDC_PRIMARY1_CCA_TOC.csv', root), 'utf8'));
  const [header, ...data] = rows;
  assert.deepEqual(header, ['class','subject','theme','topic','official_page','learning_outcome','source_title','edition','source_url','extraction_status','outcome_status','binary_sha256','term_allocation']);
  assert.equal(data.length, 16);
  assert(data.every(row => row.length === header.length));
  assert(data.every(row => row[0] === 'Primary 1' && row[1] === 'Cultural & Creative Arts'));
  assert(data.every(row => row[9] === 'TOC_AND_OVERVIEW_VERIFIED'));
  assert(data.every(row => row[10] === 'OVERVIEW_ONLY'));
  assert(data.every(row => row[11] === '14401149d1dd2249f1e443d40d771be2bf99dd83ce7536163311cfc2cc0bbe3b'));
  assert(data.every(row => row[12] === 'NOT_SPECIFIED'));
});



test('Primary 4 Basic Digital Literacy TOC preserves the official 23-topic sequence and page numbers', () => {
  const rows = parseCsv(readFileSync(new URL('NERDC_PRIMARY4_BASIC_DIGITAL_LITERACY_TOC.csv', root), 'utf8'));
  const [header, ...data] = rows;
  assert.deepEqual(header, ['class','subject','theme','topic','official_page','source_title','edition','source_url','topic_status','outcome_status','binary_sha256','term_allocation']);
  assert.equal(data.length, 23);
  const pageByTopic = new Map(data.map(row => [row[3], row[4]]));
  assert.equal(pageByTopic.get('Digital Content Creation'), '10');
  assert.equal(pageByTopic.get('Online Safety'), '11');
  assert.equal(pageByTopic.get('Safe Internet Use'), '12');
  assert.equal(pageByTopic.get('Phishing'), '13');
  assert.equal(pageByTopic.get('Cyberbullying'), '14');
  assert.equal(pageByTopic.get('Artificial Intelligence (AI)'), '24');
  assert.equal(pageByTopic.has('Safety and Protection'), false, 'theme label must not be imported as a topic');
});

test('Primary 1-6 source status register covers all 87 NERDC subject-option rows', () => {
  const offerings = parseCsv(readFileSync(new URL('NERDC_PRIMARY1_6_SUBJECT_OFFERINGS.csv', root), 'utf8'));
  const status = parseCsv(readFileSync(new URL('NERDC_PRIMARY1_6_SOURCE_STATUS.csv', root), 'utf8'));
  const [offeringHeader, ...offeringRows] = offerings;
  const [statusHeader, ...statusRows] = status;
  assert.deepEqual(statusHeader, ['class','class_band','nerdc_subject_as_listed','offering_status','subject_slot','choice_group','choice_option','source_status','verified_topic_count','outcome_status','binary_sha256','term_allocation','source_url','notes']);
  assert.equal(statusRows.length, 87);
  assert.equal(statusRows.length, offeringRows.length);
  const key = row => [row[0], row[2], row[6]].join('|');
  assert.deepEqual(statusRows.map(key).sort(), offeringRows.map(key).sort());
  assert(statusRows.some(row => row[0] === 'Primary 1' && row[2] === 'Cultural & Creative Arts (CCA)' && row[7] === 'TOPIC_AND_OUTCOME_VERIFIED' && row[8] === '16' && row[9] === 'TOPIC_LEVEL_OUTCOMES_VERIFIED'));
  assert(statusRows.some(row => row[0] === 'Primary 4' && row[2] === 'English Studies' && row[7] === 'TOPIC_AND_OUTCOME_VERIFIED' && row[8] === '19' && row[9] === 'TOPIC_LEVEL_OUTCOMES_VERIFIED'));
  assert(statusRows.some(row => row[0] === 'Primary 4' && row[2] === 'Basic Digital Literacy' && row[7] === 'TOC_VERIFIED' && row[8] === '23'));
  assert(statusRows.some(row => row[0] === 'Primary 4' && row[2] === 'CRS (For Christian Pupils Only)' && row[7] === 'TOPIC_AND_OUTCOME_VERIFIED' && row[8] === '11'));
  assert(statusRows.every(row => row[7] === 'SOURCE_NOT_RETRIEVED' ? row[10] === 'NOT_RETRIEVED' : /^[a-f0-9]{64}$/.test(row[10])));
});


test('Primary NERDC source-status SHA-256 values match the official PDF fingerprint manifest', () => {
  const status = parseCsv(readFileSync(new URL('NERDC_PRIMARY1_6_SOURCE_STATUS.csv', root), 'utf8'));
  const manifest = parseCsv(readFileSync(new URL('../NERDC_OFFICIAL_PDF_FINGERPRINTS.csv', root), 'utf8'));
  const [statusHeader, ...statusRows] = status;
  const [manifestHeader, ...manifestRows] = manifest;
  const statusIndex = Object.fromEntries(statusHeader.map((name, index) => [name, index]));
  const manifestIndex = Object.fromEntries(manifestHeader.map((name, index) => [name, index]));
  const primaryManifest = manifestRows.filter(row => row[manifestIndex.class].startsWith('Primary '));
  assert.equal(primaryManifest.length, 4);
  for (const source of primaryManifest) {
    const match = statusRows.find(row =>
      row[statusIndex.class] === source[manifestIndex.class] &&
      row[statusIndex.source_url] === source[manifestIndex.source_url]
    );
    assert(match, `missing source-status row for ${source[manifestIndex.source_id]}`);
    assert.equal(match[statusIndex.binary_sha256], source[manifestIndex.sha256]);
    assert.notEqual(match[statusIndex.source_status], 'SOURCE_NOT_RETRIEVED');
  }
});
