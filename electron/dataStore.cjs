const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const backupEngine = require('./backupEngine.cjs');

// Production Data Persistence: In packaged app, persist to Windows %APPDATA% so updates never wipe data
let appDataDir = null;
try {
  const electron = require('electron');
  const app = electron.app || (electron.remote && electron.remote.app);
  if (app && typeof app.getPath === 'function' && app.isPackaged) {
    appDataDir = path.join(app.getPath('userData'), 'data');
  }
} catch (e) {}

const DEV_DATA_DIR = path.join(__dirname, '..', 'data');
const DATA_DIR = appDataDir || process.env.AUTOSTATION_DATA_DIR || DEV_DATA_DIR;
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
const DB_FILE = path.join(DATA_DIR, 'price_master_db.json');
const PREVIOUS_LISTS_FILE = path.join(DATA_DIR, 'previous_lists_db.json');

// Ensure data directories exist
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(BACKUPS_DIR)) {
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
}

// In production, seed the database with catalog from bundled template on first run
if (appDataDir && !fs.existsSync(DB_FILE)) {
  const seedFile = path.join(DEV_DATA_DIR, 'price_master_db.json');
  if (fs.existsSync(seedFile)) {
    try {
      fs.copyFileSync(seedFile, DB_FILE);
    } catch (err) {
      console.log('Error seeding DB from template:', err.message);
    }
  }
}

const DEFAULT_SETTINGS = {
  storeName: 'Shrisaimotor',
  branchName: 'Main Auto Spares Branch',
  branchAddress: '',
  branchPhone: '',
  branchGstin: '',
  dealerCode: '16301',
  exideDealerName: 'SHREE SAI MOTORS',
  bankName: '',
  bankAccountName: '',
  bankAccountNumber: '',
  bankIfsc: '',
  bankBranch: '',
  bankUpiId: '',
  calculationMode: 'TIP_MARKUP', // 'NDP_INCL_GST', 'TIP_MARKUP', 'MRP_MARKUP'
  defaultProfitPercent: 15,     // 15%
  rounding: 'none',             // 'none' (Exact unrounded pricing by default), 'round_1', 'round_5', 'round_10'
  displayTaxInclusive: true,    // Show selling price with GST prominently
  ownerPin: '1234',             // Default PIN for owner login
  workerPin: '',                // Optional PIN for worker (empty = 1-click access)
  masterBackupPassword: '',     // Saved password for encrypted auto/mirror .ssmbak backups
  backupMirrorFolder: '',       // Custom local/USB/Drive folder for auto-mirroring
  autoMirrorEnabled: true,      // Mirror daily encrypted snapshots automatically
  autoOneDriveSync: true,       // Auto-detect Windows OneDrive\Shrisaimotor_Backups when no custom mirror set
  updateRepo: '',               // Optional GitHub public repo override (e.g. "username/shrisaimotor-autostation")
  lastAutoBackupAt: null,
  lastAutoBackupFile: null,
  taxSlabs: ['0%', '5%', '12%', '18%', '28%'],
  brandRules: {}, // Per-brand default rules: { 'MG India': { mode: 'TIP_MARKUP', profitPercent: 15 } }
  defaultColumns: ['partCode', 'description', 'mrp', 'sellingPrice', 'purchaseCost', 'profit'],
  brandColumns: {}, // Per-brand column layout: { 'Exide': ['partCode', 'description', 'warranty', 'mrp', 'sellingPrice', 'purchaseCost', 'profit'] }
  customColumns: [], // User-created custom columns: [{ id: 'custom_ah', label: 'Capacity (Ah)' }]
  productCategories: ['Spare Parts', 'Batteries', 'Tyres & Tubes', 'Tractor Implements', 'Lubricants & Oils', 'Accessories'],
  brandCategories: {
    Exide: 'Batteries',
    Amaron: 'Batteries',
    'SF Sonic': 'Batteries',
    Luminous: 'Batteries',
    Livguard: 'Batteries',
    MRF: 'Tyres & Tubes',
    BKT: 'Tyres & Tubes',
    Apollo: 'Tyres & Tubes',
    CEAT: 'Tyres & Tubes',
    JK: 'Tyres & Tubes',
    'Tractor Implements': 'Tractor Implements',
    'MG India': 'Spare Parts',
    Bosch: 'Spare Parts',
    Mahindra: 'Spare Parts',
    Bajaj: 'Spare Parts'
  },
  stockLocations: ['Rack A-1', 'Rack A-2', 'Rack B-1', 'Counter Shelf', 'Godown'],
  batteryFitments: ['Tractor', 'Car / SUV', 'Truck / Commercial', '2-Wheeler', 'Inverter / Home UPS', 'E-Rickshaw'],
  vehicleTypes: ['Tractor', 'Car / SUV', 'Truck / Commercial', 'Harvester', 'Rotavator / Implement', '2-Wheeler', '3-Wheeler / Auto', 'Inverter / Home UPS'],
  vehicleModels: [
    'Mahindra 575 DI',
    'Mahindra Arjun 555 DI',
    'Swaraj 744 FE',
    'Swaraj 855 FE',
    'John Deere 5310',
    'Sonalika DI 750 III',
    'Eicher 380',
    'Farmtrac 60',
    'New Holland 3630',
    'Mahindra Bolero Pickup',
    'Tata Ace Gold',
    'Maruti Swift / Dzire'
  ],
  batteryModels: [
    { name: 'XP880 (88Ah)', warranty: '45F + 20P', totalMonths: 65, prorataMonths: 20, capacityAh: '88Ah' },
    { name: 'JK88L Tractor', warranty: '45F + 20P', totalMonths: 65, prorataMonths: 20, capacityAh: '88Ah' },
    { name: 'MLDIN50', warranty: '45F + 20P', totalMonths: 65, prorataMonths: 20, capacityAh: '50Ah' },
    { name: 'IMTT1500 Inverter', warranty: '60M (36F+24P)', totalMonths: 60, prorataMonths: 24, capacityAh: '150Ah' }
  ],
  batteryChalanColumns: [
    'billNumber', 'chalanNumber', 'saleDate', 'customerName', 'customerAddress',
    'customerPhone', 'batteryFitment', 'batteryModel', 'serialNumber', 'warranty',
    'freePeriod', 'prorataPeriod', 'paidAmount', 'replacementBattery'
  ],
  profitBrackets: [
    { id: 'br_1', name: 'Low Margin (10%)', mode: 'TIP_MARKUP', profitPercent: 10 },
    { id: 'br_2', name: 'Standard Store (15%)', mode: 'TIP_MARKUP', profitPercent: 15 },
    { id: 'br_3', name: 'High Margin (25%)', mode: 'TIP_MARKUP', profitPercent: 25 },
    { id: 'br_4', name: 'MRP Counter (+10%)', mode: 'MRP_MARKUP', profitPercent: 10 }
  ],
  slabRules: [
    { id: 'slab_1', minNdp: 0, maxNdp: 500, mode: 'TIP_MARKUP', profitPercent: 25, enabled: false },
    { id: 'slab_2', minNdp: 501, maxNdp: 5000, mode: 'TIP_MARKUP', profitPercent: 18, enabled: false },
    { id: 'slab_3', minNdp: 5001, maxNdp: 9999999, mode: 'TIP_MARKUP', profitPercent: 12, enabled: false }
  ]
};

function normalizeMode(mode) {
  if (!mode || mode === 'NDP_MARKUP' || mode === 'TARGET_MARGIN') return 'TIP_MARKUP';
  if (mode === 'MRP_DISCOUNT' || mode === 'MRP_DISCOUNT_RS') return 'MRP_MARKUP';
  return mode;
}

function normalizeGstNumber(gst) {
  return parseFloat(String(gst || '0').replace('%', '')) || 0;
}

function normalizeGstLabel(gst) {
  return `${normalizeGstNumber(gst)}%`;
}

function roundPrice(val, method) {
  if (isNaN(val)) return 0;
  switch (method) {
    case 'round_1':
      return Math.round(val);
    case 'round_5':
      return Math.round(val / 5) * 5;
    case 'round_10':
      return Math.round(val / 10) * 10;
    default:
      return Number(val.toFixed(2));
  }
}

/**
 * Calculates selling price, TIP (Tax-Inclusive Purchase), and profit for an item.
 * Modes:
 *  - NDP_INCL_GST: NDP already includes GST -> Final = NDP * (1 + profit%)
 *  - TIP_MARKUP:   NDP excludes GST -> TIP = NDP * (1 + GST%) -> Final = TIP * (1 + profit%)
 *  - MRP_MARKUP:   MRP already includes GST -> Final = MRP * (1 + profit%)
 *  - FIXED_PRICE:  Fixed final customer selling price (₹)
 *  - FIXED_PROFIT: Fixed profit (₹) added on top of purchase cost (TIP or NDP)
 */
function resolveBrandRule(settings, brandName) {
  const rules = settings?.brandRules || {};
  if (!brandName) return null;
  if (rules[brandName]) return rules[brandName];
  const lower = String(brandName).trim().toLowerCase();
  const key = Object.keys(rules).find(k => k.toLowerCase() === lower);
  return key ? rules[key] : null;
}

function calculateItemPricing(item, settings) {
  const ndp = Number(item.ndp) || 0;
  const mrp = Number(item.mrp) || 0;
  const gstRate = parseFloat(String(item.gst || '0').replace('%', '')) || 0;

  // Priority: 1. Item custom override -> 2. Brand default rule -> 3. Fallback default
  const brandRule = resolveBrandRule(settings, item.brand || 'MG India');
  let mode = normalizeMode(brandRule?.mode || settings.calculationMode);
  let percent = brandRule ? (Number(brandRule.profitPercent) || 0) : Number(settings?.defaultProfitPercent ?? 15);
  let isOverride = false;
  let fixedAmount = null;
  let bracketName = null;
  let ruleSource = brandRule ? 'BRAND' : 'DEFAULT';

  // Check if item has custom override (ignore 'GLOBAL' so it inherits brand/default rule)
  if (item.pricingOverride && item.pricingOverride.mode && item.pricingOverride.mode !== 'GLOBAL') {
    mode = normalizeMode(item.pricingOverride.mode);
    percent = Number(item.pricingOverride.value) || 0;
    bracketName = item.pricingOverride.bracketName || null;
    if (mode === 'FIXED_PRICE' || mode === 'FIXED_PROFIT' || mode === 'MRP_MARKUP_RS') {
      fixedAmount = Number(item.pricingOverride.value) || 0;
    }
    isOverride = true;
    ruleSource = 'PRODUCT';
  } else if (!brandRule && settings.slabRules && settings.slabRules.length > 0) {
    // Check slab rules if enabled
    const matchingSlab = settings.slabRules.find(s => s.enabled && ndp >= s.minNdp && ndp <= s.maxNdp);
    if (matchingSlab) {
      mode = normalizeMode(matchingSlab.mode);
      percent = Number(matchingSlab.profitPercent) || 0;
    }
  }

  // Purchase cost calculation: TIP = NDP + GST (unless NDP already includes GST)
  const ndpIncludesGst = mode === 'NDP_INCL_GST' || Boolean(item.ndpIncludesGst);
  const tip = ndpIncludesGst
    ? Number(ndp.toFixed(2))
    : Number((ndp * (1 + gstRate / 100)).toFixed(2));

  let rawFinalPrice = 0;

  switch (mode) {
    case 'NDP_INCL_GST':
      // NDP already includes GST -> Final = NDP + Profit %
      rawFinalPrice = ndp * (1 + (percent / 100));
      break;

    case 'MRP_MARKUP':
      // MRP already includes GST -> Final = MRP + Profit %; fallback to Cost+GST+Profit% if MRP not provided
      rawFinalPrice = mrp > 0
        ? mrp * (1 + (percent / 100))
        : tip * (1 + (percent / 100));
      break;

    case 'MRP_MARKUP_RS': {
      // Fixed ₹ added on top of printed MRP (e.g. Tyre MRP + ₹500); falls back to MSP + ₹ if MRP is 0
      const addRs = fixedAmount !== null ? fixedAmount : percent;
      rawFinalPrice = mrp > 0
        ? mrp + addRs
        : tip + addRs;
      break;
    }

    case 'FIXED_PRICE':
      // Exact fixed selling price (inclusive of tax)
      rawFinalPrice = fixedAmount !== null
        ? fixedAmount
        : (mrp > 0 ? mrp : tip * (1 + (percent / 100)));
      break;

    case 'FIXED_PROFIT':
      // Fixed rupee profit added on purchase cost (TIP or NDP)
      rawFinalPrice = tip + (fixedAmount !== null ? fixedAmount : 0);
      break;

    case 'TIP_MARKUP':
    default:
      // TIP = NDP + GST -> Final = TIP + (Profit % of TIP)
      rawFinalPrice = tip * (1 + (percent / 100));
      break;
  }

  const finalPriceWithTax = roundPrice(rawFinalPrice, settings.rounding);
  const sellingPriceExclTax = gstRate > 0
    ? Number((finalPriceWithTax / (1 + gstRate / 100)).toFixed(2))
    : finalPriceWithTax;
  const taxAmount = Number((finalPriceWithTax - sellingPriceExclTax).toFixed(2));

  // Net profit compared against effective landed purchase cost (TIP / tax-incl. NDP)
  const hasCost = tip > 0;
  const profitAmount = hasCost ? Number((finalPriceWithTax - tip).toFixed(2)) : null;
  const profitPercentOnCost = hasCost && profitAmount !== null ? Number(((profitAmount / tip) * 100).toFixed(2)) : 0;
  const profitPercentOnMRP = mrp > 0 ? Number((((finalPriceWithTax - mrp) / mrp) * 100).toFixed(2)) : 0;
  const marginWarning = hasCost && finalPriceWithTax < tip;

  let label = `Cost +${percent}%`;
  if (mode === 'NDP_INCL_GST') label = `Cost (Incl. GST) +${percent}%`;
  else if (mode === 'MRP_MARKUP') label = `MRP +${percent}%`;
  else if (mode === 'MRP_MARKUP_RS') label = `MRP +₹${fixedAmount !== null ? fixedAmount : percent}`;
  else if (mode === 'FIXED_PRICE') label = `Fixed ₹${fixedAmount}`;
  else if (mode === 'FIXED_PROFIT') label = `Cost +₹${fixedAmount}`;
  if (bracketName) label = `${bracketName}`;

  return {
    ...item,
    tip,
    msp: tip,
    hasCost,
    ndpIncludesGst,
    marginWarning,
    pricingRule: {
      mode,
      percent,
      fixedAmount,
      isOverride,
      ruleSource,
      bracketName,
      label
    },
    sellingPriceExclTax,
    taxAmount,
    finalPriceWithTax,
    profitAmount,
    profitPercentOnCost,
    profitPercentOnMRP
  };
}

function calculateMasterItemMsp(item) {
  const ndp = Number(item.ndp) || 0;
  const gstRate = parseFloat(String(item.gst || '0').replace('%', '')) || 0;
  const ndpIncludesGst = Boolean(item.ndpIncludesGst);
  const tip = ndpIncludesGst
    ? Number(ndp.toFixed(2))
    : Number((ndp * (1 + gstRate / 100)).toFixed(2));
  return {
    ...item,
    tip,
    msp: tip,
    hasCost: tip > 0,
    ndpIncludesGst,
    marginWarning: false,
    pricingRule: null,
    sellingPriceExclTax: null,
    taxAmount: 0,
    finalPriceWithTax: null,
    profitAmount: null,
    profitPercentOnCost: 0,
    profitPercentOnMRP: 0
  };
}

function hasExplicitPricingRule(item) {
  return Boolean(
    item &&
    item.pricingOverride &&
    item.pricingOverride.mode &&
    item.pricingOverride.mode !== 'GLOBAL'
  );
}

function calculateMasterOrRegular(item, settings) {
  // Regular Store items always calculate selling price.
  // Master Catalog items start as MSP-only on upload (no forced formula),
  // AND immediately calculate Selling Price & Profit once you explicitly set a rule on them.
  if (item && (item.isRegularlySold || hasExplicitPricingRule(item))) {
    return calculateItemPricing(item, settings);
  }
  return calculateMasterItemMsp(item);
}

/**
 * Loads entire database from disk.
 */
function loadData() {
  if (!fs.existsSync(DB_FILE)) {
    return {
      settings: DEFAULT_SETTINGS,
      metadata: { lastUpdated: null, activeListTitle: 'No price list uploaded yet' },
      products: {},
      history: []
    };
  }

  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const db = JSON.parse(raw);
    db.settings = { ...DEFAULT_SETTINGS, ...(db.settings || {}) };
    db.settings.calculationMode = normalizeMode(db.settings.calculationMode);
    if (!Array.isArray(db.settings.taxSlabs) || db.settings.taxSlabs.length === 0) {
      db.settings.taxSlabs = [...DEFAULT_SETTINGS.taxSlabs];
    }
    if (!Array.isArray(db.settings.defaultColumns) || db.settings.defaultColumns.length === 0) {
      db.settings.defaultColumns = [...DEFAULT_SETTINGS.defaultColumns];
    }
    if (!db.settings.brandColumns || typeof db.settings.brandColumns !== 'object') {
      db.settings.brandColumns = {};
    }
    if (!Array.isArray(db.settings.customColumns)) {
      db.settings.customColumns = [];
    }
    if (!Array.isArray(db.settings.productCategories) || db.settings.productCategories.length === 0) {
      db.settings.productCategories = [...DEFAULT_SETTINGS.productCategories];
    }
    db.settings.brandCategories = {
      ...DEFAULT_SETTINGS.brandCategories,
      ...(db.settings.brandCategories && typeof db.settings.brandCategories === 'object' ? db.settings.brandCategories : {})
    };
    if (!Array.isArray(db.settings.stockLocations) || db.settings.stockLocations.length === 0) {
      db.settings.stockLocations = [...DEFAULT_SETTINGS.stockLocations];
    }
    if (!Array.isArray(db.settings.profitBrackets) || db.settings.profitBrackets.length === 0) {
      db.settings.profitBrackets = [...DEFAULT_SETTINGS.profitBrackets];
    }
    // Exact price default: do not round off values when unset (preserve explicit round_1 if chosen)
    if (!db.settings.rounding) {
      db.settings.rounding = 'none';
    }
    db.partReplacements = db.partReplacements || {};
    db.partHistoryRecords = db.partHistoryRecords || [];
    db.customBrands = db.customBrands || [];

    // AutoStation OS Modular Tables
    db.invoices = db.invoices || [];
    db.quotations = db.quotations || [];
    db.batterySales = db.batterySales || [];
    db.exideClaimSheets = db.exideClaimSheets || [];
    db.serviceJobCards = db.serviceJobCards || [];
    db.productCategories = db.productCategories || ['Spare Parts', 'Tractor Implements', 'Batteries', 'Lubricants & Oils', 'Accessories'];

    // Ensure every product has a brand tag
    if (db.products) {
      for (const [code, item] of Object.entries(db.products)) {
        if (!item.brand) {
          if (code.startsWith('BOSCH-')) item.brand = 'Bosch';
          else if (code.startsWith('TRAC-')) item.brand = 'Tractor Implements';
          else item.brand = 'MG India';
        }
      }
    }
    return db;
  } catch (err) {
    console.error('Failed to parse DB_FILE:', err);
    return {
      settings: DEFAULT_SETTINGS,
      metadata: { lastUpdated: null, activeListTitle: 'Error loading database' },
      products: {},
      history: [],
      partReplacements: {},
      partHistoryRecords: []
    };
  }
}

/**
 * Saves database to disk using crash-safe atomic write.
 */
function saveData(db) {
  backupEngine.atomicWriteFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
  return true;
}

/**
 * Creates a backup file in data/backups/
 */
function createBackup(db, reason = 'auto') {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFilename = `backup_${reason}_${timestamp}.json`;
  const backupPath = path.join(BACKUPS_DIR, backupFilename);
  backupEngine.atomicWriteFileSync(backupPath, JSON.stringify(db, null, 2), 'utf8');

  // Auto-prune older pre-import / pre-delete snapshots so only latest 5 auto-snapshots stay on disk
  try {
    if (reason !== 'manual_backup' && fs.existsSync(BACKUPS_DIR)) {
      const autoFiles = fs.readdirSync(BACKUPS_DIR)
        .filter(f => f.startsWith('backup_') && !f.startsWith('backup_manual_backup_') && f.endsWith('.json'))
        .map(f => ({ name: f, mtime: fs.statSync(path.join(BACKUPS_DIR, f)).mtimeMs }))
        .sort((a, b) => b.mtime - a.mtime);
      for (const stale of autoFiles.slice(5)) {
        try { fs.unlinkSync(path.join(BACKUPS_DIR, stale.name)); } catch (_) {}
      }
    }
  } catch (_) {}

  return { filename: backupFilename, path: backupPath };
}

/**
 * Separate Database File for Previously Uploaded Lists (previous_lists_db.json)
 */
