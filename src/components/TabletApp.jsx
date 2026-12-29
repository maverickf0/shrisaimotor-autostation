import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Receipt, Search, Camera, Plus, Minus, Trash2, CheckCircle2,
  AlertTriangle, MessageCircle, RefreshCw, ChevronDown, ArrowRight,
  Wrench, Image as ImageIcon, X, FileText, Gauge, Sparkles, Clock, Mic
} from 'lucide-react';
import {
  fetchCatalogData,
  fetchInvoicesApi,
  createInvoiceApi,
  getGeminiStatusApi,
  scanBillImageApi
} from '../api';
import BrandLogo from './BrandLogo';
import VoiceBillingAssistant from './VoiceBillingAssistant';

function getTodayDmy() {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function normalizeTyreText(str) {
  return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function parseGstPercent(gstStr) {
  const n = parseFloat(String(gstStr || '18').replace('%', ''));
  return Number.isNaN(n) ? 18 : n;
}

function formatINR(num) {
  const n = Number(num) || 0;
  return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function compressFileToJpeg(file, maxDim = 1600, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read photo'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve({ dataUrl, mimeType: 'image/jpeg' });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function buildWhatsAppBillUrl(invoice, storeName) {
  const lines = [
    `*${storeName || 'SHRISAIMOTOR'}*`,
    `${invoice.docType === 'ESTIMATE' ? 'Estimate' : 'Tax Bill'}: *${invoice.invoiceNumber}*`,
    `Date: ${invoice.documentDate || getTodayDmy()}`,
    `Customer: ${invoice.customerName || 'Walk-in Customer'}`,
    invoice.vehicleNumber ? `Vehicle: ${invoice.vehicleNumber}` : '',
    '------------------------',
    ...(invoice.items || []).map((it, i) =>
      `${i + 1}. ${it.description || it.partCode} — ${it.qty} × ₹${formatINR(it.rate)} = ₹${formatINR(it.total)}`
    ),
    '------------------------',
    `*Grand Total: ₹${formatINR(invoice.grandTotal)}*`,
    `Payment: ${invoice.paymentMode || 'CASH'}${invoice.docType === 'ESTIMATE' ? ' (Estimate)' : ''}`,
    'Thank you for visiting!'
  ].filter(Boolean);
  const rawDigits = String(invoice.customerPhone || '').replace(/\D/g, '');
  const normalized = (rawDigits.length === 11 && rawDigits.startsWith('0')) ? rawDigits.slice(1) : rawDigits;
  const phone = normalized.length === 10 ? `91${normalized}` : normalized;
  const text = encodeURIComponent(lines.join('\n'));
  return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}

export default function TabletApp() {
  const [activeTab, setActiveTab] = useState('bill'); // 'bill' | 'prices' | 'scan'
  const [catalogData, setCatalogData] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [geminiStatus, setGeminiStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState('');

  // Bill / Estimate draft
  const [docType, setDocType] = useState('BILL'); // 'BILL' | 'ESTIMATE'
  const [cart, setCart] = useState([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [chalanNumber, setChalanNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentMode, setPaymentMode] = useState('CASH');
  const [showMore, setShowMore] = useState(false);
  const [showVoiceModal, setShowVoiceModal] = useState(false);
  const [showRecent, setShowRecent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [savedInvoice, setSavedInvoice] = useState(null);

  // Quick search inside Bill tab
  const [billSearch, setBillSearch] = useState('');
  const [billIncludeMaster, setBillIncludeMaster] = useState(false);

  // Price checker tab
  const [priceSearch, setPriceSearch] = useState('');
  const [priceMode, setPriceMode] = useState('REGULAR'); // 'REGULAR' | 'ALL'
  const priceInputRef = useRef(null);

  // Camera scan tab
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const [scanPreview, setScanPreview] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const [scanResult, setScanResult] = useState(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(t => (t === msg ? '' : t)), 2200);
  };

  const loadAll = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [catRes, invRes, gemRes] = await Promise.all([
        fetchCatalogData(),
        fetchInvoicesApi().catch(() => ({ invoices: [] })),
        getGeminiStatusApi().catch(() => null)
      ]);
      if (catRes?.success) setCatalogData(catRes.data);
      else throw new Error('Could not connect to shop PC database');
      setInvoices(invRes?.invoices || []);
      if (gemRes) setGeminiStatus(gemRes.status || gemRes);
    } catch (err) {
      setLoadError(err.message || 'Cannot reach shop PC. Check Wi-Fi connection.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (activeTab === 'prices') {
      setTimeout(() => priceInputRef.current?.focus(), 120);
    }
  }, [activeTab]);

  const productsArr = useMemo(
    () => Object.values(catalogData?.products || {}),
    [catalogData]
  );

  const regularProductsArr = useMemo(
    () => productsArr.filter(p => Boolean(p?.isRegularlySold)),
    [productsArr]
  );

  const storeName = catalogData?.settings?.storeName || 'SHRISAIMOTOR';

  const filterProducts = (query, includeMaster, limit = 40) => {
    const q = query.trim().toLowerCase();
    const qNorm = normalizeTyreText(q);
    const pool = includeMaster ? productsArr : regularProductsArr;
    if (!q) return pool.slice(0, limit);
    const tokens = q.split(/\s+/).filter(Boolean);
    const out = [];
    for (const p of pool) {
      const hay = `${p.partCode || ''} ${p.description || ''} ${p.brand || ''} ${p.location || ''} ${(p.previousPartCodes || []).join(' ')}`.toLowerCase();
      const hayNorm = normalizeTyreText(`${p.partCode || ''} ${p.description || ''}`);
      const ok =
        tokens.every(t => hay.includes(t) || (normalizeTyreText(t).length >= 3 && hayNorm.includes(normalizeTyreText(t)))) ||
        (qNorm.length >= 3 && hayNorm.includes(qNorm));
      if (ok) {
        out.push(p);
        if (out.length >= limit) break;
      }
    }
    return out;
  };

  const billSuggestions = useMemo(
    () => (billSearch.trim() ? filterProducts(billSearch, billIncludeMaster, 12) : []),
    [billSearch, billIncludeMaster, productsArr, regularProductsArr]
  );

  const priceResults = useMemo(
    () => filterProducts(priceSearch, priceMode === 'ALL', 50),
    [priceSearch, priceMode, productsArr, regularProductsArr]
  );

  const addProductToCart = (prod, switchHint = false) => {
    const isMasterOnly = !Boolean(prod.isRegularlySold);
    const msp = Number(prod.msp ?? prod.tip ?? prod.ndp ?? 0);
    const defaultRate = isMasterOnly ? '' : Number(prod.finalPriceWithTax || prod.mrp || 0);
    setSavedInvoice(null);
    setCart(prev => {
      const idx = prev.findIndex(r => r.partCode && r.partCode === prod.partCode);
      if (idx >= 0) {
        const next = [...prev];
        const qty = (Number(next[idx].qty) || 1) + 1;
        const rateNum = Number(next[idx].rate) || 0;
        next[idx] = { ...next[idx], qty, total: Number((qty * rateNum).toFixed(2)) };
        return next;
      }
      return [
        ...prev,
        {
          id: `${prod.partCode}-${Date.now()}`,
          partCode: prod.partCode || '',
          description: prod.description || prod.partCode || '',
          brand: prod.brand || '',
          qty: 1,
          rate: defaultRate,
          gst: prod.gst || '18%',
          isLabour: false,
          isMasterOnly,
          msp,
          total: defaultRate === '' ? 0 : Number(defaultRate)
        }
      ];
    });
    setBillSearch('');
    setSaveError('');
    if (switchHint) showToast(`Added ${prod.partCode}`);
  };

  const addLabourLine = () => {
    setSavedInvoice(null);
    setCart(prev => [
      ...prev,
      {
        id: `LAB-${Date.now()}`,
        partCode: 'LABOUR',
        description: 'Labour / Fitting Charge',
        brand: 'Service',
        qty: 1,
        rate: '',
        gst: '0%',
        isLabour: true,
        isMasterOnly: false,
        msp: 0,
        total: 0
      }
    ]);
  };

  const updateCartRow = (id, patch) => {
    setCart(prev =>
      prev.map(r => {
        if (r.id !== id) return r;
        const next = { ...r, ...patch };
        const qtyRaw = next.qty === '' ? 0 : Number(next.qty);
        const qty = Number.isNaN(qtyRaw) ? 0 : Math.max(0, qtyRaw);
        const rateNum = next.rate === '' ? 0 : Number(next.rate) || 0;
        next.total = Number((qty * rateNum).toFixed(2));
        return next;
      })
    );
    setSaveError('');
  };

  const removeCartRow = (id) => {
    setCart(prev => prev.filter(r => r.id !== id));
  };

  const totals = useMemo(() => {
    let grand = 0;
    let base = 0;
    let tax = 0;
    for (const r of cart) {
      const qty = Number(r.qty) || 1;
      const rateNum = Number(r.rate) || 0;
      const lineTotal = qty * rateNum;
      const gstPct = parseGstPercent(r.gst);
      const lineBase = gstPct > 0 ? lineTotal / (1 + gstPct / 100) : lineTotal;
      grand += lineTotal;
      base += lineBase;
      tax += lineTotal - lineBase;
    }
    return {
      subtotal: Number(base.toFixed(2)),
      totalTax: Number(tax.toFixed(2)),
      grandTotal: Number(grand.toFixed(2))
    };
  }, [cart]);

  const handleSaveBill = async () => {
    if (cart.length === 0) {
      setSaveError('Add at least 1 item or labour line first.');
      return;
    }
    for (const r of cart) {
      const qtyNum = Number(r.qty);
      if (r.qty === '' || Number.isNaN(qtyNum) || qtyNum <= 0) {
        setSaveError(`Enter a valid quantity (> 0) for "${r.description || r.partCode}".`);
        return;
      }
      const rateNum = r.rate === '' ? 0 : Number(r.rate);
      if (!r.isLabour && r.msp > 0 && rateNum < r.msp - 0.01) {
        setSaveError(`"${r.description || r.partCode}" rate must be at least MSP ₹${formatINR(r.msp)}.`);
        return;
      }
      if (r.rate === '' || Number.isNaN(rateNum) || rateNum <= 0) {
        setSaveError(`Enter a valid rate for "${r.description || r.partCode}".`);
        return;
      }
    }

    setSaving(true);
    setSaveError('');
    try {
      const payload = {
        docType,
        documentDate: getTodayDmy(),
        customerName: customerName.trim() || 'Walk-in Customer',
        customerPhone: customerPhone.trim(),
        customerAddress: customerAddress.trim(),
        vehicleNumber: vehicleNumber.trim().toUpperCase(),
        chalanNumber: chalanNumber.trim(),
        paymentMode,
        paymentStatus: docType === 'ESTIMATE' ? 'ESTIMATE' : (paymentMode === 'CREDIT' ? 'PENDING' : 'PAID'),
        includeBankDetails: true,
        notes: notes.trim() || 'Created from Tablet Counter',
        items: cart.map(r => ({
          partCode: r.partCode || '',
          description: (r.description || r.partCode || '').trim(),
          subDescription: '',
          qty: Number(r.qty) || 1,
          rate: Number(r.rate) || 0,
          gst: r.gst || '18%',
          total: Number(((Number(r.qty) || 1) * (Number(r.rate) || 0)).toFixed(2)),
          isMasterOnly: Boolean(r.isMasterOnly),
          msp: Number(r.msp || 0)
        })),
        subtotal: totals.subtotal,
        totalTax: totals.totalTax,
        grandTotal: totals.grandTotal
      };
      const res = await createInvoiceApi(payload);
      if (!res?.success) throw new Error(res?.error || 'Save failed');
      setSavedInvoice(res.invoice);
      setInvoices(prev => [res.invoice, ...prev]);
      showToast(`${docType === 'ESTIMATE' ? 'Estimate' : 'Bill'} ${res.invoice.invoiceNumber} saved!`);
    } catch (err) {
      setSaveError(err.message || 'Could not save bill');
    } finally {
      setSaving(false);
    }
  };

  const startFreshBill = () => {
    setCart([]);
    setCustomerName('');
    setCustomerPhone('');
    setCustomerAddress('');
    setVehicleNumber('');
    setChalanNumber('');
    setNotes('');
    setPaymentMode('CASH');
    setShowMore(false);
    setSaveError('');
    setSavedInvoice(null);
  };

  const handlePhotoSelected = async (file) => {
    if (!file) return;
    setScanError('');
    setScanResult(null);
    setScanning(true);
    try {
      const { dataUrl, mimeType } = await compressFileToJpeg(file);
      setScanPreview(dataUrl);
      const res = await scanBillImageApi({
        imageBase64: dataUrl,
        mimeType,
        filename: file.name || 'tablet_slip.jpg'
      });
      if (!res?.success) throw new Error(res?.error || 'Scan failed');
      if (res.status) setGeminiStatus(res.status);
      setScanResult({
        customerName: res.extracted?.customerName || '',
        customerPhone: res.extracted?.customerPhone || '',
        customerAddress: res.extracted?.customerAddress || '',
        vehicleNumber: res.extracted?.vehicleNumber || '',
        billNumber: res.extracted?.billNumber || '',
        items: (res.extracted?.items || []).map((it, i) => ({
          ...it,
          _id: `SC-${Date.now()}-${i}`
        }))
      });
    } catch (err) {
      setScanError(err.message || 'Photo scan failed. Check Gemini key on shop PC.');
    } finally {
      setScanning(false);
    }
  };

  const updateScanRow = (id, patch) => {
    setScanResult(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map(it => (it._id === id ? { ...it, ...patch } : it))
      };
    });
  };

  const loadScanIntoBill = (targetDocType = 'BILL') => {
    if (!scanResult) return;
    if (cart.length > 0 && !window.confirm(`Replace ${cart.length} item(s) currently in your bill cart with the scanned items?`)) {
      return;
    }
    setSavedInvoice(null);
    setDocType(targetDocType);
    if (scanResult.customerName) setCustomerName(scanResult.customerName);
    if (scanResult.customerPhone) setCustomerPhone(scanResult.customerPhone);
    if (scanResult.customerAddress) setCustomerAddress(scanResult.customerAddress);
    if (scanResult.vehicleNumber) setVehicleNumber(scanResult.vehicleNumber);
    if (scanResult.billNumber) setNotes(`Ref Slip #${scanResult.billNumber} (Tablet Scan)`);
    setCart(
      scanResult.items.map((it, idx) => {
        const qty = Number(it.qty) > 0 ? Number(it.qty) : 1;
        const rate = it.rate === '' || it.rate === null || it.rate === undefined ? '' : Number(it.rate);
        return {
          id: `SCN-${Date.now()}-${idx}`,
          partCode: it.partCode || '',
          description: it.description || it.partCode || '',
          brand: it.brandHint || '',
          qty,
          rate,
          gst: it.gst || '18%',
          isLabour: false,
          isMasterOnly: Boolean(it.isMasterOnly),
          msp: Number(it.msp || 0),
          total: rate === '' || Number.isNaN(rate) ? 0 : Number((qty * rate).toFixed(2))
        };
      })
    );
    setActiveTab('bill');
    showToast(`Loaded ${scanResult.items.length} scanned items into Bill`);
  };

  const scanTotal = (scanResult?.items || []).reduce(
    (sum, it) => sum + (Number(it.qty) || 0) * (Number(it.rate) || 0),
    0
  );

  const usage = geminiStatus?.usage || {};

  return (
    <div className="min-h-dvh bg-[#F4F3EE] text-zinc-900 flex flex-col font-sans select-none">
      {/* Compact Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-zinc-200 px-4 py-2.5 flex items-center justify-between gap-2 shadow-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandLogo size={32} />
          <div className="min-w-0">
            <div className="text-sm font-black tracking-tight uppercase truncate leading-none">{storeName}</div>
            <div className="text-[11px] font-semibold text-emerald-700 mt-0.5">Counter Tablet Mode</div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {geminiStatus?.configured && (
            <button
              type="button"
              onClick={() => setActiveTab('scan')}
              className="px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-mono font-bold flex items-center gap-1 cursor-pointer"
            >
              <Gauge className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{usage.requestsToday || 0}/{geminiStatus.freeDailyLimit || 250}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowVoiceModal(true)}
            className="h-10 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-extrabold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
            title="Hands-free Voice Billing Assistant (Hinglish / Hindi / English)"
          >
            <Mic className="w-4 h-4" aria-hidden="true" />
            <span>Voice</span>
          </button>
          <button
            type="button"
            onClick={loadAll}
            aria-label="Refresh prices from shop PC"
            className="w-10 h-10 rounded-xl border border-zinc-200 bg-zinc-50 flex items-center justify-center text-zinc-700 active:bg-zinc-200 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-zinc-900 text-white px-4 py-2 rounded-full text-sm font-bold shadow-lg">
          {toast}
        </div>
      )}

      {/* Main Scroll Area */}
      <main className="flex-1 w-full max-w-3xl mx-auto p-3 sm:p-4 pb-28 space-y-3">
        {loadError && (
          <div role="alert" className="bg-red-50 border border-red-300 rounded-2xl p-4 text-sm text-red-900 space-y-2">
            <div className="font-bold flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
              <span>{loadError}</span>
            </div>
            <p className="text-xs text-red-800">Make sure the shop PC is running Shrisaimotor and this tablet is on the same Wi-Fi.</p>
            <button type="button" onClick={loadAll} className="px-4 py-2 bg-red-700 text-white rounded-xl font-bold text-xs cursor-pointer">
              Retry
            </button>
          </div>
        )}

        {/* ================== TAB 1: FAST NEW BILL ================== */}
        {activeTab === 'bill' && (
          <div className="space-y-3">
            {/* Saved Confirmation Card */}
            {savedInvoice ? (
              <div className="bg-white border-2 border-emerald-500 rounded-2xl p-5 text-center space-y-4 shadow-sm">
                <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                <div>
                  <div className="text-xs font-bold uppercase text-emerald-700">
                    {savedInvoice.docType === 'ESTIMATE' ? 'Estimate Saved' : 'Tax Bill Saved'}
                  </div>
                  <div className="text-2xl font-black font-mono text-zinc-900 mt-0.5">{savedInvoice.invoiceNumber}</div>
                  <div className="text-3xl font-black font-mono text-emerald-700 mt-1">₹{formatINR(savedInvoice.grandTotal)}</div>
                  <div className="text-sm text-zinc-600 mt-1">{savedInvoice.customerName} • {savedInvoice.paymentMode}</div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                  <a
                    href={buildWhatsAppBillUrl(savedInvoice, storeName)}
                    target="_blank"
                    rel="noreferrer"
                    className="h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm flex items-center justify-center gap-2"
                  >
                    <MessageCircle className="w-5 h-5" />
                    <span>Share on WhatsApp</span>
                  </a>
                  <button
                    type="button"
                    onClick={startFreshBill}
                    className="h-12 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-5 h-5" />
                    <span>New Bill</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Mode Toggle + Recent */}
                <div className="flex items-center justify-between gap-2">
                  <div className="grid grid-cols-2 bg-zinc-200/80 p-1 rounded-xl flex-1 max-w-xs">
                    <button
                      type="button"
                      onClick={() => setDocType('BILL')}
                      className={`h-10 rounded-lg text-sm font-extrabold cursor-pointer transition-colors ${
                        docType === 'BILL' ? 'bg-zinc-900 text-white shadow-xs' : 'text-zinc-700'
                      }`}
                    >
                      Tax Bill
                    </button>
                    <button
                      type="button"
                      onClick={() => setDocType('ESTIMATE')}
                      className={`h-10 rounded-lg text-sm font-extrabold cursor-pointer transition-colors ${
                        docType === 'ESTIMATE' ? 'bg-amber-600 text-white shadow-xs' : 'text-zinc-700'
                      }`}
                    >
                      Estimate
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowRecent(v => !v)}
                    className="h-10 px-3 rounded-xl bg-white border border-zinc-300 text-xs font-bold text-zinc-800 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Clock className="w-4 h-4 text-zinc-500" />
                    <span>Recent</span>
                  </button>
                </div>

                {showRecent && (
                  <div className="bg-white border border-zinc-200 rounded-2xl p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold uppercase text-zinc-500">Recent Bills & Estimates</span>
                      <button type="button" onClick={() => setShowRecent(false)} className="text-zinc-500 p-1 cursor-pointer">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    {invoices.slice(0, 6).map(inv => (
                      <div key={inv.invoiceNumber} className="flex items-center justify-between gap-2 py-2 border-t border-zinc-100">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-zinc-900 truncate">
                            {inv.invoiceNumber} • {inv.customerName || 'Walk-in'}
                          </div>
                          <div className="text-xs text-zinc-500 font-mono">
                            {inv.documentDate} • ₹{formatINR(inv.grandTotal)}
                          </div>
                        </div>
                        <a
                          href={buildWhatsAppBillUrl(inv, storeName)}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-2 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold flex items-center gap-1 shrink-0"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>Send</span>
                        </a>
                      </div>
                    ))}
                  </div>
                )}

                {/* STEP 1: QUICK ADD ITEMS */}
                <section className="bg-white border border-zinc-200 rounded-2xl p-3.5 space-y-3 shadow-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black uppercase tracking-wide text-zinc-500">1. Add Items</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setBillIncludeMaster(v => !v)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                          billIncludeMaster
                            ? 'bg-amber-100 border-amber-300 text-amber-950'
                            : 'bg-zinc-50 border-zinc-200 text-zinc-600'
                        }`}
                      >
                        {billIncludeMaster ? 'Master ON' : '+ Master MSP'}
                      </button>
                      <button
                        type="button"
                        onClick={addLabourLine}
                        className="px-2.5 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        <span>Labour</span>
                      </button>
                    </div>
                  </div>

                  <div className="relative">
                    <Search className="w-5 h-5 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                    <input
                      type="text"
                      value={billSearch}
                      onChange={(e) => setBillSearch(e.target.value)}
                      placeholder="Type part #, name, or tyre size (155/80R13)..."
                      className="w-full h-12 pl-11 pr-10 bg-zinc-50 border border-zinc-300 rounded-xl text-[15px] font-medium focus:bg-white focus:border-zinc-900"
                    />
                    {billSearch && (
                      <button
                        type="button"
                        onClick={() => setBillSearch('')}
                        aria-label="Clear search"
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-zinc-500 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Quick Tap Results */}
                  {billSearch.trim() && (
                    <div className="border border-zinc-200 rounded-xl divide-y divide-zinc-100 max-h-72 overflow-y-auto bg-white shadow-sm">
                      {billSuggestions.length === 0 ? (
                        <div className="p-4 text-center text-sm text-zinc-500">
                          No match in {billIncludeMaster ? 'Catalog' : 'Regular Store'}.
                          {!billIncludeMaster && (
                            <button
                              type="button"
                              onClick={() => setBillIncludeMaster(true)}
                              className="ml-2 text-amber-800 font-bold underline cursor-pointer"
                            >
                              Search Master
                            </button>
                          )}
                        </div>
                      ) : (
                        billSuggestions.map(p => {
                          const isMasterOnly = !Boolean(p.isRegularlySold);
                          const msp = Number(p.msp ?? p.tip ?? p.ndp ?? 0);
                          return (
                            <button
                              key={p.partCode}
                              type="button"
                              onClick={() => addProductToCart(p)}
                              className="w-full px-3.5 py-3 text-left flex items-center justify-between gap-3 active:bg-emerald-50 hover:bg-zinc-50 cursor-pointer"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono text-xs font-extrabold text-zinc-900">{p.partCode}</span>
                                  {isMasterOnly && (
                                    <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">Master</span>
                                  )}
                                </div>
                                <div className="text-sm text-zinc-700 truncate">{p.description}</div>
                              </div>
                              <div className="text-right shrink-0">
                                {isMasterOnly ? (
                                  <div className="text-xs font-mono font-bold text-amber-800">MSP ₹{formatINR(msp)}</div>
                                ) : (
                                  <div className="text-base font-mono font-black text-emerald-700">₹{formatINR(p.finalPriceWithTax || p.mrp || 0)}</div>
                                )}
                                <div className="text-[11px] text-zinc-400">Tap to add</div>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}

                  {/* Cart Items */}
                  {cart.length === 0 ? (
                    <div className="py-6 text-center text-sm text-zinc-400 border border-dashed border-zinc-200 rounded-xl">
                      No items yet — search above, tap <strong>Scan</strong> for a paper slip, or tap <strong>Prices</strong>.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {cart.map(r => {
                        const rateNum = r.rate === '' ? 0 : Number(r.rate);
                        const belowMsp = r.isMasterOnly && !r.isLabour && r.msp > 0 && r.rate !== '' && rateNum < r.msp;
                        return (
                          <div
                            key={r.id}
                            className={`p-3 rounded-xl border space-y-2.5 ${
                              belowMsp ? 'bg-red-50 border-red-300' : r.isMasterOnly ? 'bg-amber-50/40 border-amber-300' : 'bg-zinc-50/80 border-zinc-200'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {r.partCode && <span className="font-mono text-xs font-black text-zinc-700">{r.partCode}</span>}
                                  {r.isMasterOnly && (
                                    <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-200 text-amber-950">
                                      Min MSP ₹{formatINR(r.msp)}
                                    </span>
                                  )}
                                  {r.isLabour && (
                                    <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-900">Service</span>
                                  )}
                                </div>
                                <input
                                  type="text"
                                  value={r.description}
                                  onChange={(e) => updateCartRow(r.id, { description: e.target.value })}
                                  className="w-full mt-1 bg-transparent text-sm font-bold text-zinc-900 focus:bg-white focus:px-2 rounded"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => removeCartRow(r.id)}
                                aria-label="Remove item"
                                className="w-9 h-9 rounded-lg text-zinc-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center shrink-0 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="flex items-center justify-between gap-2">
                              {/* Qty Stepper */}
                              <div className="flex items-center bg-white border border-zinc-300 rounded-xl overflow-hidden">
                                <button
                                  type="button"
                                  onClick={() => updateCartRow(r.id, { qty: Math.max(1, (Number(r.qty) || 1) - 1) })}
                                  aria-label="Decrease quantity"
                                  className="w-10 h-10 flex items-center justify-center text-zinc-700 active:bg-zinc-100 cursor-pointer"
                                >
                                  <Minus className="w-4 h-4" />
                                </button>
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  value={r.qty}
                                  onChange={(e) => updateCartRow(r.id, { qty: e.target.value })}
                                  className="w-12 h-10 text-center font-mono font-black text-sm border-x border-zinc-200"
                                />
                                <button
                                  type="button"
                                  onClick={() => updateCartRow(r.id, { qty: (Number(r.qty) || 1) + 1 })}
                                  aria-label="Increase quantity"
                                  className="w-10 h-10 flex items-center justify-center text-zinc-700 active:bg-zinc-100 cursor-pointer"
                                >
                                  <Plus className="w-4 h-4" />
                                </button>
                              </div>

                              {/* Editable Rate */}
                              <div className="flex items-center gap-1.5 flex-1 justify-end">
                                <span className="text-xs font-bold text-zinc-500">₹</span>
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  placeholder={r.isMasterOnly ? `≥ ${Math.ceil(r.msp)}` : 'Rate'}
                                  value={r.rate}
                                  onChange={(e) => updateCartRow(r.id, { rate: e.target.value })}
                                  className={`w-28 h-10 px-2.5 text-right font-mono font-black text-sm rounded-xl border ${
                                    belowMsp ? 'bg-white border-red-500 text-red-700' : 'bg-white border-zinc-300 text-zinc-900'
                                  }`}
                                />
                              </div>

                              <div className="text-right min-w-[78px] font-mono font-black text-sm text-zinc-900">
                                ₹{formatINR(r.total)}
                              </div>
                            </div>

                            {belowMsp && (
                              <div className="text-xs font-bold text-red-700">
                                Below MSP (₹{formatINR(r.msp)}) — increase rate to save.
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* STEP 2: CUSTOMER (OPTIONAL) */}
                <section className="bg-white border border-zinc-200 rounded-2xl p-3.5 space-y-3 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wide text-zinc-500">2. Customer (Optional)</span>
                    <button
                      type="button"
                      onClick={() => setShowMore(v => !v)}
                      className="text-xs font-bold text-blue-700 flex items-center gap-1 cursor-pointer"
                    >
                      <span>{showMore ? 'Hide Details' : '+ More Details'}</span>
                      <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showMore ? 'rotate-180' : ''}`} />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Customer Name (blank = Walk-in)"
                      className="h-12 px-3.5 bg-zinc-50 border border-zinc-300 rounded-xl text-[15px] focus:bg-white focus:border-zinc-900"
                    />
                    <input
                      type="tel"
                      inputMode="tel"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="Phone Number (for WhatsApp)"
                      className="h-12 px-3.5 bg-zinc-50 border border-zinc-300 rounded-xl text-[15px] font-mono focus:bg-white focus:border-zinc-900"
                    />
                  </div>
                  {showMore && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      <input
                        type="text"
                        value={vehicleNumber}
                        onChange={(e) => setVehicleNumber(e.target.value)}
                        placeholder="Vehicle # (e.g. MP 09 AB 4421)"
                        className="h-11 px-3.5 bg-zinc-50 border border-zinc-300 rounded-xl text-sm font-mono uppercase"
                      />
                      <input
                        type="text"
                        value={chalanNumber}
                        onChange={(e) => setChalanNumber(e.target.value)}
                        placeholder="Chalan # (internal)"
                        className="h-11 px-3.5 bg-zinc-50 border border-zinc-300 rounded-xl text-sm font-mono uppercase"
                      />
                      <input
                        type="text"
                        value={customerAddress}
                        onChange={(e) => setCustomerAddress(e.target.value)}
                        placeholder="Address / Village"
                        className="h-11 px-3.5 bg-zinc-50 border border-zinc-300 rounded-xl text-sm sm:col-span-2"
                      />
                      <input
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Remarks / notes"
                        className="h-11 px-3.5 bg-zinc-50 border border-zinc-300 rounded-xl text-sm sm:col-span-2"
                      />
                    </div>
                  )}
                </section>

                {/* STEP 3: PAYMENT & SAVE */}
                <section className="bg-white border border-zinc-200 rounded-2xl p-3.5 space-y-3 shadow-xs">
                  <span className="text-xs font-black uppercase tracking-wide text-zinc-500 block">3. Payment & Save</span>
                  <div className="grid grid-cols-4 gap-2">
                    {['CASH', 'UPI', 'CARD', 'CREDIT'].map(m => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPaymentMode(m)}
                        className={`h-11 rounded-xl text-xs font-black border cursor-pointer transition-colors ${
                          paymentMode === m
                            ? 'bg-zinc-900 text-white border-zinc-900'
                            : 'bg-zinc-50 text-zinc-700 border-zinc-200'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>

                  {saveError && (
                    <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-300 text-sm font-bold text-red-800">
                      {saveError}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-sm text-zinc-600 font-mono pt-1">
                    <span>Base ₹{formatINR(totals.subtotal)} • GST ₹{formatINR(totals.totalTax)}</span>
                    <span className="text-xl font-black text-zinc-900">₹{formatINR(totals.grandTotal)}</span>
                  </div>

                  <button
                    type="button"
                    disabled={saving || cart.length === 0}
                    onClick={handleSaveBill}
                    className={`w-full h-14 rounded-2xl text-white font-black text-base shadow-sm cursor-pointer disabled:opacity-45 transition-colors ${
                      docType === 'ESTIMATE' ? 'bg-amber-600 active:bg-amber-700' : 'bg-emerald-700 active:bg-emerald-800'
                    }`}
                  >
                    {saving
                      ? 'Saving...'
                      : `Save ${docType === 'ESTIMATE' ? 'Estimate' : 'Tax Bill'} • ₹${formatINR(totals.grandTotal)}`}
                  </button>
                </section>
              </>
            )}
          </div>
        )}

        {/* ================== TAB 2: QUICK PRICE CHECKER ================== */}
        {activeTab === 'prices' && (
          <div className="space-y-3">
            <div className="bg-white border border-zinc-200 rounded-2xl p-3 space-y-2.5 shadow-xs">
              <div className="relative">
                <Search className="w-5 h-5 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  ref={priceInputRef}
                  type="text"
                  value={priceSearch}
                  onChange={(e) => setPriceSearch(e.target.value)}
                  placeholder="Search part #, name, brand, or tyre size..."
                  className="w-full h-12 pl-11 pr-10 bg-zinc-50 border border-zinc-300 rounded-xl text-[15px] font-medium focus:bg-white focus:border-zinc-900"
                />
                {priceSearch && (
                  <button
                    type="button"
                    onClick={() => setPriceSearch('')}
                    aria-label="Clear price search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-zinc-500 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="grid grid-cols-2 bg-zinc-100 p-1 rounded-xl flex-1 max-w-xs">
                  <button
                    type="button"
                    onClick={() => setPriceMode('REGULAR')}
                    className={`h-9 rounded-lg text-xs font-extrabold cursor-pointer ${
                      priceMode === 'REGULAR' ? 'bg-zinc-900 text-white' : 'text-zinc-600'
                    }`}
                  >
                    Regular ({regularProductsArr.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPriceMode('ALL')}
                    className={`h-9 rounded-lg text-xs font-extrabold cursor-pointer ${
                      priceMode === 'ALL' ? 'bg-amber-600 text-white' : 'text-zinc-600'
                    }`}
                  >
                    Master ({productsArr.length})
                  </button>
                </div>
                <span className="text-xs font-mono text-zinc-500">{priceResults.length} shown</span>
              </div>
            </div>

            <div className="space-y-2">
              {priceResults.map(p => {
                const isMasterOnly = !Boolean(p.isRegularlySold);
                const msp = Number(p.msp ?? p.tip ?? p.ndp ?? 0);
                const sell = Number(p.finalPriceWithTax || p.mrp || 0);
                return (
                  <div
                    key={p.partCode}
                    className={`bg-white border rounded-2xl p-3.5 flex items-center justify-between gap-3 ${
                      isMasterOnly ? 'border-amber-300' : 'border-zinc-200'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-xs font-black text-zinc-900">{p.partCode}</span>
                        {p.brand && (
                          <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-700">{p.brand}</span>
                        )}
                        {p.location && (
                          <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-blue-50 text-blue-800">{p.location}</span>
                        )}
                        {isMasterOnly && (
                          <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">Master Only</span>
                        )}
                      </div>
                      <div className="text-sm font-semibold text-zinc-800 mt-1 line-clamp-2">{p.description}</div>
                      <div className="text-xs font-mono text-zinc-500 mt-1">
                        MRP ₹{formatINR(p.mrp || 0)} • GST {p.gst || '18%'}
                      </div>
                    </div>

                    <div className="text-right shrink-0 space-y-2">
                      {isMasterOnly ? (
                        <div>
                          <div className="text-[11px] font-bold text-amber-800">Min MSP</div>
                          <div className="text-lg font-mono font-black text-amber-900">₹{formatINR(msp)}</div>
                        </div>
                      ) : (
                        <div className="text-xl font-mono font-black text-emerald-700">₹{formatINR(sell)}</div>
                      )}
                      <button
                        type="button"
                        onClick={() => addProductToCart(p, true)}
                        className="h-9 px-3.5 rounded-xl bg-zinc-900 active:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 ml-auto cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================== TAB 3: TABLET CAMERA SLIP SCAN ================== */}
        {activeTab === 'scan' && (
          <div className="space-y-3">
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                handlePhotoSelected(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                handlePhotoSelected(e.target.files?.[0]);
                e.target.value = '';
              }}
            />

            <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3 shadow-xs">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-emerald-700" />
                <div>
                  <div className="text-base font-black text-zinc-900">Snap Handwritten Paper Slip</div>
                  <div className="text-xs text-zinc-500">Auto-reads Hindi/English • Auto-fills catalog rates &amp; totals</div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => cameraInputRef.current?.click()}
                  className="h-14 rounded-2xl bg-zinc-900 active:bg-zinc-800 text-white font-black text-base flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
                >
                  <Camera className="w-5 h-5 text-emerald-400" />
                  <span>{scanning ? 'Reading Slip...' : 'Take Photo'}</span>
                </button>
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => galleryInputRef.current?.click()}
                  className="h-14 rounded-2xl bg-zinc-100 active:bg-zinc-200 text-zinc-900 border border-zinc-300 font-bold text-base flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
                >
                  <ImageIcon className="w-5 h-5 text-zinc-600" />
                  <span>Choose Photo</span>
                </button>
              </div>

              {scanError && (
                <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-300 text-sm font-bold text-red-800">
                  {scanError}
                </div>
              )}

              {scanPreview && (
                <img
                  src={scanPreview}
                  alt="Scanned slip preview"
                  className="w-full max-h-60 object-contain rounded-xl border border-zinc-200 bg-zinc-950"
                />
              )}
            </div>

            {scanning && (
              <div className="bg-white border border-zinc-200 rounded-2xl p-6 text-center space-y-2">
                <RefreshCw className="w-8 h-8 animate-spin text-emerald-700 mx-auto" />
                <div className="text-sm font-bold text-zinc-800">Reading slip with Gemini 3.5 Flash-Lite...</div>
              </div>
            )}

            {scanResult && !scanning && (
              <div className="bg-white border border-zinc-200 rounded-2xl p-3.5 space-y-3 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-black text-zinc-900">
                    Found {scanResult.items.length} item(s)
                  </div>
                  <div className="text-base font-mono font-black text-emerald-700">₹{formatINR(scanTotal)}</div>
                </div>

                {(scanResult.customerName || scanResult.customerPhone) && (
                  <div className="text-xs font-semibold bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-2 text-zinc-700">
                    {scanResult.customerName || 'Walk-in'} {scanResult.customerPhone ? `• ${scanResult.customerPhone}` : ''}
                    {scanResult.vehicleNumber ? ` • ${scanResult.vehicleNumber}` : ''}
                  </div>
                )}

                <div className="space-y-2">
                  {scanResult.items.map(it => (
                    <div key={it._id} className="p-3 bg-zinc-50 border border-zinc-200 rounded-xl space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-zinc-900 truncate">{it.description || it.partCode}</span>
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded shrink-0 ${
                          it.matchType === 'REGULAR'
                            ? 'bg-emerald-100 text-emerald-900'
                            : it.matchType === 'MASTER_ONLY'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-zinc-200 text-zinc-700'
                        }`}>
                          {it.matchSource === 'ALIAS' ? 'Saved Alias' : it.matchType === 'REGULAR' ? 'Matched' : it.matchType === 'MASTER_ONLY' ? 'Master' : 'Custom'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-zinc-500">Qty</span>
                          <input
                            type="number"
                            inputMode="decimal"
                            value={it.qty}
                            onChange={(e) => updateScanRow(it._id, { qty: e.target.value })}
                            className="w-16 h-9 px-2 bg-white border border-zinc-300 rounded-lg font-mono font-bold text-center text-sm"
                          />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-zinc-500">₹</span>
                          <input
                            type="number"
                            inputMode="decimal"
                            value={it.rate ?? ''}
                            onChange={(e) => updateScanRow(it._id, { rate: e.target.value })}
                            className="w-24 h-9 px-2 bg-white border border-zinc-300 rounded-lg font-mono font-bold text-right text-sm"
                          />
                        </div>
                        {it.catalogRate && Number(it.rate) !== Number(it.catalogRate) && (
                          <button
                            type="button"
                            onClick={() => updateScanRow(it._id, { rate: it.catalogRate })}
                            className="px-2 py-1 rounded bg-emerald-50 border border-emerald-300 text-emerald-800 text-[11px] font-bold cursor-pointer"
                          >
                            Use ₹{formatINR(it.catalogRate)}
                          </button>
                        )}
                        {it.isMasterOnly && it.msp > 0 && (
                          <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            Number(it.rate) > 0 && Number(it.rate) < it.msp ? 'bg-red-100 text-red-800 border border-red-300' : 'bg-amber-100 text-amber-900 border border-amber-300'
                          }`}>
                            MSP ₹{formatINR(it.msp)}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => loadScanIntoBill('ESTIMATE')}
                    className="h-12 rounded-xl bg-amber-100 border border-amber-300 text-amber-950 font-extrabold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-4 h-4" />
                    <span>As Estimate</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => loadScanIntoBill('BILL')}
                    className="h-12 rounded-xl bg-emerald-700 text-white font-extrabold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>Load into Bill</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Fixed Thumb-Friendly Bottom Tab Bar */}
      <nav
        aria-label="Tablet counter navigation"
        className="fixed bottom-0 inset-x-0 z-40 bg-white border-t border-zinc-200 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.06)]"
      >
        <div className="max-w-3xl mx-auto grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('bill')}
            className={`relative h-14 rounded-2xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
              activeTab === 'bill' ? 'bg-zinc-900 text-white' : 'text-zinc-600 active:bg-zinc-100'
            }`}
          >
            <Receipt className="w-5 h-5" aria-hidden="true" />
            <span className="text-xs font-extrabold">New Bill</span>
            {cart.length > 0 && (
              <span className="absolute top-1.5 right-4 min-w-[20px] h-5 px-1 rounded-full bg-emerald-600 text-white text-[11px] font-mono font-black flex items-center justify-center">
                {cart.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('prices')}
            className={`h-14 rounded-2xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
              activeTab === 'prices' ? 'bg-zinc-900 text-white' : 'text-zinc-600 active:bg-zinc-100'
            }`}
          >
            <Search className="w-5 h-5" aria-hidden="true" />
            <span className="text-xs font-extrabold">Prices</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('scan')}
            className={`h-14 rounded-2xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
              activeTab === 'scan' ? 'bg-emerald-700 text-white' : 'text-zinc-600 active:bg-zinc-100'
            }`}
          >
            <Camera className="w-5 h-5" aria-hidden="true" />
            <span className="text-xs font-extrabold">Scan</span>
          </button>
        </div>
      </nav>

      <VoiceBillingAssistant
        isOpen={showVoiceModal}
        onClose={() => setShowVoiceModal(false)}
        allProducts={catalogData?.products || {}}
        settings={catalogData?.settings || {}}
        onCatalogUpdated={loadAll}
        onLoadIntoBill={(draft) => {
          setSavedInvoice(null);
          setDocType(draft.docType === 'ESTIMATE' ? 'ESTIMATE' : 'BILL');
          if (draft.customerName) setCustomerName(draft.customerName);
          if (draft.customerPhone) setCustomerPhone(draft.customerPhone);
          if (draft.vehicleNumber) setVehicleNumber(draft.vehicleNumber);
          setNotes(draft.notes || 'Created via Voice Billing Assistant');
          setCart(
            (draft.items || []).map((it, idx) => ({
              id: `VOC-${Date.now()}-${idx}`,
              partCode: it.partCode || '',
              description: it.description || it.partCode || '',
              brand: '',
              qty: Number(it.qty) > 0 ? Number(it.qty) : 1,
              rate: Number(it.rate) || 0,
              gst: it.gst || '18%',
              isLabour: false,
              isMasterOnly: Boolean(it.isMasterOnly),
              msp: Number(it.msp || 0),
              total: Number(((Number(it.qty) || 1) * (Number(it.rate) || 0)).toFixed(2))
            }))
          );
          setActiveTab('bill');
          showToast(`Voice bill loaded (${(draft.items || []).length} items)`);
        }}
      />
    </div>
  );
}
