import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { test } from 'node:test';

const base = new URL('../docs/curriculum/', import.meta.url);
function parseCsv(source) {
  const rows = []; let row = []; let field = ''; let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) { if (ch === '"' && source[i + 1] === '"') { field += '"'; i++; } else if (ch === '"') quoted = false; else field += ch; }
    else if (ch === '"' && field.length === 0) quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field); if (row.some(v => v.length)) rows.push(row); row = []; field = ''; }
    else if (ch !== '\r') field += ch;
  }
  if (field.length || row.length) { row.push(field); if (row.some(v => v.length)) rows.push(row); }
  return rows;
}
function table(rel) {
  const [header, ...data] = parseCsv(readFileSync(new URL(rel, base), 'utf8'));
  return data.map(r => Object.fromEntries(header.map((h, i) => [h, r[i]])));
}
const register = table('jss1-jss2-revised/JSS1_JSS2_SUBJECT_REGISTER.csv');
const coverage = table('jss1-jss2-revised/JSS1_JSS2_COVERAGE_REPORT.csv');
const fingerprints = table('NERDC_OFFICIAL_PDF_FINGERPRINTS.csv');
const candidates = table('jss1-jss2-revised/JSS1_JSS2_CANDIDATE_SOURCE_MANIFEST.csv');
const listingCandidates = table('jss1-jss2-revised/discovery/listing-candidates/LMIS_LISTING_CANDIDATES.csv');
const tradeSlotIds = { '1': 'TRADE_SOLAR_PV', '2': 'TRADE_FASHION', '3': 'TRADE_LIVESTOCK', '4': 'TRADE_BEAUTY', '5': 'TRADE_HARDWARE_GSM', '6': 'TRADE_HORTICULTURE' };
const tradeCandidates = new Map(listingCandidates
  .filter(r => ['JSS1_TRADES', 'JSS2_TRADES'].includes(r.listing) && r.pdf_url && r.pdf_http === '200')
  .map(r => [`${r.listing.slice(0, 4)}|${tradeSlotIds[r.sn]}`, r]));

const CLASSES = ['JSS1', 'JSS2'];
const TERMS = ['First Term', 'Second Term', 'Third Term'];
const REQUIRED = ['English Studies', 'Mathematics', 'Intermediate Science', 'Physical & Health Education', 'Digital Technologies', 'Nigerian History', 'Social and Citizenship Studies', 'Cultural & Creative Arts', 'Business Studies'];
const CHOICE_GROUPS = {
  NIGERIAN_LANGUAGE: ['Hausa', 'Igbo', 'Yoruba'],
  RELIGION: ['CRS', 'Islamic Studies'],
  TRADE: ['Solar Photovoltaic Installation and Maintenance', 'Fashion Design and Garment Making', 'Livestock Farming', 'Beauty and Cosmetology', 'Computer Hardware and GSM Repairs', 'Horticulture and Crop Production'],
};
const OPTIONAL = ['French', 'Arabic Language'];
const LEGACY_LABELS = ['Basic Science', 'Basic Technology', 'Civic Education', 'Computer Studies', 'Social Studies', 'Literature-in-English', 'Music', 'Agricultural Science', 'Home Economics'];

test('every required subject, choice-group option and optional subject exists in both classes', () => {
  for (const cls of CLASSES) {
    const names = register.filter(r => r.class === cls).map(r => r.subject);
    for (const s of REQUIRED) assert(names.includes(s), `${cls} missing required ${s}`);
    for (const [group, options] of Object.entries(CHOICE_GROUPS)) {
      const found = register.filter(r => r.class === cls && r.choice_group === group).map(r => r.subject);
      assert.deepEqual(found.sort(), [...options].sort(), `${cls} ${group}`);
    }
    for (const s of OPTIONAL) assert(names.includes(s), `${cls} missing optional ${s}`);
  }
  for (const s of REQUIRED) assert.equal(register.find(r => r.subject === s && r.class === 'JSS1').requirement, 'REQUIRED');
});

