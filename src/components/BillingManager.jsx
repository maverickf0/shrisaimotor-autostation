import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Receipt, Plus, Printer, Trash2, Search, ArrowRightLeft, Edit3,
  FileText, X, Minus, RefreshCw, Landmark, Calendar, ChevronDown, Check, Sparkles, Archive, UploadCloud, AlertTriangle, Star, Camera, Mic
} from 'lucide-react';
import {
  fetchInvoicesApi,
  createInvoiceApi,
  updateInvoiceApi,
  deleteInvoiceApi,
  convertEstimateToBillApi,
  updateItemDetailsApi,
  addProductManualApi,
  updateGlobalSettings,
  searchArchivesApi
} from '../api';
import {
  DEFAULT_TAX_SLABS,
  normalizePricingMode,
  resolveBrandRule,
  formatExactCurrency
} from '../utils/pricing';
import ConfirmModal from './ConfirmModal';
import AddProductModal from './AddProductModal';
import CustomSelectField from './CustomSelectField';
import ExcelImportModal from './ExcelImportModal';
import ImportToRegularModal from './ImportToRegularModal';
import PhotoToBillModal from './PhotoToBillModal';
import VoiceBillingAssistant from './VoiceBillingAssistant';
import TablePaginationBar from './TablePaginationBar';
import UnsavedChangesModal from './UnsavedChangesModal';
import { previewOrPrint, exportAsPdf } from '../utils/printHelper';
import { backdropCloseProps, advanceFormFocus, retreatFormFocus } from '../utils/modalHelper';
import { formatTypedDate } from '../utils/dateHelper';

const DEFAULT_VEHICLE_TYPES = [
  'Tractor',
  'Car / SUV',
  'Truck / Commercial',
  'Harvester',
  'Rotavator / Implement',
  '2-Wheeler',
  '3-Wheeler / Auto',
  'Inverter / Home UPS'
];

const DEFAULT_VEHICLE_MODELS = [
  'Mahindra 575 DI',
  'Mahindra Arjun 555 DI',
  'Swaraj 744 FE',
  'Swaraj 855 FE',
  'John Deere 5310',
  'Sonalika DI 750 III',
  'Eicher 380',
  'Farmtrac 60',
  'New Holland 3630',
  'Mahindra Bolero Pickup',
  'Tata Ace Gold',
  'Maruti Swift / Dzire'
];

const getTodayDmy = () => {
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};

const emptyLineItem = (defaultGst = '18%') => ({
  partCode: '',
  description: '',
  subDescription: '',
  qty: 1,
  rate: 0,
  gst: defaultGst,
  total: 0,
  isMasterOnly: false,
  msp: 0,
  catalogOriginalRate: null,
  catalogMrp: null,
  catalogNdp: null,
  catalogBrand: '',
  catalogMode: 'TIP_MARKUP',
  catalogProfitPct: 15
});

function estimateReverseNdp(targetSellingPrice, gstStr, mode, profitPct) {
  const target = Number(targetSellingPrice) || 0;
  const gstRate = parseFloat(String(gstStr || '0').replace('%', '')) || 0;
  const pct = Number(profitPct) || 0;
  const factor = 1 + pct / 100;
  if (target <= 0 || factor <= 0) return 0;

  if (mode === 'NDP_INCL_GST') {
    return Number((target / factor).toFixed(2));
  }
  if (mode === 'FIXED_PROFIT') {
    const tipNeeded = Math.max(0, target - pct);
    return gstRate > 0 ? Number((tipNeeded / (1 + gstRate / 100)).toFixed(2)) : Number(tipNeeded.toFixed(2));
  }
  // TIP_MARKUP or MRP_MARKUP fallback
  const tipNeeded = target / factor;
  return gstRate > 0 ? Number((tipNeeded / (1 + gstRate / 100)).toFixed(2)) : Number(tipNeeded.toFixed(2));
}

