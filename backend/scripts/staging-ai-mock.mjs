import http from 'node:http';

const key = process.env.AI_AGENT_SERVICE_KEY;
if (!key || key.length < 24) {
  console.error('Staging AI mock requires a generated API key.');
  process.exit(1);
}

const send = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
};

const lessonFor = (prompt) => {
  const topic = prompt.match(/Approved topic:\s*([^\n]+)/i)?.[1]?.trim() || 'the approved topic';
  const subject = prompt.match(/Subject:\s*([^\n]+)/i)?.[1]?.trim() || 'the subject';
  const questions = Array.from({ length: 5 }, (_, index) => ({
    stem: `Which statement best describes a key idea in ${topic}? (Practice item ${index + 1})`,
    options: [
      { key: 'A', text: `A correct explanation related to ${topic}.` },
      { key: 'B', text: 'An unrelated statement.' },
      { key: 'C', text: 'A statement that reverses the concept.' },
      { key: 'D', text: 'A statement with no connection to the lesson.' },
    ],
    correct_keys: ['A'],
    explanation: `Option A is the correct response for this staging contract test because it directly refers to ${topic}; the other options are unrelated or inaccurate.`,
  }));
  return {
    title: `${topic} — validated staging lesson`,
    introduction: `This isolated staging lesson exercises the student learning delivery pipeline for ${topic} in ${subject}. It is synthetic test content and is not intended for classroom instruction or production delivery.`,
    sections: [
      {
        heading: 'Understanding the topic',
        content: `This synthetic section confirms that the lesson response includes a substantive teaching section associated with ${topic}. The real curriculum source remains the authority for student-facing instruction.`,
      },
      {
        heading: 'Checking understanding',
        content: `This synthetic section verifies that the application can deliver a second teaching section, preserve its text, and attach a practice set. It does not assess the factual quality of a live language model.`,
      },
    ],
    summary: `Staging check complete: the lesson structure, topic label, and practice questions were delivered for ${topic}.`,
    practice_questions: questions,
  };
};


const practiceQuestionsFor = (prompt) => {
  const match = prompt.match(/Per-concept adaptive targets:\\s*(\\[[\\s\\S]*?\\])\\s*Class:/i);
  const targets = match ? JSON.parse(match[1]) : [];
  const focused = targets.filter(target => target.focus === true);
  const pool = focused.length ? focused : targets;
  if (!pool.length) throw new Error('No allowed adaptive concept targets in staging prompt');
  return Array.from({ length: 5 }, (_, index) => {
    const target = pool[index % pool.length];
    return {
      concept: target.concept,
      difficulty: target.difficulty,
      question: `Which statement correctly applies the completed lesson concept: ${target.concept}?`,
      options: [
        { key: 'A', text: `A lesson-grounded explanation of ${target.concept}.` },
        { key: 'B', text: 'An unrelated statement.' },
        { key: 'C', text: 'A statement that reverses the lesson concept.' },
        { key: 'D', text: 'A statement unsupported by the lesson.' },
      ],
      correct_answer: 'A',
      explanation: `Option A is correct because it applies the completed lesson concept ${target.concept}; the other options are not supported by the lesson.`,
      marks: 1,
    };
  });
};

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/health') return send(res, 200, { ok: true });
  if (req.method !== 'POST' || req.url !== '/generate') return send(res, 404, { error: 'Not found' });
  if (req.headers['x-api-key'] !== key) return send(res, 401, { error: 'Unauthorized' });

  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 1_000_000) return send(res, 413, { error: 'Payload too large' });
  }
  let body;
  try { body = JSON.parse(raw); } catch { return send(res, 400, { error: 'Invalid JSON' }); }
  if (typeof body.prompt !== 'string' || typeof body.task !== 'string') {
    return send(res, 400, { error: 'prompt and task are required' });
  }
  if (body.task === 'curriculum-lesson') {
    return send(res, 200, { text: JSON.stringify(lessonFor(body.prompt)) });
  }
  if (body.task === 'generate-questions') {
    try {
      return send(res, 200, { text: JSON.stringify({ questions: practiceQuestionsFor(body.prompt) }) });
    } catch (error) {
      return send(res, 422, { error: error instanceof Error ? error.message : 'Invalid staging practice prompt' });
    }
  }
  return send(res, 501, { error: `Unsupported staging task: ${body.task}` });
});

server.listen(Number(process.env.PORT || 10000), '0.0.0.0', () => {
  console.log('[staging-ai-mock] listening; synthetic responses only');
});
