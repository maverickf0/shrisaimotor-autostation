/**
 * Full Owner + Frontdesk Daily Operations Simulation Suite
 * Runs 100% against an ISOLATED temporary clone of data/price_master_db.json
 * via AUTOSTATION_DATA_DIR — NEVER modifies real shop data.
 *
 * Run: node scripts/shop_full_simulation.cjs
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const assert = require('assert');

// 1. Create isolated sandbox copy BEFORE requiring dataStore / server
const REAL_DATA_DIR = path.join(__dirname, '..', 'data');
const REAL_DB = path.join(REAL_DATA_DIR, 'price_master_db.json');
const TEMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ssm_qa_sim_'));
fs.mkdirSync(path.join(TEMP_DIR, 'backups'), { recursive: true });
if (fs.existsSync(REAL_DB)) {
  fs.copyFileSync(REAL_DB, path.join(TEMP_DIR, 'price_master_db.json'));
}
process.env.AUTOSTATION_DATA_DIR = TEMP_DIR;

const dataStore = require('../electron/dataStore.cjs');
const pdfEngine = require('../electron/pdfEngine.cjs');
const geminiScanner = require('../electron/geminiScanner.cjs');
const { startServer } = require('../electron/server.cjs');

const PORT = 4399;
const BKT_PDF = 'C:/Users/MANAV/OneDrive/Desktop/BKT TRACTOR (1) DEALER UPDATED - 01.10.2026.pdf';

const results = [];
let srv = null;

function record(group, name, status, detail = '') {
  results.push({ group, name, status, detail });
  const icon = status === 'PASS' ? '✓' : status === 'BUG' ? '🐞' : '✗';
  console.log(`  ${icon} [${status}] ${name}${detail ? ` — ${detail}` : ''}`);
}

async function test(group, name, fn) {
  try {
    const detail = await fn();
    record(group, name, 'PASS', typeof detail === 'string' ? detail : '');
  } catch (err) {
    const status = err && err.isBug ? 'BUG' : 'FAIL';
    record(group, name, status, err.message);
  }
}

function api(method, urlPath, body = null) {
  return new Promise((resolve, reject) => {
    const payload = body !== null ? JSON.stringify(body) : null;
    const req = http.request({
      hostname: '127.0.0.1',
      port: PORT,
      path: urlPath,
      method,
      headers: payload
        ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
        : {}
    }, res => {
      let raw = '';
      res.on('data', c => raw += c);
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(raw); } catch {}
        resolve({ status: res.statusCode, text: raw, json });
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function loadFrontendPricing() {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'utils', 'pricing.js'), 'utf8');
  const tmpMjs = path.join(TEMP_DIR, 'pricing_esm.mjs');
  fs.writeFileSync(tmpMjs, src, 'utf8');
  return import('file:///' + tmpMjs.replace(/\\/g, '/'));
}

function bug(msg) {
  const e = new Error(msg);
  e.isBug = true;
  return e;
}

(async () => {
  console.log('===================================================================');
  console.log(' SHRISAIMOTOR FULL OWNER + FRONTDESK SIMULATION (ISOLATED TEMP DB) ');
  console.log('===================================================================');
  console.log(`Isolated DB dir: ${TEMP_DIR}\n`);

  const fePricing = await loadFrontendPricing();
  srv = await startServer(PORT);

  try {
    // -----------------------------------------------------------------------
    // GROUP 1: FRONTEND vs BACKEND PRICING ENGINE PARITY (ALL MODES)
    // -----------------------------------------------------------------------
    console.log('--- GROUP 1: Pricing Engine Parity (FE vs BE) ---');

    const cases = [
      { label: 'TIP_MARKUP (Cost excl GST +15%)', item: { ndp: 1000, mrp: 0, gst: '18%', ndpIncludesGst: false }, ov: { mode: 'TIP_MARKUP', value: 15 }, expSell: 1357, expMsp: 1180 },
      { label: 'NDP_INCL_GST (Cost incl GST +12%)', item: { ndp: 1000, mrp: 1500, gst: '18%', ndpIncludesGst: true }, ov: { mode: 'NDP_INCL_GST', value: 12 }, expSell: 1120, expMsp: 1000 },
      { label: 'FIXED_PROFIT (Cost +₹500)', item: { ndp: 7711, mrp: 8251, gst: '28%', ndpIncludesGst: true }, ov: { mode: 'FIXED_PROFIT', value: 500 }, expSell: 8211, expMsp: 7711 },
      { label: 'MRP_MARKUP (MRP +5%)', item: { ndp: 800, mrp: 1000, gst: '18%', ndpIncludesGst: false }, ov: { mode: 'MRP_MARKUP', value: 5 }, expSell: 1050, expMsp: 944 },
      { label: 'MRP_MARKUP_RS (Tyre MRP +₹500)', item: { ndp: 7711, mrp: 8251, gst: '28%', ndpIncludesGst: true }, ov: { mode: 'MRP_MARKUP_RS', value: 500 }, expSell: 8751, expMsp: 7711 },
      { label: 'FIXED_PRICE (Small Pin ₹20, NO NDP, NO MRP)', item: { ndp: 0, mrp: 0, gst: '18%', ndpIncludesGst: false }, ov: { mode: 'FIXED_PRICE', value: 20 }, expSell: 20, expMsp: 0 },
      { label: 'MRP_MARKUP_RS zero-MRP fallback', item: { ndp: 1000, mrp: 0, gst: '18%', ndpIncludesGst: false }, ov: { mode: 'MRP_MARKUP_RS', value: 500 }, expSell: 1680, expMsp: 1180 },
      { label: 'Legacy MRP_DISCOUNT normalizes safely', item: { ndp: 800, mrp: 1000, gst: '18%', ndpIncludesGst: false }, ov: { mode: 'MRP_DISCOUNT', value: 5 }, expSell: 1050, expMsp: 944 }
    ];

    for (const c of cases) {
      await test('Pricing', c.label, () => {
        const settings = { calculationMode: 'TIP_MARKUP', defaultProfitPercent: 15, rounding: 'none' };
        const fe = fePricing.calculateItemPricingClient(c.item, settings, c.ov);
        const be = dataStore.calculateItemPricing({ ...c.item, pricingOverride: c.ov }, settings);
        assert.strictEqual(fe.finalPriceWithTax, c.expSell, `FE sell=${fe.finalPriceWithTax} expected=${c.expSell}`);
        assert.strictEqual(be.finalPriceWithTax, c.expSell, `BE sell=${be.finalPriceWithTax} expected=${c.expSell}`);
        assert.strictEqual(fe.tip, c.expMsp, `FE msp=${fe.tip} expected=${c.expMsp}`);
        assert.strictEqual(be.tip, c.expMsp, `BE msp=${be.tip} expected=${c.expMsp}`);
        if (fe.profitAmount !== be.profitAmount) {
          throw bug(`FE/BE profitAmount mismatch! FE=${fe.profitAmount} BE=${be.profitAmount} (when ndp=${c.item.ndp})`);
        }
      });
    }

    await test('Pricing', 'Auto-Key deduplicates BKT "12PR 12PR" typo', () => {
      const k1 = fePricing.buildNormalizedAutoKey('BKT', '12.4-36 12PR 12PR TR135 E TT');
      const k2 = fePricing.buildNormalizedAutoKey('BKT', '12.4-36 12 PR TR 135 E TT');
      assert.strictEqual(k1, k2);
      assert.strictEqual(k1, 'BKT-12.4-36-12PR-TR135-ETT');
      return k1;
    });

    await test('Pricing', 'GST 28% -> 18% on Cost (excl GST) updates MSP accurately', () => {
      const oldCalc = dataStore.calculateItemPricing({ ndp: 1000, mrp: 0, gst: '28%', ndpIncludesGst: false, pricingOverride: { mode: 'FIXED_PRICE', value: 1400 } }, { rounding: 'none' });
      const newCalc = dataStore.calculateItemPricing({ ndp: 1000, mrp: 0, gst: '18%', ndpIncludesGst: false, pricingOverride: { mode: 'FIXED_PRICE', value: 1400 } }, { rounding: 'none' });
      assert.strictEqual(oldCalc.msp, 1280);
      assert.strictEqual(newCalc.msp, 1180);
      assert.strictEqual(newCalc.profitAmount - oldCalc.profitAmount, 100);
      return `MSP 1280 -> 1180, Profit 120 -> 220`;
    });

    // -----------------------------------------------------------------------
    // GROUP 2: OWNER — BKT PDF PARSE, UPLOAD TEMPLATES, MASTER/REGULAR SPLIT
    // -----------------------------------------------------------------------
    console.log('\n--- GROUP 2: Owner — BKT PDF Upload, Templates & Master/Regular Split ---');

    let bktParsed = null;
    await test('Owner/PDF', 'Parse real BKT Tractor PDF (50 rows, Landing ₹7,711, NO TRACTOR REAR desc)', async () => {
      if (!fs.existsSync(BKT_PDF)) return 'SKIP (BKT PDF not present)';
      bktParsed = await pdfEngine.parseSupplierPDF(BKT_PDF);
      assert.strictEqual(bktParsed.items.length, 50, `Expected 50 items, got ${bktParsed.items.length}`);
      assert.strictEqual(bktParsed.items[0].ndp, 7711, `Expected Dealer Landing 7711, got ${bktParsed.items[0].ndp}`);
      assert.strictEqual(bktParsed.items[0].mrp, 8251, `Expected RCP 8251, got ${bktParsed.items[0].mrp}`);
      assert.ok(!String(bktParsed.items[0].description).includes('TRACTOR REAR'), `Bad description: ${bktParsed.items[0].description}`);
      return `50 rows, row0="${bktParsed.items[0].partCode}" ndp=7711 mrp=8251`;
    });

    let tplId = null;
    await test('Owner/Templates', 'CRUD Brand Upload Template (POST -> GET -> UPDATE -> DELETE)', async () => {
      const c = await api('POST', '/api/upload-templates', {
        name: 'BKT Sim Template',
        headerSignature: 'item size|dealer billing price|incentive tod ppd|dealer landing price|rcp rate',
        brand: 'BKT',
        uploadBrand: 'CUSTOM',
        customUploadBrand: 'BKT',
        columnMap: { partCode: 0, description: 0, ndp: 3, mrp: 4, gst: -1 },
        gstMode: 'FIXED:18%',
        ndpAlreadyInclGst: true
      });
      assert.strictEqual(c.status, 200);
      tplId = c.json.template.id;
      const u = await api('POST', '/api/upload-templates', { id: tplId, name: 'BKT Sim Template', gstMode: 'FIXED:28%', ndpAlreadyInclGst: true });
      assert.strictEqual(u.json.template.gstMode, 'FIXED:28%');
      const d = await api('DELETE', `/api/upload-templates?id=${encodeURIComponent(tplId)}`);
      assert.strictEqual(d.status, 200);
      return 'CRUD clean';
    });

    await test('Owner/Ingest', 'Ingest BKT list into Master Catalog -> Master-Only has MSP only (no selling price)', async () => {
      if (!bktParsed) return 'SKIP';
      const payload = {
        ...bktParsed,
        items: bktParsed.items.slice(0, 5).map(it => ({ ...it, gst: '18%', ndpIncludesGst: true })),
        metadata: { ...bktParsed.metadata, filename: 'BKT_SIM.pdf' }
      };
      const res = await api('POST', '/api/ingest-pdf', { parsedResult: payload, targetBrand: 'BKT', options: { ndpAlreadyInclGst: true } });
      assert.strictEqual(res.status, 200);
      const dbData = (await api('GET', '/api/data')).json.data;
      const sampleKey = '8.3-20 4 PR FARM 2000';
      const item = dbData.products[sampleKey];
      assert.ok(item, `Expected BKT item "${sampleKey}" in products`);
      assert.strictEqual(item.isRegularlySold, false, 'New uploaded item must start in Master (not Regular)');
      assert.strictEqual(item.msp, 7711, `Expected MSP 7711, got ${item.msp}`);
      assert.strictEqual(item.finalPriceWithTax, null, `Master-Only must have null selling price, got ${item.finalPriceWithTax}`);
      return `Master-Only verified: msp=${item.msp}, finalPrice=${item.finalPriceWithTax}`;
    });

    await test('Owner/MoveToRegular', 'Move BKT tyre from Master -> Regular with MRP + ₹500 rule', async () => {
      const code = '8.3-20 4 PR FARM 2000';
      const r = await api('POST', '/api/apply-bracket-to-regular', {
        partCodes: [code],
        brand: 'BKT',
        override: { mode: 'MRP_MARKUP_RS', value: 500 },
        saveBrandRule: true
      });
      assert.strictEqual(r.status, 200);
      const dbData = (await api('GET', '/api/data')).json.data;
      const item = dbData.products[code];
      assert.strictEqual(item.isRegularlySold, true);
      assert.strictEqual(item.finalPriceWithTax, 8751, `Expected 8251+500=8751, got ${item.finalPriceWithTax}`);
      return `Sell=₹${item.finalPriceWithTax} (MRP 8251 + ₹500)`;
    });

    await test('Owner/CompareGST', 'Compare list detects GST 28% -> 18% AND Fixed-Price margin drop', async () => {
      const existing = {
        'CMP-1': {
          partCode: 'CMP-1', description: 'Battery X', brand: 'Exide',
          ndp: 1000, mrp: 1500, gst: '28%', ndpIncludesGst: false,
          msp: 1280, tip: 1280, finalPriceWithTax: 1400, isRegularlySold: true,
          pricingOverride: { mode: 'FIXED_PRICE', value: 1400 }
        }
      };
      const cmp = dataStore.comparePriceLists(
        [{ partCode: 'CMP-1', description: 'Battery X', brand: 'Exide', ndp: 1150, mrp: 1500, gst: '18%', ndpIncludesGst: false }],
        existing, 'Exide', { syncFields: { ndp: true, mrp: true, gst: true } }
      );
      assert.strictEqual(cmp.totalGstChangedCount, 1);
      assert.strictEqual(cmp.gstChangedProducts[0].newMsp, 1357);
      assert.strictEqual(cmp.gstChangedProducts[0].marginDropped, true);
      return `GST 28%->18%, MSP 1280->1357, Profit 120->43 (flagged)`;
    });

    // -----------------------------------------------------------------------
    // GROUP 3: OWNER — MANUAL PRODUCT CREATION (ALL 3 TEMPLATES) & EDITS
    // -----------------------------------------------------------------------
    console.log('\n--- GROUP 3: Owner — Products (Pin, Battery, Tyre), Edits, Supersession ---');

    await test('Product', 'Add Small Pin (No Template, Fixed ₹20, NO NDP & NO MRP)', async () => {
      const r = await api('POST', '/api/add-product', {
        partCode: 'SIM-PIN-20',
        description: 'Small Cotter Pin',
        brand: 'Bajaj',
        gst: '18%',
        ndp: 0,
        mrp: 0,
        pricingOverride: { mode: 'FIXED_PRICE', value: 20 },
        isRegularlySold: true
      });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.item.finalPriceWithTax, 20);
      assert.strictEqual(r.json.item.ndp, 0);
      assert.strictEqual(r.json.item.mrp, 20); // Regular items auto-derive MRP when omitted
      assert.strictEqual(r.json.item.profitAmount, null); // No cost -> null profit (matches FE!)
      return 'Sell=₹20, auto-MRP=₹20, profit=null (no fake 100% profit)';
    });

    await test('Product', 'Add Battery Template (24F + 24P, GST 28%, HSN 85071000)', async () => {
      const r = await api('POST', '/api/add-product', {
        partCode: 'SIM-BAT-01',
        description: 'Exide Sim Battery',
        brand: 'Exide',
        category: 'Batteries',
        hsn: '85071000',
        gst: '28%',
        ndp: 5000,
        mrp: 7500,
        warranty: '24F + 24P',
        pricingOverride: { mode: 'TIP_MARKUP', value: 10 },
        isRegularlySold: true
      });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.item.msp, 6400);
      assert.strictEqual(r.json.item.finalPriceWithTax, 7040);
      return 'MSP=₹6400, Sell=₹7040, Warranty=24F + 24P';
    });

    await test('Product', 'Add Tyre Template (GST Incl, MRP + ₹500)', async () => {
      const r = await api('POST', '/api/add-product', {
        partCode: 'SIM-TYRE-01',
        description: '12.4-28 12PR TEST',
        brand: 'BKT',
        category: 'Tyres & Tubes',
        hsn: '40117000',
        gst: '18%',
        ndp: 17151,
        mrp: 18352,
        ndpIncludesGst: true,
        pricingOverride: { mode: 'MRP_MARKUP_RS', value: 500 },
        isRegularlySold: true
      });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.item.msp, 17151);
      assert.strictEqual(r.json.item.finalPriceWithTax, 18852);
      return 'MSP=₹17151, Sell=₹18852';
    });

    await test('Product', 'Rename SKU with Old SKU supersession tracking', async () => {
      const r = await api('POST', '/api/update-item-details', {
        partCode: 'SIM-PIN-20',
        updates: { newPartCode: 'SIM-PIN-20-NEW', previousPartCodes: ['SIM-PIN-20'], description: 'Small Pin Updated' }
      });
      assert.strictEqual(r.status, 200);
      const dbData = (await api('GET', '/api/data')).json.data;
      assert.ok(dbData.products['SIM-PIN-20-NEW'], 'New SKU must exist');
      assert.ok(!dbData.products['SIM-PIN-20'], 'Old SKU key should be moved');
      return 'Supersession SIM-PIN-20 -> SIM-PIN-20-NEW ok';
    });

    await test('Product', 'Bulk Update GST & Fixed Profit on multiple parts', async () => {
      const r = await api('POST', '/api/bulk-update-items', {
        partCodes: ['SIM-BAT-01', 'SIM-TYRE-01'],
        updates: { location: 'RACK-QA1', override: { mode: 'FIXED_PROFIT', value: 300 } }
      });
      assert.strictEqual(r.status, 200);
      const dbData = (await api('GET', '/api/data')).json.data;
      assert.strictEqual(dbData.products['SIM-BAT-01'].finalPriceWithTax, 6700);
      assert.strictEqual(dbData.products['SIM-TYRE-01'].finalPriceWithTax, 17451);
      return 'Both updated cleanly to MSP + ₹300';
    });

    // -----------------------------------------------------------------------
    // GROUP 4: FRONTDESK — BILLING, ESTIMATES, QUOTES, MASTER-ONLY MSP GUARD
    // -----------------------------------------------------------------------
    console.log('\n--- GROUP 4: Frontdesk — Billing, Estimates, Quotes & MSP Guard ---');

    let estNum = null;
    let invNum = null;
    await test('Frontdesk/Bill', 'Create Walk-in Tax Bill (Regular item + Labour line)', async () => {
      const r = await api('POST', '/api/invoices', {
        docType: 'BILL',
        customerName: 'Walk-in Customer',
        paymentMode: 'CASH',
        paymentStatus: 'PAID',
        items: [
          { partCode: 'SIM-PIN-20-NEW', description: 'Small Pin', qty: 2, rate: 20, gst: '18%', total: 40 },
          { partCode: 'LABOUR', description: 'Fitting Charge', qty: 1, rate: 150, gst: '0%', total: 150 }
        ]
      });
      assert.strictEqual(r.status, 200);
      invNum = r.json.invoice.invoiceNumber;
      assert.strictEqual(r.json.invoice.grandTotal, 190);
      return `${invNum} total=₹190`;
    });

    await test('Frontdesk/Bill', 'Create Bill with Master-Only item -> flags hasMasterOnlyItems', async () => {
      const r = await api('POST', '/api/invoices', {
        docType: 'BILL',
        customerName: 'Test Farmer',
        paymentMode: 'UPI',
        items: [
          { partCode: '8.3-20 6PR FARM 2000', description: '8.3-20 6PR FARM 2000', qty: 1, rate: 8500, gst: '18%', total: 8500 }
        ]
      });
      assert.strictEqual(r.status, 200);
      if (!r.json.invoice.hasMasterOnlyItems) {
        throw bug('Master-Only item in bill was NOT flagged with hasMasterOnlyItems=true');
      }
      return `Flagged masterOnlyPartCodes=${JSON.stringify(r.json.invoice.masterOnlyPartCodes)}`;
    });

    await test('Frontdesk/MSP', 'Does backend block below-MSP sale of Master-Only item?', async () => {
      const r = await api('POST', '/api/invoices', {
        docType: 'BILL',
        customerName: 'Low Price Test',
        paymentMode: 'CASH',
        items: [
          { partCode: '8.3-20 6PR FARM 2000', description: '8.3-20 6PR FARM 2000', qty: 1, rate: 100, gst: '18%', total: 100 }
        ]
      });
      // Real MSP is 7947; selling at ₹100 should be blocked or rejected
      if (r.status === 200 && r.json && r.json.success) {
        throw bug('Backend POST /api/invoices allows saving a Master-Only item BELOW MSP (₹100 vs MSP ₹7,947) — only frontend blocks it!');
      }
      return `Blocked with HTTP ${r.status}`;
    });

    await test('Frontdesk/Estimate', 'Create Estimate -> Convert to Tax Bill', async () => {
      const e = await api('POST', '/api/invoices', {
        docType: 'ESTIMATE',
        customerName: 'Ramesh Test',
        items: [{ partCode: 'SIM-BAT-01', description: 'Battery', qty: 1, rate: 7000, gst: '28%', total: 7000 }]
      });
      assert.strictEqual(e.status, 200);
      estNum = e.json.invoice.invoiceNumber;
      const conv = await api('POST', '/api/convert-estimate', { invoiceNumber: estNum });
      assert.strictEqual(conv.status, 200);
      assert.strictEqual(conv.json.invoice.docType, 'BILL');
      return `${estNum} -> ${conv.json.invoice.invoiceNumber}`;
    });

    await test('Frontdesk/Quotes', 'Save -> List -> Delete Quotation', async () => {
      const s = await api('POST', '/api/quotations', {
        customerName: 'Quote Client',
        items: [{ partCode: 'SIM-PIN-20-NEW', description: 'Pin', qty: 5, rate: 20, gst: '18%' }],
        grandTotal: 100
      });
      assert.strictEqual(s.status, 200);
      const qNum = s.json.quotation?.quoteNumber || s.json.quoteNumber;
      const list = await api('GET', '/api/quotations');
      assert.ok((list.json.quotations || []).length > 0);
      if (qNum) await api('DELETE', '/api/quotations', { quoteNumber: qNum });
      return `Saved & cleaned ${qNum}`;
    });

    // -----------------------------------------------------------------------
    // GROUP 5: FRONTDESK — BATTERY CHALAN, CLAIMS & CONVERT TO BILL
    // -----------------------------------------------------------------------
    console.log('\n--- GROUP 5: Frontdesk — Battery Chalan, Multi-Unit, Claims & Conversion ---');

    let simSaleId = null;
    await test('Battery', 'Create Multi-Battery Chalan (2 units, 24F + 24P)', async () => {
      const r = await api('POST', '/api/battery-sales', {
        billNumber: 'SIM-E-99',
        chalanNumber: 'SIM-CH-99',
        saleDate: '01/06/2026',
        customerName: 'Kisan Sim',
        customerPhone: '9876543210',
        batteryFitment: 'Tractor',
        batteries: [
          { batteryModel: 'EPIQ35L', brand: 'Exide', serialNumber: 'SIMSN001', warranty: '24F + 24P', paidAmount: 7500, mrp: 8500 },
          { batteryModel: 'EPIQ35L', brand: 'Exide', serialNumber: 'SIMSN002', warranty: '24F + 24P', paidAmount: 7500, mrp: 8500 }
        ],
        otherItems: [{ name: 'Battery Clamp', qty: 2, rate: 100, amount: 200 }]
      });
      assert.strictEqual(r.status, 200);
      simSaleId = r.json.sale?.saleId || r.json.batterySale?.saleId;
      assert.ok(simSaleId, 'Expected saleId returned');
      return `Created ${simSaleId} with 2 units`;
    });

    await test('Battery', 'Convert Battery Chalan -> Tax Bill', async () => {
      assert.ok(simSaleId, 'No simSaleId from previous test');
      const r = await api('POST', '/api/convert-chalan', { saleId: simSaleId });
      assert.strictEqual(r.status, 200);
      assert.ok(r.json.invoice?.invoiceNumber, 'Expected invoiceNumber from chalan conversion');
      return `${simSaleId} -> ${r.json.invoice.invoiceNumber} (₹${r.json.invoice.grandTotal})`;
    });

    // -----------------------------------------------------------------------
    // GROUP 6: PHOTO SCANNER — 3-LAYER AUTO-MAP & HINDI ALIAS MEMORY
    // -----------------------------------------------------------------------
    console.log('\n--- GROUP 6: Photo Scanner Auto-Map & Hindi Alias Memory ---');

    await test('Scanner', 'Generic Hindi "बैटरी (Exide)" does NOT falsely guess a random SKU', () => {
      const fakeProducts = {
        EPIQ35L: { partCode: 'EPIQ35L', description: 'Exide EPIQ 35L', brand: 'Exide', gst: '28%', isRegularlySold: true, finalPriceWithTax: 7626.25, msp: 6000 },
        EPIQ40LBH: { partCode: 'EPIQ40LBH', description: 'Exide EPIQ 40LBH', brand: 'Exide', gst: '28%', isRegularlySold: true, finalPriceWithTax: 8655, msp: 7000 }
      };
      const [row] = geminiScanner.matchExtractedItemsToCatalog(
        [{ partCode: '', description: 'बैटरी (Exide)', englishName: 'Battery Exide', brand: 'Exide', qty: 1, rate: null }],
        fakeProducts,
        {}
      );
      assert.strictEqual(row.matchType, 'CUSTOM', `Must not blind-guess generic line, got ${row.matchType}`);
      assert.ok(row.suggestedMatches.length >= 1, 'Expected suggestions');
      return `CUSTOM + ${row.suggestedMatches.length} suggestions`;
    });

    await test('Scanner', 'Saved Hindi alias auto-maps AND auto-fills blank catalog price', () => {
      const fakeProducts = {
        EPIQ35L: { partCode: 'EPIQ35L', description: 'Exide EPIQ 35L', brand: 'Exide', gst: '28%', isRegularlySold: true, finalPriceWithTax: 7626.25, msp: 6000 }
      };
      const mockDb = { products: fakeProducts, productAliases: {} };
      geminiScanner.saveProductAlias(mockDb, { alias: 'बैटरी (Exide)', partCode: 'EPIQ35L' });
      const [row] = geminiScanner.matchExtractedItemsToCatalog(
        [{ partCode: '', description: 'बैटरी (Exide)', qty: 2, rate: null }],
        fakeProducts,
        mockDb.productAliases
      );
      assert.strictEqual(row.matchSource, 'ALIAS');
      assert.strictEqual(row.partCode, 'EPIQ35L');
      assert.strictEqual(row.rate, 7626.25);
      assert.strictEqual(row.rateSource, 'CATALOG');
      return `Auto-mapped EPIQ35L @ ₹${row.rate}`;
    });

    // -----------------------------------------------------------------------
    // GROUP 7: SECURITY, AUTH & TABLET LAN ENDPOINTS
    // -----------------------------------------------------------------------
    console.log('\n--- GROUP 7: Security, Auth & Tablet LAN Endpoints ---');

    await test('Security', 'Verify settings.gemini.apiKey is NOT leaked in /api/data', async () => {
      const db = dataStore.loadData();
      if (!db.settings) db.settings = {};
      if (!db.settings.gemini) db.settings.gemini = {};
      db.settings.gemini.apiKey = 'AIzaSECRET_TEST_CANARY_KEY_999';
      dataStore.saveData(db);

      const r = await api('GET', '/api/data');
      if (r.text.includes('AIzaSECRET_TEST_CANARY_KEY_999')) {
        throw bug('SECURITY LEAK: Raw settings.gemini.apiKey is returned in GET /api/data response!');
      }
      return 'Not leaked in /api/data';
    });

    await test('Security', 'Verify settings.gemini.apiKey is NOT leaked in POST /api/battery-sales', async () => {
      const r = await api('POST', '/api/battery-sales', {
        saleDate: '02/06/2026', customerName: 'Sec Check',
        batteries: [{ batteryModel: 'X', serialNumber: 'SEC1', warranty: '12F + 12P', paidAmount: 1000 }]
      });
      if (r.text.includes('AIzaSECRET_TEST_CANARY_KEY_999')) {
        throw bug('SECURITY LEAK: Raw settings.gemini.apiKey is returned in POST /api/battery-sales response!');
      }
      return 'Not leaked in /api/battery-sales';
    });

    await test('Security', 'Verify settings.gemini.apiKey is NOT leaked in GET /api/gemini/status', async () => {
      const r = await api('GET', '/api/gemini/status');
      if (r.text.includes('AIzaSECRET_TEST_CANARY_KEY_999')) {
        throw bug('SECURITY LEAK: Raw settings.gemini.apiKey is returned in GET /api/gemini/status response!');
      }
      return 'Masked properly in /api/gemini/status';
    });

    await test('Tablet/LAN', 'Verify /api/network-info, /manifest-tab.json & /tab', async () => {
      const net = await api('GET', '/api/network-info');
      const man = await api('GET', '/manifest-tab.json');
      const tab = await api('GET', '/tab');
      assert.strictEqual(net.status, 200);
      assert.strictEqual(man.status, 200);
      assert.strictEqual(tab.status, 200);
      return `LAN URLs=${JSON.stringify(net.json.urls)}`;
    });

    // -----------------------------------------------------------------------
    // GROUP 8: REGRESSION TESTS FOR ALL P0 / P1 QA FIXES
    // -----------------------------------------------------------------------
    console.log('\n--- GROUP 8: Regression Tests (Backups, Auth, Overrides, Duplicates, Warranty) ---');

    await test('Regression/Backup', 'POST /api/backup saves real DB JSON (NOT "manual_backup")', async () => {
      const r = await api('POST', '/api/backup');
      assert.strictEqual(r.status, 200);
      const bkPath = path.join(TEMP_DIR, 'backups', r.json.filename);
      const parsed = JSON.parse(fs.readFileSync(bkPath, 'utf8'));
      assert.strictEqual(typeof parsed, 'object');
      assert.ok(parsed.products && Object.keys(parsed.products).length > 0, 'Backup missing products');
      return `${r.json.filename} (${fs.statSync(bkPath).size} bytes)`;
    });

    await test('Regression/Auth', 'POST /api/auth-pin rejects omitting currentOwnerPin (403)', async () => {
      const r = await api('POST', '/api/auth-pin', { newOwnerPin: '9999' });
      assert.strictEqual(r.status, 403);
      return 'Blocked with HTTP 403';
    });

    await test('Regression/Auth', 'POST /api/settings strips ownerPin & gemini secrets', async () => {
      const r = await api('POST', '/api/settings', { ownerPin: '9999', rounding: 'round_1' });
      assert.strictEqual(r.status, 200);
      const after = dataStore.loadData();
      assert.notStrictEqual(after.settings.ownerPin, '9999', 'ownerPin must not be overwritten via /api/settings');
      assert.strictEqual(after.settings.rounding, 'round_1', 'round_1 must persist across loadData()');
      dataStore.recalculateAll({ rounding: 'none' });
      return 'PIN protected & round_1 persisted';
    });

    await test('Regression/Security', 'POST /api/restore blocks path traversal', async () => {
      const r = await api('POST', '/api/restore', { filename: '../price_master_db.json' });
      assert.ok(r.status >= 400 || !r.json.success);
      return `Blocked (HTTP ${r.status})`;
    });

    await test('Regression/Security', 'GET /api/data does NOT leak ownerPin/workerPin/backupPassword', async () => {
      const db = dataStore.loadData();
      db.settings.ownerPin = 'SECRET_OWNER_999';
      db.settings.workerPin = 'SECRET_WORKER_888';
      db.settings.masterBackupPassword = 'SECRET_VAULT_777';
      dataStore.saveData(db);
      const r = await api('GET', '/api/data');
      assert.ok(!r.text.includes('SECRET_OWNER_999'));
      assert.ok(!r.text.includes('SECRET_WORKER_888'));
      assert.ok(!r.text.includes('SECRET_VAULT_777'));
      assert.strictEqual(r.json.data.settings.hasOwnerPin, true);
      assert.strictEqual(r.json.data.settings.hasWorkerPin, true);
      return 'All secrets redacted, boolean flags intact';
    });

    await test('Regression/MasterSplit', 'recalculateAll & toggleRegularlySold keep Master-Only selling price null', async () => {
      await api('POST', '/api/add-product', {
        partCode: 'SIM-MASTER-ONLY', description: 'Master Only Item', brand: 'BKT',
        ndp: 1000, mrp: 0, gst: '18%', isRegularlySold: false
      });
      await api('POST', '/api/settings', { defaultProfitPercent: 20 });
      let m = dataStore.loadData().products['SIM-MASTER-ONLY'];
      assert.strictEqual(m.finalPriceWithTax, null, 'Master-Only must stay null after recalculateAll');
      assert.strictEqual(m.msp, 1180);
      await api('POST', '/api/toggle-regular', { partCode: 'SIM-MASTER-ONLY', isRegularlySold: true });
      m = dataStore.loadData().products['SIM-MASTER-ONLY'];
      assert.ok(m.finalPriceWithTax > 0, 'Promoted item must recalculate selling price');
      await api('POST', '/api/toggle-regular', { partCode: 'SIM-MASTER-ONLY', isRegularlySold: false });
      m = dataStore.loadData().products['SIM-MASTER-ONLY'];
      assert.strictEqual(m.finalPriceWithTax, null, 'Demoted item must clear selling price');
      return 'Master-Only MSP split strictly enforced';
    });

    await test('Regression/Override', 'applyBracketToRegular preserves custom MRP_MARKUP_RS on sibling items', async () => {
      // SIM-TYRE-01 was set to FIXED_PROFIT ₹300; set custom MRP_MARKUP_RS ₹500 on it
      await api('POST', '/api/override-item', { partCode: 'SIM-TYRE-01', override: { mode: 'MRP_MARKUP_RS', value: 500 } });
      await api('POST', '/api/apply-bracket-to-regular', {
        partCodes: ['SIM-MASTER-ONLY'], brand: 'BKT', override: { mode: 'TIP_MARKUP', value: 15 }, saveBrandRule: true
      });
      const tyre = dataStore.loadData().products['SIM-TYRE-01'];
      assert.strictEqual(tyre.pricingOverride?.mode, 'MRP_MARKUP_RS');
      assert.strictEqual(tyre.pricingOverride?.value, 500);
      assert.strictEqual(tyre.finalPriceWithTax, 18852);
      return 'Sibling BKT tyre MRP + ₹500 untouched';
    });

    await test('Regression/Billing', 'Reject negative qty/rate & duplicate Estimate/Chalan conversion', async () => {
      const neg = await api('POST', '/api/invoices', {
        docType: 'BILL', items: [{ partCode: 'LABOUR', qty: -2, rate: 100, gst: '0%' }]
      });
      assert.strictEqual(neg.status, 400);
      const dupEst = await api('POST', '/api/convert-estimate', { invoiceNumber: estNum });
      assert.strictEqual(dupEst.status, 409);
      const dupCh = await api('POST', '/api/convert-chalan', { saleId: simSaleId });
      assert.strictEqual(dupCh.status, 409);
      return 'Neg qty (400), dup Est (409), dup Chalan (409) blocked';
    });

    await test('Regression/FreeRepl', 'Convert ₹0 free warranty battery chalan stays ₹0 (not MRP!)', async () => {
      const cr = await api('POST', '/api/battery-sales', {
        saleDate: '05/06/2026', customerName: 'Free Repl Test',
        batteries: [{ batteryModel: 'EPIQ35L', serialNumber: 'FREE-SN-1', warranty: '24F + 24P', paidAmount: 0, mrp: 8500 }]
      });
      const fSaleId = cr.json.sale?.saleId || cr.json.batterySale?.saleId;
      const conv = await api('POST', '/api/convert-chalan', { saleId: fSaleId });
      assert.strictEqual(conv.status, 200);
      assert.strictEqual(conv.json.invoice.grandTotal, 0);
      return `Free warranty bill grandTotal=₹0 (MRP ₹8,500 not charged)`;
    });

    await test('Regression/Warranty', 'Blank warranty stays blank across update/claim/remove', async () => {
      const cr = await api('POST', '/api/battery-sales', {
        saleDate: '06/06/2026', customerName: 'Blank Warr',
        batteries: [{ batteryModel: 'UNK-BAT', serialNumber: 'BW-1', warranty: '', paidAmount: 2000 }],
        allowBlankWarranty: true
      });
      const bId = cr.json.sale?.saleId || cr.json.batterySale?.saleId;
      const u1 = await api('POST', '/api/battery-sales-update', { saleId: bId, updates: { customerPhone: '9000000000' } });
      assert.strictEqual(u1.json.batterySale.batteries[0].warranty, '');
      assert.strictEqual(u1.json.batterySale.batteries[0].warrantyMonths, 0);
      const cl = await api('POST', '/api/battery-claim', { saleId: bId, claimNotes: 'Test' });
      assert.strictEqual(cl.json.batterySale.batteries[0].warranty, '');
      assert.strictEqual(cl.json.batterySale.batteries[0].warrantyMonths, 0);
      return 'Blank warranty preserved (not turned into 24M)';
    });

    await test('Regression/Template', 'POST /api/upload-templates blocks renaming to collide with existing name', async () => {
      const a = await api('POST', '/api/upload-templates', { name: 'TplAlpha', gstMode: 'FIXED:18%' });
      const b = await api('POST', '/api/upload-templates', { name: 'TplBeta', gstMode: 'FIXED:28%' });
      const collide = await api('POST', '/api/upload-templates', { id: b.json.template.id, name: 'TplAlpha', gstMode: 'FIXED:5%' });
      assert.strictEqual(collide.status, 400);
      await api('DELETE', `/api/upload-templates?id=${encodeURIComponent(a.json.template.id)}`);
      await api('DELETE', `/api/upload-templates?id=${encodeURIComponent(b.json.template.id)}`);
      return 'Name collision blocked cleanly (400)';
    });

    await test('Regression/Workshop', 'updateServiceJobCard blocks overwriting jobNumber', async () => {
      const jc = await api('POST', '/api/job-cards', { customerName: 'W Test', vehicleNumber: 'MP09AB1234', laborCharges: 500 });
      const jNum = jc.json.jobCard.jobNumber;
      const up = await api('POST', '/api/job-card-update', { jobNumber: jNum, updates: { jobNumber: 'HACK-001', laborCharges: 750 } });
      assert.strictEqual(up.json.jobCard.jobNumber, jNum);
      assert.strictEqual(up.json.jobCard.laborCharges, 750);
      return `jobNumber protected (${jNum}), labor updated`;
    });

    await test('Regression/MasterPricing', 'Bulk Edit 12% on Master item IMMEDIATELY calculates Sell & Profit, Clear Rule restores MSP-only', async () => {
      await api('POST', '/api/add-product', {
        partCode: 'SIM-MST-RULE', description: 'Master Rule Test', brand: 'BKT',
        ndp: 1000, mrp: 0, gst: '18%', isRegularlySold: false
      });
      let p = dataStore.loadData().products['SIM-MST-RULE'];
      assert.strictEqual(p.finalPriceWithTax, null, 'Fresh Master item must start as MSP-only');
      assert.strictEqual(p.msp, 1180);

      // User journey: select Master item -> Bulk Edit -> On Cost (MSP) + 12%
      await api('POST', '/api/bulk-update-items', {
        partCodes: ['SIM-MST-RULE'],
        updates: { override: { mode: 'TIP_MARKUP', value: 12 } }
      });
      p = dataStore.loadData().products['SIM-MST-RULE'];
      assert.strictEqual(p.isRegularlySold, false, 'Must stay in Master unless user opts in');
      assert.strictEqual(p.finalPriceWithTax, 1321.6, '1180 + 12% = 1321.60 must reflect immediately');
      assert.strictEqual(p.profitAmount, 141.6, 'Profit 141.60 must reflect immediately');

      // Clearing rule restores MSP-only
      await api('POST', '/api/bulk-update-items', {
        partCodes: ['SIM-MST-RULE'],
        updates: { override: null }
      });
      p = dataStore.loadData().products['SIM-MST-RULE'];
      assert.strictEqual(p.finalPriceWithTax, null, 'Cleared Master rule must revert to MSP-only');
      return 'Master 12% -> ₹1321.60 (+₹141.60) immediately; Clear -> MSP-only';
    });

    await test('Regression/ExideMRP', 'FIXED_PRICE/FIXED_PROFIT keepOld, zero-overwrite, duplicate SKU & UTF-8 ₹ CSV all preserve MRP', async () => {
      // 1. Seed existing Exide items with mrp: 0 and FIXED_PRICE / FIXED_PROFIT overrides
      await api('POST', '/api/add-product', {
        partCode: 'SIM-EX-FIX', description: 'Exide Fixed Test', brand: 'Exide',
        ndp: 4651, mrp: 0, gst: '18%', isRegularlySold: true
      });
      await api('POST', '/api/override-item', { partCode: 'SIM-EX-FIX', override: { mode: 'FIXED_PRICE', value: 5800 } });
      await api('POST', '/api/add-product', {
        partCode: 'SIM-EX-PROFIT', description: 'Exide Fixed Profit Test', brand: 'Exide',
        ndp: 5277, mrp: 0, gst: '18%', isRegularlySold: true
      });
      await api('POST', '/api/override-item', { partCode: 'SIM-EX-PROFIT', override: { mode: 'FIXED_PROFIT', value: 500 } });

      // Upload MRP-only list WITH keepExistingPriceCodes auto-set (matching UploadModal behavior)
      const mrpSync = { description: false, ndp: false, mrp: true, gst: false, hsn: false, warranty: false, oldSku: false, customFields: true };
      const r1 = dataStore.ingestParsedPDF(
        {
          metadata: { filename: 'Exide_MRCP.pdf' },
          items: [
            { partCode: 'SIM-EX-FIX', description: 'Exide Fixed Test', ndp: 0, mrp: 6101, gst: '0%' },
            { partCode: 'SIM-EX-FIX', description: 'Exide Fixed Test Dup Zero', ndp: 0, mrp: 0, gst: '0%' }, // duplicate with mrp:0
            { partCode: 'SIM-EX-PROFIT', description: 'Exide Fixed Profit Test', ndp: 0, mrp: 6924, gst: '0%' }
          ]
        },
        null,
        { brand: 'Exide', syncFields: mrpSync, keepExistingPriceCodes: ['SIM-EX-FIX', 'SIM-EX-PROFIT'] }
      );
      assert.strictEqual(r1.success, true);
      let dbAfter = dataStore.loadData().products;
      assert.strictEqual(dbAfter['SIM-EX-FIX'].mrp, 6101, 'FIXED_PRICE + keepOld + dup-zero must keep mrp=6101');
      assert.strictEqual(dbAfter['SIM-EX-FIX'].ndp, 4651, 'NDP must remain 4651');
      assert.strictEqual(dbAfter['SIM-EX-FIX'].finalPriceWithTax, 5800, 'FIXED_PRICE selling rate must remain 5800');
      assert.strictEqual(dbAfter['SIM-EX-PROFIT'].mrp, 6924, 'FIXED_PROFIT + keepOld must fill mrp=6924');

      // 2. Subsequent upload with mrp:0 & syncFields.mrp=true must NOT wipe existing non-zero mrp
      dataStore.ingestParsedPDF(
        {
          metadata: { filename: 'Exide_Humsafar_NoMRP.pdf' },
          items: [
            { partCode: 'SIM-EX-FIX', description: 'Exide Fixed Test', ndp: 4700, mrp: 0, gst: '18%' }
          ]
        },
        null,
        { brand: 'Exide', syncFields: { description: false, ndp: true, mrp: true, gst: false, hsn: false, warranty: false, oldSku: false, customFields: true } }
      );
      dbAfter = dataStore.loadData().products;
      assert.strictEqual(dbAfter['SIM-EX-FIX'].mrp, 6101, 'Uploading mrp:0 must NOT wipe existing mrp=6101');
      assert.strictEqual(dbAfter['SIM-EX-FIX'].ndp, 4700, 'New NDP should still update');

      // 3. UTF-8 CSV buffer with ₹ symbol must parse MRP properly (not 0)
      const pdfEngine = require('../electron/pdfEngine.cjs');
      const csvBuf = Buffer.from('Battery Type,Warranty,Resale Price\nEPIQ35L,45G+20P,"₹6,101/-"\n', 'utf8');
      const parsedCsv = await pdfEngine.parseSupplierPDF(csvBuf, { filename: 'exide_rupee.csv' });
      assert.strictEqual(parsedCsv.items[0]?.mrp, 6101, 'UTF-8 ₹ CSV price must parse as 6101');
      return 'FIXED_PRICE/PROFIT MRP filled, dup-zero & zero-overwrite blocked, UTF-8 ₹ CSV=6101';
    });

    await test('Regression/UploadGstSync', 'Applying GST % on upload updates MSP on Master & FIXED_PRICE items (and preserves GST when sync off)', async () => {
      await api('POST', '/api/add-product', {
        partCode: 'SIM-GST-MST', description: 'GST Master Test', brand: 'Exide',
        ndp: 1000, mrp: 1500, gst: '0%', isRegularlySold: false
      });
      await api('POST', '/api/add-product', {
        partCode: 'SIM-GST-FIX', description: 'GST Fixed Test', brand: 'Exide',
        ndp: 1000, mrp: 1500, gst: '0%', isRegularlySold: true
      });
      await api('POST', '/api/override-item', { partCode: 'SIM-GST-FIX', override: { mode: 'FIXED_PRICE', value: 1400 } });

      const syncWithGst = { description: false, ndp: true, mrp: true, gst: true, hsn: false, warranty: false, oldSku: false, customFields: true };
      dataStore.ingestParsedPDF(
        {
          metadata: { filename: 'Exide_NoGstCol_Applied18.pdf' },
          items: [
            { partCode: 'SIM-GST-MST', description: 'GST Master Test', ndp: 1000, mrp: 1500, gst: '18%' },
            { partCode: 'SIM-GST-FIX', description: 'GST Fixed Test', ndp: 1000, mrp: 1500, gst: '18%' }
          ]
        },
        null,
        { brand: 'Exide', syncFields: syncWithGst, keepExistingPriceCodes: ['SIM-GST-FIX'], ndpIncludesGst: false }
      );
      let after = dataStore.loadData().products;
      assert.strictEqual(after['SIM-GST-MST'].gst, '18%', 'Master item GST must update to 18%');
      assert.strictEqual(after['SIM-GST-MST'].msp, 1180, 'Master item MSP must recalculate with 18% GST');
      assert.strictEqual(after['SIM-GST-FIX'].gst, '18%', 'FIXED_PRICE keepOld must still sync missing 0% -> 18% GST');
      assert.strictEqual(after['SIM-GST-FIX'].msp, 1180, 'FIXED_PRICE MSP must recalculate with 18% GST');
      assert.strictEqual(after['SIM-GST-FIX'].finalPriceWithTax, 1400, 'FIXED_PRICE selling rate must stay 1400');

      // When syncFields.gst is false (e.g. sheet has no GST col & left at 0%), existing 18% must NOT be wiped
      dataStore.ingestParsedPDF(
        {
          metadata: { filename: 'Exide_NoGstCol_Left0.pdf' },
          items: [{ partCode: 'SIM-GST-MST', description: 'GST Master Test', ndp: 1000, mrp: 1500, gst: '0%' }]
        },
        null,
        { brand: 'Exide', syncFields: { ...syncWithGst, gst: false }, ndpIncludesGst: false }
      );
      after = dataStore.loadData().products;
      assert.strictEqual(after['SIM-GST-MST'].gst, '18%', 'Unchecked GST sync must preserve existing 18%');
      return 'Master 0%->18% (MSP ₹1180), FIXED_PRICE keepOld 0%->18% (Sell ₹1400), sync=false preserves 18%';
    });

  } finally {
    if (srv && srv.close) srv.close();
    try { fs.rmSync(TEMP_DIR, { recursive: true, force: true }); } catch {}
  }

  const pass = results.filter(r => r.status === 'PASS').length;
  const bugs = results.filter(r => r.status === 'BUG');
  const fails = results.filter(r => r.status === 'FAIL');

  console.log('\n===================================================================');
  console.log(` SUMMARY: ${pass} PASS | ${bugs.length} REAL BUG(S) | ${fails.length} FAIL(S) (Total ${results.length})`);
  console.log('===================================================================');
  if (bugs.length) {
    console.log('\n🐞 REAL BUGS FOUND:');
    bugs.forEach(b => console.log(`  - [${b.group}] ${b.name}: ${b.detail}`));
  }
  if (fails.length) {
    console.log('\n✗ FAILURES:');
    fails.forEach(f => console.log(`  - [${f.group}] ${f.name}: ${f.detail}`));
  }
  process.exit(fails.length > 0 ? 1 : 0);
})();
