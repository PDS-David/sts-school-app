import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import {
  REPORT_PRINT_EXPORT_DENIED_MESSAGE,
  assertCanPrintOrExportReports,
  canPrintOrExportReports,
} from '../../mobile/src/utils/reportAccess.ts';
import { createReportActionHandlers } from '../../mobile/src/utils/reportActions.ts';

const read = (path: string) => readFileSync(path, 'utf8');

test('policy: Operations Admin and Parent may print and export', () => {
  for (const role of ['admin', 'parent']) {
    assert.equal(canPrintOrExportReports(role), true, role);
    assert.doesNotThrow(() => assertCanPrintOrExportReports(role), role);
  }
});

test('policy: Finance Admin, teachers and students may NOT print or export', () => {
  for (const role of ['finance_admin', 'teacher', 'student']) {
    assert.equal(canPrintOrExportReports(role), false, role);
    assert.throws(() => assertCanPrintOrExportReports(role), { message: REPORT_PRINT_EXPORT_DENIED_MESSAGE }, role);
  }
});

test('policy: unknown, missing, empty or differently-cased roles are denied', () => {
  for (const role of [undefined, null, '', 'Teacher', 'ADMIN', 'superadmin', 'class_teacher']) {
    assert.equal(canPrintOrExportReports(role as string | null | undefined), false, String(role));
    assert.throws(() => assertCanPrintOrExportReports(role as string | null | undefined), String(role));
  }
});

