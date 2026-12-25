import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import test from 'node:test';

const repoRoot = resolve(process.cwd(), '..');
const manifest = JSON.parse(await readFile(resolve(repoRoot, 'backend/src/db/primary4/sourceManifest.json'), 'utf8'));
const exported = JSON.parse(await readFile(resolve(repoRoot, 'tests/fixtures/primary4/topic-source-export.json'), 'utf8'));

const sha256 = (value: Uint8Array | string) =>
  createHash('sha256').update(value).digest('hex');
const normalize = (value: string) =>
  value.replace(/\\n/g, '\n').normalize('NFKC')
    .replace(/[\u2022\u25AA\u25E6\u25CF\u25A0\u25C6\u00B7]/g, ' ')
    .replace(/\s+/g, ' ').trim().toLocaleLowerCase('en');

test('Primary 4 exported topics are checked against fingerprinted original archive documents', async () => {
  const recoveryDir = process.env.PRIMARY4_RECOVERY_DIR;
  assert.ok(recoveryDir, 'workflow must supply the original Primary 4 archive recovery artifact');
  const inventory = JSON.parse(await readFile(resolve(recoveryDir, 'inventory/inventory.json'), 'utf8'));
  assert.equal(inventory.archive_sha256, manifest.provenance.original_archive_sha256);
  assert.equal(inventory.archive_sha256, '69731806a1c59185a4d5f8f408cb87fb0897778265d654676e134615b88d4da5');
  assert.equal(inventory.outer_member_count, 44);
  assert.equal(inventory.recursive_member_count, 72);
  assert.equal(inventory.records.filter((item: any) => String(item.status).startsWith('EXTRACTED_')).length, 69);
  assert.equal(exported.row_count, 248);
  assert.equal(exported.rows.length, 248);
  assert.equal(manifest.records.length, 248);

  const extracted = new Map<string, string>();
  const extractedHashes = new Map<string, string>();
  for (const item of inventory.records) {
    if (!item.text_file || !String(item.status).startsWith('EXTRACTED_')) continue;
    const path = resolve(recoveryDir, 'inventory', item.text_file);
    const bytes = await readFile(path);
    const hash = sha256(bytes);
    extracted.set(item.text_file, bytes.toString('utf8'));
    extractedHashes.set(item.text_file, hash);
  }

  const report: Array<Record<string, unknown>> = [];
  for (const row of exported.rows) {
    const record = manifest.records.find((item: any) => item.id === row.id);
    assert.ok(record, 'missing Primary 4 manifest row ' + row.id);
    assert.equal(record.subject, row.subject);
    assert.equal(record.term, row.term_label);
    assert.equal(record.order_index, row.order_index);
    assert.equal(record.title, row.title);
    const sourceReference = row.source_reference;
    const sourceHash = sha256(sourceReference);
    assert.equal(sourceHash, record.source_sha256, 'source-reference fingerprint changed for topic ' + row.id);

    const needle = normalize(row.source_reference);
    const enoughTextForMatch = needle.length >= 80;
    const basenameCandidates = inventory.records.filter((item: any) =>
      String(item.status).startsWith('EXTRACTED_') &&
      basename(String(item.member)).toLocaleLowerCase('en') === basename(String(row.source_file ?? '')).toLocaleLowerCase('en')
    );
    const exactMatches = (enoughTextForMatch ? [...extracted.entries()]
      .filter(([, text]) => normalize(text).includes(needle)) : [])
      .map(([textFile]) => inventory.records.find((item: any) => item.text_file === textFile))
      .filter(Boolean);
    // Multiple archive paths are not ambiguous when every matching member has
    // identical binary and extracted-text fingerprints. Preserve every alias;
    // never choose one duplicate path arbitrarily.
    const contentGroups = new Map<string, any[]>();
    for (const item of exactMatches) {
      const aliases = contentGroups.get(item.sha256) ?? [];
      aliases.push(item);
      contentGroups.set(item.sha256, aliases);
    }
    const uniqueMatches = [...contentGroups.entries()].map(([binarySha256, aliases]) => {
      const extractedTextHashes = new Set(aliases.map(item => extractedHashes.get(item.text_file)));
      assert.equal(extractedTextHashes.size, 1,
        'duplicate binary aliases must also yield identical extracted text: ' + row.id);
      for (const alias of aliases) {
        assert.ok(normalize(alias.member).includes(normalize(row.term_label)),
          'every same-byte alias must belong to the exact topic term: ' + row.id + ' / ' + alias.member);
      }
      return {
        sha256: binarySha256,
        extracted_text_sha256: [...extractedTextHashes][0],
        archive_member_aliases: aliases.map(item => item.member).sort(),
        text_files: aliases.map(item => item.text_file).sort(),
      };
    });
    const existing = record.source_provenance?.matched === true;
    if (existing) {
      const aliases = record.source_provenance.archive_member_aliases;
      if (Array.isArray(aliases)) {
        assert.ok(aliases.length >= 1, 'verified alias set must not be empty: ' + row.id);
        assert.equal(record.source_provenance.archive_member, aliases[0],
          'runtime primary member must be the first deterministic alias: ' + row.id);
        assert.match(record.source_provenance.match_fixture, /^CI_VERIFIED_ARCHIVE_ALIAS_SET:/);
        const acceptedAliases = inventory.records.filter((item: any) => aliases.includes(item.member));
        assert.equal(acceptedAliases.length, aliases.length, 'all aliases must exist in the fingerprinted archive: ' + row.id);
        for (const alias of acceptedAliases) {
          assert.equal(alias.sha256, record.source_provenance.archive_member_sha256,
            'all aliases must have the same binary fingerprint: ' + row.id);
          assert.ok(normalize(alias.member).includes(normalize(row.term_label)),
            'all aliases must belong to the exact term: ' + row.id);
          assert.equal(extractedHashes.get(alias.text_file), record.source_provenance.extracted_text_sha256,
            'all aliases must have identical extracted-text fingerprints: ' + row.id);
          assert.ok(normalize(extracted.get(alias.text_file) ?? '').includes(normalize(sourceReference)),
            'every accepted archive alias must contain the exact exported source reference: ' + row.id);
        }
        assert.ok(acceptedAliases.some((alias: any) => record.source_provenance.extracted_text_path === 'inventory/' + alias.text_file),
          'the extracted text path must identify one of the verified aliases: ' + row.id);
      } else {
        const acceptedMember = inventory.records.find((item: any) =>
          item.member === record.source_provenance.archive_member &&
          item.sha256 === record.source_provenance.archive_member_sha256
        );
        assert.ok(acceptedMember, 'existing Primary 4 verified topic must retain its exact original member identity: ' + row.id);
        const acceptedText = extracted.get(acceptedMember.text_file);
        assert.ok(acceptedText, 'accepted original member must have extracted text: ' + row.id);
        assert.equal(record.source_provenance.extracted_text_sha256,
          extractedHashes.get(acceptedMember.text_file));
        const excerpt = await readFile(resolve(repoRoot, record.source_provenance.match_fixture), 'utf8');
        assert.ok(normalize(sourceReference).includes(normalize(excerpt)) ||
          normalize(excerpt).includes(normalize(sourceReference)),
          'approved source-reference fixture must correspond to the exported production source text');
        assert.ok(normalize(acceptedText).includes(normalize(excerpt)),
          'accepted original archive member must contain the verified source excerpt');
      }
      assert.equal(sha256(sourceReference), record.source_provenance.source_reference_sha256);
    }
    report.push({
      id: row.id, subject: row.subject, term: row.term_label, order_index: row.order_index,
      title: row.title, source_file: row.source_file,
      source_file_candidate_count: basenameCandidates.length,
      exact_member_match_count: uniqueMatches.length,
      exact_member_matches: uniqueMatches,
      existing_verified: existing,
      disposition: existing ? 'ALREADY_VERIFIED' :
        !enoughTextForMatch ? 'SOURCE_REFERENCE_TOO_SHORT_FOR_AUTOMATED_MATCH' :
        uniqueMatches.length === 1 ? 'CANDIDATE_MATCH_REQUIRES_MANIFEST_REVIEW' :
        uniqueMatches.length > 1 ? 'AMBIGUOUS_DISTINCT_SOURCE_CONTENT' : 'NO_EXACT_ARCHIVE_TEXT_MATCH',
    });
  }

  const matched = report.filter(item => Number(item.exact_member_match_count) === 1);
  const alreadyVerified = report.filter(item => item.existing_verified === true);
  const candidatesRequiringReview = matched.filter(item => item.existing_verified !== true);
  const originalIndividuallyVerifiedIds = [220,221,300,303,307,308,309,310,311,313,337];
  assert.ok(originalIndividuallyVerifiedIds.every(id => alreadyVerified.some(item => item.id === id)),
    'all individually fingerprinted exact source mappings must remain bound to their exact archive member');
  assert.equal(alreadyVerified.length, 153, 'all 153 unique exact source matches must be represented in the verified manifest');
  assert.equal(candidatesRequiringReview.length, 0, 'all same-byte alias candidates have been explicitly recorded and verified');
  const output = resolve(process.env.RUNNER_TEMP ?? '/tmp', 'primary4-source-match-report.json');
  await writeFile(output, JSON.stringify({
    archive_sha256: inventory.archive_sha256,
    topic_count: report.length,
    unique_exact_member_match_count: matched.length,
    already_verified_count: alreadyVerified.length,
    candidate_matches_requiring_manifest_review: candidatesRequiringReview.length,
    rows: report,
  }, null, 2) + '\\n');
  console.log('[PRIMARY4_SOURCE_MATCH_AUDIT]', JSON.stringify({
    topic_count: report.length,
    unique_exact_member_match_count: matched.length,
    already_verified_count: alreadyVerified.length,
    candidate_matches_requiring_manifest_review: candidatesRequiringReview.length,
    report_path: output,
  }));
});
