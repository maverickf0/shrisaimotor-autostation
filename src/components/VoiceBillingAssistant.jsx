import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Mic, MicOff, Volume2, VolumeX, X, Send, CheckCircle2, AlertTriangle,
  Plus, Trash2, Sparkles, ArrowRight, FileText, Receipt, RefreshCw, PackagePlus
} from 'lucide-react';
import {
  parseVoiceTurnApi,
  addProductManualApi,
  getGeminiStatusApi
} from '../api';
import {
  getSpeechCapabilities,
  speakText,
  stopSpeaking,
  startListening
} from '../utils/voiceAssistant';
import { backdropCloseProps } from '../utils/modalHelper';
import { formatExactCurrency } from '../utils/pricing';

const STAGES = {
  CUSTOMER: 'CUSTOMER',
  DETAILS: 'DETAILS',
  PRODUCT: 'PRODUCT',
  CONFIRM_ITEM: 'CONFIRM_ITEM',
  NOT_FOUND: 'NOT_FOUND',
  ADD_NEW_FORM: 'ADD_NEW_FORM',
  MORE_OR_FINISH: 'MORE_OR_FINISH',
  SUMMARY: 'SUMMARY'
};

function makeMsg(role, text, extra = {}) {
  return { id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, role, text, ...extra };
}

