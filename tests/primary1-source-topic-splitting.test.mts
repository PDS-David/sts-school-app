import assert from 'node:assert/strict';
import test from 'node:test';
import { PRIMARY_SOURCE_TEXT_OVERRIDES } from '../backend/src/db/primarySourceTextOverrides.js';
import { applyPrimarySourceTextResolution, resolvePrimaryParsedTopic } from '../backend/src/db/primaryCurriculumResolutions.js';
import { parseTopics, type ParsedTopic } from '../backend/src/db/ingestTopics.js';

test('hash-pinned Primary 1 first-term source overrides recover separate lesson blocks', () => {
  const cases = [
    {
      file: 'PRY 1 ENGLISH IST TERM(1).doc',
      count: 10,
      titles: [
        'Phonological Awareness',
        'Phonemic awareness',
        'Phonemic awareness 2',
        'Phonemic awareness 3',
        'Phonics',
        'Phonics 2',
        'Phonics 3',
        'Phonics 4',
        'Fluency',
        'Fluency 2',
      ],
    },
    {
      file: 'PRY 1 BASIC SCI IST TERM.doc',
      count: 9,
      titles: [
        'Observation and identification of things in and around the classroom.',
        'Observation and identification of things in and around the school.',
        'Observation and identification of things in and around the home.',
        'Types of road outside the school',
        'Safety along the road',
        'Safety across the road',
        'Soil as part of our surrounding',
        'Types of soil',
        'Importance of soil',
      ],
    },
    {
      file: 'PRY 1 CCA IST TERM.doc',
      count: 5,
      titles: [
        'Introduction of art',
        'Functional arts',
        'Meaning of craft',
        'Types of craft',
        'Drawing of different craft items',
      ],
    },
  ] as const;

  for (const item of cases) {
    const override = PRIMARY_SOURCE_TEXT_OVERRIDES.get(item.file);
    assert.ok(override, `source override exists for ${item.file}`);
    const source = applyPrimarySourceTextResolution(item.file, '', override.sourceSha256);
    const parsed = parseTopics(source)
      .map(topic => resolvePrimaryParsedTopic(item.file, topic))
      .filter((topic): topic is ParsedTopic => topic !== null);

    assert.equal(override.recoveredWeekBlockCount, item.count, item.file);
    assert.equal(parsed.length, item.count, item.file);
    assert.deepEqual(parsed.map(topic => topic.title), [...item.titles], item.file);
    assert.ok(parsed.every(topic => topic.body.length > 100), `${item.file} retains substantive lesson content`);
  }
});

test('CCA functional-art examples stay inside the Functional arts lesson block', () => {
  const override = PRIMARY_SOURCE_TEXT_OVERRIDES.get('PRY 1 CCA IST TERM.doc');
  assert.ok(override);
  const source = applyPrimarySourceTextResolution('PRY 1 CCA IST TERM.doc', '', override.sourceSha256);
  const parsed = parseTopics(source);
  assert.equal(parsed.length, 5);
  assert.match(parsed[1].body, /Broom/);
  assert.match(parsed[1].body, /Cup/);
  assert.doesNotMatch(parsed.map(topic => topic.title).join('|'), /^(Broom|Cup|Small purse)$/m);
});

test('Primary 1 Basic Technology Week 10 receives its source-backed lesson title', () => {
  const resolved = resolvePrimaryParsedTopic('PRY 1 Basci tech. third term.doc', {
    weekLabel: 'Week 10',
    title: 'ENERGY',
    body: 'Topic: ENERGY\\nSUBTOPIC: Generating energy',
  });
  assert.equal(resolved?.title, 'Generating energy');
});
