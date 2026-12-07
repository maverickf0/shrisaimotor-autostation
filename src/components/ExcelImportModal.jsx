import React, { useState, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
  X, UploadCloud, FileSpreadsheet, Check, AlertTriangle,
  SlidersHorizontal, ChevronDown, ChevronRight, RefreshCw
} from 'lucide-react';
import { backdropCloseProps } from '../utils/modalHelper';
import { importBatteryChalansApi, importInvoicesApi } from '../api';

const CHALAN_FIELDS = [
  { key: 'chalanNumber', label: 'Chalan #', hints: ['chalan', 'chalannumber', 'chalanno', 'ticketno', 'challan'] },
  { key: 'billNumber', label: 'Bill / Inv #', hints: ['billnumber', 'billno', 'bill', 'invoicenumber', 'invoiceno', 'invoice'] },
  { key: 'saleDate', label: 'Sale Date', hints: ['saledate', 'date', 'purchasedate', 'billdate', 'createdat'] },
  { key: 'customerName', label: 'Customer Name', hints: ['customername', 'customer', 'partyname', 'party', 'name', 'client'] },
  { key: 'customerPhone', label: 'Mobile / Phone', hints: ['mobilenumber', 'mobile', 'phone', 'phoneno', 'contact', 'tel'] },
  { key: 'customerAddress', label: 'Address', hints: ['address', 'village', 'city', 'location', 'area'] },
  { key: 'batteryModel', label: 'Battery Model', hints: ['batterymodel', 'model', 'item', 'partcode', 'product'] },
  { key: 'serialNumber', label: 'Serial Number', hints: ['slnumber', 'serialnumber', 'serialno', 'serial', 'slno', 'srno', 'sn'] },
  { key: 'batteryFitment', label: 'Fitment / Vehicle Cat.', hints: ['fitment', 'batteryfitment', 'category', 'vehiclecategory'] },
  { key: 'warranty', label: 'Warranty', hints: ['warranty', 'warrantymonths', 'warrantyperiod'] },
  { key: 'paidAmount', label: 'Paid Amount (₹)', hints: ['paidamount', 'paid', 'amount', 'sellingprice', 'price', 'total', 'rate'] },
  { key: 'mrp', label: 'Base MRP (₹)', hints: ['mrp', 'basemrp', 'listprice'] },
  { key: 'brand', label: 'Brand', hints: ['brand', 'make', 'company'] },
  { key: 'capacityAh', label: 'Capacity (Ah)', hints: ['capacityah', 'capacity', 'ah'] },
  { key: 'vehicleType', label: 'Vehicle Type', hints: ['vehicletype', 'vehtype'] },
  { key: 'vehicleModel', label: 'Vehicle Model', hints: ['vehiclemodel', 'vehmodel'] },
  { key: 'vehicleNumber', label: 'Vehicle Reg #', hints: ['vehiclenumber', 'vehiclereg', 'regno', 'vehno'] },
  { key: 'exideTicketNo', label: 'Claim Ticket #', hints: ['ticketno', 'exideticketno', 'claimticket'] },
  { key: 'replacementBatterySerial', label: 'Repl. Serial #', hints: ['returnbatslno', 'replacementserial', 'replserial', 'oldserial'] },
  { key: 'replacementBatterySaleDate', label: 'Repl. / Return Date', hints: ['returndate', 'repldate', 'replacementsaledate'] }
];

