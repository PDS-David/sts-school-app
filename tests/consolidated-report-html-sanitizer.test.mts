// CI validation only: exercise the HTML allowlist and sanitizer regression suite on current master.
import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeConsolidatedReportHtml } from '../backend/src/utils/consolidatedReportHtml.js';

test('preserves report tables, merged cells, styles and trusted raster logos', () => {
  const html = `<!doctype html><html><head><style>
    @page { size: A4; margin: 12mm; }
    .report { border-collapse: collapse; width: 100%; }
    .report td { border: 1px solid #222; padding: 6px; text-align: center; }
  </style></head><body><section class="report">
    <img src="/assets/report-logo.png" alt="School logo" width="96" height="48" />
    <table class="report"><tr><th colspan="2" rowspan="1">Term result</th></tr>
    <tr><td rowspan="2" style="font-weight:bold;color:#123456">Ada</td><td>85</td></tr>
    <tr><td>Excellent</td></tr></table></section></body></html>`;
  const safe = sanitizeConsolidatedReportHtml(html);
  assert.match(safe, /<table class="report">/);
  assert.match(safe, /colspan="2"/);
  assert.match(safe, /rowspan="2"/);
  assert.match(safe, /border-collapse:collapse/);
  assert.match(safe, /@page\s*\{/);
  assert.match(safe, /src="\/assets\/report-logo\.png"/);
  assert.match(safe, /width="96"/);
  assert.match(safe, /font-weight:bold/);
});

test('removes scripts, handlers, unsafe links and embedded objects without losing safe text', () => {
  const safe = sanitizeConsolidatedReportHtml(`<div onclick="alert(1)">Visible
    <script>alert('x')</script><iframe src="https://evil.test"></iframe>
    <a href="javascript:alert(1)" onmouseover="x()">safe link</a>
    <img src="javascript:alert(1)" onerror="x()" alt="School mark" />
    <object data="x"></object><p>Still visible</p></div>`);
  assert.match(safe, /Visible/);
  assert.match(safe, /safe link/);
  assert.match(safe, /Still visible/);
  assert.doesNotMatch(safe, /script|iframe|object|onclick|onmouseover|onerror|javascript:/i);
  assert.doesNotMatch(safe, /<img/);
});

test('rejects CSS injection and keeps constrained declarations', () => {
  const safe = sanitizeConsolidatedReportHtml(`<style>
    .ok { color: #123456; background: url(https://evil.test/x); }
    @import url(https://evil.test/x);
    body { behavior: url(x); width: expression(alert(1)); }
  </style><p style="color:#123456;background-image:url(https://evil.test/x);position:fixed">Result</p>`);
  assert.match(safe, /color:#123456/);
  assert.doesNotMatch(safe, /url\(|expression|behavior|@import|background-image|position/i);
  assert.match(safe, /Result/);
});

test('allows raster data images and same-origin report asset paths only', () => {
  const safe = sanitizeConsolidatedReportHtml(`<img src="data:image/png;base64,iVBORw0KGgo=" alt="logo">
    <img src="https://evil.test/logo.png"><img src="/uploads/report-assets/crest.jpg">`);
  assert.match(safe, /data:image\/png;base64/);
  assert.match(safe, /\/uploads\/report-assets\/crest.jpg/);
  assert.equal((safe.match(/<img/g) ?? []).length, 2);
});
