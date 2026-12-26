import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
import test from 'node:test';
import zlib from 'node:zlib';
import { compressReplies } from '../backend/src/middleware/compressReplies';

const express = createRequire(new URL('../backend/package.json', import.meta.url))('express');
const large = { students: Array.from({ length: 200 }, (_, i) => ({ id: i, name: `Student ${i}`, class_name: 'Primary 2' })) };

async function get(path: string, encoding?: string) {
  const app = express();
  app.use(compressReplies);
  app.get('/large', (_req: any, res: any) => res.json(large));
  app.get('/small', (_req: any, res: any) => res.json({ status: 'ok' }));
  app.get('/pdf', (_req: any, res: any) => res.type('application/pdf').send(Buffer.alloc(5000, 1)));
  const server = app.listen(0);
  try {
    return await new Promise<{ headers: http.IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
      http.get({ port: (server.address() as any).port, path, headers: encoding ? { 'accept-encoding': encoding } : {} }, (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve({ headers: res.headers, body: Buffer.concat(chunks) }));
      }).on('error', reject);
    });
  } finally {
    server.close();
  }
}

test('large JSON is compressed and decodes to the same data', async () => {
  for (const [encoding, decode] of [['gzip', zlib.gunzipSync], ['br', zlib.brotliDecompressSync]] as const) {
    const res = await get('/large', encoding);
    assert.equal(res.headers['content-encoding'], encoding);
    assert.ok(res.body.length < JSON.stringify(large).length / 3);
    assert.deepEqual(JSON.parse(decode(res.body).toString()), large);
    console.log(`${encoding}: ${JSON.stringify(large).length} -> ${res.body.length} bytes`);
  }
});

test('clients that do not ask, small replies and PDFs are left unchanged', async () => {
  for (const [path, encoding] of [['/large', undefined], ['/small', 'gzip'], ['/pdf', 'gzip']] as const) {
    assert.equal((await get(path, encoding)).headers['content-encoding'], undefined, path);
  }
});
