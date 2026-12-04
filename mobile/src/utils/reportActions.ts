type PdfBusyAction = 'print' | 'export' | null;
type ReportActionDependencies = {
  canPrintExport: boolean;
  role: string | null | undefined;
  report: any;
  brand: any;
  filenameBase: string;
  setPdfBusy: (value: PdfBusyAction) => void;
  setInfoDialog: (value: { title: string; message: string } | null) => void;
  buildHtml: (report: any, brand: any) => Promise<string>;
  printHtml: (html: string, role: string | null | undefined) => Promise<void>;
  exportHtml: (html: string, filenameBase: string, role: string | null | undefined) => Promise<void>;
};

/** Shared, directly testable handlers for both individual-report screens. */
export function createReportActionHandlers(deps: ReportActionDependencies) {
  const handlePrint = async (): Promise<void> => {
    if (!deps.canPrintExport) return;
    deps.setPdfBusy('print');
    try {
      const html = await deps.buildHtml(deps.report, deps.brand);
      await deps.printHtml(html, deps.role);
    } catch (error: any) {
      deps.setInfoDialog({
        title: 'Could not print report',
        message: error?.message ?? 'Something went wrong. Please try again.',
      });
    } finally {
      deps.setPdfBusy(null);
    }
  };

  const handleExport = async (): Promise<void> => {
    if (!deps.canPrintExport) return;
    deps.setPdfBusy('export');
    try {
      const html = await deps.buildHtml(deps.report, deps.brand);
      await deps.exportHtml(html, deps.filenameBase, deps.role);
    } catch (error: any) {
      deps.setInfoDialog({
        title: 'Could not export report',
        message: error?.message ?? 'Something went wrong. Please try again.',
      });
    } finally {
      deps.setPdfBusy(null);
    }
  };

  return { handlePrint, handleExport };
}
