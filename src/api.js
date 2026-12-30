const API_BASE =
  typeof window !== 'undefined' &&
  window.location.protocol.startsWith('http') &&
  window.location.port !== '5173'
    ? `${window.location.origin}/api`
    : 'http://localhost:4321/api';

export async function getNetworkInfoApi() {
  const res = await fetch(`${API_BASE}/network-info`);
  if (!res.ok) throw new Error('Failed to load network info');
  return res.json();
}

export async function fetchBrands() {
  const res = await fetch(`${API_BASE}/brands`);
  if (!res.ok) throw new Error('Failed to load brands');
  return res.json();
}

export async function addBrandApi(brand, category = '') {
  const res = await fetch(`${API_BASE}/brands`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ brand, category })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to add brand');
  }
  return res.json();
}

export async function updateItemBrandApi(partCode, brand) {
  const res = await fetch(`${API_BASE}/item-brand`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ partCode, brand })
  });
  if (!res.ok) throw new Error('Failed to update brand');
  return res.json();
}

export async function bulkUpdateBrandsApi(partCodes, brand) {
  const res = await fetch(`${API_BASE}/bulk-brand`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ partCodes, brand })
  });
  if (!res.ok) throw new Error('Failed to bulk update brands');
  return res.json();
}

export async function renameBrandApi(oldBrand, newBrand) {
  const res = await fetch(`${API_BASE}/rename-brand`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ oldBrand, newBrand })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to rename brand');
  }
  return res.json();
}

export async function updateBrandRuleApi(brand, mode, profitPercent) {
  const res = await fetch(`${API_BASE}/brand-rule`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ brand, mode, profitPercent })
  });
  if (!res.ok) throw new Error('Failed to update brand rule');
  return res.json();
}

export async function updateBranchDetailsApi(details) {
  const res = await fetch(`${API_BASE}/branch-details`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(details)
  });
  if (!res.ok) throw new Error('Failed to update branch details');
  return res.json();
}

export async function fetchDemoFiles() {
  const res = await fetch(`${API_BASE}/demo-files`);
  if (!res.ok) throw new Error('Failed to load demo files');
  return res.json();
}

export async function loadDemoFile(filename, customMapping = null) {
  const res = await fetch(`${API_BASE}/load-demo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename, customMapping })
  });
  if (!res.ok) throw new Error('Failed to load demo file');
  return res.json();
}

export function getDownloadDemoUrl(filename) {
  return `${API_BASE}/download-demo?filename=${encodeURIComponent(filename)}`;
}

// ==========================================
// AutoStation OS APIs: Billing, Battery, Service
// ==========================================

// Invoices & Billing
export async function fetchInvoicesApi() {
  const res = await fetch(`${API_BASE}/invoices`);
  if (!res.ok) throw new Error('Failed to load invoices');
  return res.json();
}

export async function createInvoiceApi(invoiceData) {
  const res = await fetch(`${API_BASE}/invoices`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(invoiceData)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to create invoice');
  }
  return res.json();
}

export async function updateInvoiceApi(invoiceNumber, invoiceData) {
  const res = await fetch(`${API_BASE}/invoices`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ targetInvoiceNumber: invoiceNumber, ...invoiceData })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to update invoice');
  }
  return res.json();
}

export async function deleteInvoiceApi(invoiceNumber) {
  const res = await fetch(`${API_BASE}/invoice`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ invoiceNumber })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to delete invoice');
  }
  return res.json();
}

export async function convertEstimateToBillApi(invoiceNumber) {
  const res = await fetch(`${API_BASE}/convert-estimate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ invoiceNumber })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to convert estimate to bill');
  }
  return res.json();
}

