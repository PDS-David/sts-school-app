import type { SchoolBrand } from '../schoolBranding';

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[character] as string));
}

function display(value: unknown, fallback = '—'): string {
  return value === undefined || value === null || value === '' ? fallback : escapeHtml(value);
}

function formatNumber(value: unknown, digits = 1): string {
  if (value === undefined || value === null || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return number.toFixed(digits);
}

function gradeClass(grade: unknown): string {
  const normalized = String(grade ?? '').trim().toUpperCase();
  if (normalized === 'A') return 'grade-a';
  if (normalized === 'B') return 'grade-b';
  if (normalized === 'C') return 'grade-c';
  return 'grade-other';
}

function reportClassLabel(value: unknown): string {
  const name = String(value ?? '').trim();
  const primary = /^Primary\s+(\d+)$/i.exec(name);
  if (primary) return `Grade ${primary[1]}`;
  const jss = /^JSS\s+(\d+)$/i.exec(name);
  if (jss) return `JSS${jss[1]}`;
  const ss = /^SS\s+(\d+)$/i.exec(name);
  if (ss) return `SS${ss[1]}`;
  return name;
}

/** Class average as printed on the reference report card: one or two decimals ("72.8", "76.0", "74.15"). */
function classAverage(value: unknown): string {
  if (value === undefined || value === null || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  const text = number.toFixed(2);
  return text.endsWith('0') ? text.slice(0, -1) : text;
}

function optionalNumber(value: unknown, digits = 1): string {
  return value === undefined || value === null || value === ''
    ? '—'
    : formatNumber(value, digits);
}

/**
 * Render the supplied Sow the Seed term-report format.
 * This is deliberately a pure function so the exact report structure can be
 * regression-tested without importing native Expo print/share modules.
 */
export function renderTermReportHtml(
  report: any,
  brand: SchoolBrand | null,
  logoDataUri = '',
  fontCss = '',
): string {
  const student = report?.student ?? {};
  const term = report?.term ?? {};
  const summary = report?.summary ?? {};
  const attendance = report?.attendance ?? {};
  const classRecord = report?.class_record ?? {};
  const scores = Array.isArray(report?.scores) ? report.scores : [];
  const expectedSubjects = Number(summary.expected_subject_count ?? report?.completeness?.expected_subject_count ?? 0);
  const completedSubjects = Number(summary.completed_subject_count ?? report?.completeness?.completed_subject_count ?? summary.subject_count ?? 0);
  const incompleteSubjects = Number(summary.incomplete_subject_count ?? report?.completeness?.incomplete_subject_count ?? Math.max(0, expectedSubjects - completedSubjects));
  const explicitAssessmentStatus = summary.assessment_status ?? report?.completeness?.status;
  const assessmentStatus = explicitAssessmentStatus
    ?? (expectedSubjects > 0 && incompleteSubjects > 0 ? 'incomplete' : expectedSubjects > 0 ? 'complete' : 'unknown');
  const isPrimary = student.school_code === 'primary';
  const maxima = isPrimary
    ? { ca1: 20, ca2: 20, exam: 60 }
    : { ca1: 15, ca2: 15, exam: 70 };

  const daysOpened = Math.max(0, Number(attendance.days_opened) || 0);
  const hasAttendance = attendance.days_present !== undefined
    && attendance.days_present !== null && attendance.days_present !== '';
  const daysPresent = hasAttendance ? Math.max(0, Number(attendance.days_present) || 0) : null;
  const daysAbsent = hasAttendance && daysOpened > 0
    ? Math.max(0, daysOpened - (daysPresent ?? 0))
    : null;
  const attendanceRate = hasAttendance && daysOpened > 0
    ? ((daysPresent ?? 0) / daysOpened) * 100
    : null;
  const attendanceRateLabel = attendanceRate === null
    ? '—'
    : Number.isInteger(attendanceRate) ? String(attendanceRate) : attendanceRate.toFixed(1);

  const rows = scores.map((score: any) => `
    <tr>
      <td class="subject">${display(score.subject_name)}</td>
      <td>${formatNumber(score.ca1)}</td>
      <td>${formatNumber(score.ca2)}</td>
      <td>${formatNumber(score.exam)}</td>
      <td class="total">${formatNumber(score.total)}</td>
      <td class="grade">${display(score.grade)}</td>
      <td>${optionalNumber(score.class_highest)}</td>
      <td>${classAverage(score.class_average)}</td>
      <td class="remark">${display(score.teacher_remark)}</td>
    </tr>`).join('');

  const schoolName = brand?.name ?? '';
  const address = brand?.address ?? '';
  const phone = brand?.phone ?? '';
  const secondRemarkLabel = isPrimary ? "HEAD TEACHER'S REMARK" : "PRINCIPAL'S REMARK";
  const secondSignatureLabel = isPrimary ? "HEAD TEACHER'S SIGNATURE" : "PRINCIPAL'S SIGNATURE";
  const classTeacherRemark = classRecord.class_teacher_remark?.trim()
    ? escapeHtml(classRecord.class_teacher_remark)
    : '<span class="no-remark">No remark entered</span>';
  const secondRemark = classRecord.admin_remark?.trim()
    ? escapeHtml(classRecord.admin_remark)
    : '<span class="no-remark">No remark entered</span>';

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
${fontCss}
  /* Geometry measured from the supplied reference PDFs (A4, 1 CSS px = 0.75pt). */
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; }
  body { font-family: 'Inter', Arial, Helvetica, sans-serif; color: #000; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { width: 794px; padding: 30px; }
  .report { margin: 1px; width: 732px; border: 1px solid #000; background: #fff; }
  .masthead { display: flex; align-items: center; justify-content: space-between; height: 78px; padding: 0 12px 0 14px; border-bottom: 2px solid #000; }
  .school { display: flex; align-items: center; min-width: 0; }
  .logo { width: 54px; height: 54px; object-fit: fill; flex: 0 0 54px; margin-right: 16px; }
  .logo-spacer { width: 54px; height: 54px; flex: 0 0 54px; margin-right: 16px; }
  /* top: offsets below are per-element nudges measured against the reference PDFs (see scripts/compare-report-pdf.py) */
  .school-name { position: relative; top: -1px; font-family: 'EB Garamond', Georgia, serif; font-size: 16px; font-weight: 700; line-height: 20px; color: #000; white-space: nowrap; }
  .motto { position: relative; top: -5px; font-family: 'EB Garamond', Georgia, serif; font-size: 12px; font-style: italic; line-height: 16px; margin-top: 6px; color: #444; white-space: nowrap; }
  .contact { position: relative; top: -3px; font-size: 11px; line-height: 14px; margin-top: 3px; color: #555; white-space: nowrap; }
  .doc-title { height: 54px; width: 128px; flex: 0 0 128px; border-left: 1px solid #bbb; padding-left: 14px; text-align: right; }
  .eyebrow { position: relative; top: -1px; display: block; font-size: 10px; letter-spacing: .12em; line-height: 14px; margin-top: 0; color: #666; }
  .doc-title strong { position: relative; top: -1px; display: block; font-family: 'EB Garamond', Georgia, serif; font-size: 19px; font-weight: 700; line-height: 22px; color: #000; margin-top: 3px; white-space: nowrap; }
  .doc-title small { position: relative; top: -5px; display: block; font-size: 12px; line-height: 14px; margin-top: 6px; color: #555; }
  .student-info { display: flex; height: 40px; border-bottom: 1px solid #000; }
  .student-info > div { flex: 1 1 0; min-width: 0; padding: 4px 8px 0; border-right: 1px solid #ccc; }
  .student-info > div:last-child { border-right: 0; }
  .label { position: relative; top: 1px; display: block; font-size: 9px; font-weight: 700; letter-spacing: .06em; line-height: 12px; color: #555; text-transform: uppercase; white-space: nowrap; }
  .student-info .value { position: relative; top: -3px; display: block; font-size: 13px; font-weight: 700; line-height: 16px; margin-top: 5px; color: #000; white-space: nowrap; overflow: hidden; }
  .assessment-notice { margin: 0; padding: 6px 8px; border-bottom: 1px solid #000; background: #fff7e5; color: #714900; font-size: 10px; font-weight: 700; }
  .attendance { display: flex; height: 44px; background: #f4f4f4; border-bottom: 1px solid #000; }
  .attendance > div { flex: 1 1 0; text-align: center; padding-top: 4px; border-right: 1px solid #ccc; }
  .attendance > div:last-child { border-right: 0; }
  .attendance .value { position: relative; top: -2px; display: block; font-size: 17px; font-weight: 700; line-height: 20px; margin-top: 4px; color: #000; }
  table { width: 100%; border-collapse: separate; border-spacing: 0; table-layout: fixed; margin: 0; }
  th { background: #000; color: #fff; font-size: 10px; font-weight: 700; line-height: 12px; height: 32px; padding: 0 2px; border-right: 1px solid #555; text-align: center; letter-spacing: .035em; }
  th:last-child { border-right: 0; }
  th:first-child { text-align: left; padding-left: 5px; }
  td { font-size: 10px; line-height: 12px; height: 25px; text-align: center; padding: 0 2px; border-right: 1px solid #ddd; border-bottom: 1px solid #ddd; color: #000; overflow: hidden; }
  td:last-child { border-right: 0; }
  tbody tr:nth-child(even) td { background: #f7f7f7; }
  td.subject { text-align: left; padding-left: 5px; font-weight: 600; white-space: nowrap; }
  td.total { font-weight: 700; }
  td.grade { font-size: 13px; font-weight: 700; }
  td.remark { font-size: 11px; color: #444; }
  .summary { display: flex; height: 46px; background: #f0f0f0; border-top: 1px solid #000; border-bottom: 1px solid #000; }
  .summary > div { flex: 1 1 0; text-align: center; padding-top: 4px; border-right: 1px solid #ccc; }
  .summary > div:last-child { border-right: 0; }
  .summary .value { position: relative; top: -1px; display: block; font-size: 18px; font-weight: 700; line-height: 22px; margin-top: 3px; color: #000; }
  .key { height: 28px; padding: 3px 8px 0; border-bottom: 1px solid #ccc; font-size: 11px; line-height: 16px; white-space: nowrap; color: #000; }
  .key .key-title { font-size: 9px; font-weight: 700; letter-spacing: .06em; color: #555; margin-right: 11px; }
  .key b { font-weight: 700; }
  .key .sep { font-size: 16px; margin: 0 6.67px; }
  .remarks { display: flex; height: 88px; border-top: 1px solid #000; }
  .remarks > div { flex: 0 0 365px; width: 365px; padding: 8px 10px 0; position: relative; }
  .remarks > div:first-child { border-right: 1px solid #ccc; }
  .remark-title { position: relative; top: -1px; font-size: 9px; font-weight: 700; letter-spacing: .08em; line-height: 12px; color: #555; }
  .remark-body { position: relative; top: -2px; height: 40px; padding-top: 6px; font-family: 'EB Garamond', Georgia, serif; font-size: 14px; line-height: 18px; color: #000; }
  .no-remark { position: relative; top: -2px; font-size: 12px; font-style: italic; color: #888; }
  .signature { position: absolute; left: 10px; right: 10px; bottom: 8px; border-top: 1px solid #ccc; padding-top: 5px; font-size: 9px; letter-spacing: .06em; line-height: 12px; color: #555; white-space: nowrap; overflow: hidden; }
  footer > span { position: relative; top: -1px; }
  footer { display: flex; justify-content: space-between; align-items: center; height: 28px; padding: 0 16px; background: #000; color: #ccc; font-size: 11px; }
</style>
</head>
<body>
<div class="page">
<div class="report">
  <header class="masthead">
    <div class="school">
      ${logoDataUri ? `<img class="logo" src="${escapeHtml(logoDataUri)}" alt="" />` : '<div class="logo-spacer"></div>'}
      <div class="school-copy">
        <div class="school-name">${escapeHtml(schoolName)}</div>
        <div class="motto">${escapeHtml(brand?.motto ?? '')}</div>
        <div class="contact">${escapeHtml(address)}${address && phone ? '<span style="margin:0 6px">|</span>' : ''}${escapeHtml(phone)}</div>
      </div>
    </div>
    <div class="doc-title">
      <span class="eyebrow">ACADEMIC REPORT</span>
      <strong>${display(term.name, '')}</strong>
      <small>${display(term.academic_year, '')}</small>
    </div>
  </header>

  <section class="student-info">
    <div><span class="label">STUDENT NAME</span><span class="value">${display(student.full_name, '')}</span></div>
    <div><span class="label">ADMISSION NO.</span><span class="value">${display(student.admission_number)}</span></div>
    <div><span class="label">CLASS</span><span class="value">${escapeHtml(reportClassLabel(student.class_name))}</span></div>
    <div><span class="label">TERM / SESSION</span><span class="value">${display(term.name, '')}, ${display(term.academic_year, '')}</span></div>
  </section>

  ${assessmentStatus === 'complete' || assessmentStatus === 'unknown' ? '' : '<section class="assessment-notice">' + (assessmentStatus === 'curriculum_unavailable'
    ? 'ASSESSMENT COMPLETENESS UNKNOWN — No active class curriculum is configured; this report cannot be certified complete.'
    : 'INCOMPLETE ASSESSMENT — ' + completedSubjects + ' of ' + expectedSubjects + ' expected subjects complete; ' + incompleteSubjects + ' incomplete or missing.') + '</section>'}

  <section class="attendance">
    <div><span class="label">DAYS SCHOOL OPENED</span><span class="value">${daysOpened > 0 ? daysOpened : "—"}</span></div>
    <div><span class="label">DAYS PRESENT</span><span class="value">${display(daysPresent)}</span></div>
    <div><span class="label">DAYS ABSENT</span><span class="value">${display(daysAbsent)}</span></div>
    <div><span class="label">ATTENDANCE RATE</span><span class="value">${attendanceRateLabel}${attendanceRate === null ? "" : "%"}</span></div>
  </section>

  <table class="subjects">
    <colgroup><col style="width:190px"><col style="width:48px"><col style="width:50px"><col style="width:61px"><col style="width:64px"><col style="width:67px"><col style="width:85px"><col style="width:87px"><col style="width:78px"></colgroup>
    <thead><tr>
      <th>SUBJECT</th>
      <th>CA 1<br>(${maxima.ca1})</th>
      <th>CA 2<br>(${maxima.ca2})</th>
      <th>EXAM<br>(${maxima.exam})</th>
      <th>TOTAL<br>(100)</th>
      <th>GRADE</th>
      <th>HIGHEST<br>IN CLASS</th>
      <th>CLASS<br>AVERAGE</th>
      <th>REMARK</th>
    </tr></thead>
    <tbody>
      ${rows || '<tr><td colspan="9">No scores entered yet for this term.</td></tr>'}
    </tbody>
  </table>

  <section class="summary">
    <div><span class="label">TOTAL SCORE</span><span class="value">${formatNumber(summary.total_score)}</span></div>
    <div><span class="label">AVERAGE</span><span class="value">${formatNumber(summary.average)}%</span></div>
    <div><span class="label">${expectedSubjects > 0 ? 'SUBJECTS COMPLETE / EXPECTED' : 'SUBJECTS TAKEN'}</span><span class="value">${expectedSubjects > 0 ? display(completedSubjects, '0') + ' / ' + display(expectedSubjects, '0') : display(summary.subject_count, '0')}</span></div>
  </section>

  <section class="key">
    <span class="key-title">KEY:</span>
    <b>A</b> 70–100 Excellent <span class="sep">&nbsp;·&nbsp;</span> <b>B</b> 60–69 Very Good <span class="sep">&nbsp;·&nbsp;</span> <b>C</b> 50–59 Good <span class="sep">&nbsp;·&nbsp;</span> <b>D</b> 45–49 Fair <span class="sep">&nbsp;·&nbsp;</span> <b>E</b> 40–44 Poor <span class="sep">&nbsp;·&nbsp;</span> <b>F</b> 0–39 Fail
  </section>

  <section class="remarks">
    <div>
      <div class="remark-title">CLASS TEACHER'S REMARK</div>
      <div class="remark-body">${classTeacherRemark}</div>
      <div class="signature">CLASS TEACHER'S SIGNATURE: ___________________________</div>
    </div>
    <div>
      <div class="remark-title">${secondRemarkLabel}</div>
      <div class="remark-body">${secondRemark}</div>
      <div class="signature">${secondSignatureLabel}: ___________________________</div>
    </div>
  </section>

  <footer>
    <span>${escapeHtml(schoolName)}<span style="margin:0 6px">·</span>${escapeHtml(address)}</span>
    <span>© ${display(term.academic_year, '')}</span>
  </footer>
</div>
</div>
</body>
</html>`;
}

/**
 * Pure session-report HTML renderer. Kept separate from Expo print/share
 * modules so the actual PDF document content can be regression-tested in CI.
 */
export function renderSessionReportHtml(
  report: any,
  brand: SchoolBrand | null,
  logoDataUri = '',
): string {
  const student = report?.student ?? {};
  const summary = report?.summary ?? {};
  const attendance = report?.attendance ?? {};
  const terms = Array.isArray(report?.terms) ? report.terms : [];
  const subjects = Array.isArray(report?.subjects) ? report.subjects : [];
  const termsPresent = Number(report?.terms_present ?? 0);
  const complete = report?.is_complete_session === true;
  const assessment = report?.assessment_completeness ?? {};
  const missingTermCount = Number(report?.missing_term_count ?? Math.max(0, 3 - termsPresent));
  const incompleteAssessments = Number(assessment.incomplete_assessments ?? 0);
  const completedAssessments = Number(assessment.completed_assessments ?? 0);
  const expectedAssessments = Number(assessment.expected_assessments ?? 0);
  const sessionStatus = report?.session_status ?? (complete ? 'complete' : 'incomplete_assessments');
  const termHeaders = terms.map((term: any) => {
    const name = String(term?.name ?? '');
    const match = name.match(/^(\d)/);
    return match ? `T${match[1]}` : name;
  });
  const rows = subjects.map((subject: any) => `
    <tr>
      <td>${display(subject?.subject_name)}</td>
      ${terms.map((_term: any, index: number) => {
        const score = subject?.term_scores?.[index];
        return `<td>${display(score?.total)}</td>`;
      }).join('')}
      <td><b>${display(subject?.session_total)}</b></td>
      <td>${display(subject?.session_average)}</td>
      <td>${display(subject?.session_grade)}</td>
    </tr>`).join('');
  const subjectCount = summary?.subject_count ?? 0;
  const expectedSubjectCount = summary?.expected_subject_count ?? subjectCount;
  const noScores = Number(subjectCount) === 0;

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  @page { size: A4; margin: 12mm 10mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #1a1a1a; padding: 10px 16px; }
  .letterhead { text-align: center; margin-bottom: 12px; }
  .letterhead img { width: 72px; height: 72px; object-fit: contain; }
  .school-name { font-size: 19px; font-weight: 800; margin: 6px 0 0; }
  .motto { font-size: 11px; font-style: italic; color: #555; margin: 2px 0; }
  .doc-title { font-size: 12px; font-weight: 700; letter-spacing: 1px; margin-top: 8px; }
  .student-bar { margin: 12px 0; padding: 8px; border: 1px solid #bbb; }
  .student-name { font-size: 15px; font-weight: 700; }
  .student-meta { font-size: 11px; color: #555; margin-top: 3px; }
  .notice { font-size: 11px; color: #8a5a00; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 11px; }
  th, td { border: 1px solid #ddd; padding: 6px 4px; text-align: center; }
  th { background: #eee; font-weight: 700; }
  td:first-child, th:first-child { text-align: left; }
  .summary-row td { border: 0; padding: 4px; }
  .summary-label { color: #666; text-align: left; }
  .summary-value { font-weight: 700; text-align: right; }
  h3 { font-size: 13px; margin: 12px 0 6px; }
  .footer-note { font-size: 10px; color: #888; text-align: center; margin-top: 12px; }
</style></head><body>
  <div class="letterhead">
    ${logoDataUri ? `<img src="${escapeHtml(logoDataUri)}" alt="" />` : ''}
    <div class="school-name">${escapeHtml(brand?.name ?? '')}</div>
    <div class="motto">${escapeHtml(brand?.motto ?? '')}</div>
    <div class="doc-title">SESSION REPORT — ${display(report?.academic_year, '')}</div>
  </div>
  <div class="student-bar">
    <div class="student-name">${display(student.full_name, '')}</div>
    <div class="student-meta">${display(student.class_name, '')} &middot; Adm: ${display(student.admission_number)}</div>
  </div>
  ${!complete ? '<div class="notice">Session in progress. ' + (missingTermCount > 0 ? 'MISSING TERMS — ' + missingTermCount + ' of 3 terms have not been created/recorded. ' : '') + (incompleteAssessments > 0 ? 'INCOMPLETE ASSESSMENTS — ' + completedAssessments + ' of ' + expectedAssessments + ' expected term-subject assessments are complete. ' : '') + (sessionStatus === 'curriculum_unavailable' ? 'ASSESSMENT COMPLETENESS UNKNOWN — No active class curriculum is configured. ' : '') + 'Totals reflect only complete subject-term assessments.' + (noScores ? ' No scores have been entered yet.' : '') + '</div>' : ''}
  <table>
    <tr class="summary-row"><td class="summary-label">Terms Recorded</td><td class="summary-value">${termsPresent} / 3</td></tr>
    <tr class="summary-row"><td class="summary-label">Days Opened (session)</td><td class="summary-value">${display(attendance?.days_opened)}</td></tr>
    <tr class="summary-row"><td class="summary-label">Days Present (session)</td><td class="summary-value">${display(attendance?.days_present)}</td></tr>
    <tr class="summary-row"><td class="summary-label">Subjects with scores</td><td class="summary-value">${display(subjectCount, '0')}</td></tr>
    <tr class="summary-row"><td class="summary-label">Subjects expected</td><td class="summary-value">${display(expectedSubjectCount, '0')}</td></tr>
    <tr class="summary-row"><td class="summary-label">Subjects complete for all terms</td><td class="summary-value">${display(summary?.complete_subject_count ?? 0, '0')}</td></tr>
    <tr class="summary-row"><td class="summary-label">Subjects incomplete for session</td><td class="summary-value">${display(summary?.incomplete_subject_count ?? expectedSubjectCount, '0')}</td></tr>
    <tr class="summary-row"><td class="summary-label">Session Grand Total</td><td class="summary-value">${display(summary?.grand_total)}</td></tr>
    <tr class="summary-row"><td class="summary-label">Session Average</td><td class="summary-value">${summary?.grand_average === null || summary?.grand_average === undefined ? '—' : `${escapeHtml(summary.grand_average)}%`}</td></tr>
  </table>
  <h3>Subject Collation (1st + 2nd + 3rd Term)</h3>
  <table>
    <tr><th>Subject</th>${termHeaders.map((header: string) => `<th>${escapeHtml(header)}</th>`).join('')}<th>Total</th><th>Avg</th><th>Grade</th></tr>
    ${rows || `<tr><td colspan="${3 + termHeaders.length}">No scores recorded for any term in this session yet.</td></tr>`}
  </table>
  <div class="footer-note">Generated via STS School App</div>
</body></html>`;
}
