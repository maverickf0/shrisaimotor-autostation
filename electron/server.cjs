const http = require('http');
const url = require('url');
const fs = require('fs');
const path = require('path');
const { parseSupplierPDF, getDemoFiles } = require('./pdfEngine.cjs');
const updater = require('./updater.cjs');
const {
  loadData,
  saveData,
  createBackup,
  ingestParsedPDF,
  recalculateAll,
  updateItemOverride,
  updateItemDetails,
  addProductManual,
  deleteProduct,
  deleteProductsBulk,
  addBrand,
  deleteBrand,
  applyBracketToRegular,
  getPreviousLists,
  comparePreviousLists,
  deletePreviousList,
  deleteHistoryRecord,
  updateHistoryRecord,
  trimHistoryRecords,
  pruneBackups,
  deleteBackupFile,
  bulkUpdateOverrides,
  bulkUpdateItems,
  toggleRegularlySold,
  bulkSetRegularlySold,
  bulkSetRegularlySoldPricing,
  updateAuthPins,
  verifyPin,
  comparePriceLists,
  compareBackups,
  recordPartSupersession,
  getPartSupersessions,
  deletePartSupersession,
  restoreFromBackup,
  exportToExcel,
  updateStoreBranchDetails,
  getBrands,
  updateItemBrand,
  bulkUpdateBrands,
  renameBrand,
  updateBrandRule,
  createInvoice,
  updateInvoice,
  convertEstimateToBill,
  convertBatterySaleToBill,
  importInvoicesBulk,
  getInvoices,
  deleteInvoice,
  getQuotations,
  saveQuotation,
  deleteQuotation,
  recordBatterySale,
  importBatteryChalansBulk,
  getBatterySales,
  updateBatterySale,
  deleteBatterySale,
  updateBatteryClaim,
  removeBatteryClaim,
  getExideClaimSheets,
  saveExideClaimSheet,
  deleteExideClaimSheet,
  exportBatteryChalansToExcel,
  createServiceJobCard,
  getServiceJobCards,
  updateServiceJobCard,
  getBackupVaultStatus,
  updateBackupVaultSettings,
  exportEncryptedBackup,
  runMirrorBackupNow,
  inspectEncryptedBackup,
  searchInEncryptedBackup,
  applyEncryptedBackup,
  runYearlyArchive,
  searchArchives,
  BACKUPS_DIR
} = require('./dataStore.cjs');

const PORT = 4321;
const DIST_DIR = path.join(__dirname, '..', 'dist');

function sendJSON(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  });
  res.end(JSON.stringify(data));
}