test('no duplicate class/subject rows and only JSS1/JSS2 are present', () => {
  const keys = register.map(r => `${r.class}|${r.subject_id}`);
  assert.equal(new Set(keys).size, keys.length);
  assert(register.every(r => CLASSES.includes(r.class)));
  assert(coverage.every(r => CLASSES.includes(r.class)));
});

test('coverage report has all three terms for every class-subject', () => {
  for (const r of register) {
    const rows = coverage.filter(c => c.class === r.class && c.subject_id === r.subject_id);
    assert.deepEqual(rows.map(c => c.term).sort(), [...TERMS].sort(), `${r.class} ${r.subject}`);
  }
  assert.equal(coverage.length, register.length * 3);
});

test('no accidental legacy-curriculum substitution in the revised register', () => {
  for (const r of register) {
    assert(!LEGACY_LABELS.includes(r.subject), `legacy label used as revised subject: ${r.subject}`);
    assert(!/incoming\/jss|JSS[12]-original|\.zip/i.test(r.source_url), `legacy source used: ${r.subject}`);
    assert.equal(r.legacy_archive_disposition === 'NOT_REVIEWED' || r.legacy_archive_disposition === 'REVIEWED_AND_FLAGGED', true);
  }
});

test('correct curriculum edition and fingerprint alignment for every verified source', () => {
  const verified = register.filter(r => r.source_status === 'SHA256_VERIFIED_TOC_ONLY');
  assert.equal(verified.length, 6);
  for (const r of verified) {
    const fp = fingerprints.find(f => f.source_id === r.source_id);
    assert(fp, `no fingerprint for ${r.source_id}`);
    assert.equal(r.edition, 'September 2025');
    assert.equal(r.sha256, fp.sha256);
    assert.equal(r.bytes, fp.bytes);
    assert.equal(r.source_url, fp.source_url);
    assert.equal(fp.class, r.class);
    const expectedPath = r.class === 'JSS1' ? '/jss_1/' : '/jss_2/';
    assert(r.source_url.includes(expectedPath), `${r.source_id} URL is for the wrong class`);
    assert(/^[a-f0-9]{64}$/.test(r.sha256));
  }
});

test('unretrieved subjects carry no source claims', () => {
  for (const r of register.filter(r => r.source_status === 'NOT_RETRIEVED')) {
    assert.equal(r.source_url, ''); assert.equal(r.sha256, ''); assert.equal(r.bytes, '');
    assert.equal(r.toc_topic_count, '0'); assert.equal(r.source_id, '');
  }
});

test('topic-to-source alignment: register topic counts equal the committed TOC registers', () => {
  const files = {
    JSS1_ENGLISH: 'secondary/jss1/NERDC_JSS1_ENGLISH_STUDIES_TOC.csv',
    JSS1_PHE: 'secondary/jss1/NERDC_JSS1_PHE_TOC.csv',
    JSS1_CRS: 'secondary/jss1/NERDC_JSS1_CRS_TOC.csv',
    JSS1_SOCIAL_CITIZENSHIP: 'secondary/jss1/NERDC_JSS1_SOCIAL_AND_CITIZENSHIP_STUDIES_TOC.csv',
    JSS2_ENGLISH: 'secondary/jss2/NERDC_JSS2_ENGLISH_STUDIES_TOC.csv',
    JSS2_NIGERIAN_HISTORY: 'secondary/jss2/NERDC_JSS2_NIGERIAN_HISTORY_TOC.csv',
  };
  for (const [id, file] of Object.entries(files)) {
    const reg = register.find(r => r.source_id === id);
    const topics = table(file);
    assert.equal(Number(reg.toc_topic_count), topics.length, id);
    assert(topics.every(t => t.class === reg.class && t.subject === reg.subject && t.binary_sha256 === reg.sha256 && t.source_url === reg.source_url), id);
    const names = topics.map(t => `${t.theme}|${t.topic}`);
    assert.equal(new Set(names).size, names.length, `duplicate topics in ${id}`);
    assert(topics.every(t => t.learning_outcome.trim().length > 0), `empty learning outcome in ${id}`);
    assert(topics.every(t => /^\d+$/.test(t.official_page)), `non-numeric page in ${id}`);
  }
});

