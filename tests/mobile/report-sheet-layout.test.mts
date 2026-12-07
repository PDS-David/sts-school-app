import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { renderTermReportHtml } from '../../mobile/src/utils/reportTemplate.ts';
import { REPORT_FONT_CSS } from '../../mobile/src/utils/reportFonts.ts';
import { REPORT_LOGOS } from '../../mobile/src/utils/reportLogos.ts';

mock.module('react-native', { namedExports: { Platform: { OS: 'android' } } });
mock.module('expo-print', { namedExports: { printAsync: async () => undefined, printToFileAsync: async () => ({ uri: 'file:///x.pdf' }) } });
mock.module('expo-sharing', { namedExports: { isAvailableAsync: async () => true, shareAsync: async () => undefined } });
const { buildClassTermReportHtml } = await import('../../mobile/src/utils/reportPdf.ts');

function report(code: 'primary' | 'secondary', name = 'Ada Obi') {
  return {
    student: { full_name: name, admission_number: 'A1', class_name: code === 'primary' ? 'Primary 4' : 'JSS 2', school_code: code },
    term: { name: 'Second Term', academic_year: '2025/2026' },
    attendance: { days_opened: 120, days_present: 118 },
    class_record: {},
    summary: { total_score: 80, average: 80, subject_count: 1 },
    scores: [{ subject_name: 'English', ca1: 10, ca2: 10, exam: 60, total: 80, grade: 'A', class_highest: 90, class_average: 73.5 }],
  };
}

test('sheet matches the supplied layout: A4 with 8mm margins, one outer frame, Inter + EB Garamond embedded', () => {
  const html = renderTermReportHtml(report('primary'), { code: 'primary', name: 'N', shortName: 'N', motto: 'M', logo: 0, address: 'A', phone: 'P' }, REPORT_LOGOS.primary);
  assert.ok(html.includes('@page { size: A4 portrait; margin: 8mm; }'));
  assert.ok(html.includes('.report { width: 100%; border: 2px solid #000; }'));
  assert.equal((REPORT_FONT_CSS.match(/@font-face/g) ?? []).length, 7);
  assert.ok(html.includes("font-family: 'Inter'") && html.includes("'EB Garamond'"));
  assert.ok(html.includes('font-family:\'Inter\'') || REPORT_FONT_CSS.includes("font-family:'Inter'"));
  for (const width of ['25.93%', '6.58%', '6.86%', '8.37%', '8.78%', '9.19%', '11.66%', '11.93%', '10.70%']) assert.ok(html.includes(width), `column width ${width}`);
});

test('logo is embedded once per sheet and sits in the masthead before the school name', () => {
  const html = renderTermReportHtml(report('secondary'), { code: 'secondary', name: 'Sow the Seed Model College', shortName: 'M', motto: 'We all shall be taught of God. John 6:45', logo: 0, address: 'A', phone: 'P' }, REPORT_LOGOS.secondary);
  assert.equal(html.split(REPORT_LOGOS.secondary).length - 1, 1);
  assert.ok(html.indexOf('class="logo"') < html.indexOf('class="school-name"'));
  assert.ok(html.indexOf('class="school-name"') < html.indexOf('class="motto"'));
  assert.ok(html.indexOf('class="motto"') < html.indexOf('class="contact"'));
});

test('class average prints like the supplied sheets: up to two decimals, at least one', () => {
  const r: any = report('primary');
  r.scores = [73.5, 61, 71.12, 5.4].map((v, i) => ({ ...r.scores[0], subject_name: `S${i}`, class_average: v }));
  const html = renderTermReportHtml(r, null, '');
  for (const expected of ['>73.5<', '>61.0<', '>71.12<', '>5.4<']) assert.ok(html.includes(expected), expected);
  assert.ok(!html.includes('73.50') && !html.includes('61.00'));
});

test('class and teacher-submission PDFs never lose the school masthead when no brand is passed', async () => {
  const html = await buildClassTermReportHtml([report('primary', 'A'), report('primary', 'B')], null);
  assert.ok(html.includes('Sow the Seed Nursery &amp; Primary School'));
  assert.ok(html.includes('Growing in Wisdom and finding favour with God and Man. (Luke 2:52)'));
  assert.ok(html.includes('Olosan Road, Alakia, Ibadan'));
  assert.equal(html.split(REPORT_LOGOS.primary).length - 1, 1, 'logo data is shared by every page, not repeated');
  assert.equal(html.split('class="class-report-page"').length - 1, 2);
  const secondary = await buildClassTermReportHtml([report('secondary')], null);
  assert.ok(secondary.includes('Sow the Seed Model College'));
});

