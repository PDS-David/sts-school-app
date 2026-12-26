import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findNerdcStudentTopic,
  listNerdcStudentCatalogues,
  nerdcTopicLessonCacheKey,
  nerdcTopicProgressKey,
  normalizeSeniorClassName,
} from '../backend/src/services/nerdcStudentCatalog.js';

test('SS1 source catalogue exposes all 30 official subject references and 499 TOC topics', () => {
  const catalogues = listNerdcStudentCatalogues('SS 1');
  assert.equal(catalogues.length, 30);
  assert.equal(catalogues.reduce((sum, item) => sum + item.topics.length, 0), 499);
  for (const item of catalogues) {
    assert.equal(normalizeSeniorClassName(item.class_name), 'SS 1');
    assert.match(item.source_sha256, /^[a-f0-9]{64}$/i);
    assert.ok(item.topics.length > 0);
    assert.equal(new Set(item.topics.map(topic => topic.topic_index)).size, item.topics.length);
    for (const topic of item.topics) {
      assert.ok(topic.title.trim());
      assert.equal('term' in topic, false);
      assert.equal('term_label' in topic, false);
    }
  }
});

test('SS2 source catalogue exposes 29 official subjects and 570 TOC topics', () => {
  const catalogues = listNerdcStudentCatalogues('SS 2');
  assert.equal(catalogues.length, 29);
  assert.equal(catalogues.reduce((sum, item) => sum + item.topics.length, 0), 570);
  assert.equal(new Set(catalogues.map(item => item.subject_name.toLocaleLowerCase('en'))).size, 29);
  const visualArts = catalogues.find(item => item.subject_name === 'Visual Arts');
  assert.equal(visualArts?.topics.length, 22);
  for (const item of catalogues) {
    assert.equal(normalizeSeniorClassName(item.class_name), 'SS 2');
    assert.match(item.source_sha256, /^[a-f0-9]{64}$/i);
    assert.ok(item.topics.length > 0);
    assert.equal(new Set(item.topics.map(topic => topic.topic_index)).size, item.topics.length);
    for (const topic of item.topics) {
      assert.ok(topic.title.trim());
      assert.equal('term' in topic, false);
      assert.equal('term_label' in topic, false);
    }
  }
});

test('topic lookup is class-scoped and source-fingerprint-bound', () => {
  const first = listNerdcStudentCatalogues('SS 1')[0];
  const topic = first.topics[0];
  assert.ok(findNerdcStudentTopic('SS 1', first.source_id, topic.topic_index));
  assert.equal(findNerdcStudentTopic('SS 2', first.source_id, topic.topic_index), null);
  assert.equal(findNerdcStudentTopic('SS 1', first.source_id, 0), null);
  assert.equal(findNerdcStudentTopic('SS 1', 'unknown-source', 1), null);
});

test('generated lesson and progress identities are stable and isolated by class/source', () => {
  const first = listNerdcStudentCatalogues('SS 1')[0];
  const key = nerdcTopicProgressKey('SS 1', first.source_id, 1, first.source_sha256);
  assert.equal(key, nerdcTopicProgressKey('SS 1', first.source_id, 1, first.source_sha256));
  assert.notEqual(key, nerdcTopicProgressKey('SS 2', first.source_id, 1, first.source_sha256));
  assert.notEqual(key, nerdcTopicProgressKey('SS 1', first.source_id, 2, first.source_sha256));
  assert.notEqual(
    nerdcTopicLessonCacheKey('SS 1', first.source_id, 1, first.source_sha256),
    nerdcTopicLessonCacheKey('SS 1', first.source_id, 1, '0'.repeat(64)),
  );
});

test('Nerdc topic lesson API generates from topic title only and leaves term unassigned', async () => {
  const { readFile } = await import('node:fs/promises');
  const route = await readFile(new URL('../backend/src/routes/learning.ts', import.meta.url), 'utf8');
  assert.match(route, /router\.post\('\/nerdc\/topics\/:sourceId\/:topicIndex\/lesson'/);
  assert.match(route, /term: 'Not assigned'/);
  assert.match(route, /objectives: \[match\.topic\.learning_outcome/);
  assert.match(route, /sourceMaterial: null/);
  assert.match(route, /term_allocation: 'NOT_ASSIGNED_FROM_TOC'/);
  assert.match(route, /nerdcTopicProgressKey/);
  assert.match(route, /router\.post\('\/nerdc\/topics\/:sourceId\/:topicIndex\/assessment'/);
  assert.match(route, /missed_question_indexes/);
  assert.match(route, /practice_attempts/);
  assert.match(route, /weak_areas/);
  assert.match(route, /completed_at = COALESCE/);
  assert.match(route, /Complete the topic practice assessment before marking this lesson complete/);
  const mobile = await readFile(new URL('../mobile/src/screens/student/NerdcPreviewScreen.tsx', import.meta.url), 'utf8');
  assert.match(mobile, /Submit and mark practice/);
  assert.match(mobile, /Retry missed questions/);
});
