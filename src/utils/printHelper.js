/**
 * Shared Print Preview & Save-as-PDF helper.
 * Uses Chromium's printToPDF inside Electron (avoiding Windows UWP
 * "This app doesn't support preview" limitation) and falls back cleanly
 * to browser window.print() when running in a standard web browser.
 */
export async function previewOrPrint(title = 'Document Preview') {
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
  if (typeof window !== 'undefined' && window.electronAPI?.savePdf) {
    return window.electronAPI.savePdf(defaultFilename);
  }
  window.print();
  return { success: true };
}