export async function convertChalanToBillApi(saleId) {
  const res = await fetch(`${API_BASE}/convert-chalan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ saleId })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to convert chalan to bill');
  }
  return res.json();
}

export async function importInvoicesApi(payload) {
  const res = await fetch(`${API_BASE}/invoices/import`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to import bills/estimates');
  }
  return res.json();
}

// Saved Quotations List
export async function fetchQuotationsApi() {
  const res = await fetch(`${API_BASE}/quotations`);
  if (!res.ok) throw new Error('Failed to load saved quotations');
  return res.json();
}

export async function saveQuotationApi(quoteData) {
  const res = await fetch(`${API_BASE}/quotations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(quoteData)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to save quotation');
  }
  return res.json();
}

export async function deleteQuotationApi(quoteNumber) {
  const res = await fetch(`${API_BASE}/quotations`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ quoteNumber })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to delete quotation');
  }
  return res.json();
}

// Battery Sales & Warranty
export async function fetchBatterySalesApi() {
  const res = await fetch(`${API_BASE}/battery-sales`);
  if (!res.ok) throw new Error('Failed to load battery records');
  return res.json();
}

export async function recordBatterySaleApi(saleData) {
  const res = await fetch(`${API_BASE}/battery-sales`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(saleData)
  });
  if (!res.ok) throw new Error('Failed to record battery sale');
  return res.json();
}

export async function importBatteryChalansApi(payload) {
  const res = await fetch(`${API_BASE}/battery-sales/import`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to import battery chalans');
  }
  return res.json();
}

export async function claimBatteryWarrantyApi(saleId, claimNotes, unitId) {
  const res = await fetch(`${API_BASE}/battery-claim`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ saleId, claimNotes, unitId })
  });
  if (!res.ok) throw new Error('Failed to submit warranty claim');
  return res.json();
}

export async function removeBatteryClaimApi(payload) {
  const res = await fetch(`${API_BASE}/battery-claim/remove`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error('Failed to remove battery claim');
  return res.json();
}

export async function updateBatterySaleApi(saleId, updates) {
  const res = await fetch(`${API_BASE}/battery-sales-update`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ saleId, updates })
  });
  if (!res.ok) throw new Error('Failed to update battery chalan');
  return res.json();
}

export async function deleteBatterySaleApi(saleId) {
  const res = await fetch(`${API_BASE}/battery-sale`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ saleId })
  });
  if (!res.ok) throw new Error('Failed to delete battery chalan');
  return res.json();
}

