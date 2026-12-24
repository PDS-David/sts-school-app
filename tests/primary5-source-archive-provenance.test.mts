import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const manifest = JSON.parse(await readFile(resolve(repoRoot, 'backend/src/db/primary5/sourceManifest.json'), 'utf8'));
const candidates = JSON.parse(await readFile(resolve(repoRoot, 'backend/src/db/primary5/sourceCandidates.json'), 'utf8'));
const mappings = [
  { id: 1, fixture: 'cca-arts-first-term.source.txt' },
  { id: 34, fixture: 'mathematics-reading-numbers-first-term.source.txt' },
  { id: 25, fixture: 'computer-studies-computer-system-first-term.source.txt' },
  { id: 68, fixture: 'basic-science-domestic-animals-second-term.source.txt' },
  { id: 73, fixture: 'cca-modelling-second-term.source.txt' },
  { id: 80, fixture: 'computer-studies-care-computer-second-term.source.txt' },
  { id: 144, fixture: 'cca-arts-and-craft.source.txt' },
  { id: 170, fixture: 'social-studies-housing-third-term.source.txt' },
  { id: 25, fixture: 'computer-studies-computer-system-first-term.source.txt' },
];

const sha256 = (value: Uint8Array | string) =>
  createHash('sha256').update(value).digest('hex');
const normalize = (value: string) =>
  value.replace(/\\n/g, '\n').normalize('NFKC')
    // Word extraction may emit list glyphs absent from the importer text projection.
    // Remove only formatting bullets; preserve every lexical token and punctuation.
    .replace(/[\u2022\u25AA\u25E6\u25CF\u25A0\u25C6\u00B7]/g, ' ')
    .replace(/\s+/g, ' ').trim().toLocaleLowerCase('en');

test('Primary 5 source candidates are checked against original archive fingerprints; only verified mappings are enabled', async () => {
  const recoveryDir = process.env.PRIMARY5_RECOVERY_DIR;
  assert.ok(recoveryDir, 'workflow must supply the downloaded original archive recovery artifact');
  const inventory = JSON.parse(await readFile(resolve(recoveryDir, 'inventory.json'), 'utf8'));
  assert.equal(inventory.archive_sha256, manifest.archive.sha256);
  assert.equal(inventory.outer_member_count, 46);
  assert.equal(inventory.audited_member_count, 73);

  const verifiedIds: number[] = [];
  for (const mapping of mappings) {
    const record = manifest.records.find((item: any) => item.id === mapping.id) ??
      candidates.records.find((item: any) => item.id === mapping.id);
    assert.ok(record, 'missing Primary 5 source record or candidate ' + mapping.id);
    assert.equal(record.review_flag, 'CONTENT_PRESENT', 'source verification must not auto-approve owner release');
    const runtimeEnabled = manifest.records.some((item: any) => item.id === mapping.id);

    const member = inventory.records.find((item: any) =>
      item.archive_member === record.source_archive_member && item.sha256 === record.source_binary_sha256);
    assert.ok(member, 'original archive member fingerprint not found for topic ' + mapping.id);
    assert.match(member.extraction_status, /^EXTRACTED_/,
      'original source member must have a completed text extraction');
    assert.equal(member.text_file, record.source_extracted_text_file.split('/').at(-1));

    const extractedPath = resolve(recoveryDir, record.source_extracted_text_file);
    const extractedBytes = await readFile(extractedPath);
    assert.equal(sha256(extractedBytes), record.source_extracted_text_sha256,
      'extracted source text fingerprint changed for topic ' + mapping.id);
    const sourceReference = await readFile(resolve(repoRoot, 'tests/fixtures/primary5/' + mapping.fixture), 'utf8');
    assert.equal(sha256(sourceReference), record.source_sha256,
      'production source_reference fixture fingerprint changed for topic ' + mapping.id);
    const exactExcerptMatch = normalize(extractedBytes.toString('utf8')).includes(normalize(sourceReference));
    console.log('[PRIMARY5_SOURCE_CANDIDATE]', JSON.stringify({
      topic_id: mapping.id, subject: record.subject, term: record.term,
      title: record.title, exact_normalized_excerpt_match: exactExcerptMatch,
      owner_release: record.review_flag,
    }));

    if (runtimeEnabled) {
      assert.equal(record.source_text_match_verified, true);
      assert.equal(record.source_text_match_method, 'NORMALIZED_CONTIGUOUS_SUBSTRING');
      assert.equal(exactExcerptMatch, true, 'verified source mapping must remain an exact normalized excerpt: ' + mapping.id);
      verifiedIds.push(mapping.id);
    } else {
      assert.equal(record.source_text_match_verified, undefined,
        'unverified candidates must remain outside the runtime manifest');
      if (record.withheld_reason === 'TOPIC_TERM_BINDING_MISSING') {
        assert.equal(exactExcerptMatch, true,
          'a source-matched candidate with missing topic term identity remains withheld');
        assert.equal(record.source_text_match_candidate, true);
        assert.equal(record.term, '1st Term');
        console.log('[PRIMARY5_SOURCE_CANDIDATE_WITHHELD]', JSON.stringify({
          topic_id: mapping.id, withheld_reason: record.withheld_reason,
          production_topic_term_id: null, archive_term: record.term,
        }));
      } else {
        assert.equal(exactExcerptMatch, false,
          'a candidate that failed source matching must not be represented as a delivery record');
      }
    }
  }
  assert.deepEqual(verifiedIds, [25, 68, 73, 80, 144, 170],
    'only source candidates proven against their fingerprinted original archive members may be enabled');
});