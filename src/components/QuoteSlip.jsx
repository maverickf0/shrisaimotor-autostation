import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  FileText, Printer, Copy, Check, Trash2, Plus, Search, User, Phone,
  X, Edit3, Save, ListFilter, ChevronDown, MapPin, Landmark, Calendar,
  Image as ImageIcon, Eye, Upload, History, RefreshCw
} from 'lucide-react';
import {
  fetchQuotationsApi,
  saveQuotationApi,
  deleteQuotationApi
} from '../api';
import ConfirmModal from './ConfirmModal';
import { DEFAULT_TAX_SLABS } from '../utils/pricing';
import { previewOrPrint, exportAsPdf } from '../utils/printHelper';
import { backdropCloseProps } from '../utils/modalHelper';

const formatExact = (val) => {
  const num = Number(val) || 0;
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: num % 1 !== 0 ? 2 : 0,
    maximumFractionDigits: 2
  });
};

const DEFAULT_QUOTE_FIELDS = {
  serial: true,
  partCode: true,
  description: true,
  gst: true,
  mrp: true,
  qty: true,
  unitRate: true,
  total: true,
  taxSummary: true,
  bankDetails: true,
  address: true,
  phone: true,
  validity: true
};

const QUOTE_FIELD_LABELS = [
  { key: 'serial', label: '#' },
  { key: 'partCode', label: 'Part Code' },
  { key: 'description', label: 'Description' },
  { key: 'gst', label: 'GST %' },
  { key: 'mrp', label: 'Printed MRP' },
  { key: 'qty', label: 'Qty' },
  { key: 'unitRate', label: 'Unit Rate' },
  { key: 'total', label: 'Total (₹)' },
  { key: 'taxSummary', label: 'Tax Breakdown' },
  { key: 'bankDetails', label: 'Bank Details' },
  { key: 'phone', label: 'Phone' },
  { key: 'address', label: 'Address' },
  { key: 'validity', label: 'Validity' }
];

// Ready-to-use brand & category vector badges (user can also upload custom brand/product images)
const PRESET_BRAND_LOGOS = [
  { id: 'exide', label: 'EXIDE', sub: 'Batteries', accent: '#DC2626', iconType: 'battery' },
  { id: 'castrol', label: 'CASTROL', sub: 'Oils & Lubes', accent: '#15803D', iconType: 'oil' },
  { id: 'bkt', label: 'BKT', sub: 'Tractor Tyres', accent: '#1E3A8A', iconType: 'tyre' },
  { id: 'rotavator', label: 'ROTAVATOR', sub: 'Implements', accent: '#B45309', iconType: 'rotavator' },
  { id: 'tractor_spares', label: 'TRACTOR', sub: 'Genuine Spares', accent: '#374151', iconType: 'tractor' },
  { id: 'batteries', label: 'BATTERIES', sub: '2W / 4W / Inv', accent: '#B91C1C', iconType: 'battery' },
  { id: 'tyres', label: 'TYRES & TUBES', sub: 'All Sizes', accent: '#0F172A', iconType: 'tyre' },
  { id: 'oils', label: 'OILS & GREASE', sub: 'Lubricants', accent: '#047857', iconType: 'oil' }
];