const BILL_FIELDS = [
  { key: 'invoiceNumber', label: 'Bill / Estimate #', hints: ['billnumber', 'billno', 'invoicenumber', 'invoiceno', 'invoice', 'estimate', 'estno', 'bill'] },
  { key: 'chalanNumber', label: 'Chalan Ref #', hints: ['chalannumber', 'chalanno', 'chalan', 'challan'] },
  { key: 'documentDate', label: 'Date', hints: ['documentdate', 'billdate', 'invoicedate', 'saledate', 'date'] },
  { key: 'customerName', label: 'Customer Name', hints: ['customername', 'customer', 'partyname', 'party', 'billedto', 'name'] },
  { key: 'customerPhone', label: 'Mobile / Phone', hints: ['mobilenumber', 'mobile', 'phone', 'phoneno', 'contact'] },
  { key: 'customerAddress', label: 'Address', hints: ['address', 'village', 'city', 'location'] },
  { key: 'partCode', label: 'Part Code / Model', hints: ['partcode', 'model', 'batterymodel', 'itemcode', 'sku', 'code'] },
  { key: 'description', label: 'Item Description', hints: ['description', 'itemname', 'item', 'product', 'particulars', 'model'] },
  { key: 'qty', label: 'Qty', hints: ['qty', 'quantity', 'nos', 'pcs', 'units'] },
  { key: 'rate', label: 'Rate (₹)', hints: ['rate', 'unitprice', 'price', 'mrp'] },
  { key: 'gst', label: 'GST %', hints: ['gst', 'tax', 'gstpct', 'taxrate'] },
  { key: 'total', label: 'Total / Paid (₹)', hints: ['total', 'paidamount', 'amount', 'grandtotal', 'netamount', 'paid'] },
  { key: 'paymentMode', label: 'Payment Mode', hints: ['paymentmode', 'mode', 'paymode'] },
  { key: 'paymentStatus', label: 'Payment Status', hints: ['paymentstatus', 'status', 'paystatus'] },
  { key: 'vehicleType', label: 'Vehicle Type', hints: ['vehicletype', 'fitment'] },
  { key: 'vehicleModel', label: 'Vehicle Model', hints: ['vehiclemodel'] },
  { key: 'vehicleNumber', label: 'Vehicle Reg #', hints: ['vehiclenumber', 'vehiclereg', 'regno'] }
];

const normHeader = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

const formatExcelDateCell = (val) => {
  if (val === null || val === undefined || val === '') return '';
  if (val instanceof Date && !isNaN(val.getTime())) {
    const dd = String(val.getDate()).padStart(2, '0');
    const mm = String(val.getMonth() + 1).padStart(2, '0');
    return `${dd}/${mm}/${val.getFullYear()}`;
  }
  const str = String(val).trim();
  if (!str) return '';
  const num = Number(str);
  if (/^\d{4,5}(\.\d+)?$/.test(str) && !Number.isNaN(num) && num >= 15000 && num <= 90000) {
    const excelDate = new Date(Math.round((num - 25569) * 86400 * 1000));
    if (!isNaN(excelDate.getTime())) {
      const dd = String(excelDate.getUTCDate()).padStart(2, '0');
      const mm = String(excelDate.getUTCMonth() + 1).padStart(2, '0');
      return `${dd}/${mm}/${excelDate.getUTCFullYear()}`;
    }
  }
  return str;
};

const cleanPhoneCell = (val, cleanNa) => {
  const s = String(val ?? '').trim();
  if (!cleanNa) return s;
  if (/^(na|n\/a|none|null|-+|nil)$/i.test(s)) return '';
  return s;
};

const cleanFitmentCell = (val, stripCodePrefix) => {
  const s = String(val ?? '').trim();
  if (!s) return '';
  if (!stripCodePrefix) return s;
  const m = s.match(/^[A-Z]{2,5}\s*-\s*(.+)$/i);
  return m ? m[1].trim() : s;
};

const detectMappingForHeaders = (headers, fieldDefs) => {
  const mapping = {};
  const usedCols = new Set();
  const normalizedCols = headers.map((h, i) => ({ idx: i, raw: h, norm: normHeader(h) }));

  // Pass 1: exact normalized hint match
  for (const field of fieldDefs) {
    for (const hint of field.hints) {
      const hit = normalizedCols.find(c => c.norm === hint && !usedCols.has(c.idx));
      if (hit) {
        mapping[field.key] = hit.idx;
        usedCols.add(hit.idx);
        break;
      }
    }
  }

  // Pass 2: substring hint fallback for any unmapped fields
  for (const field of fieldDefs) {
    if (mapping[field.key] !== undefined) continue;
    for (const hint of field.hints) {
      const hit = normalizedCols.find(c => hint.length >= 4 && c.norm.includes(hint) && !usedCols.has(c.idx));
      if (hit) {
        mapping[field.key] = hit.idx;
        usedCols.add(hit.idx);
        break;
      }
    }
  }

  return mapping;
};

