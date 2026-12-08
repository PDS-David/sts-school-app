import type { SchoolBrand } from '../schoolBranding';
import { REPORT_FONT_CSS } from './reportFonts';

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

// Class averages print the way the supplied sheets do: up to two decimals, never fewer
// than one (73.5, 61.0, 71.12).
function classAverageLabel(value: unknown): string {
  if (value === undefined || value === null || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  const fixed = number.toFixed(2);
  return fixed.endsWith('0') ? fixed.slice(0, -1) : fixed;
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
export type TermReportRenderOptions = {
  /**
   * Admin on-demand class PDF only. A complete card labels its count
   * "SUBJECTS TAKEN"; incomplete cards keep the INCOMPLETE notice and the
   * complete/expected count. Teacher submission and single reports omit this.
   */
  classPdf?: boolean;
};

export function renderTermReportHtml(
  report: any,
  brand: SchoolBrand | null,
  logoDataUri = '',
  options: TermReportRenderOptions = {},
): string {
  const student = report?.student ?? {};
  const term = report?.term ?? {};
  // A trailing space in the stored term name must not print as "Second Term , 2025/2026".
  const termName = String(term.name ?? '').trim();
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
  // The supplied sheets print the attendance rate as a whole number (116/120 -> 97%).
  const attendanceRateLabel = attendanceRate === null
    ? '—'
    : String(Math.round(attendanceRate));

  const rows = scores.map((score: any) => `
    <tr>
      <td class="subject">${display(score.subject_name)}</td>
      <td>${formatNumber(score.ca1)}</td>
      <td>${formatNumber(score.ca2)}</td>
      <td>${formatNumber(score.exam)}</td>
      <td class="total">${formatNumber(score.total)}</td>
      <td class="${gradeClass(score.grade)}">${display(score.grade)}</td>
      <td>${optionalNumber(score.class_highest)}</td>
      <td>${classAverageLabel(score.class_average)}</td>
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
  ${REPORT_FONT_CSS}
  @page { size: A4 portrait; margin: 8mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { color: #000; font-family: 'Inter', Arial, Helvetica, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .report { width: 100%; border: 2px solid #000; }
  .masthead { display: flex; align-items: center; justify-content: space-between; height: 78px; border-bottom: 2px solid #000; padding: 0 12px 0 12px; }
  .school { display: flex; align-items: center; gap: 14px; min-width: 0; }
  .logo { width: 58px; height: 58px; flex: 0 0 58px; box-sizing: border-box; border: 2px solid #aaa; border-radius: 50%; overflow: hidden; background: center / cover no-repeat; }
  ${logoDataUri ? `.logo { background-image: url('${escapeHtml(logoDataUri)}'); }` : ''}
  .school-copy { min-width: 0; position: relative; top: -1px; }
  .school-name { font-family: 'EB Garamond', Georgia, serif; font-size: 16px; font-weight: 700; line-height: 1.2; color: #000; position: relative; top: -2px; }
  .motto { font-family: 'EB Garamond', Georgia, serif; font-size: 12px; font-style: italic; margin-top: 1px; color: #444; }
  .contact { font-size: 11px; margin-top: 4px; color: #555; position: relative; top: 1px; }
  .contact .sep { margin: 0 2.9px 0 3.2px; }
  .doc-title { position: relative; padding: 6px 0 6px 14px; margin-left: 14px; text-align: right; white-space: nowrap; }
  /* The supplied sheets draw the divider as a 54px #bbb line centred on the masthead, 1px left of the text block's edge (not a full-height border). */
  .doc-title::before { content: ''; position: absolute; left: -1px; top: 50%; height: 54px; margin-top: -27px; width: 1px; background: #bbb; }
  .doc-title .eyebrow { display: block; font-size: 10px; letter-spacing: 1.2px; color: #666; position: relative; top: -1px; }
  .doc-title strong { display: block; font-family: 'EB Garamond', Georgia, serif; font-size: 19px; font-weight: 700; line-height: 1.1; margin-top: 5px; position: relative; top: -1px; }
  .doc-title small { display: block; font-size: 12px; color: #555; margin-top: -1px; position: relative; top: 1px; }
  .student-info { display: grid; grid-template-columns: repeat(4, 1fr); height: 40px; border-bottom: 1px solid #000; }
  .student-info > div { min-width: 0; padding: 6px 8px 0; border-right: 1px solid #ccc; }
  .student-info > div:last-child { border-right: 0; }
  .label { display: block; font-size: 9px; letter-spacing: .6px; font-weight: 700; color: #555; text-transform: uppercase; }
  .student-info .label, .attendance .label { position: relative; top: -1px; }
  .value { display: block; font-size: 13px; font-weight: 700; margin-top: 1px; overflow-wrap: anywhere; }
  .assessment-notice { margin: 5px 0; padding: 6px 8px; border: 1px solid #9a6b13; background: #fff7e5; color: #714900; font-size: 9px; font-weight: 700; }
  .attendance { display: grid; grid-template-columns: minmax(0, 183.52fr) minmax(0, 182.56fr) minmax(0, 182.56fr) minmax(0, 181.6fr); height: 43px; background: #f4f4f4; }
  .attendance > div { text-align: center; padding: 6px 3px 0; border-right: 1px solid #ccc; }
  .attendance > div:last-child { border-right: 0; }
  .attendance .label { font-size: 9px; letter-spacing: .56px; }
  .attendance .value { font-size: 17px; font-weight: 700; line-height: 1.1; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; margin: 0; }
  th { height: 33px; background: #000; color: #fff; font-size: 10px; font-weight: 700; line-height: 1.15; letter-spacing: 0.4px; padding: 2px 2px 0; border: 0; border-right: 1px solid #555; }
  th:last-child { border-right: 0; padding-right: 3px; }
  td { height: 25px; font-size: 10px; line-height: 1; text-align: center; padding: 0 2px; border-bottom: 1px solid #ddd; border-right: 1px solid #ddd; overflow-wrap: anywhere; }
  td:last-child { border-right: 0; padding-right: 3px; }
  td:nth-child(8) { padding-right: 3px; }
  /* The header band is 33px (1px taller than before); the first body row gives that pixel back so every row below keeps its position. */
  tbody tr:first-child td { height: 24px; }
  tbody tr:nth-child(even) { background: #f8f8f8; }
  th:nth-child(1), td:nth-child(1) { width: 25.93%; text-align: left; padding-left: 5px; font-weight: 600; }
  th:nth-child(2), td:nth-child(2) { width: 6.58%; }
  th:nth-child(3), td:nth-child(3) { width: 6.86%; }
  th:nth-child(4), td:nth-child(4) { width: 8.37%; }
  th:nth-child(5), td:nth-child(5) { width: 8.78%; }
  th:nth-child(6), td:nth-child(6) { width: 9.19%; }
  th:nth-child(7), td:nth-child(7) { width: 11.66%; }
  th:nth-child(8), td:nth-child(8) { width: 11.93%; }
  th:nth-child(9), td:nth-child(9) { width: 10.70%; }
  /* The supplied primary and secondary sheets share these column widths (verified from both PDFs), so there are no primary-only overrides. */
  .total { font-weight: 700; }
  td.remark { font-size: 11px; font-style: italic; color: #444; position: relative; top: 1px; }
  .grade-a, .grade-b, .grade-c, .grade-other { font-size: 13px; font-weight: 700; position: relative; top: 1px; }
  .summary { display: grid; grid-template-columns: minmax(0, 244.37fr) minmax(0, 242.45fr) minmax(0, 243.42fr); height: 46px; background: #efefef; border-top: 1px solid #000; border-bottom: 1px solid #000; }
  .summary > div { text-align: center; padding: 5px 3px 0; border-right: 1px solid #bbb; }
  .summary > div:last-child { border-right: 0; }
  .summary .label { font-size: 9px; letter-spacing: .5px; }
  .summary .value { font-size: 18px; font-weight: 700; line-height: 1.1; margin-top: 3px; }
  .key { display: flex; align-items: center; gap: 14.6px; height: 26px; padding: 0 8px; font-size: 11px; color: #000; white-space: nowrap; }
  .key .key-label { font-size: 9px; font-weight: 700; letter-spacing: .6px; color: #555; margin-right: -.49px; }
  .key b { font-weight: 700; color: #000; margin-right: -0.67px; }
  .key .dot { color: #555; font-size: 16px; }
  /* The remarks block is 89px tall in the supplied sheets: the signature rule and the black footer sit 2px lower than they did at 87px. */
  .remarks { position: relative; display: grid; grid-template-columns: 1fr 1fr; height: 89px; border-top: 2px solid #000; }
  /* The supplied sheets draw a 1px #ccc line over a 1px #000 line under the key (2px in total). */
  .remarks::before { content: ''; position: absolute; top: -2px; left: 0; right: 0; height: 1px; background: #ccc; }
  .remarks > div { display: flex; flex-direction: column; padding: 8px 10px 0; }
  .remarks > div:first-child { border-right: 1px solid #ccc; }
  .remark-title { font-size: 9px; letter-spacing: .75px; font-weight: 700; color: #555; }
  .remark-body { min-height: 32px; padding-top: 6px; font-family: 'EB Garamond', Georgia, serif; font-size: 14px; }
  .no-remark { color: #888; font-style: italic; font-size: 12px; position: relative; top: -2px; }
  .signature { margin-top: auto; height: 27px; border-top: 1px solid #ccc; padding-top: 7px; font-size: 9px; letter-spacing: .54px; color: #555; }
  footer { display: flex; justify-content: space-between; align-items: center; background: #000; color: #ccc; padding: 1px 16px 0; height: 28px; font-size: 11px; }
  footer .sep { margin: 0 3.07px; }
</style>
</head>
<body>
<div class="report">
  <header class="masthead">
    <div class="school">
      ${logoDataUri ? '<div class="logo"></div>' : ''}
      <div class="school-copy">
        <div class="school-name">${escapeHtml(schoolName)}</div>
        <div class="motto">${escapeHtml(brand?.motto ?? '')}</div>
        <div class="contact">${escapeHtml(address)}${address && phone ? ' <span class="sep">|</span> ' : ''}${escapeHtml(phone)}</div>
      </div>
    </div>
    <div class="doc-title">
      <span class="eyebrow">ACADEMIC REPORT</span>
      <strong>${display(termName, '')}</strong>
      <small>${display(term.academic_year, '')}</small>
    </div>
  </header>

  <section class="student-info">
    <div><span class="label">STUDENT NAME</span><span class="value">${display(student.full_name, '')}</span></div>
    <div><span class="label">ADMISSION NO.</span><span class="value">${display(student.admission_number)}</span></div>
    <div><span class="label">CLASS</span><span class="value">${escapeHtml(reportClassLabel(student.class_name))}</span></div>
    <div><span class="label">TERM / SESSION</span><span class="value">${display(termName, '')}, ${display(term.academic_year, '')}</span></div>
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

  <table class="subjects${isPrimary ? ' primary' : ''}">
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
    <div>${options.classPdf && assessmentStatus === 'complete'
      ? '<span class="label">SUBJECTS TAKEN</span><span class="value">' + display(expectedSubjects > 0 ? completedSubjects : summary.subject_count, '0') + '</span>'
      : '<span class="label">' + (expectedSubjects > 0 ? 'SUBJECTS COMPLETE / EXPECTED' : 'SUBJECTS TAKEN') + '</span><span class="value">' + (expectedSubjects > 0 ? display(completedSubjects, '0') + ' / ' + display(expectedSubjects, '0') : display(summary.subject_count, '0')) + '</span>'}</div>
  </section>

  <section class="key">
    <span class="key-label">KEY:</span>
    <span><b>A</b> 70–100 Excellent</span><span class="dot">·</span>
    <span><b>B</b> 60–69 Very Good</span><span class="dot">·</span>
    <span><b>C</b> 50–59 Good</span><span class="dot">·</span>
    <span><b>D</b> 45–49 Fair</span><span class="dot">·</span>
    <span><b>E</b> 40–44 Poor</span><span class="dot">·</span>
    <span><b>F</b> 0–39 Fail</span>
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
    <span>${escapeHtml(schoolName)} <span class="sep">·</span> ${escapeHtml(address)}</span>
    <span>© ${display(term.academic_year, '')}</span>
  </footer>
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
