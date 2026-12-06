/**
 * Shared Print Preview & Save-as-PDF helper.
 * Uses Chromium's printToPDF inside Electron (avoiding Windows UWP
 * "This app doesn't support preview" limitation) and falls back cleanly
 * to browser window.print() when running in a standard web browser.
 */
const waitForPrintPaint = () => new Promise((resolve) => {
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
    setTimeout(resolve, 80);
    return;
  }
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      setTimeout(resolve, 60);
    });
  });
});

export async function previewOrPrint(title = 'Document Preview') {
  await waitForPrintPaint();
  if (typeof window !== 'undefined' && window.electronAPI?.previewPdf) {
    const res = await window.electronAPI.previewPdf(title);
    if (!res?.success) {
      window.print();
    }
    return res;
  }
  window.print();
  return { success: true };
}

export async function exportAsPdf(defaultFilename = 'Shrisaimotor_Document.pdf') {
  await waitForPrintPaint();
  if (typeof window !== 'undefined' && window.electronAPI?.savePdf) {
    return window.electronAPI.savePdf(defaultFilename);
  }
  window.print();
  return { success: true };
}
