import assert from 'node:assert/strict';
import test from 'node:test';
import { renderSessionReportHtml, renderTermReportHtml } from '../../mobile/src/utils/reportTemplate.ts';

const primaryBrand = {
  code: 'primary' as const,
  name: 'Sow the Seed Nursery & Primary School',
  shortName: 'Nursery & Primary',
  motto: 'Growing in Wisdom and finding favour with God and Man. (Luke 2:52)',
  logo: 1,
  address: 'Olosan Road, Alakia, Ibadan',
  phone: '+2348107551000',
};

const secondaryBrand = {
  code: 'secondary' as const,
  name: 'Sow the Seed Model College',
  shortName: 'Model College',
  motto: 'We all shall be taught of God. John 6:45',
  logo: 1,
  address: 'Olosan Road, Alakia, Ibadan',
  phone: '+2348107551000',
};

function report(schoolCode: 'primary' | 'secondary') {
  return {
    student: {
      school_code: schoolCode,
      full_name: 'Oludotun Mary',
      admission_number: 'AG012',
      class_name: schoolCode === 'primary' ? 'Grade 4' : 'JSS2',
    },
    term: { name: 'Second Term', academic_year: '2025/2026', days_opened: 120 },
    attendance: { days_opened: 120, days_present: 114 },
    scores: [{
      subject_name: 'English Language',
      ca1: 18,
      ca2: 20,
      exam: 57,
      total: 95,
      grade: 'A',
      class_highest: 98,
      class_average: 77.38,
      teacher_remark: 'Excellent progress',
    }],
    summary: { total_score: 1611, average: 84.8, subject_count: 19 },
    class_record: {
      class_teacher_remark: 'Well mannered',
      admin_remark: 'Excellent result, keep it up.',
    },
  };
}

test('primary report uses the exact supplied assessment maxima and full report sections', () => {
  const html = renderTermReportHtml(report('primary'), primaryBrand, 'data:image/png;base64,logo');

  for (const expected of [
    'ACADEMIC REPORT',
    'Second Term',
    '2025/2026',
    'STUDENT NAME',
    'ADMISSION NO.',
    'DAYS SCHOOL OPENED',
    'DAYS PRESENT',
    'DAYS ABSENT',
    'ATTENDANCE RATE',
    'CA 1<br>(20)',
    'CA 2<br>(20)',
    'EXAM<br>(60)',
    'TOTAL<br>(100)',
    'HIGHEST<br>IN CLASS',
    'CLASS<br>AVERAGE',
    'English Language',
    'Excellent progress',
    'TOTAL SCORE',
    'AVERAGE',
    'SUBJECTS TAKEN',
    'KEY:',
    '<b>E</b> 40–44 Poor',
    "CLASS TEACHER'S REMARK",
    "HEAD TEACHER'S REMARK",
    "CLASS TEACHER'S SIGNATURE",
    "HEAD TEACHER'S SIGNATURE",
    '© 2025/2026',
  ]) assert.ok(html.includes(expected), `missing report field: ${expected}`);

  assert.ok(html.includes('114</span>'));
  assert.ok(html.includes('6</span>'));
  assert.ok(html.includes('95%'));
  assert.ok(!html.includes('Overall Position'));
  assert.ok(!html.includes('POSITION</th>'));
  const canonicalClassReport = report('primary');
  canonicalClassReport.student.class_name = 'Primary 4';
  const canonicalHtml = renderTermReportHtml(canonicalClassReport, primaryBrand, '');
  assert.ok(canonicalHtml.includes('>Grade 4</span>'), 'canonical Primary class maps to the supplied report label');
  assert.ok(canonicalHtml.includes('18.0'));
  assert.ok(canonicalHtml.includes('77.38'));
});