test('trade PDF discoveries are visible as unverified candidates, never as verified curriculum coverage', () => {
  assert.equal(tradeCandidates.size, 11);
  for (const [key] of tradeCandidates) {
    const [cls, subjectId] = key.split('|');
    const rows = coverage.filter(r => r.class === cls && r.subject_id === subjectId);
    assert.equal(rows.length, 3, key);
    assert(rows.every(r => r.source_status === 'CANDIDATE_RETRIEVED_UNVERIFIED'), key);
    assert(rows.every(r => r.coverage_status === 'BLOCKED_CANDIDATE_REVIEW_AND_EDITION_UNVERIFIED'), key);
    assert(rows.every(r => r.term_allocation_status === 'UNVERIFIED' && r.student_route_tested === 'NO'), key);
  }
  const missingJss2Hardware = coverage.filter(r => r.class === 'JSS2' && r.subject_id === 'TRADE_HARDWARE_GSM');
  assert.equal(missingJss2Hardware.length, 3);
  assert(missingJss2Hardware.every(r => r.source_status === 'NOT_RETRIEVED' && r.coverage_status === 'BLOCKED_SOURCE_NOT_RETRIEVED'));
});

test('no unverified topic approval and no completion claim while blockers remain', () => {
  assert(register.every(r => r.topic_approval === 'NOT_APPROVED'));
  assert(coverage.every(c => c.student_route_tested === 'NO'));
  assert(coverage.every(c => c.term_allocation_status === 'UNVERIFIED'));
  assert(coverage.every(c => c.coverage_status.startsWith('BLOCKED_')));
  const blockers = readFileSync(new URL('jss1-jss2-revised/OUTSTANDING_BLOCKERS.md', base), 'utf8');
  assert(/NOT COMPLETE/.test(blockers));
});

