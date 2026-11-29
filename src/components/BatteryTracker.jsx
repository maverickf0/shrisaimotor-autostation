import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  BatteryCharging, Plus, Search, ShieldCheck, User, Phone, X, Tag, RefreshCw,
  FileCheck2, ShieldAlert, Printer, Edit3, FileSpreadsheet, ArrowUp, ArrowDown,
  Calculator, SlidersHorizontal, Trash2, MapPin, Check, ChevronDown, Archive
} from 'lucide-react';
import {
  fetchBatterySalesApi,
  recordBatterySaleApi,
  updateBatterySaleApi,
  deleteBatterySaleApi,
  claimBatteryWarrantyApi,
  exportBatteryExcelApi,
  updateGlobalSettings,
  searchArchivesApi
} from '../api';
import ConfirmModal from './ConfirmModal';
import ExideClaimSheet from './ExideClaimSheet';
import { previewOrPrint } from '../utils/printHelper';
import { backdropCloseProps } from '../utils/modalHelper';

const CHALAN_FIELDS = [
  { key: 'billNumber', label: 'Bill Number', sortable: true },
  { key: 'chalanNumber', label: 'Chalan Number', sortable: true },
  { key: 'saleDate', label: 'Sale Date', sortable: true },
  { key: 'customerName', label: 'Name', sortable: true },
  { key: 'customerAddress', label: 'Address', sortable: false },
  { key: 'customerPhone', label: 'Mobile Number', sortable: false },
  { key: 'batteryFitment', label: 'Battery Fitment', sortable: true },
  { key: 'batteryModel', label: 'Battery Model', sortable: true },
  { key: 'serialNumber', label: 'Battery Serial No.', sortable: true },
  { key: 'warranty', label: 'Warranty', sortable: false },
  { key: 'freePeriod', label: 'Free Period (FOC)', sortable: false },
  { key: 'prorataPeriod', label: 'Pro-Rata Period & Stage', sortable: false },
  { key: 'paidAmount', label: 'Paid Amount (₹)', sortable: true },
  { key: 'replacementBattery', label: 'Replacement Battery (AH / S/N / Amt)', sortable: false },
  { key: 'status', label: 'Status', sortable: true }
];

const DEFAULT_FIELD_ORDER = [
  'billNumber', 'chalanNumber', 'saleDate', 'customerName', 'customerAddress',
  'customerPhone', 'batteryFitment', 'batteryModel', 'serialNumber', 'warranty',
  'freePeriod', 'prorataPeriod', 'paidAmount', 'replacementBattery'
];

// Official Exide India Pro-Rata Discount Chart Tiers (% Discount on Prevailing MRP on Claim Date)
const DEFAULT_EXIDE_CHARTS = [
  {
    id: 'EPIQ_42F_35P',
    label: 'Exide EPIQ (42F + 35P = 77M)',
    prefixes: ['EPIQ'],
    freeMonths: 42,
    prorataMonths: 35,
    totalMonths: 77,
    slabs: [
      { fromMonth: 43, toMonth: 45, discountPct: 40 },
      { fromMonth: 46, toMonth: 48, discountPct: 35 },
      { fromMonth: 49, toMonth: 51, discountPct: 30 },
      { fromMonth: 52, toMonth: 55, discountPct: 25 },
      { fromMonth: 56, toMonth: 60, discountPct: 20 },
      { fromMonth: 61, toMonth: 77, discountPct: 15 }
    ]
  },
  {
    id: 'MATRIX_36F_36P',
    label: 'Exide Matrix (36F + 36P = 72M)',
    prefixes: ['MT', 'MATRIX'],
    freeMonths: 36,
    prorataMonths: 36,
    totalMonths: 72,
    slabs: [
      { fromMonth: 37, toMonth: 39, discountPct: 40 },
      { fromMonth: 40, toMonth: 42, discountPct: 35 },
      { fromMonth: 43, toMonth: 45, discountPct: 30 },
      { fromMonth: 46, toMonth: 48, discountPct: 25 },
      { fromMonth: 49, toMonth: 54, discountPct: 20 },
      { fromMonth: 55, toMonth: 72, discountPct: 15 }
    ]
  },
  {
    id: 'MILEAGE_30F_30P',
    label: 'Exide Mileage (30F + 30P = 60M)',
    prefixes: ['ML', 'MILEAGE'],
    freeMonths: 30,
    prorataMonths: 30,
    totalMonths: 60,
    slabs: [
      { fromMonth: 31, toMonth: 33, discountPct: 40 },
      { fromMonth: 34, toMonth: 36, discountPct: 30 },
      { fromMonth: 37, toMonth: 39, discountPct: 25 },
      { fromMonth: 40, toMonth: 42, discountPct: 20 },
      { fromMonth: 43, toMonth: 60, discountPct: 15 }
    ]
  },
  {
    id: 'EEZY_XPLORE_24F_24P',
    label: 'Exide Eezy / Xplore (24F + 24P = 48M)',
    prefixes: ['EY', 'EEZY', '12XL', 'XLTZ', 'XPLORE'],
    freeMonths: 24,
    prorataMonths: 24,
    totalMonths: 48,
    slabs: [
      { fromMonth: 25, toMonth: 27, discountPct: 50 },
      { fromMonth: 28, toMonth: 30, discountPct: 45 },
      { fromMonth: 31, toMonth: 33, discountPct: 40 },
      { fromMonth: 34, toMonth: 36, discountPct: 30 },
      { fromMonth: 37, toMonth: 39, discountPct: 25 },
      { fromMonth: 40, toMonth: 42, discountPct: 20 },
      { fromMonth: 43, toMonth: 48, discountPct: 15 }
    ]
  },
  {
    id: 'XPRESS_JK_24F_18P',
    label: 'Exide Xpress / Jai Kisan (24F + 18P = 42M)',
    prefixes: ['XP', 'KJ', 'JK', 'XPRESS', 'JAI'],
    freeMonths: 24,
    prorataMonths: 18,
    totalMonths: 42,
    slabs: [
      { fromMonth: 25, toMonth: 27, discountPct: 40 },
      { fromMonth: 28, toMonth: 30, discountPct: 30 },
      { fromMonth: 31, toMonth: 33, discountPct: 25 },
      { fromMonth: 34, toMonth: 36, discountPct: 20 },
      { fromMonth: 37, toMonth: 42, discountPct: 15 }
    ]
  },
  {
    id: 'DRIVE_18F_18P',
    label: 'Exide Drive / Xplore 36M (18F + 18P = 36M)',
    prefixes: ['DRIVE', 'BIKERZ'],
    freeMonths: 18,
    prorataMonths: 18,
    totalMonths: 36,
    slabs: [
      { fromMonth: 19, toMonth: 21, discountPct: 50 },
      { fromMonth: 22, toMonth: 24, discountPct: 45 },
      { fromMonth: 25, toMonth: 27, discountPct: 35 },
      { fromMonth: 28, toMonth: 30, discountPct: 25 },
      { fromMonth: 31, toMonth: 33, discountPct: 20 },
      { fromMonth: 34, toMonth: 36, discountPct: 15 }
    ]
  },
  {
    id: 'RIDE_12F_12P',
    label: 'Exide Ride (12F + 12P = 24M)',
    prefixes: ['RIDE'],
    freeMonths: 12,
    prorataMonths: 12,
    totalMonths: 24,
    slabs: [
      { fromMonth: 13, toMonth: 15, discountPct: 40 },
      { fromMonth: 16, toMonth: 18, discountPct: 30 },
      { fromMonth: 19, toMonth: 21, discountPct: 20 },
      { fromMonth: 22, toMonth: 24, discountPct: 15 }
    ]
  }
];

const getTodayDmy = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