export async function exportBatteryExcelApi(fields, records) {
  const res = await fetch(`${API_BASE}/battery-export-excel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields, records })
  });
  if (!res.ok) throw new Error('Failed to export battery chalans');
  return res.blob();
}

export async function fetchExideClaimSheetsApi() {
  const res = await fetch(`${API_BASE}/exide-claim-sheets`);
  if (!res.ok) throw new Error('Failed to load Exide claim sheets');
  return res.json();
}

export async function saveExideClaimSheetApi(sheetData) {
  const res = await fetch(`${API_BASE}/exide-claim-sheets`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(sheetData)
  });
  if (!res.ok) throw new Error('Failed to save Exide claim sheet');
  return res.json();
}

export async function deleteExideClaimSheetApi(sheetId) {
  const res = await fetch(`${API_BASE}/exide-claim-sheets`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sheetId })
  });
  if (!res.ok) throw new Error('Failed to delete Exide claim sheet');
  return res.json();
}

// Service & Job Cards
export async function fetchJobCardsApi() {
  const res = await fetch(`${API_BASE}/job-cards`);
  if (!res.ok) throw new Error('Failed to load job cards');
  return res.json();
}

export async function createJobCardApi(jobData) {
  const res = await fetch(`${API_BASE}/job-cards`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(jobData)
  });
  if (!res.ok) throw new Error('Failed to create job card');
  return res.json();
}

export async function updateJobCardApi(jobNumber, updates) {
  const res = await fetch(`${API_BASE}/job-card-update`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobNumber, updates })
  });
  if (!res.ok) throw new Error('Failed to update job card');
  return res.json();
}


export async function fetchCatalogData() {
  const res = await fetch(`${API_BASE}/data`);
  if (!res.ok) throw new Error('Failed to load catalog data');
  return res.json();
}

export async function parsePdfPreview(fileOrPath, customMapping = null) {
  let res;
  if (typeof fileOrPath === 'string') {
    res = await fetch(`${API_BASE}/parse-pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filePath: fileOrPath, customMapping })
    });
  } else {
    // Convert browser File / Blob / ArrayBuffer to base64 JSON so filename & customMapping pass cleanly
    const arrayBuffer = typeof fileOrPath.arrayBuffer === 'function'
      ? await fileOrPath.arrayBuffer()
      : fileOrPath;
    const bytes = new Uint8Array(arrayBuffer);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    const fileBase64 = btoa(binary);
    res = await fetch(`${API_BASE}/parse-pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileBase64,
        filename: fileOrPath.name || 'uploaded-file',
        customMapping
      })
    });
  }
  if (!res.ok) throw new Error('Failed to parse file');
  return res.json();
}

export async function parsePastedTableApi(pastedText, customMapping = null) {
  const res = await fetch(`${API_BASE}/parse-pdf`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pastedText, customMapping })
  });
  if (!res.ok) throw new Error('Failed to parse pasted table');
  return res.json();
}

export async function compareUploadApi(items, brand = null, syncFields = null, ndpIncludesGst = undefined) {
  const res = await fetch(`${API_BASE}/compare-upload`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items, brand, syncFields, ndpIncludesGst })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to compare upload');
  }
  return res.json();
}

export async function updateItemDetailsApi(partCode, updates) {
  const res = await fetch(`${API_BASE}/update-item-details`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ partCode, updates })
  });
  if (!res.ok) throw new Error('Failed to update product details');
  return res.json();
}

export async function addProductManualApi(productData) {
  const res = await fetch(`${API_BASE}/add-product`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(productData)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to add product');
  }
  return res.json();
}

export async function deleteProductApi(partCode) {
  const res = await fetch(`${API_BASE}/delete-product`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ partCode })
  });
  if (!res.ok) throw new Error('Failed to delete product');
  return res.json();
}

export async function deleteProductsBulkApi(partCodes = [], clearAll = false) {
  const res = await fetch(`${API_BASE}/delete-products-bulk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ partCodes, clearAll })
  });
  if (!res.ok) throw new Error('Failed to delete selected products');
  return res.json();
}

export async function deleteBrandApi(brand, action = 'REASSIGN', targetBrand = 'MG India') {
  const res = await fetch(`${API_BASE}/delete-brand`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ brand, action, targetBrand })
  });
  if (!res.ok) throw new Error('Failed to delete brand');
  return res.json();
}

export async function applyBracketToRegularApi(partCodes, brand, override, saveBrandRule = false) {
  const res = await fetch(`${API_BASE}/apply-bracket-to-regular`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ partCodes, brand, override, saveBrandRule })
  });
  if (!res.ok) throw new Error('Failed to apply bracket to regular list');
  return res.json();
}

export async function fetchPreviousListsApi() {
  const res = await fetch(`${API_BASE}/previous-lists`);
  if (!res.ok) throw new Error('Failed to load previous uploaded lists');
  return res.json();
}

export async function comparePreviousListsApi(listIdA, listIdB) {
  const res = await fetch(`${API_BASE}/previous-lists/compare`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ listIdA, listIdB })
  });
  if (!res.ok) throw new Error('Failed to compare uploaded lists');
  return res.json();
}

export async function deletePreviousListApi(listId) {
  const res = await fetch(`${API_BASE}/previous-lists`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ listId })
  });
  if (!res.ok) throw new Error('Failed to delete saved list');
  return res.json();
}

export async function compareBackupsApi(filenameA, filenameB = null) {
  const res = await fetch(`${API_BASE}/compare-backups`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filenameA, filenameB })
  });
  if (!res.ok) throw new Error('Failed to compare backups');
  return res.json();
}