export default function VoiceBillingAssistant({
  isOpen,
  onClose,
  onLoadIntoBill,
  onCatalogUpdated,
  allProducts = {},
  settings = {}
}) {
  const [stage, setStage] = useState(STAGES.CUSTOMER);
  const [lang, setLang] = useState('hi-IN'); // 'hi-IN' | 'en-IN'
  const [muted, setMuted] = useState(false);
  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [typedInput, setTypedInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [geminiStatus, setGeminiStatus] = useState(null);
  const [lastUsedAi, setLastUsedAi] = useState(null);

  // Draft bill state
  const [docType, setDocType] = useState('BILL');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [items, setItems] = useState([]);

  // Pending product confirmation / not-found state
  const [pendingItem, setPendingItem] = useState(null);
  const [pendingQty, setPendingQty] = useState(1);
  const [pendingRate, setPendingRate] = useState('');
  const [pendingCustomQueue, setPendingCustomQueue] = useState([]);

  // Inline quick Add-New-Product form
  const [newProdCode, setNewProdCode] = useState('');
  const [newProdName, setNewProdName] = useState('');
  const [newProdBrand, setNewProdBrand] = useState('Bajaj');
  const [newProdGst, setNewProdGst] = useState('18%');
  const [newProdNdp, setNewProdNdp] = useState('');
  const [newProdRate, setNewProdRate] = useState('');
  const [savingNewProd, setSavingNewProd] = useState(false);

  const [messages, setMessages] = useState([]);
  const recRef = useRef(null);
  const chatEndRef = useRef(null);
  const caps = useMemo(() => getSpeechCapabilities(), [isOpen]);

  const brandOptions = useMemo(() => {
    const s = new Set(['Bajaj', 'Exide', 'Amaron', 'BKT', 'MRF', 'MG India', 'Bosch', 'Mahindra']);
    Object.values(allProducts || {}).forEach(p => { if (p?.brand) s.add(p.brand); });
    return Array.from(s).sort();
  }, [allProducts]);

  const say = useCallback((text, { speak = true, nextStage = null } = {}) => {
    setMessages(prev => [...prev, makeMsg('assistant', text)]);
    if (nextStage) setStage(nextStage);
    if (speak && !muted) speakText(text, { lang });
  }, [muted, lang]);

  const resetSession = useCallback(() => {
    stopSpeaking();
    try { recRef.current?.abort(); } catch (_) {}
    setListening(false);
    setProcessing(false);
    setInterimText('');
    setTypedInput('');
    setErrorMsg('');
    setDocType('BILL');
    setCustomerName('');
    setCustomerPhone('');
    setVehicleNumber('');
    setItems([]);
    setPendingItem(null);
    setPendingQty(1);
    setPendingRate('');
    setPendingCustomQueue([]);
    setStage(STAGES.CUSTOMER);
    const greet = lang === 'hi-IN'
      ? 'Namaste! Customer ka naam kya hai? (Ya "Walk-in" bolein — ek line mein poora bill bhi bol sakte hain!)'
      : 'Hello! What is the customer name? (Say "Walk-in" to skip, or speak the full bill in one line.)';
    setMessages([makeMsg('assistant', greet)]);
    if (!muted) speakText(greet, { lang });
  }, [lang, muted]);

  useEffect(() => {
    if (isOpen) {
      resetSession();
      getGeminiStatusApi().then(r => setGeminiStatus(r?.status || r)).catch(() => {});
    } else {
      stopSpeaking();
      try { recRef.current?.abort(); } catch (_) {}
    }
  }, [isOpen]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, pendingItem, stage, interimText]);

  const grandTotal = useMemo(
    () => items.reduce((sum, it) => sum + (Number(it.qty) || 0) * (Number(it.rate) || 0), 0),
    [items]
  );

  const openPendingItem = useCallback((matched, queueRest = []) => {
    const qty = Number(matched.qty) > 0 ? Number(matched.qty) : 1;
    const rate = matched.rate !== null && matched.rate !== undefined && matched.rate !== ''
      ? String(matched.rate)
      : (matched.catalogRate ? String(matched.catalogRate) : '');
    setPendingItem(matched);
    setPendingQty(qty);
    setPendingRate(rate);
    setPendingCustomQueue(queueRest);

    if (matched.matchType === 'REGULAR' || matched.matchType === 'MASTER_ONLY') {
      const tag = matched.matchType === 'MASTER_ONLY' ? ` (Master Only, MSP ₹${formatExactCurrency(matched.msp)})` : '';
      const rateTxt = rate ? ` — ₹${formatExactCurrency(rate)}` : '';
      const msg = lang === 'hi-IN'
        ? `Iske andar "${matched.description}"${tag}${rateTxt} mila. Confirm karein?`
        : `Found "${matched.description}"${tag}${rateTxt}. Confirm this item?`;
      say(msg, { nextStage: STAGES.CONFIRM_ITEM });
    } else {
      const hint = matched.suggestedMatches?.length
        ? (lang === 'hi-IN' ? ' Niche milte-julte products bhi hain.' : ' Similar catalog items are shown below.')
        : '';
      const msg = lang === 'hi-IN'
        ? `"${matched.description || matched.rawDescription}" list mein nahi mila.${hint} Naya product add karna hai, ya sirf bill pe likhna hai?`
        : `"${matched.description || matched.rawDescription}" was not found in your catalog.${hint} Add as new product or bill-only line?`;
      setNewProdCode('');
      setNewProdName(matched.englishName || matched.description || '');
      setNewProdRate(rate);
      setNewProdNdp('');
      say(msg, { nextStage: STAGES.NOT_FOUND });
    }
  }, [lang, say]);

  const commitItemToCart = useCallback((it) => {
    const qty = Math.max(0.01, Number(it.qty) || 1);
    const rate = Number(it.rate) || 0;
    const line = {
      partCode: it.partCode || '',
      description: it.description || it.partCode || 'Item',
      subDescription: it.subDescription || '',
      qty,
      rate,
      gst: it.gst || '18%',
      total: Number((qty * rate).toFixed(2)),
      isMasterOnly: Boolean(it.isMasterOnly),
      msp: Number(it.msp || 0),
      catalogRate: it.catalogRate || null
    };
    setItems(prev => [...prev, line]);
    setPendingItem(null);

    if (pendingCustomQueue.length > 0) {
      const [nextOne, ...rest] = pendingCustomQueue;
      openPendingItem(nextOne, rest);
    } else {
      const msg = lang === 'hi-IN'
        ? `${line.description} (${qty} × ₹${formatExactCurrency(rate)}) add ho gaya! Aur koi item? Ya "Final" bolein.`
        : `Added ${line.description} (${qty} × ₹${formatExactCurrency(rate)}). Any other item, or say "Done"?`;
      say(msg, { nextStage: STAGES.MORE_OR_FINISH });
    }
  }, [lang, pendingCustomQueue, openPendingItem, say]);

  const handleConfirmPending = useCallback((overrideItem = null) => {
    const target = overrideItem || pendingItem;
    if (!target) return;
    const rateNum = Number(pendingRate);
    if (!pendingRate || Number.isNaN(rateNum) || rateNum < 0) {
      setErrorMsg('Please enter a valid selling rate (₹) before confirming.');
      return;
    }
    const msp = Number(target.msp || 0);
    if (msp > 0 && rateNum < msp - 0.01) {
      setErrorMsg(`Blocked: ₹${formatExactCurrency(rateNum)} is below MSP (₹${formatExactCurrency(msp)}). Increase rate first.`);
      return;
    }
    setErrorMsg('');
    commitItemToCart({ ...target, qty: pendingQty, rate: rateNum });
  }, [pendingItem, pendingQty, pendingRate, commitItemToCart]);

  const handlePickSuggestion = useCallback((sug) => {
    const rate = sug.isRegularlySold && sug.rate ? String(sug.rate) : '';
    const next = {
      ...pendingItem,
      partCode: sug.partCode,
      description: sug.description || sug.partCode,
      gst: sug.gst || '18%',
      msp: Number(sug.msp || 0),
      catalogRate: sug.rate || null,
      isMasterOnly: Boolean(sug.isMasterOnly),
      matchType: sug.isMasterOnly ? 'MASTER_ONLY' : 'REGULAR',
      rate: rate || pendingRate
    };
    setPendingItem(next);
    setPendingRate(rate || pendingRate);
    setStage(STAGES.CONFIRM_ITEM);
    setErrorMsg('');
    say(
      lang === 'hi-IN'
        ? `Selected "${next.description}". Qty aur rate check karke Confirm dabaiye.`
        : `Selected "${next.description}". Check qty & rate, then confirm.`,
      { speak: false }
    );
  }, [pendingItem, pendingRate, lang, say]);

  const handleOpenAddNewForm = useCallback(() => {
    if (!pendingItem) return;
    setNewProdCode(String(pendingItem.partCode || '').toUpperCase());
    setNewProdName(pendingItem.englishName || pendingItem.description || '');
    setNewProdRate(pendingRate || (pendingItem.rate ? String(pendingItem.rate) : ''));
    setNewProdNdp('');
    setNewProdBrand(pendingItem.brandHint || brandOptions[0] || 'Bajaj');
    setErrorMsg('');
    setStage(STAGES.ADD_NEW_FORM);
  }, [pendingItem, pendingRate, brandOptions]);

  const handleSaveNewProduct = async (e) => {
    e.preventDefault();
    const code = newProdCode.trim().toUpperCase();
    const name = newProdName.trim();
    const sell = Number(newProdRate);
    const ndp = newProdNdp === '' ? 0 : Number(newProdNdp);
    if (!code) { setErrorMsg('Part Code / SKU is required.'); return; }
    if (!sell || Number.isNaN(sell) || sell <= 0) { setErrorMsg('Enter selling rate greater than ₹0.'); return; }
    if (ndp < 0 || Number.isNaN(ndp)) { setErrorMsg('Cost (NDP) cannot be negative.'); return; }

    setSavingNewProd(true);
    setErrorMsg('');
    try {
      const res = await addProductManualApi({
        partCode: code,
        description: name || code,
        brand: newProdBrand || 'Bajaj',
        gst: newProdGst || '18%',
        ndp,
        mrp: sell,
        pricingOverride: { mode: 'FIXED_PRICE', value: sell },
        isRegularlySold: true
      });
      if (onCatalogUpdated) await onCatalogUpdated();
      const saved = res?.item || {};
      commitItemToCart({
        partCode: saved.partCode || code,
        description: saved.description || name || code,
        qty: pendingQty,
        rate: sell,
        gst: saved.gst || newProdGst || '18%',
        isMasterOnly: false,
        msp: Number(saved.msp || 0)
      });
    } catch (err) {
      setErrorMsg(err.message || 'Could not add product.');
    } finally {
      setSavingNewProd(false);
    }
  };

  const handleUserUtterance = useCallback(async (rawText) => {
    const text = String(rawText || '').trim();
    if (!text) return;
    stopSpeaking();
    setErrorMsg('');
    setInterimText('');
    setTypedInput('');
    setMessages(prev => [...prev, makeMsg('user', text)]);
    setProcessing(true);

    try {
      const res = await parseVoiceTurnApi({
        transcript: text,
        stage,
        currentDraft: { customerName, customerPhone, vehicleNumber, items, pendingProduct: pendingItem }
      });
      if (res?.status) setGeminiStatus(res.status);
      const parsed = res?.result || {};
      setLastUsedAi(Boolean(parsed.usedAi));

      if (parsed.docType) setDocType(parsed.docType);
      if (parsed.customerName) setCustomerName(parsed.customerName);
      if (parsed.customerPhone) setCustomerPhone(parsed.customerPhone);
      if (parsed.vehicleNumber) setVehicleNumber(parsed.vehicleNumber);

      // Global Finish shortcut
      if (parsed.intent === 'FINISH' || parsed.confirmAction === 'finish') {
        if (items.length === 0 && !(parsed.items?.length)) {
          say(lang === 'hi-IN' ? 'Abhi koi item add nahi hua hai. Pehle product ka naam boliye.' : 'No items added yet. Please name a product first.', { nextStage: STAGES.PRODUCT });
          return;
        }
        const tot = items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.rate) || 0), 0);
        say(
          lang === 'hi-IN'
            ? `Total ₹${formatExactCurrency(tot)} hua. Niche se "Load into Bill" dabaiye!`
            : `Total is ₹${formatExactCurrency(tot)}. Tap "Load into Bill" below!`,
          { nextStage: STAGES.SUMMARY }
        );
        return;
      }

      // Add New Product shortcut
      if (parsed.intent === 'ADD_NEW_PRODUCT' && (stage === STAGES.NOT_FOUND || stage === STAGES.CONFIRM_ITEM)) {
        handleOpenAddNewForm();
        return;
      }

      // Bill-Only line shortcut
      if (parsed.intent === 'BILL_ONLY' && pendingItem) {
        if (pendingRate && Number(pendingRate) >= 0) {
          commitItemToCart({ ...pendingItem, partCode: '', isMasterOnly: false, msp: 0, qty: pendingQty, rate: Number(pendingRate) });
        } else {
          setStage(STAGES.CONFIRM_ITEM);
          say(lang === 'hi-IN' ? 'Qty aur rate dal kar Confirm dabaiye.' : 'Enter qty & rate, then confirm.');
        }
        return;
      }

      // Stage-specific transitions
      if (stage === STAGES.CUSTOMER) {
        if (Array.isArray(parsed.items) && parsed.items.length > 0) {
          // One-shot full bill sentence!
          const [first, ...rest] = parsed.items;
          openPendingItem(first, rest);
          return;
        }
        if (parsed.intent === 'SKIP') {
          setCustomerName('Walk-in Customer');
          say(lang === 'hi-IN' ? 'Theek hai, Walk-in Customer. Mobile ya gaadi number? (Ya "Skip")' : 'Okay, Walk-in Customer. Phone or vehicle number? (Or "Skip")', { nextStage: STAGES.DETAILS });
        } else {
          const name = parsed.customerName || text;
          setCustomerName(name);
          say(lang === 'hi-IN' ? `${name}! Mobile ya gaadi number batayein? (Ya "Skip" bolein)` : `${name}! Phone or vehicle number? (Or say "Skip")`, { nextStage: STAGES.DETAILS });
        }
        return;
      }

      if (stage === STAGES.DETAILS) {
        if (Array.isArray(parsed.items) && parsed.items.length > 0) {
          const [first, ...rest] = parsed.items;
          openPendingItem(first, rest);
          return;
        }
        say(lang === 'hi-IN' ? 'Kaunsa product dena hai?' : 'Which product should I add?', { nextStage: STAGES.PRODUCT });
        return;
      }

      if (stage === STAGES.CONFIRM_ITEM) {
        if (parsed.confirmAction === 'yes' || parsed.intent === 'CONFIRM') {
          handleConfirmPending();
          return;
        }
        if (parsed.confirmAction === 'no' || parsed.intent === 'REJECT') {
          setPendingItem(null);
          say(lang === 'hi-IN' ? 'Theek hai, phir se product ka naam boliye.' : 'Okay, please say the product name again.', { nextStage: STAGES.PRODUCT });
          return;
        }
        if (parsed.qty !== null && parsed.qty > 0) setPendingQty(parsed.qty);
        if (parsed.rate !== null && parsed.rate >= 0) setPendingRate(String(parsed.rate));
        if (Array.isArray(parsed.items) && parsed.items.length > 0) {
          openPendingItem(parsed.items[0], parsed.items.slice(1));
          return;
        }
        say(lang === 'hi-IN' ? 'Qty/rate update kar diya — Confirm dabaiye ya "Haan" bolein.' : 'Updated — tap Confirm or say "Yes".', { speak: false });
        return;
      }

      if (stage === STAGES.NOT_FOUND) {
        if (parsed.confirmAction === 'no' || parsed.intent === 'REJECT') {
          setPendingItem(null);
          say(lang === 'hi-IN' ? 'Theek hai, dusra product ka naam boliye.' : 'Okay, say another product name.', { nextStage: STAGES.PRODUCT });
          return;
        }
        if (Array.isArray(parsed.items) && parsed.items.length > 0) {
          openPendingItem(parsed.items[0], parsed.items.slice(1));
          return;
        }
        say(lang === 'hi-IN' ? 'Niche se "Naya Product Add Karo" ya "Sirf Bill Pe Likho" chuniye.' : 'Choose "Add New Product" or "Bill Only Line" below.');
        return;
      }

      if (stage === STAGES.PRODUCT || stage === STAGES.MORE_OR_FINISH) {
        if (parsed.intent === 'SKIP') {
          const tot = items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.rate) || 0), 0);
          if (items.length > 0) {
            say(lang === 'hi-IN' ? `Total ₹${formatExactCurrency(tot)} hua. Bill load karein?` : `Total is ₹${formatExactCurrency(tot)}. Ready to load bill?`, { nextStage: STAGES.SUMMARY });
          } else {
            say(lang === 'hi-IN' ? 'Pehle kam se kam 1 product batayein.' : 'Please add at least 1 product first.');
          }
          return;
        }
        if (Array.isArray(parsed.items) && parsed.items.length > 0) {
          openPendingItem(parsed.items[0], parsed.items.slice(1));
          return;
        }
        say(parsed.replyHinglish || (lang === 'hi-IN' ? 'Samajh nahi aaya — product ka naam dobara boliye.' : 'Did not catch that — please repeat the product name.'));
        return;
      }

      if (stage === STAGES.SUMMARY && Array.isArray(parsed.items) && parsed.items.length > 0) {
        openPendingItem(parsed.items[0], parsed.items.slice(1));
      }
    } catch (err) {
      setErrorMsg(err.message || 'Voice processing error.');
    } finally {
      setProcessing(false);
    }
  }, [stage, customerName, customerPhone, vehicleNumber, items, pendingItem, pendingQty, pendingRate, lang, say, openPendingItem, handleConfirmPending, handleOpenAddNewForm, commitItemToCart]);

  const toggleMic = () => {
    if (listening) {
      try { recRef.current?.stop(); } catch (_) {}
      setListening(false);
      return;
    }
    if (!caps.canListen) {
      setErrorMsg(
        caps.insecureLan
          ? 'Phone browser blocks mic on plain http:// Wi-Fi. Use Chrome flag or type below!'
          : 'Voice mic unavailable in this browser. Type your reply below!'
      );
      return;
    }
    stopSpeaking();
    setErrorMsg('');
    setInterimText('');
    setListening(true);
    recRef.current = startListening({
      lang,
      onInterim: (t) => setInterimText(t),
      onResult: (finalText) => {
        setListening(false);
        setInterimText('');
        handleUserUtterance(finalText);
      },
      onError: (msg) => {
        setErrorMsg(msg);
        setListening(false);
      },
      onEnd: () => {
        setListening(false);
      }
    });
  };

  const handleLoadBill = (targetDocType = docType) => {
    stopSpeaking();
    if (onLoadIntoBill) {
      onLoadIntoBill({
        docType: targetDocType,
        customerName: customerName || 'Walk-in Customer',
        customerPhone,
        vehicleNumber,
        notes: 'Created via Voice Billing Assistant',
        items
      });
    }
    onClose();
  };

  if (!isOpen) return null;

  const usage = geminiStatus?.usage || {};
  const aiConfigured = Boolean(geminiStatus?.configured);

  const stepIndex =
    stage === STAGES.CUSTOMER ? 0
      : stage === STAGES.DETAILS ? 1
        : [STAGES.PRODUCT, STAGES.CONFIRM_ITEM, STAGES.NOT_FOUND, STAGES.ADD_NEW_FORM, STAGES.MORE_OR_FINISH].includes(stage) ? 2
          : 3;

  return (
    <div {...backdropCloseProps(onClose)} className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-slate-950/75 sm:p-4 animate-pop">
      <div className="bg-white w-full sm:max-w-2xl sm:rounded-3xl rounded-t-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="bg-zinc-950 text-white px-5 py-3.5 flex items-center justify-between gap-2 shrink-0 border-b border-zinc-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center shrink-0">
              <Mic className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-extrabold truncate">Voice Billing Assistant</h2>
                <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                  aiConfigured ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-zinc-800 text-zinc-300 border border-zinc-700'
                }`}>
                  {aiConfigured
                    ? `Gemini AI${usage.requestsToday !== undefined ? ` • ${usage.requestsToday}/${geminiStatus.freeDailyLimit || 250}` : ''}`
                    : 'Local Free'}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 truncate">
                {lastUsedAi === false && aiConfigured ? 'Using free offline fallback' : 'Hinglish / Hindi / English guided billing'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setLang(l => (l === 'hi-IN' ? 'en-IN' : 'hi-IN'))}
              className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] font-bold text-zinc-200 cursor-pointer"
              title="Switch speech language"
            >
              {lang === 'hi-IN' ? 'HI / Hinglish' : 'EN'}
            </button>
            <button
              type="button"
              onClick={() => { setMuted(m => { if (!m) stopSpeaking(); return !m; }); }}
              aria-label={muted ? 'Unmute voice' : 'Mute voice'}
              className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
            </button>
            <button
              type="button"
              onClick={resetSession}
              aria-label="Restart voice bill"
              className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => { stopSpeaking(); onClose(); }}
              aria-label="Close voice assistant"
              className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-300 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Step Progress Strip */}
        <div className="px-5 py-2 bg-zinc-50 border-b border-zinc-200 flex items-center gap-2 text-[11px] font-bold shrink-0">
          {['Customer', 'Details', 'Products', 'Finish'].map((lbl, idx) => (
            <React.Fragment key={lbl}>
              <span className={`px-2 py-0.5 rounded-full ${
                idx < stepIndex ? 'bg-emerald-100 text-emerald-800'
                  : idx === stepIndex ? 'bg-zinc-900 text-white'
                    : 'text-zinc-400'
              }`}>
                {idx < stepIndex ? '✓ ' : `${idx + 1}. `}{lbl}
              </span>
              {idx < 3 && <span className="text-zinc-300">›</span>}
            </React.Fragment>
          ))}
        </div>

        {/* Insecure LAN Mic Notice */}
        {caps.insecureLan && (
          <div className="mx-4 mt-2.5 px-3 py-2 rounded-xl bg-amber-50 border border-amber-300 text-[11px] text-amber-950 flex items-start gap-2 shrink-0">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong>Mobile HTTP Mic Note:</strong> Chrome blocks mic on plain <code>http://</code> Wi-Fi. Type below, OR on Android Chrome open <code>chrome://flags/#unsafely-treat-insecure-origin-as-secure</code> and add <code>{caps.origin}</code> once.
            </span>
          </div>
        )}

        {/* Chat History + Interactive Cards */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F4F3EE]/60">
          {messages.map(m => (
            <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[88%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed shadow-xs ${
                m.role === 'user'
                  ? 'bg-zinc-900 text-white rounded-br-sm font-semibold'
                  : 'bg-white text-zinc-900 border border-zinc-200 rounded-bl-sm'
              }`}>
                {m.text}
              </div>
            </div>
          ))}

          {interimText && (
            <div className="flex justify-end">
              <div className="max-w-[88%] px-3.5 py-2 rounded-2xl text-xs bg-emerald-100 text-emerald-900 border border-emerald-300 italic">
                “{interimText}…”
              </div>
            </div>
          )}

          {processing && (
            <div className="flex justify-start">
              <div className="px-3.5 py-2 rounded-2xl text-xs bg-white border border-zinc-200 text-zinc-500 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600 animate-pulse" />
                <span>Samajh raha hoon…</span>
              </div>
            </div>
          )}

          {/* CONFIRM MATCHED PRODUCT CARD */}
          {stage === STAGES.CONFIRM_ITEM && pendingItem && (
            <div className="bg-white border-2 border-emerald-500 rounded-2xl p-3.5 space-y-3 shadow-sm text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono font-black text-zinc-900">{pendingItem.partCode}</span>
                    {pendingItem.matchType === 'MASTER_ONLY' ? (
                      <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                        Master Only • MSP ₹{formatExactCurrency(pendingItem.msp)}
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300">
                        My Store
                      </span>
                    )}
                  </div>
                  <div className="font-semibold text-zinc-700 mt-0.5">{pendingItem.description}</div>
                </div>
                <span className="text-[11px] font-mono font-bold text-zinc-500 shrink-0">{pendingItem.gst || '18%'}</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-zinc-500 block">Quantity</span>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    value={pendingQty}
                    onChange={(e) => setPendingQty(e.target.value)}
                    className="w-full h-10 px-3 bg-zinc-50 border border-zinc-300 rounded-xl font-mono font-bold text-sm"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-zinc-500 block">
                    Rate (₹){pendingItem.msp > 0 ? ` ≥ ${formatExactCurrency(pendingItem.msp)}` : ''}
                  </span>
                  <input
                    type="number"
                    step="any"
                    value={pendingRate}
                    onChange={(e) => setPendingRate(e.target.value)}
                    placeholder="Enter ₹ rate"
                    className="w-full h-10 px-3 bg-zinc-50 border border-zinc-300 rounded-xl font-mono font-bold text-sm"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleConfirmPending()}
                  className="flex-1 h-10 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" /> Confirm &amp; Add
                </button>
                <button
                  type="button"
                  onClick={() => { setPendingItem(null); setStage(STAGES.PRODUCT); say('Theek hai, dusra product ka naam boliye.', { speak: false }); }}
                  className="px-3.5 h-10 border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-700 font-bold rounded-xl cursor-pointer"
                >
                  Wrong Item
                </button>
              </div>
            </div>
          )}

          {/* NOT FOUND CARD */}
          {stage === STAGES.NOT_FOUND && pendingItem && (
            <div className="bg-amber-50 border-2 border-amber-400 rounded-2xl p-3.5 space-y-2.5 text-xs">
              <div className="font-bold text-amber-950">
                “{pendingItem.description || pendingItem.rawDescription}” catalog mein nahi mila
              </div>

              {Array.isArray(pendingItem.suggestedMatches) && pendingItem.suggestedMatches.length > 0 && (
                <div className="space-y-1">
                  <span className="text-[11px] font-bold text-amber-900 block">Kya inmein se koi hai?</span>
                  <div className="space-y-1">
                    {pendingItem.suggestedMatches.slice(0, 3).map(sug => (
                      <button
                        key={sug.partCode}
                        type="button"
                        onClick={() => handlePickSuggestion(sug)}
                        className="w-full text-left px-3 py-2 rounded-xl bg-white border border-amber-200 hover:border-blue-500 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-zinc-900 mr-1.5">{sug.partCode}</span>
                          <span className="text-zinc-600 truncate">{sug.description}</span>
                        </div>
                        <span className="font-mono font-bold text-emerald-700 shrink-0">
                          {sug.isMasterOnly ? `MSP ₹${formatExactCurrency(sug.msp)}` : `₹${formatExactCurrency(sug.rate)}`}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleOpenAddNewForm}
                  className="flex-1 h-10 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <PackagePlus className="w-4 h-4" /> Naya Product Add Karo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStage(STAGES.CONFIRM_ITEM);
                    setPendingItem({ ...pendingItem, partCode: '', isMasterOnly: false, msp: 0, matchType: 'CUSTOM' });
                  }}
                  className="flex-1 h-10 bg-white border border-amber-400 hover:bg-amber-100 text-amber-950 font-bold rounded-xl cursor-pointer"
                >
                  Sirf Bill Pe Likho
                </button>
              </div>
            </div>
          )}

          {/* INLINE QUICK ADD NEW PRODUCT FORM */}
          {stage === STAGES.ADD_NEW_FORM && (
            <form onSubmit={handleSaveNewProduct} className="bg-white border-2 border-blue-500 rounded-2xl p-3.5 space-y-2.5 text-xs">
              <div className="font-extrabold text-blue-950 flex items-center gap-1.5">
                <PackagePlus className="w-4 h-4 text-blue-600" />
                <span>Quick Add to Store Regular List</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  placeholder="Part Code / SKU *"
                  value={newProdCode}
                  onChange={(e) => setNewProdCode(e.target.value.toUpperCase())}
                  className="h-9 px-2.5 border border-zinc-300 rounded-xl font-mono font-bold"
                />
                <select
                  value={newProdBrand}
                  onChange={(e) => setNewProdBrand(e.target.value)}
                  className="h-9 px-2.5 border border-zinc-300 rounded-xl font-bold bg-white"
                >
                  {brandOptions.map(b => <option key={b} value={b}>{b}</option>)}
                </select>
                <input
                  placeholder="Product Name / Description"
                  value={newProdName}
                  onChange={(e) => setNewProdName(e.target.value)}
                  className="col-span-2 h-9 px-2.5 border border-zinc-300 rounded-xl font-semibold"
                />
                <input
                  type="number"
                  step="any"
                  placeholder="Cost NDP ₹ (Optional)"
                  value={newProdNdp}
                  onChange={(e) => setNewProdNdp(e.target.value)}
                  className="h-9 px-2.5 border border-zinc-300 rounded-xl font-mono"
                />
                <input
                  type="number"
                  step="any"
                  required
                  placeholder="Selling Price ₹ *"
                  value={newProdRate}
                  onChange={(e) => setNewProdRate(e.target.value)}
                  className="h-9 px-2.5 border border-emerald-400 rounded-xl font-mono font-bold"
                />
                <select
                  value={newProdGst}
                  onChange={(e) => setNewProdGst(e.target.value)}
                  className="h-9 px-2.5 border border-zinc-300 rounded-xl font-bold bg-white"
                >
                  {['0%', '5%', '12%', '18%', '28%'].map(g => <option key={g} value={g}>{g} GST</option>)}
                </select>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStage(STAGES.NOT_FOUND)}
                    className="px-3 h-9 border border-zinc-300 rounded-xl font-bold text-zinc-600 cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={savingNewProd}
                    className="flex-1 h-9 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-xl cursor-pointer disabled:opacity-50"
                  >
                    {savingNewProd ? 'Saving…' : 'Save & Add'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {errorMsg && (
            <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-300 text-[11px] font-bold text-red-800 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Live Draft Bill Strip */}
        {(customerName || vehicleNumber || items.length > 0) && (
          <div className="px-4 py-2.5 bg-zinc-50 border-t border-zinc-200 space-y-1.5 shrink-0 max-h-36 overflow-y-auto text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap text-[11px] font-bold text-zinc-700">
                <span>👤 {customerName || 'Walk-in'}</span>
                {customerPhone && <span className="font-mono text-zinc-500">• {customerPhone}</span>}
                {vehicleNumber && <span className="font-mono bg-zinc-200 px-1.5 rounded">{vehicleNumber}</span>}
              </div>
              <span className="font-mono font-black text-emerald-700 text-sm shrink-0">
                ₹{formatExactCurrency(grandTotal)}
              </span>
            </div>
            {items.map((it, idx) => (
              <div key={idx} className="flex items-center justify-between gap-2 text-[11px] bg-white border border-zinc-200 rounded-lg px-2.5 py-1">
                <span className="truncate font-semibold text-zinc-800">
                  {it.qty} × {it.description}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono font-bold">₹{formatExactCurrency(it.total)}</span>
                  <button
                    type="button"
                    onClick={() => setItems(prev => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove item"
                    className="text-red-500 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Quick Tap Chips + Mic & Type Controls */}
        <div className="p-3.5 bg-white border-t border-zinc-200 space-y-2.5 shrink-0">
          {/* Context-aware 1-tap shortcuts */}
          <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
            {stage === STAGES.CUSTOMER && (
              <button type="button" onClick={() => handleUserUtterance('Walk-in')} className="px-2.5 py-1 rounded-full bg-zinc-100 hover:bg-zinc-200 font-bold text-zinc-700 cursor-pointer">
                Walk-in Customer
              </button>
            )}
            {stage === STAGES.DETAILS && (
              <button type="button" onClick={() => handleUserUtterance('Skip')} className="px-2.5 py-1 rounded-full bg-zinc-100 hover:bg-zinc-200 font-bold text-zinc-700 cursor-pointer">
                Skip Details ›
              </button>
            )}
            {(stage === STAGES.MORE_OR_FINISH || stage === STAGES.SUMMARY) && items.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => handleLoadBill('BILL')}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold flex items-center gap-1 cursor-pointer"
                >
                  <Receipt className="w-3.5 h-3.5" /> Load into Tax Bill
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadBill('ESTIMATE')}
                  className="px-3 py-1.5 rounded-xl bg-amber-100 border border-amber-300 text-amber-950 font-extrabold flex items-center gap-1 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" /> As Estimate
                </button>
                <button
                  type="button"
                  onClick={() => say(lang === 'hi-IN' ? 'Kaunsa aur product add karna hai?' : 'Which other product?', { nextStage: STAGES.PRODUCT })}
                  className="px-2.5 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add More
                </button>
              </>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (typedInput.trim()) handleUserUtterance(typedInput);
            }}
            className="flex items-center gap-2"
          >
            <button
              type="button"
              onClick={toggleMic}
              aria-label={listening ? 'Stop listening' : 'Start speaking'}
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 cursor-pointer transition shadow-sm ${
                listening
                  ? 'bg-red-600 hover:bg-red-700 text-white animate-pulse'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
              }`}
            >
              {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            <input
              type="text"
              value={typedInput}
              onChange={(e) => setTypedInput(e.target.value)}
              placeholder={
                listening
                  ? (lang === 'hi-IN' ? 'Sun raha hoon… boliye!' : 'Listening… speak now!')
                  : (lang === 'hi-IN' ? 'Boliye ya type karein (e.g. Ramesh ko 2 Exide 35L)...' : 'Speak or type here…')
              }
              className="flex-1 h-12 px-3.5 bg-zinc-50 border border-zinc-300 rounded-2xl text-xs sm:text-sm font-medium focus:bg-white focus:border-emerald-600"
            />

            <button
              type="submit"
              disabled={!typedInput.trim() || processing}
              aria-label="Send message"
              className="w-12 h-12 rounded-2xl bg-zinc-900 hover:bg-zinc-800 disabled:opacity-40 text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
