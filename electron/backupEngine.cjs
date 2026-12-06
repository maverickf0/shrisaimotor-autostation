const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const zlib = require('zlib');

const SSMBAK_FORMAT = 'SSMBAK_V1';
const PBKDF2_ITERATIONS = 120000;

/**
 * Atomic file write: writes to .tmp and renames so crashes/power cuts never corrupt JSON/backups.
 */
function atomicWriteFileSync(targetPath, data, encoding = null) {
  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${targetPath}.tmp_${process.pid}_${Date.now()}`;
  if (Buffer.isBuffer(data)) {
    fs.writeFileSync(tmpPath, data);
  } else {
    fs.writeFileSync(tmpPath, data, encoding || 'utf8');
  }
  fs.renameSync(tmpPath, targetPath);
}

/**
 * Parses DD/MM/YYYY, YYYY-MM-DD, or ISO timestamp into { year, month, day } or null.
 */
function parseDateParts(dateStr, fallbackIso = null) {
  const raw = String(dateStr || '').trim();
  const dmyMatch = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmyMatch) {
    return {
      day: Number(dmyMatch[1]),
      month: Number(dmyMatch[2]),
      year: Number(dmyMatch[3])
    };
  }
  const ymdMatch = raw.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (ymdMatch) {
    return {
      year: Number(ymdMatch[1]),
      month: Number(ymdMatch[2]),
      day: Number(ymdMatch[3])
    };
  }
  const fallback = fallbackIso || raw;
  if (fallback) {
    const d = new Date(fallback);
    if (!Number.isNaN(d.getTime())) {
      return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() };
    }
  }
  return null;
}

/**
 * Returns Indian Financial Year code like "FY_2026-27" (Apr 1 - Mar 31).
 */
function getFinancialYear(dateStr, fallbackIso = null) {
  const parts = parseDateParts(dateStr, fallbackIso);
  if (!parts || !parts.year || !parts.month) {
    const now = new Date();
    const y = now.getMonth() + 1 >= 4 ? now.getFullYear() : now.getFullYear() - 1;
    return `FY_${y}-${String((y + 1) % 100).padStart(2, '0')}`;
  }
  const fyStart = parts.month >= 4 ? parts.year : parts.year - 1;
  return `FY_${fyStart}-${String((fyStart + 1) % 100).padStart(2, '0')}`;
}

function getCurrentFinancialYear() {
  const now = new Date();
  const fyStart = now.getMonth() + 1 >= 4 ? now.getFullYear() : now.getFullYear() - 1;
  return `FY_${fyStart}-${String((fyStart + 1) % 100).padStart(2, '0')}`;
}

function formatFyLabel(fyCode) {
  return String(fyCode || '').replace(/^FY_/, 'FY ');
}

function getArchivesDir(dataDir) {
  const dir = path.join(dataDir, 'archives');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function readArchiveFile(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      fy: parsed.fy || path.basename(filePath, '.json').replace(/^archive_/, ''),
      updatedAt: parsed.updatedAt || null,
      invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
      batterySales: Array.isArray(parsed.batterySales) ? parsed.batterySales : [],
      quotations: Array.isArray(parsed.quotations) ? parsed.quotations : [],
      serviceJobCards: Array.isArray(parsed.serviceJobCards) ? parsed.serviceJobCards : []
    };
  } catch (err) {
    console.error('Failed reading archive file:', filePath, err.message);
    return null;
  }
}

function readAllArchivesMap(dataDir) {
  const archivesDir = getArchivesDir(dataDir);
  const files = fs.readdirSync(archivesDir).filter(f => /^archive_FY_\d{4}-\d{2}\.json$/.test(f));
  const map = {};
  for (const f of files) {
    const full = path.join(archivesDir, f);
    const data = readArchiveFile(full);
    if (data && data.fy) {
      map[data.fy] = data;
    }
  }
  return map;
}

function writeArchiveFile(dataDir, fy, archiveObj) {
  const archivesDir = getArchivesDir(dataDir);
  const safeFy = String(fy).replace(/[^a-zA-Z0-9_-]/g, '');
  const target = path.join(archivesDir, `archive_${safeFy}.json`);
  const payload = {
    fy: safeFy,
    updatedAt: new Date().toISOString(),
    invoices: archiveObj.invoices || [],
    batterySales: archiveObj.batterySales || [],
    quotations: archiveObj.quotations || [],
    serviceJobCards: archiveObj.serviceJobCards || []
  };
  atomicWriteFileSync(target, JSON.stringify(payload, null, 2), 'utf8');
  return target;
}

/**
 * Summarizes both archived FY files and active FY distribution in live DB.
 */
function getArchiveStatus(dataDir, db) {
  const currentFy = getCurrentFinancialYear();
  const archivesDir = getArchivesDir(dataDir);
  const archiveFiles = fs.readdirSync(archivesDir)
    .filter(f => /^archive_FY_\d{4}-\d{2}\.json$/.test(f))
    .sort()
    .reverse();

  const archivedYears = archiveFiles.map(f => {
    const full = path.join(archivesDir, f);
    const stat = fs.statSync(full);
    const parsed = readArchiveFile(full);
    return {
      fy: parsed?.fy || f.replace(/^archive_|\.json$/g, ''),
      label: formatFyLabel(parsed?.fy || f.replace(/^archive_|\.json$/g, '')),
      filename: f,
      size: stat.size,
      updatedAt: parsed?.updatedAt || stat.mtime.toISOString(),
      counts: {
        invoices: parsed?.invoices?.length || 0,
        batterySales: parsed?.batterySales?.length || 0,
        quotations: parsed?.quotations?.length || 0,
        serviceJobCards: parsed?.serviceJobCards?.length || 0
      }
    };
  });

  const activeByFy = {};
  const bump = (fy, key) => {
    if (!activeByFy[fy]) {
      activeByFy[fy] = { fy, label: formatFyLabel(fy), isCurrent: fy === currentFy, invoices: 0, batterySales: 0, quotations: 0, serviceJobCards: 0 };
    }
    activeByFy[fy][key] += 1;
  };

  for (const inv of db.invoices || []) bump(getFinancialYear(inv.documentDate, inv.createdAt), 'invoices');
  for (const bat of db.batterySales || []) bump(getFinancialYear(bat.saleDate, bat.createdAt), 'batterySales');
  for (const q of db.quotations || []) bump(getFinancialYear(q.quoteDate, q.createdAt), 'quotations');
  for (const j of db.serviceJobCards || []) bump(getFinancialYear(j.createdAt, j.createdAt), 'serviceJobCards');

  return {
    currentFy,
    currentFyLabel: formatFyLabel(currentFy),
    archivedYears,
    activeByFy: Object.values(activeByFy).sort((a, b) => b.fy.localeCompare(a.fy))
  };
}

function mergeArrayByKey(existingArr, incomingArr, keyFn) {
  const map = new Map();
  for (const item of existingArr || []) {
    const k = keyFn(item);
    if (k) map.set(k, item);
  }
  for (const item of incomingArr || []) {
    const k = keyFn(item);
    if (k && !map.has(k)) map.set(k, item);
  }
  return Array.from(map.values());
}

/**
 * Moves records from selected older FYs (or all FYs older than currentFy) into archive_FY_*.json.
 */
function archiveFinancialYears(dataDir, loadDataFn, saveDataFn, targetFys = null) {
  const db = loadDataFn();
  const currentFy = getCurrentFinancialYear();
  const allowedSet = Array.isArray(targetFys) && targetFys.length > 0 ? new Set(targetFys) : null;
  const shouldArchiveFy = (fy) => (allowedSet ? allowedSet.has(fy) : fy < currentFy);

  const buckets = {};
  const ensureBucket = (fy) => {
    if (!buckets[fy]) buckets[fy] = { invoices: [], batterySales: [], quotations: [], serviceJobCards: [] };
    return buckets[fy];
  };

  const keepInvoices = [];
  for (const inv of db.invoices || []) {
    const fy = getFinancialYear(inv.documentDate, inv.createdAt);
    if (shouldArchiveFy(fy)) ensureBucket(fy).invoices.push(inv);
    else keepInvoices.push(inv);
  }

  const keepBatteries = [];
  for (const bat of db.batterySales || []) {
    const fy = getFinancialYear(bat.saleDate, bat.createdAt);
    if (shouldArchiveFy(fy)) ensureBucket(fy).batterySales.push(bat);
    else keepBatteries.push(bat);
  }

  const keepQuotes = [];
  for (const q of db.quotations || []) {
    const fy = getFinancialYear(q.quoteDate, q.createdAt);
    if (shouldArchiveFy(fy)) ensureBucket(fy).quotations.push(q);
    else keepQuotes.push(q);
  }

  const keepJobs = [];
  for (const j of db.serviceJobCards || []) {
    const fy = getFinancialYear(j.createdAt, j.createdAt);
    if (shouldArchiveFy(fy)) ensureBucket(fy).serviceJobCards.push(j);
    else keepJobs.push(j);
  }

  const archivedSummary = [];
  const existingArchives = readAllArchivesMap(dataDir);
  for (const [fy, moved] of Object.entries(buckets)) {
    const cur = existingArchives[fy] || { fy, invoices: [], batterySales: [], quotations: [], serviceJobCards: [] };
    const updated = {
      fy,
      invoices: mergeArrayByKey(moved.invoices, cur.invoices, x => x.invoiceNumber),
      batterySales: mergeArrayByKey(moved.batterySales, cur.batterySales, x => x.saleId || x.billNumber),
      quotations: mergeArrayByKey(moved.quotations, cur.quotations, x => x.quoteNumber),
      serviceJobCards: mergeArrayByKey(moved.serviceJobCards, cur.serviceJobCards, x => x.jobNumber)
    };
    writeArchiveFile(dataDir, fy, updated);
    archivedSummary.push({
      fy,
      movedCount: moved.invoices.length + moved.batterySales.length + moved.quotations.length + moved.serviceJobCards.length
    });
  }

  db.invoices = keepInvoices;
  db.batterySales = keepBatteries;
  db.quotations = keepQuotes;
  db.serviceJobCards = keepJobs;
  saveDataFn(db);

  return {
    success: true,
    archivedSummary,
    status: getArchiveStatus(dataDir, db)
  };
}

function buildInvoiceHaystack(inv) {
  const itemsText = (inv.items || [])
    .map(it => `${it.partCode || ''} ${it.description || ''} ${it.subDescription || it.subNote || it.note || ''}`)
    .join(' ');
  return [
    inv.invoiceNumber,
    inv.chalanNumber,
    inv.convertedFromEstimate,
    inv.documentDate,
    inv.customerName,
    inv.customerAddress,
    inv.customerPhone,
    inv.vehicleNumber,
    inv.vehicleType,
    inv.vehicleModel,
    inv.billDescription,
    inv.notes,
    itemsText
  ].filter(Boolean).join(' ').toLowerCase();
}

function buildBatteryHaystack(sale) {
  const units = Array.isArray(sale.batteries) && sale.batteries.length > 0 ? sale.batteries : [sale];
  const unitsText = units.map(u => [
    u.batteryModel,
    u.serialNumber,
    u.warranty,
    u.replacementBatteryAh,
    u.replacementBatterySerial,
    u.replacementBatterySaleDate,
    u.claimStatus,
    u.claimTicketNo,
    u.claimNotes,
    u.notes
  ].filter(Boolean).join(' ')).join(' ');
  return [
    sale.saleId,
    sale.billNumber,
    sale.chalanNumber,
    sale.saleDate,
    sale.customerName,
    sale.customerPhone,
    sale.customerAddress,
    sale.batteryFitment,
    sale.vehicleType,
    sale.vehicleModel,
    sale.vehicleNumber,
    sale.notes,
    unitsText
  ].filter(Boolean).join(' ').toLowerCase();
}

function buildQuotationHaystack(q) {
  const itemsText = (q.items || []).map(it => `${it.partCode || ''} ${it.description || ''}`).join(' ');
  return [
    q.quoteNumber,
    q.quoteDate,
    q.customerName,
    q.customerPhone,
    q.customerAddress,
    q.notes,
    itemsText
  ].filter(Boolean).join(' ').toLowerCase();
}

function buildJobHaystack(j) {
  const partsText = (j.partsUsed || []).map(p => `${p.partCode || ''} ${p.description || ''}`).join(' ');
  return [
    j.jobNumber,
    j.vehicleNumber,
    j.vehicleModel,
    j.customerName,
    j.customerPhone,
    j.mechanicName,
    j.complaintDescription,
    partsText
  ].filter(Boolean).join(' ').toLowerCase();
}

function matchesSearchTokens(haystack, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return true;
  const tokens = q.split(/\s+/).filter(Boolean);
  return tokens.every(t => haystack.includes(t));
}

/**
 * Searches archived FY files (and optionally active DB) by multi-token text query.
 */
function searchRecordsAcrossSources(archivesMap, activeDb = null, { query = '', type = 'ALL', fy = 'ALL', includeActive = false, limit = 200 } = {}) {
  const results = {
    invoices: [],
    batterySales: [],
    quotations: [],
    serviceJobCards: []
  };

  const sources = [];
  if (includeActive && activeDb) {
    sources.push({ fyKey: 'ACTIVE', fyLabel: 'Current Active', data: activeDb });
  }
  for (const fyKey of Object.keys(archivesMap || {}).sort().reverse()) {
    if (fy !== 'ALL' && fy !== fyKey) continue;
    sources.push({ fyKey, fyLabel: formatFyLabel(fyKey), data: archivesMap[fyKey] });
  }

  for (const src of sources) {
    if (type === 'ALL' || type === 'INVOICE') {
      for (const inv of src.data.invoices || []) {
        if (results.invoices.length >= limit) break;
        if (matchesSearchTokens(buildInvoiceHaystack(inv), query)) {
          results.invoices.push({ ...inv, _archiveFy: src.fyKey, _archiveLabel: src.fyLabel });
        }
      }
    }
    if (type === 'ALL' || type === 'BATTERY') {
      for (const sale of src.data.batterySales || []) {
        if (results.batterySales.length >= limit) break;
        if (matchesSearchTokens(buildBatteryHaystack(sale), query)) {
          results.batterySales.push({ ...sale, _archiveFy: src.fyKey, _archiveLabel: src.fyLabel });
        }
      }
    }
    if (type === 'ALL' || type === 'QUOTATION') {
      for (const q of src.data.quotations || []) {
        if (results.quotations.length >= limit) break;
        if (matchesSearchTokens(buildQuotationHaystack(q), query)) {
          results.quotations.push({ ...q, _archiveFy: src.fyKey, _archiveLabel: src.fyLabel });
        }
      }
    }
    if (type === 'ALL' || type === 'WORKSHOP') {
      for (const j of src.data.serviceJobCards || []) {
        if (results.serviceJobCards.length >= limit) break;
        if (matchesSearchTokens(buildJobHaystack(j), query)) {
          results.serviceJobCards.push({ ...j, _archiveFy: src.fyKey, _archiveLabel: src.fyLabel });
        }
      }
    }
  }

  return results;
}

/**
 * Encrypts a payload object into a portable .ssmbak AES-256-GCM envelope.
 */
function encryptBackupEnvelope(payloadObj, password, meta = {}) {
  const pass = String(password || '');
  if (pass.length < 4) {
    throw new Error('Backup password must be at least 4 characters long.');
  }

  const jsonBytes = Buffer.from(JSON.stringify(payloadObj), 'utf8');
  const compressed = zlib.gzipSync(jsonBytes);
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.pbkdf2Sync(pass, salt, PBKDF2_ITERATIONS, 32, 'sha256');
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(compressed), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const envelope = {
    format: SSMBAK_FORMAT,
    version: 1,
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    cipher: 'AES-256-GCM',
    salt: salt.toString('hex'),
    iv: iv.toString('hex'),
    authTag: authTag.toString('hex'),
    meta: {
      createdAt: new Date().toISOString(),
      ...meta
    },
    payload: encrypted.toString('base64')
  };

  return Buffer.from(JSON.stringify(envelope), 'utf8');
}

/**
 * Decrypts and validates an .ssmbak envelope buffer or string.
 */
function decryptBackupEnvelope(rawInput, password) {
  const pass = String(password || '');
  if (!pass) {
    throw new Error('Please enter the backup password to unlock this file.');
  }

  let envelope;
  try {
    const str = Buffer.isBuffer(rawInput) ? rawInput.toString('utf8') : String(rawInput || '');
    envelope = JSON.parse(str);
  } catch (err) {
    throw new Error('Invalid backup file format. Expected an encrypted .ssmbak file.');
  }

  if (!envelope || envelope.format !== SSMBAK_FORMAT || !envelope.payload) {
    throw new Error('Unsupported or corrupted backup file header.');
  }

  try {
    const salt = Buffer.from(envelope.salt, 'hex');
    const iv = Buffer.from(envelope.iv, 'hex');
    const authTag = Buffer.from(envelope.authTag, 'hex');
    const encrypted = Buffer.from(envelope.payload, 'base64');
    const key = crypto.pbkdf2Sync(pass, salt, Number(envelope.iterations) || PBKDF2_ITERATIONS, 32, 'sha256');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const compressed = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    const jsonBytes = zlib.gunzipSync(compressed);
    const data = JSON.parse(jsonBytes.toString('utf8'));
    return { meta: envelope.meta || {}, data };
  } catch (err) {
    throw new Error('Incorrect backup password or the .ssmbak file has been modified/corrupted.');
  }
}

/**
 * Detects OneDrive root directory on Windows without requiring manual hunting.
 */
function detectOneDrivePath() {
  const candidates = [
    process.env.OneDrive,
    process.env.OneDriveConsumer,
    process.env.OneDriveCommercial,
    path.join(os.homedir(), 'OneDrive')
  ].filter(Boolean);

  for (const dir of candidates) {
    try {
      if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) {
        return dir;
      }
    } catch (_) {}
  }
  return null;
}

function resolveEffectiveMirrorFolder(settings = {}) {
  const custom = String(settings.backupMirrorFolder || '').trim();
  if (custom) return custom;
  if (settings.autoOneDriveSync !== false) {
    const oneDriveRoot = detectOneDrivePath();
    if (oneDriveRoot) {
      return path.join(oneDriveRoot, 'Shrisaimotor_Backups');
    }
  }
  return '';
}

function getBackupTargetsStatus(dataDir, backupsDir, db) {
  const settings = db.settings || {};
  const oneDriveRoot = detectOneDrivePath();
  const suggestedOneDriveFolder = oneDriveRoot ? path.join(oneDriveRoot, 'Shrisaimotor_Backups') : '';
  const effectiveMirrorFolder = resolveEffectiveMirrorFolder(settings);
  let mirrorExists = false;
  if (effectiveMirrorFolder) {
    try {
      mirrorExists = fs.existsSync(effectiveMirrorFolder);
    } catch (_) {}
  }

  let portableBackups = [];
  if (fs.existsSync(backupsDir)) {
    portableBackups = fs.readdirSync(backupsDir)
      .filter(f => f.endsWith('.ssmbak'))
      .map(f => {
        const full = path.join(backupsDir, f);
        const stat = fs.statSync(full);
        return {
          filename: f,
          path: full,
          size: stat.size,
          createdAt: stat.birthtime || stat.mtime
        };
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  return {
    oneDriveDetected: Boolean(oneDriveRoot),
    oneDriveRoot: oneDriveRoot || '',
    suggestedOneDriveFolder,
    backupMirrorFolder: settings.backupMirrorFolder || '',
    effectiveMirrorFolder,
    mirrorExists,
    autoMirrorEnabled: settings.autoMirrorEnabled !== false,
    autoOneDriveSync: settings.autoOneDriveSync !== false,
    hasMasterBackupPassword: Boolean(settings.masterBackupPassword),
    lastAutoBackupAt: settings.lastAutoBackupAt || null,
    lastAutoBackupFile: settings.lastAutoBackupFile || null,
    defaultLocalBackupsDir: backupsDir,
    portableBackups,
    archiveStatus: getArchiveStatus(dataDir, db)
  };
}

/**
 * Builds selective encrypted .ssmbak buffer from current DB + archives + optional previousLists.
 */
function buildPortableBackup(dataDir, loadDataFn, loadPreviousListsFn, options = {}) {
  const db = loadDataFn();
  const includeModules = {
    catalog: options.includeModules?.catalog !== false,
    invoices: options.includeModules?.invoices !== false,
    battery: options.includeModules?.battery !== false,
    quotations: options.includeModules?.quotations !== false,
    workshop: options.includeModules?.workshop !== false,
    settings: options.includeModules?.settings !== false,
    archives: options.includeModules?.archives !== false,
    previousLists: Boolean(options.includeModules?.previousLists)
  };
  const targetFy = options.targetFy && options.targetFy !== 'ALL' ? options.targetFy : null;

  const filterFy = (arr, dateExtractor) => {
    if (!targetFy) return arr || [];
    return (arr || []).filter(item => getFinancialYear(dateExtractor(item), item.createdAt) === targetFy);
  };

  const payload = {
    exportedAt: new Date().toISOString(),
    targetFy: targetFy || 'ALL',
    includedModules: includeModules
  };

  if (includeModules.catalog) {
    payload.products = db.products || {};
    payload.customBrands = db.customBrands || [];
    payload.partReplacements = db.partReplacements || {};
    payload.partHistoryRecords = db.partHistoryRecords || [];
    payload.productCategories = db.productCategories || [];
    payload.history = db.history || [];
    payload.metadata = db.metadata || {};
  }
  if (includeModules.invoices) {
    payload.invoices = filterFy(db.invoices, x => x.documentDate);
  }
  if (includeModules.battery) {
    payload.batterySales = filterFy(db.batterySales, x => x.saleDate);
    payload.exideClaimSheets = filterFy(db.exideClaimSheets, x => x.date);
  }
  if (includeModules.quotations) {
    payload.quotations = filterFy(db.quotations, x => x.quoteDate);
  }
  if (includeModules.workshop) {
    payload.serviceJobCards = filterFy(db.serviceJobCards, x => x.createdAt);
  }
  if (includeModules.settings) {
    const cleanSettings = { ...(db.settings || {}) };
    // Never leak machine-specific local mirror folder or plaintext master password across systems
    delete cleanSettings.masterBackupPassword;
    delete cleanSettings.backupMirrorFolder;
    payload.settings = cleanSettings;
  }
  if (includeModules.archives) {
    const allArchives = readAllArchivesMap(dataDir);
    if (targetFy) {
      payload.archives = allArchives[targetFy] ? { [targetFy]: allArchives[targetFy] } : {};
    } else {
      payload.archives = allArchives;
    }
  }
  if (includeModules.previousLists && typeof loadPreviousListsFn === 'function') {
    payload.previousLists = loadPreviousListsFn();
  }

  const archiveCounts = Object.values(payload.archives || {}).reduce(
    (acc, a) => {
      acc.invoices += a.invoices?.length || 0;
      acc.batterySales += a.batterySales?.length || 0;
      acc.quotations += a.quotations?.length || 0;
      acc.serviceJobCards += a.serviceJobCards?.length || 0;
      return acc;
    },
    { invoices: 0, batterySales: 0, quotations: 0, serviceJobCards: 0 }
  );

  const meta = {
    storeName: db.settings?.storeName || 'Shrisaimotor',
    branchName: db.settings?.branchName || '',
    targetFy: targetFy || 'ALL',
    includedModules: includeModules,
    counts: {
      products: Object.keys(payload.products || {}).length,
      invoices: (payload.invoices || []).length + archiveCounts.invoices,
      batterySales: (payload.batterySales || []).length + archiveCounts.batterySales,
      exideClaimSheets: (payload.exideClaimSheets || []).length,
      quotations: (payload.quotations || []).length + archiveCounts.quotations,
      serviceJobCards: (payload.serviceJobCards || []).length + archiveCounts.serviceJobCards,
      archiveYears: Object.keys(payload.archives || {}).length
    }
  };

  const password = options.password || db.settings?.masterBackupPassword;
  const buffer = encryptBackupEnvelope(payload, password, meta);
  const stamp = new Date().toISOString().slice(0, 10);
  const prefix = targetFy ? `${meta.storeName}_${targetFy}` : `${meta.storeName}_Full_Backup`;
  const defaultFilename = `${String(prefix).replace(/[^a-zA-Z0-9_-]/g, '_')}_${stamp}.ssmbak`;

  return { buffer, meta, defaultFilename };
}

/**
 * Mirrors encrypted backup file to local backupsDir + configured OneDrive/custom folder, pruning old daily files.
 */
function runAutoMirrorBackup(dataDir, backupsDir, loadDataFn, saveDataFn, loadPreviousListsFn, { reason = 'daily', force = false, customPassword = null } = {}) {
  const db = loadDataFn();
  const settings = db.settings || {};
  const password = customPassword || settings.masterBackupPassword;
  if (!password) {
    return { skipped: true, reason: 'NO_PASSWORD', message: 'Set a Master Backup Password in Backup Settings to enable automatic encrypted backups.' };
  }

  const todayStamp = new Date().toISOString().slice(0, 10);
  if (!force && reason === 'daily' && settings.lastAutoBackupAt && String(settings.lastAutoBackupAt).startsWith(todayStamp)) {
    return { skipped: true, reason: 'ALREADY_RAN_TODAY' };
  }

  const { buffer, meta, defaultFilename } = buildPortableBackup(dataDir, loadDataFn, loadPreviousListsFn, { password });
  const filename = reason === 'daily'
    ? `auto_daily_${todayStamp}.ssmbak`
    : `backup_${reason}_${new Date().toISOString().replace(/[:.]/g, '-')}.ssmbak`;

  const localPath = path.join(backupsDir, filename);
  atomicWriteFileSync(localPath, buffer);

  // Rolling retention: keep latest 15 auto_daily_*.ssmbak files locally
  try {
    const autoFiles = fs.readdirSync(backupsDir)
      .filter(f => f.startsWith('auto_daily_') && f.endsWith('.ssmbak'))
      .sort()
      .reverse();
    for (const stale of autoFiles.slice(15)) {
      fs.unlinkSync(path.join(backupsDir, stale));
    }
  } catch (_) {}

  let mirroredPath = '';
  let mirrorError = null;
  if (settings.autoMirrorEnabled !== false) {
    const targetDir = resolveEffectiveMirrorFolder(settings);
    if (targetDir) {
      try {
        if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });
        mirroredPath = path.join(targetDir, filename);
        atomicWriteFileSync(mirroredPath, buffer);

        // Rolling retention in mirror folder (keep last 20 auto_daily files)
        const mirrorAutos = fs.readdirSync(targetDir)
          .filter(f => f.startsWith('auto_daily_') && f.endsWith('.ssmbak'))
          .sort()
          .reverse();
        for (const stale of mirrorAutos.slice(20)) {
          fs.unlinkSync(path.join(targetDir, stale));
        }
      } catch (err) {
        mirrorError = err.message;
      }
    }
  }

  db.settings = {
    ...settings,
    lastAutoBackupAt: new Date().toISOString(),
    lastAutoBackupFile: filename
  };
  saveDataFn(db);

  return {
    success: true,
    skipped: false,
    filename,
    defaultFilename,
    localPath,
    mirroredPath,
    mirrorError,
    meta
  };
}

function stableEquals(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Decrypts and compares an uploaded .ssmbak against current PC database & archives.
 */
function inspectBackupDiff(dataDir, loadDataFn, rawBuffer, password) {
  const { meta, data } = decryptBackupEnvelope(rawBuffer, password);
  const localDb = loadDataFn();
  const localArchives = readAllArchivesMap(dataDir);

  // Also index archived local records by key so already-archived items don't look "missing/new"
  const localAllInvoices = new Map();
  for (const inv of localDb.invoices || []) localAllInvoices.set(inv.invoiceNumber, inv);
  for (const a of Object.values(localArchives)) {
    for (const inv of a.invoices || []) if (!localAllInvoices.has(inv.invoiceNumber)) localAllInvoices.set(inv.invoiceNumber, inv);
  }

  const localAllBatteries = new Map();
  for (const bat of localDb.batterySales || []) localAllBatteries.set(bat.saleId || bat.billNumber, bat);
  for (const a of Object.values(localArchives)) {
    for (const bat of a.batterySales || []) {
      const k = bat.saleId || bat.billNumber;
      if (!localAllBatteries.has(k)) localAllBatteries.set(k, bat);
    }
  }

  const localAllQuotes = new Map();
  for (const q of localDb.quotations || []) localAllQuotes.set(q.quoteNumber, q);
  for (const a of Object.values(localArchives)) {
    for (const q of a.quotations || []) if (!localAllQuotes.has(q.quoteNumber)) localAllQuotes.set(q.quoteNumber, q);
  }

  const localAllJobs = new Map();
  for (const j of localDb.serviceJobCards || []) localAllJobs.set(j.jobNumber, j);
  for (const a of Object.values(localArchives)) {
    for (const j of a.serviceJobCards || []) if (!localAllJobs.has(j.jobNumber)) localAllJobs.set(j.jobNumber, j);
  }

  // Build incoming collections (merging active + archived years inside backup for unified selective diff if needed)
  const diffResult = {
    meta,
    hasCatalog: Boolean(data.products),
    hasSettings: Boolean(data.settings),
    hasArchives: Boolean(data.archives && Object.keys(data.archives).length > 0),
    modules: {}
  };

  // 1. Catalog Parts
  if (data.products) {
    const localProducts = localDb.products || {};
    let newCount = 0;
    let updatedCount = 0;
    let sameCount = 0;
    const samples = [];
    for (const [code, prod] of Object.entries(data.products)) {
      const cur = localProducts[code];
      if (!cur) {
        newCount++;
        if (samples.length < 150) {
          samples.push({ key: code, status: 'NEW', title: code, subtitle: `${prod.brand || ''} • ${prod.description || ''}`, meta: `MRP ₹${prod.mrp || 0}` });
        }
      } else if (
        Number(cur.mrp || 0) !== Number(prod.mrp || 0) ||
        Number(cur.ndp || 0) !== Number(prod.ndp || 0) ||
        String(cur.description || '') !== String(prod.description || '') ||
        String(cur.brand || '') !== String(prod.brand || '') ||
        !stableEquals(cur.pricingOverride || null, prod.pricingOverride || null)
      ) {
        updatedCount++;
        if (samples.length < 150) {
          samples.push({
            key: code,
            status: 'UPDATED',
            title: code,
            subtitle: prod.description || '',
            meta: `MRP ₹${cur.mrp || 0} → ₹${prod.mrp || 0}`
          });
        }
      } else {
        sameCount++;
      }
    }
    diffResult.modules.catalog = {
      label: 'Spare Parts Catalog',
      total: Object.keys(data.products).length,
      newCount,
      updatedCount,
      conflictCount: 0,
      sameCount,
      items: samples
    };
  }

  // 2. Invoices (active + archived from backup)
  const backupInvoices = [
    ...(data.invoices || []),
    ...Object.values(data.archives || {}).flatMap(a => a.invoices || [])
  ];
  if (data.invoices || data.archives) {
    let newCount = 0;
    let updatedCount = 0;
    let conflictCount = 0;
    let sameCount = 0;
    const items = [];
    for (const inv of backupInvoices) {
      const cur = localAllInvoices.get(inv.invoiceNumber);
      if (!cur) {
        newCount++;
        items.push({
          key: inv.invoiceNumber,
          status: 'NEW',
          title: inv.invoiceNumber + (inv.chalanNumber ? ` (Ch: ${inv.chalanNumber})` : ''),
          subtitle: `${inv.customerName || 'Cash'} • ${inv.documentDate || ''}`,
          meta: `₹${Number(inv.grandTotal || 0).toFixed(2)}`
        });
      } else if (stableEquals(cur, inv)) {
        sameCount++;
      } else {
        const diffCustomer = String(cur.customerName || '').trim().toLowerCase() !== String(inv.customerName || '').trim().toLowerCase() &&
          String(cur.createdAt || '') !== String(inv.createdAt || '');
        if (diffCustomer) {
          conflictCount++;
          items.push({
            key: inv.invoiceNumber,
            status: 'CONFLICT',
            title: inv.invoiceNumber,
            subtitle: `Local: ${cur.customerName} (₹${cur.grandTotal}) vs Backup: ${inv.customerName} (₹${inv.grandTotal})`,
            meta: 'Collision'
          });
        } else {
          updatedCount++;
          items.push({
            key: inv.invoiceNumber,
            status: 'UPDATED',
            title: inv.invoiceNumber + (inv.chalanNumber ? ` (Ch: ${inv.chalanNumber})` : ''),
            subtitle: `${inv.customerName || 'Cash'} • ${inv.documentDate || ''}`,
            meta: `₹${Number(cur.grandTotal || 0).toFixed(0)} → ₹${Number(inv.grandTotal || 0).toFixed(0)}`
          });
        }
      }
    }
    diffResult.modules.invoices = {
      label: 'Bills & Estimates',
      total: backupInvoices.length,
      newCount,
      updatedCount,
      conflictCount,
      sameCount,
      items: items.slice(0, 300)
    };
  }

  // 3. Battery Chalans
  const backupBatteries = [
    ...(data.batterySales || []),
    ...Object.values(data.archives || {}).flatMap(a => a.batterySales || [])
  ];
  if (data.batterySales || data.archives) {
    let newCount = 0;
    let updatedCount = 0;
    let conflictCount = 0;
    let sameCount = 0;
    const items = [];
    for (const bat of backupBatteries) {
      const k = bat.saleId || bat.billNumber;
      const cur = localAllBatteries.get(k);
      if (!cur) {
        newCount++;
        items.push({
          key: k,
          status: 'NEW',
          title: `${bat.chalanNumber || bat.billNumber} • ${bat.batteryModel || ''}`,
          subtitle: `${bat.customerName || 'Customer'} • ${bat.saleDate || ''} • S/N: ${bat.serialNumber || '—'}`,
          meta: `₹${Number(bat.paidAmount || 0)}`
        });
      } else if (stableEquals(cur, bat)) {
        sameCount++;
      } else {
        updatedCount++;
        items.push({
          key: k,
          status: 'UPDATED',
          title: `${bat.chalanNumber || bat.billNumber} • ${bat.batteryModel || ''}`,
          subtitle: `${bat.customerName || 'Customer'} • ${bat.saleDate || ''}`,
          meta: 'Modified'
        });
      }
    }
    diffResult.modules.battery = {
      label: 'Battery Chalans & Claims',
      total: backupBatteries.length + (data.exideClaimSheets?.length || 0),
      newCount,
      updatedCount,
      conflictCount,
      sameCount,
      items: items.slice(0, 300)
    };
  }

  // 4. Quotations
  const backupQuotes = [
    ...(data.quotations || []),
    ...Object.values(data.archives || {}).flatMap(a => a.quotations || [])
  ];
  if (data.quotations || data.archives) {
    let newCount = 0;
    let updatedCount = 0;
    let sameCount = 0;
    const items = [];
    for (const q of backupQuotes) {
      const cur = localAllQuotes.get(q.quoteNumber);
      if (!cur) {
        newCount++;
        items.push({ key: q.quoteNumber, status: 'NEW', title: q.quoteNumber, subtitle: `${q.customerName || 'Customer'} • ${q.quoteDate || ''}`, meta: `₹${q.grandTotal || 0}` });
      } else if (stableEquals(cur, q)) {
        sameCount++;
      } else {
        updatedCount++;
        items.push({ key: q.quoteNumber, status: 'UPDATED', title: q.quoteNumber, subtitle: `${q.customerName || 'Customer'} • ${q.quoteDate || ''}`, meta: `₹${q.grandTotal || 0}` });
      }
    }
    diffResult.modules.quotations = {
      label: 'Saved Quotations',
      total: backupQuotes.length,
      newCount,
      updatedCount,
      conflictCount: 0,
      sameCount,
      items: items.slice(0, 200)
    };
  }

  // 5. Workshop Job Cards
  const backupJobs = [
    ...(data.serviceJobCards || []),
    ...Object.values(data.archives || {}).flatMap(a => a.serviceJobCards || [])
  ];
  if (data.serviceJobCards || data.archives) {
    let newCount = 0;
    let updatedCount = 0;
    let sameCount = 0;
    const items = [];
    for (const j of backupJobs) {
      const cur = localAllJobs.get(j.jobNumber);
      if (!cur) {
        newCount++;
        items.push({ key: j.jobNumber, status: 'NEW', title: j.jobNumber, subtitle: `${j.vehicleNumber || ''} • ${j.customerName || ''}`, meta: j.status || '' });
      } else if (stableEquals(cur, j)) {
        sameCount++;
      } else {
        updatedCount++;
        items.push({ key: j.jobNumber, status: 'UPDATED', title: j.jobNumber, subtitle: `${j.vehicleNumber || ''} • ${j.customerName || ''}`, meta: j.status || '' });
      }
    }
    diffResult.modules.workshop = {
      label: 'Workshop Job Cards',
      total: backupJobs.length,
      newCount,
      updatedCount,
      conflictCount: 0,
      sameCount,
      items: items.slice(0, 200)
    };
  }

  if (data.settings) {
    diffResult.modules.settings = {
      label: 'Store, Bank & Pricing Settings',
      total: 1,
      newCount: 0,
      updatedCount: stableEquals({ ...localDb.settings, masterBackupPassword: '', backupMirrorFolder: '' }, data.settings) ? 0 : 1,
      conflictCount: 0,
      sameCount: stableEquals({ ...localDb.settings, masterBackupPassword: '', backupMirrorFolder: '' }, data.settings) ? 1 : 0,
      items: [{
        key: 'settings',
        status: 'UPDATED',
        title: data.settings.storeName || 'Store Settings',
        subtitle: `${data.settings.branchName || ''} • ${Object.keys(data.settings.brandRules || {}).length} brand rules`,
        meta: 'Settings'
      }]
    };
  }

  return diffResult;
}

/**
 * Searches bills, battery chalans, quotations, and workshop jobs directly inside a decrypted .ssmbak file.
 */
function searchInsideEncryptedBackup(rawBuffer, password, { query = '', type = 'ALL', limit = 150 } = {}) {
  const { meta, data } = decryptBackupEnvelope(rawBuffer, password);
  const archivesMap = { ...(data.archives || {}) };
  const results = searchRecordsAcrossSources(archivesMap, data, { query, type, fy: 'ALL', includeActive: true, limit });
  return { meta, results };
}

/**
 * Applies selective or full restore / merge from an .ssmbak envelope onto the local database.
 */
function applyEncryptedBackup(dataDir, loadDataFn, saveDataFn, createBackupFn, savePreviousListsFn, rawBuffer, password, options = {}) {
  const { data } = decryptBackupEnvelope(rawBuffer, password);
  const db = loadDataFn();

  // Safety backup before applying ANY upload/merge
  const safetyBackup = createBackupFn(db, 'before_ssmbak_apply');

  const mode = options.mode || 'MERGE_UPDATED'; // 'APPEND_NEW' | 'MERGE_UPDATED' | 'REPLACE_ALL'
  const sel = options.selectedModules || {};
  const selectedKeys = options.selectedKeys || null; // optional { invoices: string[], battery: string[], quotations: string[], workshop: string[], catalog: string[] }
  const conflictStrategy = options.conflictStrategy || 'KEEP_BOTH_RENUMBER'; // 'KEEP_BOTH_RENUMBER' | 'OVERWRITE'

  const wantMod = (name) => sel[name] !== false && (data[name] !== undefined || (name === 'catalog' && data.products) || (name === 'battery' && data.batterySales) || (name === 'workshop' && data.serviceJobCards));
  const keyAllowed = (mod, key) => {
    if (!selectedKeys || !Array.isArray(selectedKeys[mod]) || selectedKeys[mod].length === 0) return true;
    return selectedKeys[mod].includes(key);
  };

  const stats = { added: 0, updated: 0, renamedConflicts: 0, skipped: 0 };

  if (mode === 'REPLACE_ALL') {
    if (wantMod('catalog') && data.products) {
      db.products = data.products;
      db.customBrands = data.customBrands || [];
      db.partReplacements = data.partReplacements || {};
      db.partHistoryRecords = data.partHistoryRecords || [];
      db.productCategories = data.productCategories || db.productCategories;
      db.history = data.history || [];
      db.metadata = data.metadata || db.metadata;
      stats.added += Object.keys(db.products).length;
    }
    if (wantMod('invoices') && Array.isArray(data.invoices)) {
      db.invoices = data.invoices;
      stats.added += db.invoices.length;
    }
    if (wantMod('battery')) {
      if (Array.isArray(data.batterySales)) {
        db.batterySales = data.batterySales;
        stats.added += db.batterySales.length;
      }
      if (Array.isArray(data.exideClaimSheets)) {
        db.exideClaimSheets = data.exideClaimSheets;
      }
    }
    if (wantMod('quotations') && Array.isArray(data.quotations)) {
      db.quotations = data.quotations;
      stats.added += db.quotations.length;
    }
    if (wantMod('workshop') && Array.isArray(data.serviceJobCards)) {
      db.serviceJobCards = data.serviceJobCards;
      stats.added += db.serviceJobCards.length;
    }
    if (wantMod('settings') && data.settings) {
      // Preserve current machine's local mirror folder & master password unless not set
      db.settings = {
        ...db.settings,
        ...data.settings,
        masterBackupPassword: db.settings?.masterBackupPassword || '',
        backupMirrorFolder: db.settings?.backupMirrorFolder || ''
      };
      stats.updated += 1;
    }
    if (sel.archives !== false && data.archives) {
      for (const [fy, arch] of Object.entries(data.archives)) {
        writeArchiveFile(dataDir, fy, arch);
      }
    }
    if (sel.previousLists && data.previousLists && typeof savePreviousListsFn === 'function') {
      savePreviousListsFn(data.previousLists);
    }

    saveDataFn(db);
    return { success: true, mode, stats, safetyBackupFilename: safetyBackup.filename };
  }

  // MERGE MODES: APPEND_NEW or MERGE_UPDATED
  const allowUpdates = mode === 'MERGE_UPDATED';

  if (wantMod('catalog') && data.products) {
    db.products = db.products || {};
    for (const [code, incoming] of Object.entries(data.products)) {
      if (!keyAllowed('catalog', code)) continue;
      if (!db.products[code]) {
        db.products[code] = incoming;
        stats.added++;
      } else if (allowUpdates && !stableEquals(db.products[code], incoming)) {
        db.products[code] = incoming;
        stats.updated++;
      } else {
        stats.skipped++;
      }
    }
    db.customBrands = Array.from(new Set([...(db.customBrands || []), ...(data.customBrands || [])]));
    db.partReplacements = { ...(db.partReplacements || {}), ...(data.partReplacements || {}) };
  }

  const mergeCollection = (modName, targetArr, incomingArr, getKey, renameKeyFn) => {
    const map = new Map();
    for (const item of targetArr) {
      const k = getKey(item);
      if (k) map.set(k, item);
    }
    for (const incoming of incomingArr || []) {
      const k = getKey(incoming);
      if (!k || !keyAllowed(modName, k)) continue;
      const cur = map.get(k);
      if (!cur) {
        map.set(k, incoming);
        stats.added++;
      } else if (stableEquals(cur, incoming)) {
        stats.skipped++;
      } else if (allowUpdates) {
        const diffCustomer = cur.customerName && incoming.customerName &&
          String(cur.customerName).trim().toLowerCase() !== String(incoming.customerName).trim().toLowerCase() &&
          String(cur.createdAt || '') !== String(incoming.createdAt || '');
        if (diffCustomer && conflictStrategy === 'KEEP_BOTH_RENUMBER' && renameKeyFn) {
          let suffix = 1;
          let newKey = `${k}-IMP`;
          while (map.has(newKey)) {
            suffix++;
            newKey = `${k}-IMP${suffix}`;
          }
          map.set(newKey, renameKeyFn(incoming, newKey));
          stats.renamedConflicts++;
        } else {
          map.set(k, incoming);
          stats.updated++;
        }
      } else {
        stats.skipped++;
      }
    }
    return Array.from(map.values());
  };

  if (wantMod('invoices')) {
    const incomingInvoices = [
      ...(data.invoices || []),
      ...(sel.archives !== false ? Object.values(data.archives || {}).flatMap(a => a.invoices || []) : [])
    ];
    db.invoices = mergeCollection(
      'invoices',
      db.invoices || [],
      incomingInvoices,
      x => x.invoiceNumber,
      (x, newKey) => ({ ...x, invoiceNumber: newKey, importedOriginalNumber: x.invoiceNumber })
    );
  }

  if (wantMod('battery')) {
    const incomingBats = [
      ...(data.batterySales || []),
      ...(sel.archives !== false ? Object.values(data.archives || {}).flatMap(a => a.batterySales || []) : [])
    ];
    db.batterySales = mergeCollection(
      'battery',
      db.batterySales || [],
      incomingBats,
      x => x.saleId || x.billNumber,
      (x, newKey) => ({ ...x, saleId: newKey })
    );
    if (Array.isArray(data.exideClaimSheets)) {
      db.exideClaimSheets = mergeCollection(
        'battery',
        db.exideClaimSheets || [],
        data.exideClaimSheets,
        x => x.sheetId
      );
    }
  }

  if (wantMod('quotations')) {
    const incomingQuotes = [
      ...(data.quotations || []),
      ...(sel.archives !== false ? Object.values(data.archives || {}).flatMap(a => a.quotations || []) : [])
    ];
    db.quotations = mergeCollection(
      'quotations',
      db.quotations || [],
      incomingQuotes,
      x => x.quoteNumber,
      (x, newKey) => ({ ...x, quoteNumber: newKey })
    );
  }

  if (wantMod('workshop')) {
    const incomingJobs = [
      ...(data.serviceJobCards || []),
      ...(sel.archives !== false ? Object.values(data.archives || {}).flatMap(a => a.serviceJobCards || []) : [])
    ];
    db.serviceJobCards = mergeCollection(
      'workshop',
      db.serviceJobCards || [],
      incomingJobs,
      x => x.jobNumber,
      (x, newKey) => ({ ...x, jobNumber: newKey })
    );
  }

  if (wantMod('settings') && allowUpdates && data.settings) {
    db.settings = {
      ...db.settings,
      ...data.settings,
      masterBackupPassword: db.settings?.masterBackupPassword || '',
      backupMirrorFolder: db.settings?.backupMirrorFolder || ''
    };
    stats.updated++;
  }

  saveDataFn(db);
  return { success: true, mode, stats, safetyBackupFilename: safetyBackup.filename };
}

module.exports = {
  atomicWriteFileSync,
  getFinancialYear,
  getCurrentFinancialYear,
  getArchiveStatus,
  archiveFinancialYears,
  readAllArchivesMap,
  searchRecordsAcrossSources,
  encryptBackupEnvelope,
  decryptBackupEnvelope,
  detectOneDrivePath,
  resolveEffectiveMirrorFolder,
  getBackupTargetsStatus,
  buildPortableBackup,
  runAutoMirrorBackup,
  inspectBackupDiff,
  searchInsideEncryptedBackup,
  applyEncryptedBackup
};
