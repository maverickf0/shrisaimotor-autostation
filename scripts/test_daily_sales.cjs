'use strict';

/**
 * Isolated Feature Test Suite: Daily Sales & Cash Review
 *
 * Tests src/utils/salesLedger.js math + electron/server.cjs endpoints
 * using a temporary AUTOSTATION_DATA_DIR (never touches live shop DB).
 *
 * Usage: node scripts/test_daily_sales.cjs
 */

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const REPO_ROOT = path.resolve(__dirname, '..');
const TEMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ssm_daily_sales_test_'));
process.env.AUTOSTATION_DATA_DIR = TEMP_DIR;

const serverModule = require(path.join(REPO_ROOT, 'electron/server.cjs'));
const PORT = 4396;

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

function resetDb() {
  const db = {
    settings: { storeName: 'Test Store', calculationMode: 'TIP_MARKUP', defaultProfitPercent: 10 },
    products: {},
    invoices: [
      {
        invoiceNumber: 'INV-2026-0001',
        docType: 'BILL',
        documentDate: '30/12/2026',
        createdAt: '2026-12-30T05:00:00.000Z',
        customerName: 'Ramesh',
        grandTotal: 1500,
        paymentMode: 'CASH',
        paymentStatus: 'PAID'
      },
      {
        invoiceNumber: 'INV-2026-0002',
        docType: 'BILL',
        documentDate: '30/12/2026',
        createdAt: '2026-12-30T06:00:00.000Z',
        customerName: 'Suresh',
        grandTotal: 2000,
        paymentMode: 'UPI',
        paymentStatus: 'PAID'
      },
      {
        invoiceNumber: 'INV-2026-0003',
        docType: 'BILL',
        documentDate: '29/12/2026',
        createdAt: '2026-12-29T07:00:00.000Z',
        customerName: 'Mahesh',
        grandTotal: 3500,
        paymentMode: 'CREDIT',
        paymentStatus: 'CREDIT'
      },
      {
        invoiceNumber: 'EST-2026-0001',
        docType: 'ESTIMATE',
        documentDate: '30/12/2026',
        createdAt: '2026-12-30T04:00:00.000Z',
        customerName: 'Ramesh',
        grandTotal: 1500,
        paymentMode: 'CASH',
        paymentStatus: 'ESTIMATE',
        convertedToBill: 'INV-2026-0001'
      },
      {
        invoiceNumber: 'EST-2026-0002',
        docType: 'ESTIMATE',
        documentDate: '30/12/2026',
        createdAt: '2026-12-30T08:00:00.000Z',
        customerName: 'Open Est',
        grandTotal: 800,
        paymentMode: 'CASH',
        paymentStatus: 'ESTIMATE'
      }
    ],
    batterySales: [
      {
        saleId: 'BAT-1',
        chalanNumber: 'CH-10',
        saleDate: '30/12/2026',
        createdAt: '2026-12-30T09:00:00.000Z',
        customerName: 'Converted Bat',
        grandTotal: 6000,
        convertedToBill: 'INV-2026-0002'
      },
      {
        saleId: 'BAT-2',
        chalanNumber: 'CH-11',
        saleDate: '29/12/2026',
        createdAt: '2026-12-29T10:00:00.000Z',
        customerName: 'Legacy Bat',
        batteries: [{ paidAmount: 4200 }, { paidAmount: 800 }],
        otherItemsTotal: 250
      }
    ],
    quotations: [
      {
        quoteNumber: 'QT-2026-0001',
        quoteDate: '30/12/2026',
        createdAt: '2026-12-30T10:00:00.000Z',
        customerName: 'Quote Guy',
        grandTotal: 12000
      }
    ],
    dailyCashEntries: []
  };
  fs.writeFileSync(path.join(TEMP_DIR, 'price_master_db.json'), JSON.stringify(db, null, 2));
  return db;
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
  console.log(' DAILY SALES & CASH REVIEW FEATURE TEST SUITE');
  console.log('===================================================================');

  const ledgerSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/utils/salesLedger.js'), 'utf8');
  const tmpLedgerMjs = path.join(TEMP_DIR, 'salesLedger.mjs');
  fs.writeFileSync(tmpLedgerMjs, ledgerSrc);
  const ledger = await import(pathToFileURL(tmpLedgerMjs).href);
  let srv = null;

  try {
    if (typeof serverModule.startServer === 'function') {
      srv = await serverModule.startServer(PORT);
    } else if (serverModule.listen) {
      srv = await new Promise(res => {
        const s = serverModule.listen(PORT, '127.0.0.1', () => res(s));
      });
    }

    const db = resetDb();
    const entries = ledger.normalizeLedgerEntries(db);

    await test('Ledger/Date', 'Parses DD/MM/YYYY and YYYY-MM-DD cleanly without shifting', () => {
      assert.strictEqual(ledger.parseDocDateToIso('30/12/2026'), '2026-12-30');
      assert.strictEqual(ledger.parseDocDateToIso('2026-12-29'), '2026-12-29');
      assert.strictEqual(ledger.parseDocDateToIso('5/1/2026'), '2026-01-05');
      assert.strictEqual(ledger.shiftIsoDate('2026-12-30', -1), '2026-12-29');
      return 'Date parsing & shifting exact';
    });

    await test('Ledger/Dedupe', 'Default include (Bills+Estimates+Chalans) skips converted EST & CHALAN to prevent double-counting', () => {
      const s = ledger.computeLedgerSummary(entries, {
        includeTypes: ledger.DEFAULT_INCLUDE_TYPES,
        fromIso: '2026-12-30',
        toIso: '2026-12-30'
      });
      // Today active: INV-1 (1500 CASH) + INV-2 (2000 UPI) + EST-2 (800 CASH). EST-1 & BAT-1 skipped! QT-1 excluded!
      assert.strictEqual(s.totalSale, 4300);
      assert.strictEqual(s.totalCount, 3);
      assert.strictEqual(s.skippedConvertedCount, 2);
      assert.strictEqual(s.cashTotal, 2300);
      assert.strictEqual(s.upiTotal, 2000);
      assert.strictEqual(s.unverifiedCount, 3);
      return `total=₹${s.totalSale}, skipped=${s.skippedConvertedCount}, cash=₹${s.cashTotal}, upi=₹${s.upiTotal}`;
    });

    await test('Ledger/Quotations', 'Toggling Quotations ON adds Quote total without counting it as paid cash', () => {
      const s = ledger.computeLedgerSummary(entries, {
        includeTypes: { ...ledger.DEFAULT_INCLUDE_TYPES, QUOTATION: true },
        fromIso: '2026-12-30',
        toIso: '2026-12-30'
      });
      assert.strictEqual(s.totalSale, 16300);
      assert.strictEqual(s.paidTotal, 4300);
      assert.strictEqual(s.totalCount, 4);
      return `total=₹${s.totalSale}, paid=₹${s.paidTotal}`;
    });

    await test('Ledger/LegacyChalan', 'Legacy Battery Chalan without grandTotal sums batteries + otherItemsTotal', () => {
      const s = ledger.computeLedgerSummary(entries, {
        includeTypes: ledger.DEFAULT_INCLUDE_TYPES,
        fromIso: '2026-12-29',
        toIso: '2026-12-29'
      });
      // INV-3 (3500 CREDIT) + BAT-2 (4200 + 800 + 250 = 5250 CASH)
      assert.strictEqual(s.totalSale, 8750);
      assert.strictEqual(s.creditPendingTotal, 3500);
      assert.strictEqual(s.cashTotal, 5250);
      return `total=₹${s.totalSale}, credit=₹${s.creditPendingTotal}, cash=₹${s.cashTotal}`;
    });

    await test('Ledger/ByDayAndCash', 'Date range groups by day newest-first & computes net cash in drawer with Debit/Credit', () => {
      const s = ledger.computeLedgerSummary(entries, {
        includeTypes: ledger.DEFAULT_INCLUDE_TYPES,
        fromIso: '2026-12-29',
        toIso: '2026-12-30',
        cashEntries: [
          { id: 'c1', dateIso: '2026-12-30', direction: 'DEBIT', amount: 500, paymentMode: 'CASH', note: 'Returned change' },
          { id: 'c2', dateIso: '2026-12-30', direction: 'CREDIT', amount: 1000, paymentMode: 'CASH', note: 'Old udhar received' },
          { id: 'c3', dateIso: '2026-12-30', direction: 'DEBIT', amount: 200, paymentMode: 'UPI', note: 'UPI refund' }
        ]
      });
      assert.strictEqual(s.totalSale, 13050);
      assert.strictEqual(s.byDay.length, 2);
      assert.strictEqual(s.byDay[0].dateIso, '2026-12-30');
      assert.strictEqual(s.byDay[1].dateIso, '2026-12-29');
      assert.strictEqual(s.manualCreditTotal, 1000);
      assert.strictEqual(s.manualDebitTotal, 700);
      // Cash total = 2300 (30th) + 5250 (29th) = 7550; +1000 cash Cr - 500 cash Dr = 8050
      assert.strictEqual(s.netCashInDrawer, 8050);
      return `2-day total=₹${s.totalSale}, drawer=₹${s.netCashInDrawer}`;
    });

    await test('API/Verify', 'POST /api/daily-sales/verify works for BILL, CHALAN, QUOTATION and validates bad inputs', async () => {
      const b = await api('POST', '/api/daily-sales/verify', {
        kind: 'BILL', id: 'INV-2026-0001', verified: true, note: 'Cash counted', paymentMode: 'CASH', paymentStatus: 'PAID'
      });
      assert.strictEqual(b.status, 200);
      assert.strictEqual(b.json.record.paymentVerified, true);
      assert.strictEqual(b.json.record.verifiedNote, 'Cash counted');

      const c = await api('POST', '/api/daily-sales/verify', { kind: 'CHALAN', id: 'BAT-2', verified: true });
      assert.strictEqual(c.status, 200);
      assert.strictEqual(c.json.record.paymentVerified, true);

      const q = await api('POST', '/api/daily-sales/verify', { kind: 'QUOTATION', id: 'QT-2026-0001', verified: true });
      assert.strictEqual(q.status, 200);

      const badKind = await api('POST', '/api/daily-sales/verify', { kind: 'BOGUS', id: 'X', verified: true });
      assert.strictEqual(badKind.status, 400);
      const missing = await api('POST', '/api/daily-sales/verify', { kind: 'BILL', id: 'INV-NOPE', verified: true });
      assert.strictEqual(missing.status, 404);
      const badMode = await api('POST', '/api/daily-sales/verify', { kind: 'BILL', id: 'INV-2026-0001', verified: true, paymentMode: 'CRYPTO' });
      assert.strictEqual(badMode.status, 400);
      return 'All 3 types verified + bad kind/id/mode blocked';
    });

    await test('API/CashLedger', 'POST/GET/DELETE /api/daily-cash-entries persists Debit/Credit & rejects invalid amounts', async () => {
      const badAmt = await api('POST', '/api/daily-cash-entries', { date: '2026-12-30', direction: 'DEBIT', amount: -50, paymentMode: 'CASH' });
      assert.strictEqual(badAmt.status, 400);
      const badDir = await api('POST', '/api/daily-cash-entries', { date: '2026-12-30', direction: 'SIDEWAYS', amount: 100, paymentMode: 'CASH' });
      assert.strictEqual(badDir.status, 400);

      const addRes = await api('POST', '/api/daily-cash-entries', {
        date: '30/12/2026', direction: 'DEBIT', amount: 250, paymentMode: 'CASH', note: 'Returned change'
      });
      assert.strictEqual(addRes.status, 200);
      assert.strictEqual(addRes.json.entry.dateIso, '2026-12-30');
      const id = addRes.json.entry.id;

      const listRes = await api('GET', '/api/daily-cash-entries');
      assert.strictEqual(listRes.status, 200);
      assert.strictEqual(listRes.json.entries.length, 1);

      const delRes = await api('DELETE', `/api/daily-cash-entries?id=${encodeURIComponent(id)}`);
      assert.strictEqual(delRes.status, 200);
      assert.strictEqual(delRes.json.entries.length, 0);
      return 'CRUD + DD/MM/YYYY normalize + validation passed';
    });

    await test('Security/OwnerOnly', 'App.jsx gates header total & DailySalesView to isOwner only', () => {
      const appSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/App.jsx'), 'utf8');
      assert.ok(appSrc.includes('isOwner && todaySalesSummary && ('));
      assert.ok(appSrc.includes('isOwner && visitedModules.sales && ('));
      assert.ok(appSrc.includes("if (stationModule === 'sales') activateModule('spares');"));
      return 'Staff mode hides totals & redirects away from sales view';
    });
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