export default function BillingManager({
  allProducts = {},
  branchDetails = {},
  settings = {},
  isOwner = false,
  onCatalogUpdated,
  incomingConvertedBill = null,
  onClearIncomingBill,
  onCloseIncomingBillPreview,
  incomingPhotoBill = null,
  onClearIncomingPhotoBill,
  quickCreateNonce = 0,
  onDraftStatusChange,
  draftActionReq = null,
  onMinimizeNavigate
}) {
  const taxSlabs = Array.isArray(settings?.taxSlabs) && settings.taxSlabs.length > 0
    ? settings.taxSlabs
    : DEFAULT_TAX_SLABS;

  const vehicleTypeOptions = Array.isArray(settings?.vehicleTypes) && settings.vehicleTypes.length > 0
    ? settings.vehicleTypes
    : DEFAULT_VEHICLE_TYPES;

  const vehicleModelOptions = Array.isArray(settings?.vehicleModels) && settings.vehicleModels.length > 0
    ? settings.vehicleModels
    : DEFAULT_VEHICLE_MODELS;

  const handleSaveCustomVehicleOption = async (settingKey, fallbackList, newValue) => {
    const clean = String(newValue || '').trim();
    if (!clean) return;
    const base = Array.isArray(settings?.[settingKey]) && settings[settingKey].length > 0
      ? settings[settingKey]
      : fallbackList;
    if (base.some(v => String(v || '').trim().toLowerCase() === clean.toLowerCase())) return;
    await updateGlobalSettings({
      ...settings,
      [settingKey]: [...base, clean]
    });
    if (onCatalogUpdated) await onCatalogUpdated();
  };

  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [includeArchived, setIncludeArchived] = useState(true);
  const [archivedHits, setArchivedHits] = useState([]);
  const [docTypeFilter, setDocTypeFilter] = useState('ALL'); // 'ALL' | 'ESTIMATE' | 'BILL'
  const [billPageSize, setBillPageSize] = useState(50);
  const [billCurrentPage, setBillCurrentPage] = useState(1);
  const billTableScrollRef = useRef(null);

  useEffect(() => {
    setBillCurrentPage(1);
    if (billTableScrollRef.current) billTableScrollRef.current.scrollTop = 0;
  }, [search, docTypeFilter, includeArchived, billPageSize]);
  const [showNewModal, setShowNewModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showPhotoBillModal, setShowPhotoBillModal] = useState(false);
  const [showVoiceBillModal, setShowVoiceBillModal] = useState(false);
  const [showMoreBillDetails, setShowMoreBillDetails] = useState(false);
  const [includeMasterSearch, setIncludeMasterSearch] = useState(false);
  const [mspError, setMspError] = useState('');
  const [regularImportTarget, setRegularImportTarget] = useState(null);
  const [editingInvoiceNumber, setEditingInvoiceNumber] = useState(null); // null = create new, string = edit existing
  const [activePrintInvoice, setActivePrintInvoice] = useState(null);
  const [draftPreview, setDraftPreview] = useState(null); // { payload, unregisteredItems } — shown over editor BEFORE saving
  const openedFromExternalRef = useRef(false);

  const closeDraftPreview = () => {
    setDraftPreview(null);
    setTimeout(() => {
      formRef.current?.querySelector('[data-bill-save-btn="1"]')?.focus();
    }, 30);
  };

  useEffect(() => {
    if (!draftPreview) return;
    const t = setTimeout(() => {
      document.querySelector('[data-preview-save-btn="1"]')?.focus();
    }, 40);
    return () => clearTimeout(t);
  }, [draftPreview]);

  const closeActivePrintInvoice = () => {
    setActivePrintInvoice(null);
    if (openedFromExternalRef.current) {
      openedFromExternalRef.current = false;
      if (onCloseIncomingBillPreview) onCloseIncomingBillPreview();
    }
  };
  const [invoiceToDelete, setInvoiceToDelete] = useState(null);

  // Estimate / Bill Form State
  const [docType, setDocType] = useState('ESTIMATE'); // 'ESTIMATE' | 'BILL'
  const [manualBillNumber, setManualBillNumber] = useState('');
  const [chalanNumber, setChalanNumber] = useState('');
  const [documentDate, setDocumentDate] = useState(getTodayDmy);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [vehicleType, setVehicleType] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [billDescription, setBillDescription] = useState('');
  const [validityText, setValidityText] = useState('');
  const [paymentMode, setPaymentMode] = useState('UPI'); // CASH, UPI, CARD, CREDIT
  const [paymentStatus, setPaymentStatus] = useState('PAID');
  const [includeBankDetails, setIncludeBankDetails] = useState(true);
  const [notes, setNotes] = useState('');
  const [lineItems, setLineItems] = useState([emptyLineItem()]);
  const [activeSuggestRowIdx, setActiveSuggestRowIdx] = useState(0);
  const [suggestHighlightIdx, setSuggestHighlightIdx] = useState(0);
  const [sideCatalogSearch, setSideCatalogSearch] = useState('');
  const [showProductPanel, setShowProductPanel] = useState(false);
  const [needOneProductMsg, setNeedOneProductMsg] = useState(false);
  const sideListRef = useRef(null);
  const PAYMENT_MODES = ['CASH', 'UPI', 'CARD', 'CREDIT'];

  // Owner-only Catalog MRP / Price Sync Prompt when bill rate differs from catalog rate
  const [catalogSyncPrompt, setCatalogSyncPrompt] = useState(null); // { pendingInvoice, changes: [{ idx, partCode, description, oldRate, newRate, oldMrp, oldNdp, gst, action: 'FIXED_PRICE' | 'SET_NDP' | 'SKIP', customNdp }] }
  const [newPartPrompt, setNewPartPrompt] = useState(null); // { pendingPayload, items: [{ idx, partCode, description, rate, gst }] }
  const [registerProductModal, setRegisterProductModal] = useState(null); // { rowIdx, fromSavePrompt, initialValues }
  const [isSavingBill, setIsSavingBill] = useState(false);
  const [isBillMinimized, setIsBillMinimized] = useState(false);
  const [showBillUnsavedModal, setShowBillUnsavedModal] = useState(false);
  const billBaselineRef = useRef(null);
  const lastBillDraftReqRef = useRef(0);

  const getBillSnapshot = () => JSON.stringify({
    docType,
    manualBillNumber: String(manualBillNumber || '').trim(),
    chalanNumber: String(chalanNumber || '').trim(),
    documentDate: String(documentDate || '').trim(),
    customerName: String(customerName || '').trim(),
    customerPhone: String(customerPhone || '').trim(),
    customerAddress: String(customerAddress || '').trim(),
    vehicleType: String(vehicleType || '').trim(),
    vehicleModel: String(vehicleModel || '').trim(),
    vehicleNumber: String(vehicleNumber || '').trim(),
    billDescription: String(billDescription || '').trim(),
    paymentMode,
    includeBankDetails,
    notes: String(notes || '').trim(),
    items: (lineItems || []).map(it => ({
      p: String(it.partCode || '').trim(),
      d: String(it.description || '').trim(),
      s: String(it.subDescription || '').trim(),
      q: Number(it.qty) || 0,
      r: Number(it.rate) || 0,
      g: String(it.gst || '')
    }))
  });

  const isBillDirty = Boolean(
    showNewModal &&
    billBaselineRef.current !== null &&
    getBillSnapshot() !== billBaselineRef.current
  );

  useEffect(() => {
    if (showNewModal) {
      setIsBillMinimized(false);
      setShowProductPanel(false);
      setNeedOneProductMsg(false);
      // Capture initial snapshot after state settles when opening create/edit modal
      const t = setTimeout(() => {
        billBaselineRef.current = getBillSnapshot();
      }, 40);
      return () => clearTimeout(t);
    }
    billBaselineRef.current = null;
    setIsBillMinimized(false);
    setShowBillUnsavedModal(false);
  }, [showNewModal, editingInvoiceNumber]);

  const requestCloseBill = () => {
    if (isBillDirty) {
      setShowBillUnsavedModal(true);
    } else {
      setShowNewModal(false);
    }
  };

  const handleMinimizeBill = () => {
    setIsBillMinimized(true);
    if (onMinimizeNavigate) onMinimizeNavigate();
  };

  useEffect(() => {
    if (!onDraftStatusChange) return;
    if (!showNewModal) {
      onDraftStatusChange(null);
      return;
    }
    const filledCount = (lineItems || []).filter(it => String(it.partCode || '').trim() || String(it.description || '').trim()).length;
    const prefix = docType === 'ESTIMATE' ? 'Estimate' : 'Bill';
    const who = customerName.trim() || (editingInvoiceNumber || 'Walk-in');
    onDraftStatusChange({
      open: true,
      minimized: isBillMinimized,
      dirty: isBillDirty,
      label: `${prefix} • ${who}${filledCount > 0 ? ` (${filledCount})` : ''}`
    });
  }, [showNewModal, isBillMinimized, isBillDirty, docType, customerName, editingInvoiceNumber, lineItems, onDraftStatusChange]);

  useEffect(() => {
    if (!draftActionReq || !draftActionReq.ts || draftActionReq.ts === lastBillDraftReqRef.current) return;
    lastBillDraftReqRef.current = draftActionReq.ts;
    if (draftActionReq.type === 'restore' && showNewModal) {
      setIsBillMinimized(false);
    } else if (draftActionReq.type === 'close' && showNewModal) {
      setIsBillMinimized(false);
      setTimeout(() => requestCloseBill(), 20);
    }
  }, [draftActionReq]);

  const formRef = useRef(null);
  const suggestWrapRef = useRef(null);
  const chalanInputRef = useRef(null);

  useEffect(() => {
    if (showNewModal) {
      const t = setTimeout(() => {
        if (formRef.current) {
          const firstInput = formRef.current.querySelector('input:not([disabled]):not([type="hidden"])');
          if (firstInput) {
            firstInput.focus();
            if (typeof firstInput.select === 'function') {
              try { firstInput.select(); } catch (_) {}
            }
          }
        }
      }, 60);
      return () => clearTimeout(t);
    }
  }, [showNewModal]);

  useEffect(() => {
    loadInvoices();
  }, []);

  useEffect(() => {
    if (!incomingConvertedBill?.invoice) return;
    loadInvoices();
    openedFromExternalRef.current = true;
    setActivePrintInvoice(incomingConvertedBill.invoice);
    if (onClearIncomingBill) onClearIncomingBill();
  }, [incomingConvertedBill]);

  useEffect(() => {
    if (!incomingPhotoBill?.extracted) return;
    handleLoadPhotoExtractedIntoBill(incomingPhotoBill.extracted);
    if (onClearIncomingPhotoBill) onClearIncomingPhotoBill();
  }, [incomingPhotoBill]);

  useEffect(() => {
    if (!quickCreateNonce) return;
    if (!showNewModal) {
      openCreatorWithType('BILL');
    }
  }, [quickCreateNonce]);

  useEffect(() => {
    const q = search.trim();
    if (!includeArchived || !q) {
      setArchivedHits([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await searchArchivesApi({ q, type: 'INVOICE', includeActive: false, limit: 100 });
        if (!cancelled) setArchivedHits(res.results?.invoices || []);
      } catch (_) {
        if (!cancelled) setArchivedHits([]);
      }
    }, 180);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [search, includeArchived]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (suggestWrapRef.current && !suggestWrapRef.current.contains(e.target)) {
        setActiveSuggestRowIdx(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const loadInvoices = async () => {
    setLoading(true);
    try {
      const res = await fetchInvoicesApi();
      if (res && res.success) {
        setInvoices(res.invoices || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const hasBankConfigured = Boolean(
    branchDetails?.bankName || branchDetails?.bankAccountNumber || branchDetails?.bankIfsc || branchDetails?.bankUpiId
  );

  const productsArr = useMemo(() => Object.values(allProducts || {}), [allProducts]);
  const regularProductsArr = useMemo(
    () => productsArr.filter(p => Boolean(p?.isRegularlySold)),
    [productsArr]
  );

  const getSuggestedDocNumber = (type) => {
    const year = new Date().getFullYear();
    const prefix = type === 'ESTIMATE' ? `EST-${year}-` : `INV-${year}-`;
    let maxSeq = 0;
    for (const inv of invoices || []) {
      const numStr = String(inv?.invoiceNumber || '');
      if (numStr.startsWith(prefix)) {
        const tail = Number(numStr.slice(prefix.length));
        if (!Number.isNaN(tail) && tail > maxSeq) maxSeq = tail;
      }
    }
    return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
  };

  const resetForm = () => {
    setEditingInvoiceNumber(null);
    setDocType('ESTIMATE');
    setManualBillNumber('');
    setChalanNumber('');
    setDocumentDate(getTodayDmy());
    setCustomerName('');
    setCustomerPhone('');
    setCustomerAddress('');
    setVehicleType('');
    setVehicleModel('');
    setVehicleNumber('');
    setBillDescription('');
    setValidityText('');
    setPaymentMode('UPI');
    setPaymentStatus('PAID');
    setIncludeBankDetails(true);
    setNotes('');
    setLineItems([emptyLineItem()]);
    setActiveSuggestRowIdx(0);
    setSuggestHighlightIdx(0);
    setSideCatalogSearch('');
    setIncludeMasterSearch(false);
    setShowMoreBillDetails(false);
    setMspError('');
    setDraftPreview(null);
  };

  const openCreatorWithType = (type) => {
    resetForm();
    setDocType(type);
    setManualBillNumber(getSuggestedDocNumber(type));
    setPaymentStatus(type === 'ESTIMATE' ? 'ESTIMATE' : 'PAID');
    setShowNewModal(true);
  };

  const openEditInvoice = (inv) => {
    const isEst = inv?.docType === 'ESTIMATE' || String(inv?.invoiceNumber || '').startsWith('EST-');
    setEditingInvoiceNumber(inv.invoiceNumber);
    setManualBillNumber(inv.invoiceNumber || '');
    setChalanNumber(inv.chalanNumber || '');
    setDocType(isEst ? 'ESTIMATE' : 'BILL');
    setDocumentDate(inv.documentDate || getTodayDmy());
    setCustomerName(inv.customerName || '');
    setCustomerPhone(inv.customerPhone || '');
    setCustomerAddress(inv.customerAddress || '');
    setVehicleType(inv.vehicleType || '');
    setVehicleModel(inv.vehicleModel || '');
    setVehicleNumber(inv.vehicleNumber || '');
    setBillDescription(inv.billDescription || '');
    setValidityText(inv.validityText || '');
    setPaymentMode(inv.paymentMode || 'UPI');
    setPaymentStatus(inv.paymentStatus || (isEst ? 'ESTIMATE' : 'PAID'));
    setIncludeBankDetails(inv.includeBankDetails !== false);
    setNotes(inv.notes || '');

    const mappedItems = Array.isArray(inv.items) && inv.items.length > 0
      ? inv.items.map(it => {
          const catProd = it.partCode ? findCatalogProduct(it.partCode) : null;
          const isMasterOnly = Boolean(it.isMasterOnly || (catProd && !catProd.isRegularlySold));
          const msp = Number(it.msp || catProd?.msp || catProd?.tip || 0);
          return {
            partCode: it.partCode || '',
            description: it.description || '',
            subDescription: it.subDescription || '',
            qty: Number(it.qty) || 1,
            rate: Number(it.rate) || 0,
            gst: it.gst || '18%',
            total: Number(it.total ?? ((Number(it.qty) || 1) * (Number(it.rate) || 0))),
            isMasterOnly,
            msp,
            catalogOriginalRate: catProd && catProd.isRegularlySold ? (catProd.finalPriceWithTax || catProd.mrp || 0) : null,
            catalogMrp: catProd ? (catProd.mrp || 0) : null,
            catalogNdp: catProd ? (catProd.ndp || 0) : null,
            catalogBrand: catProd?.brand || ''
          };
        })
      : [emptyLineItem()];

    setLineItems(mappedItems);
    setActiveSuggestRowIdx(0);
    setSuggestHighlightIdx(0);
    setSideCatalogSearch('');
    setIncludeMasterSearch(false);
    setMspError('');
    setShowMoreBillDetails(Boolean(inv?.chalanNumber || inv?.customerAddress || inv?.vehicleType || inv?.vehicleModel || inv?.vehicleNumber || inv?.billDescription));
    setShowNewModal(true);
  };

  const handleLoadPhotoExtractedIntoBill = (extracted) => {
    const nextType = extracted?.docType === 'ESTIMATE' ? 'ESTIMATE' : 'BILL';
    resetForm();
    setDocType(nextType);
    setManualBillNumber(getSuggestedDocNumber(nextType));
    setPaymentStatus(nextType === 'ESTIMATE' ? 'ESTIMATE' : 'PAID');
    setCustomerName(extracted?.customerName || '');
    setCustomerPhone(extracted?.customerPhone || '');
    setCustomerAddress(extracted?.customerAddress || '');
    setVehicleModel(extracted?.vehicleModel || '');
    setVehicleNumber(extracted?.vehicleNumber || '');
    const slipNote = extracted?.billNumber ? `Ref Slip #${extracted.billNumber}` : '';
    const baseNote = extracted?.notes || 'Scanned from photo via Gemini 3.5 Flash-Lite';
    setNotes(slipNote && !baseNote.includes(extracted.billNumber) ? `${slipNote} • ${baseNote}` : baseNote);

    const rows = Array.isArray(extracted?.items) && extracted.items.length > 0
      ? extracted.items.map((it) => {
          const qty = Number(it.qty) > 0 ? Number(it.qty) : 1;
          const rateRaw = it.rate === '' || it.rate === null || it.rate === undefined ? '' : Number(it.rate);
          const total = rateRaw === '' || Number.isNaN(rateRaw) ? 0 : Number((qty * rateRaw).toFixed(2));
          return {
            partCode: it.partCode || '',
            description: it.description || it.partCode || '',
            subDescription: it.subDescription || '',
            qty,
            rate: rateRaw,
            gst: it.gst || '18%',
            total,
            isMasterOnly: Boolean(it.isMasterOnly),
            msp: Number(it.msp || 0),
            catalogOriginalRate: !it.isMasterOnly && it.catalogRate ? Number(it.catalogRate) : null
          };
        })
      : [emptyLineItem()];

    setLineItems(rows);
    setMspError('');
    setShowMoreBillDetails(Boolean(extracted?.customerAddress || extracted?.vehicleModel || extracted?.vehicleNumber || extracted?.billNumber));
    setShowNewModal(true);
  };

  const calculateLineTotal = (item) => {
    const qty = Number(item.qty) || 1;
    const rate = Number(item.rate) || 0;
    return Number((qty * rate).toFixed(2));
  };

  const handleLineItemChange = (idx, field, value) => {
    setLineItems(prev => {
      const updated = [...prev];
      const cur = { ...updated[idx] };
      const gstPct = parseFloat(String(field === 'gst' ? value : (cur.gst || '0')).replace('%', '')) || 0;
      const gstFactor = 1 + gstPct / 100;

      if (field === 'total') {
        // User enters GST-inclusive line Total directly -> reverse-calculate unit rate (incl. GST)
        const qty = Math.max(1, Number(cur.qty) || 1);
        const totalNum = value === '' ? NaN : Number(value);
        cur.total = value === '' ? '' : (Number.isNaN(totalNum) ? 0 : totalNum);
        cur.rate = value === '' || Number.isNaN(totalNum) ? '' : Number((totalNum / qty).toFixed(2));
        updated[idx] = cur;
        return updated;
      }

      if (field === 'baseRate') {
        // User edits Ex-GST unit rate -> forward-calculate GST-inclusive unit rate & line Total
        const qty = Math.max(1, Number(cur.qty) || 1);
        const baseNum = value === '' ? NaN : Number(value);
        if (value === '' || Number.isNaN(baseNum)) {
          cur.rate = '';
          cur.total = 0;
        } else {
          const inclRate = Number((baseNum * gstFactor).toFixed(2));
          cur.rate = inclRate;
          cur.total = Number((qty * inclRate).toFixed(2));
        }
        updated[idx] = cur;
        return updated;
      }

      cur[field] = value;
      if (field === 'qty' || field === 'rate') {
        cur.total = calculateLineTotal(cur);
      }
      updated[idx] = cur;
      return updated;
    });
  };

  const handleSelectCatalogForRow = (idx, prod) => {
    const isMasterOnly = !Boolean(prod.isRegularlySold);
    const effectiveMsp = Number(prod.msp ?? prod.tip ?? prod.ndp ?? 0);
    const rate = isMasterOnly ? '' : Number(prod.finalPriceWithTax || prod.mrp || 0);
    const brandRule = resolveBrandRule(settings, prod.brand || 'MG India');
    const effMode = normalizePricingMode(prod.pricingOverride?.mode || brandRule?.mode || settings?.calculationMode || 'TIP_MARKUP');
    const effPct = prod.pricingOverride ? Number(prod.pricingOverride.value || 0) : (brandRule ? Number(brandRule.profitPercent || 0) : Number(settings?.defaultProfitPercent ?? 15));

    setMspError('');

    const targetCode = String(prod.partCode || '').trim().toUpperCase();
    const curRow = lineItems[idx];
    const curHasSerialNote = Boolean(String(curRow?.subDescription || '').trim());

    // Look for another row (or the same row if already filled with this exact SKU) without a separate serial/note
    let mergeIdx = -1;
    if (!curHasSerialNote && targetCode) {
      mergeIdx = lineItems.findIndex((it, i) => {
        if (i === idx) return false;
        return (
          String(it?.partCode || '').trim().toUpperCase() === targetCode &&
          !String(it?.subDescription || '').trim()
        );
      });
      if (
        mergeIdx === -1 &&
        curRow &&
        String(curRow.partCode || '').trim().toUpperCase() === targetCode
      ) {
        mergeIdx = idx;
      }
    }

    if (mergeIdx !== -1) {
      const mergedRowIsDifferent = mergeIdx !== idx;
      const addQty = mergedRowIsDifferent ? (Number(curRow?.qty) > 0 ? Number(curRow.qty) : 1) : 1;
      const nextActiveIdx = mergedRowIsDifferent && idx < mergeIdx ? mergeIdx - 1 : mergeIdx;

      setLineItems(prev => {
        const updated = [...prev];
        const target = updated[mergeIdx];
        if (!target) return prev;
        const nextQty = (Number(target.qty) || 0) + addQty;
        const targetRate = target.rate === '' || target.rate === null || target.rate === undefined ? 0 : Number(target.rate) || 0;
        updated[mergeIdx] = {
          ...target,
          qty: nextQty,
          total: isMasterOnly && target.rate === '' ? 0 : Number((nextQty * targetRate).toFixed(2))
        };
        if (mergedRowIsDifferent && updated.length > 1) {
          updated.splice(idx, 1);
        }
        return updated;
      });
      setActiveSuggestRowIdx(nextActiveIdx);
      setSideCatalogSearch('');
      setSuggestHighlightIdx(-1);
      setShowProductPanel(false);
      setNeedOneProductMsg(false);
      setTimeout(() => {
        const el = formRef.current?.querySelector(`[data-row-qty="${nextActiveIdx}"]`);
        if (el) {
          el.focus();
          if (typeof el.select === 'function') {
            try { el.select(); } catch (_) {}
          }
        }
      }, 30);
      return;
    }

    setLineItems(prev => {
      const updated = [...prev];
      const existingSub = updated[idx]?.subDescription || '';
      const existingQty = Number(updated[idx]?.qty) || 1;
      updated[idx] = {
        partCode: prod.partCode,
        description: prod.description || prod.partCode,
        subDescription: existingSub,
        qty: existingQty,
        rate,
        gst: prod.gst || '18%',
        total: isMasterOnly ? 0 : Number((existingQty * rate).toFixed(2)),
        isMasterOnly,
        msp: effectiveMsp,
        catalogOriginalRate: isMasterOnly ? null : rate,
        catalogMrp: Number(prod.mrp || 0),
        catalogNdp: Number(prod.ndp || 0),
        catalogBrand: prod.brand || 'MG India',
        catalogMode: effMode,
        catalogProfitPct: effPct
      };
      return updated;
    });
    setSideCatalogSearch('');
    setSuggestHighlightIdx(-1);
    setShowProductPanel(false);
    setNeedOneProductMsg(false);
    setTimeout(() => {
      const selector = isMasterOnly ? `[data-row-total="${idx}"]` : `[data-row-note="${idx}"]`;
      const el = formRef.current?.querySelector(selector);
      if (el) {
        el.focus();
        if (typeof el.select === 'function') {
          try { el.select(); } catch (_) {}
        }
      }
    }, 30);
  };

  const getRowCatalogMatches = (queryStr, limit = 60) => {
    const q = String(queryStr || '').trim().toLowerCase();
    const pool = includeMasterSearch ? productsArr : regularProductsArr;
    if (!q) return pool.slice(0, limit);
    const tokens = q.split(/\s+/).filter(Boolean);
    const matches = pool
      .filter(p => {
        const hay = `${p.partCode || ''} ${p.description || ''} ${p.brand || ''} ${(p.previousPartCodes || []).join(' ')}`.toLowerCase();
        return tokens.every(t => hay.includes(t));
      })
      .slice(0, limit);

    // If Regular-only search didn't find anything, check exact Part Code / Old SKU in Master Catalog
    if (!includeMasterSearch) {
      const exactMaster = findCatalogProduct(queryStr);
      if (exactMaster && !exactMaster.isRegularlySold && !matches.some(m => m.partCode === exactMaster.partCode)) {
        matches.push(exactMaster);
      }
    }
    return matches;
  };

  const handleAddLine = (focusNewRow = false) => {
    const nextIdx = lineItems.length;
    setLineItems(prev => [...prev, emptyLineItem()]);
    setActiveSuggestRowIdx(nextIdx);
    setSideCatalogSearch('');
    setSuggestHighlightIdx(0);
    if (focusNewRow) {
      setTimeout(() => {
        const el = formRef.current?.querySelector(`[data-part-search="${nextIdx}"]`);
        if (el) el.focus();
      }, 30);
    }
  };

  const handleRemoveLine = (idx) => {
    if (lineItems.length === 1) return;
    setLineItems(prev => prev.filter((_, i) => i !== idx));
  };

  const computeInvoiceTotals = (itemsArr) => {
    const gTotal = itemsArr.reduce((acc, it) => acc + (Number(it.total) || 0), 0);
    const sub = Number(
      itemsArr.reduce((acc, it) => {
        const ratePct = parseFloat(String(it.gst || '0').replace('%', '')) || 0;
        const lineTotal = Number(it.total) || 0;
        const base = ratePct > 0 ? lineTotal / (1 + ratePct / 100) : lineTotal;
        return acc + base;
      }, 0).toFixed(2)
    );
    return {
      subtotal: sub,
      totalTax: Number((gTotal - sub).toFixed(2)),
      grandTotal: Number(gTotal.toFixed(2))
    };
  };

  const { subtotal, totalTax, grandTotal } = computeInvoiceTotals(lineItems);

  const findCatalogProduct = (rawCode) => {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) return null;
    if (allProducts?.[code]) return allProducts[code];
    return productsArr.find(p =>
      String(p?.partCode || '').trim().toUpperCase() === code ||
      (p.previousPartCodes || []).some(old => String(old || '').trim().toUpperCase() === code)
    ) || null;
  };

  const allUniqueBrands = Array.from(new Set([
    'MG India', 'Bajaj', 'Bosch', 'Mahindra', 'Exide', 'Amaron',
    ...(settings?.customBrands || []),
    ...productsArr.map(p => p.brand).filter(Boolean)
  ])).sort();

  const openRegisterProductForRow = (rowIdx, fromSavePrompt = false) => {
    const row = lineItems[rowIdx];
    if (!row) return;
    setRegisterProductModal({
      rowIdx,
      fromSavePrompt,
      initialValues: {
        partCode: String(row.partCode || '').trim().toUpperCase(),
        description: String(row.description || '').trim(),
        mrp: Number(row.rate) > 0 ? Number(row.rate) : '',
        gst: row.gst || '18%'
      }
    });
  };

  const persistInvoicePayload = async (payload) => {
    setIsSavingBill(true);
    try {
      const res = editingInvoiceNumber
        ? await updateInvoiceApi(editingInvoiceNumber, payload)
        : await createInvoiceApi(payload);

      if (res && res.success) {
        setDraftPreview(null);
        setShowNewModal(false);
        resetForm();
        await loadInvoices();
        setActivePrintInvoice(res.invoice);
      }
    } catch (err) {
      alert(`Error saving ${docType.toLowerCase()}: ` + err.message);
    } finally {
      setIsSavingBill(false);
    }
  };

  const proceedAfterNewPartCheck = async (targetPayload, targetLines = lineItems) => {
    if (isOwner) {
      const modifiedCatalogItems = [];
      targetLines.forEach((it, idx) => {
        if (!it.partCode) return;
        const catProd = findCatalogProduct(it.partCode);
        if (!catProd || !catProd.isRegularlySold) return;
        const baseCatalogRate = Number(catProd.finalPriceWithTax || catProd.mrp || 0);
        const newRate = Number(it.rate) || 0;
        if (Math.abs(newRate - baseCatalogRate) > 0.01 && newRate > 0) {
          const brandRule = resolveBrandRule(settings, catProd.brand || 'MG India');
          const effMode = normalizePricingMode(catProd.pricingOverride?.mode || brandRule?.mode || settings?.calculationMode || 'TIP_MARKUP');
          const effPct = catProd.pricingOverride ? Number(catProd.pricingOverride.value || 0) : (brandRule ? Number(brandRule.profitPercent || 0) : Number(settings?.defaultProfitPercent ?? 15));
          const suggestedNdp = estimateReverseNdp(newRate, catProd.gst || it.gst, effMode, effPct);

          modifiedCatalogItems.push({
            idx,
            partCode: catProd.partCode,
            description: catProd.description || it.description,
            oldRate: baseCatalogRate,
            newRate,
            oldMrp: Number(catProd.mrp || 0),
            oldNdp: Number(catProd.ndp || 0),
            gst: it.gst || catProd.gst || '18%',
            action: 'FIXED_PRICE',
            customNdp: suggestedNdp
          });
        }
      });

      if (modifiedCatalogItems.length > 0) {
        setCatalogSyncPrompt({ pendingPayload: targetPayload, changes: modifiedCatalogItems });
        return;
      }
    }

    await persistInvoicePayload(targetPayload);
  };

  const handleSubmitBillForm = async (e) => {
    e.preventDefault();
    setMspError('');

    // Strictly block saving if any item has qty <= 0, rate < 0, or Rate below its MSP (Cost + GST)
    for (let idx = 0; idx < lineItems.length; idx++) {
      const it = lineItems[idx];
      const hasContent = (it.partCode && it.partCode.trim()) || (it.description && it.description.trim());
      if (!hasContent) continue;
      const qtyNum = Number(it.qty);
      if (Number.isNaN(qtyNum) || qtyNum <= 0) {
        const label = (it.partCode || it.description || `Row ${idx + 1}`).trim();
        setMspError(`Blocked: Quantity for "${label}" must be greater than 0.`);
        return;
      }
      const catProd = findCatalogProduct(it.partCode);
      const effectiveMsp = Number(it.msp || catProd?.msp || catProd?.tip || 0);
      const rateNum = it.rate === '' || it.rate === null || it.rate === undefined ? NaN : Number(it.rate);
      if (!Number.isNaN(rateNum) && rateNum < 0) {
        const label = (it.partCode || it.description || `Row ${idx + 1}`).trim();
        setMspError(`Blocked: Rate for "${label}" cannot be negative.`);
        return;
      }
      if (effectiveMsp > 0 && (Number.isNaN(rateNum) || rateNum < effectiveMsp)) {
        const label = (it.partCode || it.description || `Row ${idx + 1}`).trim();
        setMspError(`Blocked: Rate for "${label}" (${Number.isNaN(rateNum) ? 'Empty' : `₹${formatExactCurrency(rateNum)}`}) is below Minimum Selling Price (MSP = Cost + GST: ₹${formatExactCurrency(effectiveMsp)}). Enter at least ₹${formatExactCurrency(effectiveMsp)} to continue.`);
        const totalEl = formRef.current?.querySelector(`[data-row-total="${idx}"]`);
        if (totalEl) totalEl.focus();
        return;
      }
    }

    const cleanedItems = lineItems
      .filter(it => (it.partCode && it.partCode.trim()) || (it.description && it.description.trim()))
      .map(it => {
        const catProd = findCatalogProduct(it.partCode);
        const isMasterOnly = Boolean(it.isMasterOnly || (catProd && !catProd.isRegularlySold));
        const msp = Number(it.msp || catProd?.msp || catProd?.tip || 0);
        return {
          partCode: (it.partCode || '').trim(),
          description: (it.description || it.partCode || '').trim(),
          subDescription: (it.subDescription || '').trim(),
          qty: Number(it.qty) || 1,
          rate: Number(it.rate) || 0,
          gst: it.gst || '18%',
          total: Number(it.total) || 0,
          isMasterOnly,
          msp
        };
      });

    if (cleanedItems.length === 0) {
      alert('Please add at least one item');
      return;
    }

    const payload = {
      invoiceNumber: manualBillNumber.trim() || undefined,
      chalanNumber: chalanNumber.trim(),
      docType,
      documentDate: documentDate.trim() || getTodayDmy(),
      customerName: customerName.trim() || 'Cash Customer',
      customerPhone,
      customerAddress,
      vehicleType,
      vehicleModel,
      vehicleNumber,
      billDescription,
      validityText: docType === 'ESTIMATE' ? validityText : '',
      paymentMode,
      paymentStatus: docType === 'ESTIMATE' ? 'ESTIMATE' : paymentStatus,
      includeBankDetails,
      notes,
      items: cleanedItems,
      subtotal,
      totalTax,
      grandTotal: Number(grandTotal.toFixed(2))
    };

    // Detect any entered Part Number(s) that are NOT yet registered in the Product Catalog
    const unregisteredItems = [];
    lineItems.forEach((it, idx) => {
      const code = String(it.partCode || '').trim();
      if (code.length >= 2 && !findCatalogProduct(code)) {
        unregisteredItems.push({
          idx,
          partCode: code.toUpperCase(),
          description: String(it.description || '').trim(),
          rate: Number(it.rate) || 0,
          gst: it.gst || '18%'
        });
      }
    });

    // Always open Draft Preview directly over the editable bill BEFORE saving to DB
    setShowProductPanel(false);
    setDraftPreview({ payload, unregisteredItems });
  };

  const handleConfirmDraftSave = async () => {
    if (!draftPreview || isSavingBill) return;
    const { payload, unregisteredItems } = draftPreview;
    if (unregisteredItems.length > 0) {
      setNewPartPrompt({ pendingPayload: payload, items: unregisteredItems });
      return;
    }
    await proceedAfterNewPartCheck(payload, lineItems);
  };

  const handleSkipNewPartsAndSave = async () => {
    if (!newPartPrompt) return;
    const { pendingPayload } = newPartPrompt;
    setNewPartPrompt(null);
    await proceedAfterNewPartCheck(pendingPayload, lineItems);
  };

  const handleBillProductAdded = async (productData) => {
    const res = await addProductManualApi(productData);
    const savedProd = res?.item || {
      ...productData,
      finalPriceWithTax: Number(productData.mrp) || 0
    };
    const rowIdx = registerProductModal?.rowIdx;
    const fromSavePrompt = Boolean(registerProductModal?.fromSavePrompt);
    const nextRate = Number(savedProd.finalPriceWithTax || savedProd.mrp || 0);

    let updatedLinesSnapshot = lineItems;
    if (rowIdx !== undefined && rowIdx !== null && lineItems[rowIdx]) {
      updatedLinesSnapshot = lineItems.map((it, idx) => {
        if (idx !== rowIdx) return it;
        const qty = Number(it.qty) || 1;
        const finalRate = nextRate > 0 ? nextRate : (Number(it.rate) || 0);
        return {
          ...it,
          partCode: savedProd.partCode,
          description: savedProd.description || it.description,
          rate: finalRate,
          gst: savedProd.gst || it.gst,
          total: Number((qty * finalRate).toFixed(2)),
          catalogOriginalRate: finalRate,
          catalogMrp: Number(savedProd.mrp || 0),
          catalogNdp: Number(savedProd.ndp || 0),
          catalogBrand: savedProd.brand || ''
        };
      });
      setLineItems(updatedLinesSnapshot);
    }

    if (onCatalogUpdated) {
      await onCatalogUpdated();
    }

    if (fromSavePrompt && newPartPrompt) {
      const remaining = newPartPrompt.items.filter(x => x.idx !== rowIdx);
      const rebuiltItems = updatedLinesSnapshot
        .filter(it => (it.partCode && it.partCode.trim()) || (it.description && it.description.trim()))
        .map(it => {
          const catProd = findCatalogProduct(it.partCode);
          return {
            partCode: (it.partCode || '').trim(),
            description: (it.description || it.partCode || '').trim(),
            subDescription: (it.subDescription || '').trim(),
            qty: Number(it.qty) || 1,
            rate: Number(it.rate) || 0,
            gst: it.gst || '18%',
            total: Number(it.total) || 0,
            isMasterOnly: catProd ? !catProd.isRegularlySold : Boolean(it.isMasterOnly),
            msp: Number(catProd?.msp ?? catProd?.tip ?? it.msp ?? 0)
          };
        });
      const nextPayload = {
        ...newPartPrompt.pendingPayload,
        items: rebuiltItems,
        ...computeInvoiceTotals(rebuiltItems)
      };

      if (remaining.length > 0) {
        setNewPartPrompt({ pendingPayload: nextPayload, items: remaining });
      } else {
        setNewPartPrompt(null);
        await proceedAfterNewPartCheck(nextPayload, updatedLinesSnapshot);
      }
    }
  };

  const handleConfirmCatalogSyncAndSaveBill = async () => {
    if (!catalogSyncPrompt) return;
    const { pendingPayload, changes } = catalogSyncPrompt;
    setIsSavingBill(true);
    try {
      let updatedCatalogAny = false;
      for (const chg of changes) {
        if (chg.action === 'FIXED_PRICE') {
          await updateItemDetailsApi(chg.partCode, {
            mrp: Number(chg.newRate),
            pricingOverride: { mode: 'FIXED_PRICE', value: Number(chg.newRate) }
          });
          updatedCatalogAny = true;
        } else if (chg.action === 'SET_NDP') {
          await updateItemDetailsApi(chg.partCode, {
            mrp: Number(chg.newRate),
            ndp: Number(chg.customNdp) || 0,
            pricingOverride: null
          });
          updatedCatalogAny = true;
        }
      }
      if (updatedCatalogAny && onCatalogUpdated) {
        await onCatalogUpdated();
      }
      setCatalogSyncPrompt(null);
      await persistInvoicePayload(pendingPayload);
    } catch (err) {
      alert('Error updating catalog prices: ' + err.message);
      setIsSavingBill(false);
    }
  };

  // Tally-style keyboard navigation:
  // - Enter advances cleanly through Customer Name -> Phone -> Address -> Item -> Qty -> Rate -> GST -> Next Row
  // - Backspace on an empty input/textarea steps back to the previous editable field
  // - Ctrl+Enter saves immediately from anywhere inside the bill voucher
  const handleBillFormKeyDown = (e) => {
    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      handleSubmitBillForm(e);
      return;
    }

    const tag = e.target?.tagName;
    const type = String(e.target?.type || '').toLowerCase();

    // Tally Backspace:
    // 1. On an empty Part # input of row > 0 (when row has no part/description/note), delete that row & jump to previous row's Part #
    // 2. On any other empty input/textarea (or GST <select>), step back to the previous editable field
    if (
      e.key === 'Backspace' &&
      !e.defaultPrevented &&
      !e.ctrlKey && !e.metaKey && !e.altKey
    ) {
      const partSearchAttr = e.target?.dataset?.partSearch;
      if (partSearchAttr !== undefined && String(e.target.value || '') === '') {
        const rowIdx = Number(partSearchAttr);
        const curRow = lineItems[rowIdx];
        const isRowEmpty = curRow &&
          !String(curRow.partCode || '').trim() &&
          !String(curRow.description || '').trim() &&
          !String(curRow.subDescription || '').trim();
        if (rowIdx > 0 && lineItems.length > 1 && isRowEmpty) {
          e.preventDefault();
          e.stopPropagation();
          const prevIdx = rowIdx - 1;
          setLineItems(prev => prev.filter((_, i) => i !== rowIdx));
          setActiveSuggestRowIdx(prevIdx);
          setSideCatalogSearch('');
          setSuggestHighlightIdx(0);
          setShowProductPanel(false);
          setNeedOneProductMsg(false);
          setTimeout(() => {
            const prevEl = formRef.current?.querySelector(`[data-part-search="${prevIdx}"]`);
            if (prevEl) {
              prevEl.focus();
              try {
                const len = prevEl.value.length;
                prevEl.setSelectionRange(len, len);
              } catch (_) {}
            }
          }, 20);
          return;
        }
      }

      const isEmptyTextField =
        (tag === 'INPUT' || tag === 'TEXTAREA') &&
        !['checkbox', 'radio', 'button', 'submit', 'file'].includes(type) &&
        String(e.target.value || '') === '';
      const isNonTextControl = tag === 'SELECT' || tag === 'BUTTON' || type === 'checkbox' || type === 'radio';

      if (isEmptyTextField || isNonTextControl) {
        const moved = retreatFormFocus(e.target, formRef.current);
        if (moved) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
      }
    }

    if (e.key !== 'Enter' || e.defaultPrevented || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    if (type === 'submit' || tag === 'BUTTON') return;

    // On the last row's Total (Incl. GST) field, Enter adds a fresh item row (if current row has content)
    const rowTotalIdx = e.target?.dataset?.rowTotal;
    if (rowTotalIdx !== undefined && Number(rowTotalIdx) === lineItems.length - 1) {
      const curRow = lineItems[Number(rowTotalIdx)];
      if (curRow && (String(curRow.partCode || '').trim() || String(curRow.description || '').trim())) {
        e.preventDefault();
        e.stopPropagation();
        handleAddLine(true);
        return;
      }
    }

    if (advanceFormFocus(e.target, formRef.current)) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const handleConvertEstimateToBill = async (estimateNumber) => {
    try {
      const res = await convertEstimateToBillApi(estimateNumber);
      if (res && res.success) {
        await loadInvoices();
        setActivePrintInvoice(res.invoice);
      }
    } catch (err) {
      alert('Error converting estimate to bill: ' + err.message);
    }
  };

  const executeDeleteInvoice = async () => {
    if (!invoiceToDelete) return;
    try {
      await deleteInvoiceApi(invoiceToDelete);
      setInvoiceToDelete(null);
      await loadInvoices();
    } catch (err) {
      alert('Error: ' + err.message);
    }
  };

  const isDocEstimate = (doc) =>
    doc?.docType === 'ESTIMATE' || String(doc?.invoiceNumber || '').startsWith('EST-');

  const isInvMasterTracked = (inv) =>
    Boolean(inv?.hasMasterOnlyItems || (inv?.items || []).some(it => Boolean(it?.isMasterOnly)));

  const filteredInvoices = invoices.filter(inv => {
    if (docTypeFilter === 'ESTIMATE' && !isDocEstimate(inv)) return false;
    if (docTypeFilter === 'BILL' && isDocEstimate(inv)) return false;
    if (docTypeFilter === 'MASTER_ITEMS' && !isInvMasterTracked(inv)) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const itemsText = (inv.items || [])
      .map(it => `${it.partCode || ''} ${it.description || ''} ${it.subDescription || it.subNote || it.note || ''}`)
      .join(' ');
    const hay = [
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
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    const tokens = q.split(/\s+/).filter(Boolean);
    return tokens.every(t => hay.includes(t));
  });

  const activeNumbers = new Set(filteredInvoices.map(i => i.invoiceNumber));
  const filteredArchivedInvoices = archivedHits.filter(inv => {
    if (activeNumbers.has(inv.invoiceNumber)) return false;
    if (docTypeFilter === 'ESTIMATE' && !isDocEstimate(inv)) return false;
    if (docTypeFilter === 'BILL' && isDocEstimate(inv)) return false;
    if (docTypeFilter === 'MASTER_ITEMS' && !isInvMasterTracked(inv)) return false;
    return true;
  });
  const displayedInvoices = [...filteredInvoices, ...filteredArchivedInvoices];

  const estimateCount = invoices.filter(isDocEstimate).length;
  const billCount = invoices.length - estimateCount;
  const masterTrackedCount = invoices.filter(isInvMasterTracked).length;

  const renderInvoiceSheet = (inv, isEst, showBank) => (
    <>
      {/* Bill-Style Header with Clear ESTIMATE vs TAX INVOICE Heading */}
      <div className="border-b-2 border-zinc-900 print:border-black pb-3 flex justify-between items-start">
        <div>
          <h1 className="text-xl print:text-2xl font-black text-zinc-900 print:text-black uppercase">
            {branchDetails?.storeName || 'SHRISAIMOTOR'}
          </h1>
          <p className="font-semibold text-zinc-700 print:text-black">
            {branchDetails?.branchName || 'Main Auto Spares Branch'}
          </p>
          {branchDetails?.address && <p className="text-zinc-600 print:text-black print:font-medium">{branchDetails.address}</p>}
          {branchDetails?.phone && <p className="text-zinc-600 print:text-black print:font-medium">Ph: {branchDetails.phone}</p>}
          {branchDetails?.gstin && <p className="font-mono text-zinc-700 print:text-black font-bold">GSTIN: {branchDetails.gstin}</p>}
        </div>
        <div className="text-right">
          <div className="text-[11px] font-extrabold tracking-widest uppercase text-zinc-500 print:text-black">
            {isEst ? 'Estimate' : 'Tax Invoice'}
          </div>
          <div className="text-base print:text-lg font-black font-mono text-zinc-900 print:text-black mt-0.5">
            {inv.invoiceNumber || editingInvoiceNumber || (isEst ? 'NEW ESTIMATE' : 'NEW BILL')}
          </div>
          <div className="text-zinc-600 print:text-black print:font-bold font-mono mt-0.5">
            Date: {inv.documentDate || new Date(inv.createdAt || Date.now()).toLocaleDateString('en-IN')}
          </div>
          {isEst && inv.validityText && (
            <div className="text-zinc-500 print:text-black font-mono text-[11px] mt-0.5">{inv.validityText}</div>
          )}
          <span className="inline-block mt-1 px-2 py-0.5 rounded border border-zinc-200 print:border-black text-[11px] font-bold uppercase text-zinc-600 print:text-black">
            {inv.paymentMode}{!isEst && inv.paymentStatus ? ` • ${inv.paymentStatus}` : ''}
          </span>
        </div>
      </div>

      {/* Customer Box with Name, Address, Phone & Vehicle Info */}
      <div className="bg-zinc-50 print:bg-white border border-zinc-300 print:border-black rounded-xl p-3 flex justify-between gap-4">
        <div className="space-y-0.5">
          <span className="text-[11px] text-zinc-500 print:text-black uppercase font-bold block">
            {isEst ? 'Estimate For:' : 'Billed To:'}
          </span>
          <div className="font-bold text-zinc-900 print:text-black text-sm">{inv.customerName}</div>
          {inv.customerAddress && (
            <div className="text-zinc-700 print:text-black print:font-medium">{inv.customerAddress}</div>
          )}
          {inv.customerPhone && (
            <div className="text-zinc-600 print:text-black print:font-semibold font-mono">Ph: {inv.customerPhone}</div>
          )}
          {inv.billDescription && (
            <div className="text-zinc-800 print:text-black font-semibold pt-1">Ref / Details: {inv.billDescription}</div>
          )}
        </div>
        {(inv.vehicleNumber || inv.vehicleType || inv.vehicleModel) && (
          <div className="text-right shrink-0 space-y-0.5">
            <span className="text-[11px] text-zinc-500 print:text-black uppercase font-bold block">Vehicle Details:</span>
            {(inv.vehicleType || inv.vehicleModel) && (
              <div className="font-semibold text-zinc-800 print:text-black">
                {[inv.vehicleType, inv.vehicleModel].filter(Boolean).join(' • ')}
              </div>
            )}
            {inv.vehicleNumber && (
              <div className="font-mono font-bold text-zinc-900 print:text-black">{inv.vehicleNumber}</div>
            )}
          </div>
        )}
      </div>

      {/* Items Table */}
      <table className="w-full text-left border-collapse border border-zinc-300 print:border-black">
        <thead>
          <tr className="bg-zinc-100 print:bg-white border-b border-zinc-300 print:border-black font-bold text-zinc-700 print:text-black uppercase text-[11px] print:text-[11px]">
            <th className="py-2 px-2.5 border-r border-zinc-200 print:border-black w-8 text-center">#</th>
            <th className="py-2 px-2.5 border-r border-zinc-200 print:border-black">Part Code / Description</th>
            <th className="py-2 px-2.5 border-r border-zinc-200 print:border-black text-center w-12">Qty</th>
            <th className="py-2 px-2.5 border-r border-zinc-200 print:border-black text-right w-24">Rate (₹)</th>
            <th className="py-2 px-2.5 border-r border-zinc-200 print:border-black text-center w-14">GST</th>
            <th className="py-2 px-2.5 text-right w-28">Total (₹)</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-200 print:divide-black font-mono print:font-semibold">
          {inv.items?.map((it, idx) => (
            <tr key={idx}>
              <td className="py-2 px-2.5 border-r border-zinc-200 print:border-black text-center text-zinc-500 print:text-black">{idx + 1}</td>
              <td className="py-2 px-2.5 border-r border-zinc-200 print:border-black font-sans font-semibold text-zinc-900 print:text-black">
                <div>
                  {it.partCode && <span className="font-mono font-bold mr-1.5">{it.partCode}</span>}
                  <span>{it.description}</span>
                </div>
                {it.subDescription && (
                  <div className="text-[11px] text-zinc-600 print:text-black mt-0.5">{it.subDescription}</div>
                )}
              </td>
              <td className="py-2 px-2.5 border-r border-zinc-200 print:border-black text-center">{it.qty}</td>
              <td className="py-2 px-2.5 border-r border-zinc-200 print:border-black text-right">₹{Number(it.rate).toFixed(2)}</td>
              <td className="py-2 px-2.5 border-r border-zinc-200 print:border-black text-center">{it.gst}</td>
              <td className="py-2 px-2.5 text-right font-bold">₹{Number(it.total).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Bottom Grid: Bank Details + Totals + Signatory */}
      <div className="border-t-2 border-zinc-900 print:border-black pt-3 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
        <div className="space-y-2">
          {showBank && (
            <div className="border border-zinc-300 print:border-black rounded-xl p-2.5 bg-zinc-50/70 print:bg-white space-y-0.5 text-[11px]">
              <div className="font-extrabold text-zinc-900 print:text-black uppercase text-[11px]">Bank Details for Payment:</div>
              {branchDetails.bankAccountName && <div><strong>A/c Name:</strong> {branchDetails.bankAccountName}</div>}
              {branchDetails.bankName && <div><strong>Bank:</strong> {branchDetails.bankName}{branchDetails.bankBranch ? ` (${branchDetails.bankBranch})` : ''}</div>}
              {branchDetails.bankAccountNumber && <div className="font-mono"><strong>A/c No:</strong> {branchDetails.bankAccountNumber}</div>}
              {branchDetails.bankIfsc && <div className="font-mono"><strong>IFSC:</strong> {branchDetails.bankIfsc}</div>}
              {branchDetails.bankUpiId && <div className="font-mono"><strong>UPI:</strong> {branchDetails.bankUpiId}</div>}
            </div>
          )}
          <div className="text-[11px] text-zinc-400 print:text-black print:font-medium">
            <p>
              {isEst ? 'Computer generated estimate.' : 'Computer generated invoice.'}{' '}
              Goods once sold will be exchanged as per store policy.
            </p>
            {inv.notes && <p className="mt-0.5 text-zinc-500 print:text-black">Note: {inv.notes}</p>}
          </div>
        </div>

        <div className="text-right space-y-1 font-mono">
          <div className="text-zinc-600 print:text-black print:font-semibold text-xs">
            Taxable Value: ₹{Number(inv.subtotal || 0).toFixed(2)}
          </div>
          <div className="text-zinc-600 print:text-black print:font-semibold text-xs">
            GST Tax: ₹{Number(inv.totalTax || 0).toFixed(2)}
          </div>
          <div className="text-lg font-black text-zinc-900 print:text-black pt-1 border-t border-zinc-300 print:border-black">
            Grand Total: ₹{Number(inv.grandTotal || 0).toFixed(2)}
          </div>
          <div className="pt-4 font-sans text-[11px] font-bold text-zinc-700 print:text-black">
            For {branchDetails?.storeName || 'SHRISAIMOTOR'} (Authorized Signatory)
          </div>
        </div>
      </div>
    </>
  );

  return (
    <div className="flex-1 flex flex-col min-h-0 print:block print:h-auto print:pb-0">
      <div className={`flex-1 flex flex-col gap-3 min-h-0 print:block ${activePrintInvoice ? 'print:hidden' : ''}`}>

      {/* Module Header Bar (fixed above table scroll — never hides table header!) */}
      <div className="shrink-0 bg-white border border-zinc-200/90 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-zinc-900 text-white flex items-center justify-center shadow-xs">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-zinc-900">
              Estimate &amp; Billing (Counter GST Bills)
            </h2>
            <p className="text-xs text-zinc-500">
              Create &amp; edit Estimates or Tax Bills, search by tyre serial / vehicle / notes, press Enter to jump fields
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
          <button
            onClick={loadInvoices}
            className="p-2 border border-zinc-200 hover:bg-zinc-50 text-zinc-600 rounded-xl transition cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowVoiceBillModal(true)}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer"
            title="Hands-free Voice Billing Assistant (Hinglish / Hindi / English, Gemini Free Tier + offline fallback)"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Voice Bill</span>
          </button>
          <button
            type="button"
            onClick={() => setShowPhotoBillModal(true)}
            className="px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 font-bold text-xs rounded-xl transition flex items-center gap-1.5 cursor-pointer"
            title="Scan handwritten or printed bill photo using Gemini 3.5 Flash-Lite (Free Tier)"
          >
            <Camera className="w-3.5 h-3.5 text-blue-600" />
            <span>Photo → Bill</span>
          </button>
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 font-bold text-xs rounded-xl transition flex items-center gap-1.5 cursor-pointer"
          >
            <UploadCloud className="w-3.5 h-3.5 text-emerald-600" />
            <span>Import Excel</span>
          </button>
          <button
            onClick={() => openCreatorWithType('ESTIMATE')}
            className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>New Estimate</span>
          </button>
          <button
            onClick={() => openCreatorWithType('BILL')}
            className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Tax Bill</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Strip */}
      <div className="shrink-0 bg-white border border-zinc-200/80 rounded-2xl p-3.5 sm:p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto flex-1">
          <div className="bg-zinc-100 p-1 rounded-xl inline-flex items-center gap-1 text-xs font-bold flex-wrap">
            {[
              { id: 'ALL', label: `All (${invoices.length})` },
              { id: 'ESTIMATE', label: `Estimates (${estimateCount})` },
              { id: 'BILL', label: `Tax Bills (${billCount})` },
              ...(masterTrackedCount > 0 ? [{ id: 'MASTER_ITEMS', label: `⚠ Master Items (${masterTrackedCount})` }] : [])
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDocTypeFilter(tab.id)}
                className={`px-3 py-1 rounded-lg cursor-pointer transition ${
                  docTypeFilter === tab.id ? 'bg-zinc-900 text-white shadow-2xs' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-2 text-zinc-400" />
            <input
              type="text"
              placeholder="Search bill #, chalan #, name, item note / bill desc, vehicle, part #..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-medium text-zinc-900 focus:outline-none focus:border-zinc-900"
            />
          </div>

          <label
            className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-900 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-xl cursor-pointer whitespace-nowrap"
            title="Include past archived financial years when searching"
          >
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
            />
            <Archive className="w-3.5 h-3.5 text-amber-700" />
            <span>Old Years Archive</span>
          </label>
        </div>

        <div className="flex items-center gap-3 text-xs text-zinc-500">
          <span>
            Total Value: <strong className="font-mono text-zinc-900">
              ₹{displayedInvoices.reduce((a, b) => a + (b.grandTotal || 0), 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </strong>
          </span>
        </div>
      </div>

      {/* Estimates & Bills Table (single vertical scroll container — thead always visible + pinned pagination!) */}
      <div className="flex-1 flex flex-col min-h-0 bg-white border border-zinc-200/80 rounded-2xl overflow-hidden shadow-xs print:hidden">
        <div ref={billTableScrollRef} className="flex-1 min-h-0 overflow-auto print:overflow-visible print:max-h-none">
          <table className="w-full text-left border-collapse text-xs ssm-zebra-table">
            <thead className="sticky top-0 z-10 bg-zinc-50 shadow-[0_1px_0_0_#e4e4e7] print:static print:shadow-none">
              <tr className="bg-zinc-50 border-b border-zinc-200/80 text-zinc-500 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">Type / Doc #</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Customer, Vehicle &amp; Bill Description</th>
                <th className="py-3 px-4">Items</th>
                <th className="py-3 px-4">Mode / Status</th>
                <th className="py-3 px-4 text-right">Amount (₹)</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-zinc-400">Loading Estimates &amp; Bills...</td>
                </tr>
              ) : displayedInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-zinc-400">
                    <Receipt className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    <p className="text-sm font-semibold text-zinc-700">No Estimates or Bills Found</p>
                    <p className="text-xs text-zinc-400 mt-0.5">Click &quot;New Estimate&quot; or &quot;New Tax Bill&quot; above to create one.</p>
                  </td>
                </tr>
              ) : (
                displayedInvoices
                  .slice(
                    (Math.min(billCurrentPage, Math.max(1, Math.ceil(displayedInvoices.length / billPageSize))) - 1) * billPageSize,
                    Math.min(billCurrentPage, Math.max(1, Math.ceil(displayedInvoices.length / billPageSize))) * billPageSize
                  )
                  .map(inv => {
                  const est = isDocEstimate(inv);
                  const isArchived = Boolean(inv._archiveFy);
                  return (
                    <tr
                      key={`${inv._archiveFy || 'active'}_${inv.invoiceNumber}`}
                      onDoubleClick={() => (isArchived ? setActivePrintInvoice(inv) : openEditInvoice(inv))}
                      title={isArchived ? 'Archived record — double-click to view & print' : 'Double-click row to edit this Bill / Estimate'}
                      className={`hover:bg-blue-100 transition cursor-pointer ${isArchived ? 'bg-amber-50/35' : ''}`}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className={`text-[11px] font-black px-1.5 py-0.5 rounded uppercase ${
                            est ? 'bg-amber-100 text-amber-800 border border-amber-200' : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          }`}>
                            {est ? 'ESTIMATE' : 'BILL'}
                          </span>
                          <span className="font-mono font-bold text-zinc-900">{inv.invoiceNumber}</span>
                        </div>
                        {inv.chalanNumber && (
                          <div className="mt-1">
                            <span className="inline-block text-[11px] font-mono font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200">
                              Chalan: {inv.chalanNumber}
                            </span>
                          </div>
                        )}
                        {isArchived && (
                          <div className="mt-1">
                            <span className="inline-block text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                              Archive: {inv._archiveLabel}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-zinc-600 font-mono whitespace-nowrap">
                        {inv.documentDate || new Date(inv.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-zinc-900">{inv.customerName}</div>
                        <div className="text-[11px] text-zinc-500 flex flex-wrap items-center gap-2 mt-0.5">
                          {inv.customerPhone && <span className="font-mono">📞 {inv.customerPhone}</span>}
                          {inv.customerAddress && <span>📍 {inv.customerAddress}</span>}
                          {(inv.vehicleType || inv.vehicleModel || inv.vehicleNumber) && (
                            <span className="font-mono text-blue-800 bg-blue-50 px-1.5 py-0.2 rounded">
                              🚜 {[inv.vehicleType, inv.vehicleModel, inv.vehicleNumber].filter(Boolean).join(' • ')}
                            </span>
                          )}
                        </div>
                        {inv.billDescription && (
                          <div className="text-[11px] font-semibold text-purple-900 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded mt-1 inline-block">
                            {inv.billDescription}
                          </div>
                        )}
                        {isInvMasterTracked(inv) && (() => {
                          const trackedCodes = (inv.items || [])
                            .filter(it => it.isMasterOnly && it.partCode)
                            .map(it => String(it.partCode).trim().toUpperCase())
                            .filter(c => {
                              const p = findCatalogProduct(c);
                              return p && !p.isRegularlySold;
                            });
                          return (
                            <div className="mt-1 flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                                <AlertTriangle className="w-3 h-3 text-amber-700" />
                                <span>Non-Regular Master Item Sold</span>
                              </span>
                              {!isArchived && isOwner && trackedCodes.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setRegularImportTarget({ partCodes: trackedCodes, initialBrand: '' })}
                                  className="px-2 py-0.5 rounded bg-white hover:bg-amber-50 text-amber-900 border border-amber-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                  title="Import these items to Store Regular List"
                                >
                                  <Star className="w-2.5 h-2.5 text-amber-500 fill-amber-400" /> Move to Regular
                                </button>
                              )}
                            </div>
                          );
                        })()}
                        {(inv.items || []).some(it => it.subDescription) && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {(inv.items || [])
                              .filter(it => it.subDescription)
                              .map((it, noteIdx) => (
                                <span
                                  key={noteIdx}
                                  className="text-[11px] text-zinc-700 bg-zinc-100 border border-zinc-200 px-1.5 py-0.5 rounded"
                                >
                                  {it.subDescription}
                                </span>
                              ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-zinc-600">
                        {inv.items?.length || 0} items
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded border bg-zinc-100 text-zinc-700 border-zinc-200">
                          {inv.paymentMode} • {est ? 'ESTIMATE' : inv.paymentStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-zinc-950 text-sm">
                        ₹{inv.grandTotal?.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 px-4 text-center" onDoubleClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center gap-1">
                          {!isArchived && (
                            <button
                              onClick={() => openEditInvoice(inv)}
                              className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                              title="Edit Bill / Estimate"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            onClick={() => setActivePrintInvoice(inv)}
                            className="p-1.5 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg transition cursor-pointer"
                            title="Print Preview / Save PDF"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {!isArchived && est && (
                            <button
                              onClick={() => handleConvertEstimateToBill(inv.invoiceNumber)}
                              className="px-2 py-1 text-[11px] font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg transition cursor-pointer flex items-center gap-1"
                              title="Convert this Estimate into a Tax Bill"
                            >
                              <ArrowRightLeft className="w-3 h-3" /> Bill
                            </button>
                          )}
                          {!isArchived && (
                            <button
                              onClick={() => setInvoiceToDelete(inv.invoiceNumber)}
                              className="p-1.5 text-zinc-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                              title="Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {!loading && (
          <TablePaginationBar
            totalItems={displayedInvoices.length}
            currentPage={billCurrentPage}
            pageSize={billPageSize}
            onPageChange={setBillCurrentPage}
            onPageSizeChange={(sz) => { setBillPageSize(sz); setBillCurrentPage(1); }}
            scrollRef={billTableScrollRef}
          />
        )}
      </div>

      {/* Create / Edit Estimate or Bill — Full-Screen Tally-Style Counter Workspace */}
      {showNewModal && (() => {
        const targetRowIdx = activeSuggestRowIdx !== null && activeSuggestRowIdx < lineItems.length
          ? activeSuggestRowIdx
          : 0;
        const activeRow = lineItems[targetRowIdx] || lineItems[0];
        const effectivePanelQuery = sideCatalogSearch || activeRow?.partCode || '';
        const panelMatches = getRowCatalogMatches(effectivePanelQuery, 60);
        const trimmedPanelCode = String(activeRow?.partCode || sideCatalogSearch || '').trim();
        const panelExactMissing = trimmedPanelCode.length >= 2 && !findCatalogProduct(trimmedPanelCode);

        const scrollHighlightedIntoView = (nextIdx) => {
          setTimeout(() => {
            const btn = sideListRef.current?.querySelector(`[data-side-item="${nextIdx}"]`);
            if (btn && typeof btn.scrollIntoView === 'function') {
              btn.scrollIntoView({ block: 'nearest' });
            }
          }, 0);
        };

        return (
          <div
            data-ssm-modal={isBillMinimized ? undefined : '1'}
            role="dialog"
            aria-modal="true"
            aria-label={editingInvoiceNumber ? `Editing ${editingInvoiceNumber}` : 'Create Counter Bill or Estimate'}
            className={isBillMinimized ? 'hidden' : 'fixed inset-0 z-50 bg-zinc-100 flex flex-col w-screen h-dvh pb-14 overflow-hidden print:hidden'}
            ref={(el) => {
              if (el) el.__ssmEscapeClose = () => {
                if (showProductPanel) {
                  setShowProductPanel(false);
                  return;
                }
                requestCloseBill();
              };
            }}
          >
            {/* Compact Full-Width Voucher Header Bar */}
            <div className="shrink-0 bg-zinc-900 text-white px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
              <div className="flex flex-wrap items-center gap-3 min-w-0">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${docType === 'ESTIMATE' ? 'bg-amber-500 text-zinc-950' : 'bg-emerald-500 text-zinc-950'}`}>
                  {docType === 'ESTIMATE' ? <FileText className="w-4 h-4" /> : <Receipt className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold leading-tight truncate">
                    {editingInvoiceNumber
                      ? `Editing ${editingInvoiceNumber}`
                      : (docType === 'ESTIMATE' ? 'New Customer Estimate' : 'New Counter Tax Bill / Invoice')}
                  </h3>
                  <p className="text-[11px] text-zinc-400 hidden sm:block">
                    <kbd className="px-1 bg-zinc-800 border border-zinc-700 rounded font-mono text-[10px] text-zinc-200">Enter</kbd> next field •{' '}
                    <kbd className="px-1 bg-zinc-800 border border-zinc-700 rounded font-mono text-[10px] text-zinc-200">Backspace</kbd> (empty) previous •{' '}
                    <kbd className="px-1 bg-zinc-800 border border-zinc-700 rounded font-mono text-[10px] text-zinc-200">↑/↓ + Enter</kbd> pick product •{' '}
                    <kbd className="px-1 bg-zinc-800 border border-zinc-700 rounded font-mono text-[10px] text-zinc-200">Ctrl+Enter</kbd> save
                  </p>
                </div>

                {/* Inline Estimate / Tax Bill Switcher */}
                <div className="inline-flex bg-zinc-800 p-0.5 rounded-lg border border-zinc-700 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setDocType('ESTIMATE');
                      setPaymentStatus('ESTIMATE');
                      if (!editingInvoiceNumber && (!manualBillNumber.trim() || /^(INV|EST)-\d{4}-\d+$/.test(manualBillNumber.trim()))) {
                        setManualBillNumber(getSuggestedDocNumber('ESTIMATE'));
                      }
                    }}
                    className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                      docType === 'ESTIMATE' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    ESTIMATE
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDocType('BILL');
                      setPaymentStatus('PAID');
                      if (!editingInvoiceNumber && (!manualBillNumber.trim() || /^(INV|EST)-\d{4}-\d+$/.test(manualBillNumber.trim()))) {
                        setManualBillNumber(getSuggestedDocNumber('BILL'));
                      }
                    }}
                    className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                      docType === 'BILL' ? 'bg-white text-zinc-950' : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    TAX BILL
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <label className="flex items-center gap-1.5">
                  <span className="text-zinc-400 font-semibold whitespace-nowrap">{docType === 'ESTIMATE' ? 'Est #:' : 'Bill #:'}</span>
                  <input
                    type="text"
                    data-ssm-skip-enter="1"
                    placeholder="Auto"
                    value={manualBillNumber}
                    onChange={(e) => setManualBillNumber(e.target.value)}
                    className="w-32 px-2.5 py-1 bg-zinc-800 border border-zinc-700 rounded-lg font-mono font-bold uppercase text-white focus:outline-none focus:border-emerald-400"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                  <input
                    type="text"
                    data-ssm-skip-enter="1"
                    placeholder="DD/MM/YYYY"
                    value={documentDate}
                    onChange={(e) => setDocumentDate(prev => formatTypedDate(e.target.value, prev))}
                    className="w-28 px-2.5 py-1 bg-zinc-800 border border-zinc-700 rounded-lg font-mono font-bold text-white focus:outline-none focus:border-emerald-400"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleMinimizeBill}
                  aria-label="Minimize bill to check prices"
                  title="Minimize draft & open Price Book (F4)"
                  className="px-2 py-1 rounded-lg text-zinc-300 hover:text-white hover:bg-zinc-800 cursor-pointer inline-flex items-center gap-1 text-[11px] font-bold"
                >
                  <Minus className="w-4 h-4" />
                  <span className="hidden sm:inline">Minimize</span>
                </button>
                <button
                  type="button"
                  onClick={requestCloseBill}
                  aria-label="Close billing screen"
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Two-Pane Full-Height Workspace: Left Voucher | Right Tally Catalog Side Panel */}
            <form
              ref={formRef}
              noValidate
              onSubmit={handleSubmitBillForm}
              onKeyDown={handleBillFormKeyDown}
              className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden text-xs"
            >
              {/* LEFT PANE: Customer Strip + Spacious Line Items + Fixed Totals/Save Bar */}
              <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-white">
                {/* Lined-Up Top Customer Strip (Name + Phone + Address always visible) */}
                <div className="shrink-0 px-4 sm:px-5 py-3 border-b border-zinc-200 bg-zinc-50/80 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-4">
                      <label className="font-bold text-zinc-700 block mb-1 text-[11px] uppercase tracking-wider">Customer Name</label>
                      <input
                        type="text"
                        placeholder="e.g. Ramesh Patel (blank = Cash Customer)"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-zinc-300 rounded-xl font-semibold text-zinc-900 focus:outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="font-bold text-zinc-700 block mb-1 text-[11px] uppercase tracking-wider">Phone Number</label>
                      <input
                        type="text"
                        placeholder="+91 98765 43210"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-zinc-300 rounded-xl font-mono font-semibold text-zinc-900 focus:outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10"
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <label className="font-bold text-zinc-700 block mb-1 text-[11px] uppercase tracking-wider">Customer Address</label>
                      <input
                        type="text"
                        placeholder="Village / Area / City"
                        value={customerAddress}
                        onChange={(e) => setCustomerAddress(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-zinc-300 rounded-xl font-medium text-zinc-900 focus:outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10"
                      />
                    </div>
                  </div>

                  {/* Collapsible Extra Details (keeps 100% of fields accessible without clutter) */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setShowMoreBillDetails(v => !v)}
                      aria-expanded={showMoreBillDetails}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-[11px] font-bold text-zinc-700 cursor-pointer"
                    >
                      <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showMoreBillDetails ? 'rotate-180' : ''}`} aria-hidden="true" />
                      <span>{showMoreBillDetails ? 'Hide Extra Details' : '+ More Details (Chalan #, Vehicle, Tyre/Serial Note)'}</span>
                      {!showMoreBillDetails && (chalanNumber || vehicleNumber || vehicleModel || billDescription) && (
                        <span className="ml-1 px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">Filled</span>
                      )}
                    </button>

                    <div className="flex items-center gap-2">
                      {!showProductPanel && (
                        <button
                          type="button"
                          onClick={() => setShowProductPanel(true)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[11px] font-bold text-blue-800 cursor-pointer"
                        >
                          <Search className="w-3 h-3" />
                          <span>Browse Products</span>
                        </button>
                      )}
                      <span className="text-[11px] text-zinc-500">
                        Row <strong className="text-zinc-900">#{targetRowIdx + 1}</strong>{showProductPanel ? ' — pick from right panel →' : ' — start typing Part # to open list'}
                      </span>
                    </div>
                  </div>

                  {showMoreBillDetails && (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2 border-t border-zinc-200/80">
                      <div className="sm:col-span-2">
                        <label className="font-semibold text-zinc-600 block mb-1 text-[11px]">Chalan # (Internal)</label>
                        <input
                          ref={chalanInputRef}
                          type="text"
                          placeholder="Optional #"
                          value={chalanNumber}
                          onChange={(e) => setChalanNumber(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-zinc-300 rounded-lg font-mono font-bold uppercase text-zinc-900 focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="font-semibold text-zinc-600 block mb-1 text-[11px]">Vehicle Type</label>
                        <CustomSelectField
                          value={vehicleType}
                          onChange={setVehicleType}
                          options={vehicleTypeOptions}
                          placeholder="-- Select --"
                          customOptionLabel="+ Add Custom Vehicle Type..."
                          customInputPlaceholder="e.g. Harvester, Combine, JCB..."
                          onAddCustomOption={(val) => handleSaveCustomVehicleOption('vehicleTypes', DEFAULT_VEHICLE_TYPES, val)}
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="font-semibold text-zinc-600 block mb-1 text-[11px]">Vehicle Model</label>
                        <CustomSelectField
                          value={vehicleModel}
                          onChange={setVehicleModel}
                          options={vehicleModelOptions}
                          placeholder="-- Select --"
                          customOptionLabel="+ Add Custom Vehicle Model..."
                          customInputPlaceholder="e.g. Mahindra Novo 605, Swaraj 963..."
                          onAddCustomOption={(val) => handleSaveCustomVehicleOption('vehicleModels', DEFAULT_VEHICLE_MODELS, val)}
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label className="font-semibold text-zinc-600 block mb-1 text-[11px]">Vehicle Reg #</label>
                        <input
                          type="text"
                          placeholder="e.g. MP 12 AB 1234"
                          value={vehicleNumber}
                          onChange={(e) => setVehicleNumber(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-zinc-300 rounded-lg font-mono uppercase focus:border-zinc-900 focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-12">
                        <label className="font-semibold text-purple-950 block mb-1 text-[11px]">Bill Description / Tyre Number / Serials (Searchable in Bills List)</label>
                        <input
                          type="text"
                          placeholder="e.g. Rear Tyre 13.6-28 S/N MRF-99412, Fitted on right side..."
                          value={billDescription}
                          onChange={(e) => setBillDescription(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-purple-200 rounded-lg font-medium focus:border-purple-600 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Spacious Line Items Table (No overlapping dropdowns!) */}
                <div ref={suggestWrapRef} className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-3">
                  <div className="border border-zinc-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-zinc-100 border-b border-zinc-200 text-zinc-600 font-bold uppercase text-[11px] sticky top-0 z-10">
                        <tr>
                          <th className="py-2 px-1.5 w-7 text-center">#</th>
                          <th className="py-2 px-2">Part # • Title • Note</th>
                          <th className="py-2 px-1.5 w-14 text-center">Qty</th>
                          <th className="py-2 px-1.5 w-24 text-right" title="Base unit rate before GST">Rate (Ex-GST)</th>
                          <th className="py-2 px-1.5 w-[70px] text-center">GST</th>
                          <th className="py-2 px-1.5 w-28 text-right" title="Final line total including GST (editable)">Total (Incl.)</th>
                          <th className="py-2 px-1 w-8"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {lineItems.map((item, idx) => {
                          const isActiveRow = targetRowIdx === idx;
                          const matchedCat = item.partCode ? findCatalogProduct(item.partCode) : null;
                          const effectiveIsMasterOnly = Boolean(item.isMasterOnly || (matchedCat && !matchedCat.isRegularlySold));
                          const effectiveMsp = Number(item.msp || matchedCat?.msp || matchedCat?.tip || 0);
                          const rateValNum = item.rate === '' || item.rate === null || item.rate === undefined ? NaN : Number(item.rate);
                          const isBelowMsp = effectiveMsp > 0 && (Number.isNaN(rateValNum) || rateValNum < effectiveMsp);
                          const isRateChangedByOwner = isOwner &&
                            !effectiveIsMasterOnly &&
                            item.catalogOriginalRate !== null &&
                            Math.abs((Number(item.rate) || 0) - Number(item.catalogOriginalRate)) > 0.01;

                          return (
                            <tr
                              key={idx}
                              onClick={() => setActiveSuggestRowIdx(idx)}
                              className={`align-top transition-colors ${isActiveRow ? 'bg-blue-50/40' : 'hover:bg-zinc-50/70'}`}
                            >
                              <td className="py-2 px-1.5 text-center font-mono font-bold text-zinc-400">
                                {idx + 1}
                              </td>
                              <td className="py-1.5 px-2">
                                <div className="space-y-1">
                                  {/* Single compact row: Part # | Item Title | Small Note */}
                                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-1.5 items-center">
                                    <div className="relative lg:col-span-4 min-w-0">
                                      <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2 top-2 pointer-events-none" />
                                      <input
                                        type="text"
                                        data-part-search={idx}
                                        placeholder={
                                          idx === 0
                                            ? 'Part # / SKU...'
                                            : 'Part # (Enter = Payment)...'
                                        }
                                      value={item.partCode}
                                      onFocus={() => {
                                        setActiveSuggestRowIdx(idx);
                                        setSideCatalogSearch('');
                                        setSuggestHighlightIdx(0);
                                        if (String(item.partCode || '').trim().length > 0) {
                                          setShowProductPanel(true);
                                        } else {
                                          setShowProductPanel(false);
                                        }
                                      }}
                                      onDoubleClick={() => {
                                        if (String(item.partCode || '').trim()) {
                                          setShowProductPanel(true);
                                          return;
                                        }
                                        const hasFilledOtherRow = lineItems.some(
                                          (r, rIdx) => rIdx !== idx && (String(r.partCode || '').trim() || String(r.description || '').trim())
                                        );
                                        if (!hasFilledOtherRow) {
                                          setNeedOneProductMsg(true);
                                          setShowProductPanel(false);
                                          return;
                                        }
                                        const isCurEmpty = !String(item.description || '').trim() && !String(item.subDescription || '').trim();
                                        if (isCurEmpty && lineItems.length > 1) {
                                          setLineItems(prev => prev.filter((_, i) => i !== idx));
                                          setActiveSuggestRowIdx(Math.max(0, idx - 1));
                                        }
                                        setNeedOneProductMsg(false);
                                        setShowProductPanel(false);
                                        setTimeout(() => {
                                          formRef.current?.querySelector('[data-bill-paymode="1"]')?.focus();
                                        }, 0);
                                      }}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        handleLineItemChange(idx, 'partCode', val);
                                        setActiveSuggestRowIdx(idx);
                                        setSideCatalogSearch('');
                                        setSuggestHighlightIdx(0);
                                        setNeedOneProductMsg(false);
                                        setShowProductPanel(val.trim().length > 0);
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'ArrowDown') {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          if (!showProductPanel) setShowProductPanel(true);
                                          if (panelMatches.length > 0) {
                                            const next = suggestHighlightIdx < panelMatches.length - 1 ? suggestHighlightIdx + 1 : 0;
                                            setSuggestHighlightIdx(next);
                                            scrollHighlightedIntoView(next);
                                          }
                                          return;
                                        }
                                        if (e.key === 'ArrowUp') {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          if (!showProductPanel) setShowProductPanel(true);
                                          if (panelMatches.length > 0) {
                                            const prev = suggestHighlightIdx > 0 ? suggestHighlightIdx - 1 : panelMatches.length - 1;
                                            setSuggestHighlightIdx(prev);
                                            scrollHighlightedIntoView(prev);
                                          }
                                          return;
                                        }
                                        if (e.key === 'Escape' && showProductPanel) {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          setShowProductPanel(false);
                                          return;
                                        }
                                        if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
                                          const typed = String(item.partCode || '').trim();
                                          // Single Enter on empty Part #:
                                          // - If no product added yet -> warn to add at least 1 product
                                          // - Otherwise -> remove empty extra row (if blank) & jump straight to Payment Mode
                                          if (!typed && !String(item.description || '').trim()) {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            const hasFilledOtherRow = lineItems.some(
                                              (r, rIdx) => rIdx !== idx && (String(r.partCode || '').trim() || String(r.description || '').trim())
                                            );
                                            if (!hasFilledOtherRow) {
                                              setNeedOneProductMsg(true);
                                              setShowProductPanel(false);
                                              return;
                                            }
                                            const isCurEmpty = !String(item.subDescription || '').trim();
                                            if (isCurEmpty && lineItems.length > 1) {
                                              setLineItems(prev => prev.filter((_, i) => i !== idx));
                                              setActiveSuggestRowIdx(Math.max(0, idx - 1));
                                            }
                                            setNeedOneProductMsg(false);
                                            setShowProductPanel(false);
                                            setTimeout(() => {
                                              formRef.current?.querySelector('[data-bill-paymode="1"]')?.focus();
                                            }, 0);
                                            return;
                                          }
                                          if (showProductPanel && suggestHighlightIdx >= 0 && panelMatches[suggestHighlightIdx] && typed && !findCatalogProduct(typed)) {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            handleSelectCatalogForRow(idx, panelMatches[suggestHighlightIdx]);
                                            return;
                                          }
                                        }
                                      }}
                                      className={`w-full pl-7 pr-2 py-1.5 bg-white border rounded-lg font-mono font-bold text-zinc-900 focus:ring-2 focus:outline-none text-xs ${
                                        needOneProductMsg && idx === 0 && !String(item.partCode || '').trim()
                                          ? 'border-amber-500 focus:border-amber-600 focus:ring-amber-500/20'
                                          : 'border-zinc-300 focus:border-blue-600 focus:ring-blue-600/15'
                                      }`}
                                    />
                                    </div>

                                    <input
                                      type="text"
                                      placeholder="Item Title / Description *"
                                      value={item.description}
                                      onFocus={() => { setActiveSuggestRowIdx(idx); setShowProductPanel(false); }}
                                      onChange={(e) => handleLineItemChange(idx, 'description', e.target.value)}
                                      className="lg:col-span-5 min-w-0 w-full px-2.5 py-1.5 bg-white border border-zinc-200 rounded-lg font-semibold text-zinc-900 focus:border-zinc-900 focus:outline-none text-xs"
                                    />
                                    <input
                                      type="text"
                                      data-row-note={idx}
                                      placeholder="Note / S/N (optional)"
                                      value={item.subDescription || ''}
                                      onFocus={() => setActiveSuggestRowIdx(idx)}
                                      onChange={(e) => handleLineItemChange(idx, 'subDescription', e.target.value)}
                                      className="lg:col-span-3 min-w-0 w-full px-2 py-1.5 bg-zinc-50 border border-dashed border-zinc-400 rounded-lg text-[11px] font-semibold text-zinc-900 placeholder:font-normal placeholder:text-zinc-500 focus:border-solid focus:border-zinc-900 focus:outline-none"
                                    />
                                  </div>

                                  {needOneProductMsg && idx === 0 && !String(item.partCode || '').trim() && (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-300 rounded-md px-2 py-0.5">
                                      <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                                      Please add at least 1 product before moving to Payment Mode.
                                    </span>
                                  )}

                                  {effectiveIsMasterOnly && (
                                    <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 text-[11px] font-bold">
                                      <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                                      <span>
                                        Master List • Min MSP (Cost+GST): ₹{formatExactCurrency(effectiveMsp)}
                                      </span>
                                      {isOwner && matchedCat && (
                                        <button
                                          type="button"
                                          onClick={() => setRegularImportTarget({ partCodes: [matchedCat.partCode], initialBrand: matchedCat.brand || '' })}
                                          className="ml-auto px-1.5 py-0.5 bg-white hover:bg-amber-100 border border-amber-400 rounded text-[11px] text-amber-900 cursor-pointer"
                                        >
                                          + Move to Regular
                                        </button>
                                      )}
                                    </div>
                                  )}

                                  {String(item.partCode || '').trim().length >= 2 && !findCatalogProduct(item.partCode) && (
                                    <button
                                      type="button"
                                      onClick={() => openRegisterProductForRow(idx, false)}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-bold cursor-pointer"
                                    >
                                      <Plus className="w-3 h-3" />
                                      <span>&quot;{String(item.partCode).trim().toUpperCase()}&quot; not in catalog — Add as New Product</span>
                                    </button>
                                  )}
                                </div>
                              </td>

                              <td className="py-1.5 px-1.5">
                                <input
                                  type="number"
                                  min="1"
                                  data-row-qty={idx}
                                  value={item.qty}
                                  onFocus={() => { setActiveSuggestRowIdx(idx); setShowProductPanel(false); }}
                                  onChange={(e) => handleLineItemChange(idx, 'qty', e.target.value)}
                                  className="w-full px-1 py-1.5 text-center font-mono font-bold bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-900 text-xs"
                                />
                              </td>

                              <td className="py-1.5 px-1.5 text-right select-none">
                                {(() => {
                                  const gstPct = parseFloat(String(item.gst || '0').replace('%', '')) || 0;
                                  const inclRateNum = item.rate === '' || item.rate === null || item.rate === undefined ? NaN : Number(item.rate);
                                  const hasAmount = !Number.isNaN(inclRateNum) && inclRateNum > 0;
                                  const baseRateVal = hasAmount
                                    ? (gstPct > 0 ? Number((inclRateNum / (1 + gstPct / 100)).toFixed(2)) : Number(inclRateNum.toFixed(2)))
                                    : 0;
                                  return (
                                    <div
                                      title="Auto-calculated unit rate BEFORE GST (from Total ÷ Qty ÷ GST%)"
                                      className="px-2 py-1.5 bg-zinc-100/80 border border-zinc-200/90 rounded-lg"
                                    >
                                      <span className={`block font-mono font-bold text-xs leading-tight whitespace-nowrap ${hasAmount ? 'text-zinc-700' : 'text-zinc-400'}`}>
                                        {hasAmount ? `₹${baseRateVal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}
                                      </span>
                                    </div>
                                  );
                                })()}
                              </td>

                              <td className="py-1.5 px-1 text-center">
                                <CustomSelectField
                                  value={item.gst}
                                  options={taxSlabs.includes(item.gst) ? taxSlabs : [...taxSlabs, item.gst]}
                                  showPlaceholder={false}
                                  allowCustom={false}
                                  compact
                                  triggerDataAttrs={{ 'data-row-gst': idx }}
                                  onFocus={() => { setActiveSuggestRowIdx(idx); setShowProductPanel(false); }}
                                  onChange={(val) => handleLineItemChange(idx, 'gst', val)}
                                  selectClassName="w-full px-1 py-1.5 bg-white border border-zinc-300 rounded-lg text-[11px] font-bold focus:outline-none focus:border-zinc-900"
                                />
                              </td>

                              <td className="py-1.5 px-1.5 text-right">
                                <input
                                  type="number"
                                  step="0.01"
                                  max="9999999.99"
                                  data-row-total={idx}
                                  placeholder={effectiveMsp > 0 ? `≥${formatExactCurrency(effectiveMsp * (Number(item.qty) || 1))}` : '0'}
                                  title="Final line total INCLUDING GST — editing reverse-calculates Rate (Ex-GST)"
                                  value={item.total}
                                  onFocus={() => { setActiveSuggestRowIdx(idx); setShowProductPanel(false); }}
                                  onChange={(e) => {
                                    setMspError('');
                                    handleLineItemChange(idx, 'total', e.target.value);
                                  }}
                                  className={`w-full px-1.5 py-1.5 text-right font-mono font-black rounded-lg border focus:outline-none text-xs ${
                                    isBelowMsp
                                      ? 'border-red-500 bg-red-50 text-red-900'
                                      : isRateChangedByOwner
                                        ? 'border-amber-400 bg-amber-50/50 text-amber-950'
                                        : 'bg-white border-zinc-300 text-zinc-950 focus:border-zinc-900'
                                  }`}
                                />
                                {isBelowMsp && (
                                  <span className="text-[10px] text-red-700 font-extrabold block mt-0.5 leading-tight">
                                    Min: ₹{formatExactCurrency(effectiveMsp * (Number(item.qty) || 1))}
                                  </span>
                                )}
                                {!isBelowMsp && isRateChangedByOwner && (
                                  <span className="text-[10px] text-amber-700 font-bold block mt-0.5 leading-tight">
                                    Cat: ₹{formatExactCurrency(Number(item.catalogOriginalRate) * (Number(item.qty) || 1))}
                                  </span>
                                )}
                              </td>

                              <td className="py-1.5 px-1 text-center">
                                {lineItems.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveLine(idx)}
                                    className="text-zinc-400 hover:text-red-600 p-1 rounded cursor-pointer"
                                    title="Remove row"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => handleAddLine(true)}
                      className="px-3.5 py-1.5 bg-zinc-100 hover:bg-zinc-200 border border-zinc-300 rounded-xl text-xs font-bold text-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Another Item Row
                    </button>
                    <span className="text-[11px] text-zinc-400">
                      Press <kbd className="px-1 bg-zinc-100 border border-zinc-200 rounded font-mono">Enter</kbd> on Total (Incl.) to add next row automatically
                    </span>
                  </div>
                </div>

                {/* Fixed Bottom Payment, Totals & Save Bar */}
                <div className="shrink-0 px-4 sm:px-5 py-3 border-t border-zinc-200 bg-zinc-50 space-y-2.5">
                  {mspError && (
                    <div className="p-2.5 bg-red-50 border border-red-300 rounded-xl text-red-900 font-bold text-xs flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                      <span>{mspError}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
                      <div
                        tabIndex={0}
                        role="radiogroup"
                        aria-label="Payment Mode"
                        data-bill-paymode="1"
                        onFocus={() => { setShowProductPanel(false); setNeedOneProductMsg(false); }}
                        onKeyDown={(e) => {
                          const curIdx = PAYMENT_MODES.indexOf(paymentMode);
                          if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                            e.preventDefault();
                            e.stopPropagation();
                            setPaymentMode(PAYMENT_MODES[(curIdx + 1) % PAYMENT_MODES.length]);
                            return;
                          }
                          if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                            e.preventDefault();
                            e.stopPropagation();
                            setPaymentMode(PAYMENT_MODES[(curIdx - 1 + PAYMENT_MODES.length) % PAYMENT_MODES.length]);
                            return;
                          }
                          if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
                            e.preventDefault();
                            e.stopPropagation();
                            const remarksEl = formRef.current?.querySelector('[data-bill-remarks="1"]');
                            if (remarksEl) {
                              remarksEl.focus();
                              if (typeof remarksEl.select === 'function') {
                                try { remarksEl.select(); } catch (_) {}
                              }
                            } else {
                              formRef.current?.querySelector('[data-bill-save-btn="1"]')?.focus();
                            }
                            return;
                          }
                          if (e.key === 'Backspace' && !e.ctrlKey && !e.metaKey && !e.altKey) {
                            e.preventDefault();
                            e.stopPropagation();
                            const lastPart = formRef.current?.querySelector(`[data-part-search="${lineItems.length - 1}"]`);
                            if (lastPart) lastPart.focus();
                          }
                        }}
                        className="flex items-center gap-1 p-0.5 rounded-xl border border-transparent focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 focus:bg-blue-50/40"
                      >
                        {PAYMENT_MODES.map(m => (
                          <button
                            key={m}
                            type="button"
                            tabIndex={-1}
                            role="radio"
                            aria-checked={paymentMode === m}
                            onClick={() => {
                              setPaymentMode(m);
                              formRef.current?.querySelector('[data-bill-paymode="1"]')?.focus();
                            }}
                            className={`px-2.5 py-1.5 rounded-lg border font-bold text-[11px] cursor-pointer transition ${
                              paymentMode === m
                                ? 'bg-zinc-900 text-white border-zinc-900'
                                : 'bg-white hover:bg-zinc-100 text-zinc-700 border-zinc-300'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>

                      {docType === 'ESTIMATE' && (
                        <input
                          type="text"
                          placeholder="Validity (e.g. Valid 7 days)"
                          value={validityText}
                          onChange={(e) => setValidityText(e.target.value)}
                          className="w-40 px-2.5 py-1.5 bg-amber-50/70 border border-amber-300 rounded-lg text-[11px]"
                        />
                      )}

                      <input
                        type="text"
                        data-bill-remarks="1"
                        placeholder="Remarks / payment ref..."
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
                            e.preventDefault();
                            e.stopPropagation();
                            formRef.current?.querySelector('[data-bill-save-btn="1"]')?.focus();
                          } else if (e.key === 'Backspace' && !e.ctrlKey && !e.metaKey && !e.altKey && String(e.currentTarget.value || '') === '') {
                            e.preventDefault();
                            e.stopPropagation();
                            formRef.current?.querySelector('[data-bill-paymode="1"]')?.focus();
                          }
                        }}
                        className="flex-1 min-w-[150px] max-w-xs px-2.5 py-1.5 bg-white border border-zinc-300 rounded-lg text-[11px] font-semibold text-zinc-900 placeholder:font-normal placeholder:text-zinc-500"
                      />

                      <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-950 bg-blue-50 border border-blue-200 px-2.5 py-1.5 rounded-lg cursor-pointer whitespace-nowrap">
                        <input
                          type="checkbox"
                          checked={includeBankDetails}
                          onChange={(e) => setIncludeBankDetails(e.target.checked)}
                        />
                        <span>Bank on Print</span>
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 ml-auto">
                      <div className="text-right font-mono leading-tight">
                        <div className="text-[11px] text-zinc-500">
                          Base ₹{subtotal.toFixed(2)} • GST ₹{totalTax.toFixed(2)}
                        </div>
                        <div className="text-xl font-black text-zinc-950">
                          ₹{grandTotal.toFixed(2)}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          data-bill-cancel-btn="1"
                          onClick={requestCloseBill}
                          onKeyDown={(e) => {
                            if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                              e.preventDefault();
                              e.stopPropagation();
                              formRef.current?.querySelector('[data-bill-save-btn="1"]')?.focus();
                            } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'Backspace') {
                              e.preventDefault();
                              e.stopPropagation();
                              const remarksEl = formRef.current?.querySelector('[data-bill-remarks="1"]');
                              if (remarksEl) remarksEl.focus();
                              else formRef.current?.querySelector('[data-bill-paymode="1"]')?.focus();
                            } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
                              e.preventDefault();
                              e.stopPropagation();
                              requestCloseBill();
                            }
                          }}
                          className="px-4 py-2 border border-zinc-300 bg-white hover:bg-zinc-100 rounded-xl text-zinc-700 font-bold cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          data-bill-save-btn="1"
                          disabled={isSavingBill}
                          onFocus={() => setShowProductPanel(false)}
                          onKeyDown={(e) => {
                            if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                              e.preventDefault();
                              e.stopPropagation();
                              formRef.current?.querySelector('[data-bill-cancel-btn="1"]')?.focus();
                            } else if (e.key === 'Backspace' && !e.ctrlKey && !e.metaKey && !e.altKey) {
                              e.preventDefault();
                              e.stopPropagation();
                              const remarksEl = formRef.current?.querySelector('[data-bill-remarks="1"]');
                              if (remarksEl) remarksEl.focus();
                              else formRef.current?.querySelector('[data-bill-paymode="1"]')?.focus();
                            } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
                              e.preventDefault();
                              e.stopPropagation();
                              if (!isSavingBill) handleSubmitBillForm(e);
                            }
                          }}
                          className={`px-5 py-2 text-white font-extrabold rounded-xl shadow-xs cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 ${
                            docType === 'ESTIMATE' ? 'bg-amber-600 hover:bg-amber-700' : 'bg-zinc-900 hover:bg-zinc-800'
                          }`}
                        >
                          {editingInvoiceNumber
                            ? (isSavingBill ? 'Updating...' : 'Update & Preview')
                            : (docType === 'ESTIMATE' ? 'Save ESTIMATE' : 'Save & Preview Bill')}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGHT PANE: Tally-Style Live Catalog Browser Side Panel (auto-hidden when inactive!) */}
              {showProductPanel && (
              <aside
                aria-label="Product List Browser"
                data-ssm-skip-enter="1"
                className="w-full lg:w-[390px] xl:w-[440px] shrink-0 h-[32vh] lg:h-auto min-h-0 flex flex-col bg-slate-50 border-t lg:border-t-0 lg:border-l border-zinc-300"
              >
                <div className="shrink-0 p-3 bg-white border-b border-zinc-200 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-zinc-900 flex items-center gap-1.5">
                      <Search className="w-3.5 h-3.5 text-blue-600" />
                      <span>List of Products</span>
                      <span className="text-[11px] font-mono font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                        Row #{targetRowIdx + 1}
                      </span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-mono text-zinc-500">
                        {panelMatches.length} shown
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowProductPanel(false)}
                        title="Hide product list (Esc)"
                        className="p-0.5 rounded text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Regular vs Master Switcher */}
                  <div className="grid grid-cols-2 gap-1 bg-zinc-100 p-1 rounded-xl border border-zinc-200 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => { setIncludeMasterSearch(false); setSuggestHighlightIdx(0); }}
                      className={`py-1.5 px-2 rounded-lg cursor-pointer transition ${
                        !includeMasterSearch ? 'bg-white text-zinc-900 shadow-2xs' : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      Regular Store ({regularProductsArr.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => { setIncludeMasterSearch(true); setSuggestHighlightIdx(0); }}
                      className={`py-1.5 px-2 rounded-lg cursor-pointer transition ${
                        includeMasterSearch ? 'bg-amber-100 text-amber-950 shadow-2xs' : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      + Master ({productsArr.length})
                    </button>
                  </div>

                  {/* Independent Side Panel Search */}
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2 pointer-events-none" />
                    <input
                      type="text"
                      data-ssm-skip-enter="1"
                      placeholder="Filter product list by SKU, name, brand..."
                      value={sideCatalogSearch}
                      onChange={(e) => {
                        setSideCatalogSearch(e.target.value);
                        setSuggestHighlightIdx(0);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          if (panelMatches.length > 0) {
                            const next = suggestHighlightIdx < panelMatches.length - 1 ? suggestHighlightIdx + 1 : 0;
                            setSuggestHighlightIdx(next);
                            scrollHighlightedIntoView(next);
                          }
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          if (panelMatches.length > 0) {
                            const prev = suggestHighlightIdx > 0 ? suggestHighlightIdx - 1 : panelMatches.length - 1;
                            setSuggestHighlightIdx(prev);
                            scrollHighlightedIntoView(prev);
                          }
                        } else if (e.key === 'Enter' && panelMatches[suggestHighlightIdx]) {
                          e.preventDefault();
                          e.stopPropagation();
                          handleSelectCatalogForRow(targetRowIdx, panelMatches[suggestHighlightIdx]);
                        }
                      }}
                      className="w-full pl-8 pr-7 py-1.5 bg-zinc-50 border border-zinc-300 rounded-lg text-xs font-medium text-zinc-900 focus:bg-white focus:outline-none focus:border-blue-600"
                    />
                    {sideCatalogSearch && (
                      <button
                        type="button"
                        onClick={() => setSideCatalogSearch('')}
                        className="absolute right-2 top-1.5 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Scrollable Non-Overlapping Product Cards */}
                <div ref={sideListRef} className="flex-1 min-h-0 overflow-y-auto divide-y divide-zinc-200/80">
                  {panelExactMissing && (
                    <button
                      type="button"
                      onClick={() => openRegisterProductForRow(targetRowIdx, false)}
                      className="w-full px-3.5 py-2.5 text-left bg-blue-50 hover:bg-blue-100 text-blue-900 text-xs font-bold flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="truncate">+ Register &quot;{trimmedPanelCode.toUpperCase()}&quot;</span>
                      <span className="px-2 py-0.5 bg-blue-600 text-white rounded text-[11px] shrink-0">New</span>
                    </button>
                  )}

                  {panelMatches.length === 0 ? (
                    <div className="p-6 text-center text-xs text-zinc-500 space-y-2">
                      <p>No matching products in {includeMasterSearch ? 'Master + Regular' : 'Regular Store'}.</p>
                      {!includeMasterSearch && (
                        <button
                          type="button"
                          onClick={() => setIncludeMasterSearch(true)}
                          className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold rounded-lg cursor-pointer"
                        >
                          Search Master Catalog Instead
                        </button>
                      )}
                    </div>
                  ) : (
                    panelMatches.map((prod, mIdx) => {
                      const prodMasterOnly = !Boolean(prod.isRegularlySold);
                      const prodMsp = Number(prod.msp ?? prod.tip ?? prod.ndp ?? 0);
                      const isHighlighted = suggestHighlightIdx === mIdx;
                      return (
                        <button
                          key={prod.partCode}
                          type="button"
                          data-side-item={mIdx}
                          onMouseEnter={() => setSuggestHighlightIdx(mIdx)}
                          onClick={() => handleSelectCatalogForRow(targetRowIdx, prod)}
                          className={`w-full px-3.5 py-2.5 text-left transition cursor-pointer flex flex-col gap-1 ${
                            isHighlighted
                              ? 'bg-blue-100/90 ring-1 ring-inset ring-blue-400'
                              : prodMasterOnly
                                ? 'bg-amber-50/40 hover:bg-amber-50'
                                : 'bg-white hover:bg-zinc-50'
                          }`}
                        >
                          {/* Row 1: SKU + Badges (left) | Price (right, NEVER overlaps!) */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex flex-wrap items-center gap-1">
                              <span className="font-mono font-bold text-xs text-blue-700 break-all">
                                {prod.partCode}
                              </span>
                              {prodMasterOnly && (
                                <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold shrink-0">
                                  Master
                                </span>
                              )}
                              {!prodMasterOnly && (
                                <span className="px-1.5 py-0.2 rounded bg-zinc-100 text-zinc-600 text-[10px] font-semibold shrink-0">
                                  {prod.gst}
                                </span>
                              )}
                            </div>

                            {prodMasterOnly ? (
                              <span className="font-mono font-extrabold text-xs text-amber-900 whitespace-nowrap shrink-0">
                                MSP ₹{formatExactCurrency(prodMsp)}
                              </span>
                            ) : (
                              <span className="font-mono font-black text-xs text-emerald-700 whitespace-nowrap shrink-0">
                                ₹{formatExactCurrency(prod.finalPriceWithTax || prod.mrp || 0)}
                              </span>
                            )}
                          </div>

                          {/* Row 2: Full readable description */}
                          <div className="text-xs text-zinc-700 font-medium leading-snug line-clamp-2">
                            {prod.description || '—'}
                          </div>

                          {/* Row 3: Optional metadata */}
                          {(prod.brand || prod.previousPartCodes?.length > 0 || prod.warranty) && (
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-zinc-500">
                              {prod.brand && <span className="font-semibold text-zinc-600">{prod.brand}</span>}
                              {prod.warranty && <span className="text-purple-700 font-semibold">• {prod.warranty}</span>}
                              {prod.previousPartCodes?.length > 0 && (
                                <span className="font-mono text-amber-800">• Old: {prod.previousPartCodes.join(', ')}</span>
                              )}
                            </div>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </aside>
              )}
            </form>
          </div>
        );
      })()}

      {/* Draft Preview Modal — opens directly over the editable bill BEFORE saving to DB */}
      {draftPreview && (() => {
        const previewInv = draftPreview.payload;
        const isEst = previewInv.docType === 'ESTIMATE';
        const showBank = (previewInv.includeBankDetails !== false) && hasBankConfigured;
        return (
          <div {...backdropCloseProps(closeDraftPreview)} className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/60 p-4 animate-pop print:hidden">
            <div className="bg-white rounded-2xl shadow-2xl border border-zinc-200 w-full max-w-3xl overflow-hidden flex flex-col max-h-[92vh]">
              <div className="px-6 py-3 border-b border-zinc-200 flex items-center justify-between gap-3 bg-zinc-50">
                <span className="font-bold text-zinc-900 text-xs flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-[11px] font-black uppercase bg-blue-100 text-blue-800 border border-blue-300">
                    PREVIEW • NOT SAVED
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[11px] font-black uppercase ${
                    isEst ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-zinc-900 text-white'
                  }`}>
                    {isEst ? 'ESTIMATE' : 'TAX INVOICE / BILL'}
                  </span>
                  <span className="font-mono">{previewInv.invoiceNumber || editingInvoiceNumber || (isEst ? 'NEW ESTIMATE' : 'NEW BILL')}</span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-preview-cancel-btn="1"
                    onClick={closeDraftPreview}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                        e.preventDefault();
                        e.stopPropagation();
                        document.querySelector('[data-preview-save-btn="1"]')?.focus();
                      } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
                        e.preventDefault();
                        e.stopPropagation();
                        closeDraftPreview();
                      }
                    }}
                    className="px-4 py-1.5 border border-zinc-300 bg-white hover:bg-zinc-100 text-zinc-800 text-xs font-bold rounded-lg cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    data-preview-save-btn="1"
                    disabled={isSavingBill}
                    onClick={handleConfirmDraftSave}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'Backspace') {
                        e.preventDefault();
                        e.stopPropagation();
                        document.querySelector('[data-preview-cancel-btn="1"]')?.focus();
                      } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
                        e.preventDefault();
                        e.stopPropagation();
                        handleConfirmDraftSave();
                      }
                    }}
                    className={`px-5 py-1.5 text-white text-xs font-extrabold rounded-lg shadow-xs cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 ${
                      isEst ? 'bg-amber-600 hover:bg-amber-700' : 'bg-zinc-900 hover:bg-zinc-800'
                    }`}
                  >
                    {isSavingBill
                      ? 'Saving...'
                      : editingInvoiceNumber
                        ? (isEst ? 'Update Estimate' : 'Update Bill')
                        : (isEst ? 'Save Estimate' : 'Save Bill')}
                  </button>
                </div>
              </div>

              <div className="p-8 overflow-y-auto space-y-5 text-xs">
                {renderInvoiceSheet(previewInv, isEst, showBank)}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Popup Prompt: Register New Part Number(s) Found in Estimate / Bill */}
      {newPartPrompt && (
        <div {...backdropCloseProps(() => setNewPartPrompt(null))} className="fixed inset-0 z-[65] flex items-center justify-center bg-zinc-950/60 p-4 animate-pop print:hidden">
          <div className="bg-white rounded-2xl shadow-2xl border border-zinc-200 w-full max-w-lg overflow-hidden flex flex-col max-h-[88vh]">
            <div className="px-5 py-4 bg-zinc-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center shrink-0">
                  <Plus className="w-4 h-4 text-white" />
                </div>
                <div>
                  <h4 className="text-sm font-black">Add New Part Number(s) to Catalog?</h4>
                  <p className="text-[11px] text-zinc-300">
                    These part numbers are not in your Master Catalog yet. Register them now or save on this {docType === 'ESTIMATE' ? 'Estimate' : 'Bill'} only.
                  </p>
                </div>
              </div>
              <button onClick={() => setNewPartPrompt(null)} className="text-zinc-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-2.5 overflow-y-auto text-xs">
              {newPartPrompt.items.map((np) => (
                <div key={np.idx} className="bg-zinc-50 border border-zinc-200 rounded-xl p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-mono font-black text-blue-700">{np.partCode}</div>
                    <div className="text-zinc-700 font-semibold truncate">{np.description || 'No description entered'}</div>
                    <div className="text-[11px] font-mono text-zinc-500 mt-0.5">
                      Rate: ₹{formatExactCurrency(np.rate)} • GST: {np.gst}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openRegisterProductForRow(np.idx, true)}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-[11px] flex items-center gap-1 shrink-0 cursor-pointer shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Product Details</span>
                  </button>
                </div>
              ))}
            </div>

            <div className="px-5 py-3.5 bg-zinc-50 border-t border-zinc-200 flex flex-wrap items-center justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setNewPartPrompt(null)}
                className="px-3.5 py-2 border border-zinc-200 rounded-xl font-semibold text-zinc-600 hover:bg-white cursor-pointer"
              >
                Back to Edit
              </button>
              <button
                type="button"
                disabled={isSavingBill}
                onClick={handleSkipNewPartsAndSave}
                className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white font-bold rounded-xl cursor-pointer"
              >
                Skip — Save {docType === 'ESTIMATE' ? 'Estimate' : 'Bill'} Only
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Owner-Only Catalog MRP / NDP Sync Prompt (#14) */}
      {catalogSyncPrompt && (
        <div {...backdropCloseProps(() => setCatalogSyncPrompt(null))} className="fixed inset-0 z-[65] flex items-center justify-center bg-zinc-950/60 p-4 animate-pop print:hidden">
          <div className="bg-white rounded-2xl shadow-2xl border border-zinc-200 w-full max-w-xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-4 bg-blue-950 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <div>
                  <h4 className="text-sm font-black">Update MRP in Main Catalog List?</h4>
                  <p className="text-[11px] text-blue-200">
                    You changed the rate of catalog part(s) while billing. Choose how to update your Master List:
                  </p>
                </div>
              </div>
              <button onClick={() => setCatalogSyncPrompt(null)} className="text-blue-200 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto text-xs">
              {catalogSyncPrompt.changes.map((chg, ci) => (
                <div key={chg.partCode} className="bg-zinc-50 border border-zinc-200 rounded-xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-blue-700 mr-2">{chg.partCode}</span>
                      <span className="font-semibold text-zinc-900">{chg.description}</span>
                    </div>
                    <div className="font-mono text-right shrink-0">
                      <span className="text-zinc-400 line-through mr-1.5">₹{formatExactCurrency(chg.oldRate)}</span>
                      <span className="font-black text-emerald-700">→ ₹{formatExactCurrency(chg.newRate)}</span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="flex items-center gap-2 p-2 rounded-lg border bg-white cursor-pointer border-zinc-200 hover:border-blue-400">
                      <input
                        type="radio"
                        name={`sync_${ci}`}
                        checked={chg.action === 'FIXED_PRICE'}
                        onChange={() => setCatalogSyncPrompt(prev => ({
                          ...prev,
                          changes: prev.changes.map((x, idx) => idx === ci ? { ...x, action: 'FIXED_PRICE' } : x)
                        }))}
                      />
                      <span className="font-bold text-zinc-900">
                        Update as Fixed MRP / Selling Price (₹{formatExactCurrency(chg.newRate)})
                      </span>
                    </label>

                    <label className="flex flex-wrap items-center gap-2 p-2 rounded-lg border bg-white cursor-pointer border-zinc-200 hover:border-blue-400">
                      <input
                        type="radio"
                        name={`sync_${ci}`}
                        checked={chg.action === 'SET_NDP'}
                        onChange={() => setCatalogSyncPrompt(prev => ({
                          ...prev,
                          changes: prev.changes.map((x, idx) => idx === ci ? { ...x, action: 'SET_NDP' } : x)
                        }))}
                      />
                      <span className="font-bold text-zinc-900">Update MRP &amp; Set NDP Cost:</span>
                      <div className="flex items-center gap-1 ml-auto">
                        <span className="text-zinc-500">NDP ₹</span>
                        <input
                          type="number"
                          step="any"
                          value={chg.customNdp}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (chg.action !== 'SET_NDP') {
                              setCatalogSyncPrompt(prev => ({
                                ...prev,
                                changes: prev.changes.map((x, idx) => idx === ci ? { ...x, action: 'SET_NDP' } : x)
                              }));
                            }
                          }}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCatalogSyncPrompt(prev => ({
                              ...prev,
                              changes: prev.changes.map((x, idx) => idx === ci ? { ...x, customNdp: val, action: 'SET_NDP' } : x)
                            }));
                          }}
                          className="w-24 px-2 py-1 bg-zinc-50 border border-zinc-300 rounded-lg font-mono font-bold text-right"
                        />
                      </div>
                    </label>

                    <label className="flex items-center gap-2 p-2 rounded-lg border bg-white cursor-pointer border-zinc-200 hover:border-zinc-400">
                      <input
                        type="radio"
                        name={`sync_${ci}`}
                        checked={chg.action === 'SKIP'}
                        onChange={() => setCatalogSyncPrompt(prev => ({
                          ...prev,
                          changes: prev.changes.map((x, idx) => idx === ci ? { ...x, action: 'SKIP' } : x)
                        }))}
                      />
                      <span className="font-semibold text-zinc-600">Only apply on this Bill (Do NOT change Main Catalog)</span>
                    </label>
                  </div>
                </div>
              ))}
            </div>

            <div className="px-5 py-3.5 bg-zinc-50 border-t border-zinc-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCatalogSyncPrompt(null)}
                className="px-4 py-2 border border-zinc-200 rounded-xl font-semibold text-zinc-600 cursor-pointer"
              >
                Back to Edit
              </button>
              <button
                type="button"
                disabled={isSavingBill}
                onClick={handleConfirmCatalogSyncAndSaveBill}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>{isSavingBill ? 'Saving...' : 'Confirm & Save Bill'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      </div>

      {/* Printable Estimate / Tax Bill Modal View */}
      {activePrintInvoice && (() => {
        const isEst = isDocEstimate(activePrintInvoice);
        const showBank = (activePrintInvoice.includeBankDetails !== false) && hasBankConfigured;
        return (
          <div {...backdropCloseProps(closeActivePrintInvoice)} className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 animate-pop print-modal-root">
            <div className="bg-white rounded-2xl shadow-2xl border border-zinc-200 w-full max-w-3xl overflow-hidden flex flex-col max-h-[92vh] print-modal-card">
              <div className="no-print px-6 py-3 border-b border-zinc-100 flex items-center justify-between bg-zinc-50">
                <span className="font-bold text-zinc-900 text-xs flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded text-[11px] font-black uppercase ${
                    isEst ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-zinc-900 text-white'
                  }`}>
                    {isEst ? 'ESTIMATE' : 'TAX INVOICE / BILL'}
                  </span>
                  <span>{activePrintInvoice.invoiceNumber}</span>
                </span>
                <div className="flex items-center gap-2">
                  {!activePrintInvoice._archiveFy && (
                    <button
                      onClick={() => {
                        const target = activePrintInvoice;
                        openedFromExternalRef.current = false;
                        setActivePrintInvoice(null);
                        openEditInvoice(target);
                      }}
                      className="px-3 py-1.5 border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-800 text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                  )}
                  <button
                    onClick={() => exportAsPdf(`${isEst ? 'Estimate' : 'Bill'}_${activePrintInvoice.invoiceNumber}.pdf`)}
                    className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" /> Save PDF
                  </button>
                  <button
                    onClick={() => previewOrPrint(`${isEst ? 'ESTIMATE' : 'BILL'}_${activePrintInvoice.invoiceNumber}`)}
                    className="px-3.5 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print Preview
                  </button>
                  <button
                    onClick={closeActivePrintInvoice}
                    className="text-zinc-400 hover:text-zinc-700 p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-8 print:p-2 overflow-y-auto space-y-5 text-xs print:text-[13px] printable-slip print-modal-body">
                {renderInvoiceSheet(activePrintInvoice, isEst, showBank)}
              </div>
            </div>
          </div>
        );
      })()}

      <AddProductModal
        isOpen={Boolean(registerProductModal)}
        onClose={() => setRegisterProductModal(null)}
        existingBrands={allUniqueBrands}
        settings={settings}
        initialValues={registerProductModal?.initialValues || null}
        onProductAdded={handleBillProductAdded}
      />

      <ExcelImportModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        mode="bill"
        onImportSuccess={() => {
          loadInvoices();
          if (onCatalogUpdated) onCatalogUpdated();
        }}
      />

      <PhotoToBillModal
        isOpen={showPhotoBillModal}
        onClose={() => setShowPhotoBillModal(false)}
        onLoadIntoBill={handleLoadPhotoExtractedIntoBill}
        allProducts={allProducts}
      />

      <VoiceBillingAssistant
        isOpen={showVoiceBillModal}
        onClose={() => setShowVoiceBillModal(false)}
        onLoadIntoBill={handleLoadPhotoExtractedIntoBill}
        onCatalogUpdated={onCatalogUpdated}
        allProducts={allProducts}
        settings={settings}
      />

      <ImportToRegularModal
        isOpen={Boolean(regularImportTarget)}
        partCodes={regularImportTarget?.partCodes || []}
        initialBrand={regularImportTarget?.initialBrand || ''}
        existingBrands={allUniqueBrands}
        products={allProducts}
        settings={settings}
        onClose={() => setRegularImportTarget(null)}
        onSuccess={async () => {
          if (onCatalogUpdated) await onCatalogUpdated();
        }}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(invoiceToDelete)}
        title="Delete Estimate / Bill"
        message={`Are you sure you want to permanently delete ${invoiceToDelete}? This action cannot be undone.`}
        confirmText="Yes, Delete"
        cancelText="Cancel"
        type="danger"
        onConfirm={executeDeleteInvoice}
        onCancel={() => setInvoiceToDelete(null)}
      />

      <UnsavedChangesModal
        isOpen={showBillUnsavedModal}
        title={docType === 'ESTIMATE' ? 'Unsaved Estimate Changes' : 'Unsaved Bill Changes'}
        message={`Save your ${docType === 'ESTIMATE' ? 'estimate' : 'bill'} for ${customerName.trim() || 'Walk-in'} before closing?`}
        saving={isSavingBill}
        onSave={() => {
          setShowBillUnsavedModal(false);
          if (formRef.current && typeof formRef.current.requestSubmit === 'function') {
            formRef.current.requestSubmit();
          }
        }}
        onDiscard={() => {
          setShowBillUnsavedModal(false);
          setDraftPreview(null);
          setShowNewModal(false);
        }}
        onKeepEditing={() => setShowBillUnsavedModal(false)}
      />

    </div>
  );
}