test('secondary report uses the secondary assessment maxima and principal labels', () => {
  const html = renderTermReportHtml(report('secondary'), secondaryBrand, '');

  assert.ok(html.includes('CA 1<br>(15)'));
  assert.ok(html.includes('CA 2<br>(15)'));
  assert.ok(html.includes('EXAM<br>(70)'));
  assert.ok(html.includes("PRINCIPAL'S REMARK"));
  assert.ok(html.includes("PRINCIPAL'S SIGNATURE"));
  assert.ok(!html.includes("HEAD TEACHER'S REMARK"));
  const canonicalClassReport = report('secondary');
  canonicalClassReport.student.class_name = 'JSS 2';
  const canonicalHtml = renderTermReportHtml(canonicalClassReport, secondaryBrand, '');
  assert.ok(canonicalHtml.includes('>JSS2</span>'), 'canonical JSS class maps to the supplied report label');
});

test('student, subject, remarks and branding text are escaped before HTML rendering', () => {
  const data = report('primary');
  data.student.full_name = '<script>alert(1)</script>';
  data.scores[0].subject_name = '<img src=x onerror=alert(1)>';
  data.class_record.class_teacher_remark = '<b>not markup</b>';
  const html = renderTermReportHtml(data, {
    ...primaryBrand,
    name: '<img src=x>',
  }, '');

  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(html.includes('&lt;b&gt;not markup&lt;/b&gt;'));
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('<img src=x>'));
});

test('missing remarks are explicitly represented without fabricating content', () => {
  const data = report('secondary');
  data.class_record.class_teacher_remark = null;
  data.class_record.admin_remark = null;
  const html = renderTermReportHtml(data, secondaryBrand, '');

  assert.equal((html.match(/No remark entered/g) ?? []).length, 2);
});


test('empty term reports distinguish unentered marks and attendance from genuine zeroes', () => {
  const data = report('primary');
  data.scores = [];
  data.summary = { total_score: null, average: null, subject_count: 0 };
  data.attendance = { days_opened: 0, days_present: null };
  const html = renderTermReportHtml(data, primaryBrand, '');

  assert.ok(html.includes('No scores entered yet for this term.'));
  assert.ok(html.includes('TOTAL SCORE'));
  assert.ok(html.includes('AVERAGE'));
  assert.ok(html.includes('<span class="value">—</span>'));
  assert.ok(!html.includes('0.0%'), 'an unentered attendance record must not be rendered as 0%');
  assert.ok(!html.includes('>0.0</span>'), 'an empty report must not fabricate a zero average');
});


test('term PDF explicitly labels incomplete curriculum assessments and counts', () => {
  const data: any = report('primary');
  data.scores = [{ subject_name: 'Mathematics', ca1: 15, ca2: null, exam: null, total: null, grade: null }];
  data.summary = {
    total_score: null, average: null, subject_count: 0,
    expected_subject_count: 2, completed_subject_count: 0,
    incomplete_subject_count: 2, assessment_status: 'incomplete',
  };
  const html = renderTermReportHtml(data, primaryBrand, '');
  assert.ok(html.includes('INCOMPLETE ASSESSMENT'));
  assert.ok(html.includes('0 of 2 expected subjects complete'));
  assert.ok(html.includes('SUBJECTS COMPLETE / EXPECTED'));
});

test('session PDF separates missing terms from incomplete assessments', () => {
  const html = renderSessionReportHtml({
    student: { full_name: 'Report Student', class_name: 'Primary 4', admission_number: 'A1' },
    academic_year: '2026/2027',
    terms: [{ id: 1, name: '1st Term' }, { id: 2, name: '2nd Term' }],
    terms_present: 2,
    is_complete_session: false,
    session_status: 'missing_terms',
    missing_term_count: 1,
    assessment_completeness: {
      expected_assessments: 6, completed_assessments: 4,
      incomplete_assessments: 0, missing_term_assessments: 2,
    },
    subjects: [{
      subject_name: 'Mathematics',
      term_scores: [
        { total: 70, status: 'complete' },
        { total: 80, status: 'complete' },
      ],
      session_total: 150, session_average: 75, session_grade: 'B',
    }],
    summary: {
      subject_count: 1, expected_subject_count: 2,
      complete_subject_count: 0, incomplete_subject_count: 2,
      grand_total: 300, grand_average: 75,
    },
    attendance: { days_opened: 40, days_present: 35 },
  }, primaryBrand, '');
  assert.ok(html.includes('MISSING TERMS'));
  assert.ok(html.includes('1 of 3 terms'));
  assert.ok(!html.includes('INCOMPLETE ASSESSMENTS — 4 of 6'),
    'missing terms are not misreported as incomplete assessments in available terms');
  assert.ok(html.includes('Subjects complete for all terms'));
  assert.ok(html.includes('Subjects incomplete for session'));
});