test('fix #11: student-info, attendance, summary labels and remark titles are bold (700), not 600', () => {
  const html = renderTermReportHtml(report('secondary'), { code: 'secondary', name: 'N', shortName: 'N', motto: 'M', logo: 0, address: 'A', phone: 'P' }, REPORT_LOGOS.secondary);
  assert.match(html, /\.label \{[^}]*font-weight: 700/);
  assert.match(html, /\.remark-title \{[^}]*font-weight: 700/);
  assert.doesNotMatch(html, /\.label \{[^}]*font-weight: 600/);
  assert.doesNotMatch(html, /\.remark-title \{[^}]*font-weight: 600/);
});

test('fix #12: key line uses 16px dots, #000 text and a 9px spaced KEY label', () => {
  const html = renderTermReportHtml(report('secondary'), { code: 'secondary', name: 'N', shortName: 'N', motto: 'M', logo: 0, address: 'A', phone: 'P' }, REPORT_LOGOS.secondary);
  assert.match(html, /\.key \{[^}]*color: #000/);
  assert.match(html, /\.key b \{[^}]*color: #000/);
  assert.match(html, /\.key \.dot \{[^}]*font-size: 16px/);
  assert.match(html, /\.key \.key-label \{[^}]*font-size: 9px/);
});

test('fix #13: signature lines use exactly 27 underscores and the wider label spacing', () => {
  for (const code of ['primary', 'secondary'] as const) {
    const html = renderTermReportHtml(report(code), { code, name: 'N', shortName: 'N', motto: 'M', logo: 0, address: 'A', phone: 'P' }, REPORT_LOGOS[code]);
    const runs = html.match(/SIGNATURE: (_+)</g) ?? [];
    assert.equal(runs.length, 2, `${code} has two signature lines`);
    for (const run of runs) assert.equal(run.replace(/[^_]/g, '').length, 27);
    assert.match(html, /\.signature \{[^}]*letter-spacing: \.54px/);
  }
});

test('fix #14: footer is 11px with a spaced middle-dot separator', () => {
  const html = renderTermReportHtml(report('secondary'), { code: 'secondary', name: 'School', shortName: 'N', motto: 'M', logo: 0, address: 'Addr', phone: 'P' }, REPORT_LOGOS.secondary);
  assert.match(html, /footer \{[^}]*font-size: 11px/);
  assert.match(html, /footer \.sep \{[^}]*margin: 0 3\.07px/);
  assert.ok(html.includes('School <span class="sep">·</span> Addr'));
});

test('fix #15: fills and ink colours match the supplied sheets', () => {
  const html = renderTermReportHtml(report('secondary'), { code: 'secondary', name: 'N', shortName: 'N', motto: 'M', logo: 0, address: 'A', phone: 'P' }, REPORT_LOGOS.secondary);
  assert.match(html, /\.attendance \{[^}]*background: #f4f4f4/);
  assert.match(html, /\.summary \{[^}]*background: #efefef/);
  assert.match(html, /tbody tr:nth-child\(even\) \{ background: #f8f8f8/);
  assert.match(html, /\.motto \{[^}]*color: #444/);
  assert.match(html, /\.eyebrow \{[^}]*color: #666/);
  assert.match(html, /body \{ color: #000/);
  assert.match(html, /footer \{[^}]*color: #ccc/);
});

test('fix #16: attendance and summary bars use explicit grid columns that hit the sheet dividers', () => {
  const html = renderTermReportHtml(report('secondary'), { code: 'secondary', name: 'N', shortName: 'N', motto: 'M', logo: 0, address: 'A', phone: 'P' }, REPORT_LOGOS.secondary);
  assert.match(html, /\.attendance \{[^}]*grid-template-columns: minmax\(0, 183\.52fr\) minmax\(0, 182\.56fr\) minmax\(0, 182\.56fr\) minmax\(0, 181\.6fr\)/);
  assert.match(html, /\.summary \{[^}]*grid-template-columns: minmax\(0, 244\.37fr\) minmax\(0, 242\.45fr\) minmax\(0, 243\.42fr\)/);
  assert.match(html, /\.student-info \{[^}]*grid-template-columns: repeat\(4, 1fr\)/);
});

test('fix #10: grade letters sit 1px lower than the plain cell baseline', () => {
  const html = renderTermReportHtml(report('secondary'), { code: 'secondary', name: 'N', shortName: 'N', motto: 'M', logo: 0, address: 'A', phone: 'P' }, REPORT_LOGOS.secondary);
  assert.match(html, /\.grade-a, \.grade-b, \.grade-c, \.grade-other \{[^}]*position: relative; top: 1px/);
});