function handleCORS(req, res) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
    res.end();
    return true;
  }
  return false;
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    const body = [];
    req.on('data', chunk => body.push(chunk));
    req.on('end', () => {
      const buffer = Buffer.concat(body);
      resolve(buffer);
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  if (handleCORS(req, res)) return;

  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;
  const method = req.method;

  try {
    // 1. Get entire database
    if (pathname === '/api/data' && method === 'GET') {
      const db = loadData();
      return sendJSON(res, 200, { success: true, data: db });
    }

    // 2. Parse PDF / Excel / CSV preview
    if (pathname === '/api/parse-pdf' && method === 'POST') {
      const raw = await parseBody(req);
      let parsedResult;

      const contentType = req.headers['content-type'] || '';
      if (contentType.includes('application/json')) {
        const json = JSON.parse(raw.toString('utf8'));
        if (json.pastedText) {
          parsedResult = await parseSupplierPDF(Buffer.alloc(0), { ...(json.customMapping || {}), pastedText: json.pastedText });
        } else if (json.fileBase64) {
          const buf = Buffer.from(json.fileBase64, 'base64');
          const mappingWithFilename = { ...(json.customMapping || {}), filename: json.filename || '' };
          parsedResult = await parseSupplierPDF(buf, mappingWithFilename);
        } else if (json.filePath) {
          parsedResult = await parseSupplierPDF(json.filePath, json.customMapping || null);
        } else {
          return sendJSON(res, 400, { success: false, error: 'filePath, fileBase64, or pastedText is required' });
        }
      } else {
        parsedResult = await parseSupplierPDF(raw);
      }

      return sendJSON(res, 200, parsedResult);
    }

    // 2a. Compare uploaded items against current active price list
    if (pathname === '/api/compare-upload' && method === 'POST') {
      const raw = await parseBody(req);
      const { items, brand, syncFields } = JSON.parse(raw.toString('utf8'));
      const comparison = comparePriceLists(items || [], null, brand || null, { syncFields });
      return sendJSON(res, 200, comparison);
    }

    // 2b. Compare two backups or active DB against a backup
    if (pathname === '/api/compare-backups' && method === 'POST') {
      const raw = await parseBody(req);
      const { filenameA, filenameB } = JSON.parse(raw.toString('utf8'));
      const comparison = compareBackups(filenameA, filenameB);
      return sendJSON(res, 200, comparison);
    }

    // 2c. Get available demo test lists
    if (pathname === '/api/demo-files' && method === 'GET') {
      const demos = getDemoFiles();
      return sendJSON(res, 200, { success: true, demos });
    }

    // 2d. Load a specific demo file
    if (pathname === '/api/load-demo' && method === 'POST') {
      const raw = await parseBody(req);
      const { filename, customMapping } = JSON.parse(raw.toString('utf8'));
      const demoPath = path.join(__dirname, '..', 'demo_lists', path.basename(filename));
      if (!fs.existsSync(demoPath)) {
        return sendJSON(res, 404, { success: false, error: 'Demo file not found' });
      }
      const parsedResult = await parseSupplierPDF(demoPath, customMapping || null);
      return sendJSON(res, 200, parsedResult);
    }

    // 2e. Download demo file directly
    if (pathname === '/api/download-demo' && method === 'GET') {
      const filename = parsedUrl.query.filename;
      if (!filename) return sendJSON(res, 400, { success: false, error: 'filename query required' });
      const demoPath = path.join(__dirname, '..', 'demo_lists', path.basename(filename));
      if (!fs.existsSync(demoPath)) return sendJSON(res, 404, { success: false, error: 'File not found' });
      
      const ext = path.extname(filename).toLowerCase();
      let contentType = 'application/octet-stream';
      if (ext === '.pdf') contentType = 'application/pdf';
      else if (ext === '.xlsx') contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      else if (ext === '.csv') contentType = 'text/csv';

      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Disposition': `attachment; filename="${path.basename(filename)}"`
      });
      fs.createReadStream(demoPath).pipe(res);
      return;
    }

    // 2f. Inline preview stream for uploaded/demo PDFs inside Side-by-Side Mapper
    if (pathname === '/api/preview-source' && method === 'GET') {
      const demoName = parsedUrl.query.demo;
      const rawPath = parsedUrl.query.filePath;
      const targetPath = demoName
        ? path.join(__dirname, '..', 'demo_lists', path.basename(demoName))
        : rawPath;
      if (!targetPath || !fs.existsSync(targetPath)) {
        return sendJSON(res, 404, { success: false, error: 'Preview file not found' });
      }
      const ext = path.extname(targetPath).toLowerCase();
      const contentType = ext === '.pdf' ? 'application/pdf' : 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Disposition': `inline; filename="${path.basename(targetPath)}"`
      });
      fs.createReadStream(targetPath).pipe(res);
      return;
    }

    // 3. Ingest parsed PDF (commit to database)
    if (pathname === '/api/ingest-pdf' && method === 'POST') {
      const raw = await parseBody(req);
      const json = JSON.parse(raw.toString('utf8'));
      let parsedResult = json.parsedResult;

      if (!parsedResult && json.filePath) {
        parsedResult = await parseSupplierPDF(json.filePath, json.customMapping || null);
      }

      if (!parsedResult) {
        return sendJSON(res, 400, { success: false, error: 'No parsed data provided' });
      }

      const result = ingestParsedPDF(parsedResult, json.customSettings, json.options || {});
      return sendJSON(res, 200, { success: true, result });
    }

    // 4. Update global settings & recalculate all
    if (pathname === '/api/settings' && method === 'POST') {
      const raw = await parseBody(req);
      const newSettings = JSON.parse(raw.toString('utf8'));
      const db = recalculateAll(newSettings);
      return sendJSON(res, 200, { success: true, settings: db.settings });
    }

    // 5. Update single item override
    if (pathname === '/api/override-item' && method === 'POST') {
      const raw = await parseBody(req);
      const { partCode, override } = JSON.parse(raw.toString('utf8'));
      const updatedItem = updateItemOverride(partCode, override);
      return sendJSON(res, 200, { success: true, item: updatedItem });
    }

    // 5b. Update full item details (GST, pricing, brand, description, etc.)
    if (pathname === '/api/update-item-details' && method === 'POST') {
      const raw = await parseBody(req);
      const { partCode, updates } = JSON.parse(raw.toString('utf8'));
      const updatedItem = updateItemDetails(partCode, updates);
      return sendJSON(res, 200, { success: true, item: updatedItem });
    }

    // 5c. Add single product manually
    if (pathname === '/api/add-product' && method === 'POST') {
      const raw = await parseBody(req);
      const productData = JSON.parse(raw.toString('utf8'));
      const newItem = addProductManual(productData);
      return sendJSON(res, 200, { success: true, item: newItem });
    }

    // 5d. Delete single product
    if (pathname === '/api/delete-product' && method === 'DELETE') {
      const raw = await parseBody(req);
      const { partCode } = JSON.parse(raw.toString('utf8'));
      const result = deleteProduct(partCode);
      return sendJSON(res, 200, result);
    }

    // 5e. Delete multiple products or entire Master Catalog
    if (pathname === '/api/delete-products-bulk' && method === 'POST') {
      const raw = await parseBody(req);
      const { partCodes, clearAll } = JSON.parse(raw.toString('utf8'));
      const result = deleteProductsBulk(partCodes || [], Boolean(clearAll));
      return sendJSON(res, 200, result);
    }

    // 5f. Delete or reassign an entire Brand
    if (pathname === '/api/delete-brand' && method === 'POST') {
      const raw = await parseBody(req);
      const { brand, action, targetBrand } = JSON.parse(raw.toString('utf8'));
      const result = deleteBrand(brand, action, targetBrand);
      return sendJSON(res, 200, result);
    }

    // 5g. Add products to Store Regular List with Brand & Profit Bracket
    if (pathname === '/api/apply-bracket-to-regular' && method === 'POST') {
      const raw = await parseBody(req);
      const { partCodes, brand, override } = JSON.parse(raw.toString('utf8'));
      const result = applyBracketToRegular({ partCodes, brand, override });
      return sendJSON(res, 200, result);
    }

    // 5h. Separate Database of Previously Uploaded Lists
    if (pathname === '/api/previous-lists' && method === 'GET') {
      const lists = getPreviousLists();
      return sendJSON(res, 200, { success: true, lists });
    }

    if (pathname === '/api/previous-lists/compare' && method === 'POST') {
      const raw = await parseBody(req);
      const { listIdA, listIdB } = JSON.parse(raw.toString('utf8'));
      const comparison = comparePreviousLists(listIdA || 'CURRENT', listIdB);
      return sendJSON(res, 200, comparison);
    }

    if (pathname === '/api/previous-lists' && method === 'DELETE') {
      const raw = await parseBody(req);
      const { listId } = JSON.parse(raw.toString('utf8'));
      const result = deletePreviousList(listId);
      return sendJSON(res, 200, result);
    }

    // 6. Bulk update items overrides / GST / Brand
    if (pathname === '/api/bulk-override' && method === 'POST') {
      const raw = await parseBody(req);
      const { partCodes, override } = JSON.parse(raw.toString('utf8'));
      const updatedCount = bulkUpdateOverrides(partCodes, override);
      return sendJSON(res, 200, { success: true, updatedCount });
    }

    if (pathname === '/api/bulk-update-items' && method === 'POST') {
      const raw = await parseBody(req);
      const { partCodes, updates } = JSON.parse(raw.toString('utf8'));
      const result = bulkUpdateItems(partCodes || [], updates || {});
      return sendJSON(res, 200, result);
    }

    // 7. Toggle single item regularly sold status
    if (pathname === '/api/toggle-regular' && method === 'POST') {
      const raw = await parseBody(req);
      const { partCode, isRegularlySold } = JSON.parse(raw.toString('utf8'));
      const updatedItem = toggleRegularlySold(partCode, isRegularlySold);
      return sendJSON(res, 200, { success: true, item: updatedItem });
    }

    // 8. Bulk set regularly sold items
    if (pathname === '/api/bulk-regular' && method === 'POST') {
      const raw = await parseBody(req);
      const { partCodes, isRegularlySold } = JSON.parse(raw.toString('utf8'));
      const result = bulkSetRegularlySold(partCodes, isRegularlySold);
      return sendJSON(res, 200, { success: true, updatedCount: result?.updatedCount ?? result });
    }

    // 9. Bulk apply profit pricing to regularly sold items
    if (pathname === '/api/bulk-regular-pricing' && method === 'POST') {
      const raw = await parseBody(req);
      const body = JSON.parse(raw.toString('utf8'));
      const overrideConfig = body.override !== undefined
        ? body.override
        : (body.mode && body.mode !== 'RESET' ? { mode: body.mode, value: Number(body.value) } : null);
      const result = bulkSetRegularlySoldPricing(overrideConfig);
      return sendJSON(res, 200, { success: true, updatedCount: result?.updatedCount ?? result });
    }

    // 10. Update Owner or Worker PIN
    if ((pathname === '/api/auth-pin' || pathname === '/api/update-auth') && method === 'POST') {
      const raw = await parseBody(req);
      const body = JSON.parse(raw.toString('utf8'));
      if (body.currentOwnerPin !== undefined && !verifyPin('OWNER', body.currentOwnerPin)) {
        return sendJSON(res, 403, { success: false, error: 'Current Owner PIN is incorrect' });
      }
      const nextOwner = body.newOwnerPin !== undefined ? body.newOwnerPin : body.ownerPin;
      const nextWorker = body.newWorkerPin !== undefined ? body.newWorkerPin : body.workerPin;
      const result = updateAuthPins(nextOwner, nextWorker);
      return sendJSON(res, 200, result);
    }

    // 11. Verify PIN
    if (pathname === '/api/verify-pin' && method === 'POST') {
      const raw = await parseBody(req);
      const { role, pin } = JSON.parse(raw.toString('utf8'));
      const verified = verifyPin(role, pin);
      return sendJSON(res, 200, { success: true, authorized: verified, verified });
    }

    // 12. Part supersession methods
    if (pathname === '/api/part-supersession' && method === 'POST') {
      const raw = await parseBody(req);
      const { oldPartCode, newPartCode, reason } = JSON.parse(raw.toString('utf8'));
      const result = recordPartSupersession(oldPartCode, newPartCode, reason);
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/part-supersessions' && method === 'GET') {
      const mappings = getPartSupersessions();
      return sendJSON(res, 200, mappings);
    }

    if (pathname === '/api/part-supersession' && method === 'DELETE') {
      const raw = await parseBody(req);
      const { oldPartCode } = JSON.parse(raw.toString('utf8'));
      const result = deletePartSupersession(oldPartCode);
      return sendJSON(res, 200, result);
    }

    // 13. Backups endpoints
    if (pathname === '/api/backups' && method === 'GET') {
      let backups = [];
      if (fs.existsSync(BACKUPS_DIR)) {
        backups = fs.readdirSync(BACKUPS_DIR)
          .filter(f => f.endsWith('.json'))
          .map(f => {
            const stat = fs.statSync(path.join(BACKUPS_DIR, f));
            return {
              filename: f,
              createdAt: stat.mtime.toISOString(),
              size: stat.size
            };
          })
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      }
      return sendJSON(res, 200, { success: true, backups });
    }

    if (pathname === '/api/backup' && method === 'POST') {
      const filename = createBackup('manual_backup');
      return sendJSON(res, 200, { success: true, filename });
    }

    if ((pathname === '/api/restore' || pathname === '/api/restore-backup') && method === 'POST') {
      const raw = await parseBody(req);
      const { filename } = JSON.parse(raw.toString('utf8'));
      const db = restoreFromBackup(filename);
      return sendJSON(res, 200, { success: true, data: db });
    }

    if (pathname === '/api/history-record' && method === 'DELETE') {
      const raw = await parseBody(req);
      const { importId } = JSON.parse(raw.toString('utf8'));
      const result = deleteHistoryRecord(importId);
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/history-record/update' && method === 'POST') {
      const raw = await parseBody(req);
      const { importId, effectiveFrom, validFrom, docTitle } = JSON.parse(raw.toString('utf8'));
      const result = updateHistoryRecord(importId, { effectiveFrom, validFrom, docTitle });
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/history-record/trim' && method === 'POST') {
      const raw = await parseBody(req);
      const { keepPerBrand, brand } = JSON.parse(raw.toString('utf8'));
      const result = trimHistoryRecords({ keepPerBrand, brand });
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/backups/prune' && method === 'POST') {
      const raw = await parseBody(req);
      const { keepCount } = JSON.parse(raw.toString('utf8') || '{}');
      const result = pruneBackups(keepCount);
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/backup' && method === 'DELETE') {
      const raw = await parseBody(req);
      const { filename } = JSON.parse(raw.toString('utf8'));
      const result = deleteBackupFile(filename);
      return sendJSON(res, 200, result);
    }

    // 14. Check default sample file in Downloads
    if (pathname === '/api/check-default-sample' && method === 'GET') {
      const samplePath = 'C:\\Users\\MANAV\\Downloads\\MG INDIA SPARE PARTS PRICE LIST 02.07.2026.pdf';
      const exists = fs.existsSync(samplePath);
      return sendJSON(res, 200, { exists, path: samplePath });
    }

    // 15. Export to Excel
    if (pathname === '/api/export-excel' && method === 'GET') {
      const isDownload = parsedUrl.query.download === 'true';
      const result = exportToExcel();
      const exportPath = result?.filePath || result;

      if (isDownload) {
        const fileBuffer = fs.readFileSync(exportPath);
        res.writeHead(200, {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': 'attachment; filename="Shrisaimotor_Spare_Parts_Price_List.xlsx"'
        });
        res.end(fileBuffer);
        return;
      }

      return sendJSON(res, 200, result);
    }

    // 16. Brand management endpoints
    if (pathname === '/api/brands' && method === 'GET') {
      const brands = getBrands();
      return sendJSON(res, 200, { success: true, brands });
    }

    if (pathname === '/api/brands' && method === 'POST') {
      const raw = await parseBody(req);
      const { brand, category } = JSON.parse(raw.toString('utf8'));
      const result = addBrand(brand, category);
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/item-brand' && method === 'POST') {
      const raw = await parseBody(req);
      const { partCode, brand } = JSON.parse(raw.toString('utf8'));
      const result = updateItemBrand(partCode, brand);
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/bulk-brand' && method === 'POST') {
      const raw = await parseBody(req);
      const { partCodes, brand } = JSON.parse(raw.toString('utf8'));
      const result = bulkUpdateBrands(partCodes, brand);
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/rename-brand' && method === 'POST') {
      const raw = await parseBody(req);
      const { oldBrand, newBrand } = JSON.parse(raw.toString('utf8'));
      const result = renameBrand(oldBrand, newBrand);
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/brand-rule' && method === 'POST') {
      const raw = await parseBody(req);
      const { brand, mode, profitPercent } = JSON.parse(raw.toString('utf8'));
      const result = updateBrandRule(brand, mode === null ? null : { mode, profitPercent });
      return sendJSON(res, 200, result);
    }

    // 17. Store & Branch details endpoint
    if (pathname === '/api/branch-details' && method === 'POST') {
      const raw = await parseBody(req);
      const details = JSON.parse(raw.toString('utf8'));
      const result = updateStoreBranchDetails(details);
      return sendJSON(res, 200, result);
    }

    // 18. AutoStation Module 1: Billing & GST Invoices
    if (pathname === '/api/invoices' && method === 'GET') {
      const invoices = getInvoices();
      return sendJSON(res, 200, { success: true, invoices });
    }

    if (pathname === '/api/invoices' && method === 'POST') {
      const raw = await parseBody(req);
      const invoiceData = JSON.parse(raw.toString('utf8'));
      const result = createInvoice(invoiceData);
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/invoices/import' && method === 'POST') {
      const raw = await parseBody(req);
      const payload = JSON.parse(raw.toString('utf8'));
      const result = importInvoicesBulk(payload);
      return sendJSON(res, 200, result);
    }

    if ((pathname === '/api/invoices' && method === 'PUT') || (pathname === '/api/invoice-update' && method === 'POST')) {
      const raw = await parseBody(req);
      const { targetInvoiceNumber, invoiceNumber, invoiceData, ...rest } = JSON.parse(raw.toString('utf8'));
      const lookupNumber = targetInvoiceNumber || invoiceNumber;
      const updatesPayload = invoiceData || { invoiceNumber, ...rest };
      const result = updateInvoice(lookupNumber, updatesPayload);
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/convert-estimate' && method === 'POST') {
      const raw = await parseBody(req);
      const { invoiceNumber } = JSON.parse(raw.toString('utf8'));
      const result = convertEstimateToBill(invoiceNumber);
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/convert-chalan' && method === 'POST') {
      const raw = await parseBody(req);
      const { saleId } = JSON.parse(raw.toString('utf8'));
      const result = convertBatterySaleToBill(saleId);
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/invoice' && method === 'DELETE') {
      const raw = await parseBody(req);
      const { invoiceNumber } = JSON.parse(raw.toString('utf8'));
      const result = deleteInvoice(invoiceNumber);
      return sendJSON(res, 200, result);
    }

    // 18b. Saved Quotations History Endpoints
    if (pathname === '/api/quotations' && method === 'GET') {
      const quotations = getQuotations();
      return sendJSON(res, 200, { success: true, quotations });
    }

    if (pathname === '/api/quotations' && method === 'POST') {
      const raw = await parseBody(req);
      const quoteData = JSON.parse(raw.toString('utf8'));
      const result = saveQuotation(quoteData);
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/quotations' && method === 'DELETE') {
      const raw = await parseBody(req);
      const { quoteNumber } = JSON.parse(raw.toString('utf8'));
      const result = deleteQuotation(quoteNumber);
      return sendJSON(res, 200, result);
    }

    // 19. AutoStation Module 2: Battery Sales & Warranty Tracker
    if (pathname === '/api/battery-sales' && method === 'GET') {
      const sales = getBatterySales();
      return sendJSON(res, 200, { success: true, sales });
    }

    if (pathname === '/api/battery-sales' && method === 'POST') {
      const raw = await parseBody(req);
      const saleData = JSON.parse(raw.toString('utf8'));
      const result = recordBatterySale(saleData);
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/battery-sales/import' && method === 'POST') {
      const raw = await parseBody(req);
      const payload = JSON.parse(raw.toString('utf8'));
      const result = importBatteryChalansBulk(payload);
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/battery-claim' && method === 'POST') {
      const raw = await parseBody(req);
      const { saleId, claimNotes, unitId } = JSON.parse(raw.toString('utf8'));
      const result = updateBatteryClaim(saleId, claimNotes, unitId);
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/battery-claim/remove' && method === 'POST') {
      const raw = await parseBody(req);
      const payload = JSON.parse(raw.toString('utf8'));
      const result = removeBatteryClaim(payload);
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/battery-sales-update' && method === 'POST') {
      const raw = await parseBody(req);
      const { saleId, updates } = JSON.parse(raw.toString('utf8'));
      const result = updateBatterySale(saleId, updates);
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/battery-sale' && method === 'DELETE') {
      const raw = await parseBody(req);
      const { saleId } = JSON.parse(raw.toString('utf8'));
      const result = deleteBatterySale(saleId);
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/battery-export-excel' && method === 'POST') {
      const raw = await parseBody(req);
      const { fields, records } = JSON.parse(raw.toString('utf8'));
      const buf = exportBatteryChalansToExcel({ fields, records });
      res.writeHead(200, {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="Shrisaimotor_Battery_Chalans.xlsx"'
      });
      res.end(buf);
      return;
    }

    if (pathname === '/api/exide-claim-sheets' && method === 'GET') {
      const sheets = getExideClaimSheets();
      return sendJSON(res, 200, { success: true, sheets });
    }

    if (pathname === '/api/exide-claim-sheets' && method === 'POST') {
      const raw = await parseBody(req);
      const sheetData = JSON.parse(raw.toString('utf8'));
      const result = saveExideClaimSheet(sheetData);
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/exide-claim-sheets' && method === 'DELETE') {
      const raw = await parseBody(req);
      const { sheetId } = JSON.parse(raw.toString('utf8'));
      const result = deleteExideClaimSheet(sheetId);
      return sendJSON(res, 200, result);
    }

    // 20. AutoStation Module 3: Workshop Service & Maintenance Job Cards
    if (pathname === '/api/job-cards' && method === 'GET') {
      const jobCards = getServiceJobCards();
      return sendJSON(res, 200, { success: true, jobCards });
    }

    if (pathname === '/api/job-cards' && method === 'POST') {
      const raw = await parseBody(req);
      const jobData = JSON.parse(raw.toString('utf8'));
      const result = createServiceJobCard(jobData);
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/job-card-update' && method === 'POST') {
      const raw = await parseBody(req);
      const { jobNumber, updates } = JSON.parse(raw.toString('utf8'));
      const result = updateServiceJobCard(jobNumber, updates);
      return sendJSON(res, 200, result);
    }

    // 21. Encrypted Portable Backup (.ssmbak), Mirror Sync & Deep Yearly Archives
    if (pathname === '/api/backup/status' && method === 'GET') {
      const status = getBackupVaultStatus();
      return sendJSON(res, 200, { success: true, ...status });
    }

    if (pathname === '/api/backup/settings' && method === 'POST') {
      const raw = await parseBody(req);
      const updates = JSON.parse(raw.toString('utf8'));
      const status = updateBackupVaultSettings(updates);
      return sendJSON(res, 200, { success: true, ...status });
    }

    if (pathname === '/api/backup/export' && method === 'POST') {
      const raw = await parseBody(req);
      const options = JSON.parse(raw.toString('utf8'));
      const { buffer, meta, defaultFilename } = exportEncryptedBackup(options);
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${defaultFilename}"`,
        'X-Backup-Filename': defaultFilename,
        'X-Backup-Meta': encodeURIComponent(JSON.stringify(meta))
      });
      res.end(buffer);
      return;
    }

    if (pathname === '/api/backup/download' && method === 'GET') {
      const qObj = parsedUrl.query || {};
      const filename = path.basename(String(qObj.filename || ''));
      if (!filename || !filename.endsWith('.ssmbak')) {
        return sendJSON(res, 400, { success: false, error: 'Invalid backup filename' });
      }
      const target = path.join(BACKUPS_DIR, filename);
      if (!fs.existsSync(target)) {
        return sendJSON(res, 404, { success: false, error: 'Backup file not found' });
      }
      const buf = fs.readFileSync(target);
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${filename}"`
      });
      res.end(buf);
      return;
    }

    if (pathname === '/api/backup/auto-sync' && method === 'POST') {
      const raw = await parseBody(req);
      const opts = raw.length ? JSON.parse(raw.toString('utf8')) : {};
      const result = runMirrorBackupNow({ reason: opts.reason || 'manual_sync', force: true, customPassword: opts.password || null });
      return sendJSON(res, 200, { ...result, status: getBackupVaultStatus() });
    }

    if (pathname === '/api/backup/inspect' && method === 'POST') {
      const raw = await parseBody(req);
      const { fileBase64, password } = JSON.parse(raw.toString('utf8'));
      const rawBuffer = Buffer.from(String(fileBase64 || ''), 'base64');
      const diff = inspectEncryptedBackup(rawBuffer, password);
      return sendJSON(res, 200, { success: true, ...diff });
    }

    if (pathname === '/api/backup/search' && method === 'POST') {
      const raw = await parseBody(req);
      const { fileBase64, password, searchQuery, type, limit } = JSON.parse(raw.toString('utf8'));
      const rawBuffer = Buffer.from(String(fileBase64 || ''), 'base64');
      const found = searchInEncryptedBackup(rawBuffer, password, { query: searchQuery || '', type: type || 'ALL', limit: limit || 150 });
      return sendJSON(res, 200, { success: true, ...found });
    }

    if (pathname === '/api/backup/apply' && method === 'POST') {
      const raw = await parseBody(req);
      const { fileBase64, password, options } = JSON.parse(raw.toString('utf8'));
      const rawBuffer = Buffer.from(String(fileBase64 || ''), 'base64');
      const result = applyEncryptedBackup(rawBuffer, password, options || {});
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/archive/run' && method === 'POST') {
      const raw = await parseBody(req);
      const body = raw.length ? JSON.parse(raw.toString('utf8')) : {};
      const result = runYearlyArchive(body.targetFys || null);
      return sendJSON(res, 200, result);
    }

    if (pathname === '/api/archive/search' && method === 'GET') {
      const qObj = parsedUrl.query || {};
      const results = searchArchives({
        query: String(qObj.q || ''),
        type: String(qObj.type || 'ALL').toUpperCase(),
        fy: String(qObj.fy || 'ALL'),
        includeActive: qObj.includeActive === '1',
        limit: Number(qObj.limit) || 150
      });
      return sendJSON(res, 200, { success: true, results });
    }

    // 22. Remote Auto-Update (GitHub Releases Public Repo)
    if (pathname === '/api/update/check' && method === 'GET') {
      const qObj = parsedUrl.query || {};
      const db = loadData();
      const repoOverride = String(qObj.repo || db.settings?.updateRepo || '').trim();
      const info = await updater.checkForRemoteUpdate(repoOverride);
      return sendJSON(res, 200, { success: true, ...info });
    }

    if (pathname === '/api/update/status' && method === 'GET') {
      return sendJSON(res, 200, { success: true, ...updater.getUpdateDownloadState() });
    }

    if (pathname === '/api/update/download' && method === 'POST') {
      const raw = await parseBody(req);
      const { downloadUrl, installerName } = JSON.parse(raw.toString('utf8'));
      if (!downloadUrl) {
        return sendJSON(res, 400, { success: false, error: 'Installer download URL not found in latest release.' });
      }
      // Run safety backup + background download so UI can show live % progress without HTTP timeouts
      updater.downloadInstallerToTemp(downloadUrl, installerName, async () => {
        try {
          createBackup(loadData(), 'before_app_update');
          runMirrorBackupNow({ reason: 'pre_update', force: true });
        } catch (bkErr) {
          console.log('Pre-update backup note:', bkErr.message);
        }
      }).catch(err => console.error('Update download error:', err.message));

      return sendJSON(res, 200, { success: true, ...updater.getUpdateDownloadState() });
    }

    // Serve Frontend Static Files
    let filePath = path.join(DIST_DIR, pathname === '/' ? 'index.html' : pathname);

    if (!fs.existsSync(filePath)) {
      filePath = path.join(DIST_DIR, 'index.html');
    }

    const ext = path.extname(filePath).toLowerCase();
    const mimeTypes = {
      '.html': 'text/html',
      '.js': 'text/javascript',
      '.css': 'text/css',
      '.json': 'application/json',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.svg': 'image/svg+xml',
      '.ico': 'image/x-icon',
      '.woff': 'font/woff',
      '.woff2': 'font/woff2'
    };

    const contentType = mimeTypes[ext] || 'application/octet-stream';

    // Zero-cache headers for all static files to prevent stale browser views
    const headers = {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0'
    };

    fs.readFile(filePath, (err, content) => {
      if (err) {
        res.writeHead(404);
        res.end('File not found');
      } else {
        res.writeHead(200, headers);
        res.end(content);
      }
    });

  } catch (err) {
    console.error('Server Error:', err);
    sendJSON(res, 500, { success: false, error: err.message });
  }
});

function startServer(port = PORT) {
  return new Promise((resolve, reject) => {
    if (server.listening) return resolve(server);
    server.listen(port, () => {
      console.log(`Shrisaimotor API Server running at http://localhost:${port}`);
      // Background non-blocking daily encrypted mirror check
      setTimeout(() => {
        try {
          runMirrorBackupNow({ reason: 'daily', force: false });
        } catch (err) {
          console.log('Daily auto-backup skipped:', err.message);
        }
      }, 3000);
      resolve(server);
    });
    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.log(`Port ${port} is already in use; assuming existing server instance is active.`);
        resolve(server);
      } else {
        reject(err);
      }
    });
  });
}

if (require.main === module) {
  startServer(PORT);
}

module.exports = {
  server,
  startServer,
  PORT
};