for (const [file, builder] of [
  ['mobile/src/screens/MyResultsScreen.tsx', 'buildTermReportHtml'],
  ['mobile/src/screens/SessionReportScreen.tsx', 'buildSessionReportHtml'],
] as const) {
  test(`${file}: screen uses shared policy and injected report action handlers`, () => {
    const src = read(file);
    assert.match(src, /import \{ canPrintOrExportReports \} from '\.\.\/utils\/reportAccess'/);
    assert.match(src, /import \{ createReportActionHandlers \} from '\.\.\/utils\/reportActions'/);
    assert.match(src, /const canPrintExport = canPrintOrExportReports\(user\?\.role\);/);
    assert.match(src, /createReportActionHandlers\(\{/);
    assert.ok(src.includes(builder));
    assert.match(src, /\{canPrintExport && \(/);
    assert.ok(src.includes("label={pdfBusy === 'print' ? 'Opening…' : 'Print'}"));
    assert.ok(src.includes("label={pdfBusy === 'export' ? 'Exporting…' : 'Export PDF'}"));
  });
}

for (const screen of ['MyResultsScreen', 'SessionReportScreen']) {
  for (const role of ['finance_admin', 'teacher', 'student']) {
    for (const action of ['handlePrint', 'handleExport'] as const) {
      test(`${screen}: ${action} performs no work for denied role ${role}`, async () => {
        const calls: string[] = [];
        const handlers = createReportActionHandlers({
          canPrintExport: canPrintOrExportReports(role),
          role,
          report: { id: 'report' },
          brand: null,
          filenameBase: 'student-report',
          setPdfBusy: value => calls.push(`busy:${value}`),
          setInfoDialog: () => calls.push('dialog'),
          buildHtml: async () => { calls.push('buildHtml'); return '<html />'; },
          printHtml: async () => { calls.push('printHtml'); },
          exportHtml: async () => { calls.push('exportHtml'); },
        });
        await handlers[action]();
        assert.deepEqual(calls, [], 'denied handler must stop before state, HTML or print/export side effects');
      });
    }
  }
}

for (const screen of ['MyResultsScreen', 'SessionReportScreen']) {
  for (const role of ['admin', 'parent']) {
    test(`${screen}: permitted actions still build and dispatch for ${role}`, async () => {
      const calls: string[] = [];
      const handlers = createReportActionHandlers({
        canPrintExport: canPrintOrExportReports(role),
        role,
        report: { id: 'report' },
        brand: null,
        filenameBase: 'student-report',
        setPdfBusy: value => calls.push(`busy:${value}`),
        setInfoDialog: () => calls.push('dialog'),
        buildHtml: async () => { calls.push('buildHtml'); return '<html />'; },
        printHtml: async (_html, actualRole) => { calls.push(`printHtml:${actualRole}`); },
        exportHtml: async (_html, _filename, actualRole) => { calls.push(`exportHtml:${actualRole}`); },
      });
      await handlers.handlePrint();
      await handlers.handleExport();
      assert.deepEqual(calls, [
        'busy:print', 'buildHtml', `printHtml:${role}`, 'busy:null',
        'busy:export', 'buildHtml', `exportHtml:${role}`, 'busy:null',
      ]);
    });
  }
}

const sourceExtensions = /\.(?:tsx?|jsx?)$/;
const directSideEffect = /\b(?:printReportHtml|exportReportHtml|printToFileAsync|printAsync|shareAsync|expo-print|expo-sharing|expo-file-system|window\.print|window\.open|URL\.createObjectURL|createObjectURL|FileSystem\.(?:downloadAsync|copyAsync|moveAsync|writeAsStringAsync|readAsStringAsync))\b/;
const approvedUnrelatedExports = new Set([
  'mobile/src/screens/ExportExcelScreen.tsx',
  'mobile/src/screens/MaterialsScreen.tsx',
  'mobile/src/utils/materialDownload.ts',
]);

function collectSourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const fullPath = `${directory}/${entry.name}`;
    if (entry.isDirectory()) return collectSourceFiles(fullPath);
    return entry.isFile() && sourceExtensions.test(entry.name) ? [fullPath] : [];
  });
}

test('recursive mobile source scan: direct print/PDF/share/download APIs are allowlisted', () => {
  const files = collectSourceFiles('mobile/src');
  const directUseFiles = files.filter(path => directSideEffect.test(read(path)));
  // These screens are the only approved callers of the guarded report PDF helpers;
  // their role gates and injected handler behavior are asserted above.
  const approvedReportCallers = new Set([
    'mobile/src/screens/MyResultsScreen.tsx',
    'mobile/src/screens/SessionReportScreen.tsx',
    'mobile/src/screens/AdminExtraScreens.tsx',
    'mobile/src/screens/admin/ClassTermResultsScreen.tsx',
  ]);
  // Submission PDFs are a narrowly-scoped exception: teachers may create a local
  // submission artifact and admins may download an uploaded artifact. They do not
  // expose the general print/export actions denied by reportAccess.ts.
  const approvedReportSubmissionCallers = new Set([
    'mobile/src/screens/teacher/TeacherReportSubmissionScreen.tsx',
    'mobile/src/screens/admin/ReportSubmissionInboxScreen.tsx',
  ]);
  const approved = new Set(['mobile/src/utils/reportPdf.ts', ...approvedUnrelatedExports, ...approvedReportCallers, ...approvedReportSubmissionCallers]);
  const unexpected = directUseFiles.filter(path => !approved.has(path));
  assert.deepEqual(unexpected, [], 'new print/export/share entry points require explicit policy review');

  for (const path of approvedUnrelatedExports) {
    assert.ok(files.includes(path), `expected unrelated export/material path exists: ${path}`);
  }
  const teacherSubmission = read('mobile/src/screens/teacher/TeacherReportSubmissionScreen.tsx');
  const adminSubmissionInbox = read('mobile/src/screens/admin/ReportSubmissionInboxScreen.tsx');
  assert.match(teacherSubmission, /buildTeacherSubmissionReportPdf/);
  assert.doesNotMatch(teacherSubmission, /buildClassTermReportPdf|shareGeneratedReportPdf|exportReportHtml|printReportHtml/);
  assert.match(adminSubmissionInbox, /report-submissions/);
  assert.match(adminSubmissionInbox, /Sharing\.shareAsync/);

  const reportPdf = read('mobile/src/utils/reportPdf.ts');
  assert.match(reportPdf, /assertCanPrintOrExportReports\(role\)/);
  assert.ok(reportPdf.indexOf('assertCanPrintOrExportReports(role)') < reportPdf.indexOf('window.open'));
  assert.ok(reportPdf.indexOf('assertCanPrintOrExportReports(role)') < reportPdf.indexOf('Print.printAsync'));
  const classPdfBuilder = reportPdf.slice(
    reportPdf.indexOf('export async function buildClassTermReportPdf'),
    reportPdf.indexOf('export async function shareGeneratedReportPdf'),
  );
  assert.ok(classPdfBuilder.indexOf('assertCanPrintOrExportReports(role)') < classPdfBuilder.indexOf('Print.printToFileAsync'));
  const classPdfShare = reportPdf.slice(reportPdf.indexOf('export async function shareGeneratedReportPdf'));
  assert.ok(classPdfShare.indexOf('assertCanPrintOrExportReports(role)') < classPdfShare.indexOf('Sharing.shareAsync'));
  const exportFunction = reportPdf.slice(reportPdf.indexOf('export async function exportReportHtml'));
  assert.ok(exportFunction.indexOf('assertCanPrintOrExportReports(role)') < exportFunction.indexOf('Print.printToFileAsync'));
  assert.ok(exportFunction.indexOf('assertCanPrintOrExportReports(role)') < exportFunction.indexOf('Sharing.shareAsync'));
});

test('ClassSummaryScreen is admin-only and uses role-guarded class PDF helpers', () => {
  const screen = read('mobile/src/screens/AdminExtraScreens.tsx');
  const adminTabs = read('mobile/src/navigation/AdminTabs.tsx');
  const financeTabs = read('mobile/src/navigation/FinanceAdminTabs.tsx');
  assert.match(screen, /buildClassTermReportPdf/);
  assert.ok(screen.includes("printReportHtml(classPdfHtml, 'admin')"));
  assert.ok(screen.includes("exportReportHtml(classPdfHtml, base, 'admin')"));
  assert.match(adminTabs, /ClassSummaryScreen/);
  assert.doesNotMatch(financeTabs, /ClassSummaryScreen|ClassSummary/);
});

test('Finance Admin cannot navigate to report screens; other report viewers retain view routes', () => {
  const financeTabs = read('mobile/src/navigation/FinanceAdminTabs.tsx');
  assert.ok(!financeTabs.includes('MyResultsScreen'));
  assert.ok(!financeTabs.includes('SessionReportScreen'));
  assert.ok(!/name="(MyResults|SessionReport)"/.test(financeTabs));

  for (const path of ['mobile/src/navigation/AdminTabs.tsx', 'mobile/src/navigation/ParentTabs.tsx', 'mobile/src/navigation/TeacherTabs.tsx']) {
    const src = read(path);
    assert.match(src, /name="MyResults" component=\{MyResultsScreen\}/);
    assert.match(src, /name="SessionReport" component=\{SessionReportScreen\}/);
  }
});
