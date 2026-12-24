import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import express from 'express';
import multer from 'multer';
import nodemailer from 'nodemailer';
import test from 'node:test';
import { createRequire } from 'node:module';
import * as XLSX from 'xlsx';
import { z } from 'zod';

const require = createRequire(import.meta.url);
const { selectAll } = require('css-select');
const { findAll, getText } = require('domutils');
const { Element } = require('domhandler');
const mammoth = require('mammoth');
const mammothPackage = require('mammoth/package.json');

test('patched css-select 5 and domutils 4 remain compatible with the installed DOM node model', () => {
  const root = new Element('svg', {}, []);
  const group = new Element('g', { class: 'layer' }, []);
  const rect = new Element('rect', { id: 'target', class: 'shape' }, []);
  root.children.push(group);
  group.parent = root;
  group.children.push(rect);
  rect.parent = group;

  assert.equal(selectAll('g.layer > rect#target', [root, group]).length, 1);
  assert.equal(findAll((node: any) => node.type === 'tag' && node.name === 'rect', [root]).length, 1);
  assert.equal(getText(root), '');
});

test('Mammoth resolves to a release containing the style-map parser security fix', () => {
  assert.equal(typeof mammoth.extractRawText, 'function');
  const [major, minor, patch] = mammothPackage.version.split('.').map(Number);
  assert.ok(major > 1 || (major === 1 && (minor > 12 || (minor === 12 && patch >= 3))));
});

test('Multer 2 accepts a bounded multipart upload in memory storage', async () => {
  const app = express();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 1024, files: 1 },
  });
  app.post('/upload', upload.single('file'), (req, res) => {
    res.json({
      originalname: req.file?.originalname,
      size: req.file?.size,
      content: req.file?.buffer.toString('utf8'),
    });
  });

  const server: Server = app.listen(0, '127.0.0.1');
  try {
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const form = new FormData();
    form.append('file', new Blob(['upload-check'], { type: 'text/plain' }), 'check.txt');
    const response = await fetch(`http://127.0.0.1:${address.port}/upload`, {
      method: 'POST',
      body: form,
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      originalname: 'check.txt',
      size: 12,
      content: 'upload-check',
    });
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('SheetJS 0.20.3 round-trips a generated workbook', () => {
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([['value'], ['round-trip-ok']]);
  XLSX.utils.book_append_sheet(workbook, sheet, 'Sheet1');
  const bytes = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  const parsed = XLSX.read(bytes, { type: 'buffer' });
  const rows = XLSX.utils.sheet_to_json(parsed.Sheets.Sheet1, { header: 1 }) as unknown[][];
  assert.equal(rows[1][0], 'round-trip-ok');
});

test('Nodemailer 10 JSON transport can compose and send a message', async () => {
  const transporter = nodemailer.createTransport({ jsonTransport: true });
  const info = await transporter.sendMail({
    from: 'sender@example.test',
    to: 'recipient@example.test',
    subject: 'Dependency smoke test',
    text: 'transport-ok',
  });
  assert.ok(info.message);
  assert.match(String(info.message), /transport-ok/);
});

test('Zod 4 validates the backend schema contract', () => {
  const schema = z.object({ name: z.string().min(1), count: z.number().int().nonnegative() });
  assert.equal(schema.safeParse({ name: 'valid', count: 2 }).success, true);
  assert.equal(schema.safeParse({ name: '', count: -1 }).success, false);
});