export async function ingestPdfData(parsedResult, customSettings, options = {}) {
  const res = await fetch(`${API_BASE}/ingest-pdf`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ parsedResult, customSettings, options })
  });
  if (!res.ok) throw new Error('Failed to save price list');
  return res.json();
}

export async function updateGlobalSettings(newSettings) {
  const res = await fetch(`${API_BASE}/settings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(newSettings)
  });
  if (!res.ok) throw new Error('Failed to update pricing settings');
  return res.json();
}

export async function updateItemOverride(partCode, override) {
  const res = await fetch(`${API_BASE}/override-item`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ partCode, override })
  });
  if (!res.ok) throw new Error('Failed to update product price override');
  return res.json();
}

export async function bulkUpdateOverrides(partCodes, override) {
  const res = await fetch(`${API_BASE}/bulk-override`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ partCodes, override })
  });
  if (!res.ok) throw new Error('Failed to update bulk pricing');
  return res.json();
}

export async function bulkUpdateItemsApi(partCodes, updates) {
  const res = await fetch(`${API_BASE}/bulk-update-items`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ partCodes, updates })
  });
  if (!res.ok) throw new Error('Failed to bulk update selected items');
  return res.json();
}

export async function deleteHistoryRecordApi(importId) {
  const res = await fetch(`${API_BASE}/history-record`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ importId })
  });
  if (!res.ok) throw new Error('Failed to delete upload history record');
  return res.json();
}

export async function updateHistoryRecordApi(importId, updates) {
  const res = await fetch(`${API_BASE}/history-record/update`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ importId, ...updates })
  });
  if (!res.ok) throw new Error('Failed to update upload history record');
  return res.json();
}

export async function trimHistoryRecordsApi(keepPerBrand = 2, brand = null) {
  const res = await fetch(`${API_BASE}/history-record/trim`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ keepPerBrand, brand })
  });
  if (!res.ok) throw new Error('Failed to clean old upload history');
  return res.json();
}

export async function pruneBackupsApi(keepCount = 3) {
  const res = await fetch(`${API_BASE}/backups/prune`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ keepCount })
  });
  if (!res.ok) throw new Error('Failed to clean old snapshot backups');
  return res.json();
}

export async function deleteBackupFileApi(filename) {
  const res = await fetch(`${API_BASE}/backup`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename })
  });
  if (!res.ok) throw new Error('Failed to delete backup snapshot');
  return res.json();
}

export async function fetchBackups() {
  const res = await fetch(`${API_BASE}/backups`);
  if (!res.ok) throw new Error('Failed to load backups');
  return res.json();
}

export async function restoreBackup(filename) {
  const res = await fetch(`${API_BASE}/restore-backup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename })
  });
  if (!res.ok) throw new Error('Failed to restore backup');
  return res.json();
}

export async function triggerExcelExport(filePath = '') {
  const qs = filePath ? `?filePath=${encodeURIComponent(filePath)}` : '';
  const res = await fetch(`${API_BASE}/export-excel${qs}`);
  if (!res.ok) throw new Error('Failed to export Excel');
  return res.json();
}

export function getExcelDownloadUrl() {
  return `${API_BASE}/export-excel?download=true`;
}

export async function toggleRegularlySoldApi(partCode, isRegularlySold) {
  const res = await fetch(`${API_BASE}/toggle-regular`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ partCode, isRegularlySold })
  });
  if (!res.ok) throw new Error('Failed to toggle regularly sold status');
  return res.json();
}

export async function bulkSetRegularlySoldApi(partCodes, isRegularlySold) {
  const res = await fetch(`${API_BASE}/bulk-regular`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ partCodes, isRegularlySold })
  });
  if (!res.ok) throw new Error('Failed to update regularly sold items');
  return res.json();
}

