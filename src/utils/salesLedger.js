/**
 * Pure Daily Sales Ledger calculation & normalization engine.
 * Works identically in browser (Vite/React) and Node tests.
 * Uses LOCAL calendar dates (never UTC slice) so IST midnight–05:30 AM stays on the right day.
 */

export const DEFAULT_INCLUDE_TYPES = {
  BILL: true,
  ESTIMATE: true,
  CHALAN: true,
  QUOTATION: false
};

export const INCLUDE_TYPES_STORAGE_KEY = 'ssm_daily_sales_include_v1';

export function loadSavedIncludeTypes() {
  try {
    const raw = localStorage.getItem(INCLUDE_TYPES_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_INCLUDE_TYPES };
    const parsed = JSON.parse(raw);
    return {
      BILL: parsed.BILL !== undefined ? Boolean(parsed.BILL) : DEFAULT_INCLUDE_TYPES.BILL,
      ESTIMATE: parsed.ESTIMATE !== undefined ? Boolean(parsed.ESTIMATE) : DEFAULT_INCLUDE_TYPES.ESTIMATE,
      CHALAN: parsed.CHALAN !== undefined ? Boolean(parsed.CHALAN) : DEFAULT_INCLUDE_TYPES.CHALAN,
      QUOTATION: parsed.QUOTATION !== undefined ? Boolean(parsed.QUOTATION) : DEFAULT_INCLUDE_TYPES.QUOTATION
    };
  } catch {
    return { ...DEFAULT_INCLUDE_TYPES };
  }
}

export function saveIncludeTypes(includeTypes) {
  try {
    localStorage.setItem(INCLUDE_TYPES_STORAGE_KEY, JSON.stringify(includeTypes));
  } catch {}
}

export function toLocalIsoDate(dateObj = new Date()) {
  const dt = dateObj instanceof Date ? dateObj : new Date(dateObj);
  if (Number.isNaN(dt.getTime())) return toLocalIsoDate(new Date());
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftIsoDate(isoKey, deltaDays) {
  const m = String(isoKey || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return toLocalIsoDate();
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  dt.setDate(dt.getDate() + deltaDays);
  return toLocalIsoDate(dt);
}

/**
 * Parses a document date string (DD/MM/YYYY, YYYY-MM-DD, or ISO) into local YYYY-MM-DD.
 * Falls back to createdAt timestamp in local timezone.
 */
export function parseDocDateToIso(docDateStr, createdAtFallback = null) {
  const s = String(docDateStr || '').trim();
  if (s) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const dmy = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
    if (dmy) {
      let y = Number(dmy[3]);
      if (y < 100) y += 2000;
      const month = Number(dmy[2]);
      const day = Number(dmy[1]);
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      }
    }
    const parsed = new Date(s);
    if (!Number.isNaN(parsed.getTime())) return toLocalIsoDate(parsed);
  }
  if (createdAtFallback) {
    const dt = new Date(createdAtFallback);
    if (!Number.isNaN(dt.getTime())) return toLocalIsoDate(dt);
  }
  return toLocalIsoDate();
}

