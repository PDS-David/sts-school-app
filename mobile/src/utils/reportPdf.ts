import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Asset } from 'expo-asset';
import type { SchoolBrand } from '../schoolBranding';
import { REPORT_FONT_CSS } from './reportFonts';
import { renderSessionReportHtml, renderTermReportHtml } from './reportTemplate';
import { assertCanPrintOrExportReports } from './reportAccess';

// Print and export are role-gated (see ./reportAccess): Operations Admins
// ('admin') and Parents ('parent') only. Finance Admins, teachers and students
// may view reports but never print or export them. printReportHtml and exportReportHtml re-check the
// caller's role themselves, so a screen that forgets to hide its buttons still
// cannot print or export for a disallowed role. Building the HTML for on-screen
// viewing is not gated.

async function logoDataUri(brand: SchoolBrand | null): Promise<string> {
  if (!brand) return '';
  try {
    const asset = Asset.fromModule(brand.reportLogo ?? brand.logo);
    await asset.downloadAsync();
    // Native: localUri is a file:// path the print WebView can load directly.
    // Web: require() already resolves to a static URL, so uri works as-is.
    return asset.localUri ?? asset.uri ?? '';
  } catch {
    return ''; // Missing/undownloadable logo shouldn't block the report — just omit it.
  }
}

/** Report cards must always carry the school logo, name and motto: fall back to the school on the report itself. */
async function resolveBrand(report: any, brand: SchoolBrand | null): Promise<SchoolBrand | null> {
  if (brand) return brand;
  // Loaded lazily: schoolBranding require()s image assets that only the app bundler can resolve.
  const { getSchoolBrand } = await import('../schoolBranding');
  return getSchoolBrand(report?.student?.school_code);
}

// A4 in points, so native print output is A4 rather than the platform default paper size.
const A4_POINTS = { width: 595, height: 842 };

// ── Term report card — mirrors the supplied Nursery/Primary and Secondary sheets.
export async function buildTermReportHtml(report: any, brand: SchoolBrand | null): Promise<string> {
  const resolved = await resolveBrand(report, brand);
  const logo = await logoDataUri(resolved);
  return renderTermReportHtml(report, resolved, logo, REPORT_FONT_CSS);
}

/** Build one printable A4 document containing every student's term report. */
export async function buildClassTermReportHtml(reports: any[], brand: SchoolBrand | null): Promise<string> {
  const resolved = await resolveBrand(reports[0], brand);
  const logo = await logoDataUri(resolved);
  const documents = reports.map(report => renderTermReportHtml(report, resolved, logo, REPORT_FONT_CSS));
  if (!documents.length) throw new Error('There are no student reports to include.');
  const styles = documents[0].match(/<style>([\s\S]*?)<\/style>/i)?.[1] ?? '';
  const pages = documents.map((document, index) => {
    const body = document.match(/<body>([\s\S]*?)<\/body>/i)?.[1] ?? '';
    return `<section class="class-report-page">${body}</section>`;
  }).join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>${styles}
      @page { size: A4 portrait; }
      .class-report-page { page-break-after: always; break-after: page; }
      .class-report-page:last-child { page-break-after: auto; break-after: auto; }
    </style></head><body>${pages}</body></html>`;
}

/** Build the actual consolidated PDF automatically after the class gate is met. */
export async function buildClassTermReportPdf(
  reports: any[],
  brand: SchoolBrand | null,
  role: string | null | undefined,
): Promise<{ html: string; uri: string | null }> {
  assertCanPrintOrExportReports(role);
  const html = await buildClassTermReportHtml(reports, brand);
  if (Platform.OS === 'web') return { html, uri: null };
  const { uri } = await Print.printToFileAsync({ html, base64: false, ...A4_POINTS });
  return { html, uri };
}

/**
 * Teacher report PDFs are generated locally from prepared report snapshots.
 * This is a submission artifact, not a general report export permission.
 */
export async function buildTeacherSubmissionReportPdf(reports: any[]): Promise<{ html: string; uri: string }> {
  if (Platform.OS === 'web') throw new Error('Offline teacher PDF generation is available in the Android/iOS app.');
  const html = await buildClassTermReportHtml(reports, null);
  const { uri } = await Print.printToFileAsync({ html, base64: false, ...A4_POINTS });
  return { html, uri };
}

/** Share/download the PDF file that was generated automatically for the class. */
export async function shareGeneratedReportPdf(
  uri: string,
  filenameBase: string,
  role: string | null | undefined,
): Promise<void> {
  assertCanPrintOrExportReports(role);
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    dialogTitle: `${filenameBase}.pdf`,
    UTI: 'com.adobe.pdf',
  });
}

// ── Session report uses the same pure, regression-tested renderer.
export async function buildSessionReportHtml(report: any, brand: SchoolBrand | null): Promise<string> {
  const logo = await logoDataUri(brand);
  return renderSessionReportHtml(report, brand, logo);
}

// ── Print (opens the OS/browser print dialog directly, no file produced) ────
export async function printReportHtml(html: string, role: string | null | undefined): Promise<void> {
  assertCanPrintOrExportReports(role);
  if (Platform.OS === 'web') {
    // expo-print's printToFileAsync isn't available on web, and printAsync's
    // web support varies by SDK version — the one thing every browser
    // reliably supports is opening a fresh tab with the document and calling
    // window.print() on it, which is exactly the ExportExcelScreen.tsx
    // precedent of branching web onto a plain-web-API path rather than
    // trusting an Expo module's web shim.
    const win = window.open('', '_blank');
    if (!win) throw new Error('Pop-up blocked — allow pop-ups for this site to print.');
    win.document.open();
    win.document.write(html);
    win.document.close();
    // Some browsers fire `onload` before the write above has finished
    // painting; the fallback timer covers those without double-printing on
    // the browsers where onload already fired correctly (repeat
    // window.print() calls on an already-open print dialog are a no-op).
    win.onload = () => win.print();
    setTimeout(() => win.print(), 300);
    return;
  }
  await Print.printAsync({ html });
}

// ── Export (produces an actual file to save/share — Drive, WhatsApp, etc.) ──
export async function exportReportHtml(html: string, filenameBase: string, role: string | null | undefined): Promise<void> {
  assertCanPrintOrExportReports(role);
  if (Platform.OS === 'web') {
    // No native filesystem/share sheet on web — the print dialog's own
    // "Save as PDF" destination is the export path there, same document the
    // user already sees for Print. Route Export to the same flow rather
    // than silently no-op-ing on web.
    return printReportHtml(html, role);
  }
  const { uri } = await Print.printToFileAsync({ html, base64: false, ...A4_POINTS });
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    dialogTitle: `${filenameBase}.pdf`,
    UTI: 'com.adobe.pdf',
  });
}