function loadPreviousLists() {
  if (!fs.existsSync(PREVIOUS_LISTS_FILE)) {
    return { lists: [] };
  }
  try {
    const raw = fs.readFileSync(PREVIOUS_LISTS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return { lists: Array.isArray(parsed.lists) ? parsed.lists : [] };
  } catch (err) {
    console.error('Failed to parse PREVIOUS_LISTS_FILE:', err);
    return { lists: [] };
  }
}

function savePreviousLists(data) {
  backupEngine.atomicWriteFileSync(PREVIOUS_LISTS_FILE, JSON.stringify(data, null, 2), 'utf8');
  return true;
}

function saveUploadedListRecord(parsedResult, targetBrand, summary = {}) {
  const prevDb = loadPreviousLists();
  const listId = summary.importId || `list_${Date.now()}`;
  const entry = {
    listId,
    timestamp: summary.timestamp || new Date().toISOString(),
    effectiveFrom: String(summary.effectiveFrom || summary.validFrom || '').trim(),
    validFrom: String(summary.effectiveFrom || summary.validFrom || '').trim(),
    filename: parsedResult.metadata?.filename || 'Uploaded Price List',
    docTitle: parsedResult.metadata?.docTitle || parsedResult.metadata?.filename || 'Supplier Price List',
    brand: targetBrand || 'MG India',
    totalItems: parsedResult.items?.length || 0,
    summary: {
      newCount: summary.newCount || 0,
      changedCount: summary.changedCount || 0,
      discontinuedCount: summary.discontinuedCount || 0,
      unchangedCount: summary.unchangedCount || 0,
      keptOldCount: summary.keptOldCount || 0
    },
    items: (parsedResult.items || []).map(it => ({
      partCode: it.partCode,
      description: it.description,
      hsn: it.hsn || '84329090',
      gst: it.gst || '18%',
      ndp: Number(it.ndp) || 0,
      mrp: Number(it.mrp) || 0,
      warranty: it.warranty || null,
      customFields: it.customFields || null,
      brand: it.brand || targetBrand || 'MG India',
      oldSku: it.oldSku || null
    }))
  };

  prevDb.lists.unshift(entry);
  // Keep up to 30 full uploaded lists in separate DB file
  prevDb.lists = prevDb.lists.slice(0, 30);
  savePreviousLists(prevDb);
  return entry;
}

function getPreviousLists() {
  const prevDb = loadPreviousLists();
  return prevDb.lists.map(({ items, ...meta }) => ({
    ...meta,
    itemCount: Array.isArray(items) ? items.length : meta.totalItems
  }));
}

function getPreviousListDetails(listId) {
  const prevDb = loadPreviousLists();
  return prevDb.lists.find(l => l.listId === listId) || null;
}

function deletePreviousList(listId) {
  const prevDb = loadPreviousLists();
  prevDb.lists = prevDb.lists.filter(l => l.listId !== listId);
  savePreviousLists(prevDb);
  return { success: true };
}

function deleteHistoryRecord(importId) {
  const db = loadData();
  db.history = (db.history || []).filter(h => h.importId !== importId);
  saveData(db);

  // Also keep previous_lists_db.json in sync
  const prevDb = loadPreviousLists();
  const nextPrev = prevDb.lists.filter(l => l.listId !== importId);
  if (nextPrev.length !== prevDb.lists.length) {
    savePreviousLists({ lists: nextPrev });
  }
  return { success: true };
}

function updateHistoryRecord(importId, updates = {}) {
  if (!importId) throw new Error('importId is required');
  const db = loadData();
  const nextEff = updates.effectiveFrom !== undefined ? updates.effectiveFrom : updates.validFrom;
  let updatedRecord = null;
  db.history = (db.history || []).map(h => {
    if (h.importId !== importId) return h;
    updatedRecord = {
      ...h,
      ...(nextEff !== undefined ? { effectiveFrom: String(nextEff || '').trim(), validFrom: String(nextEff || '').trim() } : {}),
      ...(updates.docTitle !== undefined && String(updates.docTitle).trim()
        ? { docTitle: String(updates.docTitle).trim() }
        : {})
    };
    return updatedRecord;
  });
  saveData(db);

  // Sync effectiveFrom / docTitle into previous_lists_db.json if present
  const prevDb = loadPreviousLists();
  let prevChanged = false;
  prevDb.lists = prevDb.lists.map(l => {
    if (l.listId !== importId) return l;
    prevChanged = true;
    return {
      ...l,
      ...(nextEff !== undefined ? { effectiveFrom: String(nextEff || '').trim(), validFrom: String(nextEff || '').trim() } : {}),
      ...(updates.docTitle !== undefined && String(updates.docTitle).trim()
        ? { docTitle: String(updates.docTitle).trim() }
        : {})
    };
  });
  if (prevChanged) savePreviousLists(prevDb);

  return { success: Boolean(updatedRecord), record: updatedRecord };
}

function trimHistoryRecords({ keepPerBrand = 2, brand = null } = {}) {
  const keepN = Math.max(1, Math.min(20, Number(keepPerBrand) || 2));
  const targetBrandLower = brand ? String(brand).trim().toLowerCase() : null;
  const db = loadData();
  const countsByBrand = new Map();
  const removedIds = new Set();

  const keptHistory = [];
  for (const h of (db.history || [])) {
    const bKey = String(h.brand || 'MG India').trim().toLowerCase();
    if (targetBrandLower && bKey !== targetBrandLower) {
      keptHistory.push(h);
      continue;
    }
    const seen = countsByBrand.get(bKey) || 0;
    if (seen < keepN) {
      countsByBrand.set(bKey, seen + 1);
      keptHistory.push(h);
    } else if (h.importId) {
      removedIds.add(h.importId);
    }
  }

  db.history = keptHistory;
  saveData(db);

  // Also trim matching entries in previous_lists_db.json cleanly per brand
  const prevDb = loadPreviousLists();
  const prevCounts = new Map();
  const nextPrevLists = [];
  for (const l of prevDb.lists) {
    if (l.listId && removedIds.has(l.listId)) continue;
    const bKey = String(l.brand || 'MG India').trim().toLowerCase();
    if (targetBrandLower && bKey !== targetBrandLower) {
      nextPrevLists.push(l);
      continue;
    }
    const seen = prevCounts.get(bKey) || 0;
    if (seen < keepN) {
      prevCounts.set(bKey, seen + 1);
      nextPrevLists.push(l);
    }
  }
  if (nextPrevLists.length !== prevDb.lists.length) {
    savePreviousLists({ lists: nextPrevLists });
  }

  return { success: true, removedCount: removedIds.size, remainingHistory: keptHistory.length };
}

function pruneBackups(keepCount = 3) {
  const keep = Math.max(1, Math.min(30, Number(keepCount) || 3));
  if (!fs.existsSync(BACKUPS_DIR)) return { success: true, deletedCount: 0, remainingCount: 0 };
  const files = fs.readdirSync(BACKUPS_DIR)
    .filter(f => f.endsWith('.json'))
    .map(f => ({ name: f, mtime: fs.statSync(path.join(BACKUPS_DIR, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);

  let deletedCount = 0;
  for (const f of files.slice(keep)) {
    try {
      fs.unlinkSync(path.join(BACKUPS_DIR, f.name));
      deletedCount++;
    } catch (_) {}
  }
  return { success: true, deletedCount, remainingCount: Math.min(keep, files.length) };
}

function deleteBackupFile(filename) {
  const safeName = path.basename(String(filename || ''));
  if (!safeName || !safeName.endsWith('.json')) {
    throw new Error('Invalid backup filename');
  }
  const backupPath = path.join(BACKUPS_DIR, safeName);
  if (fs.existsSync(backupPath)) {
    fs.unlinkSync(backupPath);
  }
  return { success: true };
}

function comparePreviousLists(listIdA = 'CURRENT', listIdB) {
  const db = loadData();
  let itemsA = [];
  if (listIdA === 'CURRENT') {
    itemsA = Object.values(db.products || {});
  } else {
    const listA = getPreviousListDetails(listIdA);
    if (listA) itemsA = listA.items || [];
  }

  let productsB = db.products || {};
  let targetBrand = null;
  if (listIdB && listIdB !== 'CURRENT') {
    const listB = getPreviousListDetails(listIdB);
    if (listB) {
      targetBrand = listB.brand || null;
      productsB = {};
      for (const it of (listB.items || [])) {
        productsB[it.partCode] = it;
      }
    }
  }

  return comparePriceLists(itemsA, productsB, targetBrand);
}

function normalizeSkuKey(code) {
  return String(code || '').trim().replace(/\s+/g, ' ').toUpperCase();
}

function looseSkuKey(code) {
  return normalizeSkuKey(code).replace(/\s+/g, '');
}

function buildSkuLookupIndex(productsMap) {
  const exactMap = new Map();
  const looseMap = new Map();
  const oldSkuMap = new Map();
  for (const [key, item] of Object.entries(productsMap || {})) {
    const norm = normalizeSkuKey(key);
    exactMap.set(norm, { key, item });
    const loose = looseSkuKey(key);
    if (loose && !looseMap.has(loose)) {
      looseMap.set(loose, { key, item });
    } else if (loose && looseMap.has(loose)) {
      looseMap.set(loose, null); // ambiguous loose match, skip fuzzy
    }
    if (Array.isArray(item?.previousPartCodes)) {
      for (const oldC of item.previousPartCodes) {
        const oldNorm = normalizeSkuKey(oldC);
        if (oldNorm && !oldSkuMap.has(oldNorm)) {
          oldSkuMap.set(oldNorm, { key, item });
        }
      }
    }
  }
  return { exactMap, looseMap, oldSkuMap };
}

function lookupProductEntry(lookupIndex, rawCode) {
  const norm = normalizeSkuKey(rawCode);
  if (!norm) return null;
  if (lookupIndex.exactMap.has(norm)) return lookupIndex.exactMap.get(norm);
  const loose = looseSkuKey(norm);
  const looseHit = loose ? lookupIndex.looseMap.get(loose) : null;
  if (looseHit) return looseHit;
  if (lookupIndex.oldSkuMap.has(norm)) return lookupIndex.oldSkuMap.get(norm);
  return null;
}

function resolveSyncFields(syncFields) {
  return {
    description: syncFields?.description !== false,
    ndp: syncFields?.ndp !== false,
    mrp: syncFields?.mrp !== false,
    gst: syncFields?.gst !== false,
    hsn: syncFields?.hsn !== false,
    warranty: syncFields?.warranty !== false,
    oldSku: syncFields?.oldSku !== false,
    customFields: syncFields?.customFields !== false
  };
}

/**
 * Ingests newly parsed PDF items, compares with existing products,
 * updates prices (respecting keepExistingPriceCodes, syncFields, & oldSku merges), preserves overrides,
 * logs audit history, saves to separate previous_lists_db.json, and creates backup.
 */
function ingestParsedPDF(parsedResult, customSettings, options = {}) {
  const db = loadData();
  // Never overwrite entire db.settings with a potentially stale frontend snapshot
  const settings = { ...(db.settings || DEFAULT_SETTINGS) };
  if (customSettings && typeof customSettings === 'object') {
    if (customSettings.calculationMode) settings.calculationMode = normalizeMode(customSettings.calculationMode);
    if (customSettings.defaultProfitPercent !== undefined && !Number.isNaN(Number(customSettings.defaultProfitPercent))) {
      settings.defaultProfitPercent = Number(customSettings.defaultProfitPercent);
    }
    if (customSettings.rounding) settings.rounding = customSettings.rounding;
  }
  settings.calculationMode = normalizeMode(settings.calculationMode);

  // Create automatic backup before modification
  const backupInfo = createBackup(db, 'pre_import');

  const existingProducts = db.products || {};
  const targetBrand = (options.brand && String(options.brand).trim()) || 'MG India';
  // Scope matching to targetBrand (matching comparePriceLists) so another brand's identical SKU is never silently overwritten/rebranded
  const brandExistingProducts = {};
  for (const [k, v] of Object.entries(existingProducts)) {
    if ((v?.brand || 'MG India').toLowerCase() === targetBrand.toLowerCase()) {
      brandExistingProducts[k] = v;
    }
  }
  const existingLookup = buildSkuLookupIndex(brandExistingProducts);
  const syncFields = resolveSyncFields(options.syncFields);
  const newProducts = {};
  let newCount = 0;
  let priceChangeCount = 0;
  let unchangedCount = 0;
  let keptOldCount = 0;
  let duplicateRowsSkipped = 0;

  const now = new Date().toISOString();
  const processedExistingKeys = new Set();
  const newCodesSet = new Set();
  const seenUploadCodes = new Set();
  const keepExistingPriceSet = new Set((options.keepExistingPriceCodes || []).map(c => normalizeSkuKey(c)));
  const resetFixedOverrideSet = new Set((options.resetFixedPriceCodes || []).map(c => normalizeSkuKey(c)));
  const mergedOldCodesToRemove = new Set();

  // Determine explicit batch ndpIncludesGst override if supplied under either option name
  const batchNdpInclOverride = options.ndpIncludesGst !== undefined
    ? Boolean(options.ndpIncludesGst)
    : (options.ndpAlreadyInclGst !== undefined ? Boolean(options.ndpAlreadyInclGst) : undefined);

  db.settings = settings;
  db.settings.brandRules = db.settings.brandRules || {};
  if (options.brandRule && options.brandRule.mode) {
    db.settings.brandRules[targetBrand] = {
      mode: normalizeMode(options.brandRule.mode),
      profitPercent: Number(options.brandRule.profitPercent) || 0
    };
  }
  db.customBrands = db.customBrands || [];
  if (!db.customBrands.some(b => b.toLowerCase() === targetBrand.toLowerCase())) {
    db.customBrands.push(targetBrand);
  }
  // Auto-enable Warranty / mapped custom columns for this brand if imported items contain them
  db.settings.brandColumns = db.settings.brandColumns || {};
  db.settings.customColumns = Array.isArray(db.settings.customColumns) ? db.settings.customColumns : [];
  if (Array.isArray(options.newCustomColumns) && options.newCustomColumns.length > 0) {
    for (const nc of options.newCustomColumns) {
      if (nc && nc.id && nc.label && !db.settings.customColumns.some(c => c.id === nc.id)) {
        db.settings.customColumns.push({ id: nc.id, label: String(nc.label).trim() });
      }
    }
  }

  const hasImportedWarranty = parsedResult.items.some(it => it.warranty && String(it.warranty).trim() !== '');
  const importedCustomIds = Array.from(new Set(
    parsedResult.items.flatMap(it => it.customFields ? Object.keys(it.customFields) : [])
  ));
  if (hasImportedWarranty || importedCustomIds.length > 0) {
    const existingBrandCols = Array.isArray(db.settings.brandColumns[targetBrand]) && db.settings.brandColumns[targetBrand].length > 0
      ? [...db.settings.brandColumns[targetBrand]]
      : [...(db.settings.defaultColumns || DEFAULT_SETTINGS.defaultColumns)];
    if (hasImportedWarranty && !existingBrandCols.includes('warranty')) {
      const descIdx = existingBrandCols.indexOf('description');
      if (descIdx !== -1) existingBrandCols.splice(descIdx + 1, 0, 'warranty');
      else existingBrandCols.push('warranty');
    }
    for (const cid of importedCustomIds) {
      if (!existingBrandCols.includes(cid)) {
        const mrpIdx = existingBrandCols.indexOf('mrp');
        if (mrpIdx !== -1) existingBrandCols.splice(mrpIdx, 0, cid);
        else existingBrandCols.push(cid);
      }
    }
    db.settings.brandColumns[targetBrand] = existingBrandCols;
  }

  const isWholeCatalogReplace = Boolean(options.replaceEntireCatalog);

  // Regular store list choices from options
  const addAllNewToRegular = Boolean(options.addNewToRegular);
  const selectedNewRegularSet = new Set(options.selectedNewRegularCodes || []);
  const removeDiscontinuedFromRegular = Boolean(options.removeDiscontinuedFromRegular);
  const uploadBracketOverride = options.regularBracketOverride || null;

  // Deduplicate duplicate part codes within the same uploaded file (prefer non-zero NDP/MRP over 0)
  const dedupedItemsMap = new Map();
  for (const rawItem of (parsedResult.items || [])) {
    const rawCodeNorm = normalizeSkuKey(rawItem.partCode);
    if (!rawCodeNorm) continue;
    if (dedupedItemsMap.has(rawCodeNorm)) {
      duplicateRowsSkipped++;
      const prev = dedupedItemsMap.get(rawCodeNorm);
      const nextNdp = Number(rawItem.ndp) || 0;
      const prevNdp = Number(prev.ndp) || 0;
      const nextMrp = Number(rawItem.mrp) || 0;
      const prevMrp = Number(prev.mrp) || 0;
      dedupedItemsMap.set(rawCodeNorm, {
        ...prev,
        ...rawItem,
        ndp: nextNdp > 0 ? nextNdp : prevNdp,
        mrp: nextMrp > 0 ? nextMrp : prevMrp,
        description: rawItem.description || prev.description,
        warranty: rawItem.warranty || prev.warranty,
        warrantyMeta: rawItem.warrantyMeta || prev.warrantyMeta,
        oldSku: rawItem.oldSku || prev.oldSku
      });
    } else {
      dedupedItemsMap.set(rawCodeNorm, rawItem);
    }
  }
  const dedupedItems = Array.from(dedupedItemsMap.values());

  for (const rawItem of dedupedItems) {
    const rawCodeNorm = normalizeSkuKey(rawItem.partCode);
    if (!rawCodeNorm) continue;
    if (seenUploadCodes.has(rawCodeNorm)) continue;
    seenUploadCodes.add(rawCodeNorm);

    // Check if this uploaded item maps from an Old SKU or matches existing SKU (case-insensitive / space-insensitive)
    const itemOldSku = rawItem.oldSku ? normalizeSkuKey(rawItem.oldSku) : null;
    const matchedEntry = lookupProductEntry(existingLookup, rawCodeNorm);
    let existing = matchedEntry ? matchedEntry.item : null;
    const code = matchedEntry ? matchedEntry.key : rawCodeNorm;
    let matchedOldProduct = null;

    if (syncFields.oldSku && itemOldSku && itemOldSku !== code) {
      const oldHit = lookupProductEntry(existingLookup, itemOldSku);
      if (oldHit) {
        matchedOldProduct = oldHit.item;
        mergedOldCodesToRemove.add(oldHit.key);
        if (!existing) {
          existing = matchedOldProduct;
        }
      }
    }

    if (matchedEntry) processedExistingKeys.add(matchedEntry.key);
    newCodesSet.add(code);

    const item = { ...rawItem, partCode: code };
    const allowZeroOverwrite = Boolean(options.allowZeroOverwrite);
    // Selective Column Sync on existing products (e.g. Exide MRP-only upload keeps existing NDP!)
    // Also never wipe an existing non-zero MRP/NDP back to ₹0 unless explicitly allowed.
    if (existing) {
      if (!syncFields.ndp || (!allowZeroOverwrite && !(Number(item.ndp) > 0) && Number(existing.ndp) > 0)) {
        item.ndp = existing.ndp;
      }
      if (!syncFields.mrp || (!allowZeroOverwrite && !(Number(item.mrp) > 0) && Number(existing.mrp) > 0)) {
        item.mrp = existing.mrp;
      }
      if (!syncFields.description) item.description = existing.description;
      if (!syncFields.gst) item.gst = existing.gst;
      if (!syncFields.hsn) item.hsn = existing.hsn;
      if (!syncFields.warranty) {
        item.warranty = existing.warranty;
        item.warrantyMeta = existing.warrantyMeta;
      }
    }

    let priceChange = null;
    let preservedOverride = existing ? existing.pricingOverride : null;
    if (resetFixedOverrideSet.has(code) || resetFixedOverrideSet.has(rawCodeNorm)) {
      preservedOverride = null; // User opted to reset fixed price back to brand rule
    }
    let preservedRegularlySold = existing ? Boolean(existing.isRegularlySold) : false;
    let keptOldThisItem = false;

    if (!existing) {
      newCount++;
      if (addAllNewToRegular || selectedNewRegularSet.has(code) || selectedNewRegularSet.has(rawCodeNorm)) {
        preservedRegularlySold = true;
        if (uploadBracketOverride) {
          preservedOverride = uploadBracketOverride;
        }
      }
    } else {
      const keepOldPrice = keepExistingPriceSet.has(code) || keepExistingPriceSet.has(rawCodeNorm);
      const isFixedItem = Boolean(
        preservedOverride &&
        (preservedOverride.mode === 'FIXED_PRICE' || preservedOverride.mode === 'FIXED_PROFIT')
      );

      if (keepOldPrice) {
        // User chose to keep existing cost/selling price instead of updating to new file's cost.
        // Still fill/sync MRP when MRP sync is enabled and uploaded MRP > 0 (if existing MRP is 0 or item uses a Fixed rule).
        keptOldCount++;
        keptOldThisItem = true;
        const uploadedMrp = Number(item.mrp) || 0;
        const existingMrp = Number(existing.mrp) || 0;
        item.ndp = existing.ndp;
        if (syncFields.mrp && uploadedMrp > 0 && (existingMrp === 0 || isFixedItem)) {
          item.mrp = uploadedMrp;
        } else {
          item.mrp = existing.mrp;
        }
        const uploadedGst = normalizeGstLabel(item.gst);
        const existingGst = normalizeGstLabel(existing.gst);
        if (syncFields.gst && uploadedGst !== existingGst && (existingGst === '0%' || isFixedItem)) {
          item.gst = uploadedGst;
        } else {
          item.gst = existing.gst || item.gst;
        }
        item.priceHistory = existing.priceHistory || [];
        priceChange = existing.priceChange || null;
      } else {
        const ndpChanged = existing.ndp !== item.ndp;
        const mrpChanged = existing.mrp !== item.mrp;
        const gstChanged = syncFields.gst && normalizeGstLabel(existing.gst) !== normalizeGstLabel(item.gst);

        if (ndpChanged || mrpChanged || gstChanged) {
          priceChangeCount++;
          const ndpDiff = item.ndp - existing.ndp;
          const ndpPct = existing.ndp > 0 ? Number(((ndpDiff / existing.ndp) * 100).toFixed(1)) : 0;
          const mrpDiff = item.mrp - existing.mrp;
          const mrpPct = existing.mrp > 0 ? Number(((mrpDiff / existing.mrp) * 100).toFixed(1)) : 0;

          priceChange = {
            oldNdp: existing.ndp,
            newNdp: item.ndp,
            ndpDiff,
            ndpPct,
            oldMrp: existing.mrp,
            newMrp: item.mrp,
            mrpDiff,
            mrpPct,
            oldGst: existing.gst,
            newGst: item.gst,
            gstChanged,
            changedAt: now
          };

          const historyTimeline = existing.priceHistory ? [...existing.priceHistory] : [];
          historyTimeline.unshift({
            date: now,
            sourceFile: parsedResult.metadata?.filename || 'Supplier Update',
            ndp: existing.ndp,
            mrp: existing.mrp,
            gst: existing.gst,
            sellingPrice: existing.finalPriceWithTax || existing.sellingPriceExclTax
          });
          item.priceHistory = historyTimeline.slice(0, 20);
        } else {
          unchangedCount++;
          item.priceHistory = existing.priceHistory || [];
          priceChange = existing.priceChange || null;
        }
      }
    }

    let previousPartCodes = Array.from(new Set([
      ...(existing?.previousPartCodes || []),
      ...(matchedOldProduct?.previousPartCodes || []),
      ...(syncFields.oldSku && itemOldSku && itemOldSku !== code ? [itemOldSku] : [])
    ]));

    // Register old SKU supersession mapping if oldSku detected
    if (syncFields.oldSku && itemOldSku && itemOldSku !== code) {
      db.partReplacements = db.partReplacements || {};
      db.partReplacements[itemOldSku] = {
        newPartCode: code,
        reason: 'Updated via supplier list upload',
        date: now,
        description: item.description
      };
      db.partHistoryRecords = (db.partHistoryRecords || []).filter(r => r.oldPartCode !== itemOldSku);
      db.partHistoryRecords.unshift({
        id: `sup_${Date.now()}_${code}`,
        oldPartCode: itemOldSku,
        newPartCode: code,
        description: item.description,
        reason: 'Updated via supplier list upload',
        date: now,
        oldNdp: matchedOldProduct?.ndp ?? null,
        newNdp: item.ndp,
        oldMrp: matchedOldProduct?.mrp ?? null,
        newMrp: item.mrp
      });
    }

    const merged = {
      ...item,
      brand: item.brand || targetBrand,
      warranty: item.warranty !== undefined ? item.warranty : existing?.warranty,
      warrantyMeta: item.warrantyMeta !== undefined ? item.warrantyMeta : existing?.warrantyMeta,
      customFields: syncFields.customFields
        ? {
            ...(existing?.customFields || {}),
            ...(item.customFields || {})
          }
        : { ...(existing?.customFields || {}) },
      ndpIncludesGst: (keptOldThisItem || (existing && !syncFields.ndp))
        ? Boolean(existing?.ndpIncludesGst)
        : (batchNdpInclOverride !== undefined
            ? batchNdpInclOverride
            : (rawItem.ndpIncludesGst !== undefined ? Boolean(rawItem.ndpIncludesGst) : Boolean(existing?.ndpIncludesGst))),
      isRegularlySold: preservedRegularlySold,
      pricingOverride: preservedOverride,
      previousPartCodes,
      supersededBy: null,
      priceChange,
      updatedAt: now
    };
    if (Object.keys(merged.customFields).length === 0) {
      delete merged.customFields;
    }

    const calculated = calculateMasterOrRegular(merged, settings);
    newProducts[code] = calculated;
  }

  // Preserve existing products that were not in the new upload (excluding merged old SKUs)
  for (const [code, item] of Object.entries(existingProducts)) {
    if (mergedOldCodesToRemove.has(code) || processedExistingKeys.has(code)) continue;
    if (!newCodesSet.has(code)) {
      const isSameBrand = (item.brand || 'MG India').toLowerCase() === targetBrand.toLowerCase();
      if (!isWholeCatalogReplace && !isSameBrand) {
        newProducts[code] = item;
      } else {
        let isRegular = Boolean(item.isRegularlySold);
        if (removeDiscontinuedFromRegular) {
          isRegular = false;
        }
        newProducts[code] = calculateMasterOrRegular({
          ...item,
          isRegularlySold: isRegular,
          isDiscontinued: true,
          updatedAt: now
        }, settings);
      }
    }
  }

  const importId = 'import_' + Date.now();
  const discontinuedCount = Object.keys(existingProducts).filter(k =>
    !newCodesSet.has(k) &&
    !processedExistingKeys.has(k) &&
    !mergedOldCodesToRemove.has(k) &&
    (existingProducts[k].brand || 'MG India').toLowerCase() === targetBrand.toLowerCase()
  ).length;

  const effectiveFrom = String(options?.effectiveFrom || options?.validFrom || '').trim();
  const importRecord = {
    importId,
    timestamp: now,
    effectiveFrom,
    validFrom: effectiveFrom,
    filename: parsedResult.metadata?.filename || 'Uploaded File',
    docTitle: parsedResult.metadata?.docTitle || parsedResult.metadata?.filename || 'Supplier Price List',
    totalPages: parsedResult.metadata?.totalPages || 1,
    totalItems: parsedResult.items.length,
    newItemsCount: newCount,
    priceChangedCount: priceChangeCount,
    keptOldCount,
    discontinuedCount,
    unchangedCount,
    backupFile: backupInfo.filename,
    brand: targetBrand
  };

  // Save uploaded list separately into previous_lists_db.json
  saveUploadedListRecord(parsedResult, targetBrand, {
    importId,
    timestamp: now,
    effectiveFrom,
    newCount,
    changedCount: priceChangeCount,
    discontinuedCount,
    unchangedCount,
    keptOldCount
  });

  db.history = db.history || [];
  db.history.unshift(importRecord);
  db.products = newProducts;
  db.settings = settings;
  db.metadata = {
    lastUpdated: now,
    activeListTitle: importRecord.docTitle,
    activeFilename: importRecord.filename,
    totalItems: Object.keys(newProducts).length
  };

  saveData(db);

  return {
    success: true,
    importRecord,
    totalItems: Object.keys(newProducts).length,
    newItemsCount: newCount,
    priceChangedCount: priceChangeCount,
    keptOldCount,
    discontinuedCount,
    unchangedCount
  };
}

/**
 * Compares an array of new items against existing database products.
 * If targetBrand is provided, only compares against products belonging to that brand.
 */
function comparePriceLists(newItems, existingProducts = null, targetBrand = null, options = {}) {
  const db = loadData();
  const allProducts = existingProducts || db.products || {};
  const settings = db.settings || DEFAULT_SETTINGS;
  const syncFields = resolveSyncFields(options?.syncFields);

  let currentProducts = allProducts;
  if (targetBrand && targetBrand !== 'ALL') {
    currentProducts = {};
    for (const [code, item] of Object.entries(allProducts)) {
      if ((item.brand || 'MG India').toLowerCase() === String(targetBrand).toLowerCase()) {
        currentProducts[code] = item;
      }
    }
  }

  const lookupIndex = buildSkuLookupIndex(currentProducts);
  const matchedExistingKeys = new Set();

  const newProducts = [];
  const priceChangedProducts = [];
  const gstChangedProducts = [];
  const fixedPriceAlerts = [];
  const discontinuedProducts = [];
  const unchangedProducts = [];
  let unchangedCount = 0;

  for (const rawItem of newItems) {
    const rawCodeNorm = normalizeSkuKey(rawItem.partCode);
    const matchedEntry = lookupProductEntry(lookupIndex, rawCodeNorm);
    const existing = matchedEntry ? matchedEntry.item : null;
    const code = matchedEntry ? matchedEntry.key : rawCodeNorm;
    if (matchedEntry) matchedExistingKeys.add(matchedEntry.key);

    const batchNdpIncl = options?.ndpIncludesGst !== undefined
      ? Boolean(options.ndpIncludesGst)
      : (options?.ndpAlreadyInclGst !== undefined ? Boolean(options.ndpAlreadyInclGst) : undefined);

    const allowZeroOverwrite = Boolean(options?.allowZeroOverwrite);
    const item = {
      ...rawItem,
      partCode: code,
      ndp: existing && (!syncFields.ndp || (!allowZeroOverwrite && !(Number(rawItem.ndp) > 0) && Number(existing.ndp) > 0)) ? existing.ndp : rawItem.ndp,
      mrp: existing && (!syncFields.mrp || (!allowZeroOverwrite && !(Number(rawItem.mrp) > 0) && Number(existing.mrp) > 0)) ? existing.mrp : rawItem.mrp,
      description: existing && !syncFields.description ? existing.description : rawItem.description,
      gst: existing && !syncFields.gst ? existing.gst : rawItem.gst,
      hsn: existing && !syncFields.hsn ? existing.hsn : rawItem.hsn,
      warranty: existing && !syncFields.warranty ? existing.warranty : rawItem.warranty,
      ndpIncludesGst: existing && !syncFields.ndp
        ? Boolean(existing.ndpIncludesGst)
        : (batchNdpIncl !== undefined
            ? batchNdpIncl
            : (rawItem.ndpIncludesGst !== undefined ? Boolean(rawItem.ndpIncludesGst) : Boolean(existing?.ndpIncludesGst))),
      isRegularlySold: existing ? Boolean(existing.isRegularlySold) : false,
      pricingOverride: existing ? (existing.pricingOverride || null) : null
    };

    const itemSettings = targetBrand
      ? { ...settings, brandRules: settings.brandRules }
      : settings;
    const itemWithBrand = { ...item, brand: item.brand || existing?.brand || targetBrand || 'MG India' };
    const calculated = calculateMasterOrRegular(itemWithBrand, itemSettings);

    if (!existing) {
      newProducts.push({
        ...calculated,
        brand: item.brand || targetBrand || 'MG India',
        isNew: true
      });
    } else {
      const ndpChanged = syncFields.ndp && existing.ndp !== item.ndp;
      const mrpChanged = syncFields.mrp && existing.mrp !== item.mrp;
      const oldGstNorm = normalizeGstLabel(existing.gst);
      const newGstNorm = normalizeGstLabel(item.gst);
      const gstChanged = syncFields.gst && oldGstNorm !== newGstNorm;

      const oldMsp = Number(existing.msp ?? existing.tip ?? (
        existing.ndpIncludesGst
          ? Number(existing.ndp || 0)
          : Number(((Number(existing.ndp || 0)) * (1 + normalizeGstNumber(existing.gst) / 100)).toFixed(2))
      ));
      const newMsp = Number(calculated.msp ?? calculated.tip ?? 0);
      const previousFinal = Number(existing.finalPriceWithTax ?? 0);
      const isFixedOverride = Boolean(
        existing.pricingOverride &&
        (existing.pricingOverride.mode === 'FIXED_PRICE' || existing.pricingOverride.mode === 'FIXED_PROFIT')
      );

      // Preserve existing fixed selling price when computing profit impact unless user overrides
      const effectiveNewSell = !existing.isRegularlySold
        ? 0
        : isFixedOverride && existing.pricingOverride.mode === 'FIXED_PRICE'
          ? previousFinal
          : Number(calculated.finalPriceWithTax ?? 0);
      const previousProfit = (existing.isRegularlySold && previousFinal > 0 && oldMsp > 0) ? Number((previousFinal - oldMsp).toFixed(2)) : 0;
      const newProfit = (existing.isRegularlySold && effectiveNewSell > 0 && newMsp > 0) ? Number((effectiveNewSell - newMsp).toFixed(2)) : 0;
      const profitDiff = Number((newProfit - previousProfit).toFixed(2));
      const marginDropped = Boolean(existing.isRegularlySold && previousFinal > 0 && newProfit < previousProfit - 0.01);
      const belowMspAlert = Boolean(existing.isRegularlySold && effectiveNewSell > 0 && newMsp > 0 && effectiveNewSell < newMsp);

      if (isFixedOverride) {
        fixedPriceAlerts.push({
          partCode: code,
          description: existing.description || item.description,
          brand: existing.brand || targetBrand || 'MG India',
          isRegularlySold: Boolean(existing.isRegularlySold),
          fixedMode: existing.pricingOverride.mode,
          fixedValue: existing.pricingOverride.value,
          previousGst: oldGstNorm,
          newGst: newGstNorm,
          gstChanged,
          previousNdp: existing.ndp,
          newNdp: item.ndp,
          oldMsp,
          newMsp,
          previousMrp: existing.mrp,
          newMrp: item.mrp,
          previousFinalPrice: existing.finalPriceWithTax,
          wouldBecomeWithBrandRule: calculated.finalPriceWithTax,
          previousProfit,
          newProfit,
          profitDiff,
          marginDropped,
          belowMspAlert
        });
      }

      if (gstChanged) {
        gstChangedProducts.push({
          partCode: code,
          description: existing.description || item.description,
          brand: existing.brand || targetBrand || 'MG India',
          isRegularlySold: Boolean(existing.isRegularlySold),
          previousGst: oldGstNorm,
          newGst: newGstNorm,
          oldMsp,
          newMsp,
          previousFinalPrice: existing.finalPriceWithTax,
          newFinalPrice: effectiveNewSell,
          previousProfit,
          newProfit,
          profitDiff,
          marginDropped,
          belowMspAlert
        });
      }

      if (ndpChanged || mrpChanged || gstChanged || isFixedOverride) {
        const ndpDiff = item.ndp - existing.ndp;
        const ndpPct = existing.ndp > 0 ? Number(((ndpDiff / existing.ndp) * 100).toFixed(1)) : 0;
        const mrpDiff = item.mrp - existing.mrp;
        const mrpPct = existing.mrp > 0 ? Number(((mrpDiff / existing.mrp) * 100).toFixed(1)) : 0;

        priceChangedProducts.push({
          ...calculated,
          brand: item.brand || existing.brand || targetBrand || 'MG India',
          isRegularlySold: Boolean(existing.isRegularlySold),
          isFixedOverride,
          fixedMode: isFixedOverride ? existing.pricingOverride.mode : null,
          fixedValue: isFixedOverride ? existing.pricingOverride.value : null,
          previousGst: oldGstNorm,
          newGst: newGstNorm,
          gstChanged,
          oldMsp,
          newMsp,
          previousNdp: existing.ndp,
          oldNdp: existing.ndp,
          newNdp: item.ndp,
          previousMrp: existing.mrp,
          oldMrp: existing.mrp,
          newMrp: item.mrp,
          previousFinalPrice: existing.finalPriceWithTax,
          newFinalPrice: effectiveNewSell,
          previousProfit,
          newProfit,
          profitDiff,
          marginDropped,
          belowMspAlert,
          existingOverride: existing.pricingOverride || null,
          ndpDiff,
          ndpPct,
          ndpDiffPercent: ndpPct,
          mrpDiff,
          mrpPct,
          mrpDiffPercent: mrpPct
        });
      } else {
        unchangedCount++;
        unchangedProducts.push({
          ...calculated,
          brand: item.brand || existing.brand || targetBrand || 'MG India',
          isRegularlySold: Boolean(existing.isRegularlySold)
        });
      }
    }
  }

  for (const [code, item] of Object.entries(currentProducts)) {
    if (!matchedExistingKeys.has(code)) {
      discontinuedProducts.push({
        ...item,
        isDiscontinued: true
      });
    }
  }

  return {
    success: true,
    totalNewCount: newProducts.length,
    totalPriceChangedCount: priceChangedProducts.length,
    totalGstChangedCount: gstChangedProducts.length,
    fixedPriceAlertsCount: fixedPriceAlerts.length,
    totalDiscontinuedCount: discontinuedProducts.length,
    unchangedCount,
    summary: {
      newCount: newProducts.length,
      changedCount: priceChangedProducts.length,
      gstChangedCount: gstChangedProducts.length,
      fixedPriceAlertsCount: fixedPriceAlerts.length,
      discontinuedCount: discontinuedProducts.length,
      unchangedCount
    },
    newProducts,
    priceChangedProducts,
    gstChangedProducts,
    fixedPriceAlerts,
    discontinuedProducts,
    unchangedProducts
  };
}

/**
 * Compares current active price list with a specific backup,
 * or compares two backups.
 */
function compareBackups(filenameA, filenameB = null) {
  const db = loadData();
  let productsA = db.products;

  if (filenameA && filenameA !== 'CURRENT') {
    const backupPathA = path.join(BACKUPS_DIR, filenameA);
    if (fs.existsSync(backupPathA)) {
      const parsedA = JSON.parse(fs.readFileSync(backupPathA, 'utf8'));
      productsA = parsedA.products || {};
    }
  }

  let productsB = db.products;
  if (filenameB && filenameB !== 'CURRENT') {
    const backupPathB = path.join(BACKUPS_DIR, filenameB);
    if (fs.existsSync(backupPathB)) {
      const parsedB = JSON.parse(fs.readFileSync(backupPathB, 'utf8'));
      productsB = parsedB.products || {};
    }
  }

  const itemsA = Object.values(productsA);
  return comparePriceLists(itemsA, productsB);
}

/**
 * Recalculates all products when global settings change.
 */
function recalculateAll(newSettings) {
  const db = loadData();
  const safeUpdates = { ...(newSettings || {}) };
  delete safeUpdates.ownerPin;
  delete safeUpdates.workerPin;
  delete safeUpdates.masterBackupPassword;
  delete safeUpdates.gemini;
  delete safeUpdates.hasOwnerPin;
  delete safeUpdates.hasWorkerPin;
  delete safeUpdates.hasMasterBackupPassword;
  db.settings = { ...db.settings, ...safeUpdates };

  const updatedProducts = {};
  for (const [code, item] of Object.entries(db.products)) {
    updatedProducts[code] = calculateMasterOrRegular(item, db.settings);
  }

  db.products = updatedProducts;
  saveData(db);
  return db;
}

/**
 * Updates a single item's pricing override or resets it.
 */
function updateItemOverride(partCode, overrideConfig) {
  const db = loadData();
  const idx = buildSkuLookupIndex(db.products || {});
  const hit = lookupProductEntry(idx, normalizeSkuKey(partCode));
  if (!hit) {
    throw new Error(`Product ${partCode} not found`);
  }

  db.products[hit.key].pricingOverride = overrideConfig; // null to reset
  db.products[hit.key] = calculateMasterOrRegular(db.products[hit.key], db.settings);
  db.products[hit.key].updatedAt = new Date().toISOString();

  saveData(db);
  return db.products[hit.key];
}

/**
 * Updates full item details: SKU rename (merging into single item with Old SKU tag),
 * GST slab, pricing, NDP/MRP, description, HSN, brand, and carry-change propagation.
 */
function updateItemDetails(partCode, updates) {
  const db = loadData();
  const idx = buildSkuLookupIndex(db.products || {});
  const hit = lookupProductEntry(idx, normalizeSkuKey(partCode));
  if (!hit) {
    throw new Error(`Product ${partCode} not found`);
  }
  const code = hit.key;

  const now = new Date().toISOString();
  const originalBrand = db.products[code].brand || 'MG India';
  const originalHsn = db.products[code].hsn || '';

  const item = { ...db.products[code] };
  if (updates.pricingOverride !== undefined) item.pricingOverride = updates.pricingOverride;
  if (updates.gst !== undefined) {
    const rawGst = String(updates.gst).trim();
    item.gst = rawGst.endsWith('%') ? rawGst : `${rawGst}%`;
  }
  if (updates.description !== undefined && String(updates.description).trim()) {
    item.description = String(updates.description).trim();
  }
  if (updates.brand !== undefined && String(updates.brand).trim()) {
    item.brand = String(updates.brand).trim();
  }
  if (updates.hsn !== undefined && String(updates.hsn).trim()) {
    item.hsn = String(updates.hsn).trim();
  }
  if (updates.warranty !== undefined) {
    item.warranty = String(updates.warranty || '').trim() || undefined;
  }
  if (updates.location !== undefined) {
    const loc = String(updates.location || '').trim();
    if (loc) {
      item.location = loc;
      ensureSettingListValue(db, 'stockLocations', loc);
    } else {
      delete item.location;
    }
  }
  if (updates.category !== undefined) {
    const cat = String(updates.category || '').trim();
    if (cat) {
      item.category = cat;
      ensureSettingListValue(db, 'productCategories', cat);
    } else {
      delete item.category;
    }
  }
  if (updates.customFields && typeof updates.customFields === 'object') {
    const cleaned = { ...(item.customFields || {}) };
    for (const [k, v] of Object.entries(updates.customFields)) {
      const sv = String(v ?? '').trim();
      if (sv) cleaned[k] = sv;
      else delete cleaned[k];
    }
    if (Object.keys(cleaned).length > 0) item.customFields = cleaned;
    else delete item.customFields;
  }
  if (updates.ndp !== undefined && !isNaN(Number(updates.ndp))) {
    item.ndp = Math.max(0, Number(updates.ndp));
  }
  if (updates.mrp !== undefined && !isNaN(Number(updates.mrp))) {
    item.mrp = Math.max(0, Number(updates.mrp));
  }
  if (updates.ndpIncludesGst !== undefined) {
    item.ndpIncludesGst = Boolean(updates.ndpIncludesGst);
  }
  if (updates.isRegularlySold !== undefined) {
    item.isRegularlySold = Boolean(updates.isRegularlySold);
  }
  if (Array.isArray(updates.previousPartCodes)) {
    item.previousPartCodes = Array.from(new Set(
      updates.previousPartCodes.map(c => String(c).trim().toUpperCase()).filter(Boolean)
    ));
  }

  // Handle SKU Rename -> Merge into single product with Old SKU tag
  let targetCode = code;
  const requestedNewCode = updates.newPartCode ? normalizeSkuKey(updates.newPartCode) : code;
  if (requestedNewCode && requestedNewCode !== code) {
    targetCode = requestedNewCode;
    const prevTarget = db.products[targetCode];
    if (prevTarget && !updates.allowMerge) {
      const err = new Error(`Part Code "${targetCode}" already exists. Confirm merge before renaming.`);
      err.statusCode = 409;
      throw err;
    }
    item.partCode = targetCode;
    item.previousPartCodes = Array.from(new Set([
      ...(prevTarget?.previousPartCodes || []),
      ...(item.previousPartCodes || []),
      code
    ])).filter(c => c !== targetCode);
    if (prevTarget && prevTarget.isRegularlySold) item.isRegularlySold = true;

    // Record supersession mapping
    db.partReplacements = db.partReplacements || {};
    db.partReplacements[code] = {
      newPartCode: targetCode,
      reason: 'SKU updated from Edit panel',
      date: now,
      description: item.description
    };
    db.partHistoryRecords = (db.partHistoryRecords || []).filter(r => r.oldPartCode !== code);
    db.partHistoryRecords.unshift({
      id: `sup_${Date.now()}`,
      oldPartCode: code,
      newPartCode: targetCode,
      description: item.description,
      reason: 'SKU updated from Edit panel',
      date: now,
      oldNdp: db.products[code].ndp,
      newNdp: item.ndp,
      oldMrp: db.products[code].mrp,
      newMrp: item.mrp
    });

    delete db.products[code];
  }

  item.updatedAt = now;
  const calculated = calculateMasterOrRegular(item, db.settings);
  db.products[targetCode] = calculated;

  // Carry changes to similar items if requested ('BRAND_HSN' or 'BRAND')
  const carryScope = updates.carryScope || 'SINGLE';
  const carryFields = Array.isArray(updates.carryFields) ? updates.carryFields : [];
  let carriedCount = 0;

  if (carryScope !== 'SINGLE' && carryFields.length > 0) {
    for (const [otherCode, otherItem] of Object.entries(db.products)) {
      if (otherCode === targetCode) continue;
      const sameBrand = (otherItem.brand || 'MG India').toLowerCase() === originalBrand.toLowerCase();
      const sameHsn = String(otherItem.hsn || '') === String(originalHsn || '');
      const matches = (carryScope === 'BRAND' && sameBrand) ||
                      (carryScope === 'BRAND_HSN' && sameBrand && sameHsn && originalHsn !== '');

      if (matches) {
        if (carryFields.includes('gst')) otherItem.gst = calculated.gst;
        if (carryFields.includes('pricingOverride')) otherItem.pricingOverride = calculated.pricingOverride;
        if (carryFields.includes('brand')) otherItem.brand = calculated.brand;
        if (carryFields.includes('ndpIncludesGst')) otherItem.ndpIncludesGst = calculated.ndpIncludesGst;
        otherItem.updatedAt = now;
        db.products[otherCode] = calculateMasterOrRegular(otherItem, db.settings);
        carriedCount++;
      }
    }
  }

  saveData(db);
  return { ...calculated, carriedCount };
}

/**
 * Adds a new single product directly to catalog with optional pricing rule and Old SKUs.
 */
function addProductManual(productData) {
  const db = loadData();
  const code = normalizeSkuKey(productData.partCode);
  if (!code) throw new Error('Part Code is required');
  if (db.products && db.products[code] && !productData.allowOverwrite) {
    const err = new Error(`Part Code "${code}" already exists in the catalog. Use Edit to modify it.`);
    err.statusCode = 409;
    throw err;
  }

  const now = new Date().toISOString();
  const rawGst = String(productData.gst || '18%').trim();
  const formattedGst = rawGst.endsWith('%') ? rawGst : `${rawGst}%`;
  const previousPartCodes = Array.isArray(productData.previousPartCodes)
    ? Array.from(new Set(productData.previousPartCodes.map(c => normalizeSkuKey(c)).filter(c => c && c !== code)))
    : (productData.oldSku ? [normalizeSkuKey(productData.oldSku)].filter(c => c && c !== code) : []);

  const ndpVal = Math.max(0, Number(productData.ndp) || 0);
  const mrpVal = Math.max(0, Number(productData.mrp) || 0);

  const rawItem = {
    partCode: code,
    description: String(productData.description || 'Automotive Spare Part').trim(),
    hsn: String(productData.hsn || '84329090').trim(),
    gst: formattedGst,
    ndp: ndpVal,
    mrp: mrpVal,
    warranty: productData.warranty ? String(productData.warranty).trim() : undefined,
    location: productData.location ? String(productData.location).trim() : undefined,
    category: productData.category ? String(productData.category).trim() : undefined,
    customFields: productData.customFields && Object.keys(productData.customFields).length > 0 ? productData.customFields : undefined,
    ndpIncludesGst: Boolean(productData.ndpIncludesGst),
    brand: String(productData.brand || 'MG India').trim(),
    previousPartCodes,
    isRegularlySold: Boolean(productData.isRegularlySold),
    pricingOverride: productData.pricingOverride || null,
    updatedAt: now
  };

  if (rawItem.location) ensureSettingListValue(db, 'stockLocations', rawItem.location);
  if (rawItem.category) ensureSettingListValue(db, 'productCategories', rawItem.category);

  // Register brand in customBrands list
  db.customBrands = db.customBrands || [];
  if (rawItem.brand && !db.customBrands.some(b => b.toLowerCase() === rawItem.brand.toLowerCase())) {
    db.customBrands.push(rawItem.brand);
  }

  let calculated = calculateMasterOrRegular(rawItem, db.settings);
  if (rawItem.isRegularlySold && !(rawItem.mrp > 0) && calculated.finalPriceWithTax > 0) {
    const derivedMrp = calculated.finalPriceWithTax;
    const nextItem = {
      ...rawItem,
      mrp: derivedMrp,
      // Avoid double-marking up the auto-derived Cost+GST+Profit MRP if active rule was MRP_MARKUP / MRP_MARKUP_RS
      pricingOverride: calculated.pricingRule?.mode === 'MRP_MARKUP'
        ? { mode: 'TIP_MARKUP', value: Number(calculated.pricingRule.percent) || 0 }
        : calculated.pricingRule?.mode === 'MRP_MARKUP_RS'
          ? { mode: 'FIXED_PROFIT', value: Number(calculated.pricingRule.fixedAmount) || 0 }
          : rawItem.pricingOverride
    };
    calculated = calculateItemPricing(nextItem, db.settings);
  }
  db.products[code] = calculated;
  saveData(db);
  return calculated;
}

/**
 * Explicitly saves a new brand name so it persists even before products are added to it.
 */
function addBrand(brandName, category = '') {
  const db = loadData();
  const clean = String(brandName || '').trim();
  if (!clean) throw new Error('Brand name is required');

  db.customBrands = db.customBrands || [];
  const existingBrands = new Set([
    ...db.customBrands.map(b => b.toLowerCase()),
    ...Object.values(db.products || {}).map(p => (p.brand || 'MG India').trim().toLowerCase())
  ]);

  let changed = false;
  if (!existingBrands.has(clean.toLowerCase())) {
    db.customBrands.push(clean);
    changed = true;
  }
  const cleanCat = String(category || '').trim();
  if (cleanCat) {
    db.settings = db.settings || { ...DEFAULT_SETTINGS };
    db.settings.brandCategories = { ...(db.settings.brandCategories || {}), [clean]: cleanCat };
    ensureSettingListValue(db, 'productCategories', cleanCat);
    changed = true;
  }
  if (changed) saveData(db);
  return { success: true, brand: clean, brands: getBrands(), settings: db.settings };
}

/**
 * Deletes a single product from the database catalog.
 */
function deleteProduct(partCode) {
  const db = loadData();
  const idx = buildSkuLookupIndex(db.products || {});
  const hit = lookupProductEntry(idx, normalizeSkuKey(partCode));
  if (!hit) {
    throw new Error(`Product ${partCode} not found`);
  }
  const code = hit.key;
  delete db.products[code];
  if (db.partReplacements) {
    for (const [oldK, info] of Object.entries(db.partReplacements)) {
      if (oldK === code || info?.newPartCode === code) delete db.partReplacements[oldK];
    }
  }
  if (Array.isArray(db.partHistoryRecords)) {
    db.partHistoryRecords = db.partHistoryRecords.filter(r => r.oldPartCode !== code && r.newPartCode !== code);
  }
  saveData(db);
  return { success: true, partCode: code };
}

/**
 * Deletes multiple products (or the entire Master Catalog when clearAll = true).
 */
function deleteProductsBulk(partCodes = [], clearAll = false) {
  const db = loadData();
  let deletedCount = 0;
  if (clearAll) {
    deletedCount = Object.keys(db.products || {}).length;
    db.products = {};
    db.partReplacements = {};
    db.partHistoryRecords = [];
  } else {
    const deletedSet = new Set();
    const idx = buildSkuLookupIndex(db.products || {});
    for (const rawCode of partCodes) {
      const hit = lookupProductEntry(idx, normalizeSkuKey(rawCode));
      if (hit && db.products[hit.key]) {
        delete db.products[hit.key];
        deletedSet.add(hit.key);
        deletedCount++;
      }
    }
    if (deletedSet.size > 0) {
      if (db.partReplacements) {
        for (const [oldK, info] of Object.entries(db.partReplacements)) {
          if (deletedSet.has(oldK) || deletedSet.has(info?.newPartCode)) delete db.partReplacements[oldK];
        }
      }
      if (Array.isArray(db.partHistoryRecords)) {
        db.partHistoryRecords = db.partHistoryRecords.filter(r => !deletedSet.has(r.oldPartCode) && !deletedSet.has(r.newPartCode));
      }
    }
  }
  saveData(db);
  return { success: true, deletedCount };
}

/**
 * Deletes or reassigns a Brand from the catalog.
 */
function deleteBrand(brandName, action = 'REASSIGN', targetBrand = 'MG India') {
  const db = loadData();
  const cleanBrand = String(brandName || '').trim();
  const cleanTarget = String(targetBrand || 'MG India').trim();
  if (!cleanBrand) throw new Error('Brand name is required');

  let affectedCount = 0;
  for (const [code, item] of Object.entries(db.products || {})) {
    const itemBrand = (item.brand || 'MG India').trim();
    if (itemBrand.toLowerCase() === cleanBrand.toLowerCase()) {
      if (action === 'DELETE_PRODUCTS') {
        delete db.products[code];
      } else {
        item.brand = cleanTarget;
        item.updatedAt = new Date().toISOString();
      }
      affectedCount++;
    }
  }

  db.customBrands = (db.customBrands || []).filter(b => b.toLowerCase() !== cleanBrand.toLowerCase());
  saveData(db);
  return { success: true, affectedCount, brand: cleanBrand, action };
}

/**
 * Moves selected items into Store Regular List ("main list") with chosen Brand and Profit Bracket/Rule.
 */
function applyBracketToRegular({ partCodes = [], brand = null, override = null, saveBrandRule = false }) {
  const db = loadData();
  db.settings = db.settings || { ...DEFAULT_SETTINGS };
  db.settings.brandRules = db.settings.brandRules || {};
  db.customBrands = db.customBrands || [];
  const now = new Date().toISOString();
  let updatedCount = 0;
  const updatedBrands = new Set();

  const canSaveAsBrandRule = Boolean(
    saveBrandRule &&
    override &&
    override.mode &&
    !['FIXED_PRICE', 'FIXED_PROFIT', 'MRP_MARKUP_RS'].includes(normalizeMode(override.mode))
  );

  const idx = buildSkuLookupIndex(db.products || {});
  for (const rawCode of partCodes) {
    const hit = lookupProductEntry(idx, normalizeSkuKey(rawCode));
    if (hit && db.products[hit.key]) {
      const code = hit.key;
      const item = db.products[code];
      item.isRegularlySold = true;
      if (brand && String(brand).trim()) {
        item.brand = String(brand).trim();
      }
      const effBrand = String(item.brand || 'MG India').trim();
      if (!db.customBrands.some(b => b.toLowerCase() === effBrand.toLowerCase())) {
        db.customBrands.push(effBrand);
      }

      if (canSaveAsBrandRule) {
        db.settings.brandRules[effBrand] = {
          mode: normalizeMode(override.mode),
          profitPercent: Number(override.value) || 0
        };
        item.pricingOverride = null; // Inherit brand-wise rule dynamically
        updatedBrands.add(effBrand.toLowerCase());
      } else if (override !== undefined) {
        item.pricingOverride = override; // null resets to Store/Brand Rule
      }

      item.updatedAt = now;
      db.products[code] = calculateItemPricing(item, db.settings);
      updatedCount++;
    }
  }

  // Re-evaluate only other Regular Store items that INHERIT the brand rule (never wipe custom overrides!)
  if (canSaveAsBrandRule && updatedBrands.size > 0) {
    for (const [pCode, prod] of Object.entries(db.products)) {
      if (!prod?.isRegularlySold) continue;
      const pBrand = String(prod.brand || 'MG India').trim().toLowerCase();
      if (!updatedBrands.has(pBrand)) continue;
      if (prod.pricingOverride && prod.pricingOverride.mode && prod.pricingOverride.mode !== 'GLOBAL') continue;
      db.products[pCode] = calculateItemPricing(prod, db.settings);
    }
  }

  saveData(db);
  return { success: true, updatedCount, settings: db.settings };
}

/**
 * Bulk update overrides for an array of partCodes.
 */
function bulkUpdateOverrides(partCodes, overrideConfig) {
  const db = loadData();
  const idx = buildSkuLookupIndex(db.products || {});
  for (const rawCode of partCodes) {
    const hit = lookupProductEntry(idx, normalizeSkuKey(rawCode));
    if (hit && db.products[hit.key]) {
      db.products[hit.key].pricingOverride = overrideConfig;
      db.products[hit.key] = calculateMasterOrRegular(db.products[hit.key], db.settings);
      db.products[hit.key].updatedAt = new Date().toISOString();
    }
  }
  saveData(db);
  return true;
}

/**
 * Bulk updates GST slab, Brand, and/or Pricing Override across multiple products.
 */
function bulkUpdateItems(partCodes = [], updates = {}) {
  const db = loadData();
  const now = new Date().toISOString();
  let updatedCount = 0;

  const hasOverride = updates.override !== undefined;
  const hasGst = updates.gst !== undefined && String(updates.gst).trim() !== '';
  const hasBrand = updates.brand !== undefined && String(updates.brand).trim() !== '';
  const hasNdpIncl = updates.ndpIncludesGst !== undefined;
  const hasLocation = updates.location !== undefined;
  const hasCategory = updates.category !== undefined;
  const hasRegularFlag = typeof updates.isRegularlySold === 'boolean';

  const formattedGst = hasGst
    ? (String(updates.gst).trim().endsWith('%') ? String(updates.gst).trim() : `${String(updates.gst).trim()}%`)
    : null;
  const cleanBrand = hasBrand ? String(updates.brand).trim() : null;
  const cleanLocation = hasLocation ? String(updates.location || '').trim() : null;
  const cleanCategory = hasCategory ? String(updates.category || '').trim() : null;

  if (cleanBrand) {
    db.customBrands = db.customBrands || [];
    if (!db.customBrands.some(b => b.toLowerCase() === cleanBrand.toLowerCase())) {
      db.customBrands.push(cleanBrand);
    }
  }
  if (cleanLocation && cleanLocation !== '__CLEAR__') {
    ensureSettingListValue(db, 'stockLocations', cleanLocation);
  }
  if (cleanCategory && cleanCategory !== '__CLEAR__') {
    ensureSettingListValue(db, 'productCategories', cleanCategory);
  }

  for (const rawCode of partCodes) {
    const code = normalizeSkuKey(rawCode);
    const target = db.products[rawCode] ? rawCode : (db.products[code] ? code : null);
    if (!target) continue;
    if (hasOverride) db.products[target].pricingOverride = updates.override;
    if (formattedGst) db.products[target].gst = formattedGst;
    if (cleanBrand) db.products[target].brand = cleanBrand;
    if (hasNdpIncl) db.products[target].ndpIncludesGst = Boolean(updates.ndpIncludesGst);
    if (hasLocation) {
      if (cleanLocation && cleanLocation !== '__CLEAR__') db.products[target].location = cleanLocation;
      else delete db.products[target].location;
    }
    if (hasCategory) {
      if (cleanCategory && cleanCategory !== '__CLEAR__') db.products[target].category = cleanCategory;
      else delete db.products[target].category;
    }
    if (hasRegularFlag) {
      db.products[target].isRegularlySold = Boolean(updates.isRegularlySold);
    }
    db.products[target] = calculateMasterOrRegular(db.products[target], db.settings);
    db.products[target].updatedAt = now;
    updatedCount++;
  }

  saveData(db);
  return { success: true, updatedCount };
}

/**
 * Renames a brand across customBrands, settings rules/columns, and all products.
 */
function renameBrand(oldBrand, newBrand) {
  const db = loadData();
  const oldClean = String(oldBrand || '').trim();
  const newClean = String(newBrand || '').trim();
  if (!oldClean || !newClean) throw new Error('Both old and new brand names are required');

  const now = new Date().toISOString();
  let updatedCount = 0;

  db.customBrands = (db.customBrands || []).map(b =>
    b.toLowerCase() === oldClean.toLowerCase() ? newClean : b
  );
  if (!db.customBrands.some(b => b.toLowerCase() === newClean.toLowerCase())) {
    db.customBrands.push(newClean);
  }
  db.customBrands = Array.from(new Set(db.customBrands));

  if (db.settings?.brandRules) {
    const ruleKey = Object.keys(db.settings.brandRules).find(k => k.toLowerCase() === oldClean.toLowerCase());
    if (ruleKey && ruleKey !== newClean) {
      db.settings.brandRules[newClean] = db.settings.brandRules[ruleKey];
      delete db.settings.brandRules[ruleKey];
    }
  }
  if (db.settings?.brandColumns) {
    const colKey = Object.keys(db.settings.brandColumns).find(k => k.toLowerCase() === oldClean.toLowerCase());
    if (colKey && colKey !== newClean) {
      db.settings.brandColumns[newClean] = db.settings.brandColumns[colKey];
      delete db.settings.brandColumns[colKey];
    }
  }
  if (db.settings?.brandCategories) {
    const catKey = Object.keys(db.settings.brandCategories).find(k => k.toLowerCase() === oldClean.toLowerCase());
    if (catKey && catKey !== newClean) {
      db.settings.brandCategories[newClean] = db.settings.brandCategories[catKey];
      delete db.settings.brandCategories[catKey];
    }
  }

  for (const [code, item] of Object.entries(db.products || {})) {
    const b = (item.brand || 'MG India').trim();
    if (b.toLowerCase() === oldClean.toLowerCase()) {
      item.brand = newClean;
      item.updatedAt = now;
      db.products[code] = calculateMasterOrRegular(item, db.settings);
      updatedCount++;
    }
  }

  saveData(db);
  return { success: true, oldBrand: oldClean, newBrand: newClean, updatedCount };
}

/**
 * Restores database from a backup file.
 */
function restoreFromBackup(backupFilename) {
  const safeName = path.basename(String(backupFilename || '').trim());
  if (!safeName || !safeName.toLowerCase().endsWith('.json')) {
    throw new Error('Invalid backup filename');
  }
  const backupPath = path.resolve(BACKUPS_DIR, safeName);
  const resolvedDir = path.resolve(BACKUPS_DIR);
  if (!backupPath.startsWith(resolvedDir + path.sep) || !fs.existsSync(backupPath)) {
    throw new Error('Backup file does not exist');
  }

  // Backup current state first
  const currentDb = loadData();
  createBackup(currentDb, 'before_restore');

  const raw = fs.readFileSync(backupPath, 'utf8');
  const restoredDb = JSON.parse(raw);
  if (!restoredDb || typeof restoredDb !== 'object' || Array.isArray(restoredDb)) {
    throw new Error('Backup file is corrupted or not a valid database object');
  }
  saveData(restoredDb);
  return restoredDb;
}

/**
 * Toggles or sets isRegularlySold flag on a single product.
 */
function toggleRegularlySold(partCode, isRegularlySold) {
  const db = loadData();
  const idx = buildSkuLookupIndex(db.products || {});
  const hit = lookupProductEntry(idx, normalizeSkuKey(partCode));
  if (!hit) {
    throw new Error(`Product ${partCode} not found`);
  }
  const code = hit.key;
  db.products[code].isRegularlySold = typeof isRegularlySold === 'boolean'
    ? isRegularlySold
    : !db.products[code].isRegularlySold;
  db.products[code] = calculateMasterOrRegular(db.products[code], db.settings);
  db.products[code].updatedAt = new Date().toISOString();
  saveData(db);
  return db.products[code];
}

/**
 * Bulk sets isRegularlySold flag for multiple part codes.
 */
function bulkSetRegularlySold(partCodes, isRegularlySold = true) {
  const db = loadData();
  const idx = buildSkuLookupIndex(db.products || {});
  let updatedCount = 0;
  for (const rawCode of partCodes) {
    const hit = lookupProductEntry(idx, normalizeSkuKey(rawCode));
    if (hit && db.products[hit.key]) {
      db.products[hit.key].isRegularlySold = Boolean(isRegularlySold);
      db.products[hit.key] = calculateMasterOrRegular(db.products[hit.key], db.settings);
      db.products[hit.key].updatedAt = new Date().toISOString();
      updatedCount++;
    }
  }
  saveData(db);
  return { success: true, updatedCount };
}

/**
 * Applies a specific pricing override to ALL products marked as isRegularlySold.
 */
function bulkSetRegularlySoldPricing(overrideConfig) {
  const db = loadData();
  let updatedCount = 0;
  for (const [code, item] of Object.entries(db.products)) {
    if (item.isRegularlySold) {
      item.pricingOverride = overrideConfig;
      db.products[code] = calculateItemPricing(item, db.settings);
      db.products[code].updatedAt = new Date().toISOString();
      updatedCount++;
    }
  }
  saveData(db);
  return { success: true, updatedCount };
}

/**
 * Updates PIN settings for owner and worker.
 */
function updateAuthPins(ownerPin, workerPin) {
  const db = loadData();
  if (ownerPin) db.settings.ownerPin = String(ownerPin).trim();
  if (typeof workerPin === 'string') db.settings.workerPin = String(workerPin).trim();
  saveData(db);
  return {
    success: true,
    hasOwnerPin: Boolean(db.settings.ownerPin),
    hasWorkerPin: Boolean(db.settings.workerPin)
  };
}

/**
 * Verifies submitted PIN for role.
 */
function verifyPin(role, pin) {
  const db = loadData();
  const settings = db.settings || DEFAULT_SETTINGS;
  const submittedPin = String(pin || '').trim();

  if (role === 'OWNER') {
    const expected = String(settings.ownerPin || '1234').trim();
    return submittedPin === expected;
  }

  if (role === 'WORKER') {
    const expected = String(settings.workerPin || '').trim();
    if (!expected) return true; // No PIN required for workers
    return submittedPin === expected;
  }

  return false;
}

/**
 * Exports products to an Excel workbook.
 */
function exportToExcel(targetPath) {
  const db = loadData();
  const customColMap = {};
  (db.settings?.customColumns || []).forEach(c => {
    if (c && c.id) customColMap[c.id] = c.label || c.id;
  });

  const rows = Object.values(db.products).map(p => {
    const row = {
      'Part Code': p.partCode,
      'Old SKUs': Array.isArray(p.previousPartCodes) ? p.previousPartCodes.join(', ') : '',
      'Category': p.category || db.settings?.brandCategories?.[p.brand || 'MG India'] || '',
      'Brand': p.brand || 'MG India',
      'Location': p.location || '',
      'Description': p.description,
      'Warranty': p.warranty || '',
      'HSN Code': p.hsn,
      'GST Rate': p.gst,
      'NDP (Cost Price ₹)': p.ndp,
      'TIP (Tax Incl. Purchase ₹)': p.tip || p.ndp,
      'MRP (₹)': p.mrp,
      'Pricing Strategy': p.pricingRule ? p.pricingRule.label : 'Standard',
      'Selling Price Excl. Tax (₹)': p.sellingPriceExclTax,
      'GST Tax Amount (₹)': p.taxAmount,
      'Final Selling Price Incl. GST (₹)': p.finalPriceWithTax,
      'Net Profit (₹)': p.profitAmount,
      'Profit % on Cost': p.profitPercentOnCost + '%',
      'Last Updated': p.updatedAt ? p.updatedAt.split('T')[0] : ''
    };
    for (const [cid, label] of Object.entries(customColMap)) {
      row[label] = p.customFields?.[cid] || '';
    }
    return row;
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Price List');

  const colWidths = [
    { wch: 16 }, // Part Code
    { wch: 18 }, // Old SKUs
    { wch: 16 }, // Brand
    { wch: 36 }, // Description
    { wch: 12 }, // HSN
    { wch: 10 }, // GST
    { wch: 18 }, // NDP
    { wch: 22 }, // TIP
    { wch: 14 }, // MRP
    { wch: 22 }, // Pricing Strategy
    { wch: 24 }, // Selling Price Excl Tax
    { wch: 18 }, // GST Tax Amount
    { wch: 26 }, // Final Price Incl GST
    { wch: 16 }, // Net Profit
    { wch: 18 }, // Profit % on Cost
    { wch: 14 }  // Date
  ];
  worksheet['!cols'] = colWidths;

  const dest = targetPath || path.join(DATA_DIR, `Shrisaimotor_Price_List_${Date.now()}.xlsx`);
  XLSX.writeFile(workbook, dest);
  return { success: true, filePath: dest, count: rows.length };
}

/**
 * Records a part number supersession & merges old SKU into the single active new SKU
 * so searching by either old or new SKU returns ONLY the updated product with an Old SKU tag.
 */
function recordPartSupersession(oldPartCode, newPartCode, reason = 'Part number revised by supplier') {
  const db = loadData();
  const oldCode = String(oldPartCode || '').trim().toUpperCase();
  const newCode = String(newPartCode || '').trim().toUpperCase();

  if (!oldCode || !newCode) {
    throw new Error('Both old and new part numbers are required');
  }

  if (oldCode === newCode) {
    throw new Error('Old part number and new part number cannot be identical');
  }

  db.partReplacements = db.partReplacements || {};
  db.partHistoryRecords = db.partHistoryRecords || [];

  const oldProduct = db.products[oldCode];
  let newProduct = db.products[newCode];

  const now = new Date().toISOString();
  const record = {
    id: `sup_${Date.now()}`,
    oldPartCode: oldCode,
    newPartCode: newCode,
    description: (newProduct && newProduct.description) || (oldProduct && oldProduct.description) || 'Automotive Spare Part',
    reason: reason || 'Part number revised by supplier',
    date: now,
    oldNdp: oldProduct ? oldProduct.ndp : null,
    newNdp: newProduct ? newProduct.ndp : null,
    oldMrp: oldProduct ? oldProduct.mrp : null,
    newMrp: newProduct ? newProduct.mrp : null
  };

  // Update registry
  db.partReplacements[oldCode] = {
    newPartCode: newCode,
    reason: record.reason,
    date: now,
    description: record.description
  };

  // Add to partHistoryRecords (replace any prior mapping for this oldCode)
  db.partHistoryRecords = db.partHistoryRecords.filter(r => r.oldPartCode !== oldCode);
  db.partHistoryRecords.unshift(record);

  // Merge into single active product under newCode and delete oldCode entry (no duplicates!)
  if (oldProduct && !newProduct) {
    newProduct = calculateItemPricing({
      ...oldProduct,
      partCode: newCode,
      previousPartCodes: Array.from(new Set([...(oldProduct.previousPartCodes || []), oldCode])),
      supersededBy: null,
      updatedAt: now
    }, db.settings);
    db.products[newCode] = newProduct;
    delete db.products[oldCode];
  } else if (newProduct) {
    newProduct.previousPartCodes = Array.from(new Set([
      ...(newProduct.previousPartCodes || []),
      ...(oldProduct?.previousPartCodes || []),
      oldCode
    ])).filter(c => c !== newCode);
    if (oldProduct?.isRegularlySold) newProduct.isRegularlySold = true;
    if (oldProduct && !newProduct.pricingOverride && oldProduct.pricingOverride) {
      newProduct.pricingOverride = oldProduct.pricingOverride;
    }
    newProduct.updatedAt = now;
    db.products[newCode] = calculateItemPricing(newProduct, db.settings);
    if (oldProduct) {
      delete db.products[oldCode];
    }
  }

  saveData(db);
  return { success: true, record };
}

/**
 * Returns all tracked part number revisions & supersessions.
 */
function getPartSupersessions() {
  const db = loadData();
  return {
    success: true,
    replacements: db.partReplacements || {},
    history: db.partHistoryRecords || []
  };
}

/**
 * Deletes a tracked part supersession mapping.
 */
function deletePartSupersession(oldPartCode) {
  const db = loadData();
  const oldCode = String(oldPartCode || '').trim().toUpperCase();
  if (db.partReplacements && db.partReplacements[oldCode]) {
    const newCode = db.partReplacements[oldCode].newPartCode;
    delete db.partReplacements[oldCode];
    if (db.partHistoryRecords) {
      db.partHistoryRecords = db.partHistoryRecords.filter(r => r.oldPartCode !== oldCode);
    }
    if (db.products[newCode] && db.products[newCode].previousPartCodes) {
      db.products[newCode].previousPartCodes = db.products[newCode].previousPartCodes.filter(c => c !== oldCode);
    }
    if (db.products[oldCode]) {
      delete db.products[oldCode].supersededBy;
    }
    saveData(db);
    return { success: true };
  }
  return { success: false, error: 'Mapping not found' };
}

/**
 * Updates Store, Branch & Bank Details Information
 */
function updateStoreBranchDetails(details) {
  const db = loadData();
  db.settings = db.settings || {};
  if (details.storeName !== undefined) db.settings.storeName = String(details.storeName).trim();
  if (details.branchName !== undefined) db.settings.branchName = String(details.branchName).trim();
  if (details.branchAddress !== undefined) db.settings.branchAddress = String(details.branchAddress).trim();
  if (details.branchPhone !== undefined) db.settings.branchPhone = String(details.branchPhone).trim();
  if (details.branchGstin !== undefined) db.settings.branchGstin = String(details.branchGstin).trim();
  if (details.dealerCode !== undefined) db.settings.dealerCode = String(details.dealerCode).trim();
  if (details.exideDealerName !== undefined) db.settings.exideDealerName = String(details.exideDealerName).trim();
  if (details.bankName !== undefined) db.settings.bankName = String(details.bankName).trim();
  if (details.bankAccountName !== undefined) db.settings.bankAccountName = String(details.bankAccountName).trim();
  if (details.bankAccountNumber !== undefined) db.settings.bankAccountNumber = String(details.bankAccountNumber).trim();
  if (details.bankIfsc !== undefined) db.settings.bankIfsc = String(details.bankIfsc).trim().toUpperCase();
  if (details.bankBranch !== undefined) db.settings.bankBranch = String(details.bankBranch).trim();
  if (details.bankUpiId !== undefined) db.settings.bankUpiId = String(details.bankUpiId).trim();
  saveData(db);
  return { success: true, settings: db.settings };
}

/**
 * Returns list of unique brands and product counts.
 */
function getBrands() {
  const db = loadData();
  const counts = {};
  for (const b of (db.customBrands || [])) {
    if (b && String(b).trim()) counts[String(b).trim()] = 0;
  }
  for (const item of Object.values(db.products || {})) {
    const brand = (item.brand || 'MG India').trim();
    counts[brand] = (counts[brand] || 0) + 1;
  }
  return Object.entries(counts)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/**
 * Updates the brand for a single item.
 */
function updateItemBrand(partCode, brand) {
  const db = loadData();
  const idx = buildSkuLookupIndex(db.products || {});
  const hit = lookupProductEntry(idx, normalizeSkuKey(partCode));
  if (hit && db.products[hit.key]) {
    const code = hit.key;
    const targetBrand = String(brand).trim();
    db.products[code].brand = targetBrand;
    db.customBrands = db.customBrands || [];
    if (!db.customBrands.some(b => b.toLowerCase() === targetBrand.toLowerCase())) {
      db.customBrands.push(targetBrand);
    }
    db.products[code] = calculateMasterOrRegular(db.products[code], db.settings);
    saveData(db);
    return { success: true, item: db.products[code] };
  }
  return { success: false, error: 'Product not found' };
}

/**
 * Bulk updates the brand for multiple items.
 */
function bulkUpdateBrands(partCodes, brand) {
  const db = loadData();
  const targetBrand = String(brand).trim();
  db.customBrands = db.customBrands || [];
  if (!db.customBrands.some(b => b.toLowerCase() === targetBrand.toLowerCase())) {
    db.customBrands.push(targetBrand);
  }
  const idx = buildSkuLookupIndex(db.products || {});
  let updatedCount = 0;
  for (const rawCode of partCodes) {
    const hit = lookupProductEntry(idx, normalizeSkuKey(rawCode));
    if (hit && db.products[hit.key]) {
      db.products[hit.key].brand = targetBrand;
      db.products[hit.key] = calculateMasterOrRegular(db.products[hit.key], db.settings);
      updatedCount++;
    }
  }
  saveData(db);
  return { success: true, updatedCount };
}

/**
 * Updates a brand's own default pricing formula and profit %,
 * and recalculates products in that brand that do not have custom product-level overrides.
 */
function updateBrandRule(brandName, ruleConfig) {
  const db = loadData();
  const cleanBrand = String(brandName || '').trim();
  if (!cleanBrand) throw new Error('Brand name is required');

  db.settings = db.settings || { ...DEFAULT_SETTINGS };
  db.settings.brandRules = db.settings.brandRules || {};

  if (ruleConfig === null || ruleConfig.mode === 'RESET') {
    delete db.settings.brandRules[cleanBrand];
  } else {
    db.settings.brandRules[cleanBrand] = {
      mode: normalizeMode(ruleConfig.mode),
      profitPercent: Number(ruleConfig.profitPercent) || 0
    };
  }

  db.customBrands = db.customBrands || [];
  if (!db.customBrands.some(b => b.toLowerCase() === cleanBrand.toLowerCase())) {
    db.customBrands.push(cleanBrand);
  }

  let recalculatedCount = 0;
  for (const [code, item] of Object.entries(db.products || {})) {
    const itemBrand = (item.brand || 'MG India').trim();
    if (itemBrand.toLowerCase() === cleanBrand.toLowerCase()) {
      db.products[code] = calculateMasterOrRegular(item, db.settings);
      recalculatedCount++;
    }
  }

  saveData(db);
  return {
    success: true,
    brand: cleanBrand,
    brandRules: db.settings.brandRules,
    recalculatedCount
  };
}

/**
 * AutoStation Module 1: Merged Estimate & Billing / GST Invoice Engine
 */
function nextDocNumber(existingInvoices, docType) {
  const year = new Date().getFullYear();
  const prefix = docType === 'ESTIMATE' ? `EST-${year}-` : `INV-${year}-`;
  let maxSeq = 0;
  for (const inv of existingInvoices || []) {
    const numStr = String(inv?.invoiceNumber || '');
    if (numStr.startsWith(prefix)) {
      const tail = Number(numStr.slice(prefix.length));
      if (!Number.isNaN(tail) && tail > maxSeq) maxSeq = tail;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

function ensureSettingListValue(db, settingKey, rawValue) {
  const clean = String(rawValue || '').trim();
  if (!clean || clean === '__CUSTOM__') return;
  db.settings = db.settings || { ...DEFAULT_SETTINGS };
  const defaults = Array.isArray(DEFAULT_SETTINGS[settingKey]) ? DEFAULT_SETTINGS[settingKey] : [];
  db.settings[settingKey] = Array.isArray(db.settings[settingKey]) ? db.settings[settingKey] : [...defaults];
  if (!db.settings[settingKey].some(v => String(v || '').trim().toLowerCase() === clean.toLowerCase())) {
    db.settings[settingKey].push(clean);
  }
}

function findCatalogProductForInvoice(products, rawCode) {
  const code = normalizeSkuKey(rawCode);
  if (!code || !products) return null;
  if (products[code]) return products[code];
  const exactRaw = Object.values(products).find(p => normalizeSkuKey(p?.partCode) === code);
  if (exactRaw) return exactRaw;
  return Object.values(products).find(p =>
    Array.isArray(p?.previousPartCodes) && p.previousPartCodes.some(old => normalizeSkuKey(old) === code)
  ) || null;
}

function validateAndComputeInvoice(rawItems, products, { enforceMsp = true } = {}) {
  const list = Array.isArray(rawItems) ? rawItems : [];
  const normalizedItems = [];
  const masterOnlySet = new Set();

  for (const it of list) {
    if (!it || typeof it !== 'object') continue;
    const qty = Number(it.qty);
    const rate = Number(it.rate);
    if (Number.isNaN(qty) || qty <= 0) {
      const err = new Error(`Invalid quantity (${it.qty}) for "${it.description || it.partCode || 'item'}". Quantity must be greater than 0.`);
      err.statusCode = 400;
      throw err;
    }
    if (Number.isNaN(rate) || rate < 0) {
      const err = new Error(`Invalid rate (₹${it.rate}) for "${it.description || it.partCode || 'item'}". Rate cannot be negative.`);
      err.statusCode = 400;
      throw err;
    }

    const catProd = findCatalogProductForInvoice(products, it.partCode);
    const isMasterOnly = catProd ? !catProd.isRegularlySold : false;
    const catMsp = catProd ? Number(catProd.msp ?? catProd.tip ?? 0) : 0;

    if (enforceMsp && catMsp > 0 && rate < catMsp - 0.01) {
      const err = new Error(
        `Rate ₹${rate.toFixed(2)} for "${catProd.partCode || it.partCode}" is below MSP (₹${catMsp.toFixed(2)}). Increase rate to at least MSP.`
      );
      err.statusCode = 400;
      throw err;
    }

    const lineTotal = Number((qty * rate).toFixed(2));
    const partCodeClean = String(it.partCode || '').trim().toUpperCase();
    if (isMasterOnly && partCodeClean) masterOnlySet.add(partCodeClean);

    const gstLabel = String(it.gst !== undefined && it.gst !== '' ? it.gst : (catProd?.gst || '18%')).trim();
    const formattedGst = gstLabel.endsWith('%') ? gstLabel : `${gstLabel}%`;

    normalizedItems.push({
      ...it,
      partCode: String(it.partCode || '').trim(),
      qty,
      rate: Number(rate.toFixed(2)),
      gst: formattedGst,
      total: lineTotal,
      msp: catMsp > 0 ? catMsp : (Number(it.msp) || 0),
      isMasterOnly
    });
  }

  const grandTotal = Number(normalizedItems.reduce((acc, it) => acc + it.total, 0).toFixed(2));
  const subtotal = Number(
    normalizedItems.reduce((acc, it) => {
      const pct = parseFloat(String(it.gst || '0').replace('%', '')) || 0;
      return acc + (pct > 0 ? it.total / (1 + pct / 100) : it.total);
    }, 0).toFixed(2)
  );
  const totalTax = Number((grandTotal - subtotal).toFixed(2));
  const masterOnlyPartCodes = Array.from(masterOnlySet);

  return {
    items: normalizedItems,
    subtotal,
    totalTax,
    grandTotal,
    hasMasterOnlyItems: masterOnlyPartCodes.length > 0,
    masterOnlyPartCodes
  };
}

function createInvoice(invoiceData) {
  const db = loadData();
  db.invoices = db.invoices || [];

  const docType = String(invoiceData.docType || 'BILL').toUpperCase() === 'ESTIMATE' ? 'ESTIMATE' : 'BILL';
  const requestedNum = String(invoiceData.invoiceNumber || '').trim().toUpperCase();
  if (requestedNum && db.invoices.some(inv => String(inv.invoiceNumber || '').trim().toUpperCase() === requestedNum)) {
    const err = new Error(`Bill / Estimate number "${requestedNum}" already exists.`);
    err.statusCode = 409;
    throw err;
  }
  const invoiceNumber = requestedNum || nextDocNumber(db.invoices, docType);
  const now = new Date().toISOString();
  const pad = n => String(n).padStart(2, '0');
  const d = new Date();
  const todayDmy = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;

  const vehicleType = (invoiceData.vehicleType || '').trim();
  const vehicleModel = (invoiceData.vehicleModel || '').trim();
  ensureSettingListValue(db, 'vehicleTypes', vehicleType);
  ensureSettingListValue(db, 'vehicleModels', vehicleModel);

  const computed = validateAndComputeInvoice(invoiceData.items, db.products, {
    enforceMsp: !Boolean(invoiceData.skipMspCheck)
  });

  const newInvoice = {
    invoiceNumber,
    chalanNumber: String(invoiceData.chalanNumber || '').trim().toUpperCase(),
    docType,
    createdAt: now,
    documentDate: (invoiceData.documentDate || todayDmy).trim(),
    customerName: (invoiceData.customerName || 'Cash Customer').trim(),
    customerAddress: (invoiceData.customerAddress || '').trim(),
    customerPhone: (invoiceData.customerPhone || '').trim(),
    vehicleType,
    vehicleModel,
    vehicleNumber: (invoiceData.vehicleNumber || '').trim().toUpperCase(),
    billDescription: (invoiceData.billDescription || '').trim(),
    paymentMode: invoiceData.paymentMode || 'CASH', // 'CASH', 'UPI', 'CARD', 'CREDIT'
    paymentStatus: invoiceData.paymentStatus || (docType === 'ESTIMATE' ? 'ESTIMATE' : 'PAID'),
    validityText: (invoiceData.validityText || '').trim(),
    includeBankDetails: invoiceData.includeBankDetails !== undefined ? Boolean(invoiceData.includeBankDetails) : true,
    items: computed.items,
    hasMasterOnlyItems: computed.hasMasterOnlyItems,
    masterOnlyPartCodes: computed.masterOnlyPartCodes,
    subtotal: computed.subtotal,
    totalTax: computed.totalTax,
    grandTotal: computed.grandTotal,
    notes: invoiceData.notes || ''
  };

  db.invoices.unshift(newInvoice);
  saveData(db);
  return { success: true, invoice: newInvoice, settings: db.settings };
}

function updateInvoice(invoiceNumber, invoiceData) {
  const db = loadData();
  db.invoices = db.invoices || [];
  const idx = db.invoices.findIndex(inv => inv.invoiceNumber === invoiceNumber);
  if (idx === -1) throw new Error(`Invoice / Estimate ${invoiceNumber} not found`);

  const cur = db.invoices[idx];
  const docType = invoiceData.docType
    ? (String(invoiceData.docType).toUpperCase() === 'ESTIMATE' ? 'ESTIMATE' : 'BILL')
    : (cur.docType || 'BILL');

  const requestedNum = String(invoiceData.invoiceNumber || '').trim().toUpperCase();
  if (
    requestedNum &&
    requestedNum !== String(cur.invoiceNumber || '').trim().toUpperCase() &&
    db.invoices.some((inv, i) => i !== idx && String(inv.invoiceNumber || '').trim().toUpperCase() === requestedNum)
  ) {
    const err = new Error(`Bill / Estimate number "${requestedNum}" already exists.`);
    err.statusCode = 409;
    throw err;
  }
  const nextInvoiceNum = requestedNum || cur.invoiceNumber;

  const vehicleType = (invoiceData.vehicleType ?? cur.vehicleType ?? '').trim();
  const vehicleModel = (invoiceData.vehicleModel ?? cur.vehicleModel ?? '').trim();
  ensureSettingListValue(db, 'vehicleTypes', vehicleType);
  ensureSettingListValue(db, 'vehicleModels', vehicleModel);

  const nextItems = Array.isArray(invoiceData.items) ? invoiceData.items : (cur.items || []);
  const computed = validateAndComputeInvoice(nextItems, db.products, {
    enforceMsp: !Boolean(invoiceData.skipMspCheck)
  });

  const updatedInvoice = {
    ...cur,
    invoiceNumber: nextInvoiceNum,
    chalanNumber: (invoiceData.chalanNumber !== undefined ? String(invoiceData.chalanNumber || '') : (cur.chalanNumber || '')).trim().toUpperCase(),
    docType,
    documentDate: (invoiceData.documentDate ?? cur.documentDate ?? '').trim(),
    customerName: (invoiceData.customerName ?? cur.customerName ?? 'Cash Customer').trim(),
    customerAddress: (invoiceData.customerAddress ?? cur.customerAddress ?? '').trim(),
    customerPhone: (invoiceData.customerPhone ?? cur.customerPhone ?? '').trim(),
    vehicleType,
    vehicleModel,
    vehicleNumber: (invoiceData.vehicleNumber ?? cur.vehicleNumber ?? '').trim().toUpperCase(),
    billDescription: (invoiceData.billDescription ?? cur.billDescription ?? '').trim(),
    paymentMode: invoiceData.paymentMode || cur.paymentMode || 'CASH',
    paymentStatus: invoiceData.paymentStatus || (docType === 'ESTIMATE' ? 'ESTIMATE' : (cur.paymentStatus || 'PAID')),
    validityText: (invoiceData.validityText ?? cur.validityText ?? '').trim(),
    includeBankDetails: invoiceData.includeBankDetails !== undefined ? Boolean(invoiceData.includeBankDetails) : (cur.includeBankDetails !== false),
    items: computed.items,
    hasMasterOnlyItems: computed.hasMasterOnlyItems,
    masterOnlyPartCodes: computed.masterOnlyPartCodes,
    subtotal: computed.subtotal,
    totalTax: computed.totalTax,
    grandTotal: computed.grandTotal,
    notes: invoiceData.notes !== undefined ? invoiceData.notes : (cur.notes || ''),
    updatedAt: new Date().toISOString()
  };

  db.invoices[idx] = updatedInvoice;
  saveData(db);
  return { success: true, invoice: updatedInvoice, settings: db.settings };
}

function convertEstimateToBill(estimateNumber, options = {}) {
  const db = loadData();
  db.invoices = db.invoices || [];
  const srcIdx = db.invoices.findIndex(inv => inv.invoiceNumber === estimateNumber);
  if (srcIdx === -1) throw new Error(`Estimate ${estimateNumber} not found`);
  const src = db.invoices[srcIdx];

  const existingBill = src.convertedToBill
    ? db.invoices.find(inv => inv.invoiceNumber === src.convertedToBill)
    : db.invoices.find(inv => inv.convertedFromEstimate === src.invoiceNumber);
  if (existingBill && !options.forceDuplicate) {
    const err = new Error(`Estimate ${src.invoiceNumber} was already converted to Tax Bill ${existingBill.invoiceNumber}.`);
    err.statusCode = 409;
    err.existingBillNumber = existingBill.invoiceNumber;
    throw err;
  }

  const newBillNumber = nextDocNumber(db.invoices, 'BILL');
  const now = new Date().toISOString();
  const pad = n => String(n).padStart(2, '0');
  const d = new Date();
  const todayDmy = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;

  const convertedBill = {
    ...src,
    invoiceNumber: newBillNumber,
    docType: 'BILL',
    createdAt: now,
    documentDate: todayDmy,
    paymentStatus: src.paymentStatus === 'ESTIMATE' ? 'PAID' : (src.paymentStatus || 'PAID'),
    convertedFromEstimate: src.invoiceNumber
  };
  delete convertedBill.convertedToBill;

  db.invoices[srcIdx] = { ...src, convertedToBill: newBillNumber, updatedAt: now };
  db.invoices.unshift(convertedBill);
  saveData(db);
  return { success: true, invoice: convertedBill };
}

function importInvoicesBulk({ rows = [], defaultDocType = 'BILL', skipDuplicates = true } = {}) {
  const db = loadData();
  db.invoices = db.invoices || [];
  db.settings = db.settings || { ...DEFAULT_SETTINGS };

  const fallbackType = String(defaultDocType || 'BILL').toUpperCase() === 'ESTIMATE' ? 'ESTIMATE' : 'BILL';
  const existingNums = new Set(
    db.invoices.map(inv => String(inv?.invoiceNumber || '').trim().toUpperCase()).filter(Boolean)
  );

  const year = new Date().getFullYear();
  const findMaxSeq = (prefix) => {
    let maxSeq = 0;
    for (const inv of db.invoices) {
      const s = String(inv?.invoiceNumber || '').trim().toUpperCase();
      if (s.startsWith(prefix)) {
        const tail = Number(s.slice(prefix.length));
        if (!Number.isNaN(tail) && tail > maxSeq) maxSeq = tail;
      }
    }
    return maxSeq;
  };
  let nextBillSeq = findMaxSeq(`INV-${year}-`);
  let nextEstSeq = findMaxSeq(`EST-${year}-`);

  const now = new Date().toISOString();
  const created = [];
  let skippedCount = 0;

  for (const row of (Array.isArray(rows) ? rows : [])) {
    const docType = String(row?.docType || fallbackType).toUpperCase() === 'ESTIMATE' ? 'ESTIMATE' : 'BILL';
    let invNum = String(row?.invoiceNumber || '').trim().toUpperCase();
    if (!invNum) {
      if (docType === 'ESTIMATE') {
        nextEstSeq += 1;
        invNum = `EST-${year}-${String(nextEstSeq).padStart(4, '0')}`;
      } else {
        nextBillSeq += 1;
        invNum = `INV-${year}-${String(nextBillSeq).padStart(4, '0')}`;
      }
    }
    if (existingNums.has(invNum)) {
      if (skipDuplicates) {
        skippedCount += 1;
        continue;
      }
      // Allocate fresh unique sequential number instead of colliding
      if (docType === 'ESTIMATE') {
        nextEstSeq += 1;
        invNum = `EST-${year}-${String(nextEstSeq).padStart(4, '0')}`;
      } else {
        nextBillSeq += 1;
        invNum = `INV-${year}-${String(nextBillSeq).padStart(4, '0')}`;
      }
    }
    existingNums.add(invNum);

    const { displayDate } = parseManualBatteryDate(row?.documentDate);
    const vehicleType = String(row?.vehicleType || '').trim();
    const vehicleModel = String(row?.vehicleModel || '').trim();
    if (vehicleType) ensureSettingListValue(db, 'vehicleTypes', vehicleType);
    if (vehicleModel) ensureSettingListValue(db, 'vehicleModels', vehicleModel);

    const rawItems = Array.isArray(row?.items) && row.items.length > 0
      ? row.items
      : [{
          partCode: row?.partCode || row?.model || 'ITEM',
          description: row?.description || row?.model || 'Imported Item',
          qty: Math.max(1, Number(row?.qty) || 1),
          rate: Number(row?.rate ?? row?.total ?? row?.paidAmount ?? 0) || 0,
          gst: row?.gst || '18%',
          total: Number(row?.total ?? row?.paidAmount ?? row?.rate ?? 0) || 0
        }];

    const items = rawItems.map(it => {
      const qty = Math.max(1, Number(it.qty) || 1);
      const total = Number(it.total !== undefined && it.total !== '' ? it.total : (qty * (Number(it.rate) || 0))) || 0;
      const rate = Number(it.rate !== undefined && it.rate !== '' ? it.rate : (total / qty)) || 0;
      return {
        partCode: String(it.partCode || '').trim(),
        description: String(it.description || it.partCode || 'Imported Item').trim(),
        subDescription: String(it.subDescription || '').trim(),
        qty,
        rate: Number(rate.toFixed(2)),
        gst: String(it.gst || '18%').trim() || '18%',
        total: Number(total.toFixed(2))
      };
    });

    const grandTotal = Number(items.reduce((acc, it) => acc + (Number(it.total) || 0), 0).toFixed(2));
    const subtotal = Number(
      items.reduce((acc, it) => {
        const pct = parseFloat(String(it.gst || '0').replace('%', '')) || 0;
        const lineTotal = Number(it.total) || 0;
        return acc + (pct > 0 ? lineTotal / (1 + pct / 100) : lineTotal);
      }, 0).toFixed(2)
    );
    const totalTax = Number((grandTotal - subtotal).toFixed(2));

    created.push({
      invoiceNumber: invNum,
      chalanNumber: String(row?.chalanNumber || '').trim().toUpperCase(),
      docType,
      createdAt: now,
      importedAt: now,
      documentDate: displayDate,
      customerName: String(row?.customerName || 'Cash Customer').trim() || 'Cash Customer',
      customerAddress: String(row?.customerAddress || '').trim(),
      customerPhone: String(row?.customerPhone || '').trim(),
      vehicleType,
      vehicleModel,
      vehicleNumber: String(row?.vehicleNumber || '').trim().toUpperCase(),
      billDescription: String(row?.billDescription || '').trim(),
      paymentMode: String(row?.paymentMode || 'CASH').trim().toUpperCase() || 'CASH',
      paymentStatus: String(row?.paymentStatus || (docType === 'ESTIMATE' ? 'ESTIMATE' : 'PAID')).trim().toUpperCase(),
      validityText: docType === 'ESTIMATE' ? String(row?.validityText || '').trim() : '',
      includeBankDetails: true,
      items,
      subtotal,
      totalTax,
      grandTotal,
      notes: String(row?.notes || 'Imported from Excel').trim()
    });
  }

  if (created.length > 0) {
    db.invoices = [...created, ...db.invoices];
    saveData(db);
  }
  return {
    success: true,
    importedCount: created.length,
    skippedCount,
    totalProcessed: Array.isArray(rows) ? rows.length : 0,
    settings: db.settings
  };
}

function convertBatterySaleToBill(saleId, options = {}) {
  const db = loadData();
  db.batterySales = db.batterySales || [];
  db.invoices = db.invoices || [];
  const lookup = String(saleId || '').trim();
  const sIdx = db.batterySales.findIndex(s => s.saleId === lookup || s.chalanNumber === lookup);
  if (sIdx === -1) throw new Error(`Battery Chalan ${lookup} not found`);

  const sale = db.batterySales[sIdx];
  const existingBill = sale.convertedToBill
    ? db.invoices.find(inv => inv.invoiceNumber === sale.convertedToBill)
    : db.invoices.find(inv => inv.convertedFromChalan === sale.saleId);
  if (existingBill && !options.forceDuplicate) {
    const err = new Error(`Chalan ${sale.chalanNumber || sale.saleId} was already converted to Tax Bill ${existingBill.invoiceNumber}.`);
    err.statusCode = 409;
    err.existingBillNumber = existingBill.invoiceNumber;
    throw err;
  }

  const products = db.products || {};
  const findProductByCodeOrName = (codeOrName) => findCatalogProductForInvoice(products, codeOrName);

  const rawUnits = Array.isArray(sale.batteries) && sale.batteries.length > 0 ? sale.batteries : [sale];
  const rawOthers = Array.isArray(sale.otherItems) ? sale.otherItems : [];

  const items = [];
  rawUnits.forEach((u) => {
    const modelName = String(u.batteryModel || 'BATTERY').trim();
    const catProd = findProductByCodeOrName(modelName);
    const hasExplicitPaid = u.paidAmount !== undefined && u.paidAmount !== null && u.paidAmount !== '' && !Number.isNaN(Number(u.paidAmount));
    const hasExplicitMrp = u.mrp !== undefined && u.mrp !== null && u.mrp !== '' && !Number.isNaN(Number(u.mrp)) && Number(u.mrp) > 0;
    // Respect explicit ₹0 (e.g. free warranty replacement) — never substitute MRP when paidAmount is explicitly 0!
    const rate = hasExplicitPaid
      ? Number(u.paidAmount)
      : (hasExplicitMrp ? Number(u.mrp) : (Number(catProd?.finalPriceWithTax || catProd?.mrp) || 0));
    const descParts = [
      modelName,
      u.capacityAh ? `(${u.capacityAh})` : '',
      u.serialNumber ? `S/N: ${u.serialNumber}` : '',
      u.warranty ? `Warranty: ${u.warranty}` : ''
    ].filter(Boolean);
    items.push({
      partCode: modelName,
      description: descParts.join(' • '),
      subDescription: [u.brand || '', sale.batteryFitment || ''].filter(Boolean).join(' • '),
      qty: 1,
      rate: Number(Math.max(0, rate).toFixed(2)),
      gst: catProd?.gst || '28%',
      total: Number(Math.max(0, rate).toFixed(2))
    });
  });

  rawOthers.forEach((o) => {
    const itemName = String(o.name || o.partCode || 'ITEM').trim();
    const catProd = findProductByCodeOrName(o.partCode || itemName);
    const qty = Math.max(1, Number(o.qty) || 1);
    const hasExplicitAmt = o.amount !== undefined && o.amount !== null && o.amount !== '' && !Number.isNaN(Number(o.amount));
    const total = hasExplicitAmt ? Math.max(0, Number(o.amount)) : Number((qty * (Number(o.rate) || 0)).toFixed(2));
    const hasExplicitRate = o.rate !== undefined && o.rate !== null && o.rate !== '' && !Number.isNaN(Number(o.rate));
    const rate = hasExplicitRate ? Math.max(0, Number(o.rate)) : Number((total / qty).toFixed(2));
    const descParts = [
      itemName,
      o.category ? `(${o.category})` : '',
      o.serialNumber ? `S/N: ${o.serialNumber}` : '',
      o.warranty ? `Warranty: ${o.warranty}` : ''
    ].filter(Boolean);
    items.push({
      partCode: String(o.partCode || itemName).trim(),
      description: descParts.join(' • '),
      subDescription: catProd?.brand || '',
      qty,
      rate: Number(rate.toFixed(2)),
      gst: catProd?.gst || '18%',
      total: Number(total.toFixed(2))
    });
  });

  if (items.length === 0) {
    throw new Error('Cannot convert an empty chalan with no items.');
  }

  const grandTotal = Number(items.reduce((acc, it) => acc + (Number(it.total) || 0), 0).toFixed(2));
  const subtotal = Number(
    items.reduce((acc, it) => {
      const pct = parseFloat(String(it.gst || '0').replace('%', '')) || 0;
      const lineTotal = Number(it.total) || 0;
      return acc + (pct > 0 ? lineTotal / (1 + pct / 100) : lineTotal);
    }, 0).toFixed(2)
  );
  const totalTax = Number((grandTotal - subtotal).toFixed(2));

  const newBillNumber = nextDocNumber(db.invoices, 'BILL');
  const now = new Date().toISOString();
  const pad = n => String(n).padStart(2, '0');
  const d = new Date();
  const todayDmy = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;

  const convertedBill = {
    invoiceNumber: newBillNumber,
    chalanNumber: String(sale.chalanNumber || '').trim().toUpperCase(),
    convertedFromChalan: sale.saleId,
    docType: 'BILL',
    createdAt: now,
    documentDate: todayDmy,
    customerName: (sale.customerName || 'Cash Customer').trim(),
    customerAddress: (sale.customerAddress || '').trim(),
    customerPhone: (sale.customerPhone || '').trim(),
    vehicleType: (sale.vehicleType || '').trim(),
    vehicleModel: (sale.vehicleModel || '').trim(),
    vehicleNumber: (sale.vehicleNumber || '').trim().toUpperCase(),
    billDescription: `Battery Chalan ${sale.chalanNumber || sale.saleId}`,
    paymentMode: 'CASH',
    paymentStatus: 'PAID',
    includeBankDetails: true,
    items,
    subtotal,
    totalTax,
    grandTotal,
    notes: `Converted from Chalan ${sale.chalanNumber || sale.saleId} (Sale Date: ${sale.saleDate || todayDmy})`
  };

  db.invoices.unshift(convertedBill);

  // Update Chalan billNumber link & preserve original chalan reference
  const updatedUnits = Array.isArray(sale.batteries)
    ? sale.batteries.map(u => ({ ...u, billNumber: newBillNumber }))
    : sale.batteries;
  db.batterySales[sIdx] = {
    ...sale,
    originalBillNumber: sale.originalBillNumber || sale.billNumber || '',
    convertedToBill: newBillNumber,
    billNumber: newBillNumber,
    batteries: updatedUnits,
    updatedAt: now
  };

  saveData(db);
  return { success: true, invoice: convertedBill, batterySale: db.batterySales[sIdx] };
}

function getInvoices() {
  const db = loadData();
  return db.invoices || [];
}

function deleteInvoice(invoiceNumber) {
  const db = loadData();
  db.invoices = (db.invoices || []).filter(inv => inv.invoiceNumber !== invoiceNumber);
  saveData(db);
  return { success: true };
}

/**
 * Saved Quotations History Registry
 */
function nextQuotationNumber(existingQuotations = []) {
  const year = new Date().getFullYear();
  const prefix = `QT-${year}-`;
  let maxSeq = 0;
  for (const q of existingQuotations) {
    const numStr = String(q?.quoteNumber || '');
    if (numStr.startsWith(prefix)) {
      const tail = Number(numStr.slice(prefix.length));
      if (!Number.isNaN(tail) && tail > maxSeq) maxSeq = tail;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

function getQuotations() {
  const db = loadData();
  return db.quotations || [];
}

function saveQuotation(quoteData = {}) {
  const db = loadData();
  db.quotations = db.quotations || [];
  const now = new Date().toISOString();
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  const todayDmy = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;

  const requestedNo = String(quoteData.quoteNumber || '').trim();
  const existingIdx = requestedNo
    ? db.quotations.findIndex(q => q.quoteNumber === requestedNo)
    : -1;
  const quoteNumber = existingIdx !== -1 ? requestedNo : nextQuotationNumber(db.quotations);

  const entry = {
    quoteNumber,
    createdAt: existingIdx !== -1 ? (db.quotations[existingIdx].createdAt || now) : now,
    updatedAt: now,
    quoteDate: String(quoteData.quoteDate || todayDmy).trim(),
    customerName: String(quoteData.customerName || 'Walk-in Customer').trim(),
    customerPhone: String(quoteData.customerPhone || '').trim(),
    customerAddress: String(quoteData.customerAddress || '').trim(),
    validityText: String(quoteData.validityText || 'Valid for 7 days').trim(),
    notes: String(quoteData.notes || '').trim(),
    items: Array.isArray(quoteData.items) ? quoteData.items : [],
    subtotalExclTax: Number(quoteData.subtotalExclTax || 0),
    totalTax: Number(quoteData.totalTax || 0),
    grandTotal: Number(quoteData.grandTotal || 0)
  };

  if (existingIdx !== -1) {
    db.quotations[existingIdx] = entry;
  } else {
    db.quotations.unshift(entry);
  }

  saveData(db);
  return { success: true, quotation: entry };
}

function deleteQuotation(quoteNumber) {
  const db = loadData();
  db.quotations = (db.quotations || []).filter(q => q.quoteNumber !== quoteNumber);
  saveData(db);
  return { success: true };
}

/**
 * Helper: parses manual date strings ("DD/MM/YYYY", "DD-MM-YYYY", or "YYYY-MM-DD")
 * safely into displayDate ("DD/MM/YYYY") and ISO date string.
 */
function parseManualBatteryDate(input) {
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  const todayDisplay = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
  const raw = String(input || '').trim();
  if (!raw) {
    return { displayDate: todayDisplay, isoDate: now.toISOString(), dateObj: now };
  }
  const numVal = Number(raw);
  if (/^\d{4,5}(\.\d+)?$/.test(raw) && !Number.isNaN(numVal) && numVal >= 15000 && numVal <= 90000) {
    const excelDate = new Date(Math.round((numVal - 25569) * 86400 * 1000));
    if (!isNaN(excelDate.getTime())) {
      const d = new Date(excelDate.getUTCFullYear(), excelDate.getUTCMonth(), excelDate.getUTCDate(), 12, 0, 0);
      return {
        displayDate: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`,
        isoDate: d.toISOString(),
        dateObj: d
      };
    }
  }
  const dmyMatch = raw.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
  if (dmyMatch) {
    const reqDay = Number(dmyMatch[1]);
    const month = Math.min(12, Math.max(1, Number(dmyMatch[2])));
    let year = Number(dmyMatch[3]);
    if (year < 100) year += 2000;
    const maxDayInMonth = new Date(year, month, 0).getDate();
    const day = Math.min(maxDayInMonth, Math.max(1, reqDay));
    const d = new Date(year, month - 1, day, 12, 0, 0);
    return {
      displayDate: `${pad(day)}/${pad(month)}/${year}`,
      isoDate: d.toISOString(),
      dateObj: d
    };
  }
  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const d = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]), 12, 0, 0);
    return {
      displayDate: `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`,
      isoDate: d.toISOString(),
      dateObj: d
    };
  }
  const parsed = new Date(raw);
  if (!isNaN(parsed.getTime())) {
    return {
      displayDate: `${pad(parsed.getDate())}/${pad(parsed.getMonth() + 1)}/${parsed.getFullYear()}`,
      isoDate: parsed.toISOString(),
      dateObj: parsed
    };
  }
  return { displayDate: raw, isoDate: now.toISOString(), dateObj: now };
}

function parseWarrantyMetrics(warrantyStr, explicitTotal, explicitProrata) {
  const str = String(warrantyStr || '').trim();
  const hasExplicitTotal = explicitTotal !== undefined && explicitTotal !== null && explicitTotal !== '' && !Number.isNaN(Number(explicitTotal));
  const hasExplicitPro = explicitProrata !== undefined && explicitProrata !== null && explicitProrata !== '' && !Number.isNaN(Number(explicitProrata));
  let totalMonths = hasExplicitTotal ? Number(explicitTotal) : NaN;
  let prorataMonths = hasExplicitPro ? Number(explicitProrata) : NaN;

  if (Number.isNaN(totalMonths) && str) {
    const totalParen = str.match(/^(\d+)\s*M?\s*\(\s*(\d+)\s*[FG]\s*\+\s*(\d+)\s*P?\s*\)/i);
    const fpWords = str.match(/(\d+)\s*M?(?:ONTHS?)?\s*FREE\s*\+\s*(\d+)\s*M?(?:ONTHS?)?\s*PRO/i);
    const fp = str.match(/(\d+)\s*[FM]\s*\+\s*(\d+)\s*P?/i);
    const gp = str.match(/(\d+)\s*G\s*\+\s*(\d+)\s*P?/i);
    if (totalParen) {
      totalMonths = Number(totalParen[1]);
      if (!hasExplicitPro) prorataMonths = Number(totalParen[3]);
    } else if (fpWords) {
      totalMonths = Number(fpWords[1]) + Number(fpWords[2]);
      if (!hasExplicitPro) prorataMonths = Number(fpWords[2]);
    } else {
      const combo = fp || gp || str.match(/(\d+)\s*\+\s*(\d+)/);
      if (combo) {
        totalMonths = gp ? Number(combo[1]) : (Number(combo[1]) + Number(combo[2]));
        if (!hasExplicitPro) prorataMonths = Number(combo[2]);
      } else {
        const single = str.match(/(\d+)/);
        if (single) totalMonths = Number(single[1]);
      }
    }
  }
  if (Number.isNaN(totalMonths) || totalMonths < 0) totalMonths = str ? 24 : 0;
  if (Number.isNaN(prorataMonths) || prorataMonths < 0) prorataMonths = 0;
  const derivedFreeMonths = prorataMonths > 0 ? Math.max(0, totalMonths - prorataMonths) : totalMonths;
  return {
    warrantyText: str || (totalMonths === 0 ? '0M' : (prorataMonths > 0 ? `${derivedFreeMonths}F + ${prorataMonths}P` : `${totalMonths}M`)),
    warrantyMonths: totalMonths,
    proRataMonths: prorataMonths
  };
}

function addMonthsClamped(baseDate, months) {
  const d = new Date(baseDate.getTime());
  const origDay = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(origDay, maxDay));
  return d;
}

function getNextSequentialNumber(list = [], field = 'billNumber', prefix = 'E-') {
  let maxNum = 0;
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`^${escaped}(\\d+)$`, 'i');
  for (const row of list) {
    const val = String(row?.[field] || '').trim();
    const m = val.match(re);
    if (m) {
      const n = Number(m[1]);
      if (!Number.isNaN(n) && n > maxNum) maxNum = n;
    }
  }
  return `${prefix}${maxNum + 1}`;
}

/**
 * AutoStation Module 2: Battery Chalan Sales & Warranty Register Engine
 */
function normalizeBatteryUnitRecord(rawUnit = {}, saleDateObj, parentSaleId, idx, nowDate = new Date(), opts = {}) {
  const allowBlankWarranty = Boolean(opts?.allowBlankWarranty);
  const hasWarrantyData = Boolean(
    String(rawUnit.warranty || '').trim() ||
    Number(rawUnit.warrantyMonths) > 0 ||
    Number(rawUnit.proRataMonths) > 0
  );
  const { warrantyText, warrantyMonths, proRataMonths } = (allowBlankWarranty && !hasWarrantyData)
    ? { warrantyText: '', warrantyMonths: 0, proRataMonths: 0 }
    : parseWarrantyMetrics(
        rawUnit.warranty,
        rawUnit.warrantyMonths,
        rawUnit.proRataMonths
      );
  const expiryDate = warrantyMonths > 0 ? addMonthsClamped(saleDateObj, warrantyMonths) : null;
  const isExpired = expiryDate ? (expiryDate < nowDate) : false;
  const paidAmt = Number(rawUnit.paidAmount !== undefined ? rawUnit.paidAmount : (rawUnit.sellingPrice || rawUnit.salePrice || 0)) || 0;
  const modelName = String(rawUnit.batteryModel || rawUnit.model || 'Battery').trim() || 'Battery';
  const rawStatus = rawUnit.status === 'CLAIMED' ? 'CLAIMED' : (isExpired ? 'EXPIRED' : 'ACTIVE');

  return {
    unitId: String(rawUnit.unitId || `${parentSaleId}-U${idx + 1}`),
    batteryModel: modelName,
    model: modelName,
    brand: String(rawUnit.brand || 'Exide').trim(),
    capacityAh: String(rawUnit.capacityAh || '').trim(),
    serialNumber: String(rawUnit.serialNumber || '').trim().toUpperCase(),
    warranty: warrantyText,
    warrantyMonths,
    proRataMonths,
    paidAmount: paidAmt,
    sellingPrice: paidAmt,
    mrp: Number(rawUnit.mrp !== undefined && rawUnit.mrp !== '' ? rawUnit.mrp : paidAmt) || 0,
    replacementBatteryModel: String(rawUnit.replacementBatteryModel || '').trim(),
    replacementBatteryAh: String(rawUnit.replacementBatteryAh || '').trim(),
    replacementBatterySerial: String(rawUnit.replacementBatterySerial || '').trim().toUpperCase(),
    replacementBatterySaleDate: String(rawUnit.replacementBatterySaleDate || '').trim(),
    replacementBatteryAmount: Number(rawUnit.replacementBatteryAmount || 0) || 0,
    warrantyExpiryDate: expiryDate ? expiryDate.toISOString() : '',
    isExpired,
    status: rawStatus,
    exideTicketNo: String(rawUnit.exideTicketNo || '').trim().toUpperCase(),
    claimStatus: String(rawUnit.claimStatus || (rawStatus === 'CLAIMED' ? 'PENDING' : 'NONE')).trim().toUpperCase(),
    claimNotes: String(rawUnit.claimNotes || '').trim(),
    claimedAt: rawUnit.claimedAt || null
  };
}

function normalizeOtherItemRecord(rawItem = {}, parentSaleId, idx) {
  const qty = Math.max(1, Number(rawItem.qty) || 1);
  const rate = Number(rawItem.rate !== undefined ? rawItem.rate : (rawItem.mrp || 0)) || 0;
  const amount = Number(rawItem.amount !== undefined && rawItem.amount !== '' ? rawItem.amount : (qty * rate)) || 0;
  const name = String(rawItem.name || rawItem.description || rawItem.partCode || 'Other Item').trim();
  return {
    itemId: String(rawItem.itemId || `${parentSaleId}-OTH-${idx + 1}`),
    partCode: String(rawItem.partCode || '').trim().toUpperCase(),
    name,
    category: String(rawItem.category || '').trim(),
    qty,
    rate,
    amount: Number(amount.toFixed(2)),
    serialNumber: String(rawItem.serialNumber || '').trim().toUpperCase(),
    warranty: String(rawItem.warranty || '').trim(),
    notes: String(rawItem.notes || '').trim()
  };
}

function mirrorPrimaryUnitToChalan(sale) {
  const units = Array.isArray(sale.batteries) && sale.batteries.length > 0 ? sale.batteries : [sale];
  const primary = units[0];
  const totalPaid = units.reduce((sum, u) => sum + (Number(u.paidAmount) || 0), 0);
  const otherItems = Array.isArray(sale.otherItems) ? sale.otherItems : [];
  const otherItemsTotal = otherItems.reduce((sum, o) => sum + (Number(o.amount) || 0), 0);
  const anyClaimed = units.some(u => u.status === 'CLAIMED');
  const allExpired = units.every(u => u.isExpired);

  return {
    ...sale,
    batteries: units,
    otherItems,
    otherItemsTotal: Number(otherItemsTotal.toFixed(2)),
    grandTotal: Number((totalPaid + otherItemsTotal).toFixed(2)),
    batteryModel: units.length > 1 ? units.map(u => u.batteryModel).join(' + ') : primary.batteryModel,
    model: primary.batteryModel,
    brand: primary.brand,
    capacityAh: primary.capacityAh,
    serialNumber: units.length > 1 ? units.map(u => u.serialNumber).filter(Boolean).join(', ') : primary.serialNumber,
    warranty: primary.warranty,
    warrantyMonths: primary.warrantyMonths,
    proRataMonths: primary.proRataMonths,
    paidAmount: totalPaid,
    sellingPrice: totalPaid,
    mrp: primary.mrp,
    replacementBatteryModel: primary.replacementBatteryModel || '',
    replacementBatteryAh: primary.replacementBatteryAh,
    replacementBatterySerial: primary.replacementBatterySerial,
    replacementBatterySaleDate: primary.replacementBatterySaleDate || '',
    replacementBatteryAmount: units.reduce((sum, u) => sum + (Number(u.replacementBatteryAmount) || 0), 0),
    warrantyExpiryDate: primary.warrantyExpiryDate,
    isExpired: allExpired,
    status: primary.status === 'CLAIMED' ? 'CLAIMED' : (anyClaimed && units.every(u => u.status === 'CLAIMED') ? 'CLAIMED' : (allExpired ? 'EXPIRED' : 'ACTIVE')),
    exideTicketNo: primary.exideTicketNo || '',
    claimStatus: primary.claimStatus || 'NONE',
    claimNotes: primary.claimNotes || ''
  };
}

function recordBatterySale(saleData) {
  const db = loadData();
  db.batterySales = db.batterySales || [];
  db.settings = db.settings || { ...DEFAULT_SETTINGS };

  const saleId = `BAT-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 90 + 10)}`;
  const { displayDate, isoDate, dateObj } = parseManualBatteryDate(saleData.saleDate);
  const nowDate = new Date();

  const nextBillNum = String(saleData.billNumber || saleData.invoiceRef || '').trim() ||
    getNextSequentialNumber(db.batterySales, 'billNumber', 'E-');
  const nextChalanNum = String(saleData.chalanNumber || '').trim() ||
    getNextSequentialNumber(db.batterySales, 'chalanNumber', 'CH-');
  const fitment = String(saleData.batteryFitment || '').trim();
  const vehicleType = String(saleData.vehicleType || '').trim();
  const vehicleModel = String(saleData.vehicleModel || '').trim();

  if (fitment) {
    db.settings.batteryFitments = Array.isArray(db.settings.batteryFitments) ? db.settings.batteryFitments : [...DEFAULT_SETTINGS.batteryFitments];
    if (!db.settings.batteryFitments.some(f => f.toLowerCase() === fitment.toLowerCase())) {
      db.settings.batteryFitments.push(fitment);
    }
  }
  if (vehicleType) ensureSettingListValue(db, 'vehicleTypes', vehicleType);
  if (vehicleModel) ensureSettingListValue(db, 'vehicleModels', vehicleModel);

  const rawUnits = Array.isArray(saleData.batteries) && saleData.batteries.length > 0
    ? saleData.batteries
    : [saleData];

  const normalizedUnits = rawUnits.map((u, idx) =>
    normalizeBatteryUnitRecord(u, dateObj, saleId, idx, nowDate, {
      allowBlankWarranty: Boolean(saleData.allowBlankWarranty) || (!String(u.warranty || '').trim() && !(Number(u.warrantyMonths) > 0))
    })
  );

  const rawOtherItems = Array.isArray(saleData.otherItems) ? saleData.otherItems : [];
  const normalizedOtherItems = rawOtherItems
    .filter(o => String(o?.name || o?.description || o?.partCode || '').trim())
    .map((o, idx) => normalizeOtherItemRecord(o, saleId, idx));

  // Persist custom battery models cleanly for reuse if requested
  rawUnits.forEach((u, idx) => {
    const nu = normalizedUnits[idx];
    if (nu.batteryModel && u.saveModelToCustomList) {
      db.settings.batteryModels = Array.isArray(db.settings.batteryModels) ? db.settings.batteryModels : [];
      const existingM = db.settings.batteryModels.find(m => m.name.toLowerCase() === nu.batteryModel.toLowerCase());
      if (!existingM) {
        db.settings.batteryModels.push({
          name: nu.batteryModel,
          warranty: nu.warranty,
          totalMonths: nu.warrantyMonths,
          prorataMonths: nu.proRataMonths,
          capacityAh: nu.capacityAh || ''
        });
      }
    }
  });

  const newSale = mirrorPrimaryUnitToChalan({
    saleId,
    createdAt: new Date().toISOString(),
    billNumber: nextBillNum,
    chalanNumber: nextChalanNum,
    saleDate: displayDate,
    saleDateIso: isoDate,
    customerName: String(saleData.customerName || '').trim(),
    customerAddress: String(saleData.customerAddress || '').trim(),
    customerPhone: String(saleData.customerPhone || '').trim(),
    batteryFitment: fitment,
    vehicleType,
    vehicleModel,
    vehicleNumber: String(saleData.vehicleNumber || '').trim().toUpperCase(),
    batteries: normalizedUnits,
    otherItems: normalizedOtherItems
  });

  db.batterySales.unshift(newSale);
  saveData(db);
  return { success: true, batterySale: newSale, settings: db.settings };
}

function importBatteryChalansBulk({ rows = [], skipDuplicates = true, defaultWarranty = '', fetchWarrantyFromModel = true } = {}) {
  const db = loadData();
  db.batterySales = db.batterySales || [];
  db.settings = db.settings || { ...DEFAULT_SETTINGS };
  db.products = db.products || {};

  const nowDate = new Date();
  const nowIso = nowDate.toISOString();

  // Build fast lookup sets for duplicates & catalog warranty auto-fill
  const existingSerials = new Set();
  const existingChalans = new Set();
  for (const s of db.batterySales) {
    if (s?.chalanNumber) existingChalans.add(String(s.chalanNumber).trim().toUpperCase());
    const units = Array.isArray(s?.batteries) && s.batteries.length > 0 ? s.batteries : [s];
    for (const u of units) {
      const sn = String(u?.serialNumber || '').trim().toUpperCase();
      if (sn) existingSerials.add(sn);
    }
  }

  const findNextSeq = (prefix, field) => {
    let maxNum = 0;
    const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`^${escaped}(\\d+)$`, 'i');
    for (const row of db.batterySales) {
      const m = String(row?.[field] || '').trim().match(re);
      if (m) {
        const n = Number(m[1]);
        if (!Number.isNaN(n) && n > maxNum) maxNum = n;
      }
    }
    return maxNum;
  };
  let nextBillSeq = findNextSeq('E-', 'billNumber');
  let nextChalanSeq = findNextSeq('CH-', 'chalanNumber');

  const normModelKey = (str) => String(str || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const modelLookupExact = new Map();
  const modelLookupFuzzy = new Map();
  const registerModelLookup = (meta) => {
    const exact = String(meta?.name || '').trim().toUpperCase();
    const fuzzy = normModelKey(exact);
    if (exact && !modelLookupExact.has(exact)) modelLookupExact.set(exact, meta);
    if (fuzzy && !modelLookupFuzzy.has(fuzzy)) modelLookupFuzzy.set(fuzzy, meta);
  };
  for (const m of (Array.isArray(db.settings.batteryModels) ? db.settings.batteryModels : [])) {
    registerModelLookup(m);
  }
  for (const p of Object.values(db.products)) {
    registerModelLookup({
      name: p.partCode,
      brand: p.brand || 'Exide',
      warranty: p.warranty || '',
      mrp: p.mrp || 0,
      paidAmount: p.finalPriceWithTax || p.mrp || 0
    });
  }
  const lookupModelMeta = (rawName) => {
    const exact = String(rawName || '').trim().toUpperCase();
    if (!exact) return null;
    return modelLookupExact.get(exact) || modelLookupFuzzy.get(normModelKey(exact)) || null;
  };

  const created = [];
  let skippedCount = 0;
  const baseStamp = Date.now().toString().slice(-6);

  (Array.isArray(rows) ? rows : []).forEach((row, rIdx) => {
    const rawUnits = Array.isArray(row?.batteries) && row.batteries.length > 0 ? row.batteries : [row];
    const explicitChalan = String(row?.chalanNumber || '').trim().toUpperCase();

    if (skipDuplicates) {
      if (explicitChalan && existingChalans.has(explicitChalan)) {
        skippedCount += 1;
        return;
      }
      const unitSerials = rawUnits
        .map(u => String(u?.serialNumber || '').trim().toUpperCase())
        .filter(Boolean);
      if (unitSerials.length > 0 && unitSerials.every(sn => existingSerials.has(sn))) {
        skippedCount += 1;
        return;
      }
    }

    const saleId = `BAT-${baseStamp}-${rIdx + 1}-${Math.floor(Math.random() * 90 + 10)}`;
    const { displayDate, isoDate, dateObj } = parseManualBatteryDate(row?.saleDate);

    const chalanNumber = explicitChalan || (() => {
      nextChalanSeq += 1;
      return `CH-${nextChalanSeq}`;
    })();
    const billNumber = String(row?.billNumber || '').trim() || (() => {
      nextBillSeq += 1;
      return `E-${nextBillSeq}`;
    })();
    existingChalans.add(chalanNumber);

    const fitment = String(row?.batteryFitment || '').trim();
    const vehicleType = String(row?.vehicleType || '').trim();
    const vehicleModel = String(row?.vehicleModel || '').trim();
    if (fitment) ensureSettingListValue(db, 'batteryFitments', fitment);
    if (vehicleType) ensureSettingListValue(db, 'vehicleTypes', vehicleType);
    if (vehicleModel) ensureSettingListValue(db, 'vehicleModels', vehicleModel);

    const normalizedUnits = rawUnits.map((u, uIdx) => {
      const catMeta = fetchWarrantyFromModel ? lookupModelMeta(u?.batteryModel || u?.model) : null;
      const resolvedWarranty = String(u?.warranty || catMeta?.warranty || defaultWarranty || '').trim();
      const hasPaid = u?.paidAmount !== undefined && u?.paidAmount !== '' && Number(u?.paidAmount) > 0;
      const hasMrp = u?.mrp !== undefined && u?.mrp !== '' && Number(u?.mrp) > 0;
      const replSn = String(u?.replacementBatterySerial || '').trim().toUpperCase();
      const exideTicket = String(u?.exideTicketNo || '').trim().toUpperCase();
      const hasClaimData = Boolean(exideTicket || (replSn && !['NA', 'N/A', 'NONE'].includes(replSn)));
      const unitRecord = normalizeBatteryUnitRecord(
        {
          ...u,
          brand: u?.brand || catMeta?.brand || 'Exide',
          warranty: resolvedWarranty,
          mrp: hasMrp ? u.mrp : (hasPaid ? u.paidAmount : 0),
          paidAmount: hasPaid ? u.paidAmount : 0,
          status: u?.status || (hasClaimData ? 'CLAIMED' : undefined),
          claimStatus: u?.claimStatus || (hasClaimData ? 'PENDING' : 'NONE')
        },
        dateObj,
        saleId,
        uIdx,
        nowDate,
        { allowBlankWarranty: !resolvedWarranty }
      );
      if (unitRecord.serialNumber) existingSerials.add(unitRecord.serialNumber);
      return unitRecord;
    });

    const normalizedOthers = (Array.isArray(row?.otherItems) ? row.otherItems : [])
      .filter(o => String(o?.name || o?.description || o?.partCode || '').trim())
      .map((o, oIdx) => normalizeOtherItemRecord(o, saleId, oIdx));

    created.push(mirrorPrimaryUnitToChalan({
      saleId,
      createdAt: nowIso,
      importedAt: nowIso,
      billNumber,
      chalanNumber,
      saleDate: displayDate,
      saleDateIso: isoDate,
      customerName: String(row?.customerName || '').trim(),
      customerAddress: String(row?.customerAddress || '').trim(),
      customerPhone: String(row?.customerPhone || '').trim(),
      batteryFitment: fitment,
      vehicleType,
      vehicleModel,
      vehicleNumber: String(row?.vehicleNumber || '').trim().toUpperCase(),
      batteries: normalizedUnits,
      otherItems: normalizedOthers
    }));
  });

  if (created.length > 0) {
    db.batterySales = [...created, ...db.batterySales];
    saveData(db);
  }

  return {
    success: true,
    importedCount: created.length,
    skippedCount,
    totalProcessed: Array.isArray(rows) ? rows.length : 0,
    settings: db.settings
  };
}

function getBatterySales() {
  const db = loadData();
  const now = new Date();
  return (db.batterySales || []).map(sale => {
    const { displayDate, isoDate, dateObj } = parseManualBatteryDate(sale.saleDate || sale.createdAt);
    const rawUnits = Array.isArray(sale.batteries) && sale.batteries.length > 0
      ? sale.batteries
      : [sale];
    const normalizedUnits = rawUnits.map((u, idx) =>
      normalizeBatteryUnitRecord(u, dateObj, sale.saleId, idx, now, {
        allowBlankWarranty: Boolean(u?.warranty === '' && Number(u?.warrantyMonths || 0) === 0)
      })
    );
    const normalizedOtherItems = Array.isArray(sale.otherItems)
      ? sale.otherItems.map((o, idx) => normalizeOtherItemRecord(o, sale.saleId, idx))
      : [];
    return mirrorPrimaryUnitToChalan({
      ...sale,
      billNumber: sale.billNumber || sale.invoiceRef || '',
      chalanNumber: sale.chalanNumber || '',
      saleDate: displayDate,
      saleDateIso: sale.saleDateIso || isoDate,
      customerAddress: sale.customerAddress || '',
      batteryFitment: sale.batteryFitment || '',
      vehicleType: sale.vehicleType || '',
      vehicleModel: sale.vehicleModel || '',
      vehicleNumber: sale.vehicleNumber || '',
      batteries: normalizedUnits,
      otherItems: normalizedOtherItems
    });
  });
}

function updateBatterySale(saleId, updates = {}) {
  const db = loadData();
  const idx = (db.batterySales || []).findIndex(s => s.saleId === saleId);
  if (idx === -1) return { success: false, error: 'Battery chalan record not found' };

  const cur = db.batterySales[idx];
  const { displayDate, isoDate, dateObj } = parseManualBatteryDate(
    updates.saleDate !== undefined ? updates.saleDate : (cur.saleDate || cur.createdAt)
  );
  const nowDate = new Date();

  const existingUnits = (Array.isArray(cur.batteries) && cur.batteries.length > 0 ? cur.batteries : [cur])
    .map((u, uIdx) => normalizeBatteryUnitRecord(u, dateObj, saleId, uIdx, nowDate, { allowBlankWarranty: !String(u.warranty || '').trim() && !(Number(u.warrantyMonths) > 0) }));

  let nextUnits = existingUnits;

  if (updates.unitId) {
    // Targeted update of ONE specific battery unit inside this multi-battery chalan
    nextUnits = existingUnits.map((u, uIdx) => {
      if (u.unitId !== updates.unitId) return u;
      const mergedUnit = { ...u, ...updates, unitId: u.unitId };
      return normalizeBatteryUnitRecord(mergedUnit, dateObj, saleId, uIdx, nowDate, { allowBlankWarranty: !String(mergedUnit.warranty || '').trim() && !(Number(mergedUnit.warrantyMonths) > 0) });
    });
  } else if (Array.isArray(updates.batteries) && updates.batteries.length > 0) {
    // Full chalan edit updating all battery items inside this chalan
    nextUnits = updates.batteries.map((u, uIdx) => {
      const existingMatch = u.unitId ? existingUnits.find(eu => eu.unitId === u.unitId) : null;
      const mergedUnit = {
        ...(existingMatch || {}),
        ...u,
        unitId: u.unitId || `${saleId}-U${Date.now().toString().slice(-4)}-${uIdx + 1}`
      };
      return normalizeBatteryUnitRecord(mergedUnit, dateObj, saleId, uIdx, nowDate, { allowBlankWarranty: !String(mergedUnit.warranty || '').trim() && !(Number(mergedUnit.warrantyMonths) > 0) });
    });
  } else {
    // Legacy single-battery field patch -> apply to primary unit
    nextUnits = existingUnits.map((u, uIdx) => {
      if (uIdx !== 0) return u;
      const mergedUnit = { ...u, ...updates, unitId: u.unitId };
      return normalizeBatteryUnitRecord(mergedUnit, dateObj, saleId, 0, nowDate, { allowBlankWarranty: !String(mergedUnit.warranty || '').trim() && !(Number(mergedUnit.warrantyMonths) > 0) });
    });
  }

  const fitment = updates.batteryFitment !== undefined ? String(updates.batteryFitment).trim() : (cur.batteryFitment || '');
  const vehicleType = updates.vehicleType !== undefined ? String(updates.vehicleType).trim() : (cur.vehicleType || '');
  const vehicleModel = updates.vehicleModel !== undefined ? String(updates.vehicleModel).trim() : (cur.vehicleModel || '');
  if (fitment) {
    db.settings = db.settings || { ...DEFAULT_SETTINGS };
    db.settings.batteryFitments = Array.isArray(db.settings.batteryFitments) ? db.settings.batteryFitments : [...DEFAULT_SETTINGS.batteryFitments];
    if (!db.settings.batteryFitments.some(f => f.toLowerCase() === fitment.toLowerCase())) {
      db.settings.batteryFitments.push(fitment);
    }
  }
  if (vehicleType) ensureSettingListValue(db, 'vehicleTypes', vehicleType);
  if (vehicleModel) ensureSettingListValue(db, 'vehicleModels', vehicleModel);

  const nextOtherItems = Array.isArray(updates.otherItems)
    ? updates.otherItems
        .filter(o => String(o?.name || o?.description || o?.partCode || '').trim())
        .map((o, oIdx) => normalizeOtherItemRecord(o, saleId, oIdx))
    : (Array.isArray(cur.otherItems) ? cur.otherItems.map((o, oIdx) => normalizeOtherItemRecord(o, saleId, oIdx)) : []);

  const updated = mirrorPrimaryUnitToChalan({
    ...cur,
    billNumber: updates.billNumber !== undefined ? String(updates.billNumber).trim() : (cur.billNumber || ''),
    chalanNumber: updates.chalanNumber !== undefined ? String(updates.chalanNumber).trim() : (cur.chalanNumber || ''),
    saleDate: displayDate,
    saleDateIso: isoDate,
    customerName: updates.customerName !== undefined ? String(updates.customerName).trim() : cur.customerName,
    customerAddress: updates.customerAddress !== undefined ? String(updates.customerAddress).trim() : (cur.customerAddress || ''),
    customerPhone: updates.customerPhone !== undefined ? String(updates.customerPhone).trim() : cur.customerPhone,
    batteryFitment: fitment,
    vehicleType,
    vehicleModel,
    vehicleNumber: updates.vehicleNumber !== undefined ? String(updates.vehicleNumber).trim().toUpperCase() : (cur.vehicleNumber || ''),
    batteries: nextUnits,
    otherItems: nextOtherItems,
    updatedAt: new Date().toISOString()
  });

  db.batterySales[idx] = updated;

  // Sync updated claimStatus, exideTicketNo & replacementBatterySerial per unit into saved Exide Claim Sheets
  if (Array.isArray(db.exideClaimSheets)) {
    for (const u of nextUnits) {
      const unitSerialUpper = String(u.serialNumber || '').trim().toUpperCase();
      for (const sh of db.exideClaimSheets) {
        if (!Array.isArray(sh.rows)) continue;
        for (const r of sh.rows) {
          const rowSerialUpper = String(r.serialNumber || '').trim().toUpperCase();
          const unitMatched = (r.unitId && r.unitId === u.unitId) ||
            (unitSerialUpper && rowSerialUpper && rowSerialUpper === unitSerialUpper) ||
            (!r.unitId && r.saleId === saleId && nextUnits.length === 1);
          if (unitMatched) {
            if (u.claimStatus && u.claimStatus !== 'NONE') r.claimStatus = u.claimStatus;
            r.ticketNo = u.exideTicketNo || '';
            r.newBatterySerial = u.replacementBatterySerial || '';
            r.newBatteryModel = u.replacementBatteryModel || '';
            r.replacementPrice = Number(u.replacementBatteryAmount) || 0;
          }
        }
      }
    }
  }

  saveData(db);
  return { success: true, batterySale: updated, settings: db.settings };
}

function deleteBatterySale(saleId) {
  const db = loadData();
  db.batterySales = (db.batterySales || []).filter(s => s.saleId !== saleId);
  saveData(db);
  return { success: true };
}

function updateBatteryClaim(saleId, claimNotes, unitId) {
  const db = loadData();
  const idx = (db.batterySales || []).findIndex(s => s.saleId === saleId);
  if (idx === -1) return { success: false, error: 'Battery record not found' };

  const cur = db.batterySales[idx];
  const { dateObj } = parseManualBatteryDate(cur.saleDate || cur.createdAt);
  const existingUnits = (Array.isArray(cur.batteries) && cur.batteries.length > 0 ? cur.batteries : [cur])
    .map((u, uIdx) => normalizeBatteryUnitRecord(u, dateObj, saleId, uIdx, new Date(), { allowBlankWarranty: !String(u.warranty || '').trim() && !(Number(u.warrantyMonths) > 0) }));

  const targetUnitId = unitId || existingUnits[0].unitId;
  const nowIso = new Date().toISOString();

  const nextUnits = existingUnits.map(u => {
    if (u.unitId !== targetUnitId) return u;
    return {
      ...u,
      status: 'CLAIMED',
      claimStatus: (!u.claimStatus || u.claimStatus === 'NONE') ? 'PENDING' : u.claimStatus,
      claimNotes: claimNotes || 'Warranty claimed and battery replaced',
      claimedAt: nowIso
    };
  });

  const updated = mirrorPrimaryUnitToChalan({ ...cur, batteries: nextUnits, updatedAt: nowIso });
  db.batterySales[idx] = updated;
  saveData(db);
  return { success: true, batterySale: updated };
}

function removeBatteryClaim({ saleId = null, unitId = null, sheetId = null, rowId = null, serialNumber = '' } = {}) {
  const db = loadData();
  const nowIso = new Date().toISOString();
  const serialUpper = String(serialNumber || '').trim().toUpperCase();

  // 1. Revert claimed battery unit back to non-claimed in Battery Chalan Register
  if (saleId) {
    const idx = (db.batterySales || []).findIndex(s => s.saleId === saleId);
    if (idx !== -1) {
      const cur = db.batterySales[idx];
      const { dateObj } = parseManualBatteryDate(cur.saleDate || cur.createdAt);
      const existingUnits = (Array.isArray(cur.batteries) && cur.batteries.length > 0 ? cur.batteries : [cur])
        .map((u, uIdx) => normalizeBatteryUnitRecord(u, dateObj, saleId, uIdx, new Date(), { allowBlankWarranty: !String(u.warranty || '').trim() && !(Number(u.warrantyMonths) > 0) }));

      const nextUnits = existingUnits.map((u, uIdx) => {
        const match = (unitId && u.unitId === unitId) ||
          (serialUpper && String(u.serialNumber || '').trim().toUpperCase() === serialUpper) ||
          (!unitId && !serialUpper && uIdx === 0);
        if (!match) return u;
        return normalizeBatteryUnitRecord({
          ...u,
          status: 'ACTIVE',
          claimStatus: 'NONE',
          exideTicketNo: '',
          claimNotes: '',
          claimedAt: null
        }, dateObj, saleId, uIdx, new Date(), { allowBlankWarranty: !String(u.warranty || '').trim() && !(Number(u.warrantyMonths) > 0) });
      });
      db.batterySales[idx] = mirrorPrimaryUnitToChalan({ ...cur, batteries: nextUnits, updatedAt: nowIso });
    }
  }

  // 2. Also remove any matching row from Exide Claim Dispatch Sheets
  if (Array.isArray(db.exideClaimSheets)) {
    db.exideClaimSheets = db.exideClaimSheets.map(sh => {
      if (sheetId && !saleId && sh.sheetId !== sheetId) return sh;
      const nextRows = (sh.rows || []).filter(r => {
        if (sheetId && rowId && sh.sheetId === sheetId && r.rowId === rowId) return false;
        if (unitId && r.unitId === unitId) return false;
        if (serialUpper && String(r.serialNumber || '').trim().toUpperCase() === serialUpper) return false;
        if (!unitId && saleId && r.saleId === saleId) return false;
        return true;
      });
      if (nextRows.length === (sh.rows || []).length) return sh;
      return { ...sh, rows: nextRows, updatedAt: nowIso };
    });
  }

  saveData(db);
  return { success: true };
}

const IGNORED_REPL_SERIALS = new Set(['N/A', 'NA', 'NONE', 'PENDING', 'NOT GIVEN', 'NOT GIVEN (PENDING)', 'NO REPL']);

function getExideClaimSheets() {
  const db = loadData();
  return db.exideClaimSheets || [];
}

function saveExideClaimSheet(sheetData = {}) {
  const db = loadData();
  db.exideClaimSheets = db.exideClaimSheets || [];
  db.batterySales = db.batterySales || [];
  const now = new Date().toISOString();
  const sheetId = sheetData.sheetId || `ECS-${Date.now().toString().slice(-6)}`;

  const cleanRows = (Array.isArray(sheetData.rows) ? sheetData.rows : []).map((r, i) => ({
    rowId: r.rowId || `row_${Date.now()}_${i}`,
    saleId: r.saleId || null,
    unitId: r.unitId || null,
    ticketNo: String(r.ticketNo || '').trim().toUpperCase(),
    batteryType: String(r.batteryType || '').trim(),
    serialNumber: String(r.serialNumber || '').trim().toUpperCase(),
    saleDate: String(r.saleDate || '').trim(),
    newBatteryModel: String(r.newBatteryModel || '').trim(),
    newBatterySerial: String(r.newBatterySerial || '').trim().toUpperCase(),
    replacementPrice: Number(r.replacementPrice || 0) || 0,
    claimStatus: String(r.claimStatus || 'PENDING').trim().toUpperCase()
  }));

  // Sync status, ticketNo, newBatteryModel, newBatterySerial & replacementPrice back to the specific matching battery unit inside Chalan records
  for (const r of cleanRows) {
    for (let sIdx = 0; sIdx < db.batterySales.length; sIdx++) {
      const sale = db.batterySales[sIdx];
      const units = Array.isArray(sale.batteries) && sale.batteries.length > 0 ? sale.batteries : null;
      if (units) {
        let matchedUnit = (r.unitId && units.find(u => u.unitId === r.unitId)) ||
          (r.serialNumber && units.find(u => String(u.serialNumber || '').trim().toUpperCase() === r.serialNumber));
        if (!matchedUnit && r.saleId === sale.saleId && units.length === 1) {
          matchedUnit = units[0];
        }
        if (matchedUnit) {
          if (r.ticketNo) matchedUnit.exideTicketNo = r.ticketNo;
          if (r.claimStatus) matchedUnit.claimStatus = r.claimStatus;
          if (r.newBatterySerial && !IGNORED_REPL_SERIALS.has(r.newBatterySerial)) {
            matchedUnit.replacementBatterySerial = r.newBatterySerial;
          }
          if (r.newBatteryModel) matchedUnit.replacementBatteryModel = r.newBatteryModel;
          if (r.replacementPrice > 0) matchedUnit.replacementBatteryAmount = r.replacementPrice;
          matchedUnit.status = 'CLAIMED';
          db.batterySales[sIdx] = mirrorPrimaryUnitToChalan({ ...sale, batteries: units, updatedAt: now });
          break;
        }
      } else if ((r.saleId && sale.saleId === r.saleId) || (r.serialNumber && String(sale.serialNumber || '').trim().toUpperCase() === r.serialNumber)) {
        if (r.ticketNo) sale.exideTicketNo = r.ticketNo;
        if (r.claimStatus) sale.claimStatus = r.claimStatus;
        if (r.newBatterySerial && !IGNORED_REPL_SERIALS.has(r.newBatterySerial)) {
          sale.replacementBatterySerial = r.newBatterySerial;
        }
        if (r.newBatteryModel) sale.replacementBatteryModel = r.newBatteryModel;
        if (r.replacementPrice > 0) sale.replacementBatteryAmount = r.replacementPrice;
        sale.status = 'CLAIMED';
        sale.updatedAt = now;
        break;
      }
    }
  }

  const entry = {
    sheetId,
    createdAt: sheetData.createdAt || now,
    updatedAt: now,
    dealerCode: String(sheetData.dealerCode ?? db.settings?.dealerCode ?? '16301').trim(),
    dealerName: String(sheetData.dealerName ?? db.settings?.exideDealerName ?? 'SHREE SAI MOTORS').trim(),
    vehicleNumber: String(sheetData.vehicleNumber || '').trim().toUpperCase(),
    visitTime: String(sheetData.visitTime || '').trim(),
    outTime: String(sheetData.outTime || '').trim(),
    driverName: String(sheetData.driverName || '').trim(),
    sheetDate: String(sheetData.sheetDate || '').trim(),
    totalCountOverride: sheetData.totalCountOverride !== undefined ? sheetData.totalCountOverride : '',
    rows: cleanRows
  };

  const existingIdx = db.exideClaimSheets.findIndex(s => s.sheetId === sheetId);
  if (existingIdx !== -1) {
    db.exideClaimSheets[existingIdx] = entry;
  } else {
    db.exideClaimSheets.unshift(entry);
  }

  saveData(db);
  return { success: true, sheet: entry };
}

function deleteExideClaimSheet(sheetId) {
  const db = loadData();
  db.exideClaimSheets = (db.exideClaimSheets || []).filter(s => s.sheetId !== sheetId);
  saveData(db);
  return { success: true };
}

const BATTERY_FIELD_LABELS = {
  billNumber: 'Bill Number',
  chalanNumber: 'Chalan Number',
  saleDate: 'Sale Date',
  customerName: 'Name',
  customerAddress: 'Address',
  customerPhone: 'Mobile Number',
  batteryFitment: 'Battery Fitment',
  vehicleType: 'Vehicle Type',
  vehicleModel: 'Vehicle Model',
  vehicleNumber: 'Vehicle Reg #',
  batteryModel: 'Battery Model',
  serialNumber: 'Battery Serial Number',
  warranty: 'Warranty',
  freePeriod: 'Free Period (FOC Months)',
  prorataPeriod: 'Pro-Rata Period (Months)',
  paidAmount: 'Paid Amount (Rs)',
  replacementBattery: 'Replacement Battery (AH / Serial / Date / Amt)',
  replacementBatteryAh: 'Replacement Battery (AH)',
  replacementBatterySerial: 'Replacement Serial Number',
  replacementBatterySaleDate: 'Replacement Battery Sale Date',
  replacementBatteryAmount: 'Replacement Battery Amount (Rs)',
  status: 'Status'
};

function splitWarrantyFreeAndProRata(item) {
  const raw = String(item?.warranty || '').trim();
  const fp = raw.match(/(\d+)\s*[FM]\s*\+\s*(\d+)\s*P?/i);
  if (fp) {
    return { freeMonths: Number(fp[1]), prorataMonths: Number(fp[2]) };
  }
  const gp = raw.match(/(\d+)\s*G\s*\+\s*(\d+)\s*P?/i);
  if (gp) {
    const first = Number(gp[1]);
    const pro = Number(gp[2]);
    return { freeMonths: Math.max(0, first - pro), prorataMonths: pro };
  }
  const hasExplicitMonths = item?.warrantyMonths !== undefined && item?.warrantyMonths !== null && item?.warrantyMonths !== '';
  const tot = hasExplicitMonths ? (Number(item.warrantyMonths) || 0) : 0;
  const pro = Number(item?.proRataMonths) || 0;
  return { freeMonths: Math.max(0, tot - pro), prorataMonths: pro };
}

function exportBatteryChalansToExcel({ fields, records } = {}) {
  const list = Array.isArray(records) ? records : getBatterySales();
  const cols = Array.isArray(fields) && fields.length > 0
    ? fields
    : [...DEFAULT_SETTINGS.batteryChalanColumns, 'status'];

  const flattenedUnits = [];
  for (const sale of list) {
    const units = Array.isArray(sale.batteries) && sale.batteries.length > 0 ? sale.batteries : [sale];
    units.forEach(u => {
      flattenedUnits.push({
        ...sale,
        ...u,
        billNumber: sale.billNumber,
        chalanNumber: sale.chalanNumber,
        saleDate: sale.saleDate,
        customerName: sale.customerName,
        customerAddress: sale.customerAddress,
        customerPhone: sale.customerPhone,
        batteryFitment: sale.batteryFitment
      });
    });
  }

  const rows = flattenedUnits.map(item => {
    const rowObj = {};
    const { freeMonths, prorataMonths } = splitWarrantyFreeAndProRata(item);
    for (const key of cols) {
      if (key === 'replacementBattery') {
        rowObj['Replacement Battery (AH)'] = item.replacementBatteryAh || '';
        rowObj['Replacement Serial Number'] = item.replacementBatterySerial || '';
        rowObj['Replacement Sale Date'] = item.replacementBatterySaleDate || '';
        rowObj['Replacement Battery Amount (Rs)'] = Number(item.replacementBatteryAmount || 0);
      } else if (key === 'freePeriod') {
        rowObj[BATTERY_FIELD_LABELS.freePeriod] = `${freeMonths} Months`;
      } else if (key === 'prorataPeriod') {
        rowObj[BATTERY_FIELD_LABELS.prorataPeriod] = `${prorataMonths} Months`;
      } else {
        const label = BATTERY_FIELD_LABELS[key] || key;
        if (key === 'paidAmount') {
          rowObj[label] = Number(item.paidAmount ?? item.sellingPrice ?? 0);
        } else if (key === 'replacementBatteryAmount') {
          rowObj[label] = Number(item.replacementBatteryAmount || 0);
        } else {
          rowObj[label] = item[key] !== undefined ? item[key] : '';
        }
      }
    }
    return rowObj;
  });

  const worksheet = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ Info: 'No matching battery chalan records' }]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Battery Chalans');
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
}

/**
 * AutoStation Module 3: Workshop Service & Maintenance Job Cards
 */
function createServiceJobCard(jobData) {
  const db = loadData();
  db.serviceJobCards = db.serviceJobCards || [];

  const year = new Date().getFullYear();
  const prefix = `JOB-${year}-`;
  let maxSeq = 0;
  for (const j of db.serviceJobCards) {
    const s = String(j?.jobNumber || '');
    if (s.startsWith(prefix)) {
      const tail = Number(s.slice(prefix.length));
      if (!Number.isNaN(tail) && tail > maxSeq) maxSeq = tail;
    }
  }
  const jobNumber = `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
  const now = new Date().toISOString();
  const vehicleModel = (jobData.vehicleModel || '').trim();
  ensureSettingListValue(db, 'vehicleModels', vehicleModel);

  const newJob = {
    jobNumber,
    createdAt: now,
    customerName: (jobData.customerName || '').trim(),
    customerPhone: (jobData.customerPhone || '').trim(),
    vehicleNumber: (jobData.vehicleNumber || '').trim().toUpperCase(),
    vehicleModel,
    odometerKm: Number(jobData.odometerKm || 0),
    mechanicName: (jobData.mechanicName || 'Head Mechanic').trim(),
    complaintDescription: (jobData.complaintDescription || '').trim(),
    serviceType: jobData.serviceType || 'GENERAL_SERVICE', // 'GENERAL_SERVICE', 'ENGINE_OVERHAUL', 'BRAKE_SERVICE', 'ELECTRICAL'
    partsUsed: jobData.partsUsed || [], // items from price catalog
    laborCharges: Number(jobData.laborCharges || 0),
    status: jobData.status || 'OPEN', // 'OPEN', 'IN_PROGRESS', 'COMPLETED', 'BILLED'
    notes: jobData.notes || ''
  };

  db.serviceJobCards.unshift(newJob);
  saveData(db);
  return { success: true, jobCard: newJob, settings: db.settings };
}

function getServiceJobCards() {
  const db = loadData();
  return db.serviceJobCards || [];
}

function updateServiceJobCard(jobNumber, updates) {
  const db = loadData();
  const job = (db.serviceJobCards || []).find(j => j.jobNumber === jobNumber);
  if (!job) return { success: false, error: 'Job card not found' };

  if (updates.vehicleModel) {
    ensureSettingListValue(db, 'vehicleModels', updates.vehicleModel);
  }
  const allowedFields = ['customerName', 'customerPhone', 'vehicleNumber', 'vehicleModel', 'odometerKm', 'mechanicName', 'complaintDescription', 'serviceType', 'partsUsed', 'laborCharges', 'status', 'notes'];
  for (const key of allowedFields) {
    if (updates[key] === undefined) continue;
    if (key === 'laborCharges' || key === 'odometerKm') {
      job[key] = Math.max(0, Number(updates[key]) || 0);
    } else if (key === 'vehicleNumber') {
      job[key] = String(updates[key] || '').trim().toUpperCase();
    } else if (key === 'partsUsed') {
      job[key] = Array.isArray(updates[key]) ? updates[key] : [];
    } else {
      job[key] = typeof updates[key] === 'string' ? updates[key].trim() : updates[key];
    }
  }
  job.updatedAt = new Date().toISOString();
  saveData(db);
  return { success: true, jobCard: job, settings: db.settings };
}

/**
 * Backup Vault, Encrypted .ssmbak & Yearly Archive Wrappers
 */
function getBackupVaultStatus() {
  const db = loadData();
  const base = backupEngine.getBackupTargetsStatus(DATA_DIR, BACKUPS_DIR, db);
  let appVersion = '1.3.0';
  let pkgRepo = '';
  try {
    const pkg = require('../package.json');
    appVersion = String(pkg.version || '1.3.0');
    pkgRepo = String(pkg.autoupdate?.githubRepo || '');
  } catch (_) {}
  return {
    ...base,
    currentVersion: appVersion,
    updateRepo: db.settings?.updateRepo || pkgRepo || ''
  };
}

function updateBackupVaultSettings(updates = {}) {
  const db = loadData();
  db.settings = db.settings || { ...DEFAULT_SETTINGS };
  if (typeof updates.masterBackupPassword === 'string' && updates.masterBackupPassword.length > 0) {
    if (updates.masterBackupPassword.length < 4) {
      throw new Error('Master Backup Password must be at least 4 characters long.');
    }
    db.settings.masterBackupPassword = updates.masterBackupPassword;
  } else if (updates.clearMasterBackupPassword === true) {
    db.settings.masterBackupPassword = '';
  }
  if (updates.backupMirrorFolder !== undefined) {
    db.settings.backupMirrorFolder = String(updates.backupMirrorFolder || '').trim();
  }
  if (updates.autoMirrorEnabled !== undefined) {
    db.settings.autoMirrorEnabled = Boolean(updates.autoMirrorEnabled);
  }
  if (updates.autoOneDriveSync !== undefined) {
    db.settings.autoOneDriveSync = Boolean(updates.autoOneDriveSync);
  }
  if (updates.updateRepo !== undefined) {
    db.settings.updateRepo = String(updates.updateRepo || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '');
  }
  saveData(db);
  return backupEngine.getBackupTargetsStatus(DATA_DIR, BACKUPS_DIR, db);
}

function exportEncryptedBackup(options = {}) {
  return backupEngine.buildPortableBackup(DATA_DIR, loadData, loadPreviousLists, options);
}

function runMirrorBackupNow(options = {}) {
  return backupEngine.runAutoMirrorBackup(
    DATA_DIR,
    BACKUPS_DIR,
    loadData,
    saveData,
    loadPreviousLists,
    options
  );
}

function inspectEncryptedBackup(rawBuffer, password) {
  return backupEngine.inspectBackupDiff(DATA_DIR, loadData, rawBuffer, password);
}

function searchInEncryptedBackup(rawBuffer, password, searchOpts = {}) {
  return backupEngine.searchInsideEncryptedBackup(rawBuffer, password, searchOpts);
}

function applyEncryptedBackup(rawBuffer, password, options = {}) {
  return backupEngine.applyEncryptedBackup(
    DATA_DIR,
    loadData,
    saveData,
    createBackup,
    savePreviousLists,
    rawBuffer,
    password,
    options
  );
}

function runYearlyArchive(targetFys = null) {
  const result = backupEngine.archiveFinancialYears(DATA_DIR, loadData, saveData, targetFys);
  // If master backup password exists, also export yearly encrypted .ssmbak snapshots automatically
  const db = loadData();
  const yearlyBackups = [];
  if (db.settings?.masterBackupPassword && Array.isArray(result.archivedSummary)) {
    for (const item of result.archivedSummary) {
      try {
        const { buffer, defaultFilename } = backupEngine.buildPortableBackup(
          DATA_DIR,
          loadData,
          loadPreviousLists,
          { password: db.settings.masterBackupPassword, targetFy: item.fy, includeModules: { catalog: false, settings: false, archives: true, invoices: true, battery: true, quotations: true, workshop: true } }
        );
        const targetPath = path.join(BACKUPS_DIR, `yearly_${defaultFilename}`);
        backupEngine.atomicWriteFileSync(targetPath, buffer);
        const mirrorDir = backupEngine.resolveEffectiveMirrorFolder(db.settings);
        if (mirrorDir && db.settings.autoMirrorEnabled !== false) {
          if (!fs.existsSync(mirrorDir)) fs.mkdirSync(mirrorDir, { recursive: true });
          backupEngine.atomicWriteFileSync(path.join(mirrorDir, `yearly_${defaultFilename}`), buffer);
        }
        yearlyBackups.push(`yearly_${defaultFilename}`);
      } catch (err) {
        console.error('Yearly .ssmbak snapshot error:', err.message);
      }
    }
  }
  return { ...result, yearlyBackups };
}

function searchArchives(searchOpts = {}) {
  const db = loadData();
  const archivesMap = backupEngine.readAllArchivesMap(DATA_DIR);
  return backupEngine.searchRecordsAcrossSources(archivesMap, searchOpts.includeActive ? db : null, searchOpts);
}

// ==========================================
// Daily Sales Review, Payment Verification & Cash Ledger (Debit / Credit)
// ==========================================

function formatLocalIsoDate(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeIsoDateInput(raw) {
  const s = String(raw || '').trim();
  if (!s) return formatLocalIsoDate();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
  if (dmy) {
    let y = Number(dmy[3]);
    if (y < 100) y += 2000;
    const m = String(Number(dmy[2])).padStart(2, '0');
    const d = String(Number(dmy[1])).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const dt = new Date(s);
  if (!Number.isNaN(dt.getTime())) return formatLocalIsoDate(dt);
  return formatLocalIsoDate();
}

function updateSaleVerification({ kind, id, verified, note, paymentMode, paymentStatus } = {}) {
  const db = loadData();
  const targetKind = String(kind || '').trim().toUpperCase();
  const targetId = String(id || '').trim();
  if (!targetId) {
    const err = new Error('Record id is required');
    err.statusCode = 400;
    throw err;
  }

  const isVerified = Boolean(verified);
  const now = new Date().toISOString();
  const cleanNote = note !== undefined ? String(note || '').trim().slice(0, 240) : undefined;
  const cleanMode = paymentMode ? String(paymentMode).trim().toUpperCase() : undefined;
  const cleanStatus = paymentStatus ? String(paymentStatus).trim().toUpperCase() : undefined;
  const ALLOWED_MODES = new Set(['CASH', 'UPI', 'CARD', 'CREDIT', 'BANK']);
  const ALLOWED_STATUS = new Set(['PAID', 'CREDIT', 'PENDING', 'ESTIMATE']);

  if (cleanMode && !ALLOWED_MODES.has(cleanMode)) {
    const err = new Error(`Invalid payment mode: ${cleanMode}`);
    err.statusCode = 400;
    throw err;
  }
  if (cleanStatus && !ALLOWED_STATUS.has(cleanStatus)) {
    const err = new Error(`Invalid payment status: ${cleanStatus}`);
    err.statusCode = 400;
    throw err;
  }

  let updated = null;
  if (targetKind === 'BILL' || targetKind === 'ESTIMATE') {
    db.invoices = db.invoices || [];
    const idx = db.invoices.findIndex(inv => inv.invoiceNumber === targetId);
    if (idx === -1) {
      const err = new Error(`Invoice / Estimate ${targetId} not found`);
      err.statusCode = 404;
      throw err;
    }
    const cur = db.invoices[idx];
    const next = {
      ...cur,
      paymentVerified: isVerified,
      verifiedAt: isVerified ? now : null,
      verifiedNote: cleanNote !== undefined ? cleanNote : (cur.verifiedNote || ''),
      ...(cleanMode ? { paymentMode: cleanMode } : {}),
      ...(cleanStatus ? { paymentStatus: cleanStatus } : {})
    };
    db.invoices[idx] = next;
    updated = next;
  } else if (targetKind === 'CHALAN') {
    db.batterySales = db.batterySales || [];
    const idx = db.batterySales.findIndex(s => s.saleId === targetId);
    if (idx === -1) {
      const err = new Error(`Battery Chalan ${targetId} not found`);
      err.statusCode = 404;
      throw err;
    }
    const cur = db.batterySales[idx];
    const next = {
      ...cur,
      paymentVerified: isVerified,
      verifiedAt: isVerified ? now : null,
      verifiedNote: cleanNote !== undefined ? cleanNote : (cur.verifiedNote || ''),
      ...(cleanMode ? { paymentMode: cleanMode } : {}),
      ...(cleanStatus ? { paymentStatus: cleanStatus } : {})
    };
    db.batterySales[idx] = next;
    updated = next;
  } else if (targetKind === 'QUOTATION') {
    db.quotations = db.quotations || [];
    const idx = db.quotations.findIndex(q => q.quoteNumber === targetId);
    if (idx === -1) {
      const err = new Error(`Quotation ${targetId} not found`);
      err.statusCode = 404;
      throw err;
    }
    const cur = db.quotations[idx];
    const next = {
      ...cur,
      paymentVerified: isVerified,
      verifiedAt: isVerified ? now : null,
      verifiedNote: cleanNote !== undefined ? cleanNote : (cur.verifiedNote || ''),
      ...(cleanMode ? { paymentMode: cleanMode } : {}),
      ...(cleanStatus ? { paymentStatus: cleanStatus } : {})
    };
    db.quotations[idx] = next;
    updated = next;
  } else {
    const err = new Error(`Unsupported record kind: ${targetKind}`);
    err.statusCode = 400;
    throw err;
  }

  saveData(db);
  return { success: true, record: updated };
}

function getDailyCashEntries() {
  const db = loadData();
  return Array.isArray(db.dailyCashEntries) ? db.dailyCashEntries : [];
}

function addDailyCashEntry({ date, direction, amount, paymentMode, note } = {}) {
  const numAmount = Number(amount);
  if (!Number.isFinite(numAmount) || numAmount <= 0) {
    const err = new Error('Amount must be a positive number.');
    err.statusCode = 400;
    throw err;
  }
  const cleanDir = String(direction || 'DEBIT').trim().toUpperCase();
  if (cleanDir !== 'CREDIT' && cleanDir !== 'DEBIT') {
    const err = new Error('Direction must be CREDIT or DEBIT.');
    err.statusCode = 400;
    throw err;
  }
  const cleanMode = String(paymentMode || 'CASH').trim().toUpperCase();
  if (!['CASH', 'UPI', 'CARD', 'BANK'].includes(cleanMode)) {
    const err = new Error(`Invalid payment mode: ${cleanMode}`);
    err.statusCode = 400;
    throw err;
  }
  const cleanDateIso = normalizeIsoDateInput(date);
  const now = new Date().toISOString();
  const entry = {
    id: `csh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    dateIso: cleanDateIso,
    direction: cleanDir, // 'CREDIT' (Money In) | 'DEBIT' (Cash Out / Refund / Expense / Change)
    amount: Number(numAmount.toFixed(2)),
    paymentMode: cleanMode,
    note: String(note || '').trim().slice(0, 240),
    createdAt: now
  };
  const db = loadData();
  db.dailyCashEntries = Array.isArray(db.dailyCashEntries) ? db.dailyCashEntries : [];
  db.dailyCashEntries.unshift(entry);
  saveData(db);
  return { success: true, entry, entries: db.dailyCashEntries };
}

function deleteDailyCashEntry(id) {
  const targetId = String(id || '').trim();
  if (!targetId) {
    const err = new Error('Entry id is required');
    err.statusCode = 400;
    throw err;
  }
  const db = loadData();
  const list = Array.isArray(db.dailyCashEntries) ? db.dailyCashEntries : [];
  db.dailyCashEntries = list.filter(e => e.id !== targetId);
  saveData(db);
  return { success: true, entries: db.dailyCashEntries };
}

module.exports = {
  loadData,
  saveData,
  createBackup,
  ingestParsedPDF,
  calculateItemPricing,
  roundPrice,
  comparePriceLists,
  compareBackups,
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
  getPreviousListDetails,
  deletePreviousList,
  deleteHistoryRecord,
  updateHistoryRecord,
  trimHistoryRecords,
  pruneBackups,
  deleteBackupFile,
  comparePreviousLists,
  bulkUpdateOverrides,
  bulkUpdateItems,
  toggleRegularlySold,
  bulkSetRegularlySold,
  bulkSetRegularlySoldPricing,
  recordPartSupersession,
  getPartSupersessions,
  deletePartSupersession,
  updateAuthPins,
  verifyPin,
  restoreFromBackup,
  exportToExcel,
  updateStoreBranchDetails,
  getBrands,
  updateItemBrand,
  bulkUpdateBrands,
  renameBrand,
  updateBrandRule,
  // AutoStation OS exports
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
  updateSaleVerification,
  getDailyCashEntries,
  addDailyCashEntry,
  deleteDailyCashEntry,
  DATA_DIR,
  BACKUPS_DIR,
  PREVIOUS_LISTS_FILE
};
