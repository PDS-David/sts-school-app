import { createHash } from 'node:crypto';
import { mkdtemp, readFile, writeFile, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import JSZip from 'jszip';
const requireBackend = createRequire(new URL('../backend/package.json', import.meta.url));
const mammoth = requireBackend('mammoth');
const WordExtractor = requireBackend('word-extractor');
const ARCHIVE_DIR = 'docs/curriculum/source-archives/primary';
const BASE = 'BASIC_ONE-20260507T065845Z-3-001.zip';
const EXPECTED_SHA256 = 'ef1f88a36002a621357191f7a8d6a3e839c5ac4db021604bcb59f3237ce637b0';
const OUTPUT_DIR = process.argv[2] || 'artifacts/primary1-source-extraction';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const parts = await Promise.all(['.part000', '.part001'].map(suffix =>
  readFile(path.join(ARCHIVE_DIR, BASE + suffix))));
const archiveBytes = Buffer.concat(parts);
const archiveSha = sha256(archiveBytes);
if (archiveSha !== EXPECTED_SHA256) {
  throw new Error('Primary 1 source archive SHA-256 mismatch: ' + archiveSha);
}

const outer = await JSZip.loadAsync(archiveBytes);
const nestedArchives = Object.values(outer.files).filter(file =>
  !file.dir && file.name.toLowerCase().endsWith('.zip'));
if (nestedArchives.length !== 3) {
  throw new Error('Expected three nested term archives; found ' + nestedArchives.length);
}

const outerEntries = Object.values(outer.files).filter(file => !file.dir);
const outerDocumentFiles = outerEntries.filter(file => /\.(doc|docx|docm)$/i.test(file.name));
console.log('PRIMARY1_OUTER_ARCHIVE_ENTRIES', JSON.stringify(outerEntries.map(file => ({ name: file.name, extension: path.extname(file.name).toLowerCase() }))));
const tempDir = await mkdtemp(path.join(os.tmpdir(), 'primary1-source-'));
const unique = new Map();
const duplicates = [];
const visualReviewBinaries = [];
for (const nested of nestedArchives) {
  const nestedBytes = await nested.async('nodebuffer');
  const inner = await JSZip.loadAsync(nestedBytes);
  for (const file of Object.values(inner.files)) {
    if (file.dir || !/\.(doc|docx|docm)$/i.test(file.name)) continue;
    const bytes = await file.async('nodebuffer');
    const digest = sha256(bytes);
    if (/(?:pry 1 maths\s+3rd term|pry 1 basci tech\. third term|pry 1 civic 3rd term|pry 1 (?:a )?basic sci)\.doc$/i.test(file.name)) visualReviewBinaries.push({ basename: path.basename(file.name), bytes });
    const termArchive = path.basename(nested.name);
    if (unique.has(digest)) {
      duplicates.push({ sha256: digest, first: unique.get(digest).member, duplicate: file.name, archive: termArchive });
      continue;
    }
    const extension = path.extname(file.name).toLowerCase();
    let text;
    if (extension === '.docx' || extension === '.docm') {
      text = (await mammoth.extractRawText({ buffer: bytes })).value;
    } else {
      const localPath = path.join(tempDir, String(unique.size) + '.doc');
      await writeFile(localPath, bytes);
      const extractor = new WordExtractor();
      const document = await extractor.extract(localPath);
      text = document.getBody();
    }
    unique.set(digest, {
      archive: termArchive,
      member: file.name,
      basename: path.basename(file.name),
      extension,
      bytes: bytes.length,
      sha256: digest,
      text,
      text_characters: text.length,
    });
  }
}

if (unique.size !== 30) {
  throw new Error('Expected 30 distinct nested document binaries; found ' + unique.size);
}
const outerDocumentMembers = [];
const outerHashCounts = new Map();
for (const file of outerDocumentFiles) {
  const digest = sha256(await file.async('nodebuffer'));
  if (!unique.has(digest)) {
    throw new Error('Top-level document is not represented in the nested term archives: ' + file.name + ' (' + digest + ')');
  }
  outerDocumentMembers.push({ member: file.name, sha256: digest });
  outerHashCounts.set(digest, (outerHashCounts.get(digest) || 0) + 1);
}
const outerUniqueDocumentCount = outerHashCounts.size;
const outerDuplicateDocumentCount = [...outerHashCounts.values()].reduce((n, count) => n + count - 1, 0);
const documents = [...unique.values()];
const report = {
  archive: BASE,
  archive_sha256: archiveSha,
  archive_bytes: archiveBytes.length,
  outer_entry_count: Object.values(outer.files).filter(file => !file.dir).length,
  nested_term_archive_count: nestedArchives.length,
  outer_entry_inventory: outerEntries.map(file => ({ name: file.name, extension: path.extname(file.name).toLowerCase() })),
  outer_document_count: outerDocumentFiles.length,
  outer_unique_document_count: outerUniqueDocumentCount,
  outer_duplicate_document_count: outerDuplicateDocumentCount,
  outer_document_members: outerDocumentMembers,
  unique_document_count: documents.length,
  nested_duplicate_document_count: duplicates.length,
  documents,
  duplicates,
};
await mkdir(OUTPUT_DIR, { recursive: true });
const visualReviewDir = path.join(OUTPUT_DIR, 'source-binaries');
await mkdir(visualReviewDir, { recursive: true });
for (const source of visualReviewBinaries) await writeFile(path.join(visualReviewDir, source.basename), source.bytes);
await writeFile(path.join(OUTPUT_DIR, 'primary1-source-extraction.json'), JSON.stringify(report, null, 2));
const tableRows = documents.map(doc =>
  '| ' + doc.archive + ' | ' + doc.basename + ' | ' + doc.bytes + ' | ' + doc.sha256 + ' | ' + doc.text_characters + ' |');
const summary = [
  '# Primary 1 original source extraction',
  '',
  '- Archive SHA-256: ' + archiveSha,
  '- Outer entries: ' + report.outer_entry_count,
  '- Nested term archives: ' + nestedArchives.length,
  '- Non-directory outer entries: ' + outerEntries.length,
  '- Top-level document entries: ' + outerDocumentFiles.length,
  '- Unique top-level document binaries: ' + outerUniqueDocumentCount,
  '- Exact duplicate top-level document copies: ' + outerDuplicateDocumentCount,
  '- Unique nested document binaries: ' + documents.length,
  '- Duplicate binaries inside nested archives: ' + duplicates.length,
  '- Total extracted text characters: ' + documents.reduce((n, doc) => n + doc.text_characters, 0),
  '',
  '| Term archive | Source document | Bytes | SHA-256 | Extracted characters |',
  '|---|---|---:|---|---:|',
  ...tableRows,
  '',
  'The JSON file contains complete extracted text for source-by-source reconciliation. Duplicate binaries are listed separately and are not double-counted.',
].join('\n') + '\n';
await writeFile(path.join(OUTPUT_DIR, 'primary1-source-extraction-summary.md'), summary);
console.log(JSON.stringify({
  archive_sha256: archiveSha,
  outer_entry_count: report.outer_entry_count,
  nested_term_archive_count: nestedArchives.length,
  outer_document_count: outerDocumentFiles.length,
  outer_unique_document_count: outerUniqueDocumentCount,
  outer_duplicate_document_count: outerDuplicateDocumentCount,
  unique_document_count: documents.length,
  nested_duplicate_document_count: duplicates.length,
  extracted_text_characters: documents.reduce((n, doc) => n + doc.text_characters, 0),
  output_dir: OUTPUT_DIR,
}, null, 2));