export default function ExcelImportModal({
  isOpen,
  onClose,
  mode = 'chalan', // 'chalan' | 'bill'
  allProducts = {},
  settings = {},
  onImportSuccess
}) {
  const fieldDefs = mode === 'bill' ? BILL_FIELDS : CHALAN_FIELDS;

  const [fileName, setFileName] = useState('');
  const [sheets, setSheets] = useState([]); // [{ name, headers, rows }]
  const [selectedSheetName, setSelectedSheetName] = useState('');
  const [columnMap, setColumnMap] = useState({});
  const [showMapper, setShowMapper] = useState(true);

  // Import behavior options
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [stripFitmentPrefix, setStripFitmentPrefix] = useState(true);
  const [cleanNaPhone, setCleanNaPhone] = useState(true);
  const [fetchWarrantyFromModel, setFetchWarrantyFromModel] = useState(true);
  const [useBillAsChalan, setUseBillAsChalan] = useState(false);
  const [defaultWarranty, setDefaultWarranty] = useState('');
  const [defaultDocType, setDefaultDocType] = useState('BILL');
  const [defaultGst, setDefaultGst] = useState('18%');

  const catalogModelWarrantyMap = useMemo(() => {
    const exactMap = new Map();
    const fuzzyMap = new Map();
    const normKey = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const put = (name, warranty, brand) => {
      const k = String(name || '').trim().toUpperCase();
      if (!k || !String(warranty || '').trim()) return;
      const meta = { warranty: String(warranty).trim(), brand: brand || 'Exide' };
      if (!exactMap.has(k)) exactMap.set(k, meta);
      const fk = normKey(k);
      if (fk && !fuzzyMap.has(fk)) fuzzyMap.set(fk, meta);
    };
    for (const m of (Array.isArray(settings?.batteryModels) ? settings.batteryModels : [])) {
      put(m?.name, m?.warranty, m?.brand);
    }
    for (const p of Object.values(allProducts || {})) {
      put(p?.partCode, p?.warranty, p?.brand);
    }
    return { exactMap, fuzzyMap, normKey };
  }, [allProducts, settings?.batteryModels]);

  const lookupModelWarranty = (modelName) => {
    const exact = String(modelName || '').trim().toUpperCase();
    if (!exact) return null;
    return catalogModelWarrantyMap.exactMap.get(exact)
      || catalogModelWarrantyMap.fuzzyMap.get(catalogModelWarrantyMap.normKey(exact))
      || null;
  };

  const [importing, setImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [importResult, setImportResult] = useState(null);

  const activeSheet = useMemo(
    () => sheets.find(s => s.name === selectedSheetName) || null,
    [sheets, selectedSheetName]
  );

  const handleSelectSheet = (sheetObj) => {
    setSelectedSheetName(sheetObj.name);
    setColumnMap(detectMappingForHeaders(sheetObj.headers, fieldDefs));
    setImportResult(null);
    setErrorMsg('');
  };

  const handleFileChosen = async (file) => {
    if (!file) return;
    setErrorMsg('');
    setImportResult(null);
    setFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const parsedSheets = wb.SheetNames.map((name) => {
        const ws = wb.Sheets[name];
        const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
        // Find first non-empty row as header
        const headerRowIdx = matrix.findIndex(r => Array.isArray(r) && r.some(c => String(c ?? '').trim() !== ''));
        if (headerRowIdx === -1) {
          return { name, headers: [], rows: [] };
        }
        const rawHeaders = matrix[headerRowIdx].map((h, i) => String(h ?? '').trim() || `Column ${i + 1}`);
        const dataRows = matrix.slice(headerRowIdx + 1).filter(
          r => Array.isArray(r) && r.some(c => String(c ?? '').trim() !== '')
        );
        return { name, headers: rawHeaders, rows: dataRows };
      });

      const firstWithData = parsedSheets.find(s => s.rows.length > 0) || parsedSheets[0];
      setSheets(parsedSheets);
      if (firstWithData) {
        handleSelectSheet(firstWithData);
      }
    } catch (err) {
      setErrorMsg('Could not read Excel/CSV file: ' + (err.message || String(err)));
    }
  };

  // Transform raw rows using current columnMap + cleanup options
  const preparedRecords = useMemo(() => {
    if (!activeSheet || activeSheet.rows.length === 0) return [];
    const valAt = (row, key) => {
      const colIdx = columnMap[key];
      if (colIdx === undefined || colIdx === '' || colIdx === null) return '';
      return row[Number(colIdx)] ?? '';
    };

    if (mode === 'chalan') {
      const grouped = [];
      const chalanGroupIdx = new Map();

      for (const r of activeSheet.rows) {
        const mappedChalan = String(valAt(r, 'chalanNumber') || '').trim().toUpperCase();
        const mappedBill = String(valAt(r, 'billNumber') || '').trim();
        const rawChalan = mappedChalan || (useBillAsChalan ? mappedBill.toUpperCase() : '');
        const rawBill = useBillAsChalan ? '' : mappedBill;
        const rawModel = String(valAt(r, 'batteryModel') || '').trim();
        const rawSerial = String(valAt(r, 'serialNumber') || '').trim().toUpperCase();
        const rawCustomer = String(valAt(r, 'customerName') || '').trim();

        // Skip rows with zero meaningful record identity
        if (!rawModel && !rawSerial && !rawCustomer && !mappedBill && !rawChalan) continue;

        const sheetWarranty = String(valAt(r, 'warranty') || '').trim();
        const modelMeta = fetchWarrantyFromModel ? lookupModelWarranty(rawModel) : null;
        const effectiveWarranty = sheetWarranty || modelMeta?.warranty || defaultWarranty.trim() || '';
        const rawPaidCell = valAt(r, 'paidAmount');
        const rawMrpCell = valAt(r, 'mrp');
        const parsedPaid = rawPaidCell !== '' && rawPaidCell !== null && !Number.isNaN(Number(rawPaidCell)) ? Number(rawPaidCell) : '';
        const parsedMrp = rawMrpCell !== '' && rawMrpCell !== null && !Number.isNaN(Number(rawMrpCell)) ? Number(rawMrpCell) : '';

        const unitObj = {
          batteryModel: rawModel || 'Battery',
          serialNumber: rawSerial,
          brand: String(valAt(r, 'brand') || '').trim() || modelMeta?.brand || 'Exide',
          capacityAh: String(valAt(r, 'capacityAh') || '').trim(),
          warranty: effectiveWarranty,
          paidAmount: parsedPaid,
          mrp: parsedMrp !== '' ? parsedMrp : parsedPaid,
          exideTicketNo: String(valAt(r, 'exideTicketNo') || '').trim().toUpperCase(),
          replacementBatterySerial: cleanPhoneCell(valAt(r, 'replacementBatterySerial'), true).toUpperCase(),
          replacementBatterySaleDate: formatExcelDateCell(valAt(r, 'replacementBatterySaleDate'))
        };

        if (rawChalan && chalanGroupIdx.has(rawChalan)) {
          grouped[chalanGroupIdx.get(rawChalan)].batteries.push(unitObj);
        } else {
          const rec = {
            chalanNumber: rawChalan,
            billNumber: rawBill,
            saleDate: formatExcelDateCell(valAt(r, 'saleDate')),
            customerName: rawCustomer,
            customerPhone: cleanPhoneCell(valAt(r, 'customerPhone'), cleanNaPhone),
            customerAddress: String(valAt(r, 'customerAddress') || '').trim(),
            batteryFitment: cleanFitmentCell(valAt(r, 'batteryFitment'), stripFitmentPrefix),
            vehicleType: String(valAt(r, 'vehicleType') || '').trim(),
            vehicleModel: String(valAt(r, 'vehicleModel') || '').trim(),
            vehicleNumber: String(valAt(r, 'vehicleNumber') || '').trim().toUpperCase(),
            batteries: [unitObj]
          };
          if (rawChalan) chalanGroupIdx.set(rawChalan, grouped.length);
          grouped.push(rec);
        }
      }
      return grouped;
    }

    // Mode === 'bill': group multi-line items sharing an explicit Invoice / Bill #
    const groupedBills = [];
    const billGroupIdx = new Map();

    for (const r of activeSheet.rows) {
      const invNum = String(valAt(r, 'invoiceNumber') || '').trim().toUpperCase();
      const customerName = String(valAt(r, 'customerName') || '').trim();
      const partCode = String(valAt(r, 'partCode') || '').trim();
      const description = String(valAt(r, 'description') || partCode || '').trim();

      if (!invNum && !customerName && !partCode && !description) continue;

      const qty = Math.max(1, Number(valAt(r, 'qty')) || 1);
      const rawTotal = valAt(r, 'total');
      const rawRate = valAt(r, 'rate');
      const total = rawTotal !== '' ? Number(rawTotal) || 0 : (qty * (Number(rawRate) || 0));
      const rate = rawRate !== '' ? Number(rawRate) || 0 : (total / qty);
      const gstRaw = String(valAt(r, 'gst') || '').trim();
      const gst = gstRaw ? (gstRaw.endsWith('%') ? gstRaw : `${gstRaw}%`) : defaultGst;

      const itemObj = {
        partCode: partCode || description || 'ITEM',
        description: description || partCode || 'Imported Item',
        qty,
        rate: Number(rate.toFixed(2)),
        gst,
        total: Number(total.toFixed(2))
      };

      if (invNum && billGroupIdx.has(invNum)) {
        groupedBills[billGroupIdx.get(invNum)].items.push(itemObj);
      } else {
        const rec = {
          invoiceNumber: invNum,
          chalanNumber: String(valAt(r, 'chalanNumber') || '').trim().toUpperCase(),
          docType: defaultDocType,
          documentDate: formatExcelDateCell(valAt(r, 'documentDate')),
          customerName: customerName || 'Cash Customer',
          customerPhone: cleanPhoneCell(valAt(r, 'customerPhone'), cleanNaPhone),
          customerAddress: String(valAt(r, 'customerAddress') || '').trim(),
          vehicleType: cleanFitmentCell(valAt(r, 'vehicleType'), stripFitmentPrefix),
          vehicleModel: String(valAt(r, 'vehicleModel') || '').trim(),
          vehicleNumber: String(valAt(r, 'vehicleNumber') || '').trim().toUpperCase(),
          paymentMode: String(valAt(r, 'paymentMode') || 'CASH').trim().toUpperCase() || 'CASH',
          paymentStatus: String(valAt(r, 'paymentStatus') || (defaultDocType === 'ESTIMATE' ? 'ESTIMATE' : 'PAID')).trim().toUpperCase(),
          items: [itemObj]
        };
        if (invNum) billGroupIdx.set(invNum, groupedBills.length);
        groupedBills.push(rec);
      }
    }
    return groupedBills;
  }, [activeSheet, columnMap, mode, stripFitmentPrefix, cleanNaPhone, defaultDocType, defaultGst, fetchWarrantyFromModel, defaultWarranty, useBillAsChalan, catalogModelWarrantyMap]);

  const handleConfirmImport = async () => {
    if (preparedRecords.length === 0) return;
    setImporting(true);
    setErrorMsg('');
    try {
      const res = mode === 'bill'
        ? await importInvoicesApi({
            rows: preparedRecords,
            defaultDocType,
            skipDuplicates
          })
        : await importBatteryChalansApi({
            rows: preparedRecords,
            skipDuplicates,
            fetchWarrantyFromModel,
            defaultWarranty: defaultWarranty.trim()
          });
      setImportResult(res);
      if (onImportSuccess) await onImportSuccess(res);
    } catch (err) {
      setErrorMsg('Import failed: ' + (err.message || String(err)));
    } finally {
      setImporting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div {...backdropCloseProps(onClose)} className="fixed inset-0 z-[70] flex items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-3 sm:p-4 animate-pop print:hidden">
      <div className="bg-white rounded-3xl shadow-elevated border border-zinc-200 w-full max-w-5xl max-h-[92vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between bg-zinc-900 text-white shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-600 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4 text-white" />
            </div>
            <div>
              <h3 className="text-sm font-black">
                {mode === 'bill' ? 'Import Bills / Estimates from Excel or CSV' : 'Import Battery Chalans from Excel or CSV'}
              </h3>
              <p className="text-[11px] text-zinc-300">
                Supports multi-sheet Excel workbooks, Excel serial dates, and flexible column mapping
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-zinc-400 hover:text-white rounded-lg cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
          {/* File Upload Strip */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-zinc-50 border border-dashed border-zinc-300 rounded-2xl p-4">
            <div className="flex items-center gap-3 min-w-0">
              <UploadCloud className="w-6 h-6 text-emerald-600 shrink-0" />
              <div className="min-w-0">
                <div className="font-bold text-zinc-900 truncate">
                  {fileName ? `Loaded: ${fileName}` : 'Choose an .xlsx, .xls, or .csv file'}
                </div>
                <div className="text-[11px] text-zinc-500">
                  {activeSheet
                    ? `${activeSheet.name} • ${activeSheet.headers.length} columns • ${activeSheet.rows.length.toLocaleString('en-IN')} non-empty rows`
                    : 'Columns are auto-matched and previewed before saving'}
                </div>
              </div>
            </div>
            <label className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white font-bold rounded-xl cursor-pointer inline-flex items-center justify-center gap-1.5 shrink-0">
              <UploadCloud className="w-3.5 h-3.5" />
              <span>{fileName ? 'Change File' : 'Browse Excel / CSV'}</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileChosen(f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-800 font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {importResult && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 font-bold flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Import Complete: {importResult.importedCount.toLocaleString('en-IN')} imported
                  {importResult.skippedCount > 0 ? `, ${importResult.skippedCount.toLocaleString('en-IN')} duplicate(s) skipped` : ''}.
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[11px] cursor-pointer"
              >
                Done
              </button>
            </div>
          )}

          {/* Sheet Selector + Import Options */}
          {sheets.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-zinc-200 rounded-2xl p-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-zinc-500 text-[10px] uppercase mr-1">Workbook Sheets:</span>
                  {sheets.map(s => (
                    <button
                      key={s.name}
                      type="button"
                      disabled={s.rows.length === 0}
                      onClick={() => handleSelectSheet(s)}
                      className={`px-2.5 py-1 rounded-lg font-bold text-[11px] border cursor-pointer transition disabled:opacity-40 disabled:cursor-not-allowed ${
                        selectedSheetName === s.name
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
                      }`}
                    >
                      {s.name} ({s.rows.length.toLocaleString('en-IN')})
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowMapper(v => !v)}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-lg font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>{showMapper ? 'Hide Column Mapping' : 'Edit Column Mapping'}</span>
                  {showMapper ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                </button>
              </div>

              {/* Quick Cleanup & Default Options */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-zinc-50 border border-zinc-200 rounded-2xl p-3">
                <label className="flex items-center gap-2 font-semibold text-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={skipDuplicates}
                    onChange={(e) => setSkipDuplicates(e.target.checked)}
                    className="w-3.5 h-3.5 rounded"
                  />
                  <span>Skip Duplicate {mode === 'bill' ? 'Bill #' : 'Serial / Chalan #'}</span>
                </label>

                <label className="flex items-center gap-2 font-semibold text-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cleanNaPhone}
                    onChange={(e) => setCleanNaPhone(e.target.checked)}
                    className="w-3.5 h-3.5 rounded"
                  />
                  <span>Clear "NA" Phones</span>
                </label>

                <label className="flex items-center gap-2 font-semibold text-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stripFitmentPrefix}
                    onChange={(e) => setStripFitmentPrefix(e.target.checked)}
                    className="w-3.5 h-3.5 rounded"
                  />
                  <span>Clean Fitment Prefix (TR - Tractor → Tractor)</span>
                </label>

                {mode === 'chalan' ? (
                  <div className="sm:col-span-3 space-y-2.5 pt-2 border-t border-zinc-200/80">
                    <div className="flex flex-wrap items-center gap-4">
                      <label className="flex items-center gap-2 font-semibold text-zinc-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={fetchWarrantyFromModel}
                          onChange={(e) => setFetchWarrantyFromModel(e.target.checked)}
                          className="w-3.5 h-3.5 rounded"
                        />
                        <span>Fetch Warranty from Matching Battery Model</span>
                      </label>

                      <label className="flex items-center gap-2 font-semibold text-blue-900 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={useBillAsChalan}
                          onChange={(e) => setUseBillAsChalan(e.target.checked)}
                          className="w-3.5 h-3.5 rounded"
                        />
                        <span>Use Sheet Bill # as Chalan # (Auto-increment Bill # E-1, E-2...)</span>
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-zinc-700 text-[11px]">Optional Default Warranty (if model doesn&apos;t match):</span>
                      <input
                        type="text"
                        value={defaultWarranty}
                        onChange={(e) => setDefaultWarranty(e.target.value)}
                        placeholder="Leave blank (add manually at Claim)"
                        className="w-64 bg-white border border-zinc-300 rounded-lg px-2.5 py-1 font-mono font-bold text-purple-900 text-xs"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="sm:col-span-3 flex flex-wrap items-center gap-4 pt-2 border-t border-zinc-200/80">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-zinc-700 text-[11px]">Import As:</span>
                      <select
                        value={defaultDocType}
                        onChange={(e) => setDefaultDocType(e.target.value)}
                        className="bg-white border border-zinc-300 rounded-lg px-2.5 py-1 font-bold text-zinc-900"
                      >
                        <option value="BILL">Tax Bills (INV-)</option>
                        <option value="ESTIMATE">Estimates (EST-)</option>
                      </select>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-zinc-700 text-[11px]">Default GST %:</span>
                      <select
                        value={defaultGst}
                        onChange={(e) => setDefaultGst(e.target.value)}
                        className="bg-white border border-zinc-300 rounded-lg px-2.5 py-1 font-bold text-zinc-900"
                      >
                        <option value="0%">0%</option>
                        <option value="5%">5%</option>
                        <option value="12%">12%</option>
                        <option value="18%">18%</option>
                        <option value="28%">28%</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>

              {/* Column Mapping Grid */}
              {showMapper && activeSheet && activeSheet.headers.length > 0 && (
                <div className="bg-white border border-zinc-200 rounded-2xl p-3 space-y-2">
                  <div className="text-[11px] font-extrabold text-zinc-800 uppercase tracking-wide">
                    Map Excel Columns → App Fields
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {fieldDefs.map(f => (
                      <div key={f.key} className="bg-zinc-50 border border-zinc-200 rounded-xl p-2 space-y-1">
                        <label className="block text-[10px] font-bold text-zinc-600">{f.label}</label>
                        <select
                          value={columnMap[f.key] ?? ''}
                          onChange={(e) => setColumnMap(prev => ({
                            ...prev,
                            [f.key]: e.target.value === '' ? undefined : Number(e.target.value)
                          }))}
                          className="w-full bg-white border border-zinc-300 rounded-lg px-2 py-1 text-[11px] font-semibold text-zinc-900"
                        >
                          <option value="">
                            {f.key === 'billNumber'
                              ? '-- Auto Increment (E-1, E-2...) --'
                              : f.key === 'chalanNumber'
                              ? '-- Auto Increment (CH-1, CH-2...) --'
                              : f.key === 'invoiceNumber'
                              ? '-- Auto Increment (INV / EST) --'
                              : f.key === 'warranty'
                              ? '-- Lookup / Add at Claim --'
                              : f.key === 'paidAmount'
                              ? '-- Leave Empty (Manual later) --'
                              : '-- Ignore --'}
                          </option>
                          {activeSheet.headers.map((h, idx) => (
                            <option key={idx} value={idx}>{h}</option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Preview Table */}
              {preparedRecords.length > 0 && (
                <div className="border border-zinc-200 rounded-2xl overflow-hidden bg-white">
                  <div className="px-4 py-2 bg-zinc-50 border-b border-zinc-200 flex items-center justify-between text-[11px]">
                    <span className="font-extrabold text-zinc-800">
                      Preview (first {Math.min(10, preparedRecords.length)} of {preparedRecords.length.toLocaleString('en-IN')} {mode === 'bill' ? 'bills' : 'chalans'})
                    </span>
                    <span className="font-mono text-zinc-500">Excel serial dates auto-converted to DD/MM/YYYY</span>
                  </div>
                  <div className="overflow-x-auto max-h-56">
                    {mode === 'chalan' ? (
                      <table className="w-full text-left border-collapse text-[11px]">
                        <thead className="bg-zinc-100/80 text-zinc-600 font-bold uppercase text-[10px]">
                          <tr>
                            <th className="py-2 px-3">Chalan #</th>
                            <th className="py-2 px-3">Bill #</th>
                            <th className="py-2 px-3">Date</th>
                            <th className="py-2 px-3">Customer</th>
                            <th className="py-2 px-3">Mobile</th>
                            <th className="py-2 px-3">Model</th>
                            <th className="py-2 px-3">Serial #</th>
                            <th className="py-2 px-3">Warranty</th>
                            <th className="py-2 px-3">Fitment</th>
                            <th className="py-2 px-3 text-right">Paid (₹)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100 font-mono">
                          {preparedRecords.slice(0, 10).map((rec, idx) => {
                            const u = rec.batteries?.[0] || {};
                            return (
                              <tr key={idx} className="hover:bg-zinc-50">
                                <td className="py-1.5 px-3 text-blue-700 font-bold">{rec.chalanNumber || 'Auto CH-'}</td>
                                <td className="py-1.5 px-3">{rec.billNumber || 'Auto E-'}</td>
                                <td className="py-1.5 px-3">{rec.saleDate || 'Today'}</td>
                                <td className="py-1.5 px-3 font-sans font-semibold">{rec.customerName || '—'}</td>
                                <td className="py-1.5 px-3">{rec.customerPhone || '—'}</td>
                                <td className="py-1.5 px-3 font-bold">{u.batteryModel}{rec.batteries.length > 1 ? ` (+${rec.batteries.length - 1})` : ''}</td>
                                <td className="py-1.5 px-3">{u.serialNumber || '—'}</td>
                                <td className="py-1.5 px-3">
                                  {u.warranty
                                    ? <span className="text-purple-800 font-bold">{u.warranty}</span>
                                    : <span className="text-zinc-400 font-sans italic">Manual at Claim</span>}
                                </td>
                                <td className="py-1.5 px-3 font-sans">{rec.batteryFitment || '—'}</td>
                                <td className="py-1.5 px-3 text-right font-bold text-emerald-700">
                                  {u.paidAmount !== '' && Number(u.paidAmount) > 0 ? `₹${u.paidAmount}` : '—'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    ) : (
                      <table className="w-full text-left border-collapse text-[11px]">
                        <thead className="bg-zinc-100/80 text-zinc-600 font-bold uppercase text-[10px]">
                          <tr>
                            <th className="py-2 px-3">Bill / Est #</th>
                            <th className="py-2 px-3">Date</th>
                            <th className="py-2 px-3">Customer</th>
                            <th className="py-2 px-3">Phone</th>
                            <th className="py-2 px-3">Items</th>
                            <th className="py-2 px-3 text-right">Total (₹)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100 font-mono">
                          {preparedRecords.slice(0, 10).map((rec, idx) => {
                            const sum = (rec.items || []).reduce((a, b) => a + (Number(b.total) || 0), 0);
                            return (
                              <tr key={idx} className="hover:bg-zinc-50">
                                <td className="py-1.5 px-3 text-blue-700 font-bold">{rec.invoiceNumber || `Auto ${rec.docType === 'ESTIMATE' ? 'EST-' : 'INV-'}`}</td>
                                <td className="py-1.5 px-3">{rec.documentDate || 'Today'}</td>
                                <td className="py-1.5 px-3 font-sans font-semibold">{rec.customerName}</td>
                                <td className="py-1.5 px-3">{rec.customerPhone || '—'}</td>
                                <td className="py-1.5 px-3 font-sans">
                                  {(rec.items || []).map(it => `${it.partCode}×${it.qty}`).join(', ')}
                                </td>
                                <td className="py-1.5 px-3 text-right font-bold text-emerald-700">₹{sum}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-zinc-100 bg-zinc-50 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <span className="text-zinc-500 font-medium">
            {preparedRecords.length > 0
              ? `Ready to import ${preparedRecords.length.toLocaleString('en-IN')} ${mode === 'bill' ? 'bill(s)' : 'chalan(s)'}`
              : 'Select a valid Excel or CSV file to preview records'}
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-zinc-200 rounded-xl font-semibold text-zinc-600 hover:bg-white cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              data-ssm-save-btn="1"
              disabled={preparedRecords.length === 0 || importing}
              onClick={handleConfirmImport}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              {importing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <UploadCloud className="w-3.5 h-3.5" />}
              <span>
                {importing
                  ? 'Importing...'
                  : `Import ${preparedRecords.length > 0 ? preparedRecords.length.toLocaleString('en-IN') : ''} ${mode === 'bill' ? 'Bills' : 'Chalans'}`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
