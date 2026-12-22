import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { readFileSync } from 'node:fs';
import { extractPptxText, parseTopics } from '../backend/src/db/ingestTopics.js';
import { resolveJss2SubjectName } from '../backend/src/db/jss2CurriculumResolutions.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const archivePath = path.join(root, 'docs/curriculum/sources/JSS2-original.zip');

test('JSS2 Computer Studies PPTX is extracted and parsed as lesson content, not discarded', async () => {
  const archive = await JSZip.loadAsync(readFileSync(archivePath));
  const member = archive.file('JSS 2/JSS2 1ST TERM_/E- note Jss 2.pptx');
  assert.ok(member, 'the verified PowerPoint source must exist in the archive');
  const pptxBytes = await member.async('nodebuffer');
  const temp = mkdtempSync(path.join(tmpdir(), 'jss2-pptx-'));
  const pptxPath = path.join(temp, 'E- note Jss 2.pptx');
  try {
    writeFileSync(pptxPath, pptxBytes);
    const text = await extractPptxText(pptxPath);
    assert.match(text, /SLIDE 2[\s\S]*COMPUTER STUDIES/);
    assert.match(text, /CLASSIFICATION OF COMPUTER/);
    assert.match(text, /NUMBER BASES/);
    assert.match(text, /Binary Addition & Subtraction/);
    assert.match(text, /Unit of storage in computer/i);
    const topics = parseTopics(text);
    assert.equal(topics.length, 9);
    assert.deepEqual(topics.map(topic => topic.weekLabel.replace(/\s+/g, ' ').toLowerCase()), [
      'week one', 'week 2', 'week 3', 'week 4', 'week 5', 'week 6', 'week 7/8', 'week 9', 'week 10',
    ]);
    assert.ok(topics.every(topic => topic.body.length > 100));
    assert.deepEqual(
      resolveJss2SubjectName('E- note Jss 2.pptx', '1st Term', { name: 'E Note Jss 2', fallback: true }),
      { name: 'Computer Studies', fallback: false },
    );
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
