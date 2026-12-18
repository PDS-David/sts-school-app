import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { generateCurriculumLesson, validateCurriculumLesson } from '../backend/src/services/curriculumLessonGenerator.ts';
import { curriculumLessonContextHash } from '../backend/src/services/curriculumLessonCache.ts';

const validLesson = {
  title: 'Fractions',
  introduction: 'Fractions describe equal parts of a whole and help us represent quantities that are smaller than, or between, whole numbers.',
  sections: [
    { heading: 'Meaning of a fraction', content: 'A fraction has a numerator and denominator. The denominator tells us how many equal parts make the whole, while the numerator tells us how many of those parts are being considered.' },
    { heading: 'Equivalent fractions', content: 'Equivalent fractions represent the same value even though their numerators and denominators differ. Multiplying or dividing both terms by the same non-zero number preserves the value.' },
  ],
  summary: 'A fraction represents equal parts of a whole. Its numerator counts selected parts and its denominator states the total number of equal parts.',
  practice_questions: Array.from({ length: 5 }, (_, index) => ({
    stem: `Which fraction is equivalent to one half? Question ${index + 1}`,
    options: [
      { key: 'A', text: '2/4' }, { key: 'B', text: '1/3' },
      { key: 'C', text: '3/4' }, { key: 'D', text: '2/3' },
    ],
    correct_keys: ['A'],
    explanation: 'Two quarters simplify to one half when numerator and denominator are divided by two.',
  })),
};

test('accepts a complete lesson with validated practice answer keys', () => {
  assert.equal(validateCurriculumLesson(validLesson), true);
});

test('rejects lesson output with too few teaching sections', () => {
  assert.equal(validateCurriculumLesson({ ...validLesson, sections: [validLesson.sections[0]] }), false);
});

test('rejects malformed options and answer keys', () => {
  const malformed = structuredClone(validLesson);
  malformed.practice_questions[0].options[3].key = 'C';
  assert.equal(validateCurriculumLesson(malformed), false);
});

test('rejects practice questions without explanations', () => {
  const malformed = structuredClone(validLesson);
  delete malformed.practice_questions[0].explanation;
  assert.equal(validateCurriculumLesson(malformed), false);
});

test('lesson cache fingerprint is stable and invalidates when approved curriculum context changes', () => {
  const input = {
    className: 'Primary 4',
    subject: 'Mathematics',
    term: '1st Term',
    topic: 'Fractions',
    objectives: ['Identify a fraction', 'Compare simple fractions'],
    sourceMaterial: 'Approved curriculum source text.',
  };
  const first = curriculumLessonContextHash(input);
  assert.equal(curriculumLessonContextHash(input), first);
  assert.notEqual(
    curriculumLessonContextHash({ ...input, objectives: [...input.objectives, 'Add fractions'] }),
    first,
  );
  assert.notEqual(
    curriculumLessonContextHash({ ...input, sourceMaterial: 'Corrected approved source text.' }),
    first,
  );
});

test('curriculum lesson generation uses the configured provider, accepts valid lessons and rejects malformed output', async () => {
  let mode: 'valid' | 'malformed-json' | 'invalid-lesson' = 'valid';
  const server = createServer((_req, res) => {
    const text = mode === 'valid'
      ? JSON.stringify(validLesson)
      : mode === 'malformed-json'
        ? '{not valid JSON'
        : JSON.stringify({ ...validLesson, practice_questions: [] });
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ text }));
  });
  server.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const previousServiceUrl = process.env.AI_AGENT_SERVICE_URL;
  process.env.AI_AGENT_SERVICE_URL = 'http://127.0.0.1:' + (server.address() as any).port;
  try {
    const input = {
      className: 'Primary 4',
      subject: 'Mathematics',
      term: 'First Term',
      topic: 'Fractions',
      objectives: ['Identify a fraction', 'Compare simple fractions'],
      sourceMaterial: 'Approved curriculum source text.',
    };
    const lesson = await generateCurriculumLesson(input, { userId: '', role: 'student' });
    assert.deepEqual(lesson, validLesson);

    mode = 'malformed-json';
    await assert.rejects(
      generateCurriculumLesson(input, { userId: '', role: 'student' }),
      /wasn't valid JSON/,
    );

    mode = 'invalid-lesson';
    await assert.rejects(
      generateCurriculumLesson(input, { userId: '', role: 'student' }),
      /did not pass curriculum content validation/,
    );
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
    if (previousServiceUrl === undefined) delete process.env.AI_AGENT_SERVICE_URL;
    else process.env.AI_AGENT_SERVICE_URL = previousServiceUrl;
  }
});
