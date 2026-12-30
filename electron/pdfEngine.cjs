const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

let pdfjsLibPromise = null;
async function getPdfJs() {
  if (!pdfjsLibPromise) {
    pdfjsLibPromise = import('pdfjs-dist/legacy/build/pdf.mjs');
  }
  return pdfjsLibPromise;
}

// Keyword lists for Excel/CSV & PDF Header Classification
const partCodeKeywords = [
  'part code', 'part no', 'part number', 'part #', 'item code', 'item no',
  'item size', 'tyre size', 'tire size', 'size',
  'material no', 'material code', 'partcode', 'product code', 'catalog no',
  'battery type', 'exide code', 'model no', 'model code', 'sku', 'cat no', 'sap code'
];
const ndpKeywords = [
  'ndp', 'net dealer price', 'dealer price', 'dlr price', 'dlr rate',
  'purchase price', 'cost price', 'cost', 'dp', 'unit price', 'purchase rate',
  'cost (ndp)', 'purchase price (ndp)', 'billing price', 'billing rate',
  'dealer billing', 'dealer billing price', 'dealer landing', 'dealer landing price',
  'dealer net price', 'dealer rate', 'basic price', 'basic rate', 'landing price',
  'dealer net', 'trade price'
];
const mrpKeywords = [
  'mrp', 'mrcp', 'm.r.p.', 'm.r.p', 'm.r.c.p.', 'm.r.c.p',
  'maximum retail price', 'max retail price', 'retail price',
  'maximum recommended consumer price', 'max recommended consumer price', 'consumer price',
  'resale price', 'resale prices', 'rcp', 'rcp rate',
  'list price', 'retail rate', 'selling mrp', 'retail price (mrp)', 'mrcp incl'
];
const hsnKeywords = ['hsn', 'hsn code', 'sac', 'tariff', 'hsn/sac'];
const gstKeywords = ['gst', 'gst%', 'gst rate', 'tax', 'tax%', 'igst', 'tax rate'];
const oldSkuKeywords = ['old sku', 'old part', 'previous part', 'old code', 'replaced part', 'old no', 'prev sku', 'old part no', 'old part code'];
const warrantyKeywords = ['warranty', 'warr', 'guarantee', 'guar', 'pro-rata', 'prorata', 'free+pro', 'warranty period', 'warr.'];
const serialKeywords = ['sr no', 'sr. no', 'sr.no', 's.no', 's no', 'sl no', 'sl.no', 'serial no', 'serial number', 'sr #'];

