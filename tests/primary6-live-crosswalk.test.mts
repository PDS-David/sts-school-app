import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';

test('P6 live crosswalk preserves all 239 production rows and exact source mismatch disposition', async () => {
  const csv = await readFile(new URL('../docs/curriculum/primary6/P6_LIVE_TOPIC_SOURCE_CROSSWALK_20261225.csv', import.meta.url), 'utf8');
  const rows = csv.trim().split(/\r?\n/);
  assert.equal(rows.length, 240, 'one header plus 239 live topic rows');
  assert.match(csv, /"763","Primary 6","Mathematics","1st Term","1","Binary Numbers"/);
  const report = JSON.parse(await readFile(new URL('../docs/curriculum/primary6/P6_PRODUCTION_READ_ONLY_VERIFICATION_20261225.json', import.meta.url), 'utf8'));
  assert.equal(report.live.topicRows, 239);
  assert.equal(report.live.subjects, 10);
  assert.equal(report.live.subjectTermPairs, 27);
  assert.equal(report.live.sourceBuckets, 28);
  assert.deepEqual(report.live.termTotals, { "1st Term": 78, "2nd Term": 83, "3rd Term": 78 });
  assert.equal(report.live.shortSourceReferences, 23);
  assert.deepEqual(report.sourceReview.unmatchedTopicIds, [763]);
  assert.deepEqual(report.sourceReview.withheldTopicIds, [763]);
  assert.equal(report.sourceReview.retainedRows, 22);
  assert.equal(report.sourceReview.retainedTopicIds.length, 22);
  assert.equal(report.productionWrites, false);
});

test('P6 source-specific delivery guard matches only the unsupported Binary Numbers row', async () => {
  const source = await readFile(new URL('../backend/src/utils/primary6MvpDelivery.ts', import.meta.url), 'utf8');
  const route = await readFile(new URL('../backend/src/routes/learning.ts', import.meta.url), 'utf8');
  assert.match(source, /Number\(topic\.id\) === 763/);
  assert.match(source, /topic\.title.*binary numbers/);
  assert.equal((route.match(/isPrimary6UnsubstantiatedTopic/g) || []).length, 7);
});