export async function bulkSetRegularlySoldPricingApi(override) {
  const res = await fetch(`${API_BASE}/bulk-regular-pricing`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ override })
  });
  if (!res.ok) throw new Error('Failed to set regularly sold pricing');
  return res.json();
}

export async function verifyPinApi(role, pin) {
  const res = await fetch(`${API_BASE}/verify-pin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role, pin })
  });
  if (!res.ok) throw new Error('Failed to verify PIN');
  return res.json();
}

export async function updateAuthPinsApi(currentOwnerPin, newOwnerPin, newWorkerPin) {
  const res = await fetch(`${API_BASE}/update-auth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentOwnerPin, newOwnerPin, newWorkerPin })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to update PIN settings');
  }
  return res.json();
}

export async function recordPartSupersessionApi(oldPartCode, newPartCode, reason) {
  const res = await fetch(`${API_BASE}/part-supersession`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ oldPartCode, newPartCode, reason })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to record part supersession');
  }
  return res.json();
}

export async function fetchPartSupersessionsApi() {
  const res = await fetch(`${API_BASE}/part-supersessions`);
  if (!res.ok) throw new Error('Failed to load part revisions');
  return res.json();
}

export async function deletePartSupersessionApi(oldPartCode) {
  const res = await fetch(`${API_BASE}/part-supersession`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ oldPartCode })
  });
  if (!res.ok) throw new Error('Failed to delete part revision mapping');
  return res.json();
}

export async function checkDefaultSample() {
  try {
    const res = await fetch(`${API_BASE}/check-default-sample`);
    if (res.ok) return res.json();
  } catch (e) {
    return { exists: false };
  }
  return { exists: false };
}

export function getPreviewSourceUrl(fileOrPath, isDemo = false) {
  if (!fileOrPath) return null;
  if (typeof fileOrPath === 'string') {
    if (isDemo) {
      return `${API_BASE}/preview-source?demo=${encodeURIComponent(fileOrPath)}`;
    }
    return `${API_BASE}/preview-source?filePath=${encodeURIComponent(fileOrPath)}`;
  }
  return null;
}

async function requestJson(url, options = {}, fallbackError = 'Request failed') {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || fallbackError);
  }
  return data;
}

// Encrypted Portable Backup (.ssmbak), Mirror Sync & Deep Yearly Archives
export async function fetchBackupStatusApi() {
  return requestJson(`${API_BASE}/backup/status`, {}, 'Failed to load backup status');
}

export async function updateBackupSettingsApi(updates) {
  return requestJson(`${API_BASE}/backup/settings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates)
  }, 'Failed to update backup settings');
}

export async function exportPortableBackupApi(options = {}) {
  const res = await fetch(`${API_BASE}/backup/export`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(options)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to create encrypted backup');
  }
  const blob = await res.blob();
  const filename = res.headers.get('X-Backup-Filename') || 'Shrisaimotor_Backup.ssmbak';
  return { blob, filename };
}

export function getLocalBackupDownloadUrl(filename) {
  return `${API_BASE}/backup/download?filename=${encodeURIComponent(filename)}`;
}

export async function runMirrorBackupNowApi(options = {}) {
  return requestJson(`${API_BASE}/backup/auto-sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(options)
  }, 'Failed to run backup sync');
}

export async function inspectEncryptedBackupApi(fileBase64, password) {
  return requestJson(`${API_BASE}/backup/inspect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileBase64, password })
  }, 'Failed to decrypt or inspect backup file');
}

export async function searchInsideBackupApi(fileBase64, password, searchQuery = '', type = 'ALL') {
  return requestJson(`${API_BASE}/backup/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileBase64, password, searchQuery, type })
  }, 'Failed to search inside backup file');
}

export async function applyEncryptedBackupApi(fileBase64, password, options = {}) {
  return requestJson(`${API_BASE}/backup/apply`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileBase64, password, options })
  }, 'Failed to restore or merge backup');
}