function normalizeHeaderToken(text) {
  return String(text || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function isWholeOrContainsKeyword(lower, keywords) {
  return keywords.some(k => {
    if (k.length <= 2) {
      return new RegExp(`(^|[^a-z0-9])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i').test(lower);
    }
    return lower === k || lower.includes(k);
  });
}

function classifyHeaderText(text) {
  const lower = normalizeHeaderToken(text);
  if (!lower) return 'unknown';

  // Serial number columns must NOT be classified as part codes
  if (serialKeywords.some(k => lower === k || lower.replace(/\./g, '') === k.replace(/\./g, ''))) {
    return 'serialSkip';
  }
  if (/^(sr\.?|s\.?\s*no\.?|sl\.?\s*no\.?|serial\s*(no\.?|#)?)$/i.test(lower)) {
    return 'serialSkip';
  }
  if (oldSkuKeywords.some(k => lower === k || lower.includes(k))) return 'oldSku';
  if (/^(ah(\s*\/\s*va)?|va|capacity(\s*\(?ah\)?)?|ampere(\s*hour)?)$/i.test(lower)) return 'capacityAh';
  if (isWholeOrContainsKeyword(lower, warrantyKeywords)) return 'warranty';
  // Check dealer/net/billing/landing before generic 'list price' inside mrpKeywords
  if (/(dealer|dlr|net|purchase|billing|landing|trade|basic)\s+(list\s+)?(price|rate)/.test(lower)) return 'ndp';
  if (isWholeOrContainsKeyword(lower, mrpKeywords)) return 'mrp';
  if (isWholeOrContainsKeyword(lower, ndpKeywords)) return 'ndp';
  if (isWholeOrContainsKeyword(lower, gstKeywords)) return 'gst';
  if (isWholeOrContainsKeyword(lower, hsnKeywords)) return 'hsn';
  if (
    lower.includes('desc') ||
    lower.includes('particular') ||
    lower.includes('application') ||
    lower.includes('product name') ||
    lower.includes('item name') ||
    (lower.includes('material') && !lower.includes('no') && !lower.includes('code')) ||
    (lower.includes('name') && !lower.includes('part no'))
  ) {
    return 'description';
  }
  if (lower.includes('series') || lower.includes('category')) {
    return 'series';
  }
  if (isWholeOrContainsKeyword(lower, partCodeKeywords) || /\btype\b|\bmodel\b/i.test(lower)) {
    return 'partCode';
  }
  return 'extra';
}

/**
 * Deterministic Battery / Automotive Warranty Parser.
 * Parses formats like "45G + 20P", "45G+20P", "36F + 24P", "48M", "60 Months".
 * Returns raw display string + parsed breakdown.
 */
function parseWarrantyString(rawVal) {
  const raw = String(rawVal || '').trim().replace(/\s+/g, ' ');
  if (!raw) return { raw: '', totalMonths: null, prorataMonths: null };

  // Pattern: e.g. "45G + 20P" or "36F+12P" or "45 + 20P"
  const comboMatch = raw.match(/(\d+)\s*[GMF]?\s*\+\s*(\d+)\s*P?/i);
  if (comboMatch) {
    return {
      raw,
      totalMonths: Number(comboMatch[1]),
      prorataMonths: Number(comboMatch[2])
    };
  }

  // Single months: e.g. "48M", "36 Months", "24M Warranty"
  const singleMatch = raw.match(/^(\d+)\s*(?:m|mo|mos|months?|g|f)?$/i);
  if (singleMatch) {
    return {
      raw,
      totalMonths: Number(singleMatch[1]),
      prorataMonths: 0
    };
  }

  return { raw, totalMonths: null, prorataMonths: null };
}

function parsePriceNumber(val) {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const s = String(val || '').trim();
  if (!s) return 0;
  // Never turn warranty notations like "45G + 20P" or "45F+20P" into prices
  if (/\d+\s*[GMFP]\s*\+/i.test(s)) return 0;
  // Strip currency tokens and trailing parenthetical tax annotations like "(Incl. GST)"
  const stripped = s
    .replace(/\([^)]*(?:gst|tax|incl|excl|mrp|ndp|dp|rs|inr)[^)]*\)/gi, '')
    .replace(/^(?:rs\.?|inr|₹)\s*/i, '')
    .replace(/\s*(?:rs\.?|inr|₹)$/i, '')
    .replace(/,/g, '')
    .trim();
  if (!/^[\d]+(?:\.\d+)?$/.test(stripped)) {
    const leadingNum = stripped.match(/^\d+(?:\.\d+)?/);
    // Reject pure text/model codes with mixed letters except trailing unit/tax markers
    if (!leadingNum || /[A-Za-z]{2,}/.test(stripped.replace(/\b(?:incl|excl|gst|tax|only|rs|inr|ea|pc|pcs|nos)\b/gi, ''))) {
      return 0;
    }
    return parseFloat(leadingNum[0]) || 0;
  }
  return parseFloat(stripped) || 0;
}

function parseGstValue(rawVal, defaultFallback = '18%') {
  if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') return defaultFallback;
  // Excel/SheetJS converts percentage cells like "18%" into decimal numbers (e.g. 0.18)
  if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
    if (rawVal > 0 && rawVal < 1) {
      const pct = Math.round(rawVal * 10000) / 100;
      return `${pct}%`;
    }
    return `${rawVal}%`;
  }
  const rawGst = String(rawVal).trim();
  if (rawGst.toLowerCase().includes('nil') || rawGst.toLowerCase().includes('exempt')) return '0%';
  const pctMatch = rawGst.match(/\d+(?:\.\d+)?/);
  return pctMatch ? `${pctMatch[0]}%` : defaultFallback;
}

/**
 * Resolves final items + metadata from normalized tabular rows & columns,
 * applying any user columnMap / customFieldMap cleanly.
 */
function applyColumnSplitsToGrid(origHeaders, origRows, columnSplits = []) {
  if (!Array.isArray(columnSplits) || columnSplits.length === 0) {
    return { headers: origHeaders, rows: origRows };
  }

  let headers = [...origHeaders];
  let rows = origRows.map(r => [...r]);

  // Process strictly in user click order (FIFO) so each colIndex matches the column shown on screen when clicked
  const orderedSplits = columnSplits
    .filter(s => s && Number.isInteger(Number(s.colIndex)) && Number(s.colIndex) >= 0);

  for (const splitSpec of orderedSplits) {
    const idx = Number(splitSpec.colIndex);
    if (idx < 0 || idx >= headers.length) continue;
    const mode = splitSpec.mode || 'FIRST_TOKEN';
    const baseName = headers[idx] || `Col ${idx + 1}`;

    let maxParts = 2;
    const splitValuesPerRow = rows.map(r => {
      const cell = String(r?.[idx] ?? '').trim();
      if (!cell) return ['', ''];
      if (mode === 'WHITESPACE') {
        const parts = cell.includes('\t')
          ? cell.split('\t').map(s => s.trim())
          : cell.split(/\s{2,}/).map(s => s.trim());
        const out = parts.filter((_, pi) => pi === 0 || parts[pi] !== '');
        if (out.length > maxParts) maxParts = Math.min(out.length, 6);
        return out;
      }
      // Default FIRST_TOKEN: separate first token (code/size) from remaining text
      const sp = cell.match(/^(\S+)\s+(.+)$/);
      return sp ? [sp[1].trim(), sp[2].trim()] : [cell, ''];
    });

    const newColHeaders = Array.from({ length: maxParts }, (_, k) =>
      k === 0 ? `${baseName} (Part 1)` : `${baseName} (Part ${k + 1})`
    );
    headers.splice(idx, 1, ...newColHeaders);
    rows = rows.map((r, ri) => {
      const padded = Array.from({ length: maxParts }, (_, k) => splitValuesPerRow[ri][k] || '');
      const copy = [...r];
      while (copy.length < headers.length - (maxParts - 1)) copy.push('');
      copy.splice(idx, 1, ...padded);
      return copy;
    });
  }

  return { headers, rows };
}

function buildParsedResultFromGrid({
  headers: rawHeaders,
  rows: rawRows, // array of string arrays matching headers length
  filename,
  docTitle,
  totalPages = 1,
  unparsedLines = [],
  headerRowText = '',
  customMapping = null
}) {
  const { headers, rows } = applyColumnSplitsToGrid(rawHeaders, rawRows, customMapping?.columnSplits);
  const maxCols = Math.max(headers.length, ...rows.map(r => r.length), 0);
  const normHeaders = Array.from({ length: maxCols }, (_, i) => String(headers[i] || '').trim() || `Column ${i + 1}`);

  // Auto-detect semantic roles per column (prefer net/landing cost over gross billing price)
  let partCol = -1, oldSkuCol = -1, descCol = -1, warrantyCol = -1;
  let ndpCol = -1, ndpScore = -1, mrpCol = -1, gstCol = -1, hsnCol = -1;

  for (let c = 0; c < normHeaders.length; c++) {
    const hLower = normalizeHeaderToken(normHeaders[c]);
    const role = classifyHeaderText(normHeaders[c]);
    if (role === 'partCode' && partCol === -1) partCol = c;
    else if (role === 'oldSku' && oldSkuCol === -1) oldSkuCol = c;
    else if (role === 'description' && descCol === -1) descCol = c;
    else if (role === 'warranty' && warrantyCol === -1) warrantyCol = c;
    else if (role === 'ndp') {
      // Strongly prefer Net / Landing cost over gross Billing price (e.g. BKT PDFs)
      const score = /landing|net\s*(dealer|price|rate|cost)|after\s*disc/i.test(hLower) ? 10
        : /\b(ndp|tip|dlr|dealer\s*price|purchase|cost)\b/i.test(hLower) && !/billing|gross/i.test(hLower) ? 8
        : 4;
      if (score > ndpScore) {
        ndpScore = score;
        ndpCol = c;
      }
    }
    else if (role === 'mrp' && mrpCol === -1) mrpCol = c;
    else if (role === 'gst' && gstCol === -1) gstCol = c;
    else if (role === 'hsn' && hsnCol === -1) hsnCol = c;
  }

  // Fallbacks if minimal headerless grid
  if (partCol === -1 && normHeaders.length > 0) {
    const firstNonSerial = normHeaders.findIndex(h => classifyHeaderText(h) !== 'serialSkip');
    partCol = firstNonSerial !== -1 ? firstNonSerial : 0;
  }
  if (descCol === -1) {
    const partSample = String(rows.find(r => r?.[partCol])?.[partCol] || '').trim();
    const partLooksDescriptive = /\s/.test(partSample) && partSample.length >= 10;
    if (partLooksDescriptive) {
      // Tyre / size lists without a separate description column (e.g. BKT "ITEM SIZE")
      descCol = partCol;
    } else {
      const candidate = normHeaders.findIndex((h, idx) => {
        if ([partCol, oldSkuCol, warrantyCol, ndpCol, mrpCol, gstCol, hsnCol].includes(idx)) return false;
        const role = classifyHeaderText(h);
        return role !== 'serialSkip' && role !== 'capacityAh' && role !== 'series';
      });
      if (candidate !== -1) {
        descCol = candidate;
      }
    }
  }

  const fileColumns = normHeaders.map((name, c) => {
    let sample = '';
    for (let r = 0; r < Math.min(rows.length, 12); r++) {
      const val = rows[r]?.[c];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        sample = String(val).trim();
        break;
      }
    }
    return { index: c, name, sample };
  });

  const detectedMapping = {
    partCode: partCol,
    oldSku: oldSkuCol,
    description: descCol,
    warranty: warrantyCol,
    ndp: ndpCol,
    mrp: mrpCol,
    gst: gstCol,
    hsn: hsnCol
  };

  const hasExplicitColMap = Boolean(customMapping && customMapping.columnMap);
  if (hasExplicitColMap) {
    const cm = customMapping.columnMap;
    const resolveCol = (val, fallback) => {
      if (val === undefined) return fallback;
      if (val === null || val === '' || Number(val) < 0) return -1;
      const num = Number(val);
      return Number.isNaN(num) ? fallback : num;
    };
    partCol = resolveCol(cm.partCode, partCol);
    oldSkuCol = resolveCol(cm.oldSku, oldSkuCol);
    descCol = resolveCol(cm.description, descCol);
    warrantyCol = resolveCol(cm.warranty, warrantyCol);
    ndpCol = resolveCol(cm.ndp, ndpCol);
    mrpCol = resolveCol(cm.mrp, mrpCol);
    gstCol = resolveCol(cm.gst, gstCol);
    hsnCol = resolveCol(cm.hsn, hsnCol);
  }

  const customFieldMap = customMapping?.customFieldMap || {};
  const compositeCols = Array.isArray(customMapping?.compositePartCodeCols)
    ? customMapping.compositePartCodeCols.map(Number).filter(n => !Number.isNaN(n) && n >= 0)
    : [];
  const compositeSeparator = customMapping?.compositeSeparator !== undefined ? String(customMapping.compositeSeparator) : '-';
  const compositePrefix = customMapping?.compositePrefix ? String(customMapping.compositePrefix).trim() : '';
  const hasCompositePartCode = compositeCols.length >= 2;
  const isMrpFirst = (mrpCol !== -1 && ndpCol !== -1 && mrpCol < ndpCol);
  const shouldSwap = !hasExplicitColMap && Boolean(customMapping?.swapPrices);

  const items = [];
  const seenCodes = new Set();
  const duplicateCodes = new Set();

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.length === 0) continue;

    let rawCode = '';
    if (hasCompositePartCode) {
      const joined = compositeCols
        .map(ci => String(row[ci] || '').trim().replace(/\s+/g, ' '))
        .filter(Boolean)
        .join(compositeSeparator);
      rawCode = compositePrefix ? `${compositePrefix}${joined ? compositeSeparator + joined : ''}` : joined;
    } else {
      rawCode = partCol !== -1 ? String(row[partCol] || '').trim().replace(/\s+/g, ' ') : '';
    }
    if (!rawCode) continue;
    const codeLower = rawCode.toLowerCase().trim();
    // Skip summary/header footer lines without dropping real SKUs like TOTAL-OIL-1L or RAMPAGE-TYRE
    if (
      /^(grand\s+)?(sub\s+)?total\b|^page\s+\d+|^sr\.?\s*no\.?$|^s\.?\s*no\.?$/.test(codeLower) ||
      /\bpage\s+\d+\s+of\s+\d+\b/.test(codeLower)
    ) {
      continue;
    }

    const description = (descCol !== -1 && row[descCol]) ? String(row[descCol]).trim() : `Part ${rawCode}`;
    let ndp = ndpCol !== -1 ? parsePriceNumber(row[ndpCol]) : 0;
    let mrp = mrpCol !== -1 ? parsePriceNumber(row[mrpCol]) : 0;

    if (shouldSwap && mrp > 0 && ndp > 0) {
      const tmp = ndp; ndp = mrp; mrp = tmp;
    }

    // Only auto-correct swapped prices when user has NOT explicitly locked column mapping AND neither header was clearly matched
    if (!hasExplicitColMap && mrp > 0 && ndp > mrp && !(ndpCol !== -1 && mrpCol !== -1 && headers[ndpCol] && headers[mrpCol] && classifyHeaderText(headers[ndpCol]) === 'ndp' && classifyHeaderText(headers[mrpCol]) === 'mrp')) {
      const tmp = ndp; ndp = mrp; mrp = tmp;
    }

    // Skip rows with zero prices across both columns if they look like stray text lines
    if (ndp === 0 && mrp === 0 && rawCode.includes(' ')) continue;

    // Optional Auto-NDP from MRP when supplier list (e.g. Exide Consumer MRCP) omits NDP
    const autoDisc = Number(customMapping?.autoNdpDiscountPct);
    if (ndp === 0 && mrp > 0 && !Number.isNaN(autoDisc) && autoDisc > 0 && autoDisc < 100) {
      ndp = Number((mrp * (1 - autoDisc / 100)).toFixed(2));
    }

    // Warranty
    const rawWarranty = (warrantyCol !== -1 && row[warrantyCol]) ? String(row[warrantyCol]).trim() : '';
    const parsedWarranty = rawWarranty ? parseWarrantyString(rawWarranty) : null;

    // HSN
    let hsn = (hsnCol !== -1 && row[hsnCol]) ? String(row[hsnCol]).replace(/[^0-9]/g, '') : '';
    if (customMapping?.hsnMode === 'NONE' && hsnCol === -1) {
      hsn = '';
    } else if (customMapping?.hsnMode === 'FIXED_DEFAULT' || (!hsn && !hasExplicitColMap)) {
      hsn = customMapping?.defaultHsn || '84329090';
    } else if (!hsn && customMapping?.defaultHsn) {
      hsn = customMapping.defaultHsn;
    }

    // GST: Never silently invent 18% when no GST column exists unless user explicitly selected a GST slab
    const fallbackGst = (customMapping?.defaultGst && String(customMapping.defaultGst).trim()) ? String(customMapping.defaultGst).trim() : '0%';
    let gst = gstCol !== -1 ? parseGstValue(row[gstCol], fallbackGst) : fallbackGst;
    if (customMapping?.gstMode === 'FIXED_18') gst = '18%';
    else if (customMapping?.gstMode === 'FIXED_5') gst = '5%';
    else if (customMapping?.gstMode === 'FIXED_28') gst = '28%';
    else if (customMapping?.gstMode === 'ZERO' || customMapping?.gstMode === 'NONE') gst = '0%';
    else if (customMapping?.gstMode === 'CUSTOM_FIXED' && customMapping?.defaultGst) gst = customMapping.defaultGst;

    const oldSku = (oldSkuCol !== -1 && row[oldSkuCol]) ? String(row[oldSkuCol]).trim().toUpperCase() : null;

    // Extra / custom mapped fields
    const customFields = {};
    for (const [customColId, fileIdx] of Object.entries(customFieldMap)) {
      if (fileIdx !== null && fileIdx !== undefined && Number(fileIdx) >= 0) {
        const val = row[Number(fileIdx)];
        if (val !== undefined && val !== null && String(val).trim() !== '') {
          customFields[customColId] = String(val).trim();
        }
      }
    }

    if (seenCodes.has(rawCode)) duplicateCodes.add(rawCode);
    seenCodes.add(rawCode);

    const itemObj = {
      partCode: rawCode,
      description,
      hsn: hsn || (hasExplicitColMap && hsnCol === -1 ? '' : '84329090'),
      gst,
      ndp,
      mrp,
      warranty: parsedWarranty?.raw || undefined,
      warrantyMeta: (parsedWarranty && parsedWarranty.totalMonths !== null) ? parsedWarranty : undefined,
      oldSku: oldSku || undefined,
      customFields: Object.keys(customFields).length > 0 ? customFields : undefined,
      currency: 'INR'
    };

    items.push(itemObj);
  }

  const sampleItems = items.slice(0, 120);
  const rawRowsSample = rows.slice(0, 120).map(r =>
    Array.from({ length: maxCols }, (_, idx) => String(r?.[idx] ?? '').trim())
  );

  return {
    success: true,
    extractionMode: customMapping?.extractionMode || 'AUTO',
    metadata: {
      filename: filename || 'Supplier Price List',
      docTitle: docTitle || filename || 'Supplier Price List',
      totalPages,
      totalItems: items.length,
      unparsedCount: unparsedLines.length,
      duplicateCount: duplicateCodes.size,
      headerRowText: headerRowText || normHeaders.join(' | '),
      detectedHeaders: {
        partCode: partCol !== -1 ? 'Matched' : 'Not mapped',
        description: descCol !== -1 ? 'Matched' : 'Not mapped',
        warranty: warrantyCol !== -1 ? 'Matched' : 'Not mapped',
        hsn: hsnCol !== -1 ? 'Matched' : 'Not mapped',
        gst: gstCol !== -1 ? 'Matched' : 'Not mapped',
        ndp: ndpCol !== -1 ? 'Matched' : 'Not mapped',
        mrp: mrpCol !== -1 ? 'Matched' : 'Not mapped',
        oldSku: oldSkuCol !== -1 ? 'Matched' : 'Not mapped'
      },
      hasWarrantyColumn: warrantyCol !== -1,
      isMrpFirst,
      parsedAt: new Date().toISOString()
    },
    fileColumns,
    detectedMapping,
    appliedMapping: {
      partCode: partCol,
      oldSku: oldSkuCol,
      description: descCol,
      warranty: warrantyCol,
      ndp: ndpCol,
      mrp: mrpCol,
      gst: gstCol,
      hsn: hsnCol
    },
    rawRowsSample,
    items,
    sampleItems,
    sampleUnparsed: unparsedLines.slice(0, 10)
  };
}

/**
 * Parses spare parts price list Excel (.xlsx, .xls) or CSV (.csv).
 */
function parseSupplierExcelOrCsv(bufferOrPath, filename = '', customMapping = null) {
  let workbook;
  const lowerName = String(filename || (typeof bufferOrPath === 'string' ? bufferOrPath : '')).toLowerCase();
  const isCsv = lowerName.endsWith('.csv');
  if (typeof bufferOrPath === 'string') {
    if (isCsv) {
      workbook = XLSX.read(fs.readFileSync(bufferOrPath, 'utf8'), { type: 'string' });
    } else {
      workbook = XLSX.readFile(bufferOrPath);
    }
  } else if (isCsv) {
    workbook = XLSX.read(bufferOrPath.toString('utf8'), { type: 'string' });
  } else {
    workbook = XLSX.read(bufferOrPath, { type: 'buffer' });
  }

  // Pick requested sheet or combine all sheets that contain valid header rows
  const requestedSheet = customMapping?.sheetName && workbook.Sheets[customMapping.sheetName]
    ? customMapping.sheetName
    : workbook.SheetNames[0];
  let bestSheetRows = [];
  if (workbook.SheetNames.length > 1 && !customMapping?.sheetName) {
    let commonHeaders = null;
    for (const sName of workbook.SheetNames) {
      const sh = workbook.Sheets[sName];
      const shRows = XLSX.utils.sheet_to_json(sh, { header: 1, defval: '' });
      if (!shRows || shRows.length === 0) continue;
      if (bestSheetRows.length === 0) {
        bestSheetRows = shRows;
        const firstH = shRows.findIndex(r => Array.isArray(r) && r.some(c => classifyHeaderText(c) === 'partCode'));
        if (firstH >= 0) commonHeaders = shRows[firstH];
      } else if (commonHeaders) {
        const nextH = shRows.findIndex(r => Array.isArray(r) && r.map(c => String(c || '').trim().toLowerCase()).join('|') === commonHeaders.map(c => String(c || '').trim().toLowerCase()).join('|'));
        if (nextH >= 0) {
          bestSheetRows.push(...shRows.slice(nextH + 1));
        }
      }
    }
  }
  const sheet = workbook.Sheets[requestedSheet];
  const rawRows = bestSheetRows.length > 0 ? bestSheetRows : XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

  let headerIndex = -1;
  for (let r = 0; r < Math.min(rawRows.length, 30); r++) {
    const roles = rawRows[r].map(c => classifyHeaderText(c));
    const hasPart = roles.includes('partCode');
    const hasPrice = roles.includes('ndp') || roles.includes('mrp');
    const hasExtraSignal = roles.includes('warranty') || roles.includes('description') || roles.includes('hsn');
    if ((hasPart && hasPrice) || (roles.includes('ndp') && roles.includes('mrp')) || (hasPart && hasExtraSignal && roles.filter(x => x !== 'unknown').length >= 3)) {
      headerIndex = r;
      break;
    }
  }

  if (customMapping?.headerIndex !== undefined && customMapping.headerIndex !== null) {
    const hi = Number(customMapping.headerIndex);
    if (!Number.isNaN(hi) && hi >= 0 && hi < rawRows.length) headerIndex = hi;
  }

  if (headerIndex === -1) headerIndex = 0;

  const headerCells = rawRows[headerIndex] || [];
  const dataRows = rawRows
    .slice(headerIndex + 1)
    .filter(row => Array.isArray(row) && row.some(cell => String(cell ?? '').trim() !== ''));

  return buildParsedResultFromGrid({
    headers: headerCells.map(c => String(c ?? '').trim()),
    rows: dataRows,
    filename: filename || requestedSheet,
    docTitle: filename || requestedSheet || 'Supplier Price List',
    totalPages: 1,
    headerRowText: headerCells.filter(Boolean).join(' | '),
    customMapping
  });
}

// -----------------------------------------------------------------------------
// Coordinate-Aware Multi-Table PDF Extraction Engine (Handles Exide & Standard)
// -----------------------------------------------------------------------------

function groupTokensIntoYLines(tokens, yTolerance = 3.5) {
  const sorted = [...tokens].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  for (const tok of sorted) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - tok.y) <= yTolerance) {
      last.tokens.push(tok);
      // Keep running average y slightly stable
    } else {
      lines.push({ y: tok.y, tokens: [tok] });
    }
  }
  for (const line of lines) {
    line.tokens.sort((a, b) => a.x - b.x);
  }
  return lines;
}

/**
 * Merges tightly-kerned fragments inside the same visual cell (gap <= threshold)
 * while preserving genuine inter-column whitespace gaps.
 */
function mergeLineIntoCells(tokens) {
  if (!tokens || tokens.length === 0) return [];
  const cells = [];
  let cur = {
    text: tokens[0].text,
    x: tokens[0].x,
    xEnd: tokens[0].xEnd,
    y: tokens[0].y,
    height: tokens[0].height
  };

  for (let i = 1; i < tokens.length; i++) {
    const t = tokens[i];
    const gap = t.x - cur.xEnd;
    const sameWordThreshold = Math.max(4.2, Math.min(cur.height, t.height) * 0.45);
    if (gap <= sameWordThreshold) {
      const needSpace = gap > 1.2 && !cur.text.endsWith(' ') && !t.text.startsWith(' ');
      cur.text += (needSpace ? ' ' : '') + t.text;
      cur.xEnd = Math.max(cur.xEnd, t.xEnd);
    } else {
      cells.push({ ...cur, xCenter: (cur.x + cur.xEnd) / 2 });
      cur = { text: t.text, x: t.x, xEnd: t.xEnd, y: t.y, height: t.height };
    }
  }
  cells.push({ ...cur, xCenter: (cur.x + cur.xEnd) / 2 });
  return cells;
}

function rowLooksLikeHeader(cells) {
  if (!cells || cells.length < 2) return null;

  const fullText = cells.map(c => c.text).join(' ').toLowerCase();
  if (/^(terms|note|notes|prices are|w\.e\.f|subject to|gst extra)/i.test(fullText)) {
    return null;
  }

  // Classify each cell
  const classified = cells.map(c => ({ ...c, role: classifyHeaderText(c.text) }));
  const roleSet = new Set(classified.map(c => c.role).filter(r => r !== 'unknown' && r !== 'extra'));

  // Count how many MRP/NDP/Warranty/PartCode keywords appear on this line
  const hasPart = roleSet.has('partCode');
  const hasPriceCol = roleSet.has('mrp') || roleSet.has('ndp');
  const hasWarr = roleSet.has('warranty');
  const hasSerial = roleSet.has('serialSkip');
  const hasDesc = roleSet.has('description');
  const hasTax = roleSet.has('gst') || roleSet.has('hsn');

  // If this line has actual decimal currency numbers AND a warranty string like 45G+20P, it's a DATA row!
  const priceTokenCount = cells.filter(c => /^\s*(?:₹|rs\.?|inr)?\s*[\d,]{3,}(?:\.\d{1,2})?\s*$/i.test(c.text)).length;
  if (priceTokenCount >= 2) return null;

  if ((hasPart && (hasPriceCol || hasWarr)) || (roleSet.has('mrp') && roleSet.has('ndp')) || (hasSerial && hasPriceCol) || (hasDesc && hasPriceCol && (hasWarr || hasTax || hasPart))) {
    return classified;
  }
  return null;
}

/**
 * Checks if a line on a page has two side-by-side table headers (e.g. Left table & Right table).
 * Returns splitX coordinate if a dual side-by-side table header is found, otherwise null.
 */
function findSideBySideHeaderSplitX(cells) {
  if (!cells || cells.length < 4) return null;
  const classified = cells.map(c => ({ ...c, role: classifyHeaderText(c.text) }));

  // Count occurrences of core header roles (e.g. mrp, ndp, partCode, warranty)
  const roleIndices = {};
  classified.forEach((c, idx) => {
    if (c.role !== 'unknown' && c.role !== 'extra') {
      if (!roleIndices[c.role]) roleIndices[c.role] = [];
      roleIndices[c.role].push(idx);
    }
  });

  // Any repeated core column like two MRPs, two NDPs, or two Part/Model headers on same line!
  const repeatedRoles = ['mrp', 'ndp', 'partCode', 'warranty'].filter(r => (roleIndices[r]?.length || 0) >= 2);
  if (repeatedRoles.length === 0) return null;

  // Look for the leftmost second occurrence of a core header after an earlier table's price/warranty columns
  let bestSplitIdx = -1;
  let bestGap = -1;

  for (let i = 1; i < classified.length; i++) {
    const leftSide = classified.slice(0, i);
    const rightSide = classified.slice(i);
    const leftHasHeader = Boolean(rowLooksLikeHeader(leftSide));
    const rightHasHeader = Boolean(rowLooksLikeHeader(rightSide));
    if (leftHasHeader && rightHasHeader) {
      const gap = classified[i].x - classified[i - 1].xEnd;
      if (gap > bestGap) {
        bestGap = gap;
        bestSplitIdx = i;
      }
    }
  }

  if (bestSplitIdx !== -1 && bestGap >= 12) {
    return (classified[bestSplitIdx - 1].xEnd + classified[bestSplitIdx].x) / 2;
  }
  return null;
}

/**
 * Splits a page's Y-lines into ordered reading blocks.
 * When a side-by-side dual-table section is encountered, extracts its vertical Y-band,
 * processes the Left sub-table completely, then processes the Right sub-table completely.
 */
function segmentPageIntoOrderedBlocks(yLines) {
  const blocks = [];
  let i = 0;
  let currentSingleBlock = [];

  const flushSingle = () => {
    if (currentSingleBlock.length > 0) {
      blocks.push(currentSingleBlock);
      currentSingleBlock = [];
    }
  };

  while (i < yLines.length) {
    const cells = mergeLineIntoCells(yLines[i].tokens);
    const splitX = findSideBySideHeaderSplitX(cells);

    if (splitX !== null) {
      flushSingle();

      // Determine the Y-span of this side-by-side section: continues until another full-width header,
      // another distinct split, or end of page, or a wide single cell spanning directly across splitX
      const leftLines = [];
      const rightLines = [];

      let j = i;
      while (j < yLines.length) {
        if (j > i) {
          const nextCells = mergeLineIntoCells(yLines[j].tokens);
          const nextSplit = findSideBySideHeaderSplitX(nextCells);
          // New side-by-side header starts a fresh pair block ONLY if splitX differs noticeably
          if (nextSplit !== null && Math.abs(nextSplit - splitX) > 25) {
            break;
          }
          // Full-width single header (not repeating across splitX) or full-width banner crossing splitX ends dual block
          const tokenCrossesSplit = yLines[j].tokens.some(t => t.x < splitX - 5 && t.xEnd > splitX + 5 && t.text.length > 18);
          if (tokenCrossesSplit && !nextSplit) {
            break;
          }
          if (nextSplit === null && nextCells.length >= 4 && rowLooksLikeHeader(nextCells) && nextCells[0].x < splitX && nextCells[nextCells.length - 1].xEnd > splitX && nextCells.every(c => c.role !== 'serialSkip' || c.x < splitX)) {
            // Check whether that header actually belongs only to one side or spans whole page
            const spansBothWithoutRepeat = nextCells.filter(c => c.x < splitX).length >= 2 && nextCells.filter(c => c.x >= splitX).length >= 2;
            const roleCount = {};
            nextCells.forEach(c => {
              const r = classifyHeaderText(c.text);
              if (r !== 'extra' && r !== 'unknown') roleCount[r] = (roleCount[r] || 0) + 1;
            });
            const hasRepeat = Object.values(roleCount).some(cnt => cnt >= 2);
            if (spansBothWithoutRepeat && !hasRepeat) {
              break;
            }
          }
        }

        const leftTokens = yLines[j].tokens.filter(t => (t.x + t.xEnd) / 2 < splitX);
        const rightTokens = yLines[j].tokens.filter(t => (t.x + t.xEnd) / 2 >= splitX);
        if (leftTokens.length > 0) leftLines.push({ y: yLines[j].y, tokens: leftTokens });
        if (rightTokens.length > 0) rightLines.push({ y: yLines[j].y, tokens: rightTokens });
        j++;
      }

      if (leftLines.length > 0) blocks.push(leftLines);
      if (rightLines.length > 0) blocks.push(rightLines);
      i = j;
    } else {
      currentSingleBlock.push(yLines[i]);
      i++;
    }
  }

  flushSingle();
  return blocks;
}

/**
 * Checks if the row immediately below a header row is a wrapped continuation of the header labels
 * (e.g. "Free + Pro-Rata" on line 1, "(Months)" on line 2).
 */
function tryMergeWrappedHeaderLine(headerCells, nextLine) {
  if (!nextLine) return false;
  const dy = Math.abs(headerCells[0].y - nextLine.y);
  if (dy > 18) return false;

  const nextCells = mergeLineIntoCells(nextLine.tokens);
  if (nextCells.length === 0) return false;

  // Data lines have 3+ digit numbers / decimal prices or 45G+20P
  const looksLikeData = nextCells.some(c =>
    /^\s*(?:₹|rs\.?|inr)?\s*[\d,]{3,}(?:\.\d{1,2})?\s*$/i.test(c.text) ||
    /\d+\s*[GMF]\s*\+\s*\d+/i.test(c.text)
  );
  if (looksLikeData) return false;

  // Check if most cells look like short header suffixes / units / labels
  const suffixWords = /^(?:\(.*?\)|months?|rs\.?|inr|rate|price|code|no\.?|number|period|%|ah|va|ah\/va|ndp|mrp|mrcp|dp|excl\.?|incl\.?|inclsv\.?|of\s*gst.*|of|gst(\(?rs\.?\)?)?|tax|battery|pro[\s\-]*rata|free|total|type|desc\.?|description|hs[cn]|[gf]\s*\+\s*p|dealer|basic|retail|net|warranty|warr\.?|foc)$/i;
  const isAllLabelish = nextCells.every(c =>
    c.text.length <= 24 && (suffixWords.test(c.text.trim()) || classifyHeaderText(c.text) !== 'extra' || /^\(.*\)$/.test(c.text.trim()))
  );
  if (!isAllLabelish) return false;

  for (const nc of nextCells) {
    let bestCol = headerCells[0];
    let bestDist = Infinity;
    for (const hc of headerCells) {
      const overlap = Math.min(nc.xEnd, hc.xEnd) - Math.max(nc.x, hc.x);
      const dist = overlap >= 0 ? -overlap : Math.abs(nc.xCenter - hc.xCenter);
      if (dist < bestDist) {
        bestDist = dist;
        bestCol = hc;
      }
    }
    bestCol.text = `${bestCol.text} ${nc.text}`.trim();
    bestCol.x = Math.min(bestCol.x, nc.x);
    bestCol.xEnd = Math.max(bestCol.xEnd, nc.xEnd);
    bestCol.xCenter = (bestCol.x + bestCol.xEnd) / 2;
    bestCol.role = classifyHeaderText(bestCol.text);
  }
  return true;
}

/**
 * Merges 2-4 stacked multi-line header bands (such as BKT's 4-line header:
 * "DEALER / BILLING / PRICE", "INCENTIVE / TOD", "DEALER / LANDING / PRICE", "RCP / RATE").
 * Returns { headerCells, endRowIdx } if the stacked band forms a valid header row, else null.
 */
function tryDetectStackedHeaderBand(blockLines, startIdx) {
  const maxLookahead = Math.min(startIdx + 4, blockLines.length - 1);
  if (maxLookahead <= startIdx) return null;

  const baseY = blockLines[startIdx].y;
  const bandCells = [];
  let endIdx = startIdx;

  for (let k = startIdx; k <= maxLookahead; k++) {
    const ln = blockLines[k];
    if (Math.abs(baseY - ln.y) > 40) break;
    const cells = mergeLineIntoCells(ln.tokens);
    if (cells.length === 0) break;
    // Stop immediately if this line already contains numeric/price data values or percentages
    const looksLikeData = cells.some(c =>
      /^\s*(?:₹|rs\.?|inr)?\s*[\d,]{3,}(?:\.\d{1,2})?\s*$/i.test(c.text) ||
      /\d+\s*[GMF]\s*\+\s*\d+/i.test(c.text) ||
      /^\d+(?:\.\d+)?%$/.test(c.text.trim()) ||
      /^\d+\.\d+-\d+/.test(c.text.trim())
    );
    if (looksLikeData) break;
    const lineText = cells.map(c => c.text).join(' ').toLowerCase();
    if (/price\s*list|authorized distributor|w\.e\.f\.|page\s+\d+|pandhana|khandwa|tractor rear/i.test(lineText) && cells.length <= 2) {
      break;
    }
    bandCells.push(...cells.map(c => ({ ...c, lineIdx: k })));
    endIdx = k;
  }

  if (endIdx <= startIdx || bandCells.length < 3) return null;

  // Cluster stacked cells horizontally ONLY when cells overlap vertically (keeps TOD vs PPD & Billing vs Landing separate)
  const sorted = [...bandCells].sort((a, b) => a.xCenter - b.xCenter || b.y - a.y);
  const cols = [];
  for (const c of sorted) {
    let targetCol = null;
    let bestScore = Infinity;
    for (const col of cols) {
      const overlap = Math.min(c.xEnd, col.xEnd) - Math.max(c.x, col.x);
      if (overlap >= 1) {
        targetCol = col;
        break;
      }
      const dist = Math.abs(c.xCenter - col.xCenter);
      if (dist <= 10 && dist < bestScore) {
        bestScore = dist;
        targetCol = col;
      }
    }
    if (targetCol) {
      targetCol.parts.push(c);
      targetCol.x = Math.min(targetCol.x, c.x);
      targetCol.xEnd = Math.max(targetCol.xEnd, c.xEnd);
      targetCol.xCenter = (targetCol.x + targetCol.xEnd) / 2;
    } else {
      cols.push({
        parts: [c],
        x: c.x,
        xEnd: c.xEnd,
        xCenter: c.xCenter,
        y: c.y,
        height: c.height
      });
    }
  }

  const mergedCells = cols
    .sort((a, b) => a.x - b.x)
    .map(col => {
      const text = col.parts
        .sort((p1, p2) => p2.y - p1.y || p1.x - p2.x)
        .map(p => p.text)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      return {
        text,
        x: col.x,
        xEnd: col.xEnd,
        xCenter: (col.x + col.xEnd) / 2,
        y: baseY,
        height: col.height
      };
    });

  const valid = rowLooksLikeHeader(mergedCells);
  return valid ? { headerCells: valid, endRowIdx: endIdx } : null;
}

/**
 * Pure Coordinate X-Column Clustering Fallback:
 * Used when a supplier PDF uses unrecognized headers or when the user chooses
 * "Raw X-Columns Grid" in the Man-in-the-Middle inspector. Never merges columns.
 */
async function extractRawCoordinateGridFromPdfBuffer(buf) {
  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buf),
    verbosity: 0,
    useWorkerFetch: false,
    isEvalSupported: false
  });
  const pdfDoc = await loadingTask.promise;
  const numPages = pdfDoc.numPages || 1;
  let docTitle = '';
  const allDataRows = [];
  let columnAnchors = null;

  for (let p = 1; p <= numPages; p++) {
    const page = await pdfDoc.getPage(p);
    const textContent = await page.getTextContent({ normalizeWhitespace: true });
    const tokens = [];
    for (const it of textContent.items) {
      const text = String(it.str || '').trim();
      if (!text) continue;
      if (/^--\s*\d+\s+of\s+\d+\s*--$/i.test(text) || /^page\s+\d+(\s+of\s+\d+)?$/i.test(text)) continue;
      const x = it.transform ? it.transform[4] : 0;
      const y = it.transform ? it.transform[5] : 0;
      const width = Math.abs(it.width || 0);
      const height = Math.abs(it.height || (it.transform ? it.transform[3] : 10) || 10);
      tokens.push({ text, x, xEnd: x + width, y, height });
    }
    if (tokens.length === 0) continue;

    const yLines = groupTokensIntoYLines(tokens, 3.5);
    const lineCells = yLines.map(ln => ({ y: ln.y, cells: mergeLineIntoCells(ln.tokens) }));

    // Identify tabular lines: >= 2 cells with at least 1 multi-digit price/number
    const tableLines = lineCells.filter(lc =>
      lc.cells.length >= 2 &&
      lc.cells.some(c => parsePriceNumber(c.text) > 0) &&
      !/^(notes?:|terms|all disputes|prepared\s+by|approved\s+by|issued\s+by)/i.test(lc.cells.map(c => c.text).join(' '))
    );
    if (tableLines.length === 0) continue;

    if (!columnAnchors) {
      // Cluster X-positions across tabular lines (using cell xStart for left-aligned text & xCenter for numbers)
      const xs = [];
      for (const tl of tableLines.slice(0, 60)) {
        for (const c of tl.cells) {
          xs.push({ x: c.x, xEnd: c.xEnd, xCenter: c.xCenter });
        }
      }
      xs.sort((a, b) => a.xCenter - b.xCenter);
      const clusters = [];
      for (const item of xs) {
        let best = null;
        let bestDist = Infinity;
        for (const cl of clusters) {
          const dist = Math.min(Math.abs(item.xCenter - cl.xCenter), Math.abs(item.x - cl.x));
          if (dist <= 22 && dist < bestDist) {
            bestDist = dist;
            best = cl;
          }
        }
        if (best) {
          best.items.push(item);
          best.x = Math.min(best.x, item.x);
          best.xEnd = Math.max(best.xEnd, item.xEnd);
          best.xCenter = best.items.reduce((s, o) => s + o.xCenter, 0) / best.items.length;
        } else {
          clusters.push({ items: [item], x: item.x, xEnd: item.xEnd, xCenter: item.xCenter });
        }
      }
      clusters.sort((a, b) => a.x - b.x);

      // Harvest stacked header text immediately above the first data row to label each cluster
      const firstDataY = tableLines[0].y;
      const headerBandLines = lineCells.filter(lc => lc.y > firstDataY && lc.y <= firstDataY + 55);
      const colNames = clusters.map((cl, idx) => {
        const parts = [];
        for (const hLine of headerBandLines) {
          for (const cell of hLine.cells) {
            if (cell.text.length > 26 && hLine.cells.length <= 2) {
              if (!docTitle) docTitle = cell.text;
              continue;
            }
            const dist = Math.abs(cell.xCenter - cl.xCenter);
            const overlap = Math.min(cell.xEnd, cl.xEnd) - Math.max(cell.x, cl.x);
            if (overlap >= -8 || dist <= 22) {
              parts.push({ y: hLine.y, text: cell.text });
            }
          }
        }
        const label = parts
          .sort((a, b) => b.y - a.y)
          .map(p => p.text)
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        return label || `Column ${idx + 1}`;
      });

      columnAnchors = clusters.map((cl, idx) => ({
        idx,
        name: colNames[idx],
        role: classifyHeaderText(colNames[idx]),
        x: cl.x,
        xEnd: cl.xEnd,
        xCenter: cl.xCenter,
        boundLeft: idx > 0 ? (clusters[idx - 1].xCenter + cl.xCenter) / 2 : -Infinity,
        boundRight: idx < clusters.length - 1 ? (cl.xCenter + clusters[idx + 1].xCenter) / 2 : Infinity
      }));
    }

    for (const tl of tableLines) {
      const rowValues = assignRowCellsToAnchors(tl.cells, columnAnchors);
      const nonEmpty = rowValues.filter(Boolean).length;
      if (nonEmpty >= 2) {
        allDataRows.push(rowValues);
      }
    }
  }

  return {
    numPages,
    docTitle,
    headers: columnAnchors ? columnAnchors.map(a => a.name) : [],
    rows: allDataRows
  };
}

/**
 * Normalizes column anchors for a table and builds X interval boundaries [boundLeft, boundRight].
 */
function buildColumnAnchors(headerCells) {
  const sorted = [...headerCells].sort((a, b) => a.x - b.x);
  return sorted.map((col, idx) => {
    const prev = sorted[idx - 1];
    const next = sorted[idx + 1];
    const boundLeft = prev ? (prev.xEnd + col.x) / 2 : -Infinity;
    const boundRight = next ? (col.xEnd + next.x) / 2 : Infinity;
    const cleanName = col.text.replace(/\s+/g, ' ').trim();
    return {
      idx,
      name: cleanName,
      role: classifyHeaderText(cleanName),
      x: col.x,
      xEnd: col.xEnd,
      xCenter: (col.x + col.xEnd) / 2,
      boundLeft,
      boundRight
    };
  });
}

function assignRowCellsToAnchors(cells, anchors) {
  const values = anchors.map(() => '');
  for (const cell of cells) {
    // Match anchor whose [boundLeft, boundRight] contains cell.xCenter, or nearest xCenter
    let bestIdx = 0;
    let foundInside = -1;
    let bestDist = Infinity;

    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      if (cell.xCenter >= a.boundLeft && cell.xCenter <= a.boundRight) {
        foundInside = i;
        break;
      }
      const dist = Math.abs(cell.xCenter - a.xCenter);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }

    const target = foundInside !== -1 ? foundInside : bestIdx;
    values[target] = values[target] ? `${values[target]} ${cell.text}` : cell.text;
  }
  return values.map(v => v.trim());
}

/**
 * Coordinate-aware PDF extractor using pdfjs-dist.
 * Handles multi-table pages, side-by-side tables, varying headers per table,
 * multi-line wrapped headers, warranty columns (45G+20P), and standard single-table catalogs.
 */
async function extractTablesFromPdfBuffer(buf) {
  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buf),
    verbosity: 0,
    useWorkerFetch: false,
    isEvalSupported: false
  });

  const pdfDoc = await loadingTask.promise;
  const numPages = pdfDoc.numPages || 1;

  let docTitle = '';
  let totalTokensExtracted = 0;
  const extractedRecords = []; // Array of { headers: string[], values: string[], section: string }
  const unparsedLines = [];
  let carriedAnchors = null; // Carry last active column anchors across page breaks if next page omits header

  for (let p = 1; p <= numPages; p++) {
    const page = await pdfDoc.getPage(p);
    const textContent = await page.getTextContent({ normalizeWhitespace: true });

    const tokens = [];
    for (const it of textContent.items) {
      const text = String(it.str || '').trim();
      if (!text) continue;
      if (/^--\s*\d+\s+of\s+\d+\s*--$/i.test(text) || /^page\s+\d+(\s+of\s+\d+)?$/i.test(text)) {
        continue;
      }
      // Strip decorative inline pill badges like "NEW" between SKU & Warranty columns
      if (/^(NEW|\*NEW\*)$/i.test(text)) {
        continue;
      }
      totalTokensExtracted++;
      const x = it.transform ? it.transform[4] : 0;
      const y = it.transform ? it.transform[5] : 0;
      const width = Math.abs(it.width || 0);
      const height = Math.abs(it.height || (it.transform ? it.transform[3] : 10) || 10);
      tokens.push({ text, x, xEnd: x + width, y, height });
    }

    if (tokens.length === 0) continue;

    const yLines = groupTokensIntoYLines(tokens, 3.5);
    const blocks = segmentPageIntoOrderedBlocks(yLines);

    for (let bIdx = 0; bIdx < blocks.length; bIdx++) {
      const blockLines = blocks[bIdx];
      // Reset carried anchors when entering side-by-side tables on a new block
      let activeAnchors = (blocks.length === 1) ? carriedAnchors : null;
      let currentSection = '';
      let lastRowY = null;

      for (let r = 0; r < blockLines.length; r++) {
        const line = blockLines[r];
        const cells = mergeLineIntoCells(line.tokens);
        if (cells.length === 0) continue;

        const fullLineText = cells.map(c => c.text).join(' ').trim();
        if (/^--\s*\d+\s+of\s+\d+\s*--$/i.test(fullLineText) || /^page\s+\d+(\s+of\s+\d+)?$/i.test(fullLineText)) {
          continue;
        }

        if (p === 1 && !docTitle && r < 6 && (
          fullLineText.toLowerCase().includes('price list') ||
          fullLineText.toLowerCase().includes('rate list') ||
          fullLineText.toLowerCase().includes('spare part') ||
          fullLineText.toLowerCase().includes('battery')
        )) {
          docTitle = fullLineText;
        }

        // Check if this row (or stacked 2-4 line band) begins a new table header
        const headerCandidates = rowLooksLikeHeader(cells);
        if (headerCandidates) {
          // Check immediately following row for wrapped header line
          if (r + 1 < blockLines.length && tryMergeWrappedHeaderLine(headerCandidates, blockLines[r + 1])) {
            r++;
          }
          activeAnchors = buildColumnAnchors(headerCandidates);
          if (blocks.length === 1) {
            carriedAnchors = activeAnchors;
          }
          lastRowY = line.y;
          continue;
        } else {
          const stackedBand = tryDetectStackedHeaderBand(blockLines, r);
          if (stackedBand) {
            activeAnchors = buildColumnAnchors(stackedBand.headerCells);
            if (blocks.length === 1) {
              carriedAnchors = activeAnchors;
            }
            r = stackedBand.endRowIdx;
            lastRowY = blockLines[r].y;
            continue;
          }
        }

        // Stop extracting rows if we hit bottom Notes, Terms, or Signature boxes on the page
        if (/^(notes?:|terms\s*&|prepared\s+by\b|approved\s+by\b|issued\s+by\b|signature\b|all disputes\b|e\s*&\s*o\.?e\b)/i.test(fullLineText)) {
          activeAnchors = null;
          continue;
        }
        if (/^(w\.e\.f|subject to|gst extra|confidential|prices are)/i.test(fullLineText)) {
          continue;
        }

        if (!activeAnchors) {
          // Potential section heading before first header
          if (cells.length <= 2 && fullLineText.length >= 4 && fullLineText.length <= 75) {
            currentSection = fullLineText;
          } else if (fullLineText.length > 5) {
            unparsedLines.push(fullLineText);
          }
          continue;
        }

        // Section / Series Banner inside multi-section sheet (e.g. "EXIDE EL PLUS", "MEDIUM VRLA : NXT PLUS", "CAR/SUV: EXIDE EPIQ: 77M WARRANTY")
        const hasAnyPriceToken = cells.some(c => /(?:^|[\s₹])[\d,]{2,}(?:\.\d{1,2})?$/.test(c.text) && parsePriceNumber(c.text) > 0);
        const mappedPreview = assignRowCellsToAnchors(cells, activeAnchors);
        const mrpIdxPreview = activeAnchors.findIndex(a => a.role === 'mrp');
        const ndpIdxPreview = activeAnchors.findIndex(a => a.role === 'ndp');
        const warrIdxPreview = activeAnchors.findIndex(a => a.role === 'warranty');
        const emptyPriceCols =
          (mrpIdxPreview === -1 || !mappedPreview[mrpIdxPreview]) &&
          (ndpIdxPreview === -1 || !mappedPreview[ndpIdxPreview]);
        const emptyWarrCol = (warrIdxPreview === -1 || !mappedPreview[warrIdxPreview]);
        const looksLikeSectionBanner = !hasAnyPriceToken && (
          cells.length === 1 ||
          (emptyPriceCols && emptyWarrCol && fullLineText.length >= 4 && !/^(date|signature|total)/i.test(fullLineText)) ||
          /^(CAR\/SUV|2-WHEELER|3W\/LCV|TRACTOR|E-RICKSHAW|CV:|INVERTER|SOLAR|MEDIUM\s+VRLA|SMALL\s+VRLA|EXIDE\b|SECTION\b|TABLE\b)/i.test(fullLineText) ||
          /:\s*\d+M\s*WARRANTY$/i.test(fullLineText)
        );
        if (looksLikeSectionBanner && fullLineText.length <= 95) {
          currentSection = fullLineText.replace(/:\s*\d+M\s*WARRANTY$/i, '').trim();
          continue;
        }

        const values = assignRowCellsToAnchors(cells, activeAnchors);

        // Extract role checks on assigned row
        const partIdx = activeAnchors.findIndex(a => a.role === 'partCode');
        const descIdx = activeAnchors.findIndex(a => a.role === 'description');
        const mrpIdx = activeAnchors.findIndex(a => a.role === 'mrp');
        const ndpIdx = activeAnchors.findIndex(a => a.role === 'ndp');
        const serialIdx = activeAnchors.findIndex(a => a.role === 'serialSkip');

        const priceNdp = ndpIdx !== -1 ? parsePriceNumber(values[ndpIdx]) : 0;
        const priceMrp = mrpIdx !== -1 ? parsePriceNumber(values[mrpIdx]) : 0;
        const anyNumericPrice = values.some((v, idx) =>
          activeAnchors[idx].role !== 'serialSkip' &&
          activeAnchors[idx].role !== 'hsn' &&
          activeAnchors[idx].role !== 'warranty' &&
          activeAnchors[idx].role !== 'gst' &&
          parsePriceNumber(v) > 0
        );

        const candidateCodeIdx = partIdx !== -1
          ? partIdx
          : activeAnchors.findIndex(a => a.role !== 'serialSkip');
        const rawCode = candidateCodeIdx !== -1 ? values[candidateCodeIdx] : '';

        // Handle wrapped description continuation line if previous record exists right above
        if (
          !rawCode &&
          priceNdp === 0 &&
          priceMrp === 0 &&
          descIdx !== -1 &&
          values[descIdx] &&
          extractedRecords.length > 0 &&
          lastRowY !== null &&
          Math.abs(lastRowY - line.y) <= 15
        ) {
          const prevRec = extractedRecords[extractedRecords.length - 1];
          const prevDescPos = prevRec.headers.findIndex(h => classifyHeaderText(h) === 'description');
          if (prevDescPos !== -1) {
            prevRec.values[prevDescPos] = `${prevRec.values[prevDescPos]} ${values[descIdx]}`.trim();
          }
          lastRowY = line.y;
          continue;
        }

        // Validate real table item row
        const isTotalRow = /^(total|sub[\s\-]*total|grand total)/i.test(rawCode) || /^total\b/i.test(fullLineText);
        if (!rawCode || isTotalRow || (!anyNumericPrice && priceNdp === 0 && priceMrp === 0)) {
          if (fullLineText.length > 5 && !isTotalRow) {
            unparsedLines.push(fullLineText);
          }
          continue;
        }

        // Exclude Sr. No. column if a different column has the real code
        if (serialIdx !== -1 && partIdx === -1 && /^\d+$/.test(rawCode) && Number(rawCode) < 1000) {
          // Try next non-serial text cell as code if present
          const altIdx = activeAnchors.findIndex((a, idx) => idx !== serialIdx && values[idx] && a.role !== 'mrp' && a.role !== 'ndp');
          if (altIdx === -1) continue;
        }

        extractedRecords.push({
          headers: activeAnchors.map(a => a.name),
          values,
          section: currentSection
        });
        lastRowY = line.y;
      }
    }
  }

  return { numPages, docTitle, extractedRecords, unparsedLines, totalTokensExtracted };
}

/**
 * Unifies extracted records across possibly varying multi-table headers
 * into one consistent column list (`headers` + `rows`).
 */
function unifyMultiTableRecords(extractedRecords) {
  if (extractedRecords.length === 0) {
    return { headers: [], rows: [] };
  }

  // Build ordered unique header map while NEVER colliding two distinct columns within the same table
  // (e.g. "DEALER BILLING PRICE" and "DEALER LANDING PRICE" both have role 'ndp' but are distinct columns!)
  const unifiedHeaders = [];
  const headerKeyToUnifiedIdx = new Map();

  const resolveRecordKeys = (headers) => {
    const roleCountsInTable = {};
    return headers.map((hdrName) => {
      const role = classifyHeaderText(hdrName);
      if (role === 'serialSkip') return { role, key: null };
      if (['partCode', 'oldSku', 'description', 'warranty', 'ndp', 'mrp', 'gst', 'hsn', 'capacityAh'].includes(role)) {
        const count = (roleCountsInTable[role] || 0) + 1;
        roleCountsInTable[role] = count;
        return {
          role,
          key: count === 1 ? `ROLE:${role}` : `NAME:${normalizeHeaderToken(hdrName)}#${count}`
        };
      }
      return { role, key: `NAME:${normalizeHeaderToken(hdrName)}` };
    });
  };

  for (const rec of extractedRecords) {
    const recKeys = resolveRecordKeys(rec.headers);
    rec.headers.forEach((hdrName, idx) => {
      const { role, key } = recKeys[idx];
      if (!key || role === 'serialSkip') return;
      if (!headerKeyToUnifiedIdx.has(key)) {
        headerKeyToUnifiedIdx.set(key, unifiedHeaders.length);
        unifiedHeaders.push(hdrName);
      }
    });
  }

  // If no explicit Description column exists but tables have section banners (e.g. CAR/SUV: EXIDE EPIQ), include Series / Category
  const hasDescCol = headerKeyToUnifiedIdx.has('ROLE:description');
  const hasSections = extractedRecords.some(r => Boolean(r.section));
  let sectionColIdx = -1;
  if (!hasDescCol && hasSections) {
    sectionColIdx = unifiedHeaders.length;
    headerKeyToUnifiedIdx.set('ROLE:description', sectionColIdx);
    unifiedHeaders.push('Series / Category');
  }

  const rows = extractedRecords.map(rec => {
    const row = Array(unifiedHeaders.length).fill('');
    const recKeys = resolveRecordKeys(rec.headers);
    rec.headers.forEach((_, localIdx) => {
      const { role, key } = recKeys[localIdx];
      if (!key || role === 'serialSkip') return;
      const uIdx = headerKeyToUnifiedIdx.get(key);
      if (uIdx !== undefined && rec.values[localIdx]) {
        row[uIdx] = row[uIdx] ? `${row[uIdx]} ${rec.values[localIdx]}` : rec.values[localIdx];
      }
    });
    if (sectionColIdx !== -1 && rec.section && !row[sectionColIdx]) {
      row[sectionColIdx] = rec.section;
    }
    return row;
  });

  return { headers: unifiedHeaders, rows };
}

/**
 * Parses pasted tabular text (TSV from Excel, CSV, or space-aligned text copied from PDF/WhatsApp).
 */
function parsePastedTableText(rawText, customMapping = null) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    throw new Error('Pasted text is empty');
  }

  // Detect delimiter: tab, pipe, comma, or 2+ spaces
  const sampleLine = lines.find(l => l.includes('\t') || l.includes('|') || l.includes(',') || /\s{2,}/.test(l)) || lines[0];
  // RFC-4180 aware CSV line splitter so "1,250" inside quotes stays one cell
  const splitCsvLine = (line) => {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
        else inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };
  let splitRow;
  if (sampleLine.includes('\t')) {
    splitRow = l => l.split('\t').map(c => c.trim());
  } else if (sampleLine.includes('|')) {
    splitRow = l => l.split('|').map(c => c.trim()).filter((_, idx, arr) => !(idx === 0 && !_) && !(idx === arr.length - 1 && !_));
  } else if (sampleLine.includes(',') && (sampleLine.includes('"') || sampleLine.split(',').length >= 3)) {
    splitRow = splitCsvLine;
  } else if (/\s{2,}/.test(sampleLine)) {
    splitRow = l => l.split(/\s{2,}/).map(c => c.trim());
  } else {
    splitRow = l => l.split(/\s+/).map(c => c.trim());
  }

  const parsedRows = lines.map(splitRow).filter(r => r.length >= 2);
  if (parsedRows.length === 0) {
    throw new Error('Could not detect columns in pasted text. Copy rows directly from Excel or PDF.');
  }

  const firstRoles = parsedRows[0].map(c => classifyHeaderText(c));
  const hasHeaderRow = firstRoles.filter(r => r !== 'unknown' && r !== 'extra').length >= 2;

  const headers = hasHeaderRow
    ? parsedRows[0]
    : parsedRows[0].map((_, idx) => `Column ${idx + 1}`);
  const dataRows = hasHeaderRow ? parsedRows.slice(1) : parsedRows;

  return buildParsedResultFromGrid({
    headers,
    rows: dataRows,
    filename: 'Pasted Table Data',
    docTitle: 'Pasted Supplier Rate Table',
    totalPages: 1,
    headerRowText: headers.join(' | '),
    customMapping
  });
}