function PresetLogoSvg({ iconType, accent }) {
  if (iconType === 'battery') {
    return (
      <svg viewBox="0 0 28 24" className="w-6 h-5 shrink-0" fill="none">
        <rect x="2" y="5" width="24" height="17" rx="2.5" stroke={accent} strokeWidth="2" />
        <rect x="6" y="2" width="4" height="3" rx="0.8" fill={accent} />
        <rect x="18" y="2" width="4" height="3" rx="0.8" fill={accent} />
        <path d="M15 9l-3 4.5h3.5L13 18" stroke={accent} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (iconType === 'oil') {
    return (
      <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none">
        <path d="M12 2.5C12 2.5 5.5 10 5.5 14.5a6.5 6.5 0 0013 0C18.5 10 12 2.5 12 2.5z" stroke={accent} strokeWidth="2" />
        <path d="M9.5 15.5a2.5 2.5 0 002.5 2.5" stroke={accent} strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (iconType === 'tyre') {
    return (
      <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none">
        <circle cx="12" cy="12" r="9" stroke={accent} strokeWidth="2.5" />
        <circle cx="12" cy="12" r="4" stroke={accent} strokeWidth="1.8" />
        <path d="M12 3v5M12 16v5M3 12h5M16 12h5" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
  if (iconType === 'rotavator') {
    return (
      <svg viewBox="0 0 28 24" className="w-6 h-5 shrink-0" fill="none">
        <path d="M3 7h22M5 7v5M23 7v5" stroke={accent} strokeWidth="2" strokeLinecap="round" />
        <circle cx="9" cy="15" r="4.5" stroke={accent} strokeWidth="1.8" strokeDasharray="3 2" />
        <circle cx="19" cy="15" r="4.5" stroke={accent} strokeWidth="1.8" strokeDasharray="3 2" />
        <path d="M9 15h10" stroke={accent} strokeWidth="1.8" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 28 24" className="w-6 h-5 shrink-0" fill="none">
      <circle cx="8" cy="16" r="5" stroke={accent} strokeWidth="2" />
      <circle cx="21" cy="17.5" r="3.5" stroke={accent} strokeWidth="2" />
      <path d="M8 11h8l3 4h4v-3.5l-4-2.5V5h-8v6" stroke={accent} strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

const compressImageToDataUrl = (file, maxHeight = 140) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('Unsupported image format'));
      img.onload = () => {
        const scale = img.height > maxHeight ? maxHeight / img.height : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const isTransparentType = file.type === 'image/png' || file.type === 'image/webp' || file.type === 'image/svg+xml';
        resolve(canvas.toDataURL(isTransparentType ? 'image/png' : 'image/jpeg', 0.88));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

const readLocalJson = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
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
  onOpenBranchModal
}) {
  const [quoteView, setQuoteView] = useState('slip'); // 'slip' | 'history'
  const [savedQuotes, setSavedQuotes] = useState([]);
  const [loadingSavedQuotes, setLoadingSavedQuotes] = useState(false);
  const [savedQuoteSearch, setSavedQuoteSearch] = useState('');
  const [activeQuoteNumber, setActiveQuoteNumber] = useState(null);
  const [savingQuote, setSavingQuote] = useState(false);
  const [quoteSaveMsg, setQuoteSaveMsg] = useState('');
  const [quoteToDelete, setQuoteToDelete] = useState(null);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [validityText, setValidityText] = useState('Valid for 7 days');
  const [copied, setCopied] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [itemToRemove, setItemToRemove] = useState(null);

  // Show/Hide specific Quotation columns & blocks
  const [visibleFields, setVisibleFields] = useState(() => ({
    ...DEFAULT_QUOTE_FIELDS,
    ...readLocalJson('ssm_quote_visible_fields_v1', {})
  }));
  const [showCustomizePanel, setShowCustomizePanel] = useState(false);

  // Branding Logos & Category Photos Strip
  const [activePresetLogos, setActivePresetLogos] = useState(() =>
    readLocalJson('ssm_quote_preset_logos_v1', [])
  );
  const [customLogos, setCustomLogos] = useState(() =>
    readLocalJson('ssm_quote_custom_logos_v1', [])
  );
  const [logoPosition, setLogoPosition] = useState(() =>
    localStorage.getItem('ssm_quote_logo_pos_v1') || 'TOP'
  ); // 'TOP' | 'BOTTOM' | 'HIDDEN'
  const logoFileInputRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem('ssm_quote_visible_fields_v1', JSON.stringify(visibleFields));
    } catch (_) {}
  }, [visibleFields]);

  useEffect(() => {
    try {
      localStorage.setItem('ssm_quote_preset_logos_v1', JSON.stringify(activePresetLogos));
    } catch (_) {}
  }, [activePresetLogos]);

  useEffect(() => {
    try {
      localStorage.setItem('ssm_quote_custom_logos_v1', JSON.stringify(customLogos));
    } catch (_) {}
  }, [customLogos]);

  useEffect(() => {
    try {
      localStorage.setItem('ssm_quote_logo_pos_v1', logoPosition);
    } catch (_) {}
  }, [logoPosition]);

  // Unified Catalog Search & Dropdown Picker
  const [listScope, setListScope] = useState('ALL'); // 'ALL' | 'REGULAR'
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [showUnifiedDropdown, setShowUnifiedDropdown] = useState(false);
  const unifiedPickerRef = useRef(null);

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
  const [showInlinePartSuggest, setShowInlinePartSuggest] = useState(false);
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
      if (unifiedPickerRef.current && !unifiedPickerRef.current.contains(e.target)) {
        setShowUnifiedDropdown(false);
      }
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

  const fetchListOptions = useMemo(() => {
    return productsArr
      .filter(p => (listScope === 'REGULAR' ? Boolean(p.isRegularlySold) : true))
      .filter(p => (brandFilter === 'ALL' ? true : (p.brand || 'MG India') === brandFilter))
      .sort((a, b) => String(a.partCode || '').localeCompare(String(b.partCode || '')));
  }, [productsArr, listScope, brandFilter]);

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

  const toggleField = (key) => {
    setVisibleFields(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const togglePresetLogo = (id) => {
    setActivePresetLogos(prev => (
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    ));
  };

  const handleUploadLogoFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    try {
      const added = [];
      for (const f of files) {
        const dataUrl = await compressImageToDataUrl(f, 140);
        const cleanName = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        added.push({
          id: `logo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          label: cleanName.slice(0, 24),
          dataUrl,
          enabled: true
        });
      }
      setCustomLogos(prev => [...prev, ...added]);
    } catch (err) {
      alert('Could not load logo image: ' + err.message);
    }
  };

  const toggleCustomLogo = (id) => {
    setCustomLogos(prev => prev.map(l => l.id === id ? { ...l, enabled: !l.enabled } : l));
  };

  const handleUpdateCustomLogoLabel = (id, label) => {
    setCustomLogos(prev => prev.map(l => l.id === id ? { ...l, label } : l));
  };

  const handleRemoveCustomLogo = (id) => {
    setCustomLogos(prev => prev.filter(l => l.id !== id));
  };

  const handlePickCatalogToQuote = (prod, openEditorImmediately = false) => {
    if (!prod) return;
    onUpdateQty(prod, 1);
    if (openEditorImmediately) {
      openRowEditor({ ...prod, qty: 1 });
    }
    setSearchQuery('');
    setShowUnifiedDropdown(false);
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

    const financials = computeQuoteLineFinancials(editForm.finalPriceWithTax, editForm.gst);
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

  const subtotalExclTax = quoteItems.reduce((acc, it) => acc + (it.sellingPriceExclTax * it.qty), 0);
  const totalTax = quoteItems.reduce((acc, it) => acc + (it.taxAmount * it.qty), 0);
  const grandTotal = quoteItems.reduce((acc, it) => acc + (it.finalPriceWithTax * it.qty), 0);

  const handleSaveCurrentQuotation = async () => {
    if (quoteItems.length === 0) return;
    setSavingQuote(true);
    setQuoteSaveMsg('');
    try {
      const res = await saveQuotationApi({
        quoteNumber: activeQuoteNumber || undefined,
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
    setCustomerName(q.customerName || '');
    setCustomerPhone(q.customerPhone || '');
    setCustomerAddress(q.customerAddress || '');
    setValidityText(q.validityText || 'Valid for 7 days');
    if (onLoadQuoteItems) {
      onLoadQuoteItems(Array.isArray(q.items) ? q.items : []);
    }
    setQuoteView('slip');
    if (printImmediately) {
      setTimeout(() => {
        previewOrPrint(`Quotation_${q.quoteNumber}_${q.customerName || 'Customer'}`);
      }, 150);
    }
  };

  const handleStartNewQuote = () => {
    setActiveQuoteNumber(null);
    setCustomerName('');
    setCustomerPhone('');
    setCustomerAddress('');
    setValidityText('Valid for 7 days');
    onClearAll();
    setQuoteView('slip');
  };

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
    text += `Date: ${new Date().toLocaleDateString('en-IN')}\n`;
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

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  const enabledPresets = PRESET_BRAND_LOGOS.filter(p => activePresetLogos.includes(p.id));
  const enabledCustomLogos = customLogos.filter(c => c.enabled);
  const hasAnyBrandingLogos = enabledPresets.length > 0 || enabledCustomLogos.length > 0;

  const renderBrandingLogosStrip = () => {
    if (!hasAnyBrandingLogos || logoPosition === 'HIDDEN') return null;
    return (
      <div className="border border-zinc-200 rounded-2xl px-4 py-2.5 bg-zinc-50/70">
        <div className="text-[9px] font-extrabold uppercase tracking-wider text-zinc-400 mb-2">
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
                <div className="text-[9px] font-semibold text-zinc-500">{p.sub}</div>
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
                <span className="text-[10px] font-bold text-zinc-700">{cl.label}</span>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5 max-w-5xl mx-auto pb-16">

      {/* Organized 2-Row Quotation Header & Contextual Action Bar */}
      <div className="bg-white border border-zinc-200/80 rounded-2xl shadow-2xs overflow-hidden print:hidden">
        {/* Row 1: Identity & View Navigation */}
        <div className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 shrink-0 rounded-xl bg-zinc-900 text-white flex items-center justify-center shadow-xs">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-extrabold text-zinc-900 leading-tight">Formal Quotation</h2>
                {activeQuoteNumber && (
                  <span className="font-mono text-[11px] font-bold bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 rounded-md">
                    {activeQuoteNumber}
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-500 truncate mt-0.5">
                {quoteItems.length} {quoteItems.length === 1 ? 'part' : 'parts'}
                {customerName.trim() ? ` • Customer: ${customerName.trim()}` : ' • Ready to customize, save & print'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="bg-zinc-100 p-1 rounded-xl inline-flex items-center gap-1 text-xs font-bold border border-zinc-200/70">
              <button
                type="button"
                onClick={() => setQuoteView('slip')}
                className={`px-3 py-1.5 rounded-lg cursor-pointer transition ${
                  quoteView === 'slip' ? 'bg-zinc-900 text-white shadow-2xs' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Create / Edit Quote
              </button>
              <button
                type="button"
                onClick={() => { setQuoteView('history'); loadSavedQuotes(); }}
                className={`px-3 py-1.5 rounded-lg cursor-pointer transition flex items-center gap-1.5 ${
                  quoteView === 'history' ? 'bg-blue-600 text-white shadow-2xs' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>Previous Quotations ({savedQuotes.length})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleStartNewQuote}
              className="px-3 py-2 border border-zinc-200 bg-white hover:bg-zinc-50 rounded-xl text-xs font-bold text-zinc-700 flex items-center gap-1 cursor-pointer transition"
              title="Clear and start a fresh quotation for a new customer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Quote</span>
            </button>
          </div>
        </div>

        {/* Row 2: Focused Actions for Active Quote Only (Left = Customize Layout, Right = Save & Export) */}
        {quoteView === 'slip' && (
          <div className="px-5 py-2.5 bg-zinc-50/80 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-2.5">
            {/* Customize & Store Setup */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 mr-0.5 hidden md:inline">
                Layout:
              </span>
              <button
                type="button"
                onClick={() => setShowCustomizePanel(s => !s)}
                className={`px-3 py-1.5 border rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  showCustomizePanel
                    ? 'bg-zinc-900 text-white border-zinc-900'
                    : 'border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-800'
                }`}
                title="Show/hide quote columns & add brand/product logos (Exide, Castrol, Rotavator, Tyres, Oils...)"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Fields &amp; Brand Logos</span>
              </button>

              {onOpenBranchModal && (
                <button
                  type="button"
                  onClick={onOpenBranchModal}
                  className="px-3 py-1.5 border border-zinc-200 bg-white hover:bg-blue-50 hover:border-blue-200 rounded-xl text-xs font-bold text-zinc-700 hover:text-blue-800 flex items-center gap-1.5 transition cursor-pointer"
                  title="Edit Bank Details & Store Header"
                >
                  <Landmark className="w-3.5 h-3.5 text-blue-600" />
                  <span>Bank &amp; Store Info</span>
                </button>
              )}
            </div>

            {/* Save, Share & Print Actions */}
            <div className="flex flex-wrap items-center gap-2 ml-auto">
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
        <div className="space-y-4 print:hidden">
          <div className="bg-white border border-zinc-200/80 rounded-2xl p-4 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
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

          <div className="bg-white border border-zinc-200/80 rounded-2xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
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
                      <td colSpan={6} className="py-14 text-center text-zinc-400 space-y-2">
                        <History className="w-8 h-8 mx-auto opacity-40" />
                        <p className="text-sm font-bold text-zinc-700">No Saved Quotations Found</p>
                        <p className="text-xs">Prepare a quote and click &quot;Save Quote&quot; to archive it here for future lookup.</p>
                      </td>
                    </tr>
                  ) : (
                    filteredSavedQuotes.map(sq => (
                      <tr
                        key={sq.quoteNumber}
                        onDoubleClick={() => handleLoadSavedQuotation(sq, false)}
                        title="Double-click row to open & edit quotation"
                        className="hover:bg-zinc-50/70 transition cursor-pointer"
                      >
                        <td className="py-3 px-4 font-mono font-bold text-blue-700 whitespace-nowrap">
                          {sq.quoteNumber}
                        </td>
                        <td className="py-3 px-4 font-mono text-zinc-600 whitespace-nowrap">
                          {sq.quoteDate || new Date(sq.createdAt).toLocaleDateString('en-IN')}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-zinc-900">{sq.customerName || 'Walk-in Customer'}</div>
                          <div className="text-[10px] text-zinc-500 flex flex-wrap gap-2 mt-0.5">
                            {sq.customerPhone && <span className="font-mono">📞 {sq.customerPhone}</span>}
                            {sq.customerAddress && <span>📍 {sq.customerAddress}</span>}
                            {sq.validityText && <span>• {sq.validityText}</span>}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-zinc-800">{sq.items?.length || 0} items</div>
                          <div className="text-[10px] text-zinc-500 truncate max-w-xs font-mono">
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
          </div>
        </div>
      )}

      {quoteView === 'slip' && (
        <>
      {/* Show / Hide Fields & Dealership Logos Studio (Hidden on Print) */}
      {showCustomizePanel && (
        <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-4 shadow-xs text-xs print:hidden animate-pop">
          {/* 1. Show / Hide Fields Before Print */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-zinc-900 flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-blue-600" />
                <span>Show / Hide Fields on Quote &amp; Print:</span>
              </span>
              <button
                type="button"
                onClick={() => setVisibleFields(DEFAULT_QUOTE_FIELDS)}
                className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
              >
                Show All Fields
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUOTE_FIELD_LABELS.map(f => {
                const active = Boolean(visibleFields[f.key]);
                return (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => toggleField(f.key)}
                    className={`px-2.5 py-1 rounded-lg border font-bold text-[11px] cursor-pointer flex items-center gap-1 transition ${
                      active
                        ? 'bg-zinc-900 text-white border-zinc-900'
                        : 'bg-zinc-50 text-zinc-500 border-zinc-200 hover:bg-zinc-100 line-through'
                    }`}
                  >
                    {active && <Check className="w-3 h-3 text-emerald-400" />}
                    <span>{f.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Brand & Product Category Logos */}
          <div className="pt-3 border-t border-zinc-100 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-extrabold text-zinc-900 flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-amber-600" />
                <span>Dealership Brand &amp; Product Logos (Prints on Quotation):</span>
              </span>
              <div className="flex items-center gap-2">
                <select
                  value={logoPosition}
                  onChange={(e) => setLogoPosition(e.target.value)}
                  className="bg-zinc-50 border border-zinc-300 rounded-lg px-2 py-1 text-[11px] font-bold text-zinc-800"
                >
                  <option value="TOP">Show Under Header</option>
                  <option value="BOTTOM">Show Above Footer</option>
                  <option value="HIDDEN">Hide Logo Strip</option>
                </select>
                <input
                  ref={logoFileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleUploadLogoFiles}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => logoFileInputRef.current?.click()}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" /> Upload Brand / Product Image
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {PRESET_BRAND_LOGOS.map(p => {
                const selected = activePresetLogos.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePresetLogo(p.id)}
                    className={`px-2.5 py-1.5 rounded-xl border font-bold text-[11px] flex items-center gap-1.5 cursor-pointer transition ${
                      selected
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-950 shadow-2xs'
                        : 'bg-zinc-50 border-zinc-200 text-zinc-600 hover:bg-zinc-100'
                    }`}
                  >
                    <PresetLogoSvg iconType={p.iconType} accent={p.accent} />
                    <span>{p.label}</span>
                  </button>
                );
              })}
            </div>

            {customLogos.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {customLogos.map(cl => (
                  <div
                    key={cl.id}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border ${
                      cl.enabled ? 'bg-blue-50/60 border-blue-300' : 'bg-zinc-50 border-zinc-200 opacity-60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={cl.enabled}
                      onChange={() => toggleCustomLogo(cl.id)}
                      className="cursor-pointer"
                    />
                    <img src={cl.dataUrl} alt={cl.label} className="h-7 w-auto max-w-[70px] object-contain bg-white rounded p-0.5 border border-zinc-200" />
                    <input
                      type="text"
                      value={cl.label}
                      placeholder="Label..."
                      onChange={(e) => handleUpdateCustomLogoLabel(cl.id, e.target.value)}
                      className="w-24 bg-white border border-zinc-200 rounded px-1.5 py-0.5 text-[11px] font-semibold"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomLogo(cl.id)}
                      className="text-zinc-400 hover:text-red-600 cursor-pointer"
                      title="Delete logo"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Unified Search + Dropdown Catalog Picker */}
      <div className="bg-white border border-zinc-200/90 rounded-2xl p-4 space-y-3 shadow-2xs print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-extrabold text-zinc-900 flex items-center gap-1.5">
            <ListFilter className="w-4 h-4 text-blue-600" />
            <span>Add Parts from Catalog (Search or Browse Dropdown):</span>
          </span>
          <span className="text-[11px] text-zinc-500">{fetchListOptions.length.toLocaleString('en-IN')} products available</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
          <select
            value={listScope}
            onChange={(e) => setListScope(e.target.value)}
            className="sm:col-span-2 bg-zinc-50 border border-zinc-300 rounded-xl px-2.5 py-2 font-bold text-zinc-800"
          >
            <option value="ALL">All Catalog</option>
            <option value="REGULAR">Regular List Only</option>
          </select>

          <select
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            className="sm:col-span-2 bg-zinc-50 border border-zinc-300 rounded-xl px-2.5 py-2 font-bold text-zinc-800"
          >
            <option value="ALL">All Brands</option>
            {availableBrands.map(b => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>

          <div ref={unifiedPickerRef} className="sm:col-span-8 relative">
            <div className="bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 flex items-center gap-2 focus-within:bg-white focus-within:border-zinc-900 transition">
              <Search className="w-4 h-4 text-zinc-400 shrink-0" />
              <input
                type="text"
                placeholder={`Type Part Code, Old SKU, Description — or click dropdown arrow (${fetchListOptions.length} items)...`}
                value={searchQuery}
                onFocus={() => setShowUnifiedDropdown(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowUnifiedDropdown(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setShowUnifiedDropdown(false);
                  if (e.key === 'Enter' && showUnifiedDropdown && unifiedMatches.length > 0) {
                    e.preventDefault();
                    handlePickCatalogToQuote(unifiedMatches[0], false);
                  }
                }}
                className="w-full text-xs font-semibold text-zinc-900 placeholder-zinc-400 bg-transparent focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => { setSearchQuery(''); setShowUnifiedDropdown(true); }}
                  className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowUnifiedDropdown(o => !o)}
                className="text-zinc-500 hover:text-zinc-900 p-0.5 rounded cursor-pointer"
                title="Toggle catalog dropdown"
              >
                <ChevronDown className={`w-4 h-4 transition-transform ${showUnifiedDropdown ? 'rotate-180' : ''}`} />
              </button>
            </div>

            {showUnifiedDropdown && (
              <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-zinc-200 rounded-2xl shadow-elevated overflow-hidden z-30 max-h-72 overflow-y-auto divide-y divide-zinc-100">
                <div className="px-3 py-1.5 bg-zinc-50 border-b border-zinc-100 flex items-center justify-between text-[10px] font-bold uppercase text-zinc-500 sticky top-0">
                  <span>
                    {searchQuery.trim()
                      ? `${unifiedMatches.length} matching parts`
                      : `Showing first ${unifiedMatches.length} of ${fetchListOptions.length} parts — type to narrow`}
                  </span>
                  <button type="button" onClick={() => setShowUnifiedDropdown(false)} className="text-zinc-400 hover:text-zinc-700 cursor-pointer">
                    Close
                  </button>
                </div>
                {unifiedMatches.length === 0 ? (
                  <div className="p-4 text-center text-xs text-zinc-400">
                    No parts found matching &quot;{searchQuery}&quot; in selected Catalog/Brand filter.
                  </div>
                ) : (
                  unifiedMatches.map((prod) => (
                    <div
                      key={prod.partCode}
                      className="p-2.5 hover:bg-zinc-50 flex flex-wrap items-center justify-between gap-2 transition text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="font-mono font-bold text-zinc-900 mr-2">{prod.partCode}</span>
                        {prod.previousPartCodes?.length > 0 && (
                          <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-mono font-bold mr-2">
                            Old: {prod.previousPartCodes.join(', ')}
                          </span>
                        )}
                        <span className="font-semibold text-zinc-800">{prod.description}</span>
                        <span className="text-[10px] text-zinc-400 ml-2 font-mono">{prod.brand} • HSN: {prod.hsn}</span>
                      </div>
                      <div className="flex items-center gap-1.5 font-mono shrink-0">
                        <span className="text-zinc-400 text-[11px]">MRP: ₹{formatExact(prod.mrp)}</span>
                        <span className="font-bold text-emerald-700">₹{formatExact(prod.finalPriceWithTax)}</span>
                        <button
                          type="button"
                          onMouseDown={(e) => { e.preventDefault(); handlePickCatalogToQuote(prod, false); }}
                          className="bg-zinc-900 hover:bg-zinc-800 text-white px-2.5 py-1 rounded-lg font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> Add
                        </button>
                        <button
                          type="button"
                          onMouseDown={(e) => { e.preventDefault(); handlePickCatalogToQuote(prod, true); }}
                          className="bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-2.5 py-1 rounded-lg font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" /> Add &amp; Edit
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Quotation Slip Document */}
      <div className="bg-white border border-zinc-200/90 print:border-black rounded-3xl p-8 print:p-2 shadow-2xs space-y-6 printable-slip">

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
          <div className="text-right">
            <div className="text-[11px] font-extrabold tracking-widest uppercase text-zinc-600 print:text-black">
              Quotation{activeQuoteNumber ? ` • ${activeQuoteNumber}` : ''}
            </div>
            {visibleFields.validity && (
              <div className="mt-1 flex items-center justify-end gap-1.5 text-xs text-zinc-700 print:text-black font-mono">
                <Calendar className="w-3.5 h-3.5 text-zinc-400 print:hidden" />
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

        {/* Customer Header Info: Name, Phone (optional), Address (optional) */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-zinc-200 print:border-black pb-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full">
            <div className="flex items-center gap-2.5 bg-zinc-50 print:bg-white border border-zinc-200 print:border-black rounded-2xl px-3.5 py-2">
              <User className="w-4 h-4 text-zinc-400 print:hidden shrink-0" />
              <div className="min-w-0 flex-1">
                <span className="text-[10px] uppercase font-bold text-zinc-400 print:text-black block">Customer Name:</span>
                <input
                  type="text"
                  placeholder="e.g. Ramesh Patel"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="font-bold text-zinc-900 print:text-black bg-transparent focus:outline-none text-xs w-full print:placeholder-transparent"
                />
              </div>
            </div>

            {visibleFields.phone && (
              <div className="flex items-center gap-2.5 bg-zinc-50 print:bg-white border border-zinc-200 print:border-black rounded-2xl px-3.5 py-2">
                <Phone className="w-4 h-4 text-zinc-400 print:hidden shrink-0" />
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] uppercase font-bold text-zinc-400 print:text-black block">Phone Number:</span>
                  <input
                    type="text"
                    placeholder="e.g. 9876543210"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="font-bold text-zinc-900 print:text-black bg-transparent focus:outline-none text-xs w-full print:placeholder-transparent"
                  />
                </div>
              </div>
            )}

            {visibleFields.address && (
              <div className="flex items-center gap-2.5 bg-zinc-50 print:bg-white border border-zinc-200 print:border-black rounded-2xl px-3.5 py-2">
                <MapPin className="w-4 h-4 text-zinc-400 print:hidden shrink-0" />
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] uppercase font-bold text-zinc-400 print:text-black block">Customer Address:</span>
                  <input
                    type="text"
                    placeholder="Village / Area / City"
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    className="font-bold text-zinc-900 print:text-black bg-transparent focus:outline-none text-xs w-full print:placeholder-transparent"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="text-right text-xs text-zinc-500 print:text-black print:font-bold font-mono shrink-0">
            Date: <strong>{new Date().toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' })}</strong>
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
                <thead className="bg-zinc-50 print:bg-white border-b border-zinc-200 print:border-black text-zinc-500 print:text-black font-bold uppercase text-[10px] print:text-[11px]">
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
                  {onOpenBranchModal && (
                    <button
                      type="button"
                      onClick={onOpenBranchModal}
                      className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
                    >
                      {branchDetails?.bankAccountNumber ? 'Edit Bank Details' : '+ Add Bank Details'}
                    </button>
                  )}
                </div>

                {visibleFields.bankDetails && (branchDetails?.bankName || branchDetails?.bankAccountNumber || branchDetails?.bankIfsc || branchDetails?.bankUpiId) && (
                  <div className="border border-zinc-300 print:border-black rounded-xl p-3 bg-zinc-50/80 print:bg-white space-y-0.5 text-[11px]">
                    <div className="font-extrabold text-zinc-900 print:text-black uppercase text-[10px]">Bank Details:</div>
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
                <span className="text-[10px] text-zinc-400 print:text-black block text-right font-sans">
                  * All taxes included{visibleFields.validity && validityText ? ` • ${validityText}` : ''}
                </span>
                <div className="pt-3 text-right font-sans text-[10px] font-bold text-zinc-700 print:text-black">
                  For {branchDetails?.storeName || 'SHRISAIMOTOR'} (Authorized Signatory)
                </div>
              </div>
            </div>

          </div>
        )}

      </div>

      {/* Edit Product Inside Quotation Modal */}
      {editingRow && (
        <div {...backdropCloseProps(() => setEditingRow(null))} className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-4 animate-pop print:hidden">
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
                    <span className="text-[10px] font-mono font-bold bg-white text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full">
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
                    onFocus={() => setShowTopCatalogSuggest(true)}
                    onChange={(e) => {
                      setEditCatalogQuery(e.target.value);
                      setShowTopCatalogSuggest(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setShowTopCatalogSuggest(false);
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
                    <div className="px-2.5 py-1 bg-zinc-50 text-[10px] font-bold uppercase text-zinc-500 flex items-center justify-between sticky top-0">
                      <span>{editCatalogQuery ? `${topCatalogSuggestions.length} matches` : `Showing top ${topCatalogSuggestions.length} of ${productsArr.length}`}</span>
                      <button type="button" onClick={() => setShowTopCatalogSuggest(false)} className="text-zinc-400 hover:text-zinc-700">Close</button>
                    </div>
                    {topCatalogSuggestions.length === 0 ? (
                      <div className="p-2.5 text-zinc-500">No catalog part matched "{editCatalogQuery}".</div>
                    ) : topCatalogSuggestions.map(p => (
                      <button
                        key={p.partCode}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleReplacePartFromCatalog(p);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 hover:bg-blue-50 flex items-center justify-between gap-2 cursor-pointer ${loadedCatalogCode === p.partCode ? 'bg-blue-50/70' : ''}`}
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-zinc-900 mr-1.5">{p.partCode}</span>
                          <span className="text-zinc-600 truncate">{p.description}</span>
                          {p.brand && <span className="text-[10px] text-blue-700 ml-1.5 font-semibold">({p.brand})</span>}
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
                    onFocus={() => setShowInlinePartSuggest(true)}
                    onChange={(e) => handleDirectPartCodeChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setShowInlinePartSuggest(false);
                    }}
                    className="w-full bg-zinc-50 border border-zinc-300 focus:border-blue-500 focus:bg-white rounded-xl px-3 py-2 font-mono font-bold uppercase text-zinc-900"
                  />
                  {showInlinePartSuggest && inlinePartCodeSuggestions.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-zinc-200 rounded-xl shadow-xl z-50 max-h-44 overflow-y-auto divide-y divide-zinc-100">
                      {inlinePartCodeSuggestions.map(p => (
                        <button
                          key={p.partCode}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleReplacePartFromCatalog(p);
                          }}
                          className="w-full text-left px-2.5 py-1.5 hover:bg-blue-50 flex items-center justify-between gap-2 cursor-pointer"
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

    </div>
  );
}