const parseDmyToDateObj = (str) => {
  const s = String(str || '').trim();
  const m = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
  if (m) {
    let y = Number(m[3]);
    if (y < 100) y += 2000;
    return new Date(y, Number(m[2]) - 1, Number(m[1]), 12, 0, 0);
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? new Date() : d;
};

const parseWarrantyString = (rawStr) => {
  const s = String(rawStr || '').trim();
  if (!s) return { freeMonths: 24, totalMonths: 24, prorataMonths: 0, convention: 'FREE_PLUS_PRORATA' };
  const fp = s.match(/(\d+)\s*[FM]\s*\+\s*(\d+)\s*P?/i);
  if (fp) {
    const free = Number(fp[1]);
    const pro = Number(fp[2]);
    return { freeMonths: free, totalMonths: free + pro, prorataMonths: pro, convention: 'FREE_PLUS_PRORATA' };
  }
  const gp = s.match(/(\d+)\s*G\s*\+\s*(\d+)\s*P?/i);
  if (gp) {
    const tot = Number(gp[1]);
    const pro = Number(gp[2]);
    return { freeMonths: Math.max(0, tot - pro), totalMonths: tot, prorataMonths: pro, convention: 'TOTAL_INCLUDES_PRORATA' };
  }
  const combo = s.match(/(\d+)\s*\+\s*(\d+)/);
  if (combo) {
    const free = Number(combo[1]);
    const pro = Number(combo[2]);
    return { freeMonths: free, totalMonths: free + pro, prorataMonths: pro, convention: 'FREE_PLUS_PRORATA' };
  }
  const single = s.match(/(\d+)/);
  const tot = single ? Number(single[1]) : 24;
  return { freeMonths: tot, totalMonths: tot, prorataMonths: 0, convention: 'FREE_PLUS_PRORATA' };
};

const matchExideChartForModel = (batteryModel = '', freeMonths = 0, prorataMonths = 0, charts = DEFAULT_EXIDE_CHARTS) => {
  const modelUpper = String(batteryModel || '').trim().toUpperCase();
  if (modelUpper) {
    const byPrefix = charts.find(c =>
      c.prefixes.some(px => modelUpper.startsWith(px) || modelUpper.includes(px))
    );
    if (byPrefix && (freeMonths === 0 || (byPrefix.freeMonths === freeMonths && byPrefix.prorataMonths === prorataMonths))) {
      return byPrefix;
    }
  }
  const byMonths = charts.find(c => c.freeMonths === freeMonths && c.prorataMonths === prorataMonths);
  if (byMonths) return byMonths;
  if (modelUpper) {
    const fallbackPrefix = charts.find(c =>
      c.prefixes.some(px => modelUpper.startsWith(px) || modelUpper.includes(px))
    );
    if (fallbackPrefix) return fallbackPrefix;
  }
  return null;
};

const evaluateBatteryWarranty = ({
  saleDateStr,
  claimDateObj = new Date(),
  warrantyStr = '',
  batteryModel = '',
  prevailingMrp = 0,
  charts = DEFAULT_EXIDE_CHARTS,
  explicitFreeMonths,
  explicitProRataMonths,
  explicitConvention,
  calcMethod = 'EXIDE_CHART' // 'EXIDE_CHART' | 'LINEAR'
}) => {
  const parsed = parseWarrantyString(warrantyStr);
  let freeM = explicitFreeMonths !== undefined ? Number(explicitFreeMonths) : parsed.freeMonths;
  let proM = explicitProRataMonths !== undefined ? Number(explicitProRataMonths) : parsed.prorataMonths;
  const totalM = explicitConvention === 'TOTAL_INCLUDES_PRORATA'
    ? Math.max(1, Number(explicitFreeMonths) || parsed.totalMonths)
    : Math.max(1, freeM + proM);
  if (explicitConvention === 'TOTAL_INCLUDES_PRORATA') {
    freeM = Math.max(0, totalM - proM);
  }

  const sDate = parseDmyToDateObj(saleDateStr);
  const diffMs = Math.max(0, claimDateObj.getTime() - sDate.getTime());
  const daysUsed = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const monthsUsedExact = daysUsed / 30.4375;
  // Exide counts running month (Month 1 = days 0..30, etc.)
  const runningMonth = Math.max(1, Math.ceil(Math.max(0.01, monthsUsedExact)));

  const matchedChart = matchExideChartForModel(batteryModel, freeM, proM, charts);

  let stage = 'EXPIRED';
  let discountPct = 0;
  let matchedSlab = null;
  let usedChartLabel = matchedChart ? matchedChart.label : 'Straight-Line Pro-Rata';

  if (proM <= 0 && monthsUsedExact <= totalM) {
    stage = 'FREE_REPLACEMENT';
    discountPct = 100;
  } else if (monthsUsedExact <= freeM) {
    stage = 'FREE_REPLACEMENT';
    discountPct = 100;
  } else if (monthsUsedExact <= totalM) {
    stage = 'PRORATA';
    if (calcMethod === 'EXIDE_CHART' && matchedChart) {
      matchedSlab = matchedChart.slabs.find(sl => runningMonth >= sl.fromMonth && runningMonth <= sl.toMonth)
        || matchedChart.slabs[matchedChart.slabs.length - 1];
      discountPct = matchedSlab ? Number(matchedSlab.discountPct) : 15;
    } else {
      usedChartLabel = 'Straight-Line Usage Formula';
      const usedRatio = Math.min(1, monthsUsedExact / totalM);
      discountPct = Number(((1 - usedRatio) * 100).toFixed(1));
    }
  }

  const mrpVal = Number(prevailingMrp) || 0;
  const discountAmount = stage === 'EXPIRED' ? 0 : Number(((mrpVal * discountPct) / 100).toFixed(2));
  const customerPayable = stage === 'FREE_REPLACEMENT'
    ? 0
    : stage === 'EXPIRED'
      ? mrpVal
      : Number(Math.max(0, mrpVal - discountAmount).toFixed(2));

  return {
    freeMonths: freeM,
    prorataMonths: proM,
    totalMonths: totalM,
    daysUsed,
    monthsUsedExact: Number(monthsUsedExact.toFixed(1)),
    runningMonth,
    stage,
    discountPct,
    discountAmount,
    customerPayable,
    matchedChart,
    matchedSlab,
    usedChartLabel
  };
};

const formatRs = (val) => {
  const n = Number(val) || 0;
  return n.toLocaleString('en-IN', { minimumFractionDigits: n % 1 !== 0 ? 2 : 0, maximumFractionDigits: 2 });
};

const BATTERY_DESC_KW_RE = /\b(battery|batteries|vrla|tubular|iups|nxt\s*plus|epiq|mileage|eezy|xpress|jai\s*kisan|eride|xplore|invamaster|powersafe|safepower)\b/i;

// Strictly include ONLY battery items in the Battery Model selector (never unrelated tractor/auto spares)
const isBatteryCatalogProduct = (p) => {
  if (!p) return false;
  if (String(p.warranty || '').trim().length > 0) return true;
  if (String(p.hsn || '').trim().startsWith('8507')) return true;
  return BATTERY_DESC_KW_RE.test(String(p.description || ''));
};

function BatteryModelAutocomplete({
  value,
  onChangeValue,
  onPickOption,
  options = [],
  placeholder = 'Type to search battery model (e.g. XP880, MLDIN50)...',
  saveToCustomList,
  onToggleSaveCustom,
  compact = false
}) {
  const [isOpen, setIsOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const filtered = useMemo(() => {
    const q = String(value || '').trim().toLowerCase();
    if (!q) return options.slice(0, 80);
    const tokens = q.split(/\s+/).filter(Boolean);
    return options
      .filter((opt) => {
        const hay = `${opt.name} ${opt.description || ''} ${opt.brand || ''} ${opt.warranty || ''} ${opt.capacityAh || ''}`.toLowerCase();
        return tokens.every((t) => hay.includes(t));
      })
      .slice(0, 80);
  }, [options, value]);

  const trimmed = String(value || '').trim();
  const hasExactMatch = trimmed && options.some((o) => o.name.toLowerCase() === trimmed.toLowerCase());

  return (
    <div ref={wrapRef} className="relative">
      <div className="relative flex items-center">
        <Search className={`w-3.5 h-3.5 text-zinc-400 absolute left-2.5 pointer-events-none ${compact ? '' : 'left-3'}`} />
        <input
          type="text"
          value={value || ''}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            onChangeValue(e.target.value);
            setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setIsOpen(false);
          }}
          placeholder={placeholder}
          autoComplete="off"
          className={
            compact
              ? 'w-full border border-zinc-300 focus:border-amber-500 rounded-xl pl-8 pr-12 py-1.5 font-semibold text-zinc-900 bg-white'
              : 'w-full bg-zinc-50 border border-zinc-300 focus:border-amber-500 focus:bg-white rounded-xl pl-9 pr-14 py-2 font-bold text-zinc-900'
          }
        />
        <div className="absolute right-2 flex items-center gap-0.5">
          {value && (
            <button
              type="button"
              onClick={() => {
                onChangeValue('');
                setIsOpen(true);
              }}
              title="Clear battery model"
              className="p-1 text-zinc-400 hover:text-zinc-700 rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsOpen((o) => !o)}
            title="Show battery models"
            className="p-1 text-zinc-500 hover:text-zinc-800 rounded"
          >
            <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="absolute left-0 right-0 mt-1 bg-white border border-zinc-200 rounded-xl shadow-xl z-50 max-h-60 overflow-y-auto">
          <div className="px-3 py-1.5 bg-zinc-50 border-b border-zinc-100 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-zinc-500 sticky top-0">
            <span>{trimmed ? `${filtered.length} matching battery model${filtered.length === 1 ? '' : 's'}` : `${options.length} Battery Models Only`}</span>
            <button type="button" onClick={() => setIsOpen(false)} className="text-zinc-400 hover:text-zinc-700">Close</button>
          </div>
          {filtered.length === 0 ? (
            <div className="p-3 text-xs text-zinc-500">
              No saved or list battery matched <strong className="text-zinc-800">"{trimmed}"</strong>. Keep typing to use it as a custom battery model.
            </div>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {filtered.map((opt) => (
                <li key={opt.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onPickOption(opt);
                      setIsOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-amber-50 transition-colors flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-zinc-900 text-xs">{opt.name}</span>
                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${opt.isCustom ? 'bg-amber-100 text-amber-800' : 'bg-blue-50 text-blue-700'}`}>
                          {opt.isCustom ? 'Custom' : 'List'}
                        </span>
                        {opt.warranty && (
                          <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                            {opt.warranty}
                          </span>
                        )}
                      </div>
                      {(opt.brand || opt.description) && (
                        <div className="text-[11px] text-zinc-500 truncate mt-0.5">
                          {opt.brand}{opt.brand && opt.description ? ' · ' : ''}{opt.description}
                        </div>
                      )}
                    </div>
                    {(opt.paidAmount || opt.mrp) ? (
                      <span className="text-xs font-mono font-bold text-zinc-700 shrink-0">
                        ₹{formatRs(opt.paidAmount || opt.mrp)}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {onToggleSaveCustom && trimmed && !hasExactMatch && (
        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-600 cursor-pointer mt-1.5">
          <input
            type="checkbox"
            checked={Boolean(saveToCustomList)}
            onChange={(e) => onToggleSaveCustom(e.target.checked)}
          />
          <span>Save "{trimmed}" to Custom Battery Model List for reuse</span>
        </label>
      )}
    </div>
  );
}

export default function BatteryTracker({
  branchDetails = {},
  allProducts = {},
  settings = {},
  onRefreshData,
  activeSubView,
  onSubViewChange
}) {
  const [localSubView, setLocalSubView] = useState('register'); // 'register' | 'calculator' | 'claims'
  const subView = activeSubView || localSubView;
  const setSubView = (nextView) => {
    setLocalSubView(nextView);
    if (onSubViewChange) onSubViewChange(nextView);
  };
  const [showProrataList, setShowProrataList] = useState(false);
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [includeArchived, setIncludeArchived] = useState(true);
  const [archivedSales, setArchivedSales] = useState([]);
  const [filterField, setFilterField] = useState('ALL'); // Particular field filter: 'ALL', 'customerName', 'warranty', etc.
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [claimStatusSubFilter, setClaimStatusSubFilter] = useState('ALL'); // 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'
  const [sortBy, setSortBy] = useState('saleDate_desc');

  // Ordered visible columns (persisted in settings.batteryChalanColumns)
  const ensureFreeProCols = (cols) => {
    const base = Array.isArray(cols) && cols.length > 0 ? [...cols] : [...DEFAULT_FIELD_ORDER];
    if (!base.includes('freePeriod') && !base.includes('prorataPeriod')) {
      const wIdx = base.indexOf('warranty');
      const insertAt = wIdx !== -1 ? wIdx + 1 : base.length;
      base.splice(insertAt, 0, 'freePeriod', 'prorataPeriod');
    }
    return base;
  };
  const [selectedFieldsOrder, setSelectedFieldsOrder] = useState(() => ensureFreeProCols(settings?.batteryChalanColumns));
  const [showFieldsConfigModal, setShowFieldsConfigModal] = useState(false);

  // Editable Exide Pro-Rata Discount Charts (persisted in localStorage)
  const [exideCharts, setExideCharts] = useState(() => {
    try {
      const raw = localStorage.getItem('ssm_exide_prorata_charts_v1');
      return raw ? JSON.parse(raw) : DEFAULT_EXIDE_CHARTS;
    } catch {
      return DEFAULT_EXIDE_CHARTS;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('ssm_exide_prorata_charts_v1', JSON.stringify(exideCharts));
    } catch (_) {}
  }, [exideCharts]);

  // Modals
  const [showNewModal, setShowNewModal] = useState(false);
  const [detailModalSale, setDetailModalSale] = useState(null);
  const [isEditingDetail, setIsEditingDetail] = useState(false);
  const [editDraft, setEditDraft] = useState(null);
  const [printChalanSale, setPrintChalanSale] = useState(null);
  const [deleteTargetSaleId, setDeleteTargetSaleId] = useState(null);
  const [claimTarget, setClaimTarget] = useState(null);
  const [claimNotes, setClaimNotes] = useState('');
  const [claimDecisionStatus, setClaimDecisionStatus] = useState('PENDING'); // 'PENDING' | 'APPROVED' | 'REJECTED'
  const [claimTicketNo, setClaimTicketNo] = useState('');
  const [claimReplSerial, setClaimReplSerial] = useState('');
  const [claimReplSaleDate, setClaimReplSaleDate] = useState('');
  const [claimRecordStatus, setClaimRecordStatus] = useState('CLAIMED'); // 'CLAIMED' | 'ACTIVE'
  const [addingSiblingSerial, setAddingSiblingSerial] = useState('');
  const [showAddSiblingBox, setShowAddSiblingBox] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [selectedSaleIds, setSelectedSaleIds] = useState(new Set());
  const [showBulkDeleteChalansConfirm, setShowBulkDeleteChalansConfirm] = useState(false);

  // Compute auto-incrementing next Bill # (E-1, E-2...) and Chalan # (CH-1, CH-2...)
  const getNextAutoCode = (list, field, prefix) => {
    let maxNum = 0;
    const esc = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`^${esc}(\\d+)$`, 'i');
    (list || []).forEach(row => {
      const m = String(row?.[field] || '').trim().match(re);
      if (m) {
        const n = Number(m[1]);
        if (!Number.isNaN(n) && n > maxNum) maxNum = n;
      }
    });
    return `${prefix}${maxNum + 1}`;
  };

  const emptyBatteryUnitDraft = () => ({
    unitId: null,
    batteryModel: '',
    saveModelToCustomList: true,
    brand: 'Exide',
    capacityAh: '',
    serialNumber: '',
    warranty: '45G + 20P',
    paidAmount: '',
    mrp: '',
    replacementBatteryAh: '',
    replacementBatterySerial: '',
    replacementBatterySaleDate: '',
    replacementBatteryAmount: '',
    status: 'ACTIVE',
    exideTicketNo: '',
    claimStatus: 'NONE',
    claimNotes: ''
  });

  // New Chalan Form State (1 Chalan can contain 1 or more Battery Units)
  const emptyForm = (currentList = sales) => ({
    billNumber: getNextAutoCode(currentList, 'billNumber', 'E-'),
    chalanNumber: getNextAutoCode(currentList, 'chalanNumber', 'CH-'),
    saleDate: getTodayDmy(), // Manual DD/MM/YYYY, NO calendar picker
    customerName: '',
    customerAddress: '',
    customerPhone: '',
    batteryFitment: (settings?.batteryFitments && settings.batteryFitments[0]) || 'Tractor',
    customFitmentInput: '',
    batteries: [emptyBatteryUnitDraft()]
  });
  const [formState, setFormState] = useState(emptyForm);

  // Pro-Rata Calculator State
  const [calcModel, setCalcModel] = useState('');
  const [calcMrp, setCalcMrp] = useState('8950');
  const [calcSaleDate, setCalcSaleDate] = useState('01/01/2024');
  const [calcClaimDate, setCalcClaimDate] = useState(getTodayDmy());
  const [calcFreeMonths, setCalcFreeMonths] = useState('24');
  const [calcProrataMonths, setCalcProrataMonths] = useState('18');
  const [calcConvention, setCalcConvention] = useState('FREE_PLUS_PRORATA'); // 'FREE_PLUS_PRORATA' | 'TOTAL_INCLUDES_PRORATA'
  const [calcMethod, setCalcMethod] = useState('EXIDE_CHART'); // 'EXIDE_CHART' | 'LINEAR'
  const [calcShowChartEditor, setCalcShowChartEditor] = useState(false);

  useEffect(() => {
    loadSales();
  }, []);

  useEffect(() => {
    if (Array.isArray(settings?.batteryChalanColumns) && settings.batteryChalanColumns.length > 0) {
      setSelectedFieldsOrder(ensureFreeProCols(settings.batteryChalanColumns));
    }
  }, [settings?.batteryChalanColumns]);

  const loadSales = async () => {
    setLoading(true);
    try {
      const res = await fetchBatterySalesApi();
      if (res && res.success) {
        setSales(res.sales || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Combine saved custom battery models + ONLY battery items from Parts & Spares List Page
  const modelCatalogOptions = useMemo(() => {
    const seenNames = new Set();
    const savedCustom = Array.isArray(settings?.batteryModels) ? settings.batteryModels : [];
    const customOpts = [];
    savedCustom.forEach((m) => {
      const name = String(m?.name || '').trim();
      if (!name || seenNames.has(name.toLowerCase())) return;
      seenNames.add(name.toLowerCase());
      customOpts.push({
        id: `CUST:${name}`,
        isCustom: true,
        name,
        description: '',
        brand: 'Exide',
        warranty: m.warranty || '',
        mrp: m.mrp || '',
        paidAmount: '',
        capacityAh: m.capacityAh || ''
      });
    });

    const batteryProducts = Object.values(allProducts || {}).filter(isBatteryCatalogProduct);
    batteryProducts.sort((a, b) => String(a.partCode || '').localeCompare(String(b.partCode || '')));

    const fromCatalog = [];
    batteryProducts.forEach((p) => {
      const name = String(p.partCode || '').trim();
      if (!name || seenNames.has(name.toLowerCase())) return;
      seenNames.add(name.toLowerCase());
      fromCatalog.push({
        id: `CAT:${name}`,
        isCustom: false,
        name,
        description: p.description || '',
        brand: p.brand || 'Exide',
        warranty: p.warranty || '',
        mrp: p.mrp || 0,
        paidAmount: p.finalPriceWithTax || p.mrp || '',
        capacityAh: p.customFields ? Object.values(p.customFields)[0] || '' : ''
      });
    });

    return [...customOpts, ...fromCatalog];
  }, [settings?.batteryModels, allProducts]);

  const fitmentOptions = useMemo(() => {
    const base = Array.isArray(settings?.batteryFitments) && settings.batteryFitments.length > 0
      ? settings.batteryFitments
      : ['Tractor', 'Car / SUV', 'Truck / Commercial', '2-Wheeler', 'Inverter / Home UPS', 'E-Rickshaw'];
    return Array.from(new Set(base));
  }, [settings?.batteryFitments]);

  const handleSelectModelOption = (optOrName, isEdit = false, unitIdx = 0) => {
    const setter = isEdit ? setEditDraft : setFormState;
    const found = typeof optOrName === 'object' && optOrName !== null
      ? optOrName
      : modelCatalogOptions.find(o => o.id === optOrName || o.name === optOrName);

    setter(prev => {
      const baseUnits = Array.isArray(prev.batteries) && prev.batteries.length > 0
        ? prev.batteries
        : [{ ...emptyBatteryUnitDraft(), ...prev }];
      const nextUnits = baseUnits.map((u, idx) => {
        if (idx !== unitIdx) return u;
        if (!found) {
          return { ...u, batteryModel: String(optOrName || '') };
        }
        return {
          ...u,
          batteryModel: found.name,
          brand: found.brand || u.brand,
          warranty: found.warranty || u.warranty,
          capacityAh: found.capacityAh || u.capacityAh,
          mrp: found.mrp || u.mrp,
          paidAmount: found.paidAmount || u.paidAmount || ''
        };
      });
      return { ...prev, batteries: nextUnits };
    });
  };

  const updateFormBatteryUnit = (unitIdx, patch) => {
    setFormState(prev => ({
      ...prev,
      batteries: (prev.batteries || []).map((u, idx) => (idx === unitIdx ? { ...u, ...patch } : u))
    }));
  };

  const updateEditDraftBatteryUnit = (unitIdx, patch) => {
    setEditDraft(prev => ({
      ...prev,
      batteries: (prev.batteries || []).map((u, idx) => (idx === unitIdx ? { ...u, ...patch } : u))
    }));
  };

  const handleRegisterBattery = async (e) => {
    e.preventDefault();
    const rawUnits = Array.isArray(formState.batteries) ? formState.batteries : [];
    const cleanedUnits = rawUnits
      .filter(u => String(u.serialNumber || '').trim() || String(u.batteryModel || '').trim())
      .map(u => {
        const resolvedModel = String(u.batteryModel || '').trim() || 'Custom Battery';
        const isExistingModel = modelCatalogOptions.some(m => m.name.toLowerCase() === resolvedModel.toLowerCase());
        const parsedW = parseWarrantyString(u.warranty);
        return {
          batteryModel: resolvedModel,
          saveModelToCustomList: Boolean(resolvedModel && !isExistingModel && u.saveModelToCustomList),
          brand: u.brand || 'Exide',
          capacityAh: u.capacityAh || '',
          serialNumber: String(u.serialNumber || '').trim().toUpperCase(),
          warranty: String(u.warranty || '').trim(),
          warrantyMonths: parsedW.totalMonths,
          proRataMonths: parsedW.prorataMonths,
          paidAmount: Number(u.paidAmount) || 0,
          mrp: Number(u.mrp) || Number(u.paidAmount) || 0,
          replacementBatteryAh: String(u.replacementBatteryAh || '').trim(),
          replacementBatterySerial: String(u.replacementBatterySerial || '').trim().toUpperCase(),
          replacementBatterySaleDate: String(u.replacementBatterySaleDate || '').trim(),
          replacementBatteryAmount: Number(u.replacementBatteryAmount) || 0
        };
      });

    if (cleanedUnits.length === 0 || cleanedUnits.some(u => !u.serialNumber)) {
      alert('Every battery row in the chalan requires a Serial Number.');
      return;
    }

    const resolvedFitment = formState.batteryFitment === '__CUSTOM__'
      ? formState.customFitmentInput.trim()
      : formState.batteryFitment;

    try {
      const res = await recordBatterySaleApi({
        billNumber: formState.billNumber.trim(),
        chalanNumber: formState.chalanNumber.trim(),
        saleDate: formState.saleDate.trim(),
        customerName: formState.customerName.trim(),
        customerAddress: formState.customerAddress.trim(),
        customerPhone: formState.customerPhone.trim(),
        batteryFitment: resolvedFitment,
        batteries: cleanedUnits
      });

      if (res && res.success) {
        setShowNewModal(false);
        await loadSales();
        if (onRefreshData) onRefreshData();
      }
    } catch (err) {
      alert('Error registering battery chalan: ' + err.message);
    }
  };

  const openFullDetailsModal = (sale) => {
    const units = (Array.isArray(sale.batteries) && sale.batteries.length > 0 ? sale.batteries : [sale]).map(u => ({
      ...emptyBatteryUnitDraft(),
      ...u,
      replacementBatterySaleDate: u.replacementBatterySaleDate || ''
    }));
    setDetailModalSale(sale);
    setEditDraft({
      ...sale,
      batteries: units,
      customFitmentInput: '',
      customModelInput: ''
    });
    setAddingSiblingSerial('');
    setShowAddSiblingBox(false);
    setIsEditingDetail(false);
  };

  const handleSplitCommaSerials = async (sale) => {
    const existingUnits = Array.isArray(sale?.batteries) && sale.batteries.length > 0 ? sale.batteries : [sale];
    const expandedUnits = [];
    let splitOccurred = false;

    existingUnits.forEach((u, uIdx) => {
      const parts = String(u?.serialNumber || '')
        .split(/[\n,;]+/)
        .map(s => s.trim().toUpperCase())
        .filter(Boolean);
      if (parts.length > 1) {
        splitOccurred = true;
        parts.forEach((sn, pIdx) => {
          expandedUnits.push({
            ...u,
            unitId: pIdx === 0 ? u.unitId : `${sale.saleId}-U${Date.now().toString().slice(-4)}-${uIdx + 1}-${pIdx + 1}`,
            serialNumber: sn,
            status: pIdx === 0 ? u.status : 'ACTIVE',
            claimStatus: pIdx === 0 ? (u.claimStatus || 'NONE') : 'NONE',
            exideTicketNo: pIdx === 0 ? (u.exideTicketNo || '') : '',
            claimNotes: pIdx === 0 ? (u.claimNotes || '') : ''
          });
        });
      } else {
        expandedUnits.push(u);
      }
    });

    if (!splitOccurred) return;
    try {
      const res = await updateBatterySaleApi(sale.saleId, { batteries: expandedUnits });
      if (res?.batterySale) {
        openFullDetailsModal(res.batterySale);
      }
      await loadSales();
      if (onRefreshData) onRefreshData();
    } catch (err) {
      alert('Failed to split serial numbers inside chalan: ' + err.message);
    }
  };

  const handleSaveDetailEdits = async (e) => {
    e.preventDefault();
    if (!editDraft) return;
    const resolvedFitment = editDraft.batteryFitment === '__CUSTOM__'
      ? editDraft.customFitmentInput.trim()
      : editDraft.batteryFitment;

    const updatedUnits = (editDraft.batteries || []).map(u => {
      const resolvedModel = String(u.batteryModel || '').trim() || 'Battery';
      const parsedW = parseWarrantyString(u.warranty);
      return {
        ...u,
        batteryModel: resolvedModel,
        model: resolvedModel,
        serialNumber: String(u.serialNumber || '').trim().toUpperCase(),
        warranty: String(u.warranty || '').trim(),
        warrantyMonths: parsedW.totalMonths,
        proRataMonths: parsedW.prorataMonths,
        paidAmount: Number(u.paidAmount) || 0,
        mrp: Number(u.mrp) || 0,
        replacementBatteryAh: String(u.replacementBatteryAh || '').trim(),
        replacementBatterySerial: String(u.replacementBatterySerial || '').trim().toUpperCase(),
        replacementBatterySaleDate: String(u.replacementBatterySaleDate || '').trim(),
        replacementBatteryAmount: Number(u.replacementBatteryAmount) || 0,
        status: u.status || 'ACTIVE',
        exideTicketNo: String(u.exideTicketNo || '').trim().toUpperCase(),
        claimStatus: u.claimStatus || 'NONE',
        claimNotes: String(u.claimNotes || '').trim()
      };
    });

    if (updatedUnits.length === 0 || updatedUnits.some(u => !u.serialNumber)) {
      alert('Every battery row must have a Serial Number.');
      return;
    }

    try {
      const res = await updateBatterySaleApi(editDraft.saleId, {
        billNumber: editDraft.billNumber,
        chalanNumber: editDraft.chalanNumber,
        saleDate: editDraft.saleDate,
        customerName: editDraft.customerName,
        customerAddress: editDraft.customerAddress,
        customerPhone: editDraft.customerPhone,
        batteryFitment: resolvedFitment,
        batteries: updatedUnits
      });
      if (res && res.success) {
        setIsEditingDetail(false);
        openFullDetailsModal(res.batterySale);
        await loadSales();
        if (onRefreshData) onRefreshData();
      }
    } catch (err) {
      alert('Error updating chalan: ' + err.message);
    }
  };

  const handleDeleteSale = async () => {
    if (!deleteTargetSaleId) return;
    try {
      await deleteBatterySaleApi(deleteTargetSaleId);
      setDeleteTargetSaleId(null);
      setDetailModalSale(null);
      await loadSales();
    } catch (err) {
      alert('Error deleting chalan: ' + err.message);
    }
  };

  const openClaimStatusModal = (sale, unit = null) => {
    const targetUnit = unit || (Array.isArray(sale.batteries) && sale.batteries[0]) || sale;
    setClaimTarget({ ...sale, targetUnit });
    const isClaimed = targetUnit.status === 'CLAIMED';
    setClaimRecordStatus('CLAIMED');
    setClaimDecisionStatus(
      isClaimed && targetUnit.claimStatus && targetUnit.claimStatus !== 'NONE'
        ? targetUnit.claimStatus
        : 'PENDING'
    );
    setClaimTicketNo(targetUnit.exideTicketNo || '');
    setClaimReplSerial(targetUnit.replacementBatterySerial || '');
    setClaimReplSaleDate(targetUnit.replacementBatterySaleDate || '');
    setClaimNotes(targetUnit.claimNotes || '');
  };

  const handleQuickClaimSubmit = async (e) => {
    e.preventDefault();
    if (!claimTarget) return;
    const unitId = claimTarget.targetUnit?.unitId;
    const prevUnitStatus = claimTarget.targetUnit?.status || claimTarget.status;
    try {
      let res;
      if (prevUnitStatus === 'ACTIVE' && claimRecordStatus === 'CLAIMED' && !claimTicketNo.trim() && claimDecisionStatus === 'PENDING' && !claimReplSerial.trim() && !claimReplSaleDate.trim()) {
        res = await claimBatteryWarrantyApi(claimTarget.saleId, claimNotes, unitId);
      } else {
        res = await updateBatterySaleApi(claimTarget.saleId, {
          unitId,
          status: claimRecordStatus,
          claimStatus: claimRecordStatus === 'ACTIVE' ? 'NONE' : claimDecisionStatus,
          exideTicketNo: claimTicketNo.trim().toUpperCase(),
          replacementBatterySerial: claimReplSerial.trim().toUpperCase(),
          replacementBatterySaleDate: claimReplSaleDate.trim(),
          claimNotes: claimNotes.trim()
        });
      }
      if (res && res.success) {
        setClaimTarget(null);
        setClaimNotes('');
        setClaimTicketNo('');
        setClaimReplSerial('');
        setClaimReplSaleDate('');
        await loadSales();
        if (detailModalSale && detailModalSale.saleId === res.batterySale?.saleId) {
          openFullDetailsModal(res.batterySale);
        }
        if (onRefreshData) onRefreshData();
      }
    } catch (err) {
      alert('Error updating claim status: ' + err.message);
    }
  };

  const handlePrintChalan = (sale) => {
    setPrintChalanSale(sale);
    setTimeout(() => {
      previewOrPrint(`Battery_Chalan_${sale.chalanNumber || sale.billNumber || 'Print'}`);
    }, 150);
  };

  const handleSelectCalculatorModel = (optOrName) => {
    const found = typeof optOrName === 'object' && optOrName !== null
      ? optOrName
      : modelCatalogOptions.find(o => o.id === optOrName || o.name.toLowerCase() === String(optOrName || '').toLowerCase());
    if (!found) {
      setCalcModel(String(optOrName || ''));
      return;
    }
    setCalcModel(found.name);
    const parsedW = parseWarrantyString(found.warranty);
    const catalogProd = allProducts?.[found.name];
    const currentMrp = Number(catalogProd?.mrp || found.mrp || found.paidAmount || 0);
    if (currentMrp > 0) setCalcMrp(String(currentMrp));
    setCalcConvention(parsedW.convention);
    setCalcFreeMonths(String(parsedW.convention === 'TOTAL_INCLUDES_PRORATA' ? parsedW.totalMonths : parsedW.freeMonths));
    setCalcProrataMonths(String(parsedW.prorataMonths));
  };

  const handleOpenCalculatorForSale = (sale, unit = null) => {
    const target = unit || (Array.isArray(sale.batteries) && sale.batteries[0]) || sale;
    const pw = parseWarrantyString(target.warranty);
    const catalogProd = allProducts?.[target.batteryModel];
    const liveMrp = Number(catalogProd?.mrp || target.mrp || target.paidAmount || 0);
    setCalcModel(target.batteryModel || '');
    setCalcMrp(String(liveMrp));
    setCalcSaleDate(sale.saleDate || getTodayDmy());
    setCalcClaimDate(getTodayDmy());
    setCalcConvention(pw.convention);
    setCalcFreeMonths(String(pw.convention === 'TOTAL_INCLUDES_PRORATA' ? (target.warrantyMonths || pw.totalMonths) : pw.freeMonths));
    setCalcProrataMonths(String(target.proRataMonths ?? pw.prorataMonths ?? 20));
    setDetailModalSale(null);
    setSubView('calculator');
  };

  // Unique quick-filter suggestions for the currently selected particular field
  const quickFieldFilterValues = useMemo(() => {
    if (filterField === 'ALL') return [];
    const vals = new Set();
    sales.forEach(s => {
      if (filterField === 'replacementBattery') {
        if (s.replacementBatteryAh) vals.add(s.replacementBatteryAh);
        if (s.replacementBatterySerial) vals.add(s.replacementBatterySerial);
      } else {
        const v = String(s?.[filterField] ?? '').trim();
        if (v) vals.add(v);
      }
    });
    return Array.from(vals).slice(0, 12);
  }, [sales, filterField]);

  // Evaluate LIVE warranty stage independently for EVERY battery unit inside every chalan
  useEffect(() => {
    const q = search.trim();
    if (!includeArchived || !q) {
      setArchivedSales([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await searchArchivesApi({ q, type: 'BATTERY', includeActive: false, limit: 100 });
        if (!cancelled) setArchivedSales(res.results?.batterySales || []);
      } catch (_) {
        if (!cancelled) setArchivedSales([]);
      }
    }, 180);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [search, includeArchived]);

  const enrichSalesList = (list) => {
    const todayObj = new Date();
    return (list || []).map(s => {
      const units = Array.isArray(s.batteries) && s.batteries.length > 0 ? s.batteries : [s];
      const liveBatteries = units.map(u => {
        const catProd = allProducts?.[u.batteryModel];
        const liveMrp = Number(catProd?.mrp || u.mrp || u.paidAmount || 0);
        const pw = parseWarrantyString(u.warranty);
        const liveEval = evaluateBatteryWarranty({
          saleDateStr: s.saleDate,
          claimDateObj: todayObj,
          warrantyStr: u.warranty,
          batteryModel: u.batteryModel,
          prevailingMrp: liveMrp,
          charts: exideCharts,
          explicitFreeMonths: pw.convention === 'TOTAL_INCLUDES_PRORATA' ? (u.warrantyMonths || pw.totalMonths) : pw.freeMonths,
          explicitProRataMonths: u.proRataMonths ?? pw.prorataMonths,
          explicitConvention: pw.convention,
          calcMethod: 'EXIDE_CHART'
        });
        return { ...u, liveEval };
      });
      return { ...s, liveBatteries, liveEval: liveBatteries[0].liveEval };
    });
  };

  const salesWithLiveStage = useMemo(
    () => enrichSalesList(sales),
    [sales, allProducts, exideCharts]
  );

  const archivedSalesWithLiveStage = useMemo(() => {
    const activeIds = new Set(sales.map(s => s.saleId || s.billNumber));
    return enrichSalesList(archivedSales.filter(s => !activeIds.has(s.saleId || s.billNumber)));
  }, [archivedSales, sales, allProducts, exideCharts]);

  const inProrataUnits = useMemo(() => {
    const list = [];
    salesWithLiveStage.forEach(s => {
      (s.liveBatteries || []).forEach(u => {
        if (u.status === 'ACTIVE' && u.liveEval.stage === 'PRORATA') {
          list.push({ sale: s, unit: u });
        }
      });
    });
    return list;
  }, [salesWithLiveStage]);

  const inProrataNowSales = useMemo(
    () => salesWithLiveStage.filter(s => (s.liveBatteries || []).some(u => u.status === 'ACTIVE' && u.liveEval.stage === 'PRORATA')),
    [salesWithLiveStage]
  );
  const inFreeNowCount = useMemo(
    () => salesWithLiveStage.filter(s => (s.liveBatteries || []).some(u => u.status === 'ACTIVE' && u.liveEval.stage === 'FREE_REPLACEMENT')).length,
    [salesWithLiveStage]
  );

  // Search (All Fields OR Particular Selected Field) + Status/Live Pro-Rata Filter + Order By Filter
  const filteredAndSortedSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const combinedPool = includeArchived && q
      ? [...salesWithLiveStage, ...archivedSalesWithLiveStage]
      : salesWithLiveStage;
    const list = combinedPool.filter(s => {
      const units = s.liveBatteries || [];
      if (statusFilter === 'IN_PRORATA') {
        if (!units.some(u => u.status === 'ACTIVE' && u.liveEval.stage === 'PRORATA')) return false;
      } else if (statusFilter === 'IN_FREE') {
        if (!units.some(u => u.status === 'ACTIVE' && u.liveEval.stage === 'FREE_REPLACEMENT')) return false;
      } else if (statusFilter !== 'ALL') {
        if (!units.some(u => u.status === statusFilter)) return false;
      }
      if (statusFilter === 'CLAIMED' && claimStatusSubFilter !== 'ALL') {
        if (!units.some(u => u.status === 'CLAIMED' && ((u.claimStatus && u.claimStatus !== 'NONE') ? u.claimStatus : 'PENDING') === claimStatusSubFilter)) {
          return false;
        }
      }
      if (!q) return true;
      if (filterField !== 'ALL') {
        if (filterField === 'replacementBattery') {
          const repHay = units
            .flatMap(u => [u.replacementBatteryAh, u.replacementBatterySerial, u.replacementBatterySaleDate, u.replacementBatteryAmount])
            .filter(v => v !== undefined && v !== null)
            .join(' ')
            .toLowerCase();
          return repHay.includes(q);
        }
        const unitMatch = units.some(u => String(u?.[filterField] ?? '').toLowerCase().includes(q));
        return unitMatch || String(s?.[filterField] ?? '').toLowerCase().includes(q);
      }
      const unitFields = units.flatMap(u => [
        u.batteryModel,
        u.brand,
        u.serialNumber,
        u.warranty,
        u.paidAmount,
        u.replacementBatteryAh,
        u.replacementBatterySerial,
        u.replacementBatterySaleDate,
        u.replacementBatteryAmount,
        u.status,
        u.exideTicketNo,
        u.claimStatus,
        u.claimNotes
      ]);
      const hay = [
        s.billNumber,
        s.chalanNumber,
        s.saleDate,
        s.customerName,
        s.customerAddress,
        s.customerPhone,
        s.batteryFitment,
        ...unitFields
      ]
        .filter(v => v !== undefined && v !== null)
        .join(' ')
        .toLowerCase();
      return tokens.every(t => hay.includes(t));
    });

    const [field, dir] = sortBy.split('_');
    const mult = dir === 'desc' ? -1 : 1;

    return [...list].sort((a, b) => {
      if (field === 'saleDate') {
        const da = parseDmyToDateObj(a.saleDate).getTime();
        const db = parseDmyToDateObj(b.saleDate).getTime();
        return (da - db) * mult;
      }
      if (field === 'paidAmount') {
        return ((Number(a.paidAmount) || 0) - (Number(b.paidAmount) || 0)) * mult;
      }
      return String(a[field] || '').localeCompare(String(b[field] || ''), undefined, { numeric: true }) * mult;
    });
  }, [salesWithLiveStage, archivedSalesWithLiveStage, includeArchived, statusFilter, claimStatusSubFilter, filterField, search, sortBy]);

  const allFilteredChalansSelected = filteredAndSortedSales.length > 0 &&
    filteredAndSortedSales.every(s => selectedSaleIds.has(s.saleId));

  const toggleSelectAllChalans = () => {
    if (allFilteredChalansSelected) {
      setSelectedSaleIds(new Set());
    } else {
      setSelectedSaleIds(new Set(filteredAndSortedSales.map(s => s.saleId)));
    }
  };

  const toggleSelectOneChalan = (saleId) => {
    setSelectedSaleIds(prev => {
      const next = new Set(prev);
      if (next.has(saleId)) next.delete(saleId);
      else next.add(saleId);
      return next;
    });
  };

  const handleBulkExportSelectedChalans = async () => {
    const chosen = filteredAndSortedSales.filter(s => selectedSaleIds.has(s.saleId));
    if (chosen.length === 0) return;
    setIsExporting(true);
    try {
      const blob = await exportBatteryExcelApi(selectedFieldsOrder, chosen);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Shrisaimotor_Battery_Chalans_Selected_${Date.now()}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert('Export failed: ' + err.message);
    } finally {
      setIsExporting(false);
    }
  };

  const handleBulkDeleteSelectedChalans = async () => {
    try {
      for (const id of Array.from(selectedSaleIds)) {
        await deleteBatterySaleApi(id);
      }
      setSelectedSaleIds(new Set());
      setShowBulkDeleteChalansConfirm(false);
      await loadSales();
    } catch (err) {
      alert('Bulk delete failed: ' + err.message);
    }
  };

  // Export selected ordered fields to Excel
  const handleExportSelectedExcel = async () => {
    setIsExporting(true);
    try {
      const blob = await exportBatteryExcelApi(selectedFieldsOrder, filteredAndSortedSales);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Shrisaimotor_Battery_Chalans_${Date.now()}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert('Export failed: ' + err.message);
    } finally {
      setIsExporting(false);
    }
  };

  const handleSaveFieldsOrder = async (nextFields) => {
    setSelectedFieldsOrder(nextFields);
    try {
      await updateGlobalSettings({
        ...settings,
        batteryChalanColumns: nextFields
      });
      if (onRefreshData) onRefreshData();
    } catch (err) {
      console.error(err);
    }
  };

  // Pro-rata warranty math engine (uses official Exide discount slab chart matched by model + warranty)
  const prorateResult = useMemo(() => {
    return evaluateBatteryWarranty({
      saleDateStr: calcSaleDate,
      claimDateObj: parseDmyToDateObj(calcClaimDate),
      batteryModel: calcModel,
      prevailingMrp: Number(calcMrp) || 0,
      charts: exideCharts,
      explicitFreeMonths: Number(calcFreeMonths) || 0,
      explicitProRataMonths: Number(calcProrataMonths) || 0,
      explicitConvention: calcConvention,
      calcMethod
    });
  }, [calcMrp, calcSaleDate, calcClaimDate, calcFreeMonths, calcProrataMonths, calcConvention, calcModel, exideCharts, calcMethod]);

  const handleUpdateChartSlabPct = (chartId, slabIdx, newPct) => {
    setExideCharts(prev => prev.map(ch => {
      if (ch.id !== chartId) return ch;
      const slabs = ch.slabs.map((sl, idx) => idx === slabIdx ? { ...sl, discountPct: Math.min(100, Math.max(0, Number(newPct) || 0)) } : sl);
      return { ...ch, slabs };
    }));
  };

  const fieldDefMap = useMemo(() => new Map(CHALAN_FIELDS.map(f => [f.key, f])), []);
  const visibleColumnDefs = selectedFieldsOrder.map(k => fieldDefMap.get(k)).filter(Boolean);

  const renderChalanCell = (item, key) => {
    const units = Array.isArray(item.liveBatteries) && item.liveBatteries.length > 0 ? item.liveBatteries : [item];
    const isMulti = units.length > 1;
    switch (key) {
      case 'billNumber':
        return <span className="font-mono font-bold text-zinc-900">{item.billNumber || '—'}</span>;
      case 'chalanNumber':
        return (
          <div className="flex items-center gap-1.5">
            <span className="font-mono font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">{item.chalanNumber || '—'}</span>
            {isMulti && (
              <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded-full bg-zinc-900 text-white">
                {units.length} Batts
              </span>
            )}
          </div>
        );
      case 'saleDate':
        return <span className="font-mono text-zinc-700">{item.saleDate || '—'}</span>;
      case 'customerName':
        return <span className="font-bold text-zinc-900">{item.customerName || 'Walk-in Counter'}</span>;
      case 'customerAddress':
        return <span className="text-zinc-600 truncate max-w-[160px] block" title={item.customerAddress}>{item.customerAddress || '—'}</span>;
      case 'customerPhone':
        return <span className="font-mono text-zinc-700">{item.customerPhone || '—'}</span>;
      case 'batteryFitment':
        return item.batteryFitment
          ? <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-zinc-100 text-zinc-800">{item.batteryFitment}</span>
          : <span className="text-zinc-300">—</span>;
      case 'batteryModel':
        return (
          <div className="space-y-1">
            {units.map((u, idx) => (
              <div key={u.unitId || idx} className="font-semibold text-zinc-900">
                {isMulti && <span className="font-mono text-[10px] text-zinc-400 mr-1">#{idx + 1}</span>}
                {u.batteryModel || u.model || '—'}
              </div>
            ))}
          </div>
        );
      case 'serialNumber':
        return (
          <div className="space-y-1">
            {units.map((u, idx) => (
              <div key={u.unitId || idx} className="font-mono font-bold text-zinc-900">
                {isMulti && <span className="text-[10px] text-zinc-400 mr-1">#{idx + 1}</span>}
                {u.serialNumber || '—'}
              </div>
            ))}
          </div>
        );
      case 'warranty':
        return (
          <div className="space-y-1">
            {units.map((u, idx) => (
              <div key={u.unitId || idx}>
                <span className="font-mono font-bold text-purple-800 bg-purple-50 px-2 py-0.5 rounded border border-purple-200 inline-block">
                  {u.warranty || '—'}
                </span>
              </div>
            ))}
          </div>
        );
      case 'freePeriod':
        return (
          <div className="space-y-1">
            {units.map((u, idx) => {
              const ev = u.liveEval;
              return (
                <div key={u.unitId || idx} className="font-mono text-[11px] flex items-center gap-1.5">
                  <span className="font-bold text-emerald-800">{ev ? `${ev.freeMonths}m` : '—'}</span>
                  {u.status === 'ACTIVE' && ev?.stage === 'FREE_REPLACEMENT' && (
                    <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">ACTIVE</span>
                  )}
                </div>
              );
            })}
          </div>
        );
      case 'prorataPeriod':
        return (
          <div className="space-y-1">
            {units.map((u, idx) => {
              const ev = u.liveEval;
              return (
                <div key={u.unitId || idx} className="font-mono text-[11px] flex items-center gap-1.5">
                  <span className="font-bold text-zinc-700">{ev ? `${ev.prorataMonths}m` : '—'}</span>
                  {u.status === 'ACTIVE' && ev?.stage === 'PRORATA' && (
                    <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                      IN PRO-RATA · Mo {ev.runningMonth} ({ev.discountPct}% off)
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        );
      case 'paidAmount':
        return (
          <div className="space-y-0.5 font-mono">
            {units.map((u, idx) => (
              <div key={u.unitId || idx} className="font-black text-emerald-800">
                {isMulti && <span className="text-[10px] text-zinc-400 mr-1">#{idx + 1}</span>}
                ₹{formatRs(u.paidAmount)}
              </div>
            ))}
          </div>
        );
      case 'replacementBattery':
        return (
          <div className="space-y-1">
            {units.map((u, idx) => (
              <div key={u.unitId || idx} className="font-mono text-[11px]">
                {(u.replacementBatteryAh || u.replacementBatterySerial || u.replacementBatterySaleDate || u.replacementBatteryAmount > 0) ? (
                  <div className="space-y-0.5">
                    <div>
                      {isMulti && <span className="text-[10px] text-zinc-400 mr-1">#{idx + 1}</span>}
                      <span className="font-bold text-zinc-800">{u.replacementBatteryAh || 'Old Scrap'}</span>
                      {u.replacementBatteryAmount > 0 && (
                        <span className="text-emerald-700 ml-1">(-₹{formatRs(u.replacementBatteryAmount)})</span>
                      )}
                    </div>
                    {u.replacementBatterySerial && (
                      <div className="text-[10px] text-zinc-500">S/N: {u.replacementBatterySerial}</div>
                    )}
                    {u.replacementBatterySaleDate && (
                      <div className="text-[10px] text-blue-700 font-semibold">Repl Date: {u.replacementBatterySaleDate}</div>
                    )}
                  </div>
                ) : <span className="text-zinc-300">—</span>}
              </div>
            ))}
          </div>
        );
      case 'status':
        return (
          <div className="space-y-1">
            {units.map((u, idx) => (
              <div key={u.unitId || idx} className="flex items-center gap-1 flex-wrap">
                {isMulti && <span className="font-mono text-[10px] text-zinc-400">#{idx + 1}</span>}
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  u.status === 'ACTIVE'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : u.status === 'CLAIMED'
                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                    : 'bg-zinc-100 text-zinc-600 border border-zinc-200'
                }`}>
                  {u.status === 'ACTIVE' && <ShieldCheck className="w-3 h-3" />}
                  {u.status === 'CLAIMED' && <FileCheck2 className="w-3 h-3" />}
                  {u.status === 'EXPIRED' && <ShieldAlert className="w-3 h-3" />}
                  <span>{u.status}</span>
                </span>
                {u.status === 'CLAIMED' && u.claimStatus && u.claimStatus !== 'NONE' && (
                  <span className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold border ${
                    u.claimStatus === 'APPROVED'
                      ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                      : u.claimStatus === 'REJECTED'
                      ? 'bg-red-100 text-red-900 border-red-300'
                      : 'bg-blue-50 text-blue-800 border-blue-200'
                  }`}>
                    {u.claimStatus}{u.exideTicketNo ? ` #${u.exideTicketNo}` : ''}
                  </span>
                )}
              </div>
            ))}
          </div>
        );
      default:
        return '—';
    }
  };

  return (
    <div className="space-y-5 pb-16">

      {/* Printable Battery Chalan View (Includes all battery units stored inside this single Chalan) */}
      {printChalanSale && (() => {
        const chalanUnits = (Array.isArray(printChalanSale.batteries) && printChalanSale.batteries.length > 0)
          ? printChalanSale.batteries
          : [printChalanSale];
        return (
          <div className="hidden print:block printable-slip bg-white p-8 print:p-2 border-2 border-zinc-900 print:border-black rounded-none space-y-5 text-xs">
            <div className="border-b-2 border-zinc-900 print:border-black pb-3 flex justify-between items-start">
              <div>
                <h1 className="text-2xl font-black uppercase">{branchDetails?.storeName || 'SHRISAIMOTOR'}</h1>
                <p className="font-semibold text-zinc-700 print:text-black">
                  {branchDetails?.branchName || 'Main Auto Spares & Battery Center'}
                  {branchDetails?.address ? ` • ${branchDetails.address}` : ''}
                  {branchDetails?.phone ? ` • Ph: ${branchDetails.phone}` : ''}
                </p>
                {branchDetails?.gstin && <p className="font-mono text-[11px]">GSTIN: {branchDetails.gstin}</p>}
              </div>
              <div className="text-right font-mono">
                <div className="text-base font-black uppercase">BATTERY DELIVERY CHALAN</div>
                <div>Chalan No: <strong>{printChalanSale.chalanNumber}</strong></div>
                <div>Bill No: <strong>{printChalanSale.billNumber || '—'}</strong></div>
                <div>Sale Date: <strong>{printChalanSale.saleDate}</strong></div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 border border-zinc-300 print:border-black p-3">
              <div>
                <div className="text-[10px] font-bold uppercase text-zinc-500 print:text-black">Customer Name & Mobile</div>
                <div className="font-bold text-sm">{printChalanSale.customerName || 'Walk-in Customer'}</div>
                <div className="font-mono">{printChalanSale.customerPhone || '—'}</div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-zinc-500 print:text-black">Address & Fitment</div>
                <div>{printChalanSale.customerAddress || '—'}</div>
                <div className="font-semibold mt-0.5">Fitment: {printChalanSale.batteryFitment || '—'}</div>
              </div>
            </div>

            <table className="w-full border border-zinc-900 print:border-black border-collapse">
              <thead className="bg-zinc-100 print:bg-white">
                <tr>
                  <th className="border border-zinc-900 print:border-black p-2 text-left">Battery Model</th>
                  <th className="border border-zinc-900 print:border-black p-2 text-left">Serial Number</th>
                  <th className="border border-zinc-900 print:border-black p-2 text-center">Warranty</th>
                  <th className="border border-zinc-900 print:border-black p-2 text-left">Old / Repl. Battery</th>
                  <th className="border border-zinc-900 print:border-black p-2 text-right">Paid Amount (₹)</th>
                </tr>
              </thead>
              <tbody>
                {chalanUnits.map(u => (
                  <tr key={u.saleId}>
                    <td className="border border-zinc-900 print:border-black p-2 font-bold">{u.batteryModel}</td>
                    <td className="border border-zinc-900 print:border-black p-2 font-mono font-bold">
                      {u.serialNumber}
                      {chalanUnits.length > 1 && <span className="text-[10px] ml-1.5 font-normal">({u.status})</span>}
                    </td>
                    <td className="border border-zinc-900 print:border-black p-2 text-center font-mono font-bold">{u.warranty}</td>
                    <td className="border border-zinc-900 print:border-black p-2">
                      <div>
                        {u.replacementBatteryAh || 'None'}
                        {u.replacementBatteryAmount > 0 ? ` (-₹${formatRs(u.replacementBatteryAmount)})` : ''}
                      </div>
                      {u.replacementBatterySerial && (
                        <div className="font-mono text-[10px]">S/N: {u.replacementBatterySerial}</div>
                      )}
                      {u.replacementBatterySaleDate && (
                        <div className="font-mono text-[10px]">Repl Date: {u.replacementBatterySaleDate}</div>
                      )}
                    </td>
                    <td className="border border-zinc-900 print:border-black p-2 text-right font-mono font-black text-sm">
                      ₹{formatRs(u.paidAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="pt-8 flex justify-between text-[11px] font-bold">
              <div>Customer Signature</div>
              <div>Authorized Signatory ({branchDetails?.storeName || 'Shrisaimotor'})</div>
            </div>
          </div>
        );
      })()}

      {/* Main Interactive Screen Wrapper (hidden during clean chalan print) */}
      <div className="space-y-5 print:hidden">

        {/* Top Module Header Bar */}
        <div className="bg-white border border-zinc-200/80 rounded-2xl p-5 shadow-xs flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-zinc-900 text-white flex items-center justify-center shadow-xs">
              <BatteryCharging className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-zinc-900">
                Battery Chalan & Pro-Rata Warranty Register
              </h2>
              <p className="text-xs text-zinc-500">
                Manual date chalan register, custom field order, prorate calculator, printable chalan & selected-field Excel export
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-end">
            <div className="inline-flex bg-zinc-100 p-1 rounded-xl border border-zinc-200/70 text-xs">
              <button
                type="button"
                onClick={() => setSubView('register')}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition ${
                  subView === 'register' ? 'bg-zinc-900 text-white shadow-2xs' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Battery Chalan List
              </button>
              <button
                type="button"
                onClick={() => setSubView('calculator')}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition flex items-center gap-1.5 ${
                  subView === 'calculator' ? 'bg-blue-600 text-white shadow-2xs' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Calculator className="w-3.5 h-3.5" /> Pro-Rata Calculator
              </button>
              <button
                type="button"
                onClick={() => setSubView('claims')}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition flex items-center gap-1.5 ${
                  subView === 'claims' ? 'bg-red-700 text-white shadow-2xs' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <FileCheck2 className="w-3.5 h-3.5" /> Exide Claim Sheet
              </button>
            </div>

            {subView === 'register' && (
              <>
                <button
                  type="button"
                  onClick={() => setShowFieldsConfigModal(true)}
                  className="px-3 py-2 bg-white hover:bg-zinc-50 text-zinc-800 border border-zinc-300 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
                  <span>Fields Order ({visibleColumnDefs.length})</span>
                </button>

                <button
                  type="button"
                  disabled={isExporting}
                  onClick={handleExportSelectedExcel}
                  className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{isExporting ? 'Exporting...' : 'Export Excel (Selected Fields)'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => { setFormState(emptyForm(sales)); setShowNewModal(true); }}
                  className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>New Battery Chalan</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* SUBVIEW 1: EXIDE PRO-RATA WARRANTY CALCULATOR */}
        {subView === 'calculator' && (
          <div className="bg-white border border-zinc-200/90 rounded-3xl p-6 shadow-xs space-y-5 max-w-5xl mx-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-100">
              <div>
                <h3 className="text-base font-extrabold text-zinc-900 flex items-center gap-2">
                  <Calculator className="w-5 h-5 text-blue-600" />
                  <span>Exide Pro-Rata Warranty Chart &amp; Claim Calculator</span>
                </h3>
                <p className="text-xs text-zinc-500">
                  Pick a Battery Model (or Customer Chalan), enter return date (`DD/MM/YYYY`), and calculate exact customer payable using Exide&apos;s stepped % discount chart.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubView('register')}
                className="px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded-xl text-xs font-bold cursor-pointer"
              >
                ← Back to Chalan Register
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
              <div className="space-y-3 bg-zinc-50 border border-zinc-200 rounded-2xl p-4">
                <div className="space-y-1">
                  <label className="font-bold text-zinc-700 block">1. Pick Battery Model (Auto-Loads Exide Chart &amp; Current MRP)</label>
                  <BatteryModelAutocomplete
                    value={calcModel}
                    onChangeValue={handleSelectCalculatorModel}
                    onPickOption={handleSelectCalculatorModel}
                    options={modelCatalogOptions}
                    placeholder="Type model (e.g. EPIQ35L, XP880, MLDIN50)..."
                  />
                </div>

                {sales.length > 0 && (
                  <div className="space-y-1">
                    <label className="font-bold text-zinc-600 block">Or Load Existing Customer Chalan:</label>
                    <select
                      value=""
                      onChange={(e) => {
                        const target = sales.find(s => s.saleId === e.target.value);
                        if (target) handleOpenCalculatorForSale(target);
                      }}
                      className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-1.5 font-semibold text-zinc-800"
                    >
                      <option value="">-- Load Sale Record --</option>
                      {sales.slice(0, 100).map(s => (
                        <option key={s.saleId} value={s.saleId}>
                          {s.customerName || 'Walk-in'} — {s.batteryModel} ({s.saleDate} · {s.warranty})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-bold text-zinc-700 block">Current Prevailing MRP (₹)</label>
                    <input
                      type="number"
                      value={calcMrp}
                      onChange={(e) => setCalcMrp(e.target.value)}
                      className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-2 font-mono font-black text-base text-zinc-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-zinc-700 block">Calculation Method</label>
                    <select
                      value={calcMethod}
                      onChange={(e) => setCalcMethod(e.target.value)}
                      className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-2.5 font-bold text-zinc-800"
                    >
                      <option value="EXIDE_CHART">Exide Stepped Slab Chart (%)</option>
                      <option value="LINEAR">Straight-Line Usage Formula</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-bold text-zinc-700 block">Sale Date (DD/MM/YYYY)</label>
                    <input
                      type="text"
                      placeholder="DD/MM/YYYY"
                      value={calcSaleDate}
                      onChange={(e) => setCalcSaleDate(e.target.value)}
                      className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-2 font-mono font-bold text-zinc-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-zinc-700 block">Return / Claim Date (DD/MM/YYYY)</label>
                    <input
                      type="text"
                      placeholder="DD/MM/YYYY"
                      value={calcClaimDate}
                      onChange={(e) => setCalcClaimDate(e.target.value)}
                      className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-2 font-mono font-bold text-zinc-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <label className="font-bold text-zinc-700 block">Convention</label>
                    <select
                      value={calcConvention}
                      onChange={(e) => setCalcConvention(e.target.value)}
                      className="w-full bg-white border border-zinc-300 rounded-xl px-2 py-2 font-bold text-zinc-800"
                    >
                      <option value="FREE_PLUS_PRORATA">Free + Pro-Rata (F+P)</option>
                      <option value="TOTAL_INCLUDES_PRORATA">Total incl. Pro-Rata (G+P)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-zinc-700 block">
                      {calcConvention === 'TOTAL_INCLUDES_PRORATA' ? 'Total Months' : 'Free (FOC) m'}
                    </label>
                    <input
                      type="number"
                      value={calcFreeMonths}
                      onChange={(e) => setCalcFreeMonths(e.target.value)}
                      className="w-full bg-white border border-zinc-300 rounded-xl px-2 py-2 font-mono font-bold text-center text-zinc-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-zinc-700 block">Pro-Rata (m)</label>
                    <input
                      type="number"
                      value={calcProrataMonths}
                      onChange={(e) => setCalcProrataMonths(e.target.value)}
                      className="w-full bg-white border border-zinc-300 rounded-xl px-2 py-2 font-mono font-bold text-center text-zinc-900"
                    />
                  </div>
                </div>
              </div>

              {/* Calculation Result Card + Matched Exide Chart */}
              <div className="space-y-3">
                <div className="bg-zinc-900 text-white rounded-2xl p-5 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] uppercase tracking-wider font-bold text-zinc-400">
                        {prorateResult.usedChartLabel}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black shrink-0 ${
                        prorateResult.stage === 'FREE_REPLACEMENT'
                          ? 'bg-emerald-500 text-zinc-950'
                          : prorateResult.stage === 'PRORATA'
                          ? 'bg-amber-400 text-zinc-950'
                          : 'bg-red-500 text-white'
                      }`}>
                        {prorateResult.stage === 'FREE_REPLACEMENT' ? 'FREE REPLACEMENT (100%)' :
                         prorateResult.stage === 'PRORATA' ? `PRO-RATA · MONTH ${prorateResult.runningMonth}` : 'WARRANTY EXPIRED'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-2 border-t border-zinc-800 font-mono">
                      <div>
                        <span className="text-[10px] text-zinc-400 block font-sans">Battery Age Used</span>
                        <span className="text-lg font-black">{prorateResult.monthsUsedExact} months</span>
                        <span className="text-[10px] text-zinc-400 block">({prorateResult.daysUsed} days · Mo {prorateResult.runningMonth})</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-zinc-400 block font-sans">Free / Pro-Rata / Total</span>
                        <span className="text-sm font-bold">{prorateResult.freeMonths}m Free + {prorateResult.prorataMonths}m Pro = {prorateResult.totalMonths}m</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-zinc-800/80 rounded-xl p-4 space-y-2 border border-zinc-700 font-mono">
                    <div className="flex justify-between text-xs text-zinc-300">
                      <span>Exide Pro-Rata Discount:</span>
                      <span className="font-bold text-emerald-400">{prorateResult.discountPct}% (-₹{formatRs(prorateResult.discountAmount)})</span>
                    </div>
                    <div className="flex justify-between items-baseline pt-2 border-t border-zinc-700">
                      <span className="font-sans font-bold text-sm">Customer Has to Pay:</span>
                      <span className="text-2xl font-black text-amber-300">₹{formatRs(prorateResult.customerPayable)}</span>
                    </div>
                  </div>
                </div>

                {prorateResult.matchedChart && calcMethod === 'EXIDE_CHART' && (
                  <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-zinc-900 text-xs">{prorateResult.matchedChart.label} Chart</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setCalcShowChartEditor(e => !e)}
                          className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
                        >
                          {calcShowChartEditor ? 'Done Editing %' : 'Edit Slab %'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setExideCharts(DEFAULT_EXIDE_CHARTS)}
                          className="text-[10px] font-semibold text-zinc-500 hover:underline cursor-pointer"
                        >
                          Reset Defaults
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {prorateResult.matchedChart.slabs.map((sl, idx) => {
                        const isActiveTier = prorateResult.stage === 'PRORATA' &&
                          prorateResult.runningMonth >= sl.fromMonth &&
                          prorateResult.runningMonth <= sl.toMonth;
                        return (
                          <div
                            key={idx}
                            className={`px-2.5 py-1.5 rounded-xl border font-mono text-[11px] flex items-center justify-between ${
                              isActiveTier
                                ? 'bg-amber-100 border-amber-500 text-amber-950 font-black'
                                : 'bg-white border-zinc-200 text-zinc-700'
                            }`}
                          >
                            <span>Mo {sl.fromMonth}–{sl.toMonth}</span>
                            {calcShowChartEditor ? (
                              <input
                                type="number"
                                value={sl.discountPct}
                                onChange={(e) => handleUpdateChartSlabPct(prorateResult.matchedChart.id, idx, e.target.value)}
                                className="w-12 text-right bg-white border border-blue-400 rounded px-1 font-bold"
                              />
                            ) : (
                              <span className="text-emerald-700 font-bold">{sl.discountPct}% off</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* SUBVIEW 1.5: EXIDE SERVICE CLAIM DISPATCH SHEET (#15) */}
        {subView === 'claims' && (
          <ExideClaimSheet
            sales={sales}
            settings={settings}
            onSynced={loadSales}
          />
        )}

        {/* SUBVIEW 2: BATTERY CHALAN REGISTER */}
        {subView === 'register' && (
          <>
            {/* Compact Pro-Rata Alert Banner (#12: evaluates each battery unit separately) */}
            {inProrataUnits.length > 0 && (
              <div className="bg-amber-50 border border-amber-300 rounded-2xl px-4 py-2.5 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-extrabold text-amber-950 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      Pro-Rata Duration Alert: <strong>{inProrataUnits.length}</strong> {inProrataUnits.length === 1 ? 'battery is' : 'batteries are'} currently in Pro-Rata Period
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowProrataList(v => !v)}
                      className="px-2.5 py-1 bg-white hover:bg-amber-100 text-amber-950 border border-amber-300 font-bold rounded-lg cursor-pointer"
                    >
                      {showProrataList ? 'Hide Details' : 'View List'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusFilter(statusFilter === 'IN_PRORATA' ? 'ALL' : 'IN_PRORATA')}
                      className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg cursor-pointer"
                    >
                      {statusFilter === 'IN_PRORATA' ? 'Show All Chalans' : `Filter In Pro-Rata (${inProrataNowSales.length})`}
                    </button>
                  </div>
                </div>
                {showProrataList && (
                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-amber-200 max-h-32 overflow-y-auto">
                    {inProrataUnits.map(({ sale: s, unit: u }) => (
                      <button
                        key={u.unitId || `${s.saleId}_${u.serialNumber}`}
                        type="button"
                        onClick={() => handleOpenCalculatorForSale(s, u)}
                        className="px-2 py-0.5 bg-white hover:bg-amber-100 border border-amber-300 rounded-lg text-[11px] font-semibold text-amber-950 cursor-pointer"
                        title="Open Pro-Rata Claim Calculator for this battery"
                      >
                        {s.customerName || 'Walk-in'} ({u.batteryModel} · #{u.serialNumber} · Mo {u.liveEval.runningMonth} · {u.liveEval.discountPct}% off → Pay ₹{formatRs(u.liveEval.customerPayable)})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Status & Live Warranty Period Filter Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                { id: 'ALL', label: 'Total Chalans', count: sales.length, activeClass: 'bg-zinc-900 text-white border-zinc-900' },
                { id: 'IN_FREE', label: 'In Free Period', count: inFreeNowCount, activeClass: 'bg-emerald-800 text-white border-emerald-800' },
                { id: 'IN_PRORATA', label: 'In Pro-Rata Now', count: inProrataNowSales.length, activeClass: 'bg-amber-600 text-white border-amber-600' },
                {
                  id: 'CLAIMED',
                  label: 'Claimed / Replaced',
                  count: salesWithLiveStage.filter(s => (s.liveBatteries || []).some(u => u.status === 'CLAIMED')).length,
                  activeClass: 'bg-amber-900 text-white border-amber-900'
                },
                {
                  id: 'EXPIRED',
                  label: 'Expired',
                  count: salesWithLiveStage.filter(s => (s.liveBatteries || []).some(u => u.status === 'EXPIRED')).length,
                  activeClass: 'bg-zinc-700 text-white border-zinc-700'
                }
              ].map(card => (
                <div
                  key={card.id}
                  onClick={() => {
                    setStatusFilter(card.id);
                    if (card.id !== 'CLAIMED') setClaimStatusSubFilter('ALL');
                  }}
                  className={`p-3.5 rounded-2xl border cursor-pointer transition ${
                    statusFilter === card.id ? card.activeClass : 'bg-white border-zinc-200 text-zinc-800 hover:bg-zinc-50'
                  }`}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider block opacity-75">{card.label}</span>
                  <span className="text-2xl font-black font-mono mt-0.5 block">{card.count}</span>
                </div>
              ))}
            </div>

            {statusFilter === 'CLAIMED' && (
              <div className="flex flex-wrap items-center gap-2 text-xs bg-amber-50/70 border border-amber-200 rounded-2xl px-4 py-2">
                <span className="font-bold text-amber-950 text-[11px] uppercase tracking-wider mr-1">Claim Status:</span>
                {[
                  { id: 'ALL', label: 'All Claimed' },
                  { id: 'PENDING', label: 'Pending' },
                  { id: 'APPROVED', label: 'Approved' },
                  { id: 'REJECTED', label: 'Rejected' }
                ].map(st => {
                  const cnt = st.id === 'ALL'
                    ? salesWithLiveStage.filter(s => (s.liveBatteries || []).some(u => u.status === 'CLAIMED')).length
                    : salesWithLiveStage.filter(s => (s.liveBatteries || []).some(u => u.status === 'CLAIMED' && ((u.claimStatus && u.claimStatus !== 'NONE') ? u.claimStatus : 'PENDING') === st.id)).length;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setClaimStatusSubFilter(st.id)}
                      className={`px-3 py-1 rounded-xl font-bold border transition cursor-pointer ${
                        claimStatusSubFilter === st.id
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-white hover:bg-zinc-50 text-zinc-700 border-zinc-200'
                      }`}
                    >
                      {st.label} ({cnt})
                    </button>
                  );
                })}
              </div>
            )}

            {/* Filter by Particular Field + Search + Order By Filter */}
            <div className="space-y-2">
              <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
                <div className="flex items-center gap-2 bg-white border border-zinc-200/90 rounded-xl px-3 py-2 text-xs">
                  <span className="font-bold text-zinc-500 text-[11px] uppercase whitespace-nowrap">Filter Field:</span>
                  <select
                    value={filterField}
                    onChange={(e) => setFilterField(e.target.value)}
                    className="font-bold text-zinc-900 bg-transparent focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">All Fields</option>
                    {CHALAN_FIELDS.map(f => (
                      <option key={f.key} value={f.key}>{f.label}</option>
                    ))}
                  </select>
                </div>

                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={
                      filterField === 'ALL'
                        ? 'Search ALL fields: Bill #, Chalan #, Date, Name, Address, Mobile, Fitment, Model, Serial #, Warranty, Paid ₹, Repl AH/Serial...'
                        : `Filter specifically by ${CHALAN_FIELDS.find(f => f.key === filterField)?.label || filterField}...`
                    }
                    className="w-full bg-white border border-zinc-200/90 rounded-xl pl-10 pr-8 py-2.5 text-xs font-medium text-zinc-900 focus:outline-none focus:border-zinc-900 shadow-2xs"
                  />
                  {search && (
                    <button onClick={() => setSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer">
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 bg-white border border-zinc-200/90 rounded-xl px-3 py-2 text-xs">
                  <span className="font-bold text-zinc-500 text-[11px] uppercase whitespace-nowrap">Order By:</span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="font-bold text-zinc-900 bg-transparent focus:outline-none cursor-pointer"
                  >
                    <option value="saleDate_desc">Sale Date (Newest)</option>
                    <option value="saleDate_asc">Sale Date (Oldest)</option>
                    <option value="billNumber_asc">Bill Number (A-Z)</option>
                    <option value="billNumber_desc">Bill Number (Z-A)</option>
                    <option value="chalanNumber_asc">Chalan Number (A-Z)</option>
                    <option value="chalanNumber_desc">Chalan Number (Z-A)</option>
                    <option value="customerName_asc">Name (A-Z)</option>
                    <option value="batteryModel_asc">Battery Model (A-Z)</option>
                    <option value="batteryFitment_asc">Battery Fitment (A-Z)</option>
                    <option value="paidAmount_desc">Paid Amount (High-Low)</option>
                    <option value="paidAmount_asc">Paid Amount (Low-High)</option>
                  </select>
                </div>

                <label
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-900 bg-amber-50 border border-amber-200 px-3 py-2 rounded-xl cursor-pointer whitespace-nowrap"
                  title="Include archived past financial years when searching"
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

              {filterField !== 'ALL' && quickFieldFilterValues.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                  <span className="font-bold text-zinc-500">Quick Picks ({CHALAN_FIELDS.find(f => f.key === filterField)?.label}):</span>
                  {quickFieldFilterValues.map(val => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setSearch(search === val ? '' : val)}
                      className={`px-2 py-0.5 rounded-lg border font-semibold cursor-pointer transition ${
                        search.toLowerCase() === val.toLowerCase()
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-white hover:bg-zinc-100 text-zinc-700 border-zinc-300'
                      }`}
                    >
                      {val}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Bulk Chalan Actions Bar */}
            {selectedSaleIds.size > 0 && (
              <div className="bg-zinc-900 text-white px-4 py-2.5 rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs animate-pop">
                <div className="flex items-center gap-2.5">
                  <span className="bg-blue-600 px-2.5 py-0.5 rounded-md font-mono font-bold">
                    {selectedSaleIds.size} Selected
                  </span>
                  <button
                    type="button"
                    onClick={toggleSelectAllChalans}
                    className="text-blue-300 hover:underline font-bold cursor-pointer"
                  >
                    {allFilteredChalansSelected ? 'Clear All' : `Select All ${filteredAndSortedSales.length}`}
                  </button>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={handleBulkExportSelectedChalans}
                    className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" /> Export Selected
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBulkDeleteChalansConfirm(true)}
                    className="px-3 py-1 bg-red-600 hover:bg-red-700 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete Selected
                  </button>
                </div>
              </div>
            )}

            {/* Dynamic Ordered Chalan Table */}
            <div className="bg-white border border-zinc-200/80 rounded-2xl overflow-hidden shadow-2xs">
              <div className="px-4 py-2 bg-zinc-50/70 border-b border-zinc-200/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
                <div className="flex items-center gap-2 font-semibold">
                  <span>Showing {filteredAndSortedSales.length} chalans</span>
                  {filteredAndSortedSales.length > 0 && (
                    <button
                      type="button"
                      onClick={toggleSelectAllChalans}
                      className="px-2 py-0.5 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 rounded-md font-bold cursor-pointer"
                    >
                      {allFilteredChalansSelected ? 'Clear Selection' : `Select All (${filteredAndSortedSales.length})`}
                    </button>
                  )}
                </div>
                <span className="text-[10px] text-zinc-400">Double-click any row to edit</span>
              </div>
              <div className="overflow-x-auto custom-h-scroll">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-50 border-b border-zinc-200/80 text-zinc-600 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="py-3 px-3 w-8 text-center">
                        <input
                          type="checkbox"
                          checked={allFilteredChalansSelected}
                          onChange={toggleSelectAllChalans}
                          className="w-3.5 h-3.5 cursor-pointer"
                        />
                      </th>
                      {visibleColumnDefs.map(col => (
                        <th key={col.key} className="py-3 px-3.5 whitespace-nowrap">
                          {col.label}
                        </th>
                      ))}
                      <th className="py-3 px-3.5 text-right whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {loading && (
                      <tr>
                        <td colSpan={visibleColumnDefs.length + 2} className="py-12 text-center text-zinc-400">
                          <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2" />
                          Loading battery chalans...
                        </td>
                      </tr>
                    )}

                    {!loading && filteredAndSortedSales.length === 0 && (
                      <tr>
                        <td colSpan={visibleColumnDefs.length + 2} className="py-16 text-center text-zinc-400">
                          <BatteryCharging className="w-8 h-8 text-zinc-300 mx-auto mb-2" />
                          No battery chalan records found. Click <strong>"New Battery Chalan"</strong> to record a sale.
                        </td>
                      </tr>
                    )}

                    {!loading && filteredAndSortedSales.map(item => {
                      const isArchived = Boolean(item._archiveFy);
                      return (
                      <tr
                        key={`${item._archiveFy || 'active'}_${item.saleId}`}
                        onClick={() => openFullDetailsModal(item)}
                        onDoubleClick={() => { openFullDetailsModal(item); if (!isArchived) setIsEditingDetail(true); }}
                        className={`hover:bg-blue-50/40 cursor-pointer transition group ${selectedSaleIds.has(item.saleId) ? 'bg-blue-50/60' : ''} ${isArchived ? 'bg-amber-50/25' : ''}`}
                        title={isArchived ? 'Archived Chalan — click to view or print' : 'Click to view • Double-click to edit Battery Chalan directly'}
                      >
                        <td
                          className="py-3 px-3 text-center"
                          onClick={(e) => e.stopPropagation()}
                          onDoubleClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={selectedSaleIds.has(item.saleId)}
                            onChange={() => toggleSelectOneChalan(item.saleId)}
                            className="w-3.5 h-3.5 cursor-pointer"
                          />
                        </td>
                        {visibleColumnDefs.map((col, cIdx) => (
                          <td key={col.key} className="py-3 px-3.5 whitespace-nowrap">
                            {renderChalanCell(item, col.key)}
                            {cIdx === 0 && isArchived && (
                              <span className="ml-1.5 inline-block text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                                {item._archiveLabel}
                              </span>
                            )}
                          </td>
                        ))}

                        <td
                          className="py-3 px-3.5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                          onDoubleClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-start gap-1">
                            {!isArchived && (
                              <button
                                type="button"
                                onClick={() => { openFullDetailsModal(item); setIsEditingDetail(true); }}
                                className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                                title="Edit Battery Chalan"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handlePrintChalan(item)}
                              className="p-1.5 text-zinc-700 hover:bg-zinc-100 rounded-lg cursor-pointer"
                              title="Print Battery Chalan"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            {!isArchived && (
                            <div className="flex flex-col items-end gap-1">
                              {(item.liveBatteries || [item]).map((u, uIdx, arr) => {
                                const unitTag = arr.length > 1 ? `#${uIdx + 1} ` : '';
                                if (u.status === 'ACTIVE') {
                                  return (
                                    <button
                                      key={u.unitId || uIdx}
                                      type="button"
                                      onClick={() => openClaimStatusModal(item, u)}
                                      className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-lg text-[11px] font-bold border border-amber-200 cursor-pointer"
                                      title={`Register Warranty Claim for ${u.batteryModel} (${u.serialNumber})`}
                                    >
                                      {unitTag}Claim
                                    </button>
                                  );
                                }
                                if (u.status === 'CLAIMED') {
                                  return (
                                    <button
                                      key={u.unitId || uIdx}
                                      type="button"
                                      onClick={() => openClaimStatusModal(item, u)}
                                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                        u.claimStatus === 'APPROVED'
                                          ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                                          : u.claimStatus === 'REJECTED'
                                          ? 'bg-red-50 hover:bg-red-100 text-red-800 border-red-200'
                                          : 'bg-blue-50 hover:bg-blue-100 text-blue-800 border-blue-200'
                                      }`}
                                      title={`Change Claim Status for ${u.batteryModel} (${u.serialNumber})`}
                                    >
                                      {unitTag}
                                      {u.claimStatus === 'APPROVED'
                                        ? 'Approved ▾'
                                        : u.claimStatus === 'REJECTED'
                                        ? 'Rejected ▾'
                                        : 'Pending ▾'}
                                    </button>
                                  );
                                }
                                return null;
                              })}
                            </div>
                            )}
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

      </div>

      {/* NEW BATTERY CHALAN MODAL (Manual Date Entry, Fitment Custom, Model List + Auto Warranty) */}
      {showNewModal && (
        <div {...backdropCloseProps(() => setShowNewModal(false))} className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-4 animate-pop print:hidden">
          <div className="bg-white rounded-3xl shadow-elevated border border-zinc-200/90 w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between bg-zinc-50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-zinc-900 text-white flex items-center justify-center">
                  <BatteryCharging className="w-4 h-4 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-zinc-900">New Battery Chalan</h3>
                  <p className="text-[11px] text-zinc-500">Manual date (DD/MM/YYYY), auto warranty fetch from model, fitment & replacement tracking</p>
                </div>
              </div>
              <button onClick={() => setShowNewModal(false)} className="text-zinc-400 hover:text-zinc-700 p-1 rounded-lg cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRegisterBattery} className="p-6 overflow-y-auto space-y-4 text-xs">
              {/* Row 1: Bill Number, Chalan Number, Manual Sale Date */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-zinc-700 block whitespace-nowrap">Bill Number (Auto E-1..)</label>
                  <input
                    type="text"
                    value={formState.billNumber}
                    onChange={(e) => setFormState(s => ({ ...s, billNumber: e.target.value }))}
                    placeholder="E-1"
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 font-mono font-bold text-zinc-900"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-zinc-700 block whitespace-nowrap">Chalan Number</label>
                  <input
                    type="text"
                    value={formState.chalanNumber}
                    onChange={(e) => setFormState(s => ({ ...s, chalanNumber: e.target.value }))}
                    placeholder="CH-1"
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 font-mono font-bold text-zinc-900"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-zinc-700 block whitespace-nowrap">Sale Date (DD/MM/YYYY) *</label>
                  <input
                    type="text"
                    required
                    value={formState.saleDate}
                    onChange={(e) => setFormState(s => ({ ...s, saleDate: e.target.value }))}
                    placeholder="DD/MM/YYYY"
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 font-mono font-bold text-zinc-900"
                  />
                </div>
              </div>

              {/* Row 2: Name, Mobile Number, Address */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-zinc-100 pt-3">
                <div className="space-y-1">
                  <label className="font-bold text-zinc-700 block">Customer Name</label>
                  <input
                    type="text"
                    value={formState.customerName}
                    onChange={(e) => setFormState(s => ({ ...s, customerName: e.target.value }))}
                    placeholder="Full name"
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 font-semibold text-zinc-900"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-zinc-700 block">Mobile Number</label>
                  <input
                    type="text"
                    value={formState.customerPhone}
                    onChange={(e) => setFormState(s => ({ ...s, customerPhone: e.target.value }))}
                    placeholder="10-digit mobile"
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 font-mono font-semibold text-zinc-900"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-zinc-700 block">Address</label>
                  <input
                    type="text"
                    value={formState.customerAddress}
                    onChange={(e) => setFormState(s => ({ ...s, customerAddress: e.target.value }))}
                    placeholder="Village / Area / City"
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 font-medium text-zinc-900"
                  />
                </div>
              </div>

              {/* Row 3: Battery Fitment (Custom Add) */}
              <div className="border-t border-zinc-100 pt-3">
                <div className="space-y-1 max-w-sm">
                  <label className="font-bold text-zinc-700 block">Battery Fitment</label>
                  <select
                    value={formState.batteryFitment}
                    onChange={(e) => setFormState(s => ({ ...s, batteryFitment: e.target.value }))}
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 font-bold text-zinc-900"
                  >
                    {fitmentOptions.map(f => <option key={f} value={f}>{f}</option>)}
                    <option value="__CUSTOM__">+ Add Custom Fitment...</option>
                  </select>
                  {formState.batteryFitment === '__CUSTOM__' && (
                    <input
                      type="text"
                      required
                      placeholder="Type custom fitment (e.g. Harvester)"
                      value={formState.customFitmentInput}
                      onChange={(e) => setFormState(s => ({ ...s, customFitmentInput: e.target.value }))}
                      className="mt-1.5 w-full bg-white border border-blue-400 rounded-xl px-3 py-1.5 font-semibold"
                    />
                  )}
                </div>
              </div>

              {/* Row 4: Batteries Included in This Single Chalan (Add 1 or More Batteries) */}
              <div className="space-y-3 border-t border-zinc-100 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-extrabold text-zinc-900 text-xs">
                      Batteries in Chalan ({(formState.batteries || []).length})
                    </span>
                    <span className="text-[10px] text-zinc-500 ml-2">
                      Add multiple batteries in one chalan — warranty, pro-rata &amp; claims run separately for each battery
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormState(s => ({
                      ...s,
                      batteries: [...(s.batteries || []), emptyBatteryUnitDraft()]
                    }))}
                    className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white font-bold rounded-xl text-[11px] flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Battery to Chalan
                  </button>
                </div>

                {(formState.batteries || []).map((unit, uIdx) => (
                  <div key={uIdx} className="border border-zinc-200 rounded-2xl p-3.5 bg-zinc-50/60 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-extrabold text-[11px] text-blue-800 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-200">
                        Battery #{uIdx + 1}
                      </span>
                      {(formState.batteries || []).length > 1 && (
                        <button
                          type="button"
                          onClick={() => setFormState(s => ({
                            ...s,
                            batteries: s.batteries.filter((_, idx) => idx !== uIdx)
                          }))}
                          className="text-[11px] font-bold text-red-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" /> Remove Battery
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="font-bold text-zinc-700 block">Battery Model (List / Custom)</label>
                        <BatteryModelAutocomplete
                          compact
                          value={unit.batteryModel}
                          onChangeValue={(val) => updateFormBatteryUnit(uIdx, { batteryModel: val })}
                          onPickOption={(opt) => handleSelectModelOption(opt, false, uIdx)}
                          options={modelCatalogOptions}
                          saveToCustomList={unit.saveModelToCustomList}
                          onToggleSaveCustom={(checked) => updateFormBatteryUnit(uIdx, { saveModelToCustomList: checked })}
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-bold text-zinc-700 block">Battery Serial Number *</label>
                        <input
                          type="text"
                          required
                          value={unit.serialNumber}
                          onChange={(e) => updateFormBatteryUnit(uIdx, { serialNumber: e.target.value })}
                          placeholder="e.g. EXD-99201"
                          className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-1.5 font-mono font-bold uppercase text-zinc-900"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="font-bold text-purple-900 block">Warranty (Fetched / Manual)</label>
                        <input
                          type="text"
                          value={unit.warranty}
                          onChange={(e) => updateFormBatteryUnit(uIdx, { warranty: e.target.value })}
                          placeholder="e.g. 45G + 20P"
                          className="w-full bg-purple-50 border border-purple-300 rounded-xl px-3 py-1.5 font-mono font-bold text-purple-950"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="font-bold text-emerald-900 block">Paid Amount (₹)</label>
                        <input
                          type="number"
                          step="any"
                          value={unit.paidAmount}
                          onChange={(e) => updateFormBatteryUnit(uIdx, { paidAmount: e.target.value })}
                          placeholder="0"
                          className="w-full bg-emerald-50 border border-emerald-300 rounded-xl px-3 py-1.5 font-mono font-black text-emerald-950"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 bg-white border border-zinc-200 rounded-xl p-2.5">
                      <div className="space-y-1">
                        <label className="font-bold text-zinc-700 block text-[11px]">Repl. Old Battery AH</label>
                        <input
                          type="text"
                          value={unit.replacementBatteryAh}
                          onChange={(e) => updateFormBatteryUnit(uIdx, { replacementBatteryAh: e.target.value })}
                          placeholder="e.g. 88Ah"
                          className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-2.5 py-1 font-mono font-semibold text-zinc-900"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="font-bold text-zinc-700 block text-[11px]">Replacement Serial #</label>
                        <input
                          type="text"
                          value={unit.replacementBatterySerial}
                          onChange={(e) => updateFormBatteryUnit(uIdx, { replacementBatterySerial: e.target.value })}
                          placeholder="e.g. OLD-4421"
                          className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-2.5 py-1 font-mono font-bold uppercase text-zinc-900"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="font-bold text-zinc-700 block text-[11px]">Repl. Sale Date</label>
                        <input
                          type="text"
                          value={unit.replacementBatterySaleDate}
                          onChange={(e) => updateFormBatteryUnit(uIdx, { replacementBatterySaleDate: e.target.value })}
                          placeholder="DD/MM/YYYY"
                          className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-2.5 py-1 font-mono font-semibold text-zinc-900"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="font-bold text-zinc-700 block text-[11px]">Repl. Amount (₹)</label>
                        <input
                          type="number"
                          step="any"
                          value={unit.replacementBatteryAmount}
                          onChange={(e) => updateFormBatteryUnit(uIdx, { replacementBatteryAmount: e.target.value })}
                          placeholder="e.g. 1500"
                          className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-2.5 py-1 font-mono font-bold text-zinc-900"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-zinc-100">
                <button type="button" onClick={() => setShowNewModal(false)} className="px-4 py-2 border border-zinc-200 rounded-xl text-zinc-600 font-semibold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 bg-zinc-900 hover:bg-zinc-800 text-white font-bold rounded-xl cursor-pointer">
                  Save Battery Chalan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FULL CHALAN DETAILS + EDIT EVERYTHING MODAL */}
      {detailModalSale && editDraft && (
        <div {...backdropCloseProps(() => setDetailModalSale(null))} className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-4 animate-pop print:hidden">
          <div className="bg-white rounded-3xl shadow-elevated border border-zinc-200/90 w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between bg-zinc-50">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-black text-blue-700 bg-blue-50 px-2 py-0.5 rounded text-xs">
                    {detailModalSale.chalanNumber}
                  </span>
                  <h3 className="text-sm font-extrabold text-zinc-900">
                    Battery Chalan Full Details {detailModalSale.billNumber ? `(Bill: ${detailModalSale.billNumber})` : ''}
                  </h3>
                </div>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  View complete information, edit any field, calculate pro-rata value, or print delivery chalan
                </p>
              </div>
              <button onClick={() => setDetailModalSale(null)} className="text-zinc-400 hover:text-zinc-700 p-1 rounded-lg cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              {!isEditingDetail ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-zinc-50 border border-zinc-200 rounded-2xl p-4">
                    <div><span className="text-[10px] text-zinc-400 font-bold uppercase block">Bill Number</span><strong className="font-mono">{detailModalSale.billNumber || '—'}</strong></div>
                    <div><span className="text-[10px] text-zinc-400 font-bold uppercase block">Chalan Number</span><strong className="font-mono text-blue-700">{detailModalSale.chalanNumber || '—'}</strong></div>
                    <div><span className="text-[10px] text-zinc-400 font-bold uppercase block">Sale Date</span><strong className="font-mono">{detailModalSale.saleDate}</strong></div>
                    <div><span className="text-[10px] text-zinc-400 font-bold uppercase block">Customer Name</span><strong>{detailModalSale.customerName || '—'}</strong></div>
                    <div><span className="text-[10px] text-zinc-400 font-bold uppercase block">Mobile Number</span><strong className="font-mono">{detailModalSale.customerPhone || '—'}</strong></div>
                    <div><span className="text-[10px] text-zinc-400 font-bold uppercase block">Address</span><strong>{detailModalSale.customerAddress || '—'}</strong></div>
                    <div><span className="text-[10px] text-zinc-400 font-bold uppercase block">Battery Fitment</span><strong>{detailModalSale.batteryFitment || '—'}</strong></div>
                    <div><span className="text-[10px] text-zinc-400 font-bold uppercase block">Total Paid Amount</span><strong className="font-mono text-emerald-800">₹{formatRs(detailModalSale.paidAmount)}</strong></div>
                  </div>

                  {/* Per-Battery Cards inside This Single Chalan */}
                  <div className="space-y-2.5">
                    <div className="font-extrabold text-zinc-800 text-xs">
                      Batteries in Chalan ({(detailModalSale.liveBatteries || detailModalSale.batteries || [detailModalSale]).length})
                    </div>
                    {(detailModalSale.liveBatteries || detailModalSale.batteries || [detailModalSale]).map((u, uIdx) => (
                      <div key={u.unitId || uIdx} className="bg-zinc-50 border border-zinc-200 rounded-2xl p-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-extrabold text-[10px] bg-zinc-900 text-white px-2 py-0.5 rounded">
                              #{uIdx + 1}
                            </span>
                            <strong className="text-zinc-900">{u.batteryModel}</strong>
                            <span className="font-mono font-bold text-zinc-700">S/N: {u.serialNumber || '—'}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenCalculatorForSale(detailModalSale, u)}
                              className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 font-bold rounded-lg text-[11px] flex items-center gap-1 cursor-pointer"
                            >
                              <Calculator className="w-3 h-3" /> Pro-Rata Check
                            </button>
                            <button
                              type="button"
                              onClick={() => openClaimStatusModal(detailModalSale, u)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                u.status === 'CLAIMED'
                                  ? (u.claimStatus === 'APPROVED'
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : u.claimStatus === 'REJECTED'
                                    ? 'bg-red-50 text-red-800 border-red-200'
                                    : 'bg-blue-50 text-blue-800 border-blue-200')
                                  : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                              }`}
                            >
                              {u.status === 'CLAIMED' ? (u.claimStatus || 'PENDING') : 'Claim'}
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] pt-1 border-t border-zinc-200/60">
                          <div><span className="text-zinc-400 font-bold uppercase text-[9px] block">Warranty</span><strong className="font-mono text-purple-800">{u.warranty}</strong></div>
                          <div><span className="text-zinc-400 font-bold uppercase text-[9px] block">Paid Amount</span><strong className="font-mono text-emerald-800">₹{formatRs(u.paidAmount)}</strong></div>
                          <div><span className="text-zinc-400 font-bold uppercase text-[9px] block">Status</span><strong className="font-mono">{u.status}{u.exideTicketNo ? ` (#${u.exideTicketNo})` : ''}</strong></div>
                          <div>
                            <span className="text-zinc-400 font-bold uppercase text-[9px] block">Repl. Battery</span>
                            <strong className="font-mono block">
                              {u.replacementBatteryAh || 'None'}
                              {u.replacementBatteryAmount > 0 ? ` (-₹${formatRs(u.replacementBatteryAmount)})` : ''}
                            </strong>
                            {u.replacementBatterySerial && <span className="font-mono text-zinc-600 block">S/N: {u.replacementBatterySerial}</span>}
                            {u.replacementBatterySaleDate && <span className="font-mono text-blue-700 font-semibold block">Repl Sale: {u.replacementBatterySaleDate}</span>}
                          </div>
                        </div>
                        {u.claimNotes && (
                          <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
                            <strong>Claim Notes:</strong> {u.claimNotes}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Legacy Comma Serials Helper (splits into separate batteries inside this SAME chalan) */}
                  {(detailModalSale.batteries || [detailModalSale]).some(u => String(u.serialNumber || '').includes(',')) && (
                    <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="text-blue-950 font-semibold">
                        Multiple comma-separated serial numbers found. Split into individual batteries inside this chalan so pro-rata &amp; claims run separately!
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSplitCommaSerials(detailModalSale)}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl cursor-pointer shrink-0"
                      >
                        Split Into Separate Batteries
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-zinc-100">
                    <div className="flex flex-wrap items-center gap-2">
                      {!detailModalSale._archiveFy && (
                        <button
                          type="button"
                          onClick={() => setIsEditingDetail(true)}
                          className="px-3.5 py-2 bg-zinc-900 hover:bg-zinc-800 text-white font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Edit / Add Battery
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handlePrintChalan(detailModalSale)}
                        className="px-3.5 py-2 bg-white hover:bg-zinc-50 border border-zinc-300 text-zinc-800 font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" /> Print Chalan
                      </button>
                    </div>

                    {!detailModalSale._archiveFy && (
                      <button
                        type="button"
                        onClick={() => setDeleteTargetSaleId(detailModalSale.saleId)}
                        className="px-3 py-2 text-red-600 hover:bg-red-50 rounded-xl font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete Chalan
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <form onSubmit={handleSaveDetailEdits} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div><label className="font-bold text-zinc-700 block mb-1">Bill Number</label><input type="text" value={editDraft.billNumber} onChange={(e) => setEditDraft(d => ({ ...d, billNumber: e.target.value }))} className="w-full border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono font-bold" /></div>
                    <div><label className="font-bold text-zinc-700 block mb-1">Chalan Number</label><input type="text" value={editDraft.chalanNumber} onChange={(e) => setEditDraft(d => ({ ...d, chalanNumber: e.target.value }))} className="w-full border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono font-bold" /></div>
                    <div><label className="font-bold text-zinc-700 block mb-1">Sale Date (DD/MM/YYYY)</label><input type="text" value={editDraft.saleDate} onChange={(e) => setEditDraft(d => ({ ...d, saleDate: e.target.value }))} className="w-full border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono font-bold" /></div>
                    <div><label className="font-bold text-zinc-700 block mb-1">Name</label><input type="text" value={editDraft.customerName} onChange={(e) => setEditDraft(d => ({ ...d, customerName: e.target.value }))} className="w-full border border-zinc-300 rounded-xl px-2.5 py-1.5 font-semibold" /></div>
                    <div><label className="font-bold text-zinc-700 block mb-1">Mobile Number</label><input type="text" value={editDraft.customerPhone} onChange={(e) => setEditDraft(d => ({ ...d, customerPhone: e.target.value }))} className="w-full border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono" /></div>
                    <div><label className="font-bold text-zinc-700 block mb-1">Address</label><input type="text" value={editDraft.customerAddress} onChange={(e) => setEditDraft(d => ({ ...d, customerAddress: e.target.value }))} className="w-full border border-zinc-300 rounded-xl px-2.5 py-1.5" /></div>
                    <div>
                      <label className="font-bold text-zinc-700 block mb-1">Battery Fitment</label>
                      <select value={fitmentOptions.includes(editDraft.batteryFitment) ? editDraft.batteryFitment : '__CUSTOM__'} onChange={(e) => setEditDraft(d => ({ ...d, batteryFitment: e.target.value }))} className="w-full border border-zinc-300 rounded-xl px-2.5 py-1.5 font-bold">
                        {fitmentOptions.map(f => <option key={f} value={f}>{f}</option>)}
                        <option value="__CUSTOM__">+ Custom...</option>
                      </select>
                      {editDraft.batteryFitment === '__CUSTOM__' && (
                        <input type="text" placeholder="Type fitment" value={editDraft.customFitmentInput} onChange={(e) => setEditDraft(d => ({ ...d, customFitmentInput: e.target.value }))} className="mt-1 w-full border border-blue-400 rounded-xl px-2.5 py-1" />
                      )}
                    </div>
                  </div>

                  <div className="space-y-3 border-t border-zinc-100 pt-3">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-zinc-900">
                        Batteries in This Chalan ({(editDraft.batteries || []).length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditDraft(d => ({ ...d, batteries: [...(d.batteries || []), emptyBatteryUnitDraft()] }))}
                        className="px-3 py-1 bg-zinc-900 hover:bg-zinc-800 text-white font-bold rounded-xl text-[11px] flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Battery to Chalan
                      </button>
                    </div>

                    {(editDraft.batteries || []).map((u, uIdx) => (
                      <div key={u.unitId || uIdx} className="border border-zinc-200 rounded-2xl p-3 bg-zinc-50/70 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-extrabold text-[11px] text-blue-800">Battery #{uIdx + 1}</span>
                          {(editDraft.batteries || []).length > 1 && (
                            <button
                              type="button"
                              onClick={() => setEditDraft(d => ({ ...d, batteries: d.batteries.filter((_, idx) => idx !== uIdx) }))}
                              className="text-[11px] font-bold text-red-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" /> Remove
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="font-bold text-zinc-700 block mb-1">Battery Model</label>
                            <BatteryModelAutocomplete
                              compact
                              value={u.batteryModel || ''}
                              onChangeValue={(val) => updateEditDraftBatteryUnit(uIdx, { batteryModel: val })}
                              onPickOption={(opt) => handleSelectModelOption(opt, true, uIdx)}
                              options={modelCatalogOptions}
                              placeholder="Search battery model..."
                            />
                          </div>
                          <div><label className="font-bold text-zinc-700 block mb-1">Serial Number</label><input type="text" required value={u.serialNumber || ''} onChange={(e) => updateEditDraftBatteryUnit(uIdx, { serialNumber: e.target.value })} className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono font-bold uppercase" /></div>
                          <div><label className="font-bold text-zinc-700 block mb-1">Warranty</label><input type="text" value={u.warranty || ''} onChange={(e) => updateEditDraftBatteryUnit(uIdx, { warranty: e.target.value })} className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono font-bold" /></div>
                          <div><label className="font-bold text-zinc-700 block mb-1">Paid Amount (₹)</label><input type="number" step="any" value={u.paidAmount} onChange={(e) => updateEditDraftBatteryUnit(uIdx, { paidAmount: e.target.value })} className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono font-bold" /></div>
                          <div><label className="font-bold text-zinc-700 block mb-1">Base MRP (₹)</label><input type="number" step="any" value={u.mrp} onChange={(e) => updateEditDraftBatteryUnit(uIdx, { mrp: e.target.value })} className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono" /></div>
                          <div><label className="font-bold text-zinc-700 block mb-1">Replacement AH</label><input type="text" value={u.replacementBatteryAh || ''} onChange={(e) => updateEditDraftBatteryUnit(uIdx, { replacementBatteryAh: e.target.value })} className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono" /></div>
                          <div><label className="font-bold text-zinc-700 block mb-1">Replacement Serial #</label><input type="text" value={u.replacementBatterySerial || ''} onChange={(e) => updateEditDraftBatteryUnit(uIdx, { replacementBatterySerial: e.target.value })} className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono uppercase font-bold" /></div>
                          <div><label className="font-bold text-zinc-700 block mb-1">Repl. Battery Sale Date</label><input type="text" placeholder="DD/MM/YYYY" value={u.replacementBatterySaleDate || ''} onChange={(e) => updateEditDraftBatteryUnit(uIdx, { replacementBatterySaleDate: e.target.value })} className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono font-bold" /></div>
                          <div><label className="font-bold text-zinc-700 block mb-1">Replacement Amount (₹)</label><input type="number" step="any" value={u.replacementBatteryAmount} onChange={(e) => updateEditDraftBatteryUnit(uIdx, { replacementBatteryAmount: e.target.value })} className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono" /></div>
                          <div>
                            <label className="font-bold text-zinc-700 block mb-1">Status</label>
                            <select value={u.status || 'ACTIVE'} onChange={(e) => updateEditDraftBatteryUnit(uIdx, { status: e.target.value })} className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 font-bold">
                              <option value="ACTIVE">ACTIVE</option>
                              <option value="CLAIMED">CLAIMED</option>
                              <option value="EXPIRED">EXPIRED</option>
                            </select>
                          </div>
                          <div>
                            <label className="font-bold text-zinc-700 block mb-1">Exide Ticket No.</label>
                            <input type="text" value={u.exideTicketNo || ''} onChange={(e) => updateEditDraftBatteryUnit(uIdx, { exideTicketNo: e.target.value })} placeholder="Ticket #" className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono uppercase font-bold" />
                          </div>
                          <div>
                            <label className="font-bold text-zinc-700 block mb-1">Claim Approval Status</label>
                            <select value={u.claimStatus || 'NONE'} onChange={(e) => updateEditDraftBatteryUnit(uIdx, { claimStatus: e.target.value })} className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 font-bold">
                              <option value="NONE">Not Submitted</option>
                              <option value="PENDING">PENDING</option>
                              <option value="APPROVED">APPROVED</option>
                              <option value="REJECTED">REJECTED</option>
                            </select>
                          </div>
                        </div>
                        <div>
                          <label className="font-bold text-zinc-700 block mb-1">Claim / Remarks Notes</label>
                          <input type="text" value={u.claimNotes || ''} onChange={(e) => updateEditDraftBatteryUnit(uIdx, { claimNotes: e.target.value })} className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5" />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-end gap-2 pt-3 border-t border-zinc-100">
                    <button type="button" onClick={() => setIsEditingDetail(false)} className="px-4 py-2 border border-zinc-200 rounded-xl font-semibold cursor-pointer">Cancel</button>
                    <button type="submit" className="px-5 py-2 bg-zinc-900 text-white font-bold rounded-xl cursor-pointer">Save Changes</button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* FIELD ORDER & SELECTION MODAL */}
      {showFieldsConfigModal && (
        <div {...backdropCloseProps(() => setShowFieldsConfigModal(false))} className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-4 animate-pop print:hidden">
          <div className="bg-white rounded-3xl shadow-elevated border border-zinc-200 w-full max-w-md overflow-hidden flex flex-col max-h-[88vh]">
            <div className="px-5 py-4 border-b border-zinc-100 flex items-center justify-between bg-zinc-50">
              <div>
                <h3 className="text-sm font-extrabold text-zinc-900">Select & Reorder Battery Chalan Fields</h3>
                <p className="text-[11px] text-zinc-500">Controls both table column order and Excel export fields.</p>
              </div>
              <button onClick={() => setShowFieldsConfigModal(false)} className="p-1 text-zinc-400 hover:text-zinc-700 rounded cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2 text-xs">
              {selectedFieldsOrder.map((key, idx) => {
                const def = fieldDefMap.get(key);
                if (!def) return null;
                return (
                  <div key={key} className="flex items-center justify-between bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-2">
                    <span className="font-bold text-zinc-900">{idx + 1}. {def.label}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => {
                          const next = [...selectedFieldsOrder];
                          [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                          handleSaveFieldsOrder(next);
                        }}
                        className="p-1 hover:bg-white rounded disabled:opacity-30 cursor-pointer"
                      ><ArrowUp className="w-3.5 h-3.5" /></button>
                      <button
                        type="button"
                        disabled={idx === selectedFieldsOrder.length - 1}
                        onClick={() => {
                          const next = [...selectedFieldsOrder];
                          [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                          handleSaveFieldsOrder(next);
                        }}
                        className="p-1 hover:bg-white rounded disabled:opacity-30 cursor-pointer"
                      ><ArrowDown className="w-3.5 h-3.5" /></button>
                      <button
                        type="button"
                        disabled={selectedFieldsOrder.length <= 1}
                        onClick={() => handleSaveFieldsOrder(selectedFieldsOrder.filter(k => k !== key))}
                        className="p-1 text-red-500 hover:bg-red-50 rounded cursor-pointer ml-1"
                      ><X className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                );
              })}

              {CHALAN_FIELDS.filter(f => !selectedFieldsOrder.includes(f.key)).length > 0 && (
                <div className="pt-2 border-t border-zinc-100 space-y-1.5">
                  <span className="text-[10px] font-bold uppercase text-zinc-400 block">Add Hidden Fields Back:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {CHALAN_FIELDS.filter(f => !selectedFieldsOrder.includes(f.key)).map(f => (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => handleSaveFieldsOrder([...selectedFieldsOrder, f.key])}
                        className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg border border-blue-200 cursor-pointer"
                      >
                        + {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="px-5 py-3 bg-zinc-50 border-t border-zinc-100 flex justify-between">
              <button type="button" onClick={() => handleSaveFieldsOrder(DEFAULT_FIELD_ORDER)} className="text-xs font-bold text-zinc-500 hover:text-zinc-900 cursor-pointer">
                Reset Recommended Order
              </button>
              <button type="button" onClick={() => setShowFieldsConfigModal(false)} className="px-4 py-1.5 bg-zinc-900 text-white text-xs font-bold rounded-xl cursor-pointer flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Claim & Claim Status Update Modal */}
      {claimTarget && (
        <div {...backdropCloseProps(() => setClaimTarget(null))} className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-4 animate-pop print:hidden">
          <div className="bg-white rounded-3xl shadow-elevated border border-zinc-200/90 w-full max-w-md overflow-hidden p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-zinc-900">
                  {(claimTarget.targetUnit?.status || claimTarget.status) === 'CLAIMED' ? 'Update Warranty Claim Status' : 'Register Warranty Claim'}
                </h3>
                <p className="text-[11px] text-zinc-500 font-mono">
                  {claimTarget.chalanNumber || claimTarget.billNumber} • {claimTarget.targetUnit?.batteryModel || claimTarget.batteryModel} ({claimTarget.targetUnit?.serialNumber || claimTarget.serialNumber})
                </p>
              </div>
              <button onClick={() => setClaimTarget(null)} className="text-zinc-400 hover:text-zinc-700 p-1 rounded cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleQuickClaimSubmit} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-zinc-700 block mb-1.5">Claim Status</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'PENDING', label: 'Pending', active: 'bg-amber-500 text-white border-amber-500' },
                    { id: 'APPROVED', label: 'Approved', active: 'bg-emerald-600 text-white border-emerald-600' },
                    { id: 'REJECTED', label: 'Rejected', active: 'bg-red-600 text-white border-red-600' }
                  ].map(st => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => { setClaimRecordStatus('CLAIMED'); setClaimDecisionStatus(st.id); }}
                      className={`py-2 px-3 rounded-xl border font-bold cursor-pointer transition ${
                        claimRecordStatus === 'CLAIMED' && claimDecisionStatus === st.id
                          ? st.active
                          : 'bg-zinc-50 hover:bg-zinc-100 text-zinc-700 border-zinc-200'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Exide Ticket No.</label>
                  <input
                    type="text"
                    value={claimTicketNo}
                    onChange={(e) => setClaimTicketNo(e.target.value)}
                    placeholder="e.g. EX-90421"
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-1.5 font-mono font-bold uppercase focus:bg-white focus:border-zinc-900"
                  />
                </div>
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Replacement Serial #</label>
                  <input
                    type="text"
                    value={claimReplSerial}
                    onChange={(e) => setClaimReplSerial(e.target.value)}
                    placeholder="New Battery Sr. No."
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-1.5 font-mono font-bold uppercase focus:bg-white focus:border-zinc-900"
                  />
                </div>
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Repl. Sale Date</label>
                  <input
                    type="text"
                    value={claimReplSaleDate}
                    onChange={(e) => setClaimReplSaleDate(e.target.value)}
                    placeholder="DD/MM/YYYY"
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-1.5 font-mono font-bold focus:bg-white focus:border-zinc-900"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-zinc-700 block mb-1">Claim Remarks / Reason</label>
                <textarea
                  value={claimNotes}
                  onChange={(e) => setClaimNotes(e.target.value)}
                  placeholder="Reason / replacement claim details..."
                  rows={2}
                  className="w-full bg-zinc-50 border border-zinc-200 rounded-xl p-2.5 focus:bg-white focus:border-zinc-900"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100">
                {(claimTarget.targetUnit?.status || claimTarget.status) === 'CLAIMED' ? (
                  <button
                    type="button"
                    onClick={() => setClaimRecordStatus(claimRecordStatus === 'ACTIVE' ? 'CLAIMED' : 'ACTIVE')}
                    className={`px-3 py-1.5 rounded-xl font-bold border text-[11px] cursor-pointer ${
                      claimRecordStatus === 'ACTIVE'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-zinc-50 hover:bg-zinc-100 text-zinc-600 border-zinc-200'
                    }`}
                  >
                    {claimRecordStatus === 'ACTIVE' ? 'Will Revert to Active ✓' : 'Revert to Active'}
                  </button>
                ) : <span />}
                <div className="flex gap-2">
                  <button type="button" onClick={() => setClaimTarget(null)} className="px-4 py-2 border border-zinc-200 rounded-xl font-semibold cursor-pointer">Cancel</button>
                  <button type="submit" className="px-5 py-2 bg-zinc-900 hover:bg-zinc-800 text-white font-bold rounded-xl cursor-pointer">
                    {(claimTarget.targetUnit?.status || claimTarget.status) === 'CLAIMED' ? 'Save Status' : 'Confirm Claim'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTargetSaleId)}
        title="Delete Battery Chalan"
        message="Are you sure you want to delete this Battery Chalan record permanently?"
        confirmText="Yes, Delete"
        cancelText="Cancel"
        type="danger"
        onConfirm={handleDeleteSale}
        onCancel={() => setDeleteTargetSaleId(null)}
      />

      <ConfirmModal
        isOpen={showBulkDeleteChalansConfirm}
        title="Delete Selected Battery Chalans"
        message={`Permanently delete ${selectedSaleIds.size} selected battery chalan records?`}
        confirmText={`Yes, Delete ${selectedSaleIds.size}`}
        cancelText="Cancel"
        type="danger"
        onConfirm={handleBulkDeleteSelectedChalans}
        onCancel={() => setShowBulkDeleteChalansConfirm(false)}
      />

    </div>
  );
}
