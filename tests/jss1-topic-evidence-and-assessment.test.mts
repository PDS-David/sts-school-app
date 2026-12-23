import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let value = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') { value += '"'; i += 1; }
      else quoted = !quoted;
    } else if (char === ',' && !quoted) {
      out.push(value); value = '';
    } else value += char;
  }
  out.push(value);
  return out;
}

const specs = [
  { slug: 'english-studies', prefix: 'JSS1-ENG', count: 17 },
  { slug: 'mathematics', prefix: 'JSS1-MATH', count: 24 },
  { slug: 'physical-health-education', prefix: 'JSS1-PHE', count: 18 },
  { slug: 'social-citizenship-studies', prefix: 'JSS1-SCS', count: 29 },
];

test('JSS1 revised NERDC packages have topic-level evidence and assessment coverage', () => {
  for (const spec of specs) {
    const root = join('docs/curriculum/incoming/jss1/student_packages', spec.slug);
    const objectiveLines = readFileSync(join(root, 'OBJECTIVE_REGISTER.csv'), 'utf8').trim().split(/\r?\n/);
    const objectiveHeader = parseCsvLine(objectiveLines[0]);
    const topicIndex = objectiveHeader.indexOf('topic_number');
    const lessonIndex = objectiveHeader.indexOf('lesson_file');
    assert.ok(topicIndex >= 0 && lessonIndex >= 0, spec.slug);
    const topics = objectiveLines.slice(1).map(parseCsvLine);
    const evidenceLines = readFileSync(join(root, 'TOPIC_EVIDENCE_COMPLETION_REGISTER.csv'), 'utf8').trim().split(/\r?\n/);
    const evidenceHeader = parseCsvLine(evidenceLines[0]);
    const evidenceRows = evidenceLines.slice(1).map(parseCsvLine);
    assert.equal(evidenceRows.length, spec.count, spec.slug);
    assert.equal(topics.length, spec.count, spec.slug);
    assert.equal(evidenceHeader[0], 'topic_id');
    for (let i = 0; i < topics.length; i += 1) {
      const n = String(topics[i][topicIndex]).padStart(2, '0');
      const row = evidenceRows[i];
      assert.equal(row[0], `${spec.prefix}-T${n}`);
      assert.equal(row[1], `${spec.prefix}-EVID-T${n}`);
      assert.equal(row[2], topics[i][lessonIndex]);
      assert.equal(row[5], 'not_assessed');
      assert.equal(row[6], 'pending_subject_lead_review');
      assert.ok(existsSync(join(root, row[2])), `${spec.slug}: ${row[2]}`);
    }
    const bank = readFileSync(join(root, 'ASSESSMENT_BANK.md'), 'utf8');
    assert.equal((bank.match(/^## Topic /gm) || []).length, spec.count, spec.slug);
    assert.equal((bank.match(/^- \*\*Practice prompt:\*/gm) || []).length, spec.count, spec.slug);
    assert.match(bank, /topic-level/);
    assert.match(bank, /pending subject-lead verification/);
  }
});