test('primary and secondary term reports share the column widths measured from both supplied sheets', () => {
  const primaryHtml = renderTermReportHtml(report('primary'), primaryBrand, 'data:image/png;base64,logo');
  const secondaryHtml = renderTermReportHtml(report('secondary'), secondaryBrand, 'data:image/png;base64,logo');

  assert.match(primaryHtml, /<table class="subjects primary">/);
  assert.match(secondaryHtml, /<table class="subjects">/);
  assert.doesNotMatch(secondaryHtml, /subjects primary/);

  const widths = [25.93, 6.58, 6.86, 8.37, 8.78, 9.19, 11.66, 11.93, 10.70];
  assert.equal(Math.round(widths.reduce((sum, width) => sum + width, 0) * 100) / 100, 100);
  for (const html of [primaryHtml, secondaryHtml]) {
    widths.forEach((width, index) => {
      const column = index + 1;
      assert.ok(
        html.includes(`th:nth-child(${column}), td:nth-child(${column}) { width: ${width.toFixed(2)}%;`),
        `column ${column} width ${width}%`,
      );
    });
    assert.doesNotMatch(html, /table\.subjects\.primary th:nth-child/);
  }
});

test('remark cells are italic grey 11px, and the em dash placeholder shares the style', () => {
  for (const school of ['primary', 'secondary'] as const) {
    const input = report(school);
    input.scores.push({ ...input.scores[0], subject_name: 'Mathematics', teacher_remark: '' });
    const html = renderTermReportHtml(input, school === 'primary' ? primaryBrand : secondaryBrand, 'data:image/png;base64,logo');
    assert.match(html, /td\.remark \{ font-size: 11px; font-style: italic; color: #444;[^}]*\}/);
    assert.match(html, /<td class="remark">Excellent progress<\/td>/);
    assert.match(html, /<td class="remark">—<\/td>/);
  }
  // The empty-state message is not a remark cell.
  const empty = renderTermReportHtml({ ...report('primary'), scores: [] }, primaryBrand, 'data:image/png;base64,logo');
  assert.match(empty, /<td colspan="9">No scores entered yet for this term\.<\/td>/);
});

test('attendance rate prints as a whole number like the supplied sheets', () => {
  const rateFor = (days_present: number | null) => {
    const input = report('secondary');
    input.attendance = { days_opened: 120, days_present: days_present as any };
    const html = renderTermReportHtml(input, secondaryBrand, 'data:image/png;base64,logo');
    const match = /ATTENDANCE RATE<\/span><span class="value">([^<]*)<\/span>/.exec(html);
    assert.ok(match, 'attendance rate cell present');
    return match![1];
  };

  assert.equal(rateFor(116), '97%');   // 96.67 -> 97, not 96.7%
  assert.equal(rateFor(119), '99%');   // 99.17 -> 99, not 99.2%
  assert.equal(rateFor(0), '0%');
  assert.equal(rateFor(120), '100%');
  assert.equal(rateFor(null), '—');    // no attendance record stays a dash, never 0%
});

test('summary bar has a 1px black rule on top, inside its fixed 46px box', () => {
  const html = renderTermReportHtml(report('secondary'), secondaryBrand, 'data:image/png;base64,logo');
  assert.match(html, /\.summary \{[^}]*height: 46px;[^}]*border-top: 1px solid #000;[^}]*border-bottom: 1px solid #000;/);
  // Padding and value margin are rebalanced so the 1px border does not move the label.
  assert.match(html, /\.summary > div \{[^}]*padding: 5px 3px 0;/);
  assert.match(html, /\.summary \.value \{[^}]*margin-top: 3px;/);
});

test('rule under the key is a 1px #ccc line over a 1px #000 line (2px in total)', () => {
  const html = renderTermReportHtml(report('primary'), primaryBrand, 'data:image/png;base64,logo');
  assert.match(html, /\.remarks \{[^}]*height: 89px;[^}]*border-top: 2px solid #000;/);
  assert.match(html, /\.remarks::before \{[^}]*top: -2px;[^}]*height: 1px;[^}]*background: #ccc;/);
  assert.doesNotMatch(html, /border-top: 2px solid #ccc/);
});

test('table header is a 33px band with 10px bold #555-divided labels; the first body row is 24px', () => {
  const html = renderTermReportHtml(report('primary'), primaryBrand, 'data:image/png;base64,logo');
  assert.match(html, /th \{[^}]*height: 33px;[^}]*font-size: 10px;[^}]*font-weight: 700;[^}]*letter-spacing: 0\.4px;[^}]*border-right: 1px solid #555;/);
  assert.match(html, /tbody tr:first-child td \{ height: 24px; \}/);
  assert.doesNotMatch(html, /border-right: 1px solid #333/);
});

