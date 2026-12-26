import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Camera, X, Upload, Gauge, KeyRound, CheckCircle2, AlertTriangle,
  ExternalLink, RefreshCw, Plus, Trash2, ZoomIn, ZoomOut, ArrowRight,
  Search, Link2, BookmarkCheck
} from 'lucide-react';
import {
  getGeminiStatusApi,
  saveGeminiConfigApi,
  testGeminiKeyApi,
  scanBillImageApi,
  resetGeminiUsageApi,
  getGeminiAliasesApi,
  saveGeminiAliasApi,
  deleteGeminiAliasApi
} from '../api';
import { backdropCloseProps } from '../utils/modalHelper';
import { formatExactCurrency } from '../utils/pricing';

function resizeImageToJpegBase64(fileOrBlob, maxDim = 1280, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const dataUrl = reader.result;
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve({ dataUrl: compressed, mimeType: 'image/jpeg' });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(fileOrBlob);
  });
}

export default function PhotoToBillModal({ isOpen, onClose, onLoadIntoBill, onLoadIntoChalan, allProducts = {} }) {
  const [tab, setTab] = useState('scan'); // 'scan' | 'aliases' | 'limits' | 'setup'
  const [status, setStatus] = useState(null);
  const [loadingStatus, setLoadingStatus] = useState(false);

  // Saved aliases state
  const [aliases, setAliases] = useState([]);
  const [loadingAliases, setLoadingAliases] = useState(false);
  const [aliasSearch, setAliasSearch] = useState('');

  // Inline catalog picker state
  const [pickerRowIdx, setPickerRowIdx] = useState(null);
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerRemember, setPickerRemember] = useState(true);
  const [savingAlias, setSavingAlias] = useState(false);
  const [pickerNotice, setPickerNotice] = useState('');

  // Setup state
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [modelInput, setModelInput] = useState('gemini-3.5-flash-lite');
  const [dailyLimitInput, setDailyLimitInput] = useState(250);
  const [rpmLimitInput, setRpmLimitInput] = useState(10);
  const [disableThinking, setDisableThinking] = useState(true);
  const [setupMsg, setSetupMsg] = useState(null);
  const [savingSetup, setSavingSetup] = useState(false);
  const [testingKey, setTestingKey] = useState(false);

  // Scan state
  const [imageSrc, setImageSrc] = useState('');
  const [imageName, setImageName] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const [zoomed, setZoomed] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [extracted, setExtracted] = useState(null);

  const fileInputRef = useRef(null);

  const allProductsList = useMemo(() => {
    const arr = Object.values(allProducts || {}).filter(p => p && p.partCode);
    return arr.sort((a, b) => {
      const ra = a.isRegularlySold ? 1 : 0;
      const rb = b.isRegularlySold ? 1 : 0;
      if (ra !== rb) return rb - ra;
      return String(a.partCode).localeCompare(String(b.partCode));
    });
  }, [allProducts]);

  const loadAliases = useCallback(async () => {
    setLoadingAliases(true);
    try {
      const res = await getGeminiAliasesApi();
      setAliases(Array.isArray(res.aliases) ? res.aliases : []);
    } catch (err) {
      // Non-fatal
    } finally {
      setLoadingAliases(false);
    }
  }, []);

  const loadStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const res = await getGeminiStatusApi();
      setStatus(res);
      setModelInput(res.model || 'gemini-3.5-flash-lite');
      setDailyLimitInput(res.freeDailyLimit || 250);
      setRpmLimitInput(res.freeRpmLimit || 10);
      setDisableThinking(res.disableThinking !== false);
    } catch (err) {
      setScanError(err.message);
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      loadStatus();
      loadAliases();
      setSetupMsg(null);
      setScanError('');
      setPickerRowIdx(null);
      setPickerNotice('');
    }
  }, [isOpen, loadStatus, loadAliases]);

  const handleImageFile = useCallback(async (file) => {
    if (!file || !file.type?.startsWith('image/')) {
      setScanError('Please select or paste a valid image (JPG, PNG, WebP).');
      return;
    }
    setScanError('');
    setExtracted(null);
    setZoomed(false);
    setTab('scan');

    try {
      const { dataUrl, mimeType } = await resizeImageToJpegBase64(file);
      setImageSrc(dataUrl);
      setImageName(file.name || 'Pasted bill photo');

      if (loadingStatus && !status) {
        setScanError('Still checking saved Gemini key — please wait a second and tap Retry.');
        return;
      }
      if (!status?.configured) {
        setScanError('No Gemini API key saved yet. Open the "Setup Key" tab to add your free Google AI Studio key, then scan.');
        return;
      }

      setScanning(true);
      const res = await scanBillImageApi({
        imageBase64: dataUrl,
        mimeType
      });
      if (res.status) setStatus(res.status);
      setExtracted(res.extracted);
    } catch (err) {
      setScanError(err.message);
      loadStatus();
    } finally {
      setScanning(false);
    }
  }, [status?.configured, loadingStatus, status, loadStatus]);

  // Listen for Ctrl+V image paste while modal is open (only on the Scan tab)
  useEffect(() => {
    if (!isOpen || tab !== 'scan') return;
    const onPaste = (e) => {
      const items = e.clipboardData?.items || [];
      for (const it of items) {
        if (it.type && it.type.startsWith('image/')) {
          e.preventDefault();
          const blob = it.getAsFile();
          if (blob) handleImageFile(blob);
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [isOpen, tab, handleImageFile]);

  const handleSaveSetup = async (e) => {
    e.preventDefault();
    setSavingSetup(true);
    setSetupMsg(null);
    try {
      const res = await saveGeminiConfigApi({
        apiKey: apiKeyInput.trim() || undefined,
        model: modelInput.trim() || 'gemini-3.5-flash-lite',
        freeDailyLimit: Number(dailyLimitInput) || 250,
        freeRpmLimit: Number(rpmLimitInput) || 10,
        disableThinking
      });
      setStatus(res);
      setApiKeyInput('');
      setSetupMsg({ type: 'ok', text: 'Saved Gemini Free Plan settings cleanly.' });
    } catch (err) {
      setSetupMsg({ type: 'err', text: err.message });
    } finally {
      setSavingSetup(false);
    }
  };

  const handleClearKey = async () => {
    setSavingSetup(true);
    try {
      const res = await saveGeminiConfigApi({ clearApiKey: true });
      setStatus(res);
      setSetupMsg({ type: 'ok', text: 'Cleared saved API key.' });
    } catch (err) {
      setSetupMsg({ type: 'err', text: err.message });
    } finally {
      setSavingSetup(false);
    }
  };

  const handleTestKey = async () => {
    setTestingKey(true);
    setSetupMsg(null);
    try {
      const res = await testGeminiKeyApi();
      if (res.status) setStatus(res.status);
      setSetupMsg({ type: 'ok', text: `Connected to ${res.model} cleanly! Ready to scan bills.` });
    } catch (err) {
      if (err.status) setStatus(err.status);
      setSetupMsg({ type: 'err', text: err.message });
    } finally {
      setTestingKey(false);
    }
  };

  const handleResetUsage = async () => {
    try {
      const res = await resetGeminiUsageApi();
      setStatus(res);
      setSetupMsg({ type: 'ok', text: 'Reset local free-plan counters.' });
    } catch (err) {
      setScanError(err.message);
    }
  };

  const handleRetryScan = async () => {
    if (!imageSrc) return;
    if (!status?.configured) {
      setScanError('No Gemini API key saved yet. Open the "Setup Key" tab to add your free Google AI Studio key, then scan.');
      return;
    }
    setScanError('');
    setScanning(true);
    try {
      const res = await scanBillImageApi({
        imageBase64: imageSrc,
        mimeType: 'image/jpeg'
      });
      if (res.status) setStatus(res.status);
      setExtracted(res.extracted);
    } catch (err) {
      setScanError(err.message);
      loadStatus();
    } finally {
      setScanning(false);
    }
  };

  const openRowPicker = (idx) => {
    const row = extracted?.items?.[idx];
    if (pickerRowIdx === idx) {
      setPickerRowIdx(null);
      return;
    }
    setPickerRowIdx(idx);
    setPickerRemember(true);
    setPickerNotice('');
    const prefill = row?.modelHint || row?.brandHint || row?.englishName || '';
    setPickerQuery(prefill);
  };

  const getPickerCandidates = useCallback((row, query) => {
    const q = String(query || '').trim().toLowerCase();
    if (!q) {
      const suggested = Array.isArray(row?.suggestedMatches) ? row.suggestedMatches : [];
      if (suggested.length > 0) return suggested;
      return allProductsList.slice(0, 15).map(p => ({
        partCode: p.partCode,
        description: p.description || p.partCode,
        brand: p.brand || '',
        gst: p.gst || '18%',
        isRegularlySold: Boolean(p.isRegularlySold),
        catalogRate: p.isRegularlySold ? Number(p.finalPriceWithTax || p.mrp || 0) : null,
        msp: Number(p.msp ?? p.tip ?? p.ndp ?? 0)
      }));
    }

    const tokens = q.split(/\s+/).filter(Boolean);
    const matches = [];
    for (const p of allProductsList) {
      const hay = `${p.partCode || ''} ${p.description || ''} ${p.brand || ''}`.toLowerCase();
      if (tokens.every(t => hay.includes(t))) {
        matches.push(p);
        if (matches.length >= 40) break;
      }
    }
    // Sort exact/prefix partCode matches first, then Regular Store
    matches.sort((a, b) => {
      const ac = String(a.partCode || '').toLowerCase();
      const bc = String(b.partCode || '').toLowerCase();
      const ap = ac === q ? 2 : ac.startsWith(q) ? 1 : 0;
      const bp = bc === q ? 2 : bc.startsWith(q) ? 1 : 0;
      if (ap !== bp) return bp - ap;
      const ra = a.isRegularlySold ? 1 : 0;
      const rb = b.isRegularlySold ? 1 : 0;
      return rb - ra;
    });
    return matches.slice(0, 20).map(p => ({
      partCode: p.partCode,
      description: p.description || p.partCode,
      brand: p.brand || '',
      gst: p.gst || '18%',
      isRegularlySold: Boolean(p.isRegularlySold),
      catalogRate: p.isRegularlySold ? Number(p.finalPriceWithTax || p.mrp || 0) : null,
      msp: Number(p.msp ?? p.tip ?? p.ndp ?? 0)
    }));
  }, [allProductsList]);

  const mapRowToProduct = async (idx, prod) => {
    const row = extracted?.items?.[idx];
    if (!row || !prod?.partCode) return;

    const isRegular = Boolean(prod.isRegularlySold);
    const msp = Number(prod.msp ?? 0);
    const catalogRate = isRegular ? Number(prod.catalogRate || 0) : null;
    const rawKey = String(row.rawText || row.description || '').trim().toLowerCase();
    const engKey = String(row.englishName || '').trim().toLowerCase();

    const applyPatch = (it) => {
      const paperRate = it.paperRate !== undefined ? it.paperRate : (it.rate !== '' && it.rate !== null && it.rate !== undefined ? Number(it.rate) : null);
      const hasPaperRate = paperRate !== null && paperRate !== undefined && paperRate !== '' && !Number.isNaN(Number(paperRate));
      const nextRate = hasPaperRate ? Number(paperRate) : (isRegular ? catalogRate : '');
      const nextRateSource = hasPaperRate ? 'PAPER' : (isRegular ? 'CATALOG' : 'MISSING');
      const belowMsp = msp > 0 && nextRate !== '' && Number(nextRate) < msp;
      return {
        ...it,
        partCode: prod.partCode,
        description: prod.description || it.description,
        gst: prod.gst || it.gst || '18%',
        paperRate: hasPaperRate ? Number(paperRate) : null,
        rate: nextRate,
        rateSource: nextRateSource,
        catalogRate,
        msp,
        isMasterOnly: !isRegular,
        matchType: isRegular ? 'REGULAR' : 'MASTER_ONLY',
        matchSource: pickerRemember ? 'ALIAS' : 'MANUAL',
        belowMsp
      };
    };

    setExtracted((prev) => {
      if (!prev) return prev;
      const items = prev.items.map((it, i) => {
        if (i === idx) return applyPatch(it);
        // Also update duplicate unmatched lines with the same shorthand
        if (pickerRemember && it.matchType === 'CUSTOM') {
          const itRaw = String(it.rawText || it.description || '').trim().toLowerCase();
          const itEng = String(it.englishName || '').trim().toLowerCase();
          if ((rawKey && itRaw === rawKey) || (engKey && itEng && itEng === engKey)) {
            return applyPatch(it);
          }
        }
        return it;
      });
      return { ...prev, items };
    });

    setPickerRowIdx(null);

    if (pickerRemember) {
      const aliasLabel = String(row.rawText || row.description || '').trim();
      const englishAlias = row.englishName && row.englishName.toLowerCase() !== aliasLabel.toLowerCase()
        ? String(row.englishName).trim()
        : '';
      if (aliasLabel.length >= 2 || englishAlias.length >= 2) {
        setSavingAlias(true);
        try {
          const res = await saveGeminiAliasApi({
            alias: aliasLabel,
            englishAlias,
            partCode: prod.partCode
          });
          if (Array.isArray(res.aliases)) setAliases(res.aliases);
          if (res.status) setStatus(res.status);
          setPickerNotice(`Saved "${aliasLabel || englishAlias}" → ${prod.partCode}. Future bills will auto-map this!`);
        } catch (err) {
          setPickerNotice(`Mapped locally (could not save alias: ${err.message})`);
        } finally {
          setSavingAlias(false);
        }
      }
    } else {
      setPickerNotice(`Mapped row to ${prod.partCode}${isRegular && catalogRate ? ` (Store rate ₹${formatExactCurrency(catalogRate)})` : ''}.`);
    }
  };

  const handleUseCatalogRate = (idx) => {
    setExtracted((prev) => {
      if (!prev) return prev;
      const items = prev.items.map((it, i) => {
        if (i !== idx || it.catalogRate === null || it.catalogRate === undefined) return it;
        const rn = Number(it.catalogRate);
        return {
          ...it,
          rate: rn,
          rateSource: 'CATALOG',
          belowMsp: Number(it.msp) > 0 && rn < Number(it.msp)
        };
      });
      return { ...prev, items };
    });
  };

  const handleDeleteAlias = async (key) => {
    try {
      const res = await deleteGeminiAliasApi(key);
      if (Array.isArray(res.aliases)) setAliases(res.aliases);
      if (res.status) setStatus(res.status);
    } catch (err) {
      setScanError(err.message);
    }
  };

  const updateRow = (idx, field, val) => {
    setExtracted((prev) => {
      if (!prev) return prev;
      const items = prev.items.map((it, i) => {
        if (i !== idx) return it;
        const next = { ...it, [field]: val };
        if (field === 'rate') {
          const rn = val === '' ? NaN : Number(val);
          next.belowMsp = Number(next.msp) > 0 && !Number.isNaN(rn) && rn < Number(next.msp);
          next.rateSource = 'MANUAL';
        }
        return next;
      });
      return { ...prev, items };
    });
  };

  const removeRow = (idx) => {
    setExtracted((prev) => ({ ...prev, items: prev.items.filter((_, i) => i !== idx) }));
  };

  const addBlankRow = () => {
    setExtracted((prev) => ({
      ...prev,
      items: [
        ...(prev?.items || []),
        {
          partCode: '', description: '', subDescription: '', qty: 1, rate: '', paperRate: null, rateSource: 'MANUAL',
          gst: '18%', confidence: 'check', matchType: 'CUSTOM', matchSource: '', isMasterOnly: false, msp: 0, catalogRate: null, belowMsp: false,
          rawText: '', englishName: '', brandHint: '', modelHint: '', suggestedMatches: []
        }
      ]
    }));
  };

  const handleSendToBill = (docTypeOverride) => {
    if (!extracted) return;
    onLoadIntoBill({
      ...extracted,
      docType: docTypeOverride || extracted.docType || 'BILL'
    });
    onClose();
  };

  const handleSendToChalan = () => {
    if (!extracted || !onLoadIntoChalan) return;
    onLoadIntoChalan(extracted);
    onClose();
  };

  if (!isOpen) return null;

  const usage = status?.usage || {};
  const dailyPct = usage.dailyPercentUsed || 0;
  const limitTone = dailyPct >= 95
    ? 'bg-red-100 text-red-900 border-red-300'
    : dailyPct >= 75
      ? 'bg-amber-100 text-amber-900 border-amber-300'
      : 'bg-emerald-50 text-emerald-900 border-emerald-200';
  const barColor = dailyPct >= 95 ? 'bg-red-600' : dailyPct >= 75 ? 'bg-amber-500' : 'bg-emerald-600';

  const estTotal = (extracted?.items || []).reduce(
    (sum, it) => sum + (Number(it.qty) || 0) * (Number(it.rate) || 0),
    0
  );
  const matchedCount = (extracted?.items || []).filter(it => it.matchType === 'REGULAR' || it.matchType === 'MASTER_ONLY').length;
  const aliasCount = status?.aliasesCount ?? aliases.length;
  const filteredAliases = aliasSearch.trim()
    ? aliases.filter(a => `${a.label} ${a.partCode} ${a.description} ${a.brand}`.toLowerCase().includes(aliasSearch.trim().toLowerCase()))
    : aliases;

  return (
    <div {...backdropCloseProps(onClose)} role="dialog" aria-modal="true" aria-label="Photo to Bill Scanner" className="fixed inset-0 z-[70] flex items-center justify-center bg-zinc-950/65 p-3 sm:p-5 print:hidden">
      <div className="bg-white rounded-2xl shadow-2xl border border-zinc-200 w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#FAF9F5] border-b border-zinc-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-zinc-900 text-white flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-zinc-900 leading-tight">
                Photo → Bill Scanner <span className="text-zinc-400 font-semibold">(Gemini 3.5 Flash-Lite)</span>
              </h3>
              <p className="text-[11px] text-zinc-500">
                Paste (Ctrl+V), drop, or browse a handwritten slip • Verify side-by-side • Load into Bill
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('limits')}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold font-mono flex items-center gap-1.5 cursor-pointer ${
                status?.configured ? limitTone : 'bg-amber-50 text-amber-900 border-amber-300'
              }`}
              title="Review Gemini Free Plan Limits"
            >
              <Gauge className="w-3.5 h-3.5" />
              {status?.configured
                ? `${usage.requestsToday || 0}/${status.freeDailyLimit || 250} today • ₹0 Free`
                : 'Setup Free Key'}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/70 rounded-lg cursor-pointer transition-colors"
              title="Close"
              aria-label="Close photo scanner"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Sub Tabs */}
        <div className="px-5 py-2 border-b border-zinc-100 bg-white flex items-center gap-1.5">
          {[
            { id: 'scan', label: 'Scan Bill Photo', icon: Camera },
            { id: 'aliases', label: `Saved Aliases${aliasCount ? ` (${aliasCount})` : ''}`, icon: BookmarkCheck },
            { id: 'limits', label: 'Free Plan Limits', icon: Gauge },
            { id: 'setup', label: 'Setup Key', icon: KeyRound }
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                  tab === t.id
                    ? 'bg-zinc-900 text-white'
                    : 'text-zinc-600 hover:bg-zinc-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 bg-[#F6F5F1]">
          {/* ============ TAB 1: SCAN ============ */}
          {tab === 'scan' && (
            <div className="space-y-4">
              {scanError && (
                <div className="p-3 bg-red-50 border border-red-300 rounded-xl text-red-900 text-xs font-semibold flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{scanError}</span>
                  </div>
                  {!status?.configured && (
                    <button
                      type="button"
                      onClick={() => setTab('setup')}
                      className="px-2.5 py-1 bg-white border border-red-300 rounded-lg text-red-800 font-bold shrink-0 cursor-pointer"
                    >
                      Open Setup
                    </button>
                  )}
                </div>
              )}

              {!imageSrc ? (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    const file = e.dataTransfer?.files?.[0];
                    if (file) handleImageFile(file);
                  }}
                  className={`border-2 border-dashed rounded-2xl p-10 text-center bg-white cursor-pointer transition ${
                    dragOver ? 'border-blue-600 bg-blue-50/40' : 'border-zinc-300 hover:border-zinc-500'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleImageFile(e.target.files?.[0])}
                  />
                  <div className="w-12 h-12 rounded-2xl bg-zinc-100 text-zinc-700 flex items-center justify-center mx-auto mb-3">
                    <Upload className="w-6 h-6" />
                  </div>
                  <h4 className="text-base font-extrabold text-zinc-900">
                    Drop a bill photo here, click to browse, or press Ctrl+V
                  </h4>
                  <p className="text-xs text-zinc-500 mt-1 max-w-md mx-auto">
                    Images are auto-resized on your PC before scanning so each bill uses minimal tokens (~1,300 input / ~350 output) and stays comfortably in the Gemini Free Tier.
                  </p>
                  {!status?.configured && (
                    <div className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Tip: Add your free Google AI Studio API key in the &quot;Setup Key&quot; tab first.</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  {/* Left: Photo */}
                  <div className="lg:col-span-5 bg-zinc-900 rounded-2xl overflow-hidden border border-zinc-700">
                    <div className="px-3.5 py-2 bg-zinc-800 text-zinc-200 flex items-center justify-between text-xs">
                      <span className="truncate font-semibold">{imageName || 'Bill Photo'}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setZoomed(z => !z)}
                          className="px-2 py-1 bg-zinc-700 hover:bg-zinc-600 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          {zoomed ? <ZoomOut className="w-3 h-3" /> : <ZoomIn className="w-3 h-3" />}
                          {zoomed ? 'Fit' : 'Zoom'}
                        </button>
                        <button
                          type="button"
                          onClick={() => { setImageSrc(''); setExtracted(null); setScanError(''); }}
                          className="px-2 py-1 bg-zinc-700 hover:bg-zinc-600 rounded text-[11px] font-bold cursor-pointer"
                        >
                          New Photo
                        </button>
                      </div>
                    </div>
                    <div className="p-3 max-h-[520px] overflow-auto flex justify-center">
                      <img
                        src={imageSrc}
                        alt="Uploaded bill"
                        onClick={() => setZoomed(z => !z)}
                        className={`rounded-lg bg-white transition-transform origin-top ${zoomed ? 'scale-150 cursor-zoom-out' : 'max-w-full cursor-zoom-in'}`}
                      />
                    </div>
                  </div>

                  {/* Right: Extracted Rows */}
                  <div className="lg:col-span-7 bg-white rounded-2xl border border-zinc-200 overflow-hidden">
                    <div className="px-4 py-3 bg-[#FAF9F5] border-b border-zinc-200 flex items-center justify-between gap-2">
                      <div>
                        <strong className="text-xs sm:text-sm text-zinc-900">
                          {scanning ? 'Reading bill photo with Gemini 3.5 Flash-Lite...' : extracted ? `Extracted ${extracted.items.length} item(s) — verify before loading` : 'Ready to scan'}
                        </strong>
                        {extracted?.tokensUsed && (
                          <span className="block text-[11px] font-mono text-zinc-500">
                            Tokens used: {extracted.tokensUsed.inputTokens} in + {extracted.tokensUsed.outputTokens} out ({extracted.tokensUsed.totalTokens} total)
                          </span>
                        )}
                      </div>
                      {!scanning && (
                        <button
                          type="button"
                          onClick={handleRetryScan}
                          className="px-2.5 py-1 bg-white hover:bg-zinc-50 border border-zinc-300 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" /> Re-scan
                        </button>
                      )}
                    </div>

                    {scanning ? (
                      <div className="p-10 text-center space-y-2">
                        <RefreshCw className="w-7 h-7 text-blue-600 animate-spin mx-auto" />
                        <p className="text-xs font-bold text-zinc-700">Reading handwritten / printed lines &amp; matching your catalog...</p>
                      </div>
                    ) : extracted ? (
                      <>
                        <div className="p-3 space-y-2 border-b border-zinc-100 text-xs">
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                            <input
                              placeholder="Slip / Bill #"
                              value={extracted.billNumber || ''}
                              onChange={(e) => setExtracted(p => ({ ...p, billNumber: e.target.value }))}
                              className="px-2.5 py-1.5 border border-zinc-200 rounded-lg font-mono"
                            />
                            <input
                              placeholder="Customer Name"
                              value={extracted.customerName}
                              onChange={(e) => setExtracted(p => ({ ...p, customerName: e.target.value }))}
                              className="px-2.5 py-1.5 border border-zinc-200 rounded-lg font-semibold sm:col-span-2"
                            />
                            <input
                              placeholder="Phone"
                              value={extracted.customerPhone}
                              onChange={(e) => setExtracted(p => ({ ...p, customerPhone: e.target.value }))}
                              className="px-2.5 py-1.5 border border-zinc-200 rounded-lg font-mono"
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              placeholder="Customer Address"
                              value={extracted.customerAddress || ''}
                              onChange={(e) => setExtracted(p => ({ ...p, customerAddress: e.target.value }))}
                              className="px-2.5 py-1.5 border border-zinc-200 rounded-lg sm:col-span-2"
                            />
                            <input
                              placeholder="Vehicle #"
                              value={extracted.vehicleNumber}
                              onChange={(e) => setExtracted(p => ({ ...p, vehicleNumber: e.target.value }))}
                              className="px-2.5 py-1.5 border border-zinc-200 rounded-lg font-mono uppercase"
                            />
                          </div>
                          {pickerNotice && (
                            <div className="px-2.5 py-1.5 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] font-semibold text-emerald-900 flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5">
                                <BookmarkCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                {pickerNotice}
                              </span>
                              <button type="button" onClick={() => setPickerNotice('')} className="text-emerald-700 hover:underline cursor-pointer shrink-0">OK</button>
                            </div>
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
                            <span>
                              Auto-matched: <strong className="text-zinc-800">{matchedCount}/{extracted.items.length}</strong> rows
                              {savingAlias ? ' • Saving alias...' : ''}
                            </span>
                            <span>Tip: Click <strong>Map Product</strong> on any row once and tick <em>Remember</em> — future bills auto-fill its rate!</span>
                          </div>
                        </div>

                        <div className="overflow-x-auto max-h-[380px]">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead className="bg-zinc-50 border-b border-zinc-200 text-[11px] uppercase text-zinc-500 font-bold sticky top-0 z-10">
                              <tr>
                                <th className="py-2 px-2.5">Item / Match</th>
                                <th className="py-2 px-1.5 w-14 text-right">Qty</th>
                                <th className="py-2 px-1.5 w-24 text-right">Rate (₹)</th>
                                <th className="py-2 px-1.5 w-20 text-right">Total</th>
                                <th className="py-2 px-1.5 w-16 text-center">Check</th>
                                <th className="py-2 px-1 w-7"></th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100">
                              {extracted.items.map((it, idx) => {
                                const lineTotal = (Number(it.qty) || 0) * (Number(it.rate) || 0);
                                const rateDiffers =
                                  it.matchType === 'REGULAR' &&
                                  it.catalogRate !== null &&
                                  it.catalogRate !== undefined &&
                                  it.rate !== '' &&
                                  Math.abs(Number(it.rate) - Number(it.catalogRate)) >= 0.5;
                                const isPickerOpen = pickerRowIdx === idx;
                                const candidates = isPickerOpen ? getPickerCandidates(it, pickerQuery) : [];
                                const matchSourceLabel =
                                  it.matchSource === 'CODE' ? 'Code'
                                    : it.matchSource === 'ALIAS' ? 'Saved Alias'
                                      : it.matchSource === 'NAME' ? 'Name'
                                        : it.matchSource === 'MANUAL' ? 'Mapped' : '';
                                const sugCount = Array.isArray(it.suggestedMatches) ? it.suggestedMatches.length : 0;

                                return (
                                  <React.Fragment key={idx}>
                                    <tr className={it.belowMsp ? 'bg-red-50/40' : it.isMasterOnly ? 'bg-amber-50/40' : isPickerOpen ? 'bg-blue-50/40' : ''}>
                                      <td className="py-2 px-2.5 space-y-1">
                                        <div className="flex gap-1.5">
                                          <input
                                            placeholder="Part #"
                                            value={it.partCode}
                                            onChange={(e) => updateRow(idx, 'partCode', e.target.value)}
                                            className="w-24 px-1.5 py-1 border border-zinc-200 rounded font-mono font-bold text-[11px]"
                                          />
                                          <input
                                            placeholder="Description"
                                            value={it.description}
                                            onChange={(e) => updateRow(idx, 'description', e.target.value)}
                                            className="flex-1 px-1.5 py-1 border border-zinc-200 rounded font-semibold min-w-[140px]"
                                          />
                                        </div>
                                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                          {it.matchType === 'REGULAR' && (
                                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                                              My Store{matchSourceLabel ? ` • ${matchSourceLabel}` : ''}
                                            </span>
                                          )}
                                          {it.matchType === 'MASTER_ONLY' && (
                                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 font-bold">
                                              Master Only • MSP ₹{formatExactCurrency(it.msp)}
                                            </span>
                                          )}
                                          {it.matchType === 'CUSTOM' && (
                                            <span className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600 border border-zinc-200 font-semibold">
                                              Custom / Unmatched
                                            </span>
                                          )}
                                          {it.englishName && it.englishName.toLowerCase() !== String(it.description || '').toLowerCase() && it.matchType === 'CUSTOM' && (
                                            <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 font-medium">
                                              → {it.englishName}
                                            </span>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => openRowPicker(idx)}
                                            className={`px-1.5 py-0.5 rounded border font-bold inline-flex items-center gap-1 cursor-pointer ${
                                              it.matchType === 'CUSTOM'
                                                ? 'bg-blue-600 hover:bg-blue-700 text-white border-blue-700'
                                                : 'bg-white hover:bg-zinc-50 text-zinc-700 border-zinc-300'
                                            }`}
                                          >
                                            <Link2 className="w-2.5 h-2.5" />
                                            {isPickerOpen
                                              ? 'Close'
                                              : it.matchType === 'CUSTOM'
                                                ? (sugCount > 0 ? `Pick Match (${sugCount})` : 'Map Product')
                                                : 'Change'}
                                          </button>
                                        </div>
                                      </td>
                                      <td className="py-2 px-1.5 align-top">
                                        <input
                                          type="number"
                                          min="1"
                                          value={it.qty}
                                          onChange={(e) => updateRow(idx, 'qty', e.target.value)}
                                          className="w-full px-1.5 py-1 border border-zinc-200 rounded text-right font-mono font-bold"
                                        />
                                      </td>
                                      <td className="py-2 px-1.5 align-top space-y-1">
                                        <input
                                          type="number"
                                          step="0.01"
                                          value={it.rate}
                                          placeholder={it.msp > 0 ? `≥${it.msp}` : '0'}
                                          onChange={(e) => updateRow(idx, 'rate', e.target.value)}
                                          className={`w-full px-1.5 py-1 border rounded text-right font-mono font-bold ${
                                            it.belowMsp ? 'border-red-500 bg-red-50 text-red-900' : 'border-zinc-200'
                                          }`}
                                        />
                                        {it.belowMsp && (
                                          <span className="text-[11px] text-red-700 font-bold block text-right">Below MSP!</span>
                                        )}
                                        {!it.belowMsp && it.rateSource === 'CATALOG' && it.matchType === 'REGULAR' && (
                                          <span className="text-[11px] text-emerald-700 font-bold block text-right">Catalog rate</span>
                                        )}
                                        {rateDiffers && (
                                          <button
                                            type="button"
                                            onClick={() => handleUseCatalogRate(idx)}
                                            className="w-full text-[11px] px-1 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold cursor-pointer truncate"
                                            title="Replace paper rate with your Regular Store catalog rate"
                                          >
                                            Use ₹{formatExactCurrency(it.catalogRate)}
                                          </button>
                                        )}
                                      </td>
                                      <td className="py-2 px-1.5 text-right font-mono font-bold text-zinc-900 align-top pt-3 whitespace-nowrap text-[11px]">
                                        ₹{lineTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                      </td>
                                      <td className="py-2 px-1.5 text-center align-top pt-2.5">
                                        <span className={`px-1.5 py-0.5 rounded text-[11px] font-bold border ${
                                          it.confidence === 'high'
                                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                            : 'bg-amber-50 text-amber-800 border-amber-300'
                                        }`}>
                                          {it.confidence === 'high' ? 'Clear' : 'Check'}
                                        </span>
                                      </td>
                                      <td className="py-2 px-1 text-center align-top pt-2.5">
                                        <button type="button" onClick={() => removeRow(idx)} className="text-zinc-400 hover:text-red-600 cursor-pointer">
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </td>
                                    </tr>

                                    {isPickerOpen && (
                                      <tr className="bg-blue-50/60">
                                        <td colSpan={6} className="p-2.5 border-t border-blue-200">
                                          <div className="bg-white rounded-xl border border-blue-200 p-2.5 space-y-2 shadow-xs">
                                            <div className="flex flex-wrap items-center gap-2">
                                              <div className="relative flex-1 min-w-[200px]">
                                                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                                <input
                                                  autoFocus
                                                  value={pickerQuery}
                                                  onChange={(e) => setPickerQuery(e.target.value)}
                                                  placeholder="Search catalog by part #, model, brand, or name..."
                                                  className="w-full pl-8 pr-3 py-1.5 border border-zinc-300 rounded-lg text-xs font-semibold focus:outline-none focus:border-blue-500"
                                                />
                                              </div>
                                              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-700 cursor-pointer whitespace-nowrap">
                                                <input
                                                  type="checkbox"
                                                  checked={pickerRemember}
                                                  onChange={(e) => setPickerRemember(e.target.checked)}
                                                />
                                                <span>Remember &ldquo;{String(it.rawText || it.description || '').slice(0, 22)}&rdquo;</span>
                                              </label>
                                            </div>
                                            <div className="max-h-44 overflow-y-auto divide-y divide-zinc-100 border border-zinc-100 rounded-lg">
                                              {candidates.length === 0 ? (
                                                <div className="py-4 text-center text-[11px] text-zinc-400">
                                                  No matching catalog items found. Try a shorter search word.
                                                </div>
                                              ) : (
                                                candidates.map((cand) => (
                                                  <button
                                                    key={cand.partCode}
                                                    type="button"
                                                    onClick={() => mapRowToProduct(idx, cand)}
                                                    className="w-full px-2.5 py-2 text-left hover:bg-emerald-50/70 flex items-center justify-between gap-2 cursor-pointer transition"
                                                  >
                                                    <div className="min-w-0">
                                                      <div className="flex items-center gap-1.5">
                                                        <span className="font-mono font-bold text-[11px] text-zinc-900">{cand.partCode}</span>
                                                        {cand.brand && (
                                                          <span className="text-[11px] px-1.5 py-0.2 rounded bg-zinc-100 text-zinc-600 font-bold">{cand.brand}</span>
                                                        )}
                                                        <span className={`text-[11px] px-1.5 py-0.2 rounded font-bold ${
                                                          cand.isRegularlySold ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'
                                                        }`}>
                                                          {cand.isRegularlySold ? 'My Store' : 'Master'}
                                                        </span>
                                                      </div>
                                                      <span className="block text-[11px] text-zinc-600 truncate">{cand.description}</span>
                                                    </div>
                                                    <div className="text-right shrink-0 font-mono">
                                                      {cand.isRegularlySold ? (
                                                        <span className="text-xs font-extrabold text-emerald-700">₹{formatExactCurrency(cand.catalogRate)}</span>
                                                      ) : (
                                                        <span className="text-[11px] font-bold text-amber-800">MSP ₹{formatExactCurrency(cand.msp)}</span>
                                                      )}
                                                    </div>
                                                  </button>
                                                ))
                                              )}
                                            </div>
                                          </div>
                                        </td>
                                      </tr>
                                    )}
                                  </React.Fragment>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        <div className="px-4 py-3 bg-[#FAF9F5] border-t border-zinc-200 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={addBlankRow}
                              className="px-2.5 py-1 bg-white border border-zinc-300 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" /> Add Row
                            </button>
                            <span className="font-mono font-extrabold text-sm text-zinc-900">
                              Est. ₹{estTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {onLoadIntoChalan && (
                              <button
                                type="button"
                                onClick={handleSendToChalan}
                                className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-300 rounded-xl text-xs font-bold cursor-pointer"
                              >
                                Load into Chalan
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleSendToBill('ESTIMATE')}
                              className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 rounded-xl text-xs font-bold cursor-pointer"
                            >
                              Load as Estimate
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSendToBill('BILL')}
                              className="px-4 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                            >
                              <span>Load into Tax Bill</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="p-8 text-center text-xs text-zinc-500">
                        Press <strong>Re-scan</strong> once your API key is configured.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ============ TAB 2: SAVED ALIASES ============ */}
          {tab === 'aliases' && (
            <div className="space-y-4">
              <div className="bg-white border border-zinc-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-extrabold text-zinc-900">Remembered Shorthand &amp; Hindi/Hinglish Aliases</h4>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Whenever you map a handwritten item once in <strong>Scan Bill Photo</strong> with <em>Remember</em> ticked, it is saved here so future bills auto-map &amp; auto-price immediately.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      value={aliasSearch}
                      onChange={(e) => setAliasSearch(e.target.value)}
                      placeholder="Search aliases..."
                      className="pl-8 pr-3 py-1.5 border border-zinc-300 rounded-xl text-xs font-semibold"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={loadAliases}
                    disabled={loadingAliases}
                    className="px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingAliases ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>
              </div>

              <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-zinc-50 border-b border-zinc-200 text-[11px] uppercase text-zinc-500 font-bold">
                      <tr>
                        <th className="py-2.5 px-4">Written on Paper (Alias)</th>
                        <th className="py-2.5 px-3">Maps to Catalog Product</th>
                        <th className="py-2.5 px-3 text-right">Current Store Price</th>
                        <th className="py-2.5 px-3 text-center">List</th>
                        <th className="py-2.5 px-3 w-16 text-center">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {filteredAliases.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-zinc-400">
                            {aliases.length === 0
                              ? 'No aliases saved yet. Scan a bill photo, click "Map Product" on an unmatched item, and tick Remember.'
                              : 'No aliases match your search.'}
                          </td>
                        </tr>
                      ) : (
                        filteredAliases.map((a) => (
                          <tr key={a.key} className="hover:bg-zinc-50">
                            <td className="py-2.5 px-4 font-bold text-zinc-900">
                              &ldquo;{a.label}&rdquo;
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="font-mono font-bold text-zinc-900">{a.partCode}</span>
                              {a.exists ? (
                                <span className="block text-[11px] text-zinc-500">{a.description}</span>
                              ) : (
                                <span className="block text-[11px] text-red-600 font-semibold">Product no longer in catalog</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold">
                              {a.exists && a.isRegularlySold ? (
                                <span className="text-emerald-700">₹{formatExactCurrency(a.catalogRate)}</span>
                              ) : a.exists ? (
                                <span className="text-amber-700">MSP ₹{formatExactCurrency(a.msp)}</span>
                              ) : (
                                <span className="text-zinc-400">—</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              {a.exists ? (
                                <span className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                                  a.isRegularlySold ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}>
                                  {a.isRegularlySold ? 'My Store' : 'Master'}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-red-50 text-red-700 border border-red-200">Missing</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <button
                                type="button"
                                onClick={() => handleDeleteAlias(a.key)}
                                className="p-1 text-zinc-400 hover:text-red-600 cursor-pointer"
                                title="Delete saved alias"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ============ TAB 3: FREE PLAN LIMITS REVIEWER ============ */}
          {tab === 'limits' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* Daily Requests (RPD) */}
                <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-zinc-500 uppercase">Daily Free Limit (RPD)</span>
                    <span className="font-mono font-bold text-zinc-800">{dailyPct}%</span>
                  </div>
                  <div className="text-2xl font-mono font-black text-zinc-900">
                    {usage.requestsToday || 0} <span className="text-sm font-semibold text-zinc-400">/ {status?.freeDailyLimit || 250}</span>
                  </div>
                  <div className="w-full h-2.5 bg-zinc-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full w-full origin-left rounded-full transition-transform duration-150 ease-out ${barColor}`}
                      style={{ transform: `scaleX(${Math.max(0, Math.min(1, dailyPct / 100))})` }}
                    />
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    <strong>{usage.remainingToday ?? (status?.freeDailyLimit || 250)}</strong> scans left today ({usage.dayKey || 'today'})
                  </div>
                </div>

                {/* RPM rolling window */}
                <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-2">
                  <span className="font-bold text-zinc-500 uppercase text-xs block">Rate Limit (Last 60 sec)</span>
                  <div className="text-2xl font-mono font-black text-zinc-900">
                    {usage.rpmUsedThisMinute || 0} <span className="text-sm font-semibold text-zinc-400">/ {status?.freeRpmLimit || 10} RPM</span>
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    Tokens today: <strong className="font-mono">{(usage.tokensToday || 0).toLocaleString('en-IN')}</strong>
                    <span className="block">(In: {(usage.inputTokensToday || 0).toLocaleString('en-IN')} • Out: {(usage.outputTokensToday || 0).toLocaleString('en-IN')})</span>
                  </div>
                </div>

                {/* Monthly Cost Estimator */}
                <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-2">
                  <span className="font-bold text-zinc-500 uppercase text-xs block">Monthly Spend ({usage.monthKey || 'Month'})</span>
                  <div className="text-2xl font-mono font-black text-emerald-700">
                    ₹0.00 <span className="text-xs font-bold bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">Free Tier</span>
                  </div>
                  <div className="text-[11px] text-zinc-600">
                    {usage.requestsThisMonth || 0} scans • {(usage.tokensThisMonth || 0).toLocaleString('en-IN')} tokens
                    <span className="block font-mono text-zinc-500">
                      If Paid Tier: ~₹{Number(usage.monthCostIfPaidInr || 0).toFixed(2)} (${Number(usage.monthCostIfPaidUsd || 0).toFixed(4)})
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <strong className="text-blue-950 block">Check Google&apos;s Official Live Quota</strong>
                  <span className="text-blue-900/80">
                    Local counters track scans made from this app. Google adjusts free-tier RPD/RPM dynamically per project — verify your exact live limits in Google AI Studio.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={loadStatus}
                    disabled={loadingStatus}
                    className="px-3 py-1.5 bg-white border border-blue-300 text-blue-900 font-bold rounded-xl flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingStatus ? 'animate-spin' : ''}`} /> Refresh
                  </button>
                  <a
                    href={status?.liveQuotaUrl || 'https://aistudio.google.com/rate-limit'}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3.5 py-1.5 bg-blue-700 hover:bg-blue-800 text-white font-bold rounded-xl flex items-center gap-1.5"
                  >
                    <span>Open AI Studio Limits</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 text-[11px] text-amber-950">
                <strong>Privacy &amp; Free Plan Note:</strong> On Google&apos;s Free Tier, submitted bill photos may be used by Google to improve models. Paid Tier disables that and still costs only ~₹0.11 per scanned bill ($0.30/1M input, $2.50/1M output with minimal thinking).
              </div>

              {/* Recent Scan History */}
              <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
                <div className="px-4 py-2.5 bg-[#FAF9F5] border-b border-zinc-200 flex items-center justify-between">
                  <strong className="text-xs text-zinc-900">Recent Scan Log (Last 20)</strong>
                  <button
                    type="button"
                    onClick={handleResetUsage}
                    className="text-[11px] font-bold text-red-700 hover:underline cursor-pointer"
                  >
                    Reset Local Counters
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-zinc-50 border-b border-zinc-200 text-[11px] uppercase text-zinc-500 font-bold">
                      <tr>
                        <th className="py-2 px-3">Time</th>
                        <th className="py-2 px-3">Summary</th>
                        <th className="py-2 px-3 text-right">In / Out Tokens</th>
                        <th className="py-2 px-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {(usage.history || []).length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-zinc-400">
                            No scans recorded yet.
                          </td>
                        </tr>
                      ) : (
                        usage.history.map((h, i) => (
                          <tr key={i}>
                            <td className="py-2 px-3 font-mono text-[11px] text-zinc-500 whitespace-nowrap">
                              {new Date(h.at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                            </td>
                            <td className="py-2 px-3 font-medium text-zinc-800">
                              {h.summary}
                              {h.error && <span className="block text-[11px] text-red-600">{h.error}</span>}
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-[11px]">
                              {h.inputTokens} / {h.outputTokens}
                            </td>
                            <td className="py-2 px-3 text-center">
                              <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                                h.status === 'OK' ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'
                              }`}>
                                {h.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ============ TAB 3: SETUP API KEY & LIMITS ============ */}
          {tab === 'setup' && (
            <form onSubmit={handleSaveSetup} className="bg-white border border-zinc-200 rounded-2xl p-5 max-w-2xl mx-auto space-y-4 text-xs">
              <div>
                <h4 className="text-sm font-extrabold text-zinc-900">Connect Google AI Studio (Free Tier Key)</h4>
                <p className="text-zinc-500 mt-0.5">
                  Create a free API key at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="text-blue-700 font-bold underline">aistudio.google.com/apikey</a> and paste it below. Stored locally on your PC only.
                </p>
              </div>

              {setupMsg && (
                <div className={`p-3 rounded-xl border font-bold flex items-center gap-2 ${
                  setupMsg.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}>
                  {setupMsg.type === 'ok' ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />}
                  <span>{setupMsg.text}</span>
                </div>
              )}

              <div>
                <label className="font-bold text-zinc-700 block mb-1">
                  Gemini API Key {status?.configured && <span className="text-emerald-700 font-mono font-normal">(Saved: {status.apiKeyMasked})</span>}
                </label>
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={status?.configured ? 'Leave blank to keep existing saved key' : 'AIzaSy...'}
                  className="w-full px-3 py-2 border border-zinc-300 rounded-xl font-mono"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Model ID</label>
                  <input
                    value={modelInput}
                    onChange={(e) => setModelInput(e.target.value)}
                    className="w-full px-3 py-2 border border-zinc-300 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Daily Cap (RPD)</label>
                  <input
                    type="number"
                    min="1"
                    value={dailyLimitInput}
                    onChange={(e) => setDailyLimitInput(e.target.value)}
                    className="w-full px-3 py-2 border border-zinc-300 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Per-Min Limit (RPM)</label>
                  <input
                    type="number"
                    min="1"
                    value={rpmLimitInput}
                    onChange={(e) => setRpmLimitInput(e.target.value)}
                    className="w-full px-3 py-2 border border-zinc-300 rounded-xl font-mono"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 font-semibold text-zinc-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={disableThinking}
                  onChange={(e) => setDisableThinking(e.target.checked)}
                />
                <span>Minimize thinking tokens — faster scan &amp; lower cost (auto-handled for Gemini 3.x)</span>
              </label>

              <div className="pt-2 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={testingKey || !status?.configured}
                    onClick={handleTestKey}
                    className="px-3.5 py-2 bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-900 font-bold rounded-xl cursor-pointer disabled:opacity-50"
                  >
                    {testingKey ? 'Testing...' : 'Test Connection'}
                  </button>
                  {status?.configured && (
                    <button
                      type="button"
                      onClick={handleClearKey}
                      className="px-3 py-2 text-red-700 hover:bg-red-50 rounded-xl font-bold cursor-pointer"
                    >
                      Clear Key
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={savingSetup}
                  className="px-5 py-2 bg-zinc-900 hover:bg-zinc-800 text-white font-bold rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {savingSetup ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
