const http = require('http');
const path = require('path');
const fs = require('fs');
const assert = require('assert');

const dataStore = require('./electron/dataStore.cjs');
const pdfEngine = require('./electron/pdfEngine.cjs');

const PORT = Number(process.env.TEST_PORT) || 4321;
let passedTests = 0;
let totalTests = 0;

function runTest(name, fn) {
  totalTests++;
  try {
    fn();
    console.log(`  ✓ [PASS] ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  ✗ [FAIL] ${name}: ${err.message}`);
    throw err;
  }
}

async function runAsyncTest(name, fn) {
  totalTests++;
  try {
    await fn();
    console.log(`  ✓ [PASS] ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  ✗ [FAIL] ${name}: ${err.message}`);
    throw err;
  }
}

function makeHttpRequest(method, urlPath, body = null) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request({
      hostname: 'localhost',
      port: PORT,
      path: urlPath,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {})
      }
    }, (res) => {
      let data = [];
      res.on('data', chunk => data.push(chunk));
      res.on('end', () => {
        const buffer = Buffer.concat(data);
        const text = buffer.toString('utf-8');
        let json = null;
        try {
          json = JSON.parse(text);
        } catch (e) {
          // Non-JSON response
        }
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: text,
          json: json,
          buffer: buffer
        });
      });
    });

    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function main() {
  console.log('===============================================================');
  console.log('       SHRISAIMOTOR COMPREHENSIVE AUTOMATED TEST SUITE         ');
  console.log('===============================================================\n');

  // =========================================================================
  // TEST GROUP 1: Pricing Calculation Engine & Math (NDP + GST = TIP)
  // =========================================================================
  console.log('--- TEST GROUP 1: Pricing Calculation Engine & Math ---');

  runTest('MRP_MARKUP Formula (MRP ₹150 + 10% profit = ₹165, no double GST)', () => {
    const item = { partCode: 'T1', description: 'Test Item', ndp: 100, mrp: 150, gst: '18%' };
    const settings = { calculationMode: 'MRP_MARKUP', defaultProfitPercent: 10, rounding: 'none' };
    const res = dataStore.calculateItemPricing(item, settings);
    assert.strictEqual(res.finalPriceWithTax, 165, `Expected ₹165, got ${res.finalPriceWithTax}`);
    assert.strictEqual(res.tip, 118, `Expected TIP ₹118, got ${res.tip}`);
    assert.strictEqual(res.profitAmount, 47, `Expected profit ₹47, got ${res.profitAmount}`);
  });

  runTest('TIP_MARKUP Formula (NDP ₹100 + 18% GST = TIP ₹118, +20% = ₹141.60)', () => {
    const item = { partCode: 'T2', description: 'Test Item 2', ndp: 100, mrp: 150, gst: '18%' };
    const settings = { calculationMode: 'TIP_MARKUP', defaultProfitPercent: 20, rounding: 'none' };
    const res = dataStore.calculateItemPricing(item, settings);
    assert.strictEqual(res.tip, 118, `Expected TIP ₹118, got ${res.tip}`);
    assert.strictEqual(res.finalPriceWithTax, 141.6, `Expected ₹141.60, got ${res.finalPriceWithTax}`);
    assert.strictEqual(res.profitAmount, 23.6, `Expected profit ₹23.60, got ${res.profitAmount}`);
  });

  runTest('NDP_INCL_GST Formula (NDP ₹100 GST-incl + 15% = ₹115)', () => {
    const item = { partCode: 'T3', description: 'Test Item 3 (GST Incl NDP)', ndp: 100, mrp: 130, gst: '5%' };
    const settings = { calculationMode: 'NDP_INCL_GST', defaultProfitPercent: 15, rounding: 'none' };
    const res = dataStore.calculateItemPricing(item, settings);
    assert.strictEqual(res.tip, 100);
    assert.strictEqual(res.finalPriceWithTax, 115, `Expected ₹115.00, got ${res.finalPriceWithTax}`);
    assert.strictEqual(res.profitAmount, 15);
  });

  runTest('FIXED_PRICE & FIXED_PROFIT Overrides', () => {
    const item = { partCode: 'T4', description: 'Fixed Item', ndp: 100, mrp: 150, gst: '18%' };
    const resFixed = dataStore.calculateItemPricing({ ...item, pricingOverride: { mode: 'FIXED_PRICE', value: 199 } }, { calculationMode: 'TIP_MARKUP', defaultProfitPercent: 20, rounding: 'none' });
    assert.strictEqual(resFixed.finalPriceWithTax, 199);

    const resProfit = dataStore.calculateItemPricing({ ...item, pricingOverride: { mode: 'FIXED_PROFIT', value: 32 } }, { calculationMode: 'TIP_MARKUP', defaultProfitPercent: 20, rounding: 'none' });
    assert.strictEqual(resProfit.finalPriceWithTax, 150, `Expected TIP 118 + 32 = 150, got ${resProfit.finalPriceWithTax}`);
  });

  runTest('Rounding Strategies (round_1, round_5, round_10, none)', () => {
    assert.strictEqual(dataStore.roundPrice(13.57, 'round_1'), 14);
    assert.strictEqual(dataStore.roundPrice(13.57, 'round_5'), 15);
    assert.strictEqual(dataStore.roundPrice(13.57, 'round_10'), 10);
    assert.strictEqual(dataStore.roundPrice(16.57, 'round_10'), 20);
    assert.strictEqual(dataStore.roundPrice(13.57, 'none'), 13.57);
  });

  // =========================================================================
  // TEST GROUP 2: DataStore Operations & Regular Items
  // =========================================================================
  console.log('\n--- TEST GROUP 2: DataStore Operations & Regular Items ---');

  runTest('Verify Default Owner PIN is 1234', () => {
    const authorized = dataStore.verifyPin('OWNER', '1234');
    assert.strictEqual(authorized, true, 'Default Owner PIN 1234 should be authorized');
    const failAuthorized = dataStore.verifyPin('OWNER', '9999');
    assert.strictEqual(failAuthorized, false, 'Invalid PIN should be rejected');
  });

  runTest('Verify Worker PIN behavior (instant access when disabled)', () => {
    const authorized = dataStore.verifyPin('WORKER', '');
    assert.strictEqual(authorized, true, 'Worker should get instant access when worker PIN disabled');
  });

  runTest('Toggle Regularly Sold status', () => {
    const testCode = 'A50051800R';
    // Toggle on
    const itemOn = dataStore.toggleRegularlySold(testCode, true);
    assert.strictEqual(itemOn.isRegularlySold, true, 'Product should be marked regularly sold');
    // Toggle off
    const itemOff = dataStore.toggleRegularlySold(testCode, false);
    assert.strictEqual(itemOff.isRegularlySold, false, 'Product should be unmarked');
    // Restore
    dataStore.toggleRegularlySold(testCode, true);
  });

  runTest('Bulk Set Regularly Sold status', () => {
    const testCodes = ['A50051800R', 'A50052380R'];
    const result = dataStore.bulkSetRegularlySold(testCodes, true);
    assert.strictEqual(result.success, true);
    assert.strictEqual(result.updatedCount, 2);
    const db = dataStore.loadData();
    assert.strictEqual(db.products['A50051800R'].isRegularlySold, true);
    assert.strictEqual(db.products['A50052380R'].isRegularlySold, true);
  });

  runTest('Bulk Apply Pricing to Regularly Sold Items', () => {
    const testCode = 'A50051800R';
    dataStore.toggleRegularlySold(testCode, true);
    // Apply 25% MRP_MARKUP to regularly sold items
    const result = dataStore.bulkSetRegularlySoldPricing({
      mode: 'MRP_MARKUP',
      value: 25
    });
    assert.strictEqual(result.success, true);
    assert(result.updatedCount > 0, 'Should update at least 1 item');
    const db = dataStore.loadData();
    const item = db.products[testCode];
    assert.strictEqual(item.pricingOverride.mode, 'MRP_MARKUP');
    assert.strictEqual(item.pricingOverride.value, 25);
    
    // Clean up
    delete item.pricingOverride;
    dataStore.saveData(db);
  });

  runTest('Record and Track Part Number Supersession (Revision)', () => {
    const oldCode = 'OLD-CODE-TEST-1';
    const newCode = 'A50051800R';
    const res = dataStore.recordPartSupersession(oldCode, newCode, 'Supplier facelift update');
    assert.strictEqual(res.success, true);
    assert.strictEqual(res.record.oldPartCode, oldCode);
    assert.strictEqual(res.record.newPartCode, newCode);

    const tracked = dataStore.getPartSupersessions();
    assert.strictEqual(tracked.replacements[oldCode].newPartCode, newCode);

    const db = dataStore.loadData();
    assert(db.products[newCode].previousPartCodes.includes(oldCode));

    // Clean up
    dataStore.deletePartSupersession(oldCode);
  });

  // =========================================================================
  // TEST GROUP 3: Live HTTP REST API Endpoints
  // =========================================================================
  console.log('\n--- TEST GROUP 3: Live HTTP REST API Endpoints ---');

  await runAsyncTest('GET / serves Shrisaimotor frontend HTML', async () => {
    const res = await makeHttpRequest('GET', '/');
    assert.strictEqual(res.statusCode, 200);
    assert(res.body.includes('Shrisaimotor'), 'Frontend title should mention Shrisaimotor');
  });

  await runAsyncTest('GET /api/data returns valid catalog payload', async () => {
    const res = await makeHttpRequest('GET', '/api/data');
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.json.success, true);
    assert(res.json.data.products, 'Response must have products object');
    const totalParts = Object.keys(res.json.data.products).length;
    assert(totalParts >= 6000, `Expected >= 6000 parts, got ${totalParts}`);
    assert(res.json.data.metadata.activeListTitle, 'Response must have activeListTitle');
  });

  await runAsyncTest('POST /api/verify-pin verifies PIN via API', async () => {
    const successRes = await makeHttpRequest('POST', '/api/verify-pin', { role: 'OWNER', pin: '1234' });
    assert.strictEqual(successRes.statusCode, 200);
    assert.strictEqual(successRes.json.authorized, true);

    const failRes = await makeHttpRequest('POST', '/api/verify-pin', { role: 'OWNER', pin: 'wrong' });
    assert.strictEqual(failRes.statusCode, 200);
    assert.strictEqual(failRes.json.authorized, false);
  });

  await runAsyncTest('POST /api/toggle-regular via API', async () => {
    const testCode = 'A50051800R';
    const res = await makeHttpRequest('POST', '/api/toggle-regular', { partCode: testCode, isRegularlySold: true });
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.json.success, true);
    assert.strictEqual(res.json.item.isRegularlySold, true);
  });

  await runAsyncTest('POST /api/bulk-regular via API', async () => {
    const testCodes = ['A50051800R', 'A50052380R'];
    const res = await makeHttpRequest('POST', '/api/bulk-regular', { partCodes: testCodes, isRegularlySold: true });
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.json.success, true);
    assert.strictEqual(res.json.updatedCount, 2);
  });

  await runAsyncTest('POST /api/override-item via API', async () => {
    const testCode = 'A50051800R';
    const res = await makeHttpRequest('POST', '/api/override-item', {
      partCode: testCode,
      override: { mode: 'MRP_MARKUP', value: 12 }
    });
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.json.success, true);

    // Revert override
    await makeHttpRequest('POST', '/api/override-item', { partCode: testCode, override: null });
  });

  await runAsyncTest('POST & GET /api/part-supersession via API', async () => {
    const oldCode = 'API-OLD-PART-99';
    const newCode = 'A50051800R';
    const postRes = await makeHttpRequest('POST', '/api/part-supersession', {
      oldPartCode: oldCode,
      newPartCode: newCode,
      reason: '2026 Price List Update'
    });
    assert.strictEqual(postRes.statusCode, 200);
    assert.strictEqual(postRes.json.success, true);

    const getRes = await makeHttpRequest('GET', '/api/part-supersessions');
    assert.strictEqual(getRes.statusCode, 200);
    assert.strictEqual(getRes.json.replacements[oldCode].newPartCode, newCode);

    // Delete
    await makeHttpRequest('DELETE', '/api/part-supersession', { oldPartCode: oldCode });
  });

  await runAsyncTest('GET /api/export-excel?download=true exports valid XLSX binary file', async () => {
    const res = await makeHttpRequest('GET', '/api/export-excel?download=true');
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.headers['content-type'], 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    assert(res.buffer.length > 50000, `Excel file should be > 50KB, got ${res.buffer.length} bytes`);
    // Check XLSX zip header (PK\x03\x04)
    assert.strictEqual(res.buffer[0], 0x50);
    assert.strictEqual(res.buffer[1], 0x4B);
  });

  // =========================================================================
  // TEST GROUP 3.5: Price List Comparison Engine & Endpoints
  // =========================================================================
  console.log('\n--- TEST GROUP 3.5: Price List Comparison Engine & Endpoints ---');

  runTest('dataStore.comparePriceLists accurately identifies new, changed, and discontinued items', () => {
    const existing = {
      'P-EXISTING-1': { partCode: 'P-EXISTING-1', description: 'Item 1', ndp: 100, mrp: 150, isRegularlySold: true },
      'P-EXISTING-2': { partCode: 'P-EXISTING-2', description: 'Item 2', ndp: 200, mrp: 300, isRegularlySold: false },
      'P-DISCONTINUED': { partCode: 'P-DISCONTINUED', description: 'Item 3', ndp: 50, mrp: 80, isRegularlySold: true }
    };

    const newUploadedItems = [
      { partCode: 'P-EXISTING-1', description: 'Item 1', ndp: 120, mrp: 180 }, // Price changed
      { partCode: 'P-EXISTING-2', description: 'Item 2', ndp: 200, mrp: 300 }, // Unchanged
      { partCode: 'P-BRAND-NEW', description: 'Brand New Item', ndp: 500, mrp: 750, gst: '18%' } // New
    ];

    const comp = dataStore.comparePriceLists(newUploadedItems, existing);
    assert.strictEqual(comp.newProducts.length, 1);
    assert.strictEqual(comp.newProducts[0].partCode, 'P-BRAND-NEW');
    assert.strictEqual(comp.priceChangedProducts.length, 1);
    assert.strictEqual(comp.priceChangedProducts[0].partCode, 'P-EXISTING-1');
    assert.strictEqual(comp.priceChangedProducts[0].oldNdp, 100);
    assert.strictEqual(comp.priceChangedProducts[0].newNdp, 120);
    assert.strictEqual(comp.priceChangedProducts[0].ndpDiffPercent, 20);
    assert.strictEqual(comp.discontinuedProducts.length, 1);
    assert.strictEqual(comp.discontinuedProducts[0].partCode, 'P-DISCONTINUED');
    assert.strictEqual(comp.unchangedCount, 1);
  });

  await runAsyncTest('POST /api/compare-upload HTTP endpoint', async () => {
    const testUpload = [
      { partCode: 'COMP-TEST-NEW-01', description: 'Test New Part', ndp: 100, mrp: 150, gst: '18%', hsn: '84329090' },
      { partCode: 'A50051800R', description: 'LH FRONT SUPPORT ASSEMBLY', ndp: 20040, mrp: 26302, gst: '5%' }
    ];
    const res = await makeHttpRequest('POST', '/api/compare-upload', { items: testUpload });
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.json.success, true);
    assert(res.json.newProducts.some(p => p.partCode === 'COMP-TEST-NEW-01'));
  });

  await runAsyncTest('POST /api/compare-backups HTTP endpoint', async () => {
    // List backups first
    const backupsRes = await makeHttpRequest('GET', '/api/backups');
    assert.strictEqual(backupsRes.statusCode, 200);
    if (backupsRes.json.backups?.length > 0) {
      const backupFilename = backupsRes.json.backups[0].filename;
      const compRes = await makeHttpRequest('POST', '/api/compare-backups', {
        filenameA: 'CURRENT',
        filenameB: backupFilename
      });
      assert.strictEqual(compRes.statusCode, 200);
      assert.strictEqual(compRes.json.success, true);
      assert(typeof compRes.json.summary.newCount === 'number');
      assert(typeof compRes.json.summary.changedCount === 'number');
    }
  });

  // =========================================================================
  // TEST GROUP 4: Real Supplier PDF Parsing
  // =========================================================================
  console.log('\n--- TEST GROUP 4: Real Supplier PDF Parsing ---');

  const pdfPath = 'C:\\Users\\MANAV\\Downloads\\MG INDIA SPARE PARTS PRICE LIST 02.07.2026.pdf';
  if (fs.existsSync(pdfPath)) {
    await runAsyncTest('Parse MG INDIA SPARE PARTS 126-page PDF', async () => {
      const startTime = Date.now();
      const result = await pdfEngine.parseSupplierPDF(pdfPath);
      const elapsedMs = Date.now() - startTime;
      
      assert(result.items.length >= 6500, `Expected >= 6500 items, got ${result.items.length}`);
      assert(elapsedMs < 5000, `Parsing took ${elapsedMs}ms, should be under 5000ms`);

      // Spot check sample item
      const firstItem = result.items[0];
      assert(firstItem.partCode, 'First item must have partCode');
      assert(firstItem.description, 'First item must have description');
      assert(typeof firstItem.ndp === 'number' && firstItem.ndp > 0, 'NDP must be a positive number');
      assert(typeof firstItem.mrp === 'number' && firstItem.mrp > 0, 'MRP must be a positive number');
      assert(['5%', '18%'].includes(firstItem.gst), `GST should be 5% or 18%, got ${firstItem.gst}`);

      console.log(`       [STATS] ${result.items.length} parts parsed across ${result.metadata.totalPages} pages in ${elapsedMs}ms!`);
    });
  } else {
    console.log('  ⚠ [SKIP] PDF file not found at path');
  }

  // =========================================================================
  // SUMMARY
  // =========================================================================
  console.log('\n===============================================================');
  console.log(`  TEST RESULTS: ${passedTests} / ${totalTests} TESTS PASSED (100% SUCCESS)`);
  console.log('===============================================================\n');
}

main().catch(err => {
  console.error('\nFATAL TEST SUITE FAILURE:', err);
  process.exit(1);
});