export function formatIsoToLabel(isoKey) {
  const todayIso = toLocalIsoDate();
  const yesterdayIso = shiftIsoDate(todayIso, -1);
  const m = String(isoKey || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoKey || '';
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const pretty = dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  if (isoKey === todayIso) return `Today (${pretty})`;
  if (isoKey === yesterdayIso) return `Yesterday (${pretty})`;
  return pretty;
}

export function formatIsoShortDmy(isoKey) {
  const m = String(isoKey || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoKey || '';
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function formatTimeLabel(isoTimestamp) {
  if (!isoTimestamp) return '';
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

function round2(n) {
  const val = Number(n);
  if (!Number.isFinite(val)) return 0;
  return Number(val.toFixed(2));
}

function getBatterySaleAmount(sale) {
  if (sale?.grandTotal !== undefined && sale?.grandTotal !== null && Number.isFinite(Number(sale.grandTotal))) {
    return round2(Number(sale.grandTotal));
  }
  const batSum = Array.isArray(sale?.batteries) && sale.batteries.length > 0
    ? sale.batteries.reduce((acc, u) => acc + (Number(u?.paidAmount ?? u?.sellingPrice ?? 0) || 0), 0)
    : (Number(sale?.paidAmount ?? sale?.sellingPrice ?? 0) || 0);
  const other = Number(sale?.otherItemsTotal || 0) || 0;
  return round2(batSum + other);
}

/**
 * Normalizes Bills, Estimates, Battery Chalans, and Quotations into one flat array of ledger entries.
 */
export function normalizeLedgerEntries({ invoices = [], batterySales = [], quotations = [] } = {}) {
  const entries = [];

  for (const inv of (Array.isArray(invoices) ? invoices : [])) {
    const kind = String(inv?.docType || 'BILL').toUpperCase() === 'ESTIMATE' ? 'ESTIMATE' : 'BILL';
    const paymentMode = String(inv?.paymentMode || 'CASH').trim().toUpperCase();
    const paymentStatus = String(inv?.paymentStatus || (kind === 'ESTIMATE' ? 'ESTIMATE' : 'PAID')).trim().toUpperCase();
    const isCredit = paymentStatus === 'CREDIT' || paymentStatus === 'PENDING' || paymentMode === 'CREDIT';
    const dateIso = parseDocDateToIso(inv?.documentDate, inv?.createdAt);
    entries.push({
      uid: `${kind}:${inv?.invoiceNumber}`,
      kind,
      id: inv?.invoiceNumber || '',
      docNumber: inv?.invoiceNumber || '',
      dateIso,
      displayDate: formatIsoShortDmy(dateIso),
      timeLabel: formatTimeLabel(inv?.createdAt),
      createdAt: inv?.createdAt || '',
      customerName: inv?.customerName || 'Cash Customer',
      customerPhone: inv?.customerPhone || '',
      vehicleNumber: inv?.vehicleNumber || '',
      amount: round2(inv?.grandTotal || 0),
      paymentMode,
      paymentStatus,
      isCredit,
      isVerified: Boolean(inv?.paymentVerified),
      verifiedAt: inv?.verifiedAt || null,
      verifiedNote: inv?.verifiedNote || '',
      convertedToBill: inv?.convertedToBill || null,
      convertedFrom: inv?.convertedFromEstimate || inv?.convertedFromChalan || null,
      raw: inv
    });
  }

  for (const sale of (Array.isArray(batterySales) ? batterySales : [])) {
    const paymentMode = String(sale?.paymentMode || 'CASH').trim().toUpperCase();
    const paymentStatus = String(sale?.paymentStatus || 'PAID').trim().toUpperCase();
    const isCredit = paymentStatus === 'CREDIT' || paymentStatus === 'PENDING' || paymentMode === 'CREDIT';
    const dateIso = parseDocDateToIso(sale?.saleDate || sale?.saleDateIso, sale?.createdAt);
    const amount = getBatterySaleAmount(sale);
    entries.push({
      uid: `CHALAN:${sale?.saleId}`,
      kind: 'CHALAN',
      id: sale?.saleId || '',
      docNumber: sale?.chalanNumber || sale?.billNumber || sale?.saleId || '',
      dateIso,
      displayDate: formatIsoShortDmy(dateIso),
      timeLabel: formatTimeLabel(sale?.createdAt),
      createdAt: sale?.createdAt || '',
      customerName: sale?.customerName || 'Walk-in Customer',
      customerPhone: sale?.customerPhone || '',
      vehicleNumber: sale?.vehicleNumber || '',
      amount,
      paymentMode,
      paymentStatus,
      isCredit,
      isVerified: Boolean(sale?.paymentVerified),
      verifiedAt: sale?.verifiedAt || null,
      verifiedNote: sale?.verifiedNote || '',
      convertedToBill: sale?.convertedToBill || null,
      convertedFrom: null,
      raw: sale
    });
  }

  for (const q of (Array.isArray(quotations) ? quotations : [])) {
    const dateIso = parseDocDateToIso(q?.quoteDate, q?.createdAt);
    const paymentMode = String(q?.paymentMode || 'ESTIMATE').trim().toUpperCase();
    const paymentStatus = String(q?.paymentStatus || 'QUOTE').trim().toUpperCase();
    entries.push({
      uid: `QUOTATION:${q?.quoteNumber}`,
      kind: 'QUOTATION',
      id: q?.quoteNumber || '',
      docNumber: q?.quoteNumber || '',
      dateIso,
      displayDate: formatIsoShortDmy(dateIso),
      timeLabel: formatTimeLabel(q?.createdAt),
      createdAt: q?.createdAt || '',
      customerName: q?.customerName || 'Walk-in Customer',
      customerPhone: q?.customerPhone || '',
      vehicleNumber: '',
      amount: round2(q?.grandTotal || 0),
      paymentMode,
      paymentStatus,
      isCredit: false,
      isVerified: Boolean(q?.paymentVerified),
      verifiedAt: q?.verifiedAt || null,
      verifiedNote: q?.verifiedNote || '',
      convertedToBill: null,
      convertedFrom: null,
      raw: q
    });
  }

  return entries.sort((a, b) => {
    if (a.dateIso !== b.dateIso) return b.dateIso.localeCompare(a.dateIso);
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  });
}

/**
 * Computes totals, payment mode breakdown, credit/debit totals, verification counts,
 * and day-by-day earnings for a given date range & filters.
 */
export function computeLedgerSummary(
  allEntries = [],
  {
    includeTypes = DEFAULT_INCLUDE_TYPES,
    fromIso = toLocalIsoDate(),
    toIso = toLocalIsoDate(),
    paymentFilter = 'ALL', // 'ALL' | 'PAID' | 'CREDIT' | 'CASH' | 'UPI' | 'CARD' | 'BANK'
    verificationFilter = 'ALL', // 'ALL' | 'UNVERIFIED' | 'VERIFIED'
    search = '',
    cashEntries = []
  } = {}
) {
  const start = fromIso <= toIso ? fromIso : toIso;
  const end = fromIso <= toIso ? toIso : fromIso;
  const q = String(search || '').trim().toLowerCase();

  // Filter by date range and included doc types
  const inRangeByType = allEntries.filter(e =>
    e.dateIso >= start &&
    e.dateIso <= end &&
    Boolean(includeTypes[e.kind])
  );

  // Prevent double-counting Estimates/Chalans that were already converted to a Bill when Bills are enabled
  let skippedConvertedCount = 0;
  const activeEntries = inRangeByType.map(e => {
    const isDuplicateConverted = Boolean(
      includeTypes.BILL &&
      (e.kind === 'ESTIMATE' || e.kind === 'CHALAN') &&
      e.convertedToBill
    );
    if (isDuplicateConverted) skippedConvertedCount++;
    return { ...e, excludedAsDuplicate: isDuplicateConverted };
  });

  // Totals across active (non-duplicate) docs in range (before search/sub-filters)
  let totalSale = 0;
  let totalCount = 0;
  let paidTotal = 0;
  let cashTotal = 0;
  let upiTotal = 0;
  let cardTotal = 0;
  let bankTotal = 0;
  let otherPaidTotal = 0;
  let creditPendingTotal = 0;
  let creditCount = 0;
  let verifiedTotal = 0;
  let verifiedCount = 0;
  let unverifiedTotal = 0;
  let unverifiedCount = 0;

  const dayMap = new Map();

  for (const e of activeEntries) {
    if (e.excludedAsDuplicate) continue;
    totalSale += e.amount;
    totalCount += 1;

    if (e.isCredit) {
      creditPendingTotal += e.amount;
      creditCount += 1;
    } else if (e.kind !== 'QUOTATION') {
      // Bills, Estimates (not converted), Chalans count as collected unless marked Credit/Pending
      paidTotal += e.amount;
      if (e.paymentMode === 'CASH') cashTotal += e.amount;
      else if (e.paymentMode === 'UPI') upiTotal += e.amount;
      else if (e.paymentMode === 'CARD') cardTotal += e.amount;
      else if (e.paymentMode === 'BANK') bankTotal += e.amount;
      else otherPaidTotal += e.amount;
    }

    if (e.isVerified) {
      verifiedTotal += e.amount;
      verifiedCount += 1;
    } else {
      unverifiedTotal += e.amount;
      unverifiedCount += 1;
    }

    if (!dayMap.has(e.dateIso)) {
      dayMap.set(e.dateIso, {
        dateIso: e.dateIso,
        label: formatIsoToLabel(e.dateIso),
        total: 0,
        count: 0,
        cash: 0,
        upi: 0,
        card: 0,
        bank: 0,
        credit: 0,
        unverifiedCount: 0,
        manualCredit: 0,
        manualDebit: 0,
        entries: []
      });
    }
    const d = dayMap.get(e.dateIso);
    d.total = round2(d.total + e.amount);
    d.count += 1;
    if (e.isCredit) d.credit = round2(d.credit + e.amount);
    else if (e.kind !== 'QUOTATION') {
      if (e.paymentMode === 'CASH') d.cash = round2(d.cash + e.amount);
      else if (e.paymentMode === 'UPI') d.upi = round2(d.upi + e.amount);
      else if (e.paymentMode === 'CARD') d.card = round2(d.card + e.amount);
      else if (e.paymentMode === 'BANK') d.bank = round2(d.bank + e.amount);
    }
    if (!e.isVerified) d.unverifiedCount += 1;
    d.entries.push(e);
  }

  // Manual Debit / Credit Cash Ledger Entries in range
  const rangeCashEntries = (Array.isArray(cashEntries) ? cashEntries : [])
    .filter(c => c.dateIso >= start && c.dateIso <= end)
    .sort((a, b) => (a.dateIso !== b.dateIso ? b.dateIso.localeCompare(a.dateIso) : String(b.createdAt || '').localeCompare(String(a.createdAt || ''))));

  let manualCreditTotal = 0;
  let manualCreditCash = 0;
  let manualDebitTotal = 0;
  let manualDebitCash = 0;
  for (const c of rangeCashEntries) {
    const amt = Number(c.amount || 0) || 0;
    const mode = String(c.paymentMode || 'CASH').toUpperCase();
    if (!dayMap.has(c.dateIso)) {
      dayMap.set(c.dateIso, {
        dateIso: c.dateIso,
        label: formatIsoToLabel(c.dateIso),
        total: 0,
        count: 0,
        cash: 0,
        upi: 0,
        card: 0,
        bank: 0,
        credit: 0,
        unverifiedCount: 0,
        manualCredit: 0,
        manualDebit: 0,
        entries: []
      });
    }
    const d = dayMap.get(c.dateIso);
    if (c.direction === 'CREDIT') {
      manualCreditTotal += amt;
      if (mode === 'CASH') manualCreditCash += amt;
      d.manualCredit = round2(d.manualCredit + amt);
    } else {
      manualDebitTotal += amt;
      if (mode === 'CASH') manualDebitCash += amt;
      d.manualDebit = round2(d.manualDebit + amt);
    }
  }

  // Filtered entries list for table display
  const filteredEntries = activeEntries.filter(e => {
    if (paymentFilter === 'PAID' && (e.isCredit || e.kind === 'QUOTATION')) return false;
    if (paymentFilter === 'CREDIT' && !e.isCredit) return false;
    if (['CASH', 'UPI', 'CARD', 'BANK'].includes(paymentFilter) && (e.isCredit || e.paymentMode !== paymentFilter)) return false;
    if (verificationFilter === 'UNVERIFIED' && (e.isVerified || e.excludedAsDuplicate)) return false;
    if (verificationFilter === 'VERIFIED' && !e.isVerified) return false;
    if (q) {
      const hay = `${e.docNumber} ${e.customerName} ${e.customerPhone} ${e.vehicleNumber} ${e.verifiedNote} ${e.kind} ${e.paymentMode}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const byDay = Array.from(dayMap.values()).sort((a, b) => b.dateIso.localeCompare(a.dateIso));

  return {
    fromIso: start,
    toIso: end,
    totalSale: round2(totalSale),
    totalCount,
    skippedConvertedCount,
    paidTotal: round2(paidTotal),
    cashTotal: round2(cashTotal),
    upiTotal: round2(upiTotal),
    cardTotal: round2(cardTotal),
    bankTotal: round2(bankTotal),
    otherPaidTotal: round2(otherPaidTotal),
    creditPendingTotal: round2(creditPendingTotal),
    creditCount,
    verifiedTotal: round2(verifiedTotal),
    verifiedCount,
    unverifiedTotal: round2(unverifiedTotal),
    unverifiedCount,
    manualCreditTotal: round2(manualCreditTotal),
    manualDebitTotal: round2(manualDebitTotal),
    netCashInDrawer: round2(cashTotal + manualCreditCash - manualDebitCash),
    cashEntries: rangeCashEntries,
    filteredEntries,
    byDay
  };
}
