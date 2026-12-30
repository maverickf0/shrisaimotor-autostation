'use strict';

/**
 * Comprehensive Upload + GST + MRP + Sync-Field Regression Test Suite
 *
 * Runs 100% against an isolated temp AUTOSTATION_DATA_DIR.
 * NEVER touches data/price_master_db.json.
 *
 * Usage: node scripts/test_upload_gst_mrp.cjs
 */

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..');
const TEMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ssm_upload_gst_mrp_'));
process.env.AUTOSTATION_DATA_DIR = TEMP_DIR;

const dataStore = require(path.join(REPO_ROOT, 'electron/dataStore.cjs'));
const pdfEngine = require(path.join(REPO_ROOT, 'electron/pdfEngine.cjs'));
const serverModule = require(path.join(REPO_ROOT, 'electron/server.cjs'));

const PORT = 4397;

function api(method, reqPath, body = null) {
  return new Promise((resolve, reject) => {
    const payload = body !== null ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: PORT,
        path: reqPath,
        method,
        headers: payload
          ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
          : {}
      },
      res => {
        let data = '';
        res.on('data', chunk => (data += chunk));
        res.on('end', () => {
          let json = null;
          try { json = JSON.parse(data); } catch {}
          resolve({ status: res.statusCode, text: data, json });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function resetDb(products = {}, settingsOverride = {}) {
  const db = {
    settings: {
      storeName: 'Test Motor Store',
      calculationMode: 'TIP_MARKUP',
      defaultProfitPercent: 10,
      rounding: 'exact',
      brandRules: {},
      brandColumns: {},
      customColumns: [],
      ...settingsOverride
    },
    products,
    history: [],
    customBrands: ['MG India', 'Exide', 'BKT']
  };
  fs.writeFileSync(path.join(TEMP_DIR, 'price_master_db.json'), JSON.stringify(db, null, 2));
}

const results = [];
async function test(group, name, fn) {
  try {
    const detail = await fn();
    results.push({ status: 'PASS', group, name, detail: detail || '' });
    console.log(`  ✓ [PASS] [${group}] ${name}${detail ? ` — ${detail}` : ''}`);
  } catch (err) {
    results.push({ status: 'FAIL', group, name, detail: err.message });
    console.error(`  ✗ [FAIL] [${group}] ${name} — ${err.message}`);
  }
}

(async () => {
  console.log('===================================================================');
  console.log(' UPLOAD / GST / MRP / SYNC-FIELDS COMPREHENSIVE TEST SUITE');
  console.log('===================================================================');
  console.log(`Isolated DB dir: ${TEMP_DIR}\n`);

  let srv = null;
  try {
    if (typeof serverModule.startServer === 'function') {
      srv = await serverModule.startServer(PORT);
    } else if (serverModule.listen) {
      srv = await new Promise(res => {
        const s = serverModule.listen(PORT, '127.0.0.1', () => res(s));
      });
    }

    // ---------------------------------------------------------------------
    // GROUP 1: UploadModal GST & Column Mapping Sync State Contract
    // ---------------------------------------------------------------------
    console.log('--- GROUP 1: UploadModal GST & Column-Mapping State Logic ---');

    const uploadModalSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/components/UploadModal.jsx'), 'utf8');

    await test('UploadModal', 'handleColumnMapChange updates syncFields.gst when mapping/clearing GST column', () => {
      assert.ok(
        /if\s*\(\s*fieldKey\s*===\s*'gst'\s*\)\s*\{[\s\S]*?setSyncFields\(prev\s*=>\s*\(\{\s*\.\.\.prev,\s*gst:\s*numVal\s*!==\s*-1\s*\}\)\)/.test(uploadModalSrc),
        'handleColumnMapChange must sync syncFields.gst with numVal !== -1'
      );
      return 'Verified static handler contract';
    });

    await test('UploadModal', 'handleGstOverrideChange enables syncFields.gst on non-zero slab & disables on FIXED:0% w/o col', () => {
      assert.ok(uploadModalSrc.includes("const isNonZeroFixed = nextGstMode.startsWith('FIXED:') && nextGstMode !== 'FIXED:0%';"));
      assert.ok(uploadModalSrc.includes("const isMappedAuto = nextGstMode === 'AUTO' && columnMap.gst !== -1;"));
      assert.ok(uploadModalSrc.includes('setSyncFields(prev => ({ ...prev, gst: true }));'));
      assert.ok(uploadModalSrc.includes("} else if (nextGstMode === 'FIXED:0%' && columnMap.gst === -1) {"));
      assert.ok(uploadModalSrc.includes('setSyncFields(prev => ({ ...prev, gst: false }));'));
      return 'Verified non-zero fixed, AUTO, and FIXED:0% guard';
    });

    await test('UploadModal', 'Simulate full GST dropdown & column-map state transitions', () => {
      // Exact mirror of UploadModal.jsx state transitions
      let columnMap = { gst: -1 };
      let gstMode = 'FIXED:0%';
      let syncFields = { gst: false };

      const handleGstOverrideChange = (nextGstMode) => {
        gstMode = nextGstMode;
        const isNonZeroFixed = nextGstMode.startsWith('FIXED:') && nextGstMode !== 'FIXED:0%';
        const isMappedAuto = nextGstMode === 'AUTO' && columnMap.gst !== -1;
        if (isNonZeroFixed || isMappedAuto) syncFields = { ...syncFields, gst: true };
        else if (nextGstMode === 'FIXED:0%' && columnMap.gst === -1) syncFields = { ...syncFields, gst: false };
      };
      const handleColumnMapChange = (fieldKey, colValue) => {
        const numVal = Number(colValue);
        columnMap = { ...columnMap, [fieldKey]: numVal };
        if (fieldKey === 'gst') {
          gstMode = numVal !== -1 ? 'AUTO' : 'FIXED:0%';
          syncFields = { ...syncFields, gst: numVal !== -1 };
        }
      };

      // 1. Pick 18% GST on sheet with no GST column
      handleGstOverrideChange('FIXED:18%');
      assert.strictEqual(syncFields.gst, true);
      // 2. Switch to 28%
      handleGstOverrideChange('FIXED:28%');
      assert.strictEqual(syncFields.gst, true);
      // 3. Revert back to 0% with no GST col -> auto-disables so existing slabs are protected
      handleGstOverrideChange('FIXED:0%');
      assert.strictEqual(syncFields.gst, false);
      // 4. Manually map GST column index 3 -> AUTO + syncFields.gst=true
      handleColumnMapChange('gst', 3);
      assert.strictEqual(gstMode, 'AUTO');
      assert.strictEqual(syncFields.gst, true);
      // 5. Override mapped GST sheet to FIXED:0% -> stays enabled (intentional 0%)
      handleGstOverrideChange('FIXED:0%');
      assert.strictEqual(syncFields.gst, true);
      // 6. Switch back to AUTO with mapped col -> stays enabled
      handleGstOverrideChange('AUTO');
      assert.strictEqual(syncFields.gst, true);
      // 7. Clear GST column -> FIXED:0% + syncFields.gst=false
      handleColumnMapChange('gst', -1);
      assert.strictEqual(gstMode, 'FIXED:0%');
      assert.strictEqual(syncFields.gst, false);
      return 'All 7 state transitions verified';
    });

    await test('UploadModal', 'Compare buttons clearly communicate MRP sync on Keep Old / Fixed rows', () => {
      assert.ok(uploadModalSrc.includes('Cost: Keep Old (MRP syncs)'));
      assert.ok(uploadModalSrc.includes('Keep Cost (Fill MRP)'));
      return 'UI labels verified';
    });

    // ---------------------------------------------------------------------
    // GROUP 2: GST Sync & MSP Calculation Across All Item Types
    // ---------------------------------------------------------------------
    console.log('\n--- GROUP 2: GST Sync & MSP Calculation Across Item Types ---');

    const fullSync = { description: false, ndp: true, mrp: true, gst: true, hsn: false, warranty: false, oldSku: false, customFields: true };

    await test('GST/New', 'Brand-new product with FIXED 18% GST saves gst=18% and MSP=NDP*1.18 (Master-Only)', async () => {
      resetDb({});
      const csv = 'Part No,NDP,MRP\nNEW-EX-1,1000,1500\n';
      const parsed = await pdfEngine.parseSupplierPDF(Buffer.from(csv), { filename: 'new.csv', gstMode: 'CUSTOM_FIXED', defaultGst: '18%' });
      assert.strictEqual(parsed.items[0].gst, '18%');
      dataStore.ingestParsedPDF(parsed, null, { brand: 'Exide', syncFields: fullSync, ndpIncludesGst: false });
      const p = dataStore.loadData().products['NEW-EX-1'];
      assert.strictEqual(p.gst, '18%');
      assert.strictEqual(p.msp, 1180);
      assert.strictEqual(p.finalPriceWithTax, null);
      return `gst=${p.gst}, msp=₹${p.msp}, finalPrice=null`;
    });

    await test('GST/ExistingMaster', 'Existing Master item 0% -> 18% shows in Compare AND updates MSP after Save', () => {
      resetDb({
        'M-1': { partCode: 'M-1', description: 'Master 1', brand: 'Exide', ndp: 1000, mrp: 1500, gst: '0%', msp: 1000, tip: 1000, isRegularlySold: false }
      });
      const items = [{ partCode: 'M-1', description: 'Master 1', ndp: 1000, mrp: 1500, gst: '18%' }];
      const comp = dataStore.comparePriceLists(items, null, 'Exide', { syncFields: fullSync, ndpIncludesGst: false });
      assert.strictEqual(comp.totalGstChangedCount, 1);
      assert.strictEqual(comp.totalPriceChangedCount, 1);
      assert.strictEqual(comp.gstChangedProducts[0].oldMsp, 1000);
      assert.strictEqual(comp.gstChangedProducts[0].newMsp, 1180);
      dataStore.ingestParsedPDF({ metadata: { filename: 'gst18.csv' }, items }, null, { brand: 'Exide', syncFields: fullSync, ndpIncludesGst: false });
      const p = dataStore.loadData().products['M-1'];
      assert.strictEqual(p.gst, '18%');
      assert.strictEqual(p.msp, 1180);
      return `Compare 1000->1180, Saved gst=${p.gst} msp=₹${p.msp}`;
    });

    await test('GST/ExistingRegular', 'Existing Regular item (TIP_MARKUP +10%) 0% -> 18% recalculates Selling Price', () => {
      resetDb({
        'R-1': { partCode: 'R-1', description: 'Regular 1', brand: 'Exide', ndp: 1000, mrp: 1500, gst: '0%', isRegularlySold: true }
      });
      const items = [{ partCode: 'R-1', description: 'Regular 1', ndp: 1000, mrp: 1500, gst: '18%' }];
      dataStore.ingestParsedPDF({ metadata: { filename: 'gst18.csv' }, items }, null, { brand: 'Exide', syncFields: fullSync, ndpIncludesGst: false });
      const p = dataStore.loadData().products['R-1'];
      assert.strictEqual(p.gst, '18%');
      assert.strictEqual(p.msp, 1180);
      assert.strictEqual(p.finalPriceWithTax, 1298);
      return `msp=₹${p.msp}, sell=₹${p.finalPriceWithTax}`;
    });

    await test('GST/NdpInclGst', 'Existing NDP_INCL_GST item 0% -> 18% updates slab without double-adding GST to MSP', () => {
      resetDb({
        'INC-1': { partCode: 'INC-1', description: 'Incl GST 1', brand: 'Exide', ndp: 1000, mrp: 1500, gst: '0%', ndpIncludesGst: true, isRegularlySold: false }
      });
      const items = [{ partCode: 'INC-1', description: 'Incl GST 1', ndp: 1000, mrp: 1500, gst: '18%' }];
      dataStore.ingestParsedPDF({ metadata: { filename: 'gst18.csv' }, items }, null, { brand: 'Exide', syncFields: fullSync, ndpIncludesGst: true });
      const p = dataStore.loadData().products['INC-1'];
      assert.strictEqual(p.gst, '18%');
      assert.strictEqual(p.msp, 1000);
      assert.strictEqual(p.ndpIncludesGst, true);
      return `gst=${p.gst}, msp=₹${p.msp} (no double GST)`;
    });

    await test('GST/FixedPrice', 'FIXED_PRICE keepOld fills 0% -> 18% GST and updates MSP & profit while keeping fixed rate', () => {
      resetDb({
        'FP-1': { partCode: 'FP-1', description: 'Fixed Price', brand: 'Exide', ndp: 1000, mrp: 0, gst: '0%', isRegularlySold: true, pricingOverride: { mode: 'FIXED_PRICE', value: 1400 } }
      });
      const items = [{ partCode: 'FP-1', description: 'Fixed Price', ndp: 1200, mrp: 1600, gst: '18%' }];
      dataStore.ingestParsedPDF({ metadata: { filename: 'gst18.csv' }, items }, null, {
        brand: 'Exide',
        syncFields: fullSync,
        keepExistingPriceCodes: ['FP-1'],
        ndpIncludesGst: false
      });
      const p = dataStore.loadData().products['FP-1'];
      assert.strictEqual(p.ndp, 1000, 'Old NDP kept');
      assert.strictEqual(p.gst, '18%', 'GST updated');
      assert.strictEqual(p.mrp, 1600, 'Missing MRP filled');
      assert.strictEqual(p.msp, 1180, 'MSP recalculated');
      assert.strictEqual(p.finalPriceWithTax, 1400, 'Fixed selling rate preserved');
      assert.strictEqual(p.profitAmount, 220, 'Profit updated accurately');
      return `ndp=₹${p.ndp}, gst=${p.gst}, mrp=₹${p.mrp}, msp=₹${p.msp}, profit=₹${p.profitAmount}`;
    });

    await test('GST/FixedProfit', 'FIXED_PROFIT keepOld updates 0% -> 18% GST and keeps ₹200 profit on new MSP', () => {
      resetDb({
        'FPR-1': { partCode: 'FPR-1', description: 'Fixed Profit', brand: 'Exide', ndp: 1000, mrp: 0, gst: '0%', isRegularlySold: true, pricingOverride: { mode: 'FIXED_PROFIT', value: 200 } }
      });
      const items = [{ partCode: 'FPR-1', description: 'Fixed Profit', ndp: 1300, mrp: 1700, gst: '18%' }];
      dataStore.ingestParsedPDF({ metadata: { filename: 'gst18.csv' }, items }, null, {
        brand: 'Exide',
        syncFields: fullSync,
        keepExistingPriceCodes: ['FPR-1'],
        ndpIncludesGst: false
      });
      const p = dataStore.loadData().products['FPR-1'];
      assert.strictEqual(p.ndp, 1000);
      assert.strictEqual(p.gst, '18%');
      assert.strictEqual(p.mrp, 1700);
      assert.strictEqual(p.msp, 1180);
      assert.strictEqual(p.finalPriceWithTax, 1380);
      assert.strictEqual(p.profitAmount, 200);
      return `msp=₹${p.msp}, sell=₹${p.finalPriceWithTax}, profit=₹${p.profitAmount}`;
    });

    await test('GST/KeepOldNonFixed', 'Keep Previous on normal item with existing 18%/₹1500 keeps all old values', () => {
      resetDb({
        'K-1': { partCode: 'K-1', description: 'Normal Item', brand: 'Exide', ndp: 1000, mrp: 1500, gst: '18%', isRegularlySold: false }
      });
      const items = [{ partCode: 'K-1', description: 'Normal Item', ndp: 1200, mrp: 1800, gst: '28%' }];
      dataStore.ingestParsedPDF({ metadata: { filename: 'rev.csv' }, items }, null, {
        brand: 'Exide',
        syncFields: fullSync,
        keepExistingPriceCodes: ['K-1']
      });
      const p = dataStore.loadData().products['K-1'];
      assert.strictEqual(p.ndp, 1000);
      assert.strictEqual(p.mrp, 1500);
      assert.strictEqual(p.gst, '18%');
      return 'Preserved ndp=1000, mrp=1500, gst=18%';
    });

    await test('GST/KeepOldFillsMissing', 'Keep Previous on normal item with missing 0% GST / ₹0 MRP fills missing values while keeping old NDP', () => {
      resetDb({
        'KM-1': { partCode: 'KM-1', description: 'Missing Fields', brand: 'Exide', ndp: 1000, mrp: 0, gst: '0%', isRegularlySold: false }
      });
      const items = [{ partCode: 'KM-1', description: 'Missing Fields', ndp: 1200, mrp: 1800, gst: '18%' }];
      dataStore.ingestParsedPDF({ metadata: { filename: 'rev.csv' }, items }, null, {
        brand: 'Exide',
        syncFields: fullSync,
        keepExistingPriceCodes: ['KM-1']
      });
      const p = dataStore.loadData().products['KM-1'];
      assert.strictEqual(p.ndp, 1000);
      assert.strictEqual(p.mrp, 1800);
      assert.strictEqual(p.gst, '18%');
      assert.strictEqual(p.msp, 1180);
      return 'Kept ndp=1000, filled mrp=1800 & gst=18%';
    });

    await test('GST/SyncOffProtection', 'syncFields.gst=false preserves existing 18% even when sheet has 0%', () => {
      resetDb({
        'S-1': { partCode: 'S-1', description: 'Protected GST', brand: 'Exide', ndp: 1000, mrp: 1500, gst: '18%', isRegularlySold: false }
      });
      const items = [{ partCode: 'S-1', description: 'Protected GST', ndp: 1050, mrp: 1550, gst: '0%' }];
      const comp = dataStore.comparePriceLists(items, null, 'Exide', { syncFields: { ...fullSync, gst: false } });
      assert.strictEqual(comp.totalGstChangedCount, 0);
      dataStore.ingestParsedPDF({ metadata: { filename: 'nogst.csv' }, items }, null, { brand: 'Exide', syncFields: { ...fullSync, gst: false } });
      const p = dataStore.loadData().products['S-1'];
      assert.strictEqual(p.gst, '18%');
      assert.strictEqual(p.ndp, 1050);
      assert.strictEqual(p.mrp, 1550);
      assert.strictEqual(p.msp, 1239);
      return `gst preserved=18%, ndp=1050, msp=₹${p.msp}`;
    });

    // ---------------------------------------------------------------------
    // GROUP 3: MRP Zero-Overwrite, Duplicate SKU & Real Exide Two-List Flow
    // ---------------------------------------------------------------------
    console.log('\n--- GROUP 3: MRP Protection, Duplicates & Two-List Exide Flow ---');

    await test('MRP/ZeroOverwrite', 'Uploading mrp:0 or ndp:0 with sync enabled does NOT wipe existing non-zero prices', () => {
      resetDb({
        'Z-1': { partCode: 'Z-1', description: 'Battery Z', brand: 'Exide', ndp: 4651, mrp: 6101, gst: '18%', isRegularlySold: false }
      });
      const itemsA = [{ partCode: 'Z-1', description: 'Battery Z', ndp: 4700, mrp: 0, gst: '18%' }];
      const compA = dataStore.comparePriceLists(itemsA, null, 'Exide', { syncFields: fullSync });
      assert.strictEqual(compA.priceChangedProducts[0].mrp, 6101, 'Compare must preserve existing mrp=6101');
      dataStore.ingestParsedPDF({ metadata: { filename: 'no_mrp.csv' }, items: itemsA }, null, { brand: 'Exide', syncFields: fullSync });
      let p = dataStore.loadData().products['Z-1'];
      assert.strictEqual(p.mrp, 6101);
      assert.strictEqual(p.ndp, 4700);

      const itemsB = [{ partCode: 'Z-1', description: 'Battery Z', ndp: 0, mrp: 6250, gst: '18%' }];
      dataStore.ingestParsedPDF({ metadata: { filename: 'no_ndp.csv' }, items: itemsB }, null, { brand: 'Exide', syncFields: fullSync });
      p = dataStore.loadData().products['Z-1'];
      assert.strictEqual(p.mrp, 6250);
      assert.strictEqual(p.ndp, 4700);
      return 'Both mrp:0 and ndp:0 overwrites blocked cleanly';
    });

    await test('MRP/DuplicateSKU', 'Duplicate SKU in same upload keeps non-zero NDP and MRP from either row', () => {
      resetDb({});
      const items = [
        { partCode: 'DUP-1', description: 'Dup Row 1', ndp: 4651, mrp: 6101, gst: '18%' },
        { partCode: 'DUP-1', description: 'Dup Row 2', ndp: 0, mrp: 0, gst: '18%' }
      ];
      dataStore.ingestParsedPDF({ metadata: { filename: 'dup.csv' }, items }, null, { brand: 'Exide', syncFields: fullSync });
      const p = dataStore.loadData().products['DUP-1'];
      assert.strictEqual(p.ndp, 4651);
      assert.strictEqual(p.mrp, 6101);
      return 'Kept ndp=4651 & mrp=6101 despite trailing zero row';
    });

    await test('MRP/TwoListExide', 'Exide Humsafar (NDP + 18% GST) -> MRCP (MRP only) with FIXED_PRICE overrides', () => {
      const humsafarItems = [
        { partCode: 'EPIQ35L', description: 'EXIDE EPIQ 35L', ndp: 4651, mrp: 0, gst: '18%' },
        { partCode: 'EPIQ40LBH', description: 'EXIDE EPIQ 40LBH', ndp: 5277, mrp: 0, gst: '18%' }
      ];
      const mrcpItems = [
        { partCode: 'EPIQ35L', description: 'EXIDE EPIQ 35L', ndp: 0, mrp: 6101, gst: '0%' },
        { partCode: 'EPIQ40LBH', description: 'EXIDE EPIQ 40LBH', ndp: 0, mrp: 6924, gst: '0%' }
      ];

      resetDb({});
      dataStore.ingestParsedPDF({ metadata: { filename: 'Humsafar.pdf' }, items: humsafarItems }, null, {
        brand: 'Exide',
        syncFields: { ...fullSync, mrp: false }
      });
      // Simulate owner setting FIXED_PRICE on EPIQ35L and FIXED_PROFIT on EPIQ40LBH
      dataStore.updateItemOverride('EPIQ35L', { mode: 'FIXED_PRICE', value: 5800 });
      dataStore.toggleRegularlySold('EPIQ35L', true);
      dataStore.updateItemOverride('EPIQ40LBH', { mode: 'FIXED_PROFIT', value: 400 });
      dataStore.toggleRegularlySold('EPIQ40LBH', true);

      // Now upload MRCP (MRP only, gst sync off, keepOld auto-checked for fixed items)
      const mrpOnlySync = { description: false, ndp: false, mrp: true, gst: false, hsn: false, warranty: false, oldSku: false, customFields: true };
      const comp = dataStore.comparePriceLists(mrcpItems, null, 'Exide', { syncFields: mrpOnlySync });
      assert.strictEqual(comp.fixedPriceAlertsCount, 2);
      dataStore.ingestParsedPDF({ metadata: { filename: 'MRCP.pdf' }, items: mrcpItems }, null, {
        brand: 'Exide',
        syncFields: mrpOnlySync,
        keepExistingPriceCodes: ['EPIQ35L', 'EPIQ40LBH']
      });
      let prods = dataStore.loadData().products;
      assert.strictEqual(prods.EPIQ35L.mrp, 6101);
      assert.strictEqual(prods.EPIQ35L.ndp, 4651);
      assert.strictEqual(prods.EPIQ35L.gst, '18%');
      assert.strictEqual(prods.EPIQ35L.finalPriceWithTax, 5800);
      assert.strictEqual(prods.EPIQ40LBH.mrp, 6924);
      assert.strictEqual(prods.EPIQ40LBH.gst, '18%');

      // Now re-upload Humsafar with mrp sync accidentally left ON -> MRP must NOT reset to 0
      dataStore.ingestParsedPDF({ metadata: { filename: 'Humsafar_v2.pdf' }, items: humsafarItems }, null, {
        brand: 'Exide',
        syncFields: fullSync
      });
      prods = dataStore.loadData().products;
      assert.strictEqual(prods.EPIQ35L.mrp, 6101);
      assert.strictEqual(prods.EPIQ40LBH.mrp, 6924);
      return 'NDP, GST 18%, MRP & Fixed overrides all intact across 3 uploads';
    });

    // ---------------------------------------------------------------------
    // GROUP 4: CSV / Pasted Table Parsing & GST Formatting
    // ---------------------------------------------------------------------
    console.log('\n--- GROUP 4: CSV / Pasted Table Parsing & GST Formatting ---');

    await test('Parser/CSVBuffer', 'UTF-8 CSV buffer with ₹, Rs., commas, /- parses accurately', async () => {
      const csv = 'Battery Type,Warranty,Resale Price\nEPIQ35L,45G+20P,"₹6,101/-"\nEPIQ40LBH,45G+20P,"Rs. 6,924.00"\nEPIQDIN74L,45G+20P,"15,161 /-"\n';
      const parsed = await pdfEngine.parseSupplierPDF(Buffer.from(csv, 'utf8'), { filename: 'exide_rupee.csv' });
      assert.deepStrictEqual(parsed.items.map(i => i.mrp), [6101, 6924, 15161]);
      return 'MRPs=[6101, 6924, 15161]';
    });

    await test('Parser/CSVFile', 'UTF-8 CSV file read from disk with ₹ parses accurately', async () => {
      const csvPath = path.join(TEMP_DIR, 'disk_rupee.csv');
      fs.writeFileSync(csvPath, 'Part No,NDP,MRP,GST %\nB-1,"₹1,250/-","₹1,800/-",18%\nB-2,"₹2,000","₹2,600",Nil\n', 'utf8');
      const parsed = await pdfEngine.parseSupplierPDF(csvPath);
      assert.strictEqual(parsed.items[0].ndp, 1250);
      assert.strictEqual(parsed.items[0].mrp, 1800);
      assert.strictEqual(parsed.items[0].gst, '18%');
      assert.strictEqual(parsed.items[1].gst, '0%');
      return 'Disk CSV ₹ prices & Nil GST parsed cleanly';
    });

    await test('Parser/PastedTSV', 'Pasted TSV with GST % column & CUSTOM_FIXED override', async () => {
      const tsv = 'Part Code\tNDP\tMRP\tGST\nP-1\t500\t750\t28%\nP-2\t800\t1100\tExempt\n';
      const pAuto = await pdfEngine.parseSupplierPDF(Buffer.alloc(0), { pastedText: tsv });
      assert.strictEqual(pAuto.items[0].gst, '28%');
      assert.strictEqual(pAuto.items[1].gst, '0%');

      const pFixed = await pdfEngine.parseSupplierPDF(Buffer.alloc(0), { pastedText: tsv, gstMode: 'CUSTOM_FIXED', defaultGst: '18%' });
      assert.strictEqual(pFixed.items[0].gst, '18%');
      assert.strictEqual(pFixed.items[1].gst, '18%');
      return 'AUTO (28%/0%) & CUSTOM_FIXED (18%/18%) verified';
    });

    // ---------------------------------------------------------------------
    // GROUP 5: End-to-End HTTP API Tests (/api/compare-upload & /api/ingest-pdf)
    // ---------------------------------------------------------------------
    if (srv) {
      console.log('\n--- GROUP 5: HTTP API End-to-End Tests ---');

      await test('API/CompareAndIngest', 'POST /api/compare-upload + /api/ingest-pdf reflects GST 0% -> 18% and MRP 0 -> 6101', async () => {
        resetDb({
          'API-EX-1': { partCode: 'API-EX-1', description: 'API Exide', brand: 'Exide', ndp: 4651, mrp: 0, gst: '0%', isRegularlySold: true, pricingOverride: { mode: 'FIXED_PRICE', value: 6000 } }
        });
        const items = [{ partCode: 'API-EX-1', description: 'API Exide', ndp: 4651, mrp: 6101, gst: '18%' }];
        const comp = await api('POST', '/api/compare-upload', { items, brand: 'Exide', syncFields: fullSync, ndpIncludesGst: false });
        assert.strictEqual(comp.status, 200);
        assert.strictEqual(comp.json.totalGstChangedCount, 1);
        assert.strictEqual(comp.json.fixedPriceAlerts[0].newMrp, 6101);
        assert.strictEqual(comp.json.fixedPriceAlerts[0].newMsp, 5488.18);

        const ing = await api('POST', '/api/ingest-pdf', {
          parsedResult: { metadata: { filename: 'api_exide.csv' }, items },
          options: { brand: 'Exide', syncFields: fullSync, keepExistingPriceCodes: ['API-EX-1'], ndpIncludesGst: false }
        });
        assert.strictEqual(ing.status, 200);
        assert.strictEqual(ing.json.success, true);

        const dataRes = await api('GET', '/api/data');
        const p = dataRes.json.data.products['API-EX-1'];
        assert.strictEqual(p.gst, '18%');
        assert.strictEqual(p.mrp, 6101);
        assert.strictEqual(p.msp, 5488.18);
        assert.strictEqual(p.finalPriceWithTax, 6000);
        return `gst=${p.gst}, mrp=₹${p.mrp}, msp=₹${p.msp}, sell=₹${p.finalPriceWithTax}`;
      });
    }
  } finally {
    if (srv && srv.close) srv.close();
    try { fs.rmSync(TEMP_DIR, { recursive: true, force: true }); } catch {}
  }

  const pass = results.filter(r => r.status === 'PASS').length;
  const fail = results.filter(r => r.status === 'FAIL').length;
  console.log('\n===================================================================');
  console.log(` SUMMARY: ${pass} PASS | ${fail} FAIL (Total ${results.length})`);
  console.log('===================================================================');
  process.exit(fail > 0 ? 1 : 0);
})();
