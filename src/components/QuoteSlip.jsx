import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  FileText, Printer, Copy, Check, Trash2, Plus, Search, User, Phone,
  X, Minus, Edit3, Save, ListFilter, ChevronDown, MapPin, Calendar,
  History, RefreshCw, ArrowLeft
} from 'lucide-react';
import {
  fetchQuotationsApi,
  saveQuotationApi,
  deleteQuotationApi
} from '../api';
import ConfirmModal from './ConfirmModal';
import TablePaginationBar from './TablePaginationBar';
import UnsavedChangesModal from './UnsavedChangesModal';
import { DEFAULT_TAX_SLABS } from '../utils/pricing';
import { previewOrPrint, exportAsPdf } from '../utils/printHelper';
import { backdropCloseProps, advanceFormFocus, retreatFormFocus } from '../utils/modalHelper';
import { formatTypedDate } from '../utils/dateHelper';
import {
  PRESET_BRAND_LOGOS,
  PresetLogoSvg,
  resolveQuoteCustomization
} from '../utils/quoteBranding';

const getTodayDmy = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

const formatExact = (val) => {
  const num = Number(val) || 0;
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: num % 1 !== 0 ? 2 : 0,
    maximumFractionDigits: 2
  });
};

export default function QuoteSlip({
  quoteItems,
  onRemoveItem,
  onUpdateQty,
  onEditItem,
  onClearAll,
  onLoadQuoteItems,
  allProducts,
  settings = {},
  branchDetails = {},
  quickCreateNonce = 0,
  onDraftStatusChange,
  draftActionReq = null,
  onMinimizeNavigate
}) {
  const [quoteView, setQuoteView] = useState('history'); // Opens Saved Quotations List first -> Create Quotation
  const quickCreateHandledRef = useRef(0);
  const [savedQuotes, setSavedQuotes] = useState([]);
  const [loadingSavedQuotes, setLoadingSavedQuotes] = useState(false);
  const [savedQuoteSearch, setSavedQuoteSearch] = useState('');
  const [quotePageSize, setQuotePageSize] = useState(50);
  const [quoteCurrentPage, setQuoteCurrentPage] = useState(1);
  const quoteTableScrollRef = useRef(null);

  useEffect(() => {
    setQuoteCurrentPage(1);
    if (quoteTableScrollRef.current) quoteTableScrollRef.current.scrollTop = 0;
  }, [savedQuoteSearch, quotePageSize]);
  const [activeQuoteNumber, setActiveQuoteNumber] = useState(null);
  const [savingQuote, setSavingQuote] = useState(false);
  const [quoteSaveMsg, setQuoteSaveMsg] = useState('');
  const [quoteToDelete, setQuoteToDelete] = useState(null);
  const [isQuoteMinimized, setIsQuoteMinimized] = useState(false);
  const [showQuoteUnsavedModal, setShowQuoteUnsavedModal] = useState(false);
  const quoteBaselineRef = useRef(null);
  const lastQuoteDraftReqRef = useRef(0);

  const [quoteDate, setQuoteDate] = useState(getTodayDmy);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [validityText, setValidityText] = useState('Valid for 7 days');
  const [copied, setCopied] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [itemToRemove, setItemToRemove] = useState(null);

  // Quotation Fields & Brand Logos loaded cleanly from Global Settings
  const { visibleFields, activePresetLogos, customLogos, logoPosition } = resolveQuoteCustomization(settings);

  // Unified Catalog Search & Side Browser Panel (Tally-style, zero overlapping dropdowns)
  const [listScope, setListScope] = useState('REGULAR'); // 'ALL' | 'REGULAR'
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [unifiedHighlightIdx, setUnifiedHighlightIdx] = useState(0);
  const customerNameInputRef = useRef(null);
  const quoteFormRef = useRef(null);
  const sideQuoteListRef = useRef(null);
  const sideQuoteSearchRef = useRef(null);

  // In-Quotation Row Editor Modal
  const [editingRow, setEditingRow] = useState(null);
  const [loadedCatalogCode, setLoadedCatalogCode] = useState('');
  const [editForm, setEditForm] = useState({
    partCode: '',
    description: '',
    gst: '18%',
    mrp: 0,
    finalPriceWithTax: 0,
    qty: 1
  });
  const [editCatalogQuery, setEditCatalogQuery] = useState('');
  const [showTopCatalogSuggest, setShowTopCatalogSuggest] = useState(false);
  const [topHighlightIdx, setTopHighlightIdx] = useState(-1);
  const [showInlinePartSuggest, setShowInlinePartSuggest] = useState(false);
  const [inlineHighlightIdx, setInlineHighlightIdx] = useState(-1);
  const topSuggestWrapRef = useRef(null);
  const inlineSuggestWrapRef = useRef(null);

  useEffect(() => {
    loadSavedQuotes();
  }, []);

  const loadSavedQuotes = async () => {
    setLoadingSavedQuotes(true);
    try {
      const res = await fetchQuotationsApi();
      if (res && res.success) {
        setSavedQuotes(res.quotations || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingSavedQuotes(false);
    }
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (topSuggestWrapRef.current && !topSuggestWrapRef.current.contains(e.target)) {
        setShowTopCatalogSuggest(false);
      }
      if (inlineSuggestWrapRef.current && !inlineSuggestWrapRef.current.contains(e.target)) {
        setShowInlinePartSuggest(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const productsArr = useMemo(() => Object.values(allProducts || {}), [allProducts]);
  const taxSlabs = Array.isArray(settings?.taxSlabs) && settings.taxSlabs.length > 0
    ? settings.taxSlabs
    : DEFAULT_TAX_SLABS;

  const availableBrands = useMemo(() => {
    const set = new Set();
    productsArr.forEach(p => {
      if (p.brand) set.add(p.brand.trim());
    });
    return Array.from(set).sort();
  }, [productsArr]);

  const regularCount = useMemo(
    () => productsArr.filter(p => Boolean(p.isRegularlySold)).length,
    [productsArr]
  );

  // Default to Regular List when it has items, otherwise All Catalog
  const effectiveScope = listScope === 'REGULAR' && regularCount === 0 ? 'ALL' : listScope;

  const fetchListOptions = useMemo(() => {
    return productsArr
      .filter(p => (effectiveScope === 'REGULAR' ? Boolean(p.isRegularlySold) : true))
      .filter(p => (brandFilter === 'ALL' ? true : (p.brand || 'MG India') === brandFilter))
      .sort((a, b) => String(a.partCode || '').localeCompare(String(b.partCode || '')));
  }, [productsArr, effectiveScope, brandFilter]);

  // Unified filtered search + dropdown options (respects listScope & brandFilter + searchQuery)
  const unifiedMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return fetchListOptions.slice(0, 60);
    const tokens = q.split(/\s+/).filter(Boolean);
    return fetchListOptions
      .filter(p => {
        const hay = `${p.partCode || ''} ${p.description || ''} ${p.brand || ''} ${(p.previousPartCodes || []).join(' ')}`.toLowerCase();
        return tokens.every(t => hay.includes(t));
      })
      .slice(0, 60);
  }, [fetchListOptions, searchQuery]);

  const findCatalogProduct = (code) => {
    const upper = String(code || '').trim().toUpperCase();
    if (!upper) return null;
    return allProducts?.[upper] || productsArr.find(p => String(p.partCode || '').trim().toUpperCase() === upper) || null;
  };

  const handlePickCatalogToQuote = (prod, openEditorImmediately = false) => {
    if (!prod) return;
    const existing = quoteItems.find(it => String(it.partCode || '').trim().toUpperCase() === String(prod.partCode || '').trim().toUpperCase());
    if (existing) {
      const nextQty = (Number(existing.qty) || 1) + 1;
      onUpdateQty(prod, nextQty);
      if (openEditorImmediately) openRowEditor({ ...existing, qty: nextQty });
    } else {
      onUpdateQty(prod, 1);
      if (openEditorImmediately) openRowEditor({ ...prod, qty: 1 });
    }
    setSearchQuery('');
    setUnifiedHighlightIdx(0);
    if (!openEditorImmediately) {
      setTimeout(() => sideQuoteSearchRef.current?.focus(), 0);
    }
  };

  const scrollSideQuoteIntoView = (idx) => {
    setTimeout(() => {
      const btn = sideQuoteListRef.current?.querySelector(`[data-qt-side-item="${idx}"]`);
      if (btn && typeof btn.scrollIntoView === 'function') {
        btn.scrollIntoView({ block: 'nearest' });
      }
    }, 0);
  };

  const handleQuoteFormKeyDown = (e) => {
    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      if (quoteItems.length > 0 && !savingQuote) handleSaveCurrentQuotation();
      return;
    }

    if (e.key === 'Backspace' && !e.defaultPrevented && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const tag = e.target?.tagName;
      const type = String(e.target?.type || '').toLowerCase();
      const isEmptyText =
        (tag === 'INPUT' || tag === 'TEXTAREA') &&
        !['checkbox', 'radio', 'button', 'submit', 'file'].includes(type) &&
        String(e.target.value || '') === '';
      const isNonText = tag === 'SELECT' || tag === 'BUTTON' || type === 'checkbox' || type === 'radio';
      if (isEmptyText || isNonText) {
        if (retreatFormFocus(e.target, quoteFormRef.current)) {
          e.preventDefault();
          e.stopPropagation();
        }
      }
      return;
    }

    if (e.key !== 'Enter' || e.defaultPrevented || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = e.target?.tagName;
    const type = String(e.target?.type || '').toLowerCase();
    if (type === 'submit' || tag === 'BUTTON') return;
    if (e.target?.closest('[data-ssm-skip-enter="1"]')) return;

    // After Customer Address, jump right into the Product Search side panel
    if (e.target?.dataset?.qtAddress === '1') {
      e.preventDefault();
      e.stopPropagation();
      sideQuoteSearchRef.current?.focus();
      return;
    }

    if (advanceFormFocus(e.target, quoteFormRef.current)) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const openRowEditor = (item) => {
    const catProd = findCatalogProduct(item?.partCode);
    setEditingRow(item);
    setLoadedCatalogCode(catProd?.partCode || '');
    setEditCatalogQuery('');
    setShowTopCatalogSuggest(false);
    setShowInlinePartSuggest(false);
    setEditForm({
      partCode: item.partCode || '',
      description: item.description || catProd?.description || '',
      gst: item.gst || catProd?.gst || '18%',
      mrp: Number(item.mrp ?? catProd?.mrp) || 0,
      finalPriceWithTax: Number(item.finalPriceWithTax ?? catProd?.finalPriceWithTax) || 0,
      qty: Number(item.qty) || 1
    });
  };

  const filterCatalogMatches = (rawQuery, limit = 50) => {
    const q = String(rawQuery || '').trim().toLowerCase();
    if (!q) return productsArr.slice(0, limit);
    const tokens = q.split(/\s+/).filter(Boolean);
    return productsArr
      .filter(p => {
        const hay = `${p.partCode || ''} ${p.description || ''} ${p.brand || ''} ${(p.previousPartCodes || []).join(' ')}`.toLowerCase();
        return tokens.every(t => hay.includes(t));
      })
      .slice(0, limit);
  };

  // Top blue panel search matches across ALL parts
  const topCatalogSuggestions = useMemo(
    () => filterCatalogMatches(editCatalogQuery, 60),
    [editCatalogQuery, productsArr]
  );

  // Direct Part Code input suggestions
  const inlinePartCodeSuggestions = useMemo(
    () => filterCatalogMatches(editForm.partCode, 25),
    [editForm.partCode, productsArr]
  );

  const handleReplacePartFromCatalog = (codeOrProd) => {
    const prod = typeof codeOrProd === 'object' && codeOrProd !== null
      ? codeOrProd
      : findCatalogProduct(codeOrProd);
    if (!prod) return;
    setLoadedCatalogCode(prod.partCode);
    setEditForm(prev => ({
      ...prev,
      partCode: prod.partCode,
      description: prod.description || prev.description,
      gst: prod.gst || '18%',
      mrp: Number(prod.mrp) || 0,
      finalPriceWithTax: Number(prod.finalPriceWithTax) || 0
    }));
    setEditCatalogQuery(prod.partCode);
    setShowTopCatalogSuggest(false);
    setShowInlinePartSuggest(false);
  };

  const handleDirectPartCodeChange = (rawVal) => {
    const upper = rawVal.toUpperCase();
    const exactMatch = findCatalogProduct(upper);
    // Immediately auto-fill part details when typing an exact catalog Part Code different from the currently loaded one
    if (exactMatch && exactMatch.partCode !== loadedCatalogCode) {
      handleReplacePartFromCatalog(exactMatch);
      return;
    }
    setEditForm(f => ({ ...f, partCode: rawVal }));
    setShowInlinePartSuggest(true);
  };

  const computeQuoteLineFinancials = (finalRate, gstStr) => {
    const rate = parseFloat(String(gstStr || '0').replace('%', '')) || 0;
    const finalNum = Number(finalRate) || 0;
    const excl = rate > 0 ? Number((finalNum / (1 + rate / 100)).toFixed(2)) : finalNum;
    const tax = Number((finalNum - excl).toFixed(2));
    return { sellingPriceExclTax: excl, taxAmount: tax, finalPriceWithTax: finalNum };
  };

  const handleSaveQuoteRow = () => {
    if (!editingRow) return;
    const cleanCode = editForm.partCode.trim().toUpperCase();
    if (!cleanCode) return;

    // Prevent duplicate partCode rows that break edit/remove actions
    const oldCodeUpper = String(editingRow.partCode || '').trim().toUpperCase();
    if (cleanCode !== oldCodeUpper && quoteItems.some(it => String(it.partCode || '').trim().toUpperCase() === cleanCode)) {
      alert(`Part Code "${cleanCode}" is already in this quotation. Update its quantity instead of creating a duplicate row.`);
      return;
    }

    const rateNum = Number(editForm.finalPriceWithTax);
    if (Number.isNaN(rateNum) || rateNum < 0) {
      alert('Rate cannot be negative.');
      return;
    }
    const catProd = findCatalogProduct(cleanCode);
    const catMsp = Number(catProd?.msp ?? catProd?.tip ?? 0);
    if (catMsp > 0 && rateNum < catMsp - 0.01) {
      alert(`Blocked: Rate ₹${formatExact(rateNum)} is below Minimum Selling Price (MSP: ₹${formatExact(catMsp)}).`);
      return;
    }

    const financials = computeQuoteLineFinancials(rateNum, editForm.gst);
    const updatedLine = {
      ...editingRow,
      partCode: cleanCode,
      description: editForm.description.trim() || editingRow.description || cleanCode,
      gst: String(editForm.gst || '18%').endsWith('%') ? String(editForm.gst) : `${editForm.gst}%`,
      mrp: Number(editForm.mrp) || 0,
      qty: Math.max(1, parseInt(editForm.qty, 10) || 1),
      ...financials
    };

    if (onEditItem) {
      onEditItem(editingRow.partCode, updatedLine);
    }
    setEditingRow(null);
  };

  const subtotalExclTax = quoteItems.reduce((acc, it) => acc + ((Number(it.sellingPriceExclTax) || 0) * (Number(it.qty) || 0)), 0);
  const totalTax = quoteItems.reduce((acc, it) => acc + ((Number(it.taxAmount) || 0) * (Number(it.qty) || 0)), 0);
  const grandTotal = quoteItems.reduce((acc, it) => acc + ((Number(it.finalPriceWithTax) || 0) * (Number(it.qty) || 0)), 0);

  const handleSaveCurrentQuotation = async () => {
    if (quoteItems.length === 0) return;
    setSavingQuote(true);
    setQuoteSaveMsg('');
    try {
      const res = await saveQuotationApi({
        quoteNumber: activeQuoteNumber || undefined,
        quoteDate: quoteDate.trim() || getTodayDmy(),
        customerName: customerName.trim() || 'Walk-in Customer',
        customerPhone: customerPhone.trim(),
        customerAddress: customerAddress.trim(),
        validityText: validityText.trim(),
        items: quoteItems,
        subtotalExclTax: Number(subtotalExclTax.toFixed(2)),
        totalTax: Number(totalTax.toFixed(2)),
        grandTotal: Number(grandTotal.toFixed(2))
      });
      if (res && res.success && res.quotation) {
        setActiveQuoteNumber(res.quotation.quoteNumber);
        setQuoteSaveMsg(`Saved ${res.quotation.quoteNumber}!`);
        await loadSavedQuotes();
        setTimeout(() => setQuoteSaveMsg(''), 3500);
      }
    } catch (err) {
      alert('Failed to save quotation: ' + err.message);
    } finally {
      setSavingQuote(false);
    }
  };

  const handleLoadSavedQuotation = (q, printImmediately = false) => {
    setActiveQuoteNumber(q.quoteNumber);
    setQuoteDate(q.quoteDate || getTodayDmy());
    setCustomerName(q.customerName || '');
    setCustomerPhone(q.customerPhone || '');
    setCustomerAddress(q.customerAddress || '');
    setValidityText(q.validityText || 'Valid for 7 days');
    if (onLoadQuoteItems) {
      onLoadQuoteItems(Array.isArray(q.items) ? q.items : []);
    }
    setQuoteView('slip');
    setTimeout(() => customerNameInputRef.current?.focus(), 60);
    if (printImmediately) {
      previewOrPrint(`Quotation_${q.quoteNumber}_${q.customerName || 'Customer'}`);
    }
  };

  const getQuoteSnapshot = () => JSON.stringify({
    quoteDate: String(quoteDate || '').trim(),
    customerName: String(customerName || '').trim(),
    customerPhone: String(customerPhone || '').trim(),
    customerAddress: String(customerAddress || '').trim(),
    validityText: String(validityText || '').trim(),
    items: (quoteItems || []).map(it => ({
      p: String(it.partCode || '').trim(),
      d: String(it.description || '').trim(),
      q: Number(it.qty) || 0,
      r: Number(it.finalPriceWithTax) || 0,
      g: String(it.gst || '')
    }))
  });

  const isQuoteDirty = Boolean(
    quoteView === 'slip' &&
    quoteBaselineRef.current !== null &&
    getQuoteSnapshot() !== quoteBaselineRef.current
  );

  useEffect(() => {
    if (quoteView === 'slip') {
      setIsQuoteMinimized(false);
      const t = setTimeout(() => {
        quoteBaselineRef.current = getQuoteSnapshot();
      }, 40);
      return () => clearTimeout(t);
    }
    quoteBaselineRef.current = null;
    setIsQuoteMinimized(false);
    setShowQuoteUnsavedModal(false);
  }, [quoteView, activeQuoteNumber]);

  const requestCloseQuote = () => {
    if (editingRow || itemToRemove || showClearConfirm) return;
    if (isQuoteDirty) {
      setShowQuoteUnsavedModal(true);
    } else {
      setQuoteView('history');
      loadSavedQuotes();
    }
  };

  const handleMinimizeQuote = () => {
    setIsQuoteMinimized(true);
    if (onMinimizeNavigate) onMinimizeNavigate();
  };

  useEffect(() => {
    if (!onDraftStatusChange) return;
    if (quoteView !== 'slip') {
      onDraftStatusChange(null);
      return;
    }
    const who = customerName.trim() || (activeQuoteNumber || 'Walk-in');
    onDraftStatusChange({
      open: true,
      minimized: isQuoteMinimized,
      dirty: isQuoteDirty,
      label: `Quote • ${who}${quoteItems.length > 0 ? ` (${quoteItems.length})` : ''}`
    });
  }, [quoteView, isQuoteMinimized, isQuoteDirty, customerName, activeQuoteNumber, quoteItems.length, onDraftStatusChange]);

  useEffect(() => {
    if (!draftActionReq || !draftActionReq.ts || draftActionReq.ts === lastQuoteDraftReqRef.current) return;
    lastQuoteDraftReqRef.current = draftActionReq.ts;
    if (draftActionReq.type === 'restore' && quoteView === 'slip') {
      setIsQuoteMinimized(false);
    } else if (draftActionReq.type === 'close' && quoteView === 'slip') {
      setIsQuoteMinimized(false);
      setTimeout(() => requestCloseQuote(), 20);
    }
  }, [draftActionReq]);

  const handleStartNewQuote = () => {
    setActiveQuoteNumber(null);
    setQuoteDate(getTodayDmy());
    setCustomerName('');
    setCustomerPhone('');
    setCustomerAddress('');
    setValidityText('Valid for 7 days');
    onClearAll();
    setQuoteView('slip');
    setTimeout(() => customerNameInputRef.current?.focus(), 60);
  };

  useEffect(() => {
    if (!quickCreateNonce || quickCreateHandledRef.current === quickCreateNonce) return;
    quickCreateHandledRef.current = quickCreateNonce;
    if (quoteView === 'history') {
      handleStartNewQuote();
    }
  }, [quickCreateNonce]);

  const executeDeleteSavedQuotation = async () => {
    if (!quoteToDelete) return;
    try {
      await deleteQuotationApi(quoteToDelete);
      if (activeQuoteNumber === quoteToDelete) setActiveQuoteNumber(null);
      setQuoteToDelete(null);
      await loadSavedQuotes();
    } catch (err) {
      alert('Error deleting quotation: ' + err.message);
    }
  };

  const filteredSavedQuotes = useMemo(() => {
    const q = savedQuoteSearch.trim().toLowerCase();
    if (!q) return savedQuotes;
    return savedQuotes.filter(sq => {
      const itemsText = (sq.items || [])
        .map(it => `${it.partCode || ''} ${it.description || ''}`)
        .join(' ');
      const hay = [
        sq.quoteNumber,
        sq.quoteDate,
        sq.customerName,
        sq.customerPhone,
        sq.customerAddress,
        itemsText
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [savedQuotes, savedQuoteSearch]);

  const handlePrint = () => {
    previewOrPrint(`Quotation_${customerName || 'Customer'}`);
  };

  const handleSavePdf = () => {
    exportAsPdf(`Quotation_${(customerName || 'Customer').replace(/\s+/g, '_')}.pdf`);
  };

  const handleCopyWhatsApp = () => {
    const sName = branchDetails?.storeName || 'SHRISAIMOTOR';
    const bName = branchDetails?.branchName ? ` — ${branchDetails.branchName}` : '';
    let text = `*${sName}${bName}*\n*QUOTATION*\n`;
    if (branchDetails?.phone) text += `Contact: ${branchDetails.phone}\n`;
    if (branchDetails?.gstin) text += `GSTIN: ${branchDetails.gstin}\n`;
    if (customerName) text += `Customer: ${customerName}\n`;
    if (customerPhone) text += `Phone: ${customerPhone}\n`;
    if (customerAddress) text += `Address: ${customerAddress}\n`;
    text += `Date: ${quoteDate || getTodayDmy()}\n`;
    if (validityText) text += `Validity: ${validityText}\n`;
    text += `\n`;

    quoteItems.forEach((it, i) => {
      text += `${i + 1}. *${it.partCode}* — ${it.description}\n`;
      text += `   Qty: ${it.qty} × ₹${formatExact(it.finalPriceWithTax)} (incl. ${it.gst || 'GST'}) = *₹${formatExact(it.finalPriceWithTax * it.qty)}*\n`;
    });

    text += `\n----------------------------\n`;
    text += `*GRAND TOTAL: ₹${formatExact(grandTotal)}* (All Taxes Included)\n`;
    if (visibleFields.bankDetails && branchDetails?.bankAccountNumber) {
      text += `\n*Bank Details:* ${branchDetails.bankName || ''} | A/c: ${branchDetails.bankAccountNumber} | IFSC: ${branchDetails.bankIfsc || ''}\n`;
    }
    text += `Thank you for your business!`;

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text)
          .then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 3000);
          })
          .catch(() => {
            const ta = document.createElement('textarea');
            ta.value = text;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
            setCopied(true);
            setTimeout(() => setCopied(false), 3000);
          });
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        setCopied(true);
        setTimeout(() => setCopied(false), 3000);
      }
    } catch (_) {
      alert('Could not copy automatically on this browser. Please select and copy manually.');
    }
  };

  const enabledPresets = PRESET_BRAND_LOGOS.filter(p => activePresetLogos.includes(p.id));
  const enabledCustomLogos = customLogos.filter(c => c.enabled);
  const hasAnyBrandingLogos = enabledPresets.length > 0 || enabledCustomLogos.length > 0;

  const renderBrandingLogosStrip = () => {
    if (!hasAnyBrandingLogos || logoPosition === 'HIDDEN') return null;
    return (
      <div className="border border-zinc-200 rounded-2xl px-4 py-2.5 bg-zinc-50/70">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-400 mb-2">
          Authorized Deals &amp; Product Lines
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {enabledPresets.map(p => (
            <div
              key={p.id}
              className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white border border-zinc-200 shadow-2xs"
            >
              <PresetLogoSvg iconType={p.iconType} accent={p.accent} />
              <div className="leading-tight">
                <div className="text-[11px] font-black tracking-wide" style={{ color: p.accent }}>{p.label}</div>
                <div className="text-[11px] font-semibold text-zinc-500">{p.sub}</div>
              </div>
            </div>
          ))}
          {enabledCustomLogos.map(cl => (
            <div
              key={cl.id}
              className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white border border-zinc-200 shadow-2xs"
            >
              <img src={cl.dataUrl} alt={cl.label || 'Brand logo'} className="h-8 w-auto max-w-[95px] object-contain" />
              {cl.label && (
                <span className="text-[11px] font-bold text-zinc-700">{cl.label}</span>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col gap-3 min-h-0 w-full print:max-w-full print:mx-0 print:block print:pb-0">

      {/* Organized 2-Row Quotation Header & Contextual Action Bar (fixed above scroll — never hides table header!) */}
      <div className="shrink-0 bg-white border border-zinc-200/90 rounded-2xl shadow-sm overflow-hidden print:hidden">
        {/* Row 1: Identity & View Navigation */}
        <div className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 shrink-0 rounded-xl bg-zinc-900 text-white flex items-center justify-center shadow-xs">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-extrabold text-zinc-900 leading-tight">
                  {quoteView === 'history' ? `Quotations (${savedQuotes.length})` : 'Formal Quotation'}
                </h2>
                {quoteView === 'slip' && activeQuoteNumber && (
                  <span className="font-mono text-[11px] font-bold bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 rounded-md">
                    {activeQuoteNumber}
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-500 truncate mt-0.5">
                {quoteView === 'history'
                  ? 'Select a saved quotation to edit/print, or click Create Quotation'
                  : `${quoteItems.length} ${quoteItems.length === 1 ? 'part' : 'parts'}${customerName.trim() ? ` • Customer: ${customerName.trim()}` : ' • Enter customer details, then add products'}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {quoteView === 'slip' && (
              <button
                type="button"
                onClick={() => { setQuoteView('history'); loadSavedQuotes(); }}
                className="px-3.5 py-2 border border-zinc-300 bg-white hover:bg-zinc-100 text-zinc-800 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleStartNewQuote}
              className="px-3.5 py-2 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shadow-2xs"
              title="Start a fresh quotation (Customer details first, then add parts)"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Quotation</span>
            </button>
          </div>
        </div>

        {/* Row 2: Focused Save, Share & Print Actions */}
        {quoteView === 'slip' && (
          <div className="px-5 py-2.5 bg-zinc-50/80 border-t border-zinc-100 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={quoteItems.length === 0 || savingQuote}
                onClick={handleSaveCurrentQuotation}
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
                title="Save this quotation to your Previous Quotations List"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingQuote ? 'Saving...' : (activeQuoteNumber ? 'Update Quote' : 'Save Quote')}</span>
              </button>

              <button
                type="button"
                onClick={handleCopyWhatsApp}
                disabled={quoteItems.length === 0}
                className="px-3 py-1.5 border border-zinc-200 bg-white hover:bg-zinc-100 rounded-xl text-xs font-semibold text-zinc-700 flex items-center gap-1.5 transition disabled:opacity-40 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-zinc-500" />}
                <span>{copied ? 'Copied!' : 'WhatsApp'}</span>
              </button>

              <button
                type="button"
                onClick={handleSavePdf}
                disabled={quoteItems.length === 0}
                className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-2xs transition disabled:opacity-40 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Save PDF</span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                disabled={quoteItems.length === 0}
                className="px-3.5 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-2xs transition disabled:opacity-40 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Preview</span>
              </button>
          </div>
        )}
      </div>

      {quoteSaveMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl px-4 py-2.5 text-xs font-bold flex items-center justify-between print:hidden animate-pop">
          <span className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600" />
            <span>{quoteSaveMsg} Added to your Saved Quotations List.</span>
          </span>
          <button
            type="button"
            onClick={() => setQuoteView('history')}
            className="text-emerald-800 underline cursor-pointer"
          >
            View Previous Quotations →
          </button>
        </div>
      )}

      {/* SAVED QUOTATIONS HISTORY LIST */}
      {quoteView === 'history' && (
        <div className="flex-1 flex flex-col gap-3 min-h-0 print:hidden">
          <div className="shrink-0 bg-white border border-zinc-200/80 rounded-2xl p-4 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:max-w-md">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-2" />
              <input
                type="text"
                placeholder="Search saved quotations by QT #, customer name, phone, part #..."
                value={savedQuoteSearch}
                onChange={(e) => setSavedQuoteSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-medium text-zinc-900 focus:outline-none focus:border-zinc-900"
              />
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="text-zinc-500">
                Showing <strong className="font-mono text-zinc-900">{filteredSavedQuotes.length}</strong> quotations
              </span>
              <button
                type="button"
                onClick={loadSavedQuotes}
                className="p-1.5 border border-zinc-200 rounded-lg hover:bg-zinc-50 text-zinc-600 cursor-pointer"
                title="Refresh list"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex-1 flex flex-col min-h-0 bg-white border border-zinc-200/80 rounded-2xl overflow-hidden shadow-xs">
            <div ref={quoteTableScrollRef} className="flex-1 min-h-0 overflow-auto print:overflow-visible print:max-h-none">
              <table className="w-full text-left border-collapse text-xs ssm-zebra-table">
                <thead className="sticky top-0 z-10 bg-zinc-50 shadow-[0_1px_0_0_#e4e4e7] print:static print:shadow-none">
                  <tr className="bg-zinc-50 border-b border-zinc-200/80 text-zinc-500 font-semibold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">Quote #</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Customer Details</th>
                    <th className="py-3 px-4">Quoted Items</th>
                    <th className="py-3 px-4 text-right">Grand Total (₹)</th>
                    <th className="py-3 px-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {loadingSavedQuotes ? (
                    <tr><td colSpan={6} className="py-12 text-center text-zinc-400">Loading saved quotations...</td></tr>
                  ) : filteredSavedQuotes.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-14 text-center text-zinc-400 space-y-2.5">
                        <History className="w-8 h-8 mx-auto opacity-40" />
                        <p className="text-sm font-bold text-zinc-700">No Saved Quotations Yet</p>
                        <p className="text-xs">Click below to start your first quotation.</p>
                        <button
                          type="button"
                          onClick={handleStartNewQuote}
                          className="mt-1 px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Create Quotation</span>
                        </button>
                      </td>
                    </tr>
                  ) : (
                    filteredSavedQuotes
                      .slice(
                        (Math.min(quoteCurrentPage, Math.max(1, Math.ceil(filteredSavedQuotes.length / quotePageSize))) - 1) * quotePageSize,
                        Math.min(quoteCurrentPage, Math.max(1, Math.ceil(filteredSavedQuotes.length / quotePageSize))) * quotePageSize
                      )
                      .map(sq => (
                      <tr
                        key={sq.quoteNumber}
                        onDoubleClick={() => handleLoadSavedQuotation(sq, false)}
                        title="Double-click row to open & edit quotation"
                        className="hover:bg-blue-100 transition cursor-pointer"
                      >
                        <td className="py-3 px-4 font-mono font-bold text-blue-700 whitespace-nowrap">
                          {sq.quoteNumber}
                        </td>
                        <td className="py-3 px-4 font-mono text-zinc-600 whitespace-nowrap">
                          {sq.quoteDate || new Date(sq.createdAt).toLocaleDateString('en-IN')}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-zinc-900">{sq.customerName || 'Walk-in Customer'}</div>
                          <div className="text-[11px] text-zinc-500 flex flex-wrap gap-2 mt-0.5">
                            {sq.customerPhone && <span className="font-mono">📞 {sq.customerPhone}</span>}
                            {sq.customerAddress && <span>📍 {sq.customerAddress}</span>}
                            {sq.validityText && <span>• {sq.validityText}</span>}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-zinc-800">{sq.items?.length || 0} items</div>
                          <div className="text-[11px] text-zinc-500 truncate max-w-xs font-mono">
                            {(sq.items || []).slice(0, 3).map(it => it.partCode || it.description).join(', ')}
                            {(sq.items?.length || 0) > 3 ? '...' : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-black text-emerald-800 text-sm whitespace-nowrap">
                          ₹{formatExact(sq.grandTotal)}
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap" onDoubleClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleLoadSavedQuotation(sq, false)}
                              className="px-2.5 py-1 bg-zinc-900 hover:bg-zinc-800 text-white font-bold rounded-lg text-[11px] cursor-pointer flex items-center gap-1"
                              title="Open & edit in Quote Slip"
                            >
                              <Edit3 className="w-3 h-3" /> Open
                            </button>
                            <button
                              type="button"
                              onClick={() => handleLoadSavedQuotation(sq, true)}
                              className="p-1.5 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg cursor-pointer"
                              title="Load & Print Preview"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setQuoteToDelete(sq.quoteNumber)}
                              className="p-1.5 text-zinc-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                              title="Delete saved quotation"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {!loadingSavedQuotes && (
              <TablePaginationBar
                totalItems={filteredSavedQuotes.length}
                currentPage={quoteCurrentPage}
                pageSize={quotePageSize}
                onPageChange={setQuoteCurrentPage}
                onPageSizeChange={(sz) => { setQuotePageSize(sz); setQuoteCurrentPage(1); }}
                scrollRef={quoteTableScrollRef}
              />
            )}
          </div>
        </div>
      )}

      {quoteView === 'slip' && (
        <>
        {/* Full-Screen Tally-Style Quotation Workspace (matches New Bill & New Battery Chalan) */}
        <div
          data-ssm-modal={isQuoteMinimized ? undefined : '1'}
          role="dialog"
          aria-modal="true"
          aria-label="Quotation Editor"
          ref={(el) => {
            if (el) el.__ssmEscapeClose = () => requestCloseQuote();
          }}
          className={isQuoteMinimized ? 'hidden' : 'fixed inset-0 z-50 bg-zinc-100 flex flex-col w-screen h-dvh pb-14 overflow-hidden print:hidden'}
        >
          <div
            ref={quoteFormRef}
            onKeyDown={handleQuoteFormKeyDown}
            className="flex-1 min-h-0 flex flex-col overflow-hidden text-xs"
          >
            {/* Compact Full-Width Dark Header Bar */}
            <div className="shrink-0 bg-zinc-900 text-white px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-blue-500 text-white flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-extrabold leading-tight truncate">
                      {activeQuoteNumber ? `Editing ${activeQuoteNumber}` : 'New Formal Quotation'}
                    </h3>
                    {quoteSaveMsg && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold">
                        {quoteSaveMsg}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-400 hidden sm:block">
                    <kbd className="px-1 bg-zinc-800 border border-zinc-700 rounded font-mono text-[10px] text-zinc-200">Enter</kbd> next field •{' '}
                    <kbd className="px-1 bg-zinc-800 border border-zinc-700 rounded font-mono text-[10px] text-zinc-200">Backspace</kbd> (empty) previous •{' '}
                    <kbd className="px-1 bg-zinc-800 border border-zinc-700 rounded font-mono text-[10px] text-zinc-200">↑/↓ + Enter</kbd> add product •{' '}
                    <kbd className="px-1 bg-zinc-800 border border-zinc-700 rounded font-mono text-[10px] text-zinc-200">Ctrl+Enter</kbd> save
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="flex items-center gap-1.5">
                  <span className="text-zinc-400 font-semibold whitespace-nowrap">Date:</span>
                  <input
                    type="text"
                    aria-label="Quotation Date"
                    placeholder="DD/MM/YYYY"
                    value={quoteDate}
                    onChange={(e) => setQuoteDate(prev => formatTypedDate(e.target.value, prev))}
                    className="w-28 px-2.5 py-1 bg-zinc-800 border border-zinc-700 rounded-lg font-mono font-bold text-white focus:outline-none focus:border-blue-400"
                  />
                </label>
                {visibleFields.validity && (
                  <label className="flex items-center gap-1.5">
                    <span className="text-zinc-400 font-semibold whitespace-nowrap hidden md:inline">Validity:</span>
                    <input
                      type="text"
                      value={validityText}
                      onChange={(e) => setValidityText(e.target.value)}
                      placeholder="Valid for 7 days"
                      className="w-32 px-2.5 py-1 bg-zinc-800 border border-zinc-700 rounded-lg font-semibold text-white focus:outline-none focus:border-blue-400"
                    />
                  </label>
                )}
                <button
                  type="button"
                  onClick={handleCopyWhatsApp}
                  disabled={quoteItems.length === 0}
                  className="px-2.5 py-1 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 border border-zinc-700 rounded-lg font-bold text-zinc-100 inline-flex items-center gap-1 cursor-pointer"
                  title="Copy formatted quotation for WhatsApp"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{copied ? 'Copied' : 'WhatsApp'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSavePdf}
                  disabled={quoteItems.length === 0}
                  className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 disabled:opacity-40 rounded-lg font-bold text-white inline-flex items-center gap-1 cursor-pointer"
                  title="Export as PDF"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  disabled={quoteItems.length === 0}
                  className="px-2.5 py-1 bg-white hover:bg-zinc-200 disabled:opacity-40 rounded-lg font-bold text-zinc-900 inline-flex items-center gap-1 cursor-pointer"
                  title="Print Preview"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Print</span>
                </button>
                <button
                  type="button"
                  onClick={handleMinimizeQuote}
                  aria-label="Minimize quotation to check prices"
                  title="Minimize draft & open Price Book (F4)"
                  className="px-2 py-1 rounded-lg text-zinc-300 hover:text-white hover:bg-zinc-800 cursor-pointer inline-flex items-center gap-1 text-[11px] font-bold"
                >
                  <Minus className="w-4 h-4" />
                  <span className="hidden sm:inline">Minimize</span>
                </button>
                <button
                  type="button"
                  onClick={requestCloseQuote}
                  aria-label="Close quotation editor"
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Two-Pane Body: Left Customer + Quoted Items | Right Live Product Browser */}
            <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
              {/* LEFT PANE */}
              <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-white">
                {/* Lined-Up Customer Strip */}
                <div className="shrink-0 px-4 sm:px-5 py-3 border-b border-zinc-200 bg-zinc-50/80">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-4">
                      <label className="font-bold text-zinc-700 block mb-1 text-[11px] uppercase tracking-wider">Customer Name *</label>
                      <input
                        ref={customerNameInputRef}
                        type="text"
                        placeholder="e.g. Ramesh Patel"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full px-3 py-1.5 bg-white border border-zinc-300 rounded-xl font-semibold text-zinc-900 focus:outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="font-bold text-zinc-700 block mb-1 text-[11px] uppercase tracking-wider">Phone Number</label>
                      <input
                        type="text"
                        placeholder="e.g. 9876543210"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        className="w-full px-3 py-1.5 bg-white border border-zinc-300 rounded-xl font-mono font-semibold text-zinc-900 focus:outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10"
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <label className="font-bold text-zinc-700 block mb-1 text-[11px] uppercase tracking-wider">Customer Address</label>
                      <input
                        type="text"
                        data-qt-address="1"
                        placeholder="Village / Area / City (Enter → search products →)"
                        value={customerAddress}
                        onChange={(e) => setCustomerAddress(e.target.value)}
                        className="w-full px-3 py-1.5 bg-white border border-zinc-300 rounded-xl font-medium text-zinc-900 focus:outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10"
                      />
                    </div>
                  </div>
                </div>

                {/* Scrollable Quoted Line Items Area */}
                <div className="flex-1 min-h-0 overflow-auto px-4 sm:px-5 py-3">
                  {quoteItems.length === 0 ? (
                    <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center space-y-2.5 text-zinc-400 border-2 border-dashed border-zinc-200 rounded-2xl p-6">
                      <div className="w-11 h-11 bg-zinc-100 rounded-2xl flex items-center justify-center text-zinc-400">
                        <FileText className="w-5 h-5" />
                      </div>
                      <p className="text-sm font-bold text-zinc-700">No items in this quotation yet</p>
                      <p className="text-xs text-zinc-500 max-w-sm">
                        Pick products from the <strong>List of Products</strong> panel on the right → (or press <kbd className="px-1 bg-zinc-100 border border-zinc-200 rounded font-mono text-[10px]">↑/↓</kbd> + <kbd className="px-1 bg-zinc-100 border border-zinc-200 rounded font-mono text-[10px]">Enter</kbd>).
                      </p>
                    </div>
                  ) : (
                    <div className="border border-zinc-200 rounded-2xl overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 z-10 bg-zinc-50 border-b border-zinc-200 text-zinc-500 font-bold uppercase text-[11px]">
                          <tr>
                            <th className="py-2.5 px-3 w-8">#</th>
                            <th className="py-2.5 px-3">Part Code &amp; Description</th>
                            <th className="py-2.5 px-2 text-center w-16">GST</th>
                            <th className="py-2.5 px-2 text-right w-24">MRP</th>
                            <th className="py-2.5 px-2 text-center w-20">Qty</th>
                            <th className="py-2.5 px-3 text-right w-28">Rate (₹)</th>
                            <th className="py-2.5 px-3 text-right w-28">Total (₹)</th>
                            <th className="py-2.5 px-2 text-center w-20">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100">
                          {quoteItems.map((item, idx) => (
                            <tr
                              key={`${item.partCode}-${idx}`}
                              onDoubleClick={() => openRowEditor(item)}
                              title="Double-click row to edit rate / description"
                              className="hover:bg-blue-50/35 cursor-pointer"
                            >
                              <td className="py-2.5 px-3 font-mono text-zinc-400">{idx + 1}</td>
                              <td className="py-2.5 px-3">
                                <div className="font-mono font-bold text-zinc-900">{item.partCode}</div>
                                <div className="text-[11px] text-zinc-600 line-clamp-1">{item.description}</div>
                              </td>
                              <td className="py-2.5 px-2 text-center font-bold text-zinc-600">{item.gst || '18%'}</td>
                              <td className="py-2.5 px-2 text-right font-mono text-zinc-400">₹{formatExact(item.mrp)}</td>
                              <td className="py-2.5 px-2 text-center" onDoubleClick={(e) => e.stopPropagation()}>
                                <input
                                  type="number"
                                  min="1"
                                  value={item.qty}
                                  onChange={(e) => onUpdateQty(item, Math.max(1, parseInt(e.target.value, 10) || 1))}
                                  className="w-16 px-2 py-1 bg-white border border-zinc-300 rounded-lg text-center font-bold font-mono text-xs focus:outline-none focus:border-zinc-900"
                                />
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-bold text-zinc-900">
                                ₹{formatExact(item.finalPriceWithTax)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-black text-zinc-950 whitespace-nowrap">
                                ₹{formatExact(item.finalPriceWithTax * item.qty)}
                              </td>
                              <td className="py-2.5 px-2 text-center whitespace-nowrap" onDoubleClick={(e) => e.stopPropagation()}>
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openRowEditor(item)}
                                    className="p-1 text-blue-600 hover:text-blue-800 rounded hover:bg-blue-50 cursor-pointer"
                                    title="Edit rate/details in quotation"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setItemToRemove(item)}
                                    className="p-1 text-zinc-400 hover:text-red-600 rounded hover:bg-red-50 cursor-pointer"
                                    title="Remove item"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Fixed Bottom Totals & Save Bar */}
                <div className="shrink-0 px-4 sm:px-5 py-3 border-t border-zinc-200 bg-zinc-50 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    {quoteItems.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowClearConfirm(true)}
                        className="text-xs text-red-600 font-bold hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Clear ({quoteItems.length})
                      </button>
                    )}
                    <span className="text-zinc-500 font-mono text-[11px]">
                      Base ₹{formatExact(subtotalExclTax)} • GST ₹{formatExact(totalTax)}
                    </span>
                    <span className="px-3 py-1 rounded-xl bg-white border border-zinc-300 font-mono font-black text-emerald-800 text-sm">
                      Total: ₹{formatExact(grandTotal)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 ml-auto">
                    <button
                      type="button"
                      onClick={requestCloseQuote}
                      className="px-4 py-2 border border-zinc-300 bg-white hover:bg-zinc-100 rounded-xl text-zinc-700 font-bold cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      data-ssm-save-btn="1"
                      disabled={quoteItems.length === 0 || savingQuote}
                      onClick={handleSaveCurrentQuotation}
                      className="px-5 py-2 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-40 text-white font-extrabold rounded-xl inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingQuote ? 'Saving...' : (activeQuoteNumber ? 'Update Quote' : 'Save Quote')}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* RIGHT PANE: Tally-Style Live Product Browser Side Panel (same as Billing!) */}
              <aside
                aria-label="Product List Browser"
                data-ssm-skip-enter="1"
                className="w-full lg:w-[390px] xl:w-[430px] shrink-0 h-[34vh] lg:h-auto min-h-0 flex flex-col bg-slate-50 border-t lg:border-t-0 lg:border-l border-zinc-300"
              >
                <div className="shrink-0 p-3 bg-white border-b border-zinc-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-zinc-900 flex items-center gap-1.5">
                      <Search className="w-3.5 h-3.5 text-blue-600" />
                      <span>List of Products</span>
                    </span>
                    <span className="text-[11px] font-mono text-zinc-500">
                      {unifiedMatches.length} shown
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1 bg-zinc-100 p-0.5 rounded-xl text-[11px]">
                    <button
                      type="button"
                      onClick={() => { setListScope('REGULAR'); setUnifiedHighlightIdx(0); }}
                      className={`py-1 px-2 rounded-lg font-bold cursor-pointer transition ${
                        effectiveScope === 'REGULAR' ? 'bg-white text-zinc-900 shadow-2xs' : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      Regular List ({regularCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => { setListScope('ALL'); setUnifiedHighlightIdx(0); }}
                      className={`py-1 px-2 rounded-lg font-bold cursor-pointer transition ${
                        effectiveScope === 'ALL' ? 'bg-white text-zinc-900 shadow-2xs' : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      + All Catalog ({productsArr.length})
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <select
                      value={brandFilter}
                      onChange={(e) => { setBrandFilter(e.target.value); setUnifiedHighlightIdx(0); }}
                      className="w-28 shrink-0 bg-zinc-50 border border-zinc-200 rounded-lg px-2 py-1.5 text-[11px] font-bold text-zinc-800 focus:outline-none focus:border-zinc-900"
                    >
                      <option value="ALL">All Brands</option>
                      {availableBrands.map(b => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                    <div className="relative flex-1 min-w-0">
                      <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2 pointer-events-none" />
                      <input
                        ref={sideQuoteSearchRef}
                        type="text"
                        value={searchQuery}
                        onChange={(e) => { setSearchQuery(e.target.value); setUnifiedHighlightIdx(0); }}
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            e.stopPropagation();
                            if (unifiedMatches.length > 0) {
                              const next = unifiedHighlightIdx < unifiedMatches.length - 1 ? unifiedHighlightIdx + 1 : 0;
                              setUnifiedHighlightIdx(next);
                              scrollSideQuoteIntoView(next);
                            }
                            return;
                          }
                          if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            e.stopPropagation();
                            if (unifiedMatches.length > 0) {
                              const prev = unifiedHighlightIdx > 0 ? unifiedHighlightIdx - 1 : unifiedMatches.length - 1;
                              setUnifiedHighlightIdx(prev);
                              scrollSideQuoteIntoView(prev);
                            }
                            return;
                          }
                          if (e.key === 'Enter' && unifiedMatches[unifiedHighlightIdx]) {
                            e.preventDefault();
                            e.stopPropagation();
                            handlePickCatalogToQuote(unifiedMatches[unifiedHighlightIdx], false);
                          }
                        }}
                        placeholder="Filter SKU, name, brand..."
                        className="w-full pl-8 pr-7 py-1.5 bg-zinc-50 focus:bg-white border border-zinc-200 focus:border-zinc-900 rounded-lg text-xs font-medium text-zinc-900 focus:outline-none"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => { setSearchQuery(''); setUnifiedHighlightIdx(0); }}
                          className="absolute right-2 top-1.5 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div ref={sideQuoteListRef} className="flex-1 min-h-0 overflow-y-auto divide-y divide-zinc-200/70">
                  {unifiedMatches.length === 0 ? (
                    <div className="p-6 text-center space-y-2 text-xs text-zinc-500">
                      <p>No matching products in {effectiveScope === 'REGULAR' ? 'Regular List' : 'Catalog'}.</p>
                      {effectiveScope === 'REGULAR' && (
                        <button
                          type="button"
                          onClick={() => { setListScope('ALL'); setUnifiedHighlightIdx(0); }}
                          className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold rounded-lg cursor-pointer"
                        >
                          Search All Catalog Instead
                        </button>
                      )}
                    </div>
                  ) : (
                    unifiedMatches.map((prod, uIdx) => (
                      <div
                        key={prod.partCode}
                        data-qt-side-item={uIdx}
                        onMouseEnter={() => setUnifiedHighlightIdx(uIdx)}
                        onClick={() => handlePickCatalogToQuote(prod, false)}
                        className={`px-3 py-2 cursor-pointer transition text-xs space-y-1 ${
                          unifiedHighlightIdx === uIdx
                            ? 'bg-blue-50 border-l-2 border-blue-600'
                            : 'bg-white hover:bg-zinc-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-mono font-bold text-zinc-900 block truncate">{prod.partCode}</span>
                            <span className="text-[11px] text-zinc-600 line-clamp-1">{prod.description}</span>
                          </div>
                          <div className="text-right font-mono shrink-0">
                            <div className="font-black text-emerald-700">₹{formatExact(prod.finalPriceWithTax)}</div>
                            <div className="text-[10px] text-zinc-400">MRP ₹{formatExact(prod.mrp)}</div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] text-zinc-400 font-mono truncate">
                            {prod.brand}{prod.previousPartCodes?.length > 0 ? ` • Old: ${prod.previousPartCodes[0]}` : ''}
                          </span>
                          <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => handlePickCatalogToQuote(prod, false)}
                              className="px-2 py-0.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              <Plus className="w-2.5 h-2.5" /> Add
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePickCatalogToQuote(prod, true)}
                              className="px-2 py-0.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              <Edit3 className="w-2.5 h-2.5" /> Edit
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </aside>
            </div>
          </div>
        </div>

        {/* Dedicated Clean Print-Only Quotation Slip (preserves 100% of existing print / PDF formatting!) */}
        <div className="hidden print:block print:max-w-full print:mx-0">
      {/* Main Quotation Slip Document */}
      <div className="bg-white border border-black rounded-3xl p-2 space-y-6 printable-slip">

        {/* Store & Branch Printable Header */}
        <div className="border-b-2 border-zinc-900 print:border-black pb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-zinc-900 print:text-black tracking-tight uppercase">
              {branchDetails?.storeName || 'SHRISAIMOTOR'}
            </h1>
            <p className="text-xs font-semibold text-zinc-700 print:text-black mt-0.5">
              {branchDetails?.branchName || 'Main Auto Spares Branch'}
              {branchDetails?.address ? ` • ${branchDetails.address}` : ''}
              {branchDetails?.phone ? ` • Ph: ${branchDetails.phone}` : ''}
            </p>
            {branchDetails?.gstin && (
              <p className="text-[11px] font-mono font-medium print:font-bold text-zinc-500 print:text-black">
                GSTIN: {branchDetails.gstin}
              </p>
            )}
          </div>
          <div className="text-right space-y-1">
            <div className="text-[11px] font-extrabold tracking-widest uppercase text-zinc-600 print:text-black">
              Quotation{activeQuoteNumber ? ` • ${activeQuoteNumber}` : ''}
            </div>
            <div className="flex items-center justify-end gap-1.5 text-xs text-zinc-700 print:text-black font-mono">
              <Calendar className="w-3.5 h-3.5 text-zinc-400 print:hidden" />
              <span className="font-bold text-zinc-500 print:text-black">Date:</span>
              <input
                type="text"
                aria-label="Quotation Date"
                placeholder="DD/MM/YYYY"
                value={quoteDate}
                onChange={(e) => setQuoteDate(prev => formatTypedDate(e.target.value, prev))}
                className="text-right font-mono font-bold text-zinc-900 print:text-black bg-transparent border-b border-dashed border-zinc-300 focus:border-zinc-900 focus:outline-none w-28 print:border-0"
              />
            </div>
            {visibleFields.validity && (
              <div className="flex items-center justify-end gap-1.5 text-xs text-zinc-700 print:text-black font-mono">
                <input
                  type="text"
                  value={validityText}
                  onChange={(e) => setValidityText(e.target.value)}
                  placeholder="Valid for 7 days"
                  className="text-right font-mono font-bold text-zinc-700 print:text-black bg-transparent border-b border-dashed border-zinc-300 focus:border-zinc-900 focus:outline-none w-36 print:border-0"
                />
              </div>
            )}
          </div>
        </div>

        {/* Dealership Branding Logos Strip (Top position) */}
        {logoPosition === 'TOP' && renderBrandingLogosStrip()}

        {/* Print-only Customer Summary (interactive Customer Strip lives inside full-screen workspace above) */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-black pb-4">
          <div className="grid grid-cols-3 gap-3 w-full text-xs text-black">
            <div><span className="text-[11px] uppercase font-bold block">Customer Name:</span><strong>{customerName || 'Walk-in Customer'}</strong></div>
            {visibleFields.phone && <div><span className="text-[11px] uppercase font-bold block">Phone Number:</span><strong className="font-mono">{customerPhone || '—'}</strong></div>}
            {visibleFields.address && <div><span className="text-[11px] uppercase font-bold block">Customer Address:</span><strong>{customerAddress || '—'}</strong></div>}
          </div>
        </div>

        {/* Empty State */}
        {quoteItems.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <div className="w-12 h-12 bg-zinc-100 rounded-2xl flex items-center justify-center mx-auto text-zinc-400">
              <FileText className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-zinc-800">Your Quotation Slip is Empty</h3>
            <p className="text-xs text-zinc-500 max-w-md mx-auto">
              Use the <strong>Fetch Product Code From List</strong> dropdown or search box above, or click <strong>"+ Quote"</strong> in Parts &amp; Spares.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs print:border print:border-black print:border-collapse">
                <thead className="bg-zinc-50 print:bg-white border-b border-zinc-200 print:border-black text-zinc-500 print:text-black font-bold uppercase text-[11px] print:text-[11px]">
                  <tr>
                    {visibleFields.serial && <th className="py-3 px-3 print:border print:border-black">#</th>}
                    {visibleFields.partCode && <th className="py-3 px-3 print:border print:border-black">Part Code</th>}
                    {visibleFields.description && <th className="py-3 px-3 print:border print:border-black">Description</th>}
                    {visibleFields.gst && <th className="py-3 px-3 text-center print:border print:border-black">GST</th>}
                    {visibleFields.mrp && <th className="py-3 px-3 text-right print:border print:border-black">Printed MRP</th>}
                    {visibleFields.qty && <th className="py-3 px-3 text-center print:border print:border-black">Qty</th>}
                    {visibleFields.unitRate && <th className="py-3 px-3 text-right print:border print:border-black">Unit Rate (Incl. GST)</th>}
                    {visibleFields.total && <th className="py-3 px-3 text-right print:border print:border-black">Total (₹)</th>}
                    <th className="py-3 px-3 text-center print:hidden">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 print:divide-black print:font-semibold">
                  {quoteItems.map((item, idx) => (
                    <tr
                      key={`${item.partCode}-${idx}`}
                      onDoubleClick={() => openRowEditor(item)}
                      title="Double-click row to edit rate / description"
                      className="hover:bg-zinc-50/60 cursor-pointer"
                    >
                      {visibleFields.serial && <td className="py-3 px-3 font-mono text-zinc-400 print:text-black print:border print:border-black">{idx + 1}</td>}
                      {visibleFields.partCode && <td className="py-3 px-3 font-mono font-bold text-zinc-900 print:text-black print:border print:border-black">{item.partCode}</td>}
                      {visibleFields.description && <td className="py-3 px-3 font-medium print:font-semibold text-zinc-800 print:text-black print:border print:border-black">{item.description}</td>}
                      {visibleFields.gst && <td className="py-3 px-3 text-center font-bold text-zinc-500 print:text-black print:border print:border-black">{item.gst || '18%'}</td>}
                      {visibleFields.mrp && <td className="py-3 px-3 text-right font-mono text-zinc-400 print:text-black print:border print:border-black">₹{formatExact(item.mrp)}</td>}
                      {visibleFields.qty && (
                        <td className="py-3 px-3 text-center print:border print:border-black" onDoubleClick={(e) => e.stopPropagation()}>
                          <span className="hidden print:inline font-mono font-bold text-black">{item.qty}</span>
                          <input
                            type="number"
                            min="1"
                            value={item.qty}
                            onChange={(e) => onUpdateQty(item, Math.max(1, parseInt(e.target.value, 10) || 1))}
                            className="print:hidden w-14 px-2 py-1 bg-zinc-50 border border-zinc-200 rounded-lg text-center font-bold font-mono text-xs focus:bg-white focus:outline-none focus:border-zinc-900"
                          />
                        </td>
                      )}
                      {visibleFields.unitRate && (
                        <td className="py-3 px-3 text-right font-mono font-bold text-zinc-900 print:text-black print:border print:border-black">
                          ₹{formatExact(item.finalPriceWithTax)}
                        </td>
                      )}
                      {visibleFields.total && (
                        <td className="py-3 px-3 text-right font-mono font-black text-zinc-900 print:text-black print:border print:border-black">
                          ₹{formatExact(item.finalPriceWithTax * item.qty)}
                        </td>
                      )}
                      <td className="py-3 px-3 text-center print:hidden whitespace-nowrap" onDoubleClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openRowEditor(item)}
                            className="p-1 text-blue-600 hover:text-blue-800 rounded hover:bg-blue-50 transition cursor-pointer"
                            title="Edit rate/details in quotation"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setItemToRemove(item)}
                            className="p-1 text-zinc-400 hover:text-red-600 rounded hover:bg-red-50 transition cursor-pointer"
                            title="Remove item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {logoPosition === 'BOTTOM' && renderBrandingLogosStrip()}

            {/* Totals & Bank Details Summary */}
            <div className="border-t-2 border-zinc-200 print:border-black pt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div className="space-y-3">
                <div className="flex items-center gap-3 print:hidden">
                  <button
                    onClick={() => setShowClearConfirm(true)}
                    className="text-xs text-red-600 font-bold hover:underline flex items-center gap-1.5 py-1 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" /> Clear All Items
                  </button>
                </div>

                {visibleFields.bankDetails && (branchDetails?.bankName || branchDetails?.bankAccountNumber || branchDetails?.bankIfsc || branchDetails?.bankUpiId) && (
                  <div className="border border-zinc-300 print:border-black rounded-xl p-3 bg-zinc-50/80 print:bg-white space-y-0.5 text-[11px]">
                    <div className="font-extrabold text-zinc-900 print:text-black uppercase text-[11px]">Bank Details:</div>
                    {branchDetails.bankAccountName && <div><strong>A/c Name:</strong> {branchDetails.bankAccountName}</div>}
                    {branchDetails.bankName && <div><strong>Bank:</strong> {branchDetails.bankName}{branchDetails.bankBranch ? ` (${branchDetails.bankBranch})` : ''}</div>}
                    {branchDetails.bankAccountNumber && <div className="font-mono"><strong>A/c No:</strong> {branchDetails.bankAccountNumber}</div>}
                    {branchDetails.bankIfsc && <div className="font-mono"><strong>IFSC:</strong> {branchDetails.bankIfsc}</div>}
                    {branchDetails.bankUpiId && <div className="font-mono"><strong>UPI:</strong> {branchDetails.bankUpiId}</div>}
                  </div>
                )}
              </div>

              <div className="w-full sm:w-80 bg-zinc-50 print:bg-white border border-zinc-200 print:border-black rounded-2xl p-5 space-y-2.5 font-mono text-xs ml-auto">
                {visibleFields.taxSummary && (
                  <>
                    <div className="flex justify-between text-zinc-600 print:text-black font-sans print:font-semibold">
                      <span>Subtotal (Excl. Tax):</span>
                      <span className="font-mono font-bold text-zinc-800 print:text-black">₹{formatExact(subtotalExclTax)}</span>
                    </div>
                    <div className="flex justify-between text-zinc-600 print:text-black font-sans print:font-semibold">
                      <span>Total GST Tax:</span>
                      <span className="font-mono font-bold text-zinc-800 print:text-black">+₹{formatExact(totalTax)}</span>
                    </div>
                  </>
                )}
                <div className={`flex justify-between text-base font-black text-zinc-900 print:text-black ${visibleFields.taxSummary ? 'pt-2.5 border-t border-zinc-200 print:border-black' : ''}`}>
                  <span className="font-sans">Grand Total:</span>
                  <span className="text-xl text-emerald-700 print:text-black">₹{formatExact(grandTotal)}</span>
                </div>
                <span className="text-[11px] text-zinc-400 print:text-black block text-right font-sans">
                  * All taxes included{visibleFields.validity && validityText ? ` • ${validityText}` : ''}
                </span>
                <div className="pt-3 text-right font-sans text-[11px] font-bold text-zinc-700 print:text-black">
                  For {branchDetails?.storeName || 'SHRISAIMOTOR'} (Authorized Signatory)
                </div>
              </div>
            </div>

            {/* Bottom Enter-Accessible Save Quote Action */}
            <div className="pt-4 border-t border-zinc-200 flex flex-wrap items-center justify-end gap-2.5 print:hidden">
              <button
                type="button"
                data-ssm-save-btn="1"
                disabled={quoteItems.length === 0 || savingQuote}
                onClick={handleSaveCurrentQuotation}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 focus:ring-2 focus:ring-emerald-400 focus:ring-offset-1 focus:outline-none disabled:opacity-40 text-white rounded-xl text-xs font-extrabold flex items-center gap-2 shadow-xs transition cursor-pointer"
                title="Save this quotation to your Previous Quotations List"
              >
                <Save className="w-4 h-4" />
                <span>{savingQuote ? 'Saving...' : (activeQuoteNumber ? 'Update Quote' : 'Save Quote')}</span>
              </button>
            </div>

          </div>
        )}

      </div>
      </div>

      {/* Edit Product Inside Quotation Modal */}
      {editingRow && (
        <div {...backdropCloseProps(() => setEditingRow(null))} className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/60 p-4 animate-pop print:hidden">
          <div className="bg-white rounded-3xl shadow-elevated border border-zinc-200 w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between bg-zinc-50 shrink-0">
              <div className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-extrabold text-zinc-900">Edit Item Inside Quotation</h3>
              </div>
              <button onClick={() => setEditingRow(null)} className="p-1 text-zinc-400 hover:text-zinc-700 rounded-lg cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
              {/* Unified Live Search & Suggest Catalog Panel across ALL parts */}
              <div ref={topSuggestWrapRef} className="bg-blue-50/60 border border-blue-200 rounded-xl p-3 space-y-2 relative">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-blue-950 block">
                    Suggest / Swap Part Code from Master Catalog ({productsArr.length.toLocaleString('en-IN')} parts):
                  </label>
                  {loadedCatalogCode && (
                    <span className="text-[11px] font-mono font-bold bg-white text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full">
                      Loaded: {loadedCatalogCode}
                    </span>
                  )}
                </div>
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-blue-500 absolute left-2.5 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Type Part Code, Old SKU, Name or Brand to search all parts..."
                    value={editCatalogQuery}
                    onFocus={() => {
                      setShowTopCatalogSuggest(true);
                      setTopHighlightIdx(-1);
                    }}
                    onChange={(e) => {
                      setEditCatalogQuery(e.target.value);
                      setShowTopCatalogSuggest(true);
                      setTopHighlightIdx(-1);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        if (!showTopCatalogSuggest) setShowTopCatalogSuggest(true);
                        if (topCatalogSuggestions.length > 0) {
                          setTopHighlightIdx(prev => (prev < topCatalogSuggestions.length - 1 ? prev + 1 : 0));
                        }
                        return;
                      }
                      if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        if (!showTopCatalogSuggest) setShowTopCatalogSuggest(true);
                        if (topCatalogSuggestions.length > 0) {
                          setTopHighlightIdx(prev => (prev > 0 ? prev - 1 : topCatalogSuggestions.length - 1));
                        }
                        return;
                      }
                      if (e.key === 'Enter' && showTopCatalogSuggest) {
                        e.preventDefault();
                        e.stopPropagation();
                        if (topHighlightIdx >= 0 && topCatalogSuggestions[topHighlightIdx]) {
                          handleReplacePartFromCatalog(topCatalogSuggestions[topHighlightIdx]);
                        }
                        setShowTopCatalogSuggest(false);
                        setTopHighlightIdx(-1);
                        return;
                      }
                      if (e.key === 'Escape' && showTopCatalogSuggest) {
                        e.preventDefault();
                        e.stopPropagation();
                        setShowTopCatalogSuggest(false);
                        setTopHighlightIdx(-1);
                      }
                    }}
                    className="w-full bg-white border border-blue-300 rounded-lg pl-8 pr-14 py-1.5 font-semibold text-zinc-900 focus:outline-none focus:border-blue-600"
                  />
                  <div className="absolute right-2 flex items-center gap-0.5">
                    {editCatalogQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditCatalogQuery('');
                          setShowTopCatalogSuggest(true);
                        }}
                        title="Clear search"
                        className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowTopCatalogSuggest(o => !o)}
                      title="Browse all parts"
                      className="p-1 text-blue-600 hover:text-blue-800 cursor-pointer"
                    >
                      <ChevronDown className={`w-4 h-4 transition-transform ${showTopCatalogSuggest ? 'rotate-180' : ''}`} />
                    </button>
                  </div>
                </div>

                {showTopCatalogSuggest && (
                  <div className="bg-white border border-blue-200 rounded-lg divide-y divide-zinc-100 max-h-48 overflow-y-auto shadow-md">
                    <div className="px-2.5 py-1 bg-zinc-50 text-[11px] font-bold uppercase text-zinc-500 flex items-center justify-between sticky top-0">
                      <span>{editCatalogQuery ? `${topCatalogSuggestions.length} matches` : `Showing top ${topCatalogSuggestions.length} of ${productsArr.length}`}</span>
                      <button type="button" onClick={() => setShowTopCatalogSuggest(false)} className="text-zinc-400 hover:text-zinc-700">Close</button>
                    </div>
                    {topCatalogSuggestions.length === 0 ? (
                      <div className="p-2.5 text-zinc-500">No catalog part matched "{editCatalogQuery}".</div>
                    ) : topCatalogSuggestions.map((p, tIdx) => (
                      <button
                        key={p.partCode}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleReplacePartFromCatalog(p);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer ${
                          topHighlightIdx === tIdx ? 'bg-blue-100' : loadedCatalogCode === p.partCode ? 'bg-blue-50/70' : 'hover:bg-blue-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-zinc-900 mr-1.5">{p.partCode}</span>
                          <span className="text-zinc-600 truncate">{p.description}</span>
                          {p.brand && <span className="text-[11px] text-blue-700 ml-1.5 font-semibold">({p.brand})</span>}
                        </div>
                        <span className="font-mono font-bold text-emerald-700 shrink-0">₹{formatExact(p.finalPriceWithTax)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div ref={inlineSuggestWrapRef} className="space-y-1 relative">
                  <label className="font-bold text-zinc-700 block">Part Code * (type to auto-load / suggest)</label>
                  <input
                    type="text"
                    value={editForm.partCode}
                    onFocus={() => {
                      setShowInlinePartSuggest(true);
                      setInlineHighlightIdx(-1);
                    }}
                    onChange={(e) => {
                      handleDirectPartCodeChange(e.target.value);
                      setInlineHighlightIdx(-1);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        if (!showInlinePartSuggest) setShowInlinePartSuggest(true);
                        if (inlinePartCodeSuggestions.length > 0) {
                          setInlineHighlightIdx(prev => (prev < inlinePartCodeSuggestions.length - 1 ? prev + 1 : 0));
                        }
                        return;
                      }
                      if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        if (!showInlinePartSuggest) setShowInlinePartSuggest(true);
                        if (inlinePartCodeSuggestions.length > 0) {
                          setInlineHighlightIdx(prev => (prev > 0 ? prev - 1 : inlinePartCodeSuggestions.length - 1));
                        }
                        return;
                      }
                      if (e.key === 'Enter' && showInlinePartSuggest) {
                        e.preventDefault();
                        e.stopPropagation();
                        if (inlineHighlightIdx >= 0 && inlinePartCodeSuggestions[inlineHighlightIdx]) {
                          handleReplacePartFromCatalog(inlinePartCodeSuggestions[inlineHighlightIdx]);
                        }
                        setShowInlinePartSuggest(false);
                        setInlineHighlightIdx(-1);
                        return;
                      }
                      if (e.key === 'Escape' && showInlinePartSuggest) {
                        e.preventDefault();
                        e.stopPropagation();
                        setShowInlinePartSuggest(false);
                        setInlineHighlightIdx(-1);
                      }
                    }}
                    className="w-full bg-zinc-50 border border-zinc-300 focus:border-blue-500 focus:bg-white rounded-xl px-3 py-2 font-mono font-bold uppercase text-zinc-900"
                  />
                  {showInlinePartSuggest && inlinePartCodeSuggestions.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-zinc-200 rounded-xl shadow-xl z-50 max-h-44 overflow-y-auto divide-y divide-zinc-100">
                      {inlinePartCodeSuggestions.map((p, iIdx) => (
                        <button
                          key={p.partCode}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleReplacePartFromCatalog(p);
                          }}
                          className={`w-full text-left px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer ${
                            inlineHighlightIdx === iIdx ? 'bg-blue-100' : 'hover:bg-blue-50'
                          }`}
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-mono font-bold text-zinc-900 mr-1.5">{p.partCode}</span>
                            <span className="text-[11px] text-zinc-500">{p.description}</span>
                          </div>
                          <span className="font-mono font-bold text-emerald-700 shrink-0 text-[11px]">₹{formatExact(p.finalPriceWithTax)}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-zinc-700 block">GST Slab</label>
                  <select
                    value={editForm.gst}
                    onChange={(e) => setEditForm(f => ({ ...f, gst: e.target.value }))}
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 font-bold text-zinc-900"
                  >
                    {taxSlabs.map(s => <option key={s} value={s}>{s}</option>)}
                    {!taxSlabs.includes(editForm.gst) && <option value={editForm.gst}>{editForm.gst}</option>}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-zinc-700 block">Description</label>
                <input
                  type="text"
                  value={editForm.description}
                  onChange={(e) => setEditForm(f => ({ ...f, description: e.target.value }))}
                  className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 font-medium text-zinc-900"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-zinc-700 block">Printed MRP (₹)</label>
                  <input
                    type="number"
                    step="any"
                    value={editForm.mrp}
                    onChange={(e) => setEditForm(f => ({ ...f, mrp: e.target.value }))}
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 font-mono font-bold text-zinc-900"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-emerald-800 block">Selling Rate (₹)</label>
                  <input
                    type="number"
                    step="any"
                    value={editForm.finalPriceWithTax}
                    onChange={(e) => setEditForm(f => ({ ...f, finalPriceWithTax: e.target.value }))}
                    className="w-full bg-emerald-50 border border-emerald-400 rounded-xl px-3 py-2 font-mono font-black text-emerald-950"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-zinc-700 block">Qty</label>
                  <input
                    type="number"
                    min="1"
                    value={editForm.qty}
                    onChange={(e) => setEditForm(f => ({ ...f, qty: e.target.value }))}
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 font-mono font-bold text-center text-zinc-900"
                  />
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-zinc-100">
                <button
                  type="button"
                  onClick={() => setEditingRow(null)}
                  className="px-3.5 py-2 border border-zinc-200 rounded-xl font-semibold text-zinc-600 hover:bg-zinc-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveQuoteRow}
                  className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white font-bold rounded-xl cursor-pointer flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" /> Update Quote
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Remove Single Item Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(itemToRemove)}
        title="Remove Item from Estimate"
        message={`Are you sure you want to remove ${itemToRemove?.partCode} (${itemToRemove?.description}) from this quotation?`}
        confirmText="Remove"
        cancelText="Keep"
        type="warning"
        onConfirm={() => {
          if (itemToRemove) onRemoveItem(itemToRemove.partCode);
          setItemToRemove(null);
        }}
        onCancel={() => setItemToRemove(null)}
      />

      {/* Clear All Confirmation Modal */}
      <ConfirmModal
        isOpen={showClearConfirm}
        title="Clear All Estimate Items"
        message="Are you sure you want to clear all items from this quotation slip?"
        confirmText="Yes, Clear All"
        cancelText="Cancel"
        type="danger"
        onConfirm={() => {
          setShowClearConfirm(false);
          onClearAll();
        }}
        onCancel={() => setShowClearConfirm(false)}
      />

        </>
      )}

      <ConfirmModal
        isOpen={Boolean(quoteToDelete)}
        title="Delete Saved Quotation"
        message={`Permanently delete saved quotation ${quoteToDelete}? This action cannot be undone.`}
        confirmText="Yes, Delete"
        cancelText="Cancel"
        type="danger"
        onConfirm={executeDeleteSavedQuotation}
        onCancel={() => setQuoteToDelete(null)}
      />

      <UnsavedChangesModal
        isOpen={showQuoteUnsavedModal}
        title="Unsaved Quotation Changes"
        message={
          quoteItems.length > 0
            ? `Save your quotation for ${customerName.trim() || 'Walk-in'} before closing?`
            : 'You entered customer details without saving. Discard this draft or keep editing?'
        }
        saving={savingQuote}
        onSave={quoteItems.length > 0 ? async () => {
          setShowQuoteUnsavedModal(false);
          await handleSaveCurrentQuotation();
          setQuoteView('history');
        } : undefined}
        onDiscard={() => {
          setShowQuoteUnsavedModal(false);
          setQuoteView('history');
          loadSavedQuotes();
        }}
        onKeepEditing={() => setShowQuoteUnsavedModal(false)}
      />

    </div>
  );
}
