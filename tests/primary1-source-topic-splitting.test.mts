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
    body: 'Topic: ENERGY\nSUBTOPIC: Generating energy',
  });
  assert.equal(resolved?.title, 'Generating energy');
});

test('Primary 1 Civic extraction restores only its two verified missing week markers', () => {
  const raw = [
    'Primary 1 Civic Education Third Term Week one',
    'Date',
    'Class: primary one Subject: Civic Education',
    'Topic: why study civic education Duration: 40 minutes',
    'Previous knowledge: pupils understand civic education.',
    'Content: Civic Education helps pupils understand their duties. '.repeat(5),
    'Primary 1 Civic Education Third Term Week Two',
    'Date',
    'Class: primary one Subject: Civic Education',
    'Topic: Democratic Rights Duration: 40 minutes',
    'Content: Democratic rights are rights of citizens. '.repeat(5),
    'Week Three',
    'Topic: why study civic education Duration: 40 minutes',
    'Content: Civic rights and responsibilities. '.repeat(5),
  ].join('\n');
  const resolved = applyPrimarySourceTextResolution(
    'PRY 1 Civic 3rd term.doc',
    raw,
    'a88d1973976b206379b0c147e53361993bac360ed6b0af56dd8fd7abd9a455d3',
  );
  const parsed = parseTopics(resolved);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].weekLabel, 'WEEK 1');
  assert.equal(parsed[1].weekLabel, 'WEEK 2');
  assert.equal(resolvePrimaryParsedTopic('PRY 1 Civic 3rd term.doc', parsed[0])?.title, 'Why study Civic Education');
  assert.equal(resolvePrimaryParsedTopic('PRY 1 Civic 3rd term.doc', parsed[1])?.title, 'Democratic Rights');
  assert.throws(
    () => applyPrimarySourceTextResolution('PRY 1 Civic 3rd term.doc', raw, '0'.repeat(64)),
    /source hash mismatch/,
  );
});

test('Primary 1 Basic Technology extraction isolates the verified Week 10 Generating energy lesson', () => {
  const raw = [
    'WEEK 9.',
    'Topic: SOUND ENERGY',
    'SUBTOPIC: Instruments that produces sounds',
    'Source-backed sound lesson content. '.repeat(8),
    'WEEH 10',
    'Topic: ENERGY',
    'SUBTOPIC: Generating energy',
    'Learning objectives: State how energy can be generated.',
    'Source-backed generating energy lesson content. '.repeat(8),
  ].join('\n');
  const resolved = applyPrimarySourceTextResolution(
    'PRY 1 Basci tech. third term.doc',
    raw,
    '7fd9e6b5fa0b85ceb3b8cc2df2bf8e7eff4b7d4beea86132c22d09cce318a351',
  );
  const parsed = parseTopics(resolved);
  assert.equal(parsed.length, 2);
  assert.ok(resolved.includes('WEEK 10\\nTOPIC: Generating energy'));
  assert.ok(!resolved.includes('WEEH 10'));
  assert.equal(parsed[1].weekLabel, 'WEEK 10');
  assert.equal(resolvePrimaryParsedTopic('PRY 1 Basci tech. third term.doc', parsed[1])?.title, 'Generating energy');
  assert.throws(
    () => applyPrimarySourceTextResolution('PRY 1 Basci tech. third term.doc', raw, '0'.repeat(64)),
    /source hash mismatch/,
  );
});
