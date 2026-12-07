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

test('term report matches the supplied reference layout: fonts, class-average format and logo', () => {
  const data: any = report('secondary');
  data.scores = [
    { subject_name: 'Geography', ca1: 12, ca2: 15, exam: 52, total: 79, grade: 'A', class_highest: 79, class_average: 72.8 },
    { subject_name: 'Civic Education', ca1: 13, ca2: 10, exam: 52, total: 75, grade: 'A', class_highest: 85, class_average: 76 },
    { subject_name: 'English Language', ca1: 10, ca2: 9, exam: 56, total: 75, grade: 'A', class_highest: 84, class_average: 74.15 },
  ];
  const html = renderTermReportHtml(data, secondaryBrand, 'data:image/png;base64,logo', "@font-face{font-family:'Inter';}");
  assert.ok(html.includes('<td>72.8</td>') && html.includes('<td>76.0</td>') && html.includes('<td>74.15</td>'));
  assert.ok(html.includes("@font-face{font-family:'Inter';}"), 'embedded font CSS is included');
  assert.ok(html.includes("font-family: 'Inter'") && html.includes("font-family: 'EB Garamond'"));
  assert.ok(html.includes('<img class="logo" src="data:image/png;base64,logo"'));
  assert.ok(html.includes('We all shall be taught of God. John 6:45'));
  assert.ok(html.includes('Olosan Road, Alakia, Ibadan<span style="margin:0 6px">|</span>+2348107551000'));
  assert.ok(html.indexOf('class="masthead"') < html.indexOf('class="student-info"')
    && html.indexOf('class="student-info"') < html.indexOf('class="attendance"')
    && html.indexOf('class="attendance"') < html.indexOf('class="subjects"')
    && html.indexOf('class="subjects"') < html.indexOf('class="summary"')
    && html.indexOf('class="summary"') < html.indexOf('class="key"')
    && html.indexOf('class="key"') < html.indexOf('class="remarks"')
    && html.indexOf('class="remarks"') < html.indexOf('<footer>'), 'sections appear in the reference order');
});