/**
 * Parses spare parts price list PDF (or Excel/CSV) with coordinate-aware multi-table PDF detection
 * and fallback regex extraction for unformatted single-stream PDFs.
 */
async function parseSupplierPDF(bufferOrPath, customMapping = null) {
  let buf;
  let filename = customMapping?.filename || '';
  if (typeof bufferOrPath === 'string') {
    filename = bufferOrPath.split(/[\/\\]/).pop();
    buf = fs.readFileSync(bufferOrPath);
  } else {
    buf = bufferOrPath;
  }

  // Handle direct pasted-text payload if provided
  if (customMapping?.pastedText) {
    return parsePastedTableText(customMapping.pastedText, customMapping);
  }

  // Check if buffer or filename indicates Excel or CSV instead of PDF
  const isPdfDoc = (filename && filename.toLowerCase().endsWith('.pdf')) ||
    (buf && buf.length >= 4 && buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46);

  if (!isPdfDoc) {
    return parseSupplierExcelOrCsv(buf, filename, customMapping);
  }

  // Allow user Man-in-the-Middle force Raw X-Columns PDF Grid mode
  if (customMapping?.extractionMode === 'RAW_COLUMNS') {
    const rawGrid = await extractRawCoordinateGridFromPdfBuffer(buf);
    if (rawGrid.rows.length > 0 && rawGrid.headers.length >= 2) {
      return buildParsedResultFromGrid({
        headers: rawGrid.headers,
        rows: rawGrid.rows,
        filename: filename || 'Supplier PDF',
        docTitle: rawGrid.docTitle || 'Supplier Spare Parts Price List',
        totalPages: rawGrid.numPages,
        headerRowText: rawGrid.headers.join(' | '),
        customMapping
      });
    }
  }

  // 1. Primary Engine: (X, Y) Coordinate-Aware Multi-Table Extraction
  const coordRes = await extractTablesFromPdfBuffer(buf);
  if (coordRes.totalTokensExtracted === 0) {
    throw new Error(
      'This PDF is a scanned image with no selectable text. Either OCR-convert it to a searchable PDF/Excel file, or copy-paste the rows using "Paste Table Data".'
    );
  }
  const { headers: unifiedHeaders, rows: unifiedRows } = unifyMultiTableRecords(coordRes.extractedRecords);

  if (unifiedRows.length > 0 && unifiedHeaders.length >= 2) {
    return buildParsedResultFromGrid({
      headers: unifiedHeaders,
      rows: unifiedRows,
      filename: filename || 'Supplier PDF',
      docTitle: coordRes.docTitle || 'Supplier Spare Parts Price List',
      totalPages: coordRes.numPages,
      unparsedLines: coordRes.unparsedLines,
      headerRowText: unifiedHeaders.join(' | '),
      customMapping
    });
  }

  // 1b. Coordinate X-Column Clustering Fallback (preserves all separate columns even on unfamiliar headers)
  const coordFallback = await extractRawCoordinateGridFromPdfBuffer(buf);
  if (coordFallback.rows.length > 0 && coordFallback.headers.length >= 2) {
    return buildParsedResultFromGrid({
      headers: coordFallback.headers,
      rows: coordFallback.rows,
      filename: filename || 'Supplier PDF',
      docTitle: coordFallback.docTitle || coordRes.docTitle || 'Supplier Spare Parts Price List',
      totalPages: coordFallback.numPages,
      unparsedLines: coordRes.unparsedLines,
      headerRowText: coordFallback.headers.join(' | '),
      customMapping
    });
  }

  // 2. Legacy Fallback: Space-delimited regex stream (for headerless single-stream PDFs)
  const { PDFParse } = require('pdf-parse');
  const parser = new PDFParse({ data: buf });
  await parser.load();
  const numPages = parser.doc ? parser.doc.numPages : 1;
  const res = await parser.getText();
  const rawText = res.text || '';
  const lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

  const fallbackRows = [];
  const fallbackHeaders = ['Part Code', 'Description', 'HSN', 'GST', 'Price 1 (NDP)', 'Price 2 (MRP)'];
  const standardRowRegex = /^([A-Za-z0-9\-\.\/\_]+)\s+(.+?)\s+(\d{4,8})\s+(\d+(?:\.\d+)?%)\s+([\d,.]+)\s+([\d,.]+)(?:\s+([A-Za-z]{3}))?$/;
  const noHsnRegex = /^([A-Za-z0-9\-\.\/\_]+)\s+(.+?)\s+(\d+(?:\.\d+)?%)\s+([\d,.]+)\s+([\d,.]+)(?:\s+([A-Za-z]{3}))?$/;
  const noHsnNoTaxRegex = /^([A-Za-z0-9\-\.\/\_]+)\s+(.+?)\s+([\d,.]+)\s+([\d,.]+)$/;

  for (const line of lines) {
    const m1 = line.match(standardRowRegex);
    const m2 = !m1 && line.match(noHsnRegex);
    const m3 = !m1 && !m2 && line.match(noHsnNoTaxRegex);
    if (m1) {
      fallbackRows.push([m1[1].trim(), m1[2].trim(), m1[3].trim(), m1[4].trim(), m1[5].trim(), m1[6].trim()]);
    } else if (m2) {
      fallbackRows.push([m2[1].trim(), m2[2].trim(), '', m2[3].trim(), m2[4].trim(), m2[5].trim()]);
    } else if (m3) {
      const defaultGstFallback = customMapping?.defaultGst || '0%';
      fallbackRows.push([m3[1].trim(), m3[2].trim(), '', defaultGstFallback, m3[3].trim(), m3[4].trim()]);
    }
  }

  return buildParsedResultFromGrid({
    headers: fallbackHeaders,
    rows: fallbackRows,
    filename: filename || 'Supplier PDF',
    docTitle: coordRes.docTitle || 'Supplier Spare Parts Price List',
    totalPages: numPages,
    unparsedLines: coordRes.unparsedLines,
    headerRowText: fallbackHeaders.join(' | '),
    customMapping
  });
}