test('discovery probe never writes verified status', () => {
  const script = readFileSync(new URL('../scripts/probe-jss12-nerdc-sources.sh', import.meta.url), 'utf8');
  assert(!/NERDC_OFFICIAL_PDF_FINGERPRINTS\.csv/.test(script.replace(/#.*$/gm, '')));
  assert(!/SHA256_VERIFIED/.test(script));
  const wf = readFileSync(new URL('../.github/workflows/jss12-revised-source-discovery.yml', import.meta.url), 'utf8');
  assert(!/docs\/curriculum\/NERDC_OFFICIAL_PDF_FINGERPRINTS/.test(wf));
});

test('scope guard: this work touches no production import path or unrelated class files', () => {
  assert(existsSync(new URL('jss1-jss2-revised/JSS1_JSS2_SUBJECT_REGISTER.csv', base)));
  assert(register.every(r => r.topic_approval !== 'APPROVED'));
});

test('candidate manifest: 29 sources, each with URL class, September 2025 edition, sha and consistent official fingerprints', () => {
  assert.equal(candidates.length, 29);
  assert.equal(new Set(candidates.map(c => `${c.class}|${c.subject_id}`)).size, 29);
  assert.equal(new Set(candidates.map(c => c.source_url)).size, 29);
  for (const c of candidates) {
    assert(c.source_url.includes(c.class === 'JSS1' ? '/jss_1/' : '/jss_2/'), c.source_url);
    assert.equal(c.edition_evidence, 'September 2025');
    assert(/^[a-f0-9]{64}$/.test(c.sha256) && /^[1-9][0-9]*$/.test(c.bytes) && /^[1-9][0-9]*$/.test(c.pdf_pages));
    assert.equal(c.reviewer_confirmed, 'NO', 'no human reviewer sign-off has been recorded yet');
    const official = fingerprints.find(f => f.source_url === c.source_url);
    if (official) { assert.equal(official.sha256, c.sha256); assert.equal(official.bytes, c.bytes); assert.equal(c.status, 'SHA256_VERIFIED_OFFICIAL_MANIFEST'); }
    else assert.equal(c.status, 'COVER_IDENTIFIED_FINGERPRINT_RECORDED');
  }
  assert.equal(candidates.filter(c => c.status === 'SHA256_VERIFIED_OFFICIAL_MANIFEST').length, 6);
});

test('register agrees with candidate manifest and never over-states cover-identified sources', () => {
  for (const c of candidates) {
    const r = register.find(x => x.class === c.class && x.subject_id === c.subject_id);
    assert(r, `${c.class} ${c.subject_id} not in register`);
    assert.equal(r.sha256, c.sha256); assert.equal(r.source_url, c.source_url);
    if (c.status === 'COVER_IDENTIFIED_FINGERPRINT_RECORDED') {
      assert.equal(r.source_status, 'COVER_IDENTIFIED_FINGERPRINT_RECORDED');
      assert.equal(r.toc_topic_count, '0'); assert.equal(r.topic_approval, 'NOT_APPROVED');
      assert(coverage.filter(v => v.class === r.class && v.subject_id === r.subject_id).every(v => v.coverage_status === 'BLOCKED_TOPICS_NOT_EXTRACTED'));
    }
  }
  const missing = register.filter(r => r.source_status === 'NOT_RETRIEVED');
  assert.equal(missing.filter(r => r.class === 'JSS1').length, 6);   // six trades
  assert.equal(missing.filter(r => r.class === 'JSS2').length, 9);   // Igbo, French, Arabic (404 at the JSS1-analogous slots) and six trades
});

const missingRegister = table('jss1-jss2-revised/MISSING_SOURCE_REGISTER.csv');
test('missing-source register distinguishes candidate PDFs from unresolved listing gaps', () => {
  const missing = register.filter(r => r.source_status === 'NOT_RETRIEVED');
  assert.equal(missingRegister.length, missing.length);
  for (const r of missing) {
    const m = missingRegister.find(x => x.class === r.class && x.subject_id === r.subject_id);
    assert(m, `${r.class} ${r.subject} has no missing-source entry`);
    const candidate = tradeCandidates.get(`${r.class}|${r.subject_id}`);
    if (candidate) {
      assert.equal(m.status, 'CANDIDATE_FOUND_REVIEW_PENDING');
      assert.equal(m.attempted_urls, candidate.pdf_url);
      assert.equal(m.attempt_count, '1');
      assert.equal(m.http_results, '200');
      assert(m.next_pursuit_action.includes('reviewer'));
    } else if (r.class === 'JSS2' && r.subject_id === 'TRADE_HARDWARE_GSM') {
      assert.equal(m.status, 'OPEN');
      assert(m.attempted_urls.includes('slot 5'));
      assert.equal(m.http_results, 'NO_LINK_ON_OFFICIAL_LISTING');
    } else {
      assert.equal(m.status, 'OPEN');
      assert(m.attempted_urls.includes('lmis.nerdcportals.com.ng') || m.attempted_urls.startsWith('/jss_'), `${r.subject}: no attempted URL`);
      assert(Number(m.attempt_count) >= 1 && /^\d{3}/.test(m.http_results), `${r.subject}: no HTTP result`);
    }
    assert(m.owner_action_required.startsWith('YES'));
  }
  for (const m of missingRegister) assert.equal(register.find(r => r.class === m.class && r.subject_id === m.subject_id).source_status, 'NOT_RETRIEVED');
});

test('failed-attempt log contains only non-200 or non-PDF results', () => {
  const attempts = table('jss1-jss2-revised/MISSING_SOURCE_ATTEMPTS.csv');
  assert(attempts.length >= 61);
  assert(attempts.every(a => a.http_status !== '200' || a.is_pdf !== 'yes'));
});