export async function runYearlyArchiveApi(targetFys = null) {
  return requestJson(`${API_BASE}/archive/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ targetFys })
  }, 'Failed to archive older years');
}

export async function searchArchivesApi({ q = '', type = 'ALL', fy = 'ALL', includeActive = false, limit = 150 } = {}) {
  const params = new URLSearchParams({
    q: String(q || ''),
    type,
    fy,
    includeActive: includeActive ? '1' : '0',
    limit: String(limit)
  });
  return requestJson(`${API_BASE}/archive/search?${params.toString()}`, {}, 'Failed to search archives');
}

// Remote GitHub Releases Update Checker & Safe Installer Download
export async function checkRemoteUpdateApi(repo = '') {
  const suffix = repo ? `?repo=${encodeURIComponent(repo)}` : '';
  return requestJson(`${API_BASE}/update/check${suffix}`, {}, 'Failed to check for updates');
}

export async function getUpdateDownloadStatusApi() {
  return requestJson(`${API_BASE}/update/status`, {}, 'Failed to read update download progress');
}

export async function startRemoteUpdateDownloadApi(downloadUrl, installerName) {
  return requestJson(`${API_BASE}/update/download`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ downloadUrl, installerName })
  }, 'Failed to start update download');
}

// Gemini 2.5 Flash Photo -> Bill & Free Plan Limit Reviewer
export async function getGeminiStatusApi() {
  return requestJson(`${API_BASE}/gemini/status`, {}, 'Failed to load Gemini free-plan limits');
}

export async function saveGeminiConfigApi(config) {
  return requestJson(`${API_BASE}/gemini/config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config)
  }, 'Failed to save Gemini settings');
}

export async function testGeminiKeyApi() {
  return requestJson(`${API_BASE}/gemini/test-key`, {
    method: 'POST'
  }, 'Gemini API key test failed');
}

export async function scanBillImageApi(payload) {
  return requestJson(`${API_BASE}/gemini/scan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }, 'Failed to scan bill photo with Gemini');
}

export async function parseVoiceTurnApi(payload) {
  return requestJson(`${API_BASE}/gemini/voice-parse`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }, 'Failed to process voice command');
}

export async function resetGeminiUsageApi() {
  return requestJson(`${API_BASE}/gemini/reset-usage`, {
    method: 'POST'
  }, 'Failed to reset Gemini local counters');
}

export async function getGeminiAliasesApi() {
  return requestJson(`${API_BASE}/gemini/aliases`, {}, 'Failed to load saved product aliases');
}

export async function saveGeminiAliasApi(payload) {
  return requestJson(`${API_BASE}/gemini/aliases`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }, 'Failed to save product alias');
}

export async function deleteGeminiAliasApi(key) {
  return requestJson(`${API_BASE}/gemini/aliases?key=${encodeURIComponent(key)}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key })
  }, 'Failed to delete product alias');
}

export async function getUploadTemplatesApi() {
  return requestJson(`${API_BASE}/upload-templates`, {}, 'Failed to load upload templates');
}

export async function saveUploadTemplateApi(template) {
  return requestJson(`${API_BASE}/upload-templates`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(template)
  }, 'Failed to save upload template');
}

export async function deleteUploadTemplateApi(id) {
  return requestJson(`${API_BASE}/upload-templates?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id })
  }, 'Failed to delete upload template');
}

export async function verifySaleEntryApi(payload) {
  return requestJson(`${API_BASE}/daily-sales/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }, 'Failed to update payment review status');
}

export async function fetchDailyCashEntriesApi() {
  return requestJson(`${API_BASE}/daily-cash-entries`, {}, 'Failed to load debit/credit entries');
}

export async function addDailyCashEntryApi(payload) {
  return requestJson(`${API_BASE}/daily-cash-entries`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }, 'Failed to save debit/credit entry');
}

export async function deleteDailyCashEntryApi(id) {
  return requestJson(`${API_BASE}/daily-cash-entries?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id })
  }, 'Failed to delete debit/credit entry');
}

