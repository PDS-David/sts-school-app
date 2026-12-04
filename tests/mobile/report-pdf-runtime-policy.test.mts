import assert from 'node:assert/strict';
import test, { mock } from 'node:test';

const platform = { OS: 'android' };
const calls = {
  printAsync: [] as unknown[],
  printToFileAsync: [] as unknown[],
  isAvailableAsync: 0,
  shareAsync: [] as unknown[],
};
const printAsync = async (...args: unknown[]) => { calls.printAsync.push(args); };
const printToFileAsync = async (...args: unknown[]) => {
  calls.printToFileAsync.push(args);
  return { uri: 'file:///student-report.pdf' };
};
const isAvailableAsync = async () => { calls.isAvailableAsync += 1; return true; };
const shareAsync = async (...args: unknown[]) => { calls.shareAsync.push(args); };

mock.module('react-native', { namedExports: { Platform: platform } });
mock.module('expo-print', { namedExports: { printAsync, printToFileAsync } });
mock.module('expo-sharing', { namedExports: { isAvailableAsync, shareAsync } });
mock.module('expo-asset', {
  namedExports: {
    Asset: {
      fromModule: () => ({ downloadAsync: async () => undefined, localUri: 'file:///logo.png', uri: 'file:///logo.png' }),
    },
  },
});

const { printReportHtml, exportReportHtml } = await import('../../mobile/src/utils/reportPdf.ts');
const deniedRoles = ['finance_admin', 'teacher', 'student'];
const permittedRoles = ['admin', 'parent'];
const deniedMessage = 'Your account is not permitted to print or export reports.';

function resetCalls() {
  calls.printAsync.length = 0;
  calls.printToFileAsync.length = 0;
  calls.isAvailableAsync = 0;
  calls.shareAsync.length = 0;
}

function installBrowserSpy() {
  const opened: Array<{ document: { open: () => void; write: (html: string) => void; close: () => void }; print: () => void }> = [];
  let printCalls = 0;
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    writable: true,
    value: {
      open: () => {
        const win = { document: { open() {}, write(_html: string) {}, close() {} }, print() { printCalls += 1; } };
        opened.push(win);
        return win;
      },
    },
  });
  return {
    opened,
    get printCalls() { return printCalls; },
    restore() {
      if (previous) Object.defineProperty(globalThis, 'window', previous);
      else delete (globalThis as any).window;
    },
  };
}

test('printReportHtml and exportReportHtml deny Finance Admin, Teacher and Student before native side effects', async () => {
  resetCalls();
  platform.OS = 'android';
  for (const role of deniedRoles) {
    await assert.rejects(printReportHtml('<html />', role), { message: deniedMessage }, role);
    await assert.rejects(exportReportHtml('<html />', 'student-report', role), { message: deniedMessage }, role);
  }
  assert.equal(calls.printAsync.length, 0);
  assert.equal(calls.printToFileAsync.length, 0);
  assert.equal(calls.isAvailableAsync, 0);
  assert.equal(calls.shareAsync.length, 0);
});

test('printReportHtml and exportReportHtml deny roles before browser open/print side effects', async () => {
  resetCalls();
  platform.OS = 'web';
  const browser = installBrowserSpy();
  try {
    for (const role of deniedRoles) {
      await assert.rejects(printReportHtml('<html />', role), { message: deniedMessage }, role);
      await assert.rejects(exportReportHtml('<html />', 'student-report', role), { message: deniedMessage }, role);
    }
    assert.equal(browser.opened.length, 0);
    assert.equal(calls.printAsync.length, 0);
    assert.equal(calls.printToFileAsync.length, 0);
    assert.equal(calls.isAvailableAsync, 0);
    assert.equal(calls.shareAsync.length, 0);
  } finally {
    browser.restore();
  }
});

test('Operations Admin and Parent retain native print, PDF creation and sharing', async () => {
  resetCalls();
  platform.OS = 'android';
  for (const role of permittedRoles) {
    await printReportHtml('<html />', role);
    await exportReportHtml('<html />', 'student-report', role);
  }
  assert.equal(calls.printAsync.length, 2);
  assert.equal(calls.printToFileAsync.length, 2);
  assert.equal(calls.isAvailableAsync, 2);
  assert.equal(calls.shareAsync.length, 2);
});

test('Operations Admin and Parent retain browser print/save-as-PDF path', async () => {
  resetCalls();
  platform.OS = 'web';
  const browser = installBrowserSpy();
  try {
    for (const role of permittedRoles) {
      await printReportHtml('<html />', role);
      await exportReportHtml('<html />', 'student-report', role);
    }
    assert.equal(browser.opened.length, 4);
    await new Promise(resolve => setTimeout(resolve, 350));
    assert.equal(browser.printCalls, 4, 'permitted browser paths must actually invoke window.print');
    assert.equal(calls.printAsync.length, 0);
    assert.equal(calls.printToFileAsync.length, 0);
    assert.equal(calls.isAvailableAsync, 0);
    assert.equal(calls.shareAsync.length, 0);
  } finally {
    browser.restore();
  }
});