test('remarks block is 89px tall so the signature rule and footer sit 2px lower than at 87px', () => {
  const html = renderTermReportHtml(report('primary'), primaryBrand, 'data:image/png;base64,logo');
  assert.match(html, /\.remarks \{[^}]*height: 89px;/);
  assert.doesNotMatch(html, /\.remarks \{[^}]*height: 87px;/);
});

test('masthead text sits where the supplied sheets put it: 11px contact line with its own | span, offset text lines, 54px #bbb divider', () => {
  const brand = { ...primaryBrand, address: 'Olosan Road, Alakia, Ibadan', phone: '+2348107551000' };
  const html = renderTermReportHtml(report('primary'), brand as any, 'data:image/png;base64,logo');
  assert.match(html, /\.contact \{[^}]*font-size: 11px;[^}]*top: 1px;/);
  assert.match(html, /<div class="contact">Olosan Road, Alakia, Ibadan <span class="sep">\|<\/span> \+2348107551000<\/div>/);
  assert.match(html, /\.contact \.sep \{[^}]*margin:/);
  assert.match(html, /\.school-name \{[^}]*top: -2px;/);
  assert.match(html, /\.doc-title \.eyebrow \{[^}]*top: -1px;/);
  assert.match(html, /\.doc-title strong \{[^}]*top: -1px;/);
  assert.match(html, /\.doc-title small \{[^}]*top: 1px;/);
  assert.match(html, /\.doc-title::before \{[^}]*height: 54px;[^}]*background: #bbb;/);
  assert.doesNotMatch(html, /\.doc-title \{[^}]*border-left/);
});

test('small alignment corrections measured against the supplied sheets: last-column padding, remark/signature/footer text offsets', () => {
  const html = renderTermReportHtml(report('primary'), primaryBrand, 'data:image/png;base64,logo');
  assert.match(html, /th:last-child \{[^}]*padding-right: 3px;/);
  assert.match(html, /td:last-child \{[^}]*padding-right: 3px;/);
  assert.match(html, /td:nth-child\(8\) \{ padding-right: 3px; \}/);
  assert.match(html, /td\.remark \{[^}]*position: relative; top: 1px;/);
  assert.match(html, /\.remark-body \{[^}]*padding-top: 6px;/);
  assert.match(html, /\.no-remark \{[^}]*top: -2px;/);
  assert.match(html, /\.signature \{[^}]*padding-top: 7px;/);
  assert.match(html, /footer \{[^}]*padding: 1px 16px 0;/);
});

test('term name is trimmed so a trailing space does not print "Second Term , 2025/2026"', () => {
  const data = report('primary');
  data.term = { ...data.term, name: 'Second Term ' };
  const html = renderTermReportHtml(data, primaryBrand, 'data:image/png;base64,logo');
  assert.match(html, /<strong>Second Term<\/strong>/);
  assert.match(html, /<span class="value">Second Term, 2025\/2026<\/span>/);
  assert.doesNotMatch(html, /Second Term\s+[,<]/);
});