/**
 * Returns available demo files for interactive user testing.
 */
function getDemoFiles() {
  const demoDir = path.join(__dirname, '..', 'demo_lists');
  if (!fs.existsSync(demoDir)) return [];

  return [
    {
      id: 'demo-1',
      title: 'Demo 1: 2027 Supplier Price Revision',
      tag: 'New Products & Price Increases',
      badgeColor: 'indigo',
      scenario: 'Tests detecting 7 brand new products, price increases (+7.3% on A50051800R), unchanged products, and 1-click sync to Regular Store List.',
      filename: 'Demo1_Supplier_New_Revision_2027.xlsx',
      pdfFilename: 'Demo1_Supplier_New_Revision_2027.pdf',
      csvFilename: 'Demo1_Supplier_New_Revision_2027.csv'
    },
    {
      id: 'demo-2',
      title: 'Demo 2: Vendor B Reversed Columns & Custom Headers',
      tag: 'Column Mapping & Reversed MRP',
      badgeColor: 'amber',
      scenario: 'Vendor uses alternate header names ("Retail Price (MRP)", "Purchase Price (NDP)", "Item Code") and puts MRP before NDP. Tests Field Mapping Studio auto-swap.',
      filename: 'Demo2_Supplier_Reversed_Columns_Custom_Headers.xlsx',
      pdfFilename: 'Demo2_Supplier_Reversed_Columns_Custom_Headers.pdf',
      csvFilename: 'Demo2_Supplier_Reversed_Columns_Custom_Headers.csv'
    },
    {
      id: 'demo-3',
      title: 'Demo 3: Missing HSN & GST Columns',
      tag: 'Missing Columns & Fallback Studio',
      badgeColor: 'emerald',
      scenario: 'Simplified supplier list without HSN or tax columns. Tests Field Mapping Studio fallback to auto-assign 84329090 HSN and 5%/18% GST.',
      filename: 'Demo3_Missing_HSN_and_GST_Slabs.xlsx',
      pdfFilename: 'Demo3_Missing_HSN_and_GST_Slabs.pdf',
      csvFilename: 'Demo3_Missing_HSN_and_GST_Slabs.csv'
    },
    {
      id: 'demo-4',
      title: 'Demo 4: Part Number Supersessions / Revisions',
      tag: 'Part Code Revisions',
      badgeColor: 'purple',
      scenario: 'Contains parts updated to new part numbers (e.g. A50051800R-V2 replacing A50051800R). Tests Part Number Supersession Tracker.',
      filename: 'Demo4_Part_Number_Supersessions.xlsx',
      pdfFilename: 'Demo4_Part_Number_Supersessions.pdf',
      csvFilename: 'Demo4_Part_Number_Supersessions.csv'
    },
    {
      id: 'demo-5',
      title: 'Demo 5: Exide Multi-Table & Side-by-Side PDF',
      tag: 'Exide • 45G+20P Warranty • Side-by-Side',
      badgeColor: 'blue',
      scenario: 'Real Exide-style PDF with stacked tables, 2 side-by-side tables on 1 page, wrapped headers, Capacity (Ah), 45G+20P warranty & reversed MRP/DP.',
      filename: 'Demo5_Exide_MultiTable_SideBySide_Warranty.xlsx',
      pdfFilename: 'Demo5_Exide_MultiTable_SideBySide_Warranty.pdf',
      csvFilename: 'Demo5_Exide_MultiTable_SideBySide_Warranty.pdf'
    },
    {
      id: 'demo-6',
      title: 'Demo 6: Exide Tractor & Commercial Rate List',
      tag: 'Exide • 28% GST • Warranty Column',
      badgeColor: 'emerald',
      scenario: 'Stacked Exide Jai Kisan tractor & commercial battery tables with Sr.No skipping, Basic Rate (DP) alias, Warranty periods & Application column.',
      filename: 'Demo6_Exide_Tractor_Commercial_Rates.xlsx',
      pdfFilename: 'Demo6_Exide_Tractor_Commercial_Rates.pdf',
      csvFilename: 'Demo6_Exide_Tractor_Commercial_Rates.pdf'
    }
  ];
}

module.exports = {
  parseSupplierPDF,
  parseSupplierExcelOrCsv,
  parsePastedTableText,
  parseWarrantyString,
  getDemoFiles
};
