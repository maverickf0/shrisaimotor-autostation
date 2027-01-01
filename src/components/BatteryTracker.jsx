import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  BatteryCharging, Plus, Search, ShieldCheck, User, Phone, X, Minus, Tag, RefreshCw,
  FileCheck2, ShieldAlert, Printer, Edit3, FileSpreadsheet, ArrowUp, ArrowDown,
  Calculator, SlidersHorizontal, Trash2, MapPin, Check, ChevronDown, ChevronLeft, ChevronRight, Archive, FileText, Package, ArrowRightLeft, UploadCloud
} from 'lucide-react';
import {
  fetchBatterySalesApi,
  recordBatterySaleApi,
  updateBatterySaleApi,
  deleteBatterySaleApi,
  claimBatteryWarrantyApi,
  exportBatteryExcelApi,
  addProductManualApi,
  updateGlobalSettings,
  searchArchivesApi,
  convertChalanToBillApi
} from '../api';
import ConfirmModal from './ConfirmModal';
import UnsavedChangesModal from './UnsavedChangesModal';
import AddProductModal from './AddProductModal';
import ExideClaimSheet from './ExideClaimSheet';
import CustomSelectField from './CustomSelectField';
import ExcelImportModal from './ExcelImportModal';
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

const IGNORED_REPL_SERIALS = new Set(['N/A', 'NA', 'NONE', 'PENDING', 'NOT GIVEN', 'NOT GIVEN (PENDING)', 'NO REPL']);

const isValidReplacementSerial = (sn) => {
  const clean = String(sn || '').trim().toUpperCase();
  return Boolean(clean && !IGNORED_REPL_SERIALS.has(clean));
};

const isReplPanelOpen = (toggleMap, idx, u) => {
  if (toggleMap && toggleMap[idx] !== undefined) return Boolean(toggleMap[idx]);
  return Boolean(
    u?.replacementBatteryModel ||
    u?.replacementBatteryAh ||
    u?.replacementBatterySerial ||
    u?.replacementBatterySaleDate ||
    Number(u?.replacementBatteryAmount) > 0
  );
};

const CHALAN_FIELDS = [
  { key: 'billNumber', label: 'Bill Number', sortable: true },
  { key: 'chalanNumber', label: 'Chalan Number', sortable: true },
  { key: 'saleDate', label: 'Sale Date', sortable: true },
  { key: 'customerName', label: 'Name', sortable: true },
  { key: 'customerAddress', label: 'Address', sortable: false },
  { key: 'customerPhone', label: 'Mobile Number', sortable: false },
  { key: 'batteryFitment', label: 'Battery Fitment', sortable: true },
  { key: 'vehicleType', label: 'Vehicle Type', sortable: true },
  { key: 'vehicleModel', label: 'Vehicle Model', sortable: true },
  { key: 'vehicleNumber', label: 'Vehicle Reg #', sortable: true },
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
  if (!s) return new Date();
  const m = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
  if (m) {
    let y = Number(m[3]);
    if (y < 100) y += 2000;
    const month = Math.min(12, Math.max(1, Number(m[2])));
    const maxDay = new Date(y, month, 0).getDate();
    const day = Math.min(maxDay, Math.max(1, Number(m[1])));
    return new Date(y, month - 1, day, 12, 0, 0);
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? new Date() : d;
};

const parseWarrantyString = (rawStr) => {
  const s = String(rawStr || '').trim();
  if (!s) return { freeMonths: 0, totalMonths: 0, prorataMonths: 0, convention: 'FREE_PLUS_PRORATA' };
  const totalParen = s.match(/^(\d+)\s*M?\s*\(\s*(\d+)\s*[FG]\s*\+\s*(\d+)\s*P?\s*\)/i);
  if (totalParen) {
    const tot = Number(totalParen[1]);
    const pro = Number(totalParen[3]);
    return { freeMonths: Math.max(0, tot - pro), totalMonths: tot, prorataMonths: pro, convention: 'TOTAL_INCLUDES_PRORATA' };
  }
  const fpWords = s.match(/(\d+)\s*M?(?:ONTHS?)?\s*FREE\s*\+\s*(\d+)\s*M?(?:ONTHS?)?\s*PRO/i);
  if (fpWords) {
    const free = Number(fpWords[1]);
    const pro = Number(fpWords[2]);
    return { freeMonths: free, totalMonths: free + pro, prorataMonths: pro, convention: 'FREE_PLUS_PRORATA' };
  }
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
  const tot = single ? Number(single[1]) : 0;
  return { freeMonths: tot, totalMonths: tot, prorataMonths: 0, convention: 'FREE_PLUS_PRORATA' };
};

const matchExideChartForModel = (batteryModel = '', freeMonths = 0, prorataMonths = 0, charts = DEFAULT_EXIDE_CHARTS) => {
  const modelUpper = String(batteryModel || '').trim().toUpperCase();
  // Prefer exact free+prorata month match first so IMTT1500/XP880 don't collide on 2-letter substrings like "MT"/"XP"
  const byMonths = (freeMonths > 0 || prorataMonths > 0)
    ? charts.find(c => c.freeMonths === freeMonths && c.prorataMonths === prorataMonths)
    : null;
  if (byMonths) return byMonths;
  if (modelUpper) {
    const startsWithPrefix = charts.find(c =>
      c.prefixes.some(px => {
        const p = String(px || '').toUpperCase();
        return p && (modelUpper.startsWith(p) || new RegExp(`(?:^|[^A-Z0-9])${p}`).test(modelUpper));
      })
    );
    if (startsWithPrefix && (freeMonths === 0 || (startsWithPrefix.freeMonths === freeMonths && startsWithPrefix.prorataMonths === prorataMonths))) {
      return startsWithPrefix;
    }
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
  const hasExpFree = explicitFreeMonths !== undefined && explicitFreeMonths !== null && explicitFreeMonths !== '' && !Number.isNaN(Number(explicitFreeMonths));
  const hasExpPro = explicitProRataMonths !== undefined && explicitProRataMonths !== null && explicitProRataMonths !== '' && !Number.isNaN(Number(explicitProRataMonths));
  let freeM = hasExpFree ? Number(explicitFreeMonths) : parsed.freeMonths;
  let proM = hasExpPro ? Number(explicitProRataMonths) : parsed.prorataMonths;
  const totalM = explicitConvention === 'TOTAL_INCLUDES_PRORATA'
    ? Math.max(0, hasExpFree ? Number(explicitFreeMonths) : parsed.totalMonths)
    : Math.max(0, freeM + proM);
  if (explicitConvention === 'TOTAL_INCLUDES_PRORATA') {
    freeM = Math.max(0, totalM - proM);
  }

  const sDate = parseDmyToDateObj(saleDateStr);
  const rawDiffMs = claimDateObj.getTime() - sDate.getTime();
  const isFutureSaleDate = rawDiffMs < 0;
  const diffMs = Math.max(0, rawDiffMs);
  const daysUsed = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const monthsUsedExact = daysUsed / 30.4375;
  // Exide counts running month (Month 1 = days 0..30, etc.)
  const runningMonth = Math.max(1, Math.ceil(Math.max(0.01, monthsUsedExact)));

  const matchedChart = matchExideChartForModel(batteryModel, freeM, proM, charts);

  let stage = 'EXPIRED';
  let discountPct = 0;
  let matchedSlab = null;
  let usedChartLabel = matchedChart ? matchedChart.label : 'Straight-Line Pro-Rata';

  if (isFutureSaleDate) {
    stage = 'FUTURE_DATE';
    discountPct = 0;
  } else if (totalM <= 0) {
    stage = 'NO_WARRANTY';
    discountPct = 0;
  } else if (proM <= 0 && monthsUsedExact <= totalM) {
    stage = 'FREE_REPLACEMENT';
    discountPct = 100;
  } else if (freeM > 0 && monthsUsedExact <= freeM) {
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
  onRegisterProduct,
  compact = false
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(-1);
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
          onFocus={() => {
            setIsOpen(true);
            setHighlightIdx(-1);
          }}
          onChange={(e) => {
            onChangeValue(e.target.value);
            setIsOpen(true);
            setHighlightIdx(-1);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              if (!isOpen) setIsOpen(true);
              if (filtered.length > 0) setHighlightIdx(prev => (prev < filtered.length - 1 ? prev + 1 : 0));
              return;
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              if (!isOpen) setIsOpen(true);
              if (filtered.length > 0) setHighlightIdx(prev => (prev > 0 ? prev - 1 : filtered.length - 1));
              return;
            }
            if (e.key === 'Enter' && isOpen) {
              e.preventDefault();
              e.stopPropagation();
              if (highlightIdx >= 0 && filtered[highlightIdx]) {
                onPickOption(filtered[highlightIdx]);
              }
              setIsOpen(false);
              setHighlightIdx(-1);
              return;
            }
            if (e.key === 'Escape' && isOpen) {
              e.preventDefault();
              e.stopPropagation();
              setIsOpen(false);
              setHighlightIdx(-1);
            }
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
          <div className="px-3 py-1.5 bg-zinc-50 border-b border-zinc-100 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-zinc-500 sticky top-0">
            <span>{trimmed ? `${filtered.length} matching battery model${filtered.length === 1 ? '' : 's'}` : `${options.length} Battery Models Only`}</span>
            <button type="button" onClick={() => setIsOpen(false)} className="text-zinc-400 hover:text-zinc-700">Close</button>
          </div>
          {onRegisterProduct && trimmed.length >= 2 && !hasExactMatch && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                setIsOpen(false);
                onRegisterProduct(trimmed);
              }}
              className="w-full text-left px-3 py-2 bg-blue-50 hover:bg-blue-100 border-b border-blue-200 text-blue-800 text-[11px] font-bold flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Register &quot;{trimmed.toUpperCase()}&quot; in Product Catalog</span>
              </span>
              <span className="text-[11px] bg-blue-600 text-white px-2 py-0.5 rounded font-bold shrink-0">Open Modal</span>
            </button>
          )}
          {filtered.length === 0 ? (
            <div className="p-3 text-xs text-zinc-500">
              No saved or list battery matched <strong className="text-zinc-800">&quot;{trimmed}&quot;</strong>. {onRegisterProduct ? 'Click above to register as a new product or keep typing.' : 'Keep typing to use it as a custom battery model.'}
            </div>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {filtered.map((opt, idx) => (
                <li key={opt.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onPickOption(opt);
                      setIsOpen(false);
                      setHighlightIdx(-1);
                    }}
                    className={`w-full text-left px-3 py-2 transition-colors flex items-center justify-between gap-2 ${
                      highlightIdx === idx ? 'bg-amber-100' : 'hover:bg-amber-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-zinc-900 text-xs">{opt.name}</span>
                        <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded uppercase ${opt.isCustom ? 'bg-amber-100 text-amber-800' : 'bg-blue-50 text-blue-700'}`}>
                          {opt.isCustom ? 'Custom' : 'List'}
                        </span>
                        {opt.warranty && (
                          <span className="text-[11px] font-mono font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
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

      {onRegisterProduct && trimmed.length >= 2 && !hasExactMatch && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onRegisterProduct(trimmed)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-bold cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>&quot;{trimmed.toUpperCase()}&quot; not in catalog — Register as New Battery Product</span>
          </button>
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

const OTHER_CHALAN_KW_RE = /\b(inverter|iups|home\s*ups|ups|terminal|trolley|distilled|water|acid|clamp|lug|cable|wire|harness)\b/i;

const emptyOtherItemDraft = (preset = {}) => ({
  itemId: null,
  partCode: preset.partCode || '',
  name: preset.name || '',
  category: preset.category || '',
  qty: Number(preset.qty) || 1,
  rate: preset.rate !== undefined ? preset.rate : '',
  amount: preset.amount !== undefined ? preset.amount : '',
  serialNumber: preset.serialNumber || '',
  warranty: preset.warranty || '',
  notes: preset.notes || ''
});

function OtherItemAutocomplete({
  value,
  onChangeValue,
  onPickOption,
  options = [],
  placeholder = 'Search Inverter / Terminal / Part or type manually...',
  onRegisterProduct
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(-1);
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
        const hay = `${opt.name} ${opt.partCode || ''} ${opt.description || ''} ${opt.brand || ''} ${opt.category || ''} ${opt.warranty || ''}`.toLowerCase();
        return tokens.every((t) => hay.includes(t));
      })
      .slice(0, 80);
  }, [options, value]);

  const trimmed = String(value || '').trim();
  const hasExactMatch = trimmed && options.some(
    (o) => o.name.toLowerCase() === trimmed.toLowerCase() || (o.partCode && o.partCode.toLowerCase() === trimmed.toLowerCase())
  );

  return (
    <div ref={wrapRef} className="relative">
      <div className="relative flex items-center">
        <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 pointer-events-none" />
        <input
          type="text"
          value={value || ''}
          onFocus={() => {
            setIsOpen(true);
            setHighlightIdx(-1);
          }}
          onChange={(e) => {
            onChangeValue(e.target.value);
            setIsOpen(true);
            setHighlightIdx(-1);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              if (!isOpen) setIsOpen(true);
              if (filtered.length > 0) setHighlightIdx(prev => (prev < filtered.length - 1 ? prev + 1 : 0));
              return;
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              if (!isOpen) setIsOpen(true);
              if (filtered.length > 0) setHighlightIdx(prev => (prev > 0 ? prev - 1 : filtered.length - 1));
              return;
            }
            if (e.key === 'Enter' && isOpen) {
              e.preventDefault();
              e.stopPropagation();
              if (highlightIdx >= 0 && filtered[highlightIdx]) {
                onPickOption(filtered[highlightIdx]);
              }
              setIsOpen(false);
              setHighlightIdx(-1);
              return;
            }
            if (e.key === 'Escape' && isOpen) {
              e.preventDefault();
              e.stopPropagation();
              setIsOpen(false);
              setHighlightIdx(-1);
            }
          }}
          placeholder={placeholder}
          autoComplete="off"
          className="w-full border border-zinc-300 focus:border-blue-600 rounded-xl pl-8 pr-12 py-1.5 font-semibold text-zinc-900 bg-white focus:outline-none"
        />
        <div className="absolute right-2 flex items-center gap-0.5">
          {value && (
            <button
              type="button"
              onClick={() => {
                onChangeValue('');
                setIsOpen(true);
              }}
              title="Clear item"
              className="p-1 text-zinc-400 hover:text-zinc-700 rounded cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsOpen((o) => !o)}
            title="Show inverters & accessories list"
            className="p-1 text-zinc-500 hover:text-zinc-800 rounded cursor-pointer"
          >
            <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="absolute left-0 right-0 mt-1 bg-white border border-zinc-200 rounded-xl shadow-xl z-50 max-h-60 overflow-y-auto">
          <div className="px-3 py-1.5 bg-zinc-50 border-b border-zinc-100 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-zinc-500 sticky top-0">
            <span>{trimmed ? `${filtered.length} matching item${filtered.length === 1 ? '' : 's'}` : `Catalog & Inverters (${options.length})`}</span>
            <button type="button" onClick={() => setIsOpen(false)} className="text-zinc-400 hover:text-zinc-700 cursor-pointer">Close</button>
          </div>
          {onRegisterProduct && trimmed.length >= 2 && !hasExactMatch && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                setIsOpen(false);
                onRegisterProduct(trimmed);
              }}
              className="w-full text-left px-3 py-2 bg-blue-50 hover:bg-blue-100 border-b border-blue-200 text-blue-800 text-[11px] font-bold flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Register &quot;{trimmed.toUpperCase()}&quot; in Product Catalog</span>
              </span>
              <span className="text-[11px] bg-blue-600 text-white px-2 py-0.5 rounded font-bold shrink-0">Open Modal</span>
            </button>
          )}
          {filtered.length === 0 ? (
            <div className="p-3 text-xs text-zinc-500">
              No catalog item matched <strong className="text-zinc-800">&quot;{trimmed}&quot;</strong>. Keep typing to include manually on this Chalan.
            </div>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {filtered.map((opt, idx) => (
                <li key={opt.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onPickOption(opt);
                      setIsOpen(false);
                      setHighlightIdx(-1);
                    }}
                    className={`w-full text-left px-3 py-2 transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                      highlightIdx === idx ? 'bg-blue-100' : 'hover:bg-blue-50/70'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-zinc-900 text-xs">{opt.name}</span>
                        {opt.partCode && opt.partCode !== opt.name && (
                          <span className="font-mono text-[11px] text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">{opt.partCode}</span>
                        )}
                        {opt.category && (
                          <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded uppercase ${opt.isPriority ? 'bg-indigo-100 text-indigo-800' : 'bg-zinc-100 text-zinc-700'}`}>
                            {opt.category}
                          </span>
                        )}
                        {opt.warranty && (
                          <span className="text-[11px] font-mono font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                            {opt.warranty}
                          </span>
                        )}
                      </div>
                      {(opt.brand || opt.description) && (
                        <div className="text-[11px] text-zinc-500 truncate mt-0.5">
                          {opt.brand}{opt.brand && opt.description && opt.description !== opt.name ? ' · ' : ''}{opt.description !== opt.name ? opt.description : ''}
                        </div>
                      )}
                    </div>
                    {Number(opt.rate) > 0 && (
                      <span className="text-xs font-mono font-bold text-emerald-700 shrink-0">
                        ₹{formatRs(opt.rate)}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {onRegisterProduct && trimmed.length >= 2 && !hasExactMatch && (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onRegisterProduct(trimmed)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-bold cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Save &quot;{trimmed.toUpperCase()}&quot; to Catalog</span>
          </button>
        </div>
      )}
    </div>
  );
}

function ChalanOtherItemsSection({
  items = [],
  options = [],
  onAddItem,
  onUpdateItem,
  onPickOption,
  onRemoveItem,
  onRegisterItemProduct,
  onHideEmpty,
  compact = false
}) {
  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-2.5 border-t border-zinc-100 pt-3'}>
      {!compact && (
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-2xl px-3.5 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
            <Package className="w-4 h-4" />
          </div>
          <div>
            <div className="font-extrabold text-zinc-900 text-xs flex items-center gap-1.5">
              <span>Other Items — Inverters, Terminals &amp; Accessories</span>
              <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                {items.length} {items.length === 1 ? 'item' : 'items'}
              </span>
            </div>
            <div className="text-[11px] text-zinc-500">
              Pick from Catalog (e.g. Inverters) or type manually (Terminals, Water, Trolley)
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onAddItem({ category: 'Inverter', name: '' })}
            className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-lg text-[11px] font-bold cursor-pointer"
          >
            + Inverter
          </button>
          <button
            type="button"
            onClick={() => onAddItem({ name: 'Battery Terminals (Pair)', category: 'Terminal', qty: 1, rate: '' })}
            className="px-2.5 py-1 bg-white hover:bg-zinc-100 text-zinc-700 border border-zinc-300 rounded-lg text-[11px] font-bold cursor-pointer"
          >
            + Terminals
          </button>
          <button
            type="button"
            onClick={() => onAddItem({ name: 'Distilled Water (5L)', category: 'Accessory', qty: 1, rate: '' })}
            className="px-2.5 py-1 bg-white hover:bg-zinc-100 text-zinc-700 border border-zinc-300 rounded-lg text-[11px] font-bold cursor-pointer"
          >
            + Water
          </button>
          <button
            type="button"
            onClick={() => onAddItem({})}
            className="px-2.5 py-1 bg-zinc-900 hover:bg-zinc-800 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" /> Add Item
          </button>
          {items.length === 0 && typeof onHideEmpty === 'function' && (
            <button
              type="button"
              onClick={onHideEmpty}
              className="px-2 py-1 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/70 rounded-lg text-[11px] font-bold cursor-pointer"
              title="Hide Other Items"
            >
              Hide
            </button>
          )}
        </div>
      </div>
      )}

      {items.length > 0 && (
        <div className="space-y-2.5">
          {items.map((item, oIdx) => {
            const qty = Math.max(1, Number(item.qty) || 1);
            const rate = Number(item.rate) || 0;
            const rowAmt = Number(item.amount !== '' && item.amount !== undefined ? item.amount : qty * rate) || 0;
            return (
              <div key={item.itemId || oIdx} className="border border-indigo-200/80 bg-indigo-50/25 rounded-2xl p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-extrabold text-[11px] text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded-lg border border-indigo-200">
                    Other Item #{oIdx + 1}{item.category ? ` • ${item.category}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(oIdx)}
                    className="text-[11px] font-bold text-red-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-start">
                  <div className="sm:col-span-5 space-y-1">
                    <label className="font-bold text-zinc-700 block text-[11px]">Item Name / Model (List or Manual) *</label>
                    <OtherItemAutocomplete
                      value={item.name}
                      onChangeValue={(val) => onUpdateItem(oIdx, { name: val, partCode: '' })}
                      onPickOption={(opt) => onPickOption(oIdx, opt)}
                      options={options}
                      onRegisterProduct={() => onRegisterItemProduct(oIdx)}
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="font-bold text-zinc-700 block text-[11px]">Qty</label>
                    <input
                      type="number"
                      min="1"
                      value={item.qty}
                      onChange={(e) => {
                        const nextQty = Math.max(1, Number(e.target.value) || 1);
                        onUpdateItem(oIdx, {
                          qty: e.target.value,
                          amount: Number((nextQty * (Number(item.rate) || 0)).toFixed(2))
                        });
                      }}
                      className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 text-center font-mono font-bold text-zinc-900"
                    />
                  </div>
                  <div className="sm:col-span-3 space-y-1">
                    <label className="font-bold text-emerald-900 block text-[11px]">Unit Price / Paid (₹)</label>
                    <input
                      type="number"
                      step="any"
                      placeholder="0"
                      value={item.rate}
                      onChange={(e) => {
                        const nextRate = Number(e.target.value) || 0;
                        onUpdateItem(oIdx, {
                          rate: e.target.value,
                          amount: Number((qty * nextRate).toFixed(2))
                        });
                      }}
                      className="w-full bg-emerald-50/70 border border-emerald-300 rounded-xl px-2.5 py-1.5 font-mono font-bold text-emerald-950"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="font-bold text-zinc-500 block text-[11px]">Subtotal (₹)</label>
                    <div className="w-full bg-zinc-100 border border-zinc-200 rounded-xl px-2.5 py-1.5 font-mono font-black text-zinc-900 text-right">
                      ₹{formatRs(rowAmt)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label className="font-semibold text-zinc-600 block text-[11px]">Serial # (Optional — for Inverters)</label>
                    <input
                      type="text"
                      placeholder="Optional Serial #"
                      value={item.serialNumber || ''}
                      onChange={(e) => onUpdateItem(oIdx, { serialNumber: e.target.value })}
                      className="w-full bg-white border border-zinc-200 rounded-xl px-2.5 py-1 font-mono font-semibold uppercase text-zinc-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-zinc-600 block text-[11px]">Warranty (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. 24M"
                      value={item.warranty || ''}
                      onChange={(e) => onUpdateItem(oIdx, { warranty: e.target.value })}
                      className="w-full bg-white border border-zinc-200 rounded-xl px-2.5 py-1 font-mono text-zinc-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-zinc-600 block text-[11px]">Category / Note (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. Inverter, Brass Terminal..."
                      value={item.category || ''}
                      onChange={(e) => onUpdateItem(oIdx, { category: e.target.value })}
                      className="w-full bg-white border border-zinc-200 rounded-xl px-2.5 py-1 text-zinc-900"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function InlineSlabChartEditor({
  matchedChart,
  freeMonths,
  prorataMonths,
  totalMonths,
  runningMonth,
  stage,
  onUpdateSlabField,
  onAddSlab,
  onRemoveSlab,
  onCreateCustomChart,
  onResetDefaults,
  onOpenFullCalculator
}) {
  return (
    <div
      data-testid="inline-slab-chart-editor"
      className="bg-blue-50/60 border border-blue-200 rounded-xl p-3 space-y-2.5 text-[11px]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200/70 pb-2">
        <div>
          <div className="font-extrabold text-blue-950 flex items-center gap-1.5">
            <span>{matchedChart ? matchedChart.label : `No Slab Chart Matched (${freeMonths}F + ${prorataMonths}P)`}</span>
          </div>
          <div className="text-[11px] font-mono text-blue-800 mt-0.5 flex flex-wrap gap-2">
            <span>Free: Mo 1–{freeMonths}</span>
            <span>•</span>
            <span>{prorataMonths > 0 ? `Pro-Rata Range: Mo ${freeMonths + 1}–${totalMonths}` : 'No Pro-Rata Window'}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {matchedChart && (
            <button
              type="button"
              onClick={() => onAddSlab(matchedChart.id)}
              className="px-2 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-[11px] cursor-pointer"
            >
              + Add Slab
            </button>
          )}
          <button
            type="button"
            onClick={onResetDefaults}
            className="px-2 py-1 bg-white hover:bg-zinc-100 text-zinc-700 border border-zinc-200 font-semibold rounded-lg text-[11px] cursor-pointer"
          >
            Reset Defaults
          </button>
          {onOpenFullCalculator && (
            <button
              type="button"
              onClick={onOpenFullCalculator}
              className="px-2 py-1 bg-white hover:bg-zinc-100 text-blue-700 border border-blue-200 font-semibold rounded-lg text-[11px] cursor-pointer"
            >
              Open Full Calc
            </button>
          )}
        </div>
      </div>

      {matchedChart ? (
        <div className="space-y-1.5">
          <div className="grid grid-cols-12 gap-1.5 px-2 text-[11px] font-bold uppercase text-blue-900">
            <span className="col-span-3">From Mo.</span>
            <span className="col-span-3">To Mo.</span>
            <span className="col-span-4">Discount %</span>
            <span className="col-span-2 text-right">Action</span>
          </div>
          {(matchedChart.slabs || []).map((sl, idx) => {
            const isActiveTier = stage === 'PRORATA' &&
              runningMonth >= Number(sl.fromMonth) &&
              runningMonth <= Number(sl.toMonth);
            return (
              <div
                key={idx}
                className={`grid grid-cols-12 gap-1.5 items-center p-1.5 rounded-lg border font-mono ${
                  isActiveTier
                    ? 'bg-amber-100 border-amber-400 text-amber-950'
                    : 'bg-white border-blue-100 text-zinc-800'
                }`}
              >
                <div className="col-span-3">
                  <input
                    type="number"
                    min="1"
                    value={sl.fromMonth}
                    onChange={(e) => onUpdateSlabField(matchedChart.id, idx, 'fromMonth', e.target.value)}
                    aria-label={`Slab ${idx + 1} From Month`}
                    className="w-full bg-zinc-50 border border-zinc-300 rounded px-1.5 py-1 font-bold text-xs"
                  />
                </div>
                <div className="col-span-3">
                  <input
                    type="number"
                    min="1"
                    value={sl.toMonth}
                    onChange={(e) => onUpdateSlabField(matchedChart.id, idx, 'toMonth', e.target.value)}
                    aria-label={`Slab ${idx + 1} To Month`}
                    className="w-full bg-zinc-50 border border-zinc-300 rounded px-1.5 py-1 font-bold text-xs"
                  />
                </div>
                <div className="col-span-4 flex items-center gap-1">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={sl.discountPct}
                    onChange={(e) => onUpdateSlabField(matchedChart.id, idx, 'discountPct', e.target.value)}
                    aria-label={`Slab ${idx + 1} Discount %`}
                    className="w-full bg-zinc-50 border border-blue-300 rounded px-1.5 py-1 font-bold text-emerald-800 text-xs"
                  />
                  <span className="text-[11px] font-bold text-zinc-500">%</span>
                </div>
                <div className="col-span-2 flex items-center justify-end gap-1">
                  {isActiveTier && (
                    <span className="text-[11px] font-extrabold bg-amber-500 text-white px-1 rounded">NOW</span>
                  )}
                  <button
                    type="button"
                    disabled={(matchedChart.slabs || []).length <= 1}
                    onClick={() => onRemoveSlab(matchedChart.id, idx)}
                    title="Remove slab row"
                    className="px-1.5 py-0.5 text-red-600 hover:bg-red-50 rounded disabled:opacity-30 font-bold cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-blue-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-zinc-700 text-[11px]">
            Create an editable Pro-Rata slab table for <strong>{freeMonths}F + {prorataMonths}P</strong> right here:
          </span>
          <button
            type="button"
            disabled={prorataMonths <= 0}
            onClick={() => onCreateCustomChart({ freeMonths, prorataMonths })}
            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-bold rounded-lg text-[11px] cursor-pointer"
          >
            + Create Slab Chart ({freeMonths}F + {prorataMonths}P)
          </button>
        </div>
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
  onSubViewChange,
  onConvertedToBill,
  incomingPhotoChalan = null,
  onClearIncomingPhotoChalan,
  quickCreateNonce = 0,
  onDraftStatusChange,
  draftActionReq = null,
  onMinimizeNavigate
}) {
  const [localSubView, setLocalSubView] = useState('register'); // 'register' | 'calculator' | 'claims'
  const subView = activeSubView || localSubView;
  const setSubView = (nextView) => {
    setLocalSubView(nextView);
    if (onSubViewChange) onSubViewChange(nextView);
  };
  const [showProrataList, setShowProrataList] = useState(false);
  const [activeBatUnitIdx, setActiveBatUnitIdx] = useState(0);
  const [sideModelSearch, setSideModelSearch] = useState('');
  const [sideModelHighlightIdx, setSideModelHighlightIdx] = useState(0);
  const [nextBatAction, setNextBatAction] = useState('save'); // 'save' | 'add' | 'other'
  const [showOtherItemsSection, setShowOtherItemsSection] = useState(false);
  const [showOtherTypePicker, setShowOtherTypePicker] = useState(false);
  const [otherTypePickIdx, setOtherTypePickIdx] = useState(0);
  const [isChalanMinimized, setIsChalanMinimized] = useState(false);
  const [showChalanUnsavedModal, setShowChalanUnsavedModal] = useState(false);
  const chalanBaselineRef = useRef(null);
  const lastChalanDraftReqRef = useRef(0);
  const chalanFormRef = useRef(null);
  const sideModelListRef = useRef(null);
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [includeArchived, setIncludeArchived] = useState(true);
  const [archivedSales, setArchivedSales] = useState([]);
  const [filterField, setFilterField] = useState('ALL'); // Particular field filter: 'ALL', 'customerName', 'warranty', etc.
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [claimStatusSubFilter, setClaimStatusSubFilter] = useState('ALL'); // 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'
  const [sortBy, setSortBy] = useState('saleDate_desc');
  const [pageSize, setPageSize] = useState(50);
  const [currentPage, setCurrentPage] = useState(1);
  const tableScrollRef = useRef(null);

  useEffect(() => {
    setCurrentPage(1);
    if (tableScrollRef.current) tableScrollRef.current.scrollTop = 0;
  }, [search, filterField, statusFilter, claimStatusSubFilter, sortBy, includeArchived, pageSize]);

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
  const [showImportModal, setShowImportModal] = useState(false);
  const [expandedReplUnits, setExpandedReplUnits] = useState({}); // { [idx]: boolean } for collapsible trade-in/repl fields
  const [expandedEditReplUnits, setExpandedEditReplUnits] = useState({}); // { [idx]: boolean } in Edit Chalan modal
  const [detailModalSale, setDetailModalSale] = useState(null);
  const [inlineProrata, setInlineProrata] = useState(null); // { unitIdx, saleDate, claimDate, mrp, freeMonths, prorataMonths, convention, calcMethod }
  const [isEditingDetail, setIsEditingDetail] = useState(false);
  const [editDraft, setEditDraft] = useState(null);
  const [printChalanSale, setPrintChalanSale] = useState(null);
  const [deleteTargetSaleId, setDeleteTargetSaleId] = useState(null);
  const [claimTarget, setClaimTarget] = useState(null);
  const [claimNotes, setClaimNotes] = useState('');
  const [claimDecisionStatus, setClaimDecisionStatus] = useState('PENDING'); // 'PENDING' | 'APPROVED' | 'REJECTED'
  const [claimTicketNo, setClaimTicketNo] = useState('');
  const [claimReplModel, setClaimReplModel] = useState('');
  const [claimReplSerial, setClaimReplSerial] = useState('');
  const [claimReplSaleDate, setClaimReplSaleDate] = useState('');
  const [claimReplPrice, setClaimReplPrice] = useState('');
  const [claimRecordStatus, setClaimRecordStatus] = useState('CLAIMED'); // 'CLAIMED' | 'ACTIVE'
  const chalanNumberInputRef = useRef(null);
  const [newBatteryPrompt, setNewBatteryPrompt] = useState(null); // { mode: 'create' | 'edit', pendingPayload, units: [...] }
  const [registerBatteryProductModal, setRegisterBatteryProductModal] = useState(null); // { targetMode, unitIdx, fromSavePrompt, initialValues }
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
    warranty: '45F + 20P',
    freeMonths: null,
    proRataMonths: null,
    paidAmount: '',
    mrp: '',
    replacementBatteryModel: '',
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
    vehicleType: '',
    vehicleModel: '',
    vehicleNumber: '',
    batteries: [emptyBatteryUnitDraft()],
    otherItems: []
  });
  const [formState, setFormState] = useState(emptyForm);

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
    if (onRefreshData) await onRefreshData();
  };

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
    if (!incomingPhotoChalan?.extracted) return;
    const ext = incomingPhotoChalan.extracted;
    const base = emptyForm(sales);
    const items = Array.isArray(ext.items) ? ext.items : [];
    const batteryDrafts = [];
    const otherDrafts = [];
    const isBatteryLine = (it) => {
      const hay = `${it.partCode || ''} ${it.description || ''} ${it.englishName || ''} ${it.brandHint || ''}`.toLowerCase();
      return /battery|बैटरी|exide|amaron|luminous|epiq|mileage|xpress|matrix|din\d|mt40|fz|tz|ah\b/.test(hay);
    };

    items.forEach((it) => {
      const qty = Math.max(1, Number(it.qty) || 1);
      const rateNum = it.rate === '' || it.rate === null || it.rate === undefined ? '' : Number(it.rate);
      const label = it.description || it.partCode || '';
      if (isBatteryLine(it)) {
        for (let i = 0; i < qty; i++) {
          batteryDrafts.push({
            ...emptyBatteryUnitDraft(),
            batteryModel: it.partCode || label,
            brand: it.brandHint || (String(label).toLowerCase().includes('amaron') ? 'Amaron' : 'Exide'),
            paidAmount: rateNum !== '' && !Number.isNaN(rateNum) ? String(rateNum) : '',
            mrp: it.catalogRate ? String(it.catalogRate) : ''
          });
        }
      } else {
        const cleanRate = rateNum !== '' && !Number.isNaN(rateNum) ? rateNum : '';
        otherDrafts.push(emptyOtherItemDraft({
          partCode: it.partCode || '',
          name: label,
          qty,
          rate: cleanRate,
          amount: cleanRate === '' ? '' : Number((qty * cleanRate).toFixed(2))
        }));
      }
    });

    if (batteryDrafts.length === 0 && items.length > 0 && otherDrafts.length > 0) {
      const first = items[0];
      const rateNum = first.rate === '' || first.rate === null || first.rate === undefined ? '' : Number(first.rate);
      batteryDrafts.push({
        ...emptyBatteryUnitDraft(),
        batteryModel: first.partCode || first.description || '',
        paidAmount: rateNum !== '' && !Number.isNaN(rateNum) ? String(rateNum) : ''
      });
    }

    setSubView('register');
    setExpandedReplUnits({});
    setFormState({
      ...base,
      billNumber: ext.billNumber ? String(ext.billNumber) : base.billNumber,
      customerName: ext.customerName || '',
      customerPhone: ext.customerPhone || '',
      customerAddress: ext.customerAddress || '',
      vehicleModel: ext.vehicleModel || '',
      vehicleNumber: ext.vehicleNumber || '',
      batteries: batteryDrafts.length > 0 ? batteryDrafts : [emptyBatteryUnitDraft()],
      otherItems: otherDrafts
    });
    setShowNewModal(true);
    if (onClearIncomingPhotoChalan) onClearIncomingPhotoChalan();
  }, [incomingPhotoChalan]);

  useEffect(() => {
    if (!quickCreateNonce) return;
    if (!showNewModal) {
      setSubView('register');
      setFormState(emptyForm(sales));
      setExpandedReplUnits({});
      setActiveBatUnitIdx(0);
      setSideModelSearch('');
      setNextBatAction('save');
      setShowOtherItemsSection(false);
      setShowOtherTypePicker(false);
      setOtherTypePickIdx(0);
      setShowNewModal(true);
    }
  }, [quickCreateNonce]);

  useEffect(() => {
    if (showNewModal) {
      setIsChalanMinimized(false);
      const t = setTimeout(() => {
        const custEl = chalanFormRef.current?.querySelector('[data-bat-customer="1"]');
        if (custEl) {
          custEl.focus();
          if (typeof custEl.select === 'function') {
            try { custEl.select(); } catch (_) {}
          }
        } else if (chalanNumberInputRef.current) {
          chalanNumberInputRef.current.focus();
        }
      }, 60);
      const snapTimer = setTimeout(() => {
        chalanBaselineRef.current = JSON.stringify({
          billNumber: formState.billNumber,
          chalanNumber: formState.chalanNumber,
          saleDate: formState.saleDate,
          customerName: formState.customerName,
          customerPhone: formState.customerPhone,
          customerAddress: formState.customerAddress,
          batteryFitment: formState.batteryFitment,
          vehicleType: formState.vehicleType,
          vehicleModel: formState.vehicleModel,
          vehicleNumber: formState.vehicleNumber,
          batteries: formState.batteries,
          otherItems: formState.otherItems
        });
      }, 45);
      return () => { clearTimeout(t); clearTimeout(snapTimer); };
    }
    chalanBaselineRef.current = null;
    setIsChalanMinimized(false);
    setShowChalanUnsavedModal(false);
  }, [showNewModal]);

  const currentChalanSnapshot = showNewModal ? JSON.stringify({
    billNumber: formState.billNumber,
    chalanNumber: formState.chalanNumber,
    saleDate: formState.saleDate,
    customerName: formState.customerName,
    customerPhone: formState.customerPhone,
    customerAddress: formState.customerAddress,
    batteryFitment: formState.batteryFitment,
    vehicleType: formState.vehicleType,
    vehicleModel: formState.vehicleModel,
    vehicleNumber: formState.vehicleNumber,
    batteries: formState.batteries,
    otherItems: formState.otherItems
  }) : null;

  const isChalanDirty = Boolean(
    showNewModal &&
    chalanBaselineRef.current !== null &&
    currentChalanSnapshot !== chalanBaselineRef.current
  );

  const requestCloseChalan = () => {
    if (isChalanDirty) {
      setShowChalanUnsavedModal(true);
    } else {
      setShowNewModal(false);
    }
  };

  const handleMinimizeChalan = () => {
    setIsChalanMinimized(true);
    if (onMinimizeNavigate) onMinimizeNavigate();
  };

  useEffect(() => {
    if (!onDraftStatusChange) return;
    if (!showNewModal) {
      onDraftStatusChange(null);
      return;
    }
    const batCount = (formState.batteries || []).length;
    const who = String(formState.customerName || '').trim() || 'Walk-in';
    onDraftStatusChange({
      open: true,
      minimized: isChalanMinimized,
      dirty: isChalanDirty,
      label: `Chalan • ${who} (${batCount})`
    });
  }, [showNewModal, isChalanMinimized, isChalanDirty, formState.customerName, formState.batteries, onDraftStatusChange]);

  useEffect(() => {
    if (!draftActionReq || !draftActionReq.ts || draftActionReq.ts === lastChalanDraftReqRef.current) return;
    lastChalanDraftReqRef.current = draftActionReq.ts;
    if (draftActionReq.type === 'restore' && showNewModal) {
      setIsChalanMinimized(false);
    } else if (draftActionReq.type === 'close' && showNewModal) {
      setIsChalanMinimized(false);
      setTimeout(() => requestCloseChalan(), 20);
    }
  }, [draftActionReq]);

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

  // Catalog + Priority Inverters / Terminals / Accessories for Chalan "Other Items" picker
  const otherItemCatalogOptions = useMemo(() => {
    const prods = Object.values(allProducts || {});
    const mapped = prods
      .filter(p => p && p.partCode)
      .map(p => {
        const hay = `${p.partCode || ''} ${p.description || ''} ${p.category || ''}`;
        const isPriority = OTHER_CHALAN_KW_RE.test(hay) && !isBatteryCatalogProduct(p);
        const isInverter = /\b(inverter|iups|home\s*ups|ups)\b/i.test(hay);
        return {
          id: `OTH:${p.partCode}`,
          partCode: String(p.partCode || '').trim(),
          name: String(p.description || p.partCode || '').trim(),
          description: p.description || '',
          brand: p.brand || '',
          category: p.category || (isInverter ? 'Inverter' : (isPriority ? 'Accessory' : '')),
          rate: Number(p.finalPriceWithTax || p.mrp || 0),
          warranty: p.warranty || '',
          isPriority: isPriority || isInverter
        };
      });
    mapped.sort((a, b) => {
      if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    return mapped;
  }, [allProducts]);

  const handleOtherItemChange = (isEdit, oIdx, patch) => {
    const setter = isEdit ? setEditDraft : setFormState;
    setter(prev => ({
      ...prev,
      otherItems: (prev.otherItems || []).map((it, idx) => (idx === oIdx ? { ...it, ...patch } : it))
    }));
  };

  const handleAddOtherItem = (isEdit, preset = {}) => {
    const setter = isEdit ? setEditDraft : setFormState;
    setter(prev => ({
      ...prev,
      otherItems: [...(prev.otherItems || []), emptyOtherItemDraft(preset)]
    }));
  };

  const handleRemoveOtherItem = (isEdit, oIdx) => {
    const setter = isEdit ? setEditDraft : setFormState;
    setter(prev => ({
      ...prev,
      otherItems: (prev.otherItems || []).filter((_, idx) => idx !== oIdx)
    }));
  };

  const handlePickOtherItemOption = (isEdit, oIdx, opt) => {
    const current = isEdit ? editDraft?.otherItems?.[oIdx] : formState?.otherItems?.[oIdx];
    const qty = Math.max(1, Number(current?.qty) || 1);
    const rate = Number(opt?.rate) || 0;
    handleOtherItemChange(isEdit, oIdx, {
      partCode: opt.partCode || '',
      name: opt.name || opt.partCode || '',
      category: opt.category || current?.category || '',
      rate: rate > 0 ? rate : (current?.rate || ''),
      amount: rate > 0 ? Number((qty * rate).toFixed(2)) : (current?.amount || ''),
      warranty: opt.warranty || current?.warranty || ''
    });
  };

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
          freeMonths: null,
          proRataMonths: null,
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

  const allUniqueBrands = useMemo(() => {
    const prodBrands = Object.values(allProducts || {}).map(p => p?.brand).filter(Boolean);
    return Array.from(new Set([
      'Exide', 'Amaron', 'SF Sonic', 'Luminous', 'Microtek', 'MG India', 'Bajaj', 'Bosch', 'Mahindra',
      ...(settings?.customBrands || []),
      ...prodBrands
    ])).sort();
  }, [allProducts, settings]);

  const isKnownBatteryProduct = (rawModel) => {
    const clean = String(rawModel || '').trim().toLowerCase();
    if (!clean || clean === 'custom battery') return true;
    if (modelCatalogOptions.some(m => String(m.name || '').trim().toLowerCase() === clean)) return true;
    const upper = clean.toUpperCase();
    if (allProducts?.[upper]) return true;
    return Object.values(allProducts || {}).some(p =>
      (p?.previousPartCodes || []).some(old => String(old || '').trim().toUpperCase() === upper)
    );
  };

  const openBatteryProductRegistration = (unitObj, targetMode, unitIdx, fromSavePrompt = false) => {
    const modelCode = String(unitObj?.batteryModel || '').trim().toUpperCase();
    const taxList = Array.isArray(settings?.taxSlabs) && settings.taxSlabs.length > 0 ? settings.taxSlabs : [];
    const defaultBatGst = taxList.includes('28%') ? '28%' : (taxList.includes('18%') ? '18%' : (taxList[0] || '28%'));
    const mrpVal = Number(unitObj?.mrp || unitObj?.paidAmount || 0);
    setRegisterBatteryProductModal({
      targetScope: 'battery',
      targetMode,
      unitIdx,
      fromSavePrompt,
      initialValues: {
        partCode: modelCode,
        description: modelCode ? `${modelCode} Battery` : '',
        brand: unitObj?.brand || 'Exide',
        category: 'Battery',
        hsn: '8507',
        gst: defaultBatGst,
        warranty: unitObj?.warranty || '',
        mrp: mrpVal > 0 ? mrpVal : ''
      }
    });
  };

  const openOtherItemProductRegistration = (itemObj, targetMode, oIdx) => {
    const rawName = String(itemObj?.name || '').trim();
    const looksInverter = /\b(inverter|iups|ups)\b/i.test(`${rawName} ${itemObj?.category || ''}`);
    const taxList = Array.isArray(settings?.taxSlabs) && settings.taxSlabs.length > 0 ? settings.taxSlabs : [];
    const defaultGst = taxList.includes('18%') ? '18%' : (taxList[0] || '18%');
    const mrpVal = Number(itemObj?.rate || 0);
    setRegisterBatteryProductModal({
      targetScope: 'other',
      targetMode,
      unitIdx: oIdx,
      fromSavePrompt: false,
      initialValues: {
        partCode: rawName.toUpperCase().replace(/\s+/g, '-').slice(0, 24),
        description: rawName,
        brand: looksInverter ? 'Exide' : 'MG India',
        category: itemObj?.category || (looksInverter ? 'Inverter' : ''),
        hsn: looksInverter ? '8504' : '84329090',
        gst: defaultGst,
        warranty: itemObj?.warranty || '',
        mrp: mrpVal > 0 ? mrpVal : ''
      }
    });
  };

  const executeRecordBatterySale = async (salePayload) => {
    try {
      const res = await recordBatterySaleApi(salePayload);
      if (res && res.success) {
        setShowNewModal(false);
        await loadSales();
        if (onRefreshData) onRefreshData();
      }
    } catch (err) {
      alert('Error registering battery chalan: ' + err.message);
    }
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
          replacementBatteryModel: String(u.replacementBatteryModel || '').trim(),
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

    const cleanedOtherItems = (formState.otherItems || [])
      .filter(o => String(o?.name || o?.partCode || '').trim())
      .map(o => {
        const qty = Math.max(1, Number(o.qty) || 1);
        const rate = Number(o.rate) || 0;
        return {
          ...o,
          partCode: String(o.partCode || '').trim().toUpperCase(),
          name: String(o.name || o.partCode || '').trim(),
          category: String(o.category || '').trim(),
          qty,
          rate,
          amount: Number((qty * rate).toFixed(2)),
          serialNumber: String(o.serialNumber || '').trim().toUpperCase(),
          warranty: String(o.warranty || '').trim()
        };
      });

    const salePayload = {
      billNumber: formState.billNumber.trim(),
      chalanNumber: formState.chalanNumber.trim(),
      saleDate: formState.saleDate.trim(),
      customerName: formState.customerName.trim(),
      customerAddress: formState.customerAddress.trim(),
      customerPhone: formState.customerPhone.trim(),
      batteryFitment: resolvedFitment,
      vehicleType: String(formState.vehicleType || '').trim(),
      vehicleModel: String(formState.vehicleModel || '').trim(),
      vehicleNumber: String(formState.vehicleNumber || '').trim().toUpperCase(),
      batteries: cleanedUnits,
      otherItems: cleanedOtherItems
    };

    const unregisteredUnits = [];
    rawUnits.forEach((u, uIdx) => {
      const m = String(u.batteryModel || '').trim();
      if (m.length >= 2 && !isKnownBatteryProduct(m)) {
        unregisteredUnits.push({
          uIdx,
          batteryModel: m.toUpperCase(),
          brand: u.brand || 'Exide',
          warranty: u.warranty || '',
          mrp: Number(u.mrp) || Number(u.paidAmount) || 0,
          paidAmount: Number(u.paidAmount) || 0
        });
      }
    });

    if (unregisteredUnits.length > 0) {
      setNewBatteryPrompt({ mode: 'create', pendingPayload: salePayload, units: unregisteredUnits });
      return;
    }

    await executeRecordBatterySale(salePayload);
  };

  const openFullDetailsModal = (sale) => {
    const units = (Array.isArray(sale.batteries) && sale.batteries.length > 0 ? sale.batteries : [sale]).map(u => {
      const savedTotal = Number(u.warrantyMonths) || 0;
      const savedPro = Number(u.proRataMonths) || 0;
      return {
        ...emptyBatteryUnitDraft(),
        ...u,
        freeMonths: savedTotal > 0 ? Math.max(0, savedTotal - savedPro) : null,
        proRataMonths: savedTotal > 0 ? savedPro : null,
        replacementBatterySaleDate: u.replacementBatterySaleDate || ''
      };
    });
    setDetailModalSale(sale);
    setEditDraft({
      ...sale,
      batteries: units,
      otherItems: Array.isArray(sale.otherItems) ? sale.otherItems.map(o => emptyOtherItemDraft(o)) : [],
      customFitmentInput: '',
      customModelInput: ''
    });
    setAddingSiblingSerial('');
    setShowAddSiblingBox(false);
    setExpandedEditReplUnits({});
    setInlineProrata(null);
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
            // Do NOT duplicate paidAmount/replacementBatteryAmount across split units — prevents multiplying chalan total!
            paidAmount: pIdx === 0 ? (Number(u.paidAmount) || 0) : 0,
            sellingPrice: pIdx === 0 ? (Number(u.sellingPrice) || 0) : 0,
            replacementBatteryAmount: pIdx === 0 ? (Number(u.replacementBatteryAmount) || 0) : 0,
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

  const executeUpdateBatterySale = async (saleId, updatePayload) => {
    try {
      const res = await updateBatterySaleApi(saleId, updatePayload);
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
        replacementBatteryModel: String(u.replacementBatteryModel || '').trim(),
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

    const cleanedOtherItems = (editDraft.otherItems || [])
      .filter(o => String(o?.name || o?.partCode || '').trim())
      .map(o => {
        const qty = Math.max(1, Number(o.qty) || 1);
        const rate = Number(o.rate) || 0;
        return {
          ...o,
          partCode: String(o.partCode || '').trim().toUpperCase(),
          name: String(o.name || o.partCode || '').trim(),
          category: String(o.category || '').trim(),
          qty,
          rate,
          amount: Number((qty * rate).toFixed(2)),
          serialNumber: String(o.serialNumber || '').trim().toUpperCase(),
          warranty: String(o.warranty || '').trim()
        };
      });

    const updatePayload = {
      billNumber: editDraft.billNumber,
      chalanNumber: editDraft.chalanNumber,
      saleDate: editDraft.saleDate,
      customerName: editDraft.customerName,
      customerAddress: editDraft.customerAddress,
      customerPhone: editDraft.customerPhone,
      batteryFitment: resolvedFitment,
      vehicleType: String(editDraft.vehicleType || '').trim(),
      vehicleModel: String(editDraft.vehicleModel || '').trim(),
      vehicleNumber: String(editDraft.vehicleNumber || '').trim().toUpperCase(),
      batteries: updatedUnits,
      otherItems: cleanedOtherItems
    };

    const unregisteredUnits = [];
    (editDraft.batteries || []).forEach((u, uIdx) => {
      const m = String(u.batteryModel || '').trim();
      if (m.length >= 2 && !isKnownBatteryProduct(m)) {
        unregisteredUnits.push({
          uIdx,
          batteryModel: m.toUpperCase(),
          brand: u.brand || 'Exide',
          warranty: u.warranty || '',
          mrp: Number(u.mrp) || Number(u.paidAmount) || 0,
          paidAmount: Number(u.paidAmount) || 0
        });
      }
    });

    if (unregisteredUnits.length > 0) {
      setNewBatteryPrompt({ mode: 'edit', saleId: editDraft.saleId, pendingPayload: updatePayload, units: unregisteredUnits });
      return;
    }

    await executeUpdateBatterySale(editDraft.saleId, updatePayload);
  };

  const handleSkipNewBatteriesAndSave = async () => {
    if (!newBatteryPrompt) return;
    const { mode, saleId, pendingPayload } = newBatteryPrompt;
    setNewBatteryPrompt(null);
    if (mode === 'edit') {
      await executeUpdateBatterySale(saleId, pendingPayload);
    } else {
      await executeRecordBatterySale(pendingPayload);
    }
  };

  const handleConvertChalanToBill = async (sale) => {
    if (!sale?.saleId) return;
    try {
      const res = await convertChalanToBillApi(sale.saleId);
      if (res && res.success) {
        await loadSales();
        if (onRefreshData) await onRefreshData();
        setDetailModalSale(null);
        if (onConvertedToBill && res.invoice) {
          onConvertedToBill(res.invoice);
        }
      }
    } catch (err) {
      alert('Error converting chalan to bill: ' + err.message);
    }
  };

  const handleBatteryProductAdded = async (productData) => {
    const res = await addProductManualApi(productData);
    const savedProd = res?.item || {
      ...productData,
      finalPriceWithTax: Number(productData.mrp) || 0
    };
    const unitIdx = registerBatteryProductModal?.unitIdx;
    const targetScope = registerBatteryProductModal?.targetScope || 'battery';
    const targetMode = registerBatteryProductModal?.targetMode || 'create';
    const fromSavePrompt = Boolean(registerBatteryProductModal?.fromSavePrompt);
    const savedPrice = Number(savedProd.finalPriceWithTax || savedProd.mrp || 0);
    const savedMrp = Number(savedProd.mrp || savedPrice || 0);

    if (targetScope === 'other') {
      if (unitIdx !== undefined && unitIdx !== null) {
        const list = targetMode === 'edit' ? editDraft?.otherItems : formState?.otherItems;
        const curQty = Math.max(1, Number(list?.[unitIdx]?.qty) || 1);
        const unitRate = savedPrice > 0 ? savedPrice : (Number(list?.[unitIdx]?.rate) || 0);
        handleOtherItemChange(targetMode === 'edit', unitIdx, {
          partCode: savedProd.partCode,
          name: savedProd.description || savedProd.partCode,
          category: savedProd.category || list?.[unitIdx]?.category || '',
          rate: unitRate > 0 ? unitRate : '',
          amount: Number((curQty * unitRate).toFixed(2)),
          warranty: savedProd.warranty || list?.[unitIdx]?.warranty || ''
        });
      }
      if (onRefreshData) await onRefreshData();
      return;
    }

    const parsedW = parseWarrantyString(savedProd.warranty || '');
    const unitPatch = {
      batteryModel: savedProd.partCode,
      brand: savedProd.brand || 'Exide',
      warranty: savedProd.warranty || undefined,
      saveModelToCustomList: false,
      ...(savedMrp > 0 ? { mrp: savedMrp } : {}),
      ...(savedPrice > 0 ? { paidAmount: savedPrice } : {})
    };
    if (!unitPatch.warranty) delete unitPatch.warranty;

    if (unitIdx !== undefined && unitIdx !== null) {
      if (targetMode === 'create') {
        updateFormBatteryUnit(unitIdx, unitPatch);
      } else if (targetMode === 'edit') {
        updateEditDraftBatteryUnit(unitIdx, { ...unitPatch, model: savedProd.partCode });
      }
    }

    if (onRefreshData) await onRefreshData();

    if (fromSavePrompt && newBatteryPrompt) {
      const remaining = newBatteryPrompt.units.filter(x => x.uIdx !== unitIdx);
      const nextPayload = {
        ...newBatteryPrompt.pendingPayload,
        batteries: (newBatteryPrompt.pendingPayload.batteries || []).map((bu, idx) => {
          if (idx !== unitIdx) return bu;
          return {
            ...bu,
            batteryModel: savedProd.partCode,
            model: savedProd.partCode,
            brand: savedProd.brand || bu.brand,
            warranty: savedProd.warranty || bu.warranty,
            warrantyMonths: savedProd.warranty ? parsedW.totalMonths : bu.warrantyMonths,
            proRataMonths: savedProd.warranty ? parsedW.prorataMonths : bu.proRataMonths,
            mrp: savedMrp > 0 ? savedMrp : bu.mrp,
            paidAmount: savedPrice > 0 ? savedPrice : bu.paidAmount,
            saveModelToCustomList: false
          };
        })
      };

      if (remaining.length > 0) {
        setNewBatteryPrompt({ ...newBatteryPrompt, pendingPayload: nextPayload, units: remaining });
      } else {
        setNewBatteryPrompt(null);
        if (newBatteryPrompt.mode === 'edit') {
          await executeUpdateBatterySale(newBatteryPrompt.saleId, nextPayload);
        } else {
          await executeRecordBatterySale(nextPayload);
        }
      }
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

  const openClaimStatusModal = (sale, unit = null, prefillNotes = '') => {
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
    setClaimReplModel(targetUnit.replacementBatteryModel || '');
    setClaimReplSerial(targetUnit.replacementBatterySerial || '');
    setClaimReplSaleDate(targetUnit.replacementBatterySaleDate || '');
    setClaimReplPrice(targetUnit.replacementBatteryAmount > 0 ? String(targetUnit.replacementBatteryAmount) : '');
    setClaimNotes(targetUnit.claimNotes || prefillNotes || '');
  };

  const handleQuickClaimSubmit = async (e) => {
    e.preventDefault();
    if (!claimTarget) return;
    const unitId = claimTarget.targetUnit?.unitId;
    const prevUnitStatus = claimTarget.targetUnit?.status || claimTarget.status;
    try {
      let res;
      if (
        prevUnitStatus === 'ACTIVE' &&
        claimRecordStatus === 'CLAIMED' &&
        !claimTicketNo.trim() &&
        claimDecisionStatus === 'PENDING' &&
        !claimReplModel.trim() &&
        !claimReplSerial.trim() &&
        !claimReplSaleDate.trim() &&
        !(Number(claimReplPrice) > 0)
      ) {
        res = await claimBatteryWarrantyApi(claimTarget.saleId, claimNotes, unitId);
      } else {
        res = await updateBatterySaleApi(claimTarget.saleId, {
          unitId,
          status: claimRecordStatus,
          claimStatus: claimRecordStatus === 'ACTIVE' ? 'NONE' : claimDecisionStatus,
          exideTicketNo: claimTicketNo.trim().toUpperCase(),
          replacementBatteryModel: claimReplModel.trim(),
          replacementBatterySerial: claimReplSerial.trim().toUpperCase(),
          replacementBatterySaleDate: claimReplSaleDate.trim(),
          replacementBatteryAmount: Number(claimReplPrice) || 0,
          claimNotes: claimNotes.trim()
        });
      }
      if (res && res.success) {
        setClaimTarget(null);
        setClaimNotes('');
        setClaimTicketNo('');
        setClaimReplModel('');
        setClaimReplSerial('');
        setClaimReplSaleDate('');
        setClaimReplPrice('');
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
    previewOrPrint(`Battery_Chalan_${sale.chalanNumber || sale.billNumber || 'Print'}`);
  };

  const handleSaveChalanPdf = (sale) => {
    setPrintChalanSale(sale);
    exportAsPdf(`Battery_Chalan_${(sale.chalanNumber || sale.billNumber || 'Chalan').replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`);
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

  const toggleInlineProrataForUnit = (sale, unit, unitIdx) => {
    if (inlineProrata && inlineProrata.unitIdx === unitIdx) {
      setInlineProrata(null);
      return;
    }
    const target = unit || (Array.isArray(sale.batteries) && sale.batteries[0]) || sale;
    const hasWarranty = Boolean(String(target.warranty || '').trim() || Number(target.warrantyMonths) > 0);
    const pw = hasWarranty ? parseWarrantyString(target.warranty) : null;
    const catalogProd = allProducts?.[target.batteryModel];
    const liveMrp = Number(catalogProd?.mrp || target.mrp || target.paidAmount || 0);
    setInlineProrata({
      unitIdx,
      batteryModel: target.batteryModel || '',
      warranty: target.warranty || '',
      saleDate: sale.saleDate || getTodayDmy(),
      claimDate: getTodayDmy(),
      mrp: liveMrp > 0 ? String(liveMrp) : '',
      freeMonths: pw ? String(pw.convention === 'TOTAL_INCLUDES_PRORATA' ? (target.warrantyMonths || pw.totalMonths) : pw.freeMonths) : '',
      prorataMonths: pw ? String(target.proRataMonths ?? pw.prorataMonths ?? 0) : '',
      convention: pw ? pw.convention : 'FREE_PLUS_PRORATA',
      calcMethod: 'EXIDE_CHART',
      showSlabEditor: false
    });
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

  // Pre-index products by upper-cased partCode once (avoids O(sales * products) scan on load)
  const productsByUpperCode = useMemo(() => {
    const map = new Map();
    if (!allProducts) return map;
    for (const [k, p] of Object.entries(allProducts)) {
      if (!p) continue;
      map.set(String(k).trim().toUpperCase(), p);
      if (p.partCode) {
        const pc = String(p.partCode).trim().toUpperCase();
        if (!map.has(pc)) map.set(pc, p);
      }
    }
    return map;
  }, [allProducts]);

  const enrichSalesList = (list) => {
    const todayObj = new Date();
    return (list || []).map(s => {
      const units = Array.isArray(s.batteries) && s.batteries.length > 0 ? s.batteries : [s];
      const liveBatteries = units.map(u => {
        const hasWarranty = Boolean(String(u.warranty || '').trim() || Number(u.warrantyMonths) > 0);
        if (!hasWarranty) {
          return {
            ...u,
            liveEval: {
              stage: 'UNSET',
              freeMonths: 0,
              prorataMonths: 0,
              totalMonths: 0,
              runningMonth: 0,
              daysUsed: 0,
              discountPct: 0,
              discountAmount: 0,
              customerPayable: 0,
              matchedChart: null
            }
          };
        }
        const modelKey = String(u.batteryModel || '').trim().toUpperCase();
        const catProd = allProducts?.[u.batteryModel] || productsByUpperCode.get(modelKey);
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
      return { ...s, _saleDateTs: parseDmyToDateObj(s.saleDate).getTime(), liveBatteries, liveEval: liveBatteries[0].liveEval };
    });
  };

  const salesWithLiveStage = useMemo(
    () => enrichSalesList(sales),
    [sales, allProducts, productsByUpperCode, exideCharts]
  );

  const archivedSalesWithLiveStage = useMemo(() => {
    const activeIds = new Set(sales.map(s => s.saleId || s.billNumber));
    return enrichSalesList(archivedSales.filter(s => !activeIds.has(s.saleId || s.billNumber)));
  }, [archivedSales, sales, allProducts, productsByUpperCode, exideCharts]);

  const warrantyStats = useMemo(() => {
    let claimed = 0;
    let expired = 0;
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const s of salesWithLiveStage) {
      const units = s.liveBatteries || [];
      let hasClaimed = false;
      let hasExpired = false;
      let hasPending = false;
      let hasApproved = false;
      let hasRejected = false;
      for (const u of units) {
        if (u.status === 'CLAIMED') {
          hasClaimed = true;
          const st = (u.claimStatus && u.claimStatus !== 'NONE') ? u.claimStatus : 'PENDING';
          if (st === 'PENDING') hasPending = true;
          else if (st === 'APPROVED') hasApproved = true;
          else if (st === 'REJECTED') hasRejected = true;
        }
        if (u.status === 'EXPIRED') hasExpired = true;
      }
      if (hasClaimed) claimed++;
      if (hasExpired) expired++;
      if (hasPending) pending++;
      if (hasApproved) approved++;
      if (hasRejected) rejected++;
    }
    return { claimed, expired, pending, approved, rejected };
  }, [salesWithLiveStage]);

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
      const otherFields = (Array.isArray(s.otherItems) ? s.otherItems : []).flatMap(o => [
        o.partCode, o.name, o.category, o.serialNumber, o.warranty
      ]);
      const hay = [
        s.billNumber,
        s.chalanNumber,
        s.saleDate,
        s.customerName,
        s.customerAddress,
        s.customerPhone,
        s.batteryFitment,
        s.vehicleType,
        s.vehicleModel,
        s.vehicleNumber,
        ...unitFields,
        ...otherFields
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
        const da = a._saleDateTs ?? parseDmyToDateObj(a.saleDate).getTime();
        const db = b._saleDateTs ?? parseDmyToDateObj(b.saleDate).getTime();
        return (da - db) * mult;
      }
      if (field === 'paidAmount') {
        return ((Number(a.paidAmount) || 0) - (Number(b.paidAmount) || 0)) * mult;
      }
      return String(a[field] || '').localeCompare(String(b[field] || ''), undefined, { numeric: true }) * mult;
    });
  }, [salesWithLiveStage, archivedSalesWithLiveStage, includeArchived, statusFilter, claimStatusSubFilter, filterField, search, sortBy]);

  const selectableFilteredSales = useMemo(
    () => filteredAndSortedSales.filter(s => !s._archiveFy),
    [filteredAndSortedSales]
  );

  // Clear stale selection whenever filters/search change so hidden rows are never deleted accidentally
  useEffect(() => {
    setSelectedSaleIds(new Set());
  }, [search, filterField, statusFilter, claimStatusSubFilter, includeArchived]);

  const allFilteredChalansSelected = selectableFilteredSales.length > 0 &&
    selectableFilteredSales.every(s => selectedSaleIds.has(s.saleId));

  const toggleSelectAllChalans = () => {
    if (allFilteredChalansSelected) {
      setSelectedSaleIds(new Set());
    } else {
      setSelectedSaleIds(new Set(selectableFilteredSales.map(s => s.saleId)));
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

  const handleUpdateChartSlabField = (chartId, slabIdx, field, rawVal) => {
    setExideCharts(prev => prev.map(ch => {
      if (ch.id !== chartId) return ch;
      const numVal = Number(rawVal) || 0;
      const cleanVal = field === 'discountPct'
        ? Math.min(100, Math.max(0, numVal))
        : Math.max(1, numVal);
      const slabs = (ch.slabs || []).map((sl, idx) =>
        idx === slabIdx ? { ...sl, [field]: cleanVal } : sl
      );
      return { ...ch, slabs };
    }));
  };

  const handleAddChartSlab = (chartId) => {
    setExideCharts(prev => prev.map(ch => {
      if (ch.id !== chartId) return ch;
      const existing = ch.slabs || [];
      const last = existing[existing.length - 1];
      const nextFrom = last ? Number(last.toMonth) + 1 : (Number(ch.freeMonths) || 0) + 1;
      const nextTo = nextFrom + 2;
      const nextPct = last ? Math.max(5, Number(last.discountPct) - 5) : 25;
      return {
        ...ch,
        slabs: [...existing, { fromMonth: nextFrom, toMonth: nextTo, discountPct: nextPct }]
      };
    }));
  };

  const handleRemoveChartSlab = (chartId, slabIdx) => {
    setExideCharts(prev => prev.map(ch => {
      if (ch.id !== chartId || (ch.slabs || []).length <= 1) return ch;
      return {
        ...ch,
        slabs: ch.slabs.filter((_, idx) => idx !== slabIdx)
      };
    }));
  };

  const handleCreateCustomChart = ({ freeMonths, prorataMonths }) => {
    const freeM = Math.max(0, Number(freeMonths) || 0);
    const proM = Math.max(1, Number(prorataMonths) || 1);
    const totalM = freeM + proM;
    const step = Math.max(3, Math.ceil(proM / 4));
    const slabs = [];
    let cur = freeM + 1;
    let pct = 45;
    while (cur <= totalM) {
      const to = Math.min(totalM, cur + step - 1);
      slabs.push({ fromMonth: cur, toMonth: to, discountPct: pct });
      cur = to + 1;
      pct = Math.max(15, pct - 10);
    }
    const chartId = `CUSTOM_${freeM}F_${proM}P_${Date.now().toString().slice(-4)}`;
    const newChart = {
      id: chartId,
      label: `Custom Slab (${freeM}F + ${proM}P = ${totalM}M)`,
      prefixes: [],
      freeMonths: freeM,
      prorataMonths: proM,
      totalMonths: totalM,
      slabs
    };
    setExideCharts(prev => [newChart, ...prev]);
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
              <span className="text-[11px] font-extrabold px-1.5 py-0.5 rounded-full bg-zinc-900 text-white">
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
      case 'vehicleType':
        return item.vehicleType
          ? <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-800">{item.vehicleType}</span>
          : <span className="text-zinc-300">—</span>;
      case 'vehicleModel':
        return item.vehicleModel
          ? <span className="text-[11px] font-semibold text-zinc-800">{item.vehicleModel}</span>
          : <span className="text-zinc-300">—</span>;
      case 'vehicleNumber':
        return item.vehicleNumber
          ? <span className="font-mono font-bold text-zinc-900">{item.vehicleNumber}</span>
          : <span className="text-zinc-300">—</span>;
      case 'batteryModel':
        return (
          <div className="space-y-1">
            {units.map((u, idx) => (
              <div key={u.unitId || idx} className="font-semibold text-zinc-900">
                {isMulti && <span className="font-mono text-[11px] text-zinc-400 mr-1">#{idx + 1}</span>}
                {u.batteryModel || u.model || '—'}
              </div>
            ))}
            {Array.isArray(item.otherItems) && item.otherItems.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {item.otherItems.map((o, oIdx) => (
                  <span key={o.itemId || oIdx} className="inline-block text-[11px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200">
                    +{o.qty > 1 ? `${o.qty}× ` : ''}{o.name}
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      case 'serialNumber':
        return (
          <div className="space-y-1">
            {units.map((u, idx) => (
              <div key={u.unitId || idx} className="font-mono font-bold text-zinc-900">
                {isMulti && <span className="text-[11px] text-zinc-400 mr-1">#{idx + 1}</span>}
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
                {u.warranty ? (
                  <span className="font-mono font-bold text-purple-800 bg-purple-50 px-2 py-0.5 rounded border border-purple-200 inline-block">
                    {u.warranty}
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold text-zinc-400 bg-zinc-100 px-2 py-0.5 rounded border border-zinc-200 inline-block">
                    Manual at Claim
                  </span>
                )}
              </div>
            ))}
          </div>
        );
      case 'freePeriod':
        return (
          <div className="space-y-1">
            {units.map((u, idx) => {
              const ev = u.liveEval;
              const unset = !ev || ev.stage === 'UNSET';
              return (
                <div key={u.unitId || idx} className="font-mono text-[11px] flex items-center gap-1.5">
                  <span className="font-bold text-emerald-800">{unset ? '—' : `${ev.freeMonths}m`}</span>
                  {u.status === 'ACTIVE' && ev?.stage === 'FREE_REPLACEMENT' && (
                    <span className="text-[11px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">ACTIVE</span>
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
              const unset = !ev || ev.stage === 'UNSET';
              return (
                <div key={u.unitId || idx} className="font-mono text-[11px] flex items-center gap-1.5">
                  <span className="font-bold text-zinc-700">{unset ? '—' : `${ev.prorataMonths}m`}</span>
                  {u.status === 'ACTIVE' && ev?.stage === 'PRORATA' && (
                    <span className="text-[11px] font-extrabold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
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
                {isMulti && <span className="text-[11px] text-zinc-400 mr-1">#{idx + 1}</span>}
                {Number(u.paidAmount) > 0 ? `₹${formatRs(u.paidAmount)}` : <span className="text-zinc-400 font-normal">—</span>}
              </div>
            ))}
            {Array.isArray(item.otherItems) && item.otherItems.length > 0 && (
              <div className="text-[11px] font-bold text-indigo-700">
                +₹{formatRs(item.otherItemsTotal || item.otherItems.reduce((a, b) => a + (Number(b.amount) || 0), 0))} other (Tot: ₹{formatRs(item.grandTotal || ((Number(item.paidAmount) || 0) + (Number(item.otherItemsTotal) || 0)))})
              </div>
            )}
          </div>
        );
      case 'replacementBattery':
        return (
          <div className="space-y-1">
            {units.map((u, idx) => {
              const validReplSn = isValidReplacementSerial(u.replacementBatterySerial);
              const hasRepl = Boolean(u.replacementBatteryModel || u.replacementBatteryAh || validReplSn || u.replacementBatterySaleDate || u.replacementBatteryAmount > 0);
              const replTitle = u.replacementBatteryModel || u.replacementBatteryAh || ((validReplSn || u.replacementBatterySaleDate) ? 'Replacement Battery' : 'Old Battery Adj.');
              return (
                <div key={u.unitId || idx} className="font-mono text-[11px]">
                  {hasRepl ? (
                    <div className="space-y-0.5">
                      <div>
                        {isMulti && <span className="text-[11px] text-zinc-400 mr-1">#{idx + 1}</span>}
                        <span className="font-bold text-zinc-800">{replTitle}</span>
                        {u.replacementBatteryAmount > 0 && (
                          <span className="text-emerald-700 ml-1">(-₹{formatRs(u.replacementBatteryAmount)})</span>
                        )}
                      </div>
                      {validReplSn && (
                        <div className="text-[11px] text-zinc-500">S/N: {u.replacementBatterySerial}</div>
                      )}
                      {u.replacementBatterySaleDate && (
                        <div className="text-[11px] text-blue-700 font-semibold">Repl Date: {u.replacementBatterySaleDate}</div>
                      )}
                    </div>
                  ) : <span className="text-zinc-300">—</span>}
                </div>
              );
            })}
          </div>
        );
      case 'status':
        return (
          <div className="space-y-1">
            {units.map((u, idx) => (
              <div key={u.unitId || idx} className="flex items-center gap-1 flex-wrap">
                {isMulti && <span className="font-mono text-[11px] text-zinc-400">#{idx + 1}</span>}
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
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
                  <span className={`px-1.5 py-0.5 rounded text-[11px] font-extrabold border ${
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
    <div className="flex-1 flex flex-col min-h-0 print:block print:pb-0">

      {/* Printable Battery Chalan View (Includes all battery units stored inside this single Chalan) */}
      {subView !== 'claims' && printChalanSale && (() => {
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
                <div className="text-[11px] font-bold uppercase text-zinc-500 print:text-black">Customer Name & Mobile</div>
                <div className="font-bold text-sm">{printChalanSale.customerName || 'Walk-in Customer'}</div>
                <div className="font-mono">{printChalanSale.customerPhone || '—'}</div>
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase text-zinc-500 print:text-black">Address, Fitment &amp; Vehicle</div>
                <div>{printChalanSale.customerAddress || '—'}</div>
                <div className="font-semibold mt-0.5">
                  Fitment: {printChalanSale.batteryFitment || '—'}
                  {(printChalanSale.vehicleType || printChalanSale.vehicleModel || printChalanSale.vehicleNumber) && (
                    <span className="ml-2">
                      • Vehicle: {[printChalanSale.vehicleType, printChalanSale.vehicleModel, printChalanSale.vehicleNumber].filter(Boolean).join(' • ')}
                    </span>
                  )}
                </div>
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
                {chalanUnits.map((u, uIdx) => (
                  <tr key={u.unitId || `${u.serialNumber}_${uIdx}`}>
                    <td className="border border-zinc-900 print:border-black p-2 font-bold">{u.batteryModel}</td>
                    <td className="border border-zinc-900 print:border-black p-2 font-mono font-bold">
                      {u.serialNumber}
                      {chalanUnits.length > 1 && <span className="text-[11px] ml-1.5 font-normal">({u.status})</span>}
                    </td>
                    <td className="border border-zinc-900 print:border-black p-2 text-center font-mono font-bold">{u.warranty}</td>
                    <td className="border border-zinc-900 print:border-black p-2">
                      <div>
                        {u.replacementBatteryModel || u.replacementBatteryAh || ((isValidReplacementSerial(u.replacementBatterySerial) || u.replacementBatterySaleDate) ? 'Replacement Battery' : (u.replacementBatteryAmount > 0 ? 'Old Battery Adj.' : 'None'))}
                        {u.replacementBatteryAmount > 0 ? ` (₹${formatRs(u.replacementBatteryAmount)})` : ''}
                      </div>
                      {isValidReplacementSerial(u.replacementBatterySerial) && (
                        <div className="font-mono text-[11px]">S/N: {u.replacementBatterySerial}</div>
                      )}
                      {u.replacementBatterySaleDate && (
                        <div className="font-mono text-[11px]">Repl Date: {u.replacementBatterySaleDate}</div>
                      )}
                    </td>
                    <td className="border border-zinc-900 print:border-black p-2 text-right font-mono font-black text-sm">
                      ₹{formatRs(u.paidAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {Array.isArray(printChalanSale.otherItems) && printChalanSale.otherItems.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-black uppercase tracking-wider text-zinc-800 print:text-black">
                  Other Items Included (Inverters / Terminals / Accessories)
                </div>
                <table className="w-full border border-zinc-900 print:border-black border-collapse">
                  <thead className="bg-zinc-100 print:bg-white">
                    <tr>
                      <th className="border border-zinc-900 print:border-black p-2 text-left">Item / Model</th>
                      <th className="border border-zinc-900 print:border-black p-2 text-left">Serial #</th>
                      <th className="border border-zinc-900 print:border-black p-2 text-center">Warranty</th>
                      <th className="border border-zinc-900 print:border-black p-2 text-center">Qty × Rate</th>
                      <th className="border border-zinc-900 print:border-black p-2 text-right">Amount (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {printChalanSale.otherItems.map((o, oIdx) => (
                      <tr key={o.itemId || oIdx}>
                        <td className="border border-zinc-900 print:border-black p-2 font-bold">
                          {o.name}
                          {o.category && <span className="ml-1.5 text-[11px] font-normal">({o.category})</span>}
                        </td>
                        <td className="border border-zinc-900 print:border-black p-2 font-mono">{o.serialNumber || '—'}</td>
                        <td className="border border-zinc-900 print:border-black p-2 text-center font-mono">{o.warranty || '—'}</td>
                        <td className="border border-zinc-900 print:border-black p-2 text-center font-mono">{o.qty || 1} × ₹{formatRs(o.rate)}</td>
                        <td className="border border-zinc-900 print:border-black p-2 text-right font-mono font-black text-sm">₹{formatRs(o.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="text-right font-mono font-black text-base pt-1">
                  Chalan Grand Total: ₹{formatRs(
                    printChalanSale.grandTotal || (
                      chalanUnits.reduce((a, b) => a + (Number(b.paidAmount) || 0), 0) +
                      printChalanSale.otherItems.reduce((a, b) => a + (Number(b.amount) || 0), 0)
                    )
                  )}
                </div>
              </div>
            )}

            <div className="pt-8 flex justify-between text-[11px] font-bold">
              <div>Customer Signature</div>
              <div>Authorized Signatory ({branchDetails?.storeName || 'Shrisaimotor'})</div>
            </div>
          </div>
        );
      })()}

      {/* Main Interactive Screen Wrapper (hidden during clean chalan print, but allows ExideClaimSheet to print independently) */}
      <div className={subView === 'claims' ? 'flex-1 flex flex-col gap-3 min-h-0 print:block' : 'flex-1 flex flex-col gap-3 min-h-0 print:hidden'}>

        {/* Compact Sticky Top Module Header Bar (sidebar already switches List / Calculator / Claim Sheet) */}
        <div className="shrink-0 bg-white border border-zinc-200/90 rounded-2xl px-4 py-2.5 shadow-sm flex flex-wrap items-center justify-between gap-2.5 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-zinc-900 text-white flex items-center justify-center shadow-xs shrink-0">
              <BatteryCharging className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-zinc-900 leading-tight truncate">
                {subView === 'calculator'
                  ? 'Pro-Rata Warranty Calculator'
                  : subView === 'claims'
                    ? 'Exide Claim Sheet'
                    : 'Battery Chalan Register'}
              </h2>
              <p className="text-[11px] text-zinc-500 truncate hidden sm:block">
                {subView === 'calculator'
                  ? 'Step-chart warranty & payable calculator'
                  : subView === 'claims'
                    ? 'Claim tracking & printable Exide sheets'
                    : `${sales.length.toLocaleString('en-IN')} chalans • Manual date, warranty & Excel export`}
              </p>
            </div>
          </div>

          {subView === 'register' && (
            <div className="flex flex-wrap items-center gap-1.5 justify-end">
              <button
                type="button"
                onClick={() => setShowFieldsConfigModal(true)}
                className="px-2.5 py-1.5 bg-white hover:bg-zinc-50 text-zinc-800 border border-zinc-300 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
                <span>Fields ({visibleColumnDefs.length})</span>
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={handleExportSelectedExcel}
                className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>{isExporting ? 'Exporting...' : 'Export Excel'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowImportModal(true)}
                className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <UploadCloud className="w-3.5 h-3.5 text-blue-600" />
                <span>Import Excel</span>
              </button>

              <button
                type="button"
                onClick={() => { setFormState(emptyForm(sales)); setExpandedReplUnits({}); setShowNewModal(true); }}
                className="px-3.5 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Battery Chalan</span>
              </button>
            </div>
          )}
        </div>

        {/* SUBVIEW 1: EXIDE PRO-RATA WARRANTY CALCULATOR */}
        {subView === 'calculator' && (
          <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 print:overflow-visible">
          <div className="bg-white border border-zinc-200/90 rounded-3xl p-6 shadow-xs space-y-5 w-full">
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
                      <option value="">-- Load Sale Record ({sales.length}) --</option>
                      {sales.map(s => (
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
                      onChange={(e) => setCalcSaleDate(prev => formatTypedDate(e.target.value, prev))}
                      className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-2 font-mono font-bold text-zinc-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-zinc-700 block">Return / Claim Date (DD/MM/YYYY)</label>
                    <input
                      type="text"
                      placeholder="DD/MM/YYYY"
                      value={calcClaimDate}
                      onChange={(e) => setCalcClaimDate(prev => formatTypedDate(e.target.value, prev))}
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
                        <span className="text-[11px] text-zinc-400 block font-sans">Battery Age Used</span>
                        <span className="text-lg font-black">{prorateResult.monthsUsedExact} months</span>
                        <span className="text-[11px] text-zinc-400 block">({prorateResult.daysUsed} days · Mo {prorateResult.runningMonth})</span>
                      </div>
                      <div>
                        <span className="text-[11px] text-zinc-400 block font-sans">Free / Pro-Rata / Total</span>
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
                          className="text-[11px] font-semibold text-zinc-500 hover:underline cursor-pointer"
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
          </div>
        )}

        {/* SUBVIEW 1.5: EXIDE SERVICE CLAIM DISPATCH SHEET (#15) */}
        {subView === 'claims' && (
          <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 print:overflow-visible">
          <ExideClaimSheet
            sales={sales}
            settings={settings}
            modelOptions={modelCatalogOptions}
            onSynced={loadSales}
          />
          </div>
        )}

        {/* SUBVIEW 2: BATTERY CHALAN REGISTER (Sticky compact header + fast pagination) */}
        {subView === 'register' && (() => {
          const totalFiltered = filteredAndSortedSales.length;
          const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
          const safePage = Math.min(Math.max(1, currentPage), totalPages);
          const startIdx = (safePage - 1) * pageSize;
          const endIdx = Math.min(startIdx + pageSize, totalFiltered);
          const pagedSales = filteredAndSortedSales.slice(startIdx, endIdx);

          const goToPage = (p) => {
            const next = Math.min(Math.max(1, p), totalPages);
            setCurrentPage(next);
            if (tableScrollRef.current) tableScrollRef.current.scrollTop = 0;
          };

          const pageButtons = [];
          if (totalPages <= 7) {
            for (let i = 1; i <= totalPages; i++) pageButtons.push(i);
          } else {
            pageButtons.push(1);
            if (safePage > 3) pageButtons.push('...');
            const winStart = Math.max(2, safePage - 1);
            const winEnd = Math.min(totalPages - 1, safePage + 1);
            for (let i = winStart; i <= winEnd; i++) pageButtons.push(i);
            if (safePage < totalPages - 2) pageButtons.push('...');
            pageButtons.push(totalPages);
          }

          return (
          <div className="flex-1 min-h-0 flex flex-col gap-2 print:block">
            {/* Sticky Compact Controls Block (Pro-Rata Alert + Status Pills + Search/Filter Bar) */}
            <div className="shrink-0 space-y-2 print:hidden">
              {inProrataUnits.length > 0 && (
                <div className="bg-amber-50 border border-amber-300 rounded-xl px-3 py-1.5 space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-amber-950 flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>
                        <strong>{inProrataUnits.length}</strong> {inProrataUnits.length === 1 ? 'battery' : 'batteries'} currently in Pro-Rata
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setShowProrataList(v => !v)}
                        className="px-2 py-0.5 bg-white hover:bg-amber-100 text-amber-950 border border-amber-300 font-bold rounded-lg text-[11px] cursor-pointer"
                      >
                        {showProrataList ? 'Hide' : 'View List'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatusFilter(statusFilter === 'IN_PRORATA' ? 'ALL' : 'IN_PRORATA')}
                        className="px-2.5 py-0.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg text-[11px] cursor-pointer"
                      >
                        {statusFilter === 'IN_PRORATA' ? 'Show All' : `Filter (${inProrataNowSales.length})`}
                      </button>
                    </div>
                  </div>
                  {showProrataList && (
                    <div className="flex flex-wrap gap-1.5 pt-1.5 border-t border-amber-200 max-h-28 overflow-y-auto">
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

              {/* Compact Single-Row Status Filter Pills + Search/Filter/Order Bar */}
              <div className="bg-white border border-zinc-200/90 rounded-2xl p-2.5 shadow-2xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { id: 'ALL', label: 'All Chalans', count: sales.length, activeClass: 'bg-zinc-900 text-white border-zinc-900' },
                      { id: 'IN_FREE', label: 'Free Period', count: inFreeNowCount, activeClass: 'bg-emerald-700 text-white border-emerald-700' },
                      { id: 'IN_PRORATA', label: 'Pro-Rata Now', count: inProrataNowSales.length, activeClass: 'bg-amber-600 text-white border-amber-600' },
                      { id: 'CLAIMED', label: 'Claimed', count: warrantyStats.claimed, activeClass: 'bg-amber-900 text-white border-amber-900' },
                      { id: 'EXPIRED', label: 'Expired', count: warrantyStats.expired, activeClass: 'bg-zinc-700 text-white border-zinc-700' }
                    ].map(pill => (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => {
                          setStatusFilter(pill.id);
                          if (pill.id !== 'CLAIMED') setClaimStatusSubFilter('ALL');
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold cursor-pointer transition ${
                          statusFilter === pill.id ? pill.activeClass : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
                        }`}
                      >
                        <span>{pill.label}</span>
                        <span className={`font-mono px-1.5 py-0.2 rounded-md text-[10px] font-black ${
                          statusFilter === pill.id ? 'bg-white/20 text-white' : 'bg-white text-zinc-900 border border-zinc-200/80'
                        }`}>
                          {pill.count.toLocaleString('en-IN')}
                        </span>
                      </button>
                    ))}
                  </div>

                  {statusFilter === 'CLAIMED' && (
                    <div className="flex flex-wrap items-center gap-1 text-[11px]">
                      {[
                        { id: 'ALL', label: 'All', cnt: warrantyStats.claimed },
                        { id: 'PENDING', label: 'Pending', cnt: warrantyStats.pending },
                        { id: 'APPROVED', label: 'Approved', cnt: warrantyStats.approved },
                        { id: 'REJECTED', label: 'Rejected', cnt: warrantyStats.rejected }
                      ].map(st => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setClaimStatusSubFilter(st.id)}
                          className={`px-2 py-0.5 rounded-lg font-bold border transition cursor-pointer ${
                            claimStatusSubFilter === st.id
                              ? 'bg-zinc-900 text-white border-zinc-900'
                              : 'bg-amber-50 hover:bg-amber-100 text-amber-950 border-amber-200'
                          }`}
                        >
                          {st.label} ({st.cnt})
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Search + Filter Field + Order By + Archive */}
                <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2">
                  <div className="flex items-center gap-1.5 bg-zinc-50 border border-zinc-200 rounded-xl px-2.5 py-1.5 text-xs shrink-0">
                    <span className="font-bold text-zinc-500 text-[10px] uppercase whitespace-nowrap">Field:</span>
                    <select
                      value={filterField}
                      onChange={(e) => setFilterField(e.target.value)}
                      className="font-bold text-zinc-900 bg-transparent focus:outline-none cursor-pointer text-xs"
                    >
                      <option value="ALL">All Fields</option>
                      {CHALAN_FIELDS.map(f => (
                        <option key={f.key} value={f.key}>{f.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="relative flex-1 min-w-0">
                    <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={
                        filterField === 'ALL'
                          ? 'Search Bill #, Chalan #, Date, Name, Mobile, Model, Serial #...'
                          : `Filter by ${CHALAN_FIELDS.find(f => f.key === filterField)?.label || filterField}...`
                      }
                      className="w-full bg-zinc-50 focus:bg-white border border-zinc-200 rounded-xl pl-8 pr-7 py-1.5 text-xs font-medium text-zinc-900 focus:outline-none focus:border-zinc-900"
                    />
                    {search && (
                      <button onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 bg-zinc-50 border border-zinc-200 rounded-xl px-2.5 py-1.5 text-xs shrink-0">
                    <span className="font-bold text-zinc-500 text-[10px] uppercase whitespace-nowrap">Sort:</span>
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value)}
                      className="font-bold text-zinc-900 bg-transparent focus:outline-none cursor-pointer text-xs"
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
                      <option value="vehicleType_asc">Vehicle Type (A-Z)</option>
                      <option value="vehicleModel_asc">Vehicle Model (A-Z)</option>
                      <option value="paidAmount_desc">Paid Amount (High-Low)</option>
                      <option value="paidAmount_asc">Paid Amount (Low-High)</option>
                    </select>
                  </div>

                  <label
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-900 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                    title="Include archived past financial years when searching"
                  >
                    <input
                      type="checkbox"
                      checked={includeArchived}
                      onChange={(e) => setIncludeArchived(e.target.checked)}
                    />
                    <Archive className="w-3.5 h-3.5 text-amber-700" />
                    <span>Archive</span>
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
                <div className="bg-zinc-900 text-white px-4 py-2 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs animate-pop">
                  <div className="flex items-center gap-2.5">
                    <span className="bg-blue-600 px-2 py-0.5 rounded-md font-mono font-bold">
                      {selectedSaleIds.size} Selected
                    </span>
                    <button
                      type="button"
                      onClick={toggleSelectAllChalans}
                      className="text-blue-300 hover:underline font-bold cursor-pointer"
                    >
                      {allFilteredChalansSelected ? 'Clear All' : `Select All ${totalFiltered}`}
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
            </div>

            {/* Dynamic Ordered Chalan Table (Sticky thead + Pinned Bottom Pagination) */}
            <div className="flex-1 min-h-0 flex flex-col bg-white border border-zinc-200/80 rounded-2xl overflow-hidden shadow-2xs print:overflow-visible">
              <div className="shrink-0 px-3.5 py-1.5 bg-zinc-50/80 border-b border-zinc-200/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 print:hidden">
                <div className="flex items-center gap-2 font-semibold">
                  <span>
                    {totalFiltered === 0
                      ? '0 chalans'
                      : `Showing ${startIdx + 1}–${endIdx} of ${totalFiltered.toLocaleString('en-IN')} chalans`}
                  </span>
                  {totalFiltered > 0 && (
                    <button
                      type="button"
                      onClick={toggleSelectAllChalans}
                      className="px-2 py-0.5 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 rounded-md font-bold cursor-pointer"
                    >
                      {allFilteredChalansSelected ? 'Clear Selection' : `Select All (${selectableFilteredSales.length})`}
                    </button>
                  )}
                </div>
                <span className="text-[11px] text-zinc-400">Page {safePage} / {totalPages} • Double-click row to edit</span>
              </div>
              <div ref={tableScrollRef} className="flex-1 min-h-0 overflow-auto custom-h-scroll print:overflow-visible">
                <table className="w-full text-left text-xs ssm-zebra-table">
                  <thead className="sticky top-0 z-10 bg-zinc-50 border-b border-zinc-200/80 shadow-[0_1px_0_0_#e4e4e7] text-zinc-600 font-bold uppercase text-[11px] print:static print:shadow-none">
                    <tr>
                      <th className="py-2.5 px-3 w-8 text-center">
                        <input
                          type="checkbox"
                          checked={allFilteredChalansSelected}
                          onChange={toggleSelectAllChalans}
                          className="w-3.5 h-3.5 cursor-pointer"
                        />
                      </th>
                      {visibleColumnDefs.map(col => (
                        <th key={col.key} className="py-2.5 px-3.5 whitespace-nowrap">
                          {col.label}
                        </th>
                      ))}
                      <th className="py-2.5 px-3.5 text-right whitespace-nowrap">Actions</th>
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

                    {!loading && pagedSales.map(item => {
                      const isArchived = Boolean(item._archiveFy);
                      return (
                      <tr
                        key={`${item._archiveFy || 'active'}_${item.saleId}`}
                        onClick={() => openFullDetailsModal(item)}
                        onDoubleClick={() => { openFullDetailsModal(item); if (!isArchived) setIsEditingDetail(true); }}
                        className={`hover:bg-blue-100 cursor-pointer transition group ${selectedSaleIds.has(item.saleId) ? 'bg-blue-50/70' : ''} ${isArchived ? 'bg-amber-50/35' : ''}`}
                        title={isArchived ? 'Archived Chalan — click to view or print' : 'Click to view • Double-click to edit Battery Chalan directly'}
                      >
                        <td
                          className="py-3 px-3 text-center"
                          onClick={(e) => e.stopPropagation()}
                          onDoubleClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            disabled={isArchived}
                            checked={!isArchived && selectedSaleIds.has(item.saleId)}
                            onChange={() => !isArchived && toggleSelectOneChalan(item.saleId)}
                            title={isArchived ? 'Archived records cannot be deleted' : 'Select chalan'}
                            className="w-3.5 h-3.5 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                          />
                        </td>
                        {visibleColumnDefs.map((col, cIdx) => (
                          <td key={col.key} className="py-3 px-3.5 whitespace-nowrap">
                            {renderChalanCell(item, col.key)}
                            {cIdx === 0 && isArchived && (
                              <span className="ml-1.5 inline-block text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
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
                              <button
                                type="button"
                                onClick={() => handleConvertChalanToBill(item)}
                                className="px-2 py-1 text-[11px] font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg transition cursor-pointer flex items-center gap-1"
                                title="Convert this Chalan into a Tax Bill"
                              >
                                <ArrowRightLeft className="w-3 h-3" /> Bill
                              </button>
                            )}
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

              {/* Pinned Bottom Pagination Bar */}
              {!loading && totalFiltered > 0 && (
                <div className="shrink-0 px-3.5 py-2 bg-zinc-50 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-2 text-xs print:hidden">
                  <div className="flex flex-wrap items-center gap-2 text-zinc-600">
                    <span>
                      <strong>{startIdx + 1}–{endIdx}</strong> of <strong>{totalFiltered.toLocaleString('en-IN')}</strong>
                    </span>
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500 ml-1">
                      <span>Rows:</span>
                      <select
                        value={pageSize}
                        onChange={(e) => setPageSize(Number(e.target.value))}
                        className="bg-white border border-zinc-300 rounded-lg px-2 py-0.5 font-bold text-zinc-900 cursor-pointer focus:outline-none focus:border-zinc-900"
                      >
                        {[25, 50, 100, 200].map(sz => (
                          <option key={sz} value={sz}>{sz}</option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="flex items-center gap-1 flex-wrap">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => goToPage(safePage - 1)}
                      className="px-2.5 py-1 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed font-bold text-zinc-700 inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Prev</span>
                    </button>

                    {pageButtons.map((p, idx) =>
                      p === '...' ? (
                        <span key={`dots_${idx}`} className="px-1.5 text-zinc-400 font-bold">…</span>
                      ) : (
                        <button
                          key={p}
                          type="button"
                          onClick={() => goToPage(p)}
                          className={`min-w-[28px] px-2 py-1 rounded-lg font-mono font-bold text-[11px] border cursor-pointer transition ${
                            p === safePage
                              ? 'bg-zinc-900 text-white border-zinc-900'
                              : 'bg-white hover:bg-zinc-100 text-zinc-700 border-zinc-200'
                          }`}
                        >
                          {p}
                        </button>
                      )
                    )}

                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => goToPage(safePage + 1)}
                      className="px-2.5 py-1 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed font-bold text-zinc-700 inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
          );
        })()}

      </div>

      {/* NEW BATTERY CHALAN — Full-Screen Tally-Style Workspace (Full Enter / Backspace / Arrow Accessibility) */}
      {showNewModal && (() => {
        const units = formState.batteries || [];
        const safeUnitIdx = activeBatUnitIdx < units.length ? activeBatUnitIdx : 0;
        const activeUnit = units[safeUnitIdx] || {};
        const modelQuery = String(sideModelSearch || activeUnit.batteryModel || '').trim().toLowerCase();
        const modelTokens = modelQuery ? modelQuery.split(/\s+/).filter(Boolean) : [];
        const panelModelMatches = (modelTokens.length === 0
          ? modelCatalogOptions
          : modelCatalogOptions.filter((opt) => {
              const hay = `${opt.name || ''} ${opt.description || ''} ${opt.brand || ''} ${opt.warranty || ''} ${opt.capacityAh || ''}`.toLowerCase();
              return modelTokens.every((t) => hay.includes(t));
            })
        ).slice(0, 80);

        const batSum = units.reduce((a, b) => a + (Number(b.paidAmount) || 0), 0);
        const othSum = (formState.otherItems || []).reduce((a, b) => a + (Number(b.amount) || (Math.max(1, Number(b.qty) || 1) * (Number(b.rate) || 0))), 0);

        const scrollModelIntoView = (idx) => {
          setTimeout(() => {
            const btn = sideModelListRef.current?.querySelector(`[data-bat-side-item="${idx}"]`);
            if (btn && typeof btn.scrollIntoView === 'function') {
              btn.scrollIntoView({ block: 'nearest' });
            }
          }, 0);
        };

        const pickModelFromSidePanel = (opt) => {
          handleSelectModelOption(opt, false, safeUnitIdx);
          setSideModelSearch('');
          setSideModelHighlightIdx(0);
          setTimeout(() => {
            const serialEl = chalanFormRef.current?.querySelector(`[data-bat-serial="${safeUnitIdx}"]`);
            if (serialEl) {
              serialEl.focus();
              if (typeof serialEl.select === 'function') {
                try { serialEl.select(); } catch (_) {}
              }
            }
          }, 30);
        };

        const handleChalanFormKeyDown = (e) => {
          if (e.ctrlKey && e.key === 'Enter') {
            e.preventDefault();
            handleRegisterBattery(e);
            return;
          }
          const tag = e.target?.tagName;
          const type = String(e.target?.type || '').toLowerCase();

          // Tally Backspace:
          // 1. On empty Battery Model of Battery #2+, delete that empty battery card & jump to previous Battery's Model
          // 2. On any empty input/textarea, <select>, button, or checkbox, step back to the previous field
          if (
            e.key === 'Backspace' &&
            !e.defaultPrevented &&
            !e.ctrlKey && !e.metaKey && !e.altKey
          ) {
            const batModelAttr = e.target?.dataset?.batModel;
            if (batModelAttr !== undefined && String(e.target.value || '') === '') {
              const uIdx = Number(batModelAttr);
              const u = units[uIdx];
              const wTrim = String(u?.warranty || '').trim();
              const isEmptyUnit = u &&
                !String(u.batteryModel || '').trim() &&
                !String(u.serialNumber || '').trim() &&
                !String(u.paidAmount || '').trim() &&
                (!wTrim || wTrim === '45F + 20P');
              if (uIdx > 0 && units.length > 1 && isEmptyUnit) {
                e.preventDefault();
                e.stopPropagation();
                const prevIdx = uIdx - 1;
                setFormState(s => ({ ...s, batteries: s.batteries.filter((_, i) => i !== uIdx) }));
                setActiveBatUnitIdx(prevIdx);
                setSideModelSearch('');
                setTimeout(() => {
                  const prevEl = chalanFormRef.current?.querySelector(`[data-bat-model="${prevIdx}"]`);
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

            const isEmptyText =
              (tag === 'INPUT' || tag === 'TEXTAREA') &&
              !['checkbox', 'radio', 'button', 'submit', 'file'].includes(type) &&
              String(e.target.value || '') === '';
            const isNonText = tag === 'SELECT' || tag === 'BUTTON' || type === 'checkbox' || type === 'radio';

            if (isEmptyText || isNonText) {
              const moved = retreatFormFocus(e.target, chalanFormRef.current);
              if (moved) {
                e.preventDefault();
                e.stopPropagation();
                return;
              }
            }
            return;
          }

          if (e.key !== 'Enter' || e.defaultPrevented || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
          if (type === 'submit' || tag === 'BUTTON') return;

          // After the last battery's Paid Amount, jump straight to the single Save Battery Chalan button
          const batPaidAttr = e.target?.dataset?.batPaid;
          if (batPaidAttr !== undefined && Number(batPaidAttr) === units.length - 1) {
            const saveBtn = chalanFormRef.current?.querySelector('[data-bat-save-btn="1"]');
            if (saveBtn) {
              e.preventDefault();
              e.stopPropagation();
              saveBtn.focus();
              return;
            }
          }

          if (advanceFormFocus(e.target, chalanFormRef.current)) {
            e.preventDefault();
            e.stopPropagation();
          }
        };

        return (
          <div
            data-ssm-modal={isChalanMinimized ? undefined : '1'}
            role="dialog"
            aria-modal="true"
            aria-label="New Battery Chalan"
            className={isChalanMinimized ? 'hidden' : 'fixed inset-0 z-50 bg-zinc-100 flex flex-col w-screen h-dvh pb-14 overflow-hidden print:hidden'}
            ref={(el) => {
              if (el) el.__ssmEscapeClose = () => requestCloseChalan();
            }}
          >
            {/* Wrap ENTIRE modal (header inputs + left form + right browser) so Enter/Backspace flow from Chalan # -> Save */}
            <form
              ref={chalanFormRef}
              onSubmit={handleRegisterBattery}
              onKeyDown={handleChalanFormKeyDown}
              className="flex-1 min-h-0 flex flex-col overflow-hidden text-xs"
            >
              {/* Compact Full-Width Dark Header Bar */}
              <div className="shrink-0 bg-zinc-900 text-white px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500 text-zinc-950 flex items-center justify-center shrink-0">
                    <BatteryCharging className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold leading-tight truncate">New Battery Chalan</h3>
                    <p className="text-[11px] text-zinc-400 hidden sm:block">
                      <kbd className="px-1 bg-zinc-800 border border-zinc-700 rounded font-mono text-[10px] text-zinc-200">Enter</kbd> next field •{' '}
                      <kbd className="px-1 bg-zinc-800 border border-zinc-700 rounded font-mono text-[10px] text-zinc-200">Backspace</kbd> (empty) previous / delete card •{' '}
                      <kbd className="px-1 bg-zinc-800 border border-zinc-700 rounded font-mono text-[10px] text-zinc-200">↑/↓ + Enter</kbd> pick model •{' '}
                      <kbd className="px-1 bg-zinc-800 border border-zinc-700 rounded font-mono text-[10px] text-zinc-200">Ctrl+Enter</kbd> save
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <label className="flex items-center gap-1.5">
                    <span className="text-zinc-400 font-semibold whitespace-nowrap">Bill #:</span>
                    <input
                      type="text"
                      value={formState.billNumber}
                      onChange={(e) => setFormState(s => ({ ...s, billNumber: e.target.value }))}
                      placeholder="E-1"
                      className="w-24 px-2.5 py-1 bg-zinc-800 border border-zinc-700 rounded-lg font-mono font-bold text-white focus:outline-none focus:border-emerald-400"
                    />
                  </label>
                  <label className="flex items-center gap-1.5">
                    <span className="text-zinc-400 font-semibold whitespace-nowrap">Chalan #:</span>
                    <input
                      ref={chalanNumberInputRef}
                      type="text"
                      value={formState.chalanNumber}
                      onChange={(e) => setFormState(s => ({ ...s, chalanNumber: e.target.value }))}
                      placeholder="CH-1"
                      className="w-24 px-2.5 py-1 bg-zinc-800 border border-zinc-700 rounded-lg font-mono font-bold text-white focus:outline-none focus:border-emerald-400"
                    />
                  </label>
                  <label className="flex items-center gap-1.5">
                    <span className="text-zinc-400 font-semibold whitespace-nowrap">Date:</span>
                    <input
                      type="text"
                      required
                      value={formState.saleDate}
                      onChange={(e) => setFormState(s => ({ ...s, saleDate: formatTypedDate(e.target.value, s.saleDate) }))}
                      placeholder="DD/MM/YYYY"
                      className="w-28 px-2.5 py-1 bg-zinc-800 border border-zinc-700 rounded-lg font-mono font-bold text-white focus:outline-none focus:border-emerald-400"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleMinimizeChalan}
                    aria-label="Minimize battery chalan to check prices"
                    title="Minimize draft & open Price Book (F4)"
                    className="px-2 py-1 rounded-lg text-zinc-300 hover:text-white hover:bg-zinc-800 cursor-pointer inline-flex items-center gap-1 text-[11px] font-bold"
                  >
                    <Minus className="w-4 h-4" />
                    <span className="hidden sm:inline">Minimize</span>
                  </button>
                  <button
                    type="button"
                    onClick={requestCloseChalan}
                    aria-label="Close new battery chalan"
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Two-Pane Body: Left Form | Right Live Battery Model Browser */}
              <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
                {/* LEFT PANE */}
                <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-white">
                  {/* Lined-Up Customer + Vehicle Strip */}
                  <div className="shrink-0 px-4 sm:px-5 py-3 border-b border-zinc-200 bg-zinc-50/80 space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-4">
                        <label className="font-bold text-zinc-700 block mb-1 text-[11px] uppercase tracking-wider">Customer Name</label>
                        <input
                          type="text"
                          data-bat-customer="1"
                          value={formState.customerName}
                          onChange={(e) => setFormState(s => ({ ...s, customerName: e.target.value }))}
                          placeholder="Full name"
                          className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-1.5 font-semibold text-zinc-900 focus:outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="font-bold text-zinc-700 block mb-1 text-[11px] uppercase tracking-wider">Mobile Number</label>
                        <input
                          type="text"
                          value={formState.customerPhone}
                          onChange={(e) => setFormState(s => ({ ...s, customerPhone: e.target.value }))}
                          placeholder="10-digit mobile"
                          className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-1.5 font-mono font-semibold text-zinc-900 focus:outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10"
                        />
                      </div>
                      <div className="sm:col-span-5">
                        <label className="font-bold text-zinc-700 block mb-1 text-[11px] uppercase tracking-wider">Address</label>
                        <input
                          type="text"
                          value={formState.customerAddress}
                          onChange={(e) => setFormState(s => ({ ...s, customerAddress: e.target.value }))}
                          placeholder="Village / Area / City"
                          className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-1.5 font-medium text-zinc-900 focus:outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
                      <div>
                        <label className="font-semibold text-zinc-600 block mb-1 text-[11px]">Battery Fitment</label>
                        <CustomSelectField
                          value={formState.batteryFitment === '__CUSTOM__' ? '' : (formState.batteryFitment || '')}
                          onChange={(val) => setFormState(s => ({ ...s, batteryFitment: val, customFitmentInput: '' }))}
                          options={fitmentOptions}
                          showPlaceholder={false}
                          placeholder="-- Select Fitment --"
                          customOptionLabel="+ Add Custom Fitment..."
                          customInputPlaceholder="e.g. Harvester, Combine..."
                          onAddCustomOption={(val) => handleSaveCustomVehicleOption('batteryFitments', fitmentOptions, val)}
                          selectClassName="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 font-bold text-zinc-900 focus:border-zinc-900 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-zinc-600 block mb-1 text-[11px]">Vehicle Type</label>
                        <CustomSelectField
                          value={formState.vehicleType || ''}
                          onChange={(val) => setFormState(s => ({ ...s, vehicleType: val }))}
                          options={vehicleTypeOptions}
                          placeholder="-- Select Type --"
                          customOptionLabel="+ Add Custom Vehicle Type..."
                          customInputPlaceholder="e.g. Combine, JCB, Harvester..."
                          onAddCustomOption={(val) => handleSaveCustomVehicleOption('vehicleTypes', DEFAULT_VEHICLE_TYPES, val)}
                          selectClassName="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 font-bold text-zinc-900 focus:border-zinc-900 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-zinc-600 block mb-1 text-[11px]">Vehicle Model</label>
                        <CustomSelectField
                          value={formState.vehicleModel || ''}
                          onChange={(val) => setFormState(s => ({ ...s, vehicleModel: val }))}
                          options={vehicleModelOptions}
                          placeholder="-- Select Model --"
                          customOptionLabel="+ Add Custom Vehicle Model..."
                          customInputPlaceholder="e.g. Mahindra Novo 605, Swaraj 963..."
                          onAddCustomOption={(val) => handleSaveCustomVehicleOption('vehicleModels', DEFAULT_VEHICLE_MODELS, val)}
                          selectClassName="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 font-bold text-zinc-900 focus:border-zinc-900 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-zinc-600 block mb-1 text-[11px]">Vehicle Reg #</label>
                        <input
                          type="text"
                          placeholder="e.g. MP 12 AB 1234"
                          value={formState.vehicleNumber || ''}
                          onChange={(e) => setFormState(s => ({ ...s, vehicleNumber: e.target.value }))}
                          className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono font-bold uppercase text-zinc-900 focus:outline-none focus:border-zinc-900"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Scrollable Batteries + Other Items Area */}
                  <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-3 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-extrabold text-zinc-900 text-xs">
                          Batteries in Chalan ({units.length})
                        </span>
                        <span className="text-[11px] text-zinc-500 ml-2">
                          Editing <strong className="text-blue-700">Battery #{safeUnitIdx + 1}</strong> — use <kbd className="px-1 bg-zinc-100 border border-zinc-200 rounded font-mono text-[10px]">↑/↓</kbd> + <kbd className="px-1 bg-zinc-100 border border-zinc-200 rounded font-mono text-[10px]">Enter</kbd> or click →
                        </span>
                      </div>
                    </div>

                    {units.map((unit, uIdx) => {
                      const isActiveUnit = safeUnitIdx === uIdx;
                      return (
                        <div
                          key={uIdx}
                          onClick={() => setActiveBatUnitIdx(uIdx)}
                          className={`border rounded-2xl p-3.5 space-y-3 transition-colors ${
                            isActiveUnit ? 'border-blue-400 bg-blue-50/25 shadow-2xs' : 'border-zinc-200 bg-zinc-50/60'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-extrabold text-[11px] text-blue-800 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-200">
                              Battery #{uIdx + 1}
                            </span>
                            {units.length > 1 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setFormState(s => ({
                                    ...s,
                                    batteries: s.batteries.filter((_, idx) => idx !== uIdx)
                                  }));
                                  if (activeBatUnitIdx >= units.length - 1) {
                                    setActiveBatUnitIdx(Math.max(0, units.length - 2));
                                  }
                                }}
                                className="text-[11px] font-bold text-red-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" /> Remove Battery
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            <div className="space-y-1 lg:col-span-2">
                              <label className="font-bold text-zinc-700 block">Battery Model (List / Custom)</label>
                              <div className="relative">
                                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2 pointer-events-none" />
                                <input
                                  type="text"
                                  data-bat-model={uIdx}
                                  value={unit.batteryModel}
                                  onFocus={() => {
                                    setActiveBatUnitIdx(uIdx);
                                    setSideModelSearch('');
                                    setSideModelHighlightIdx(0);
                                  }}
                                  onChange={(e) => {
                                    setActiveBatUnitIdx(uIdx);
                                    setSideModelSearch('');
                                    setSideModelHighlightIdx(0);
                                    updateFormBatteryUnit(uIdx, { batteryModel: e.target.value });
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'ArrowDown') {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      if (panelModelMatches.length > 0) {
                                        const next = sideModelHighlightIdx < panelModelMatches.length - 1 ? sideModelHighlightIdx + 1 : 0;
                                        setSideModelHighlightIdx(next);
                                        scrollModelIntoView(next);
                                      }
                                      return;
                                    }
                                    if (e.key === 'ArrowUp') {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      if (panelModelMatches.length > 0) {
                                        const prev = sideModelHighlightIdx > 0 ? sideModelHighlightIdx - 1 : panelModelMatches.length - 1;
                                        setSideModelHighlightIdx(prev);
                                        scrollModelIntoView(prev);
                                      }
                                      return;
                                    }
                                    if (e.key === 'Enter' && panelModelMatches[sideModelHighlightIdx]) {
                                      const typed = String(unit.batteryModel || '').trim();
                                      const exactHit = typed && modelCatalogOptions.some(m => String(m.name || '').toLowerCase() === typed.toLowerCase());
                                      if (!exactHit && (typed || !unit.serialNumber)) {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        pickModelFromSidePanel(panelModelMatches[sideModelHighlightIdx]);
                                      }
                                    }
                                  }}
                                  placeholder="Type model or ↑/↓ + Enter from right panel →"
                                  className="w-full pl-8 pr-3 py-1.5 bg-white border border-zinc-300 rounded-xl font-bold text-zinc-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none"
                                />
                              </div>
                            </div>

                            <div className="space-y-1 lg:col-span-2">
                              <label className="font-bold text-zinc-700 block">Battery Serial Number *</label>
                              <input
                                type="text"
                                required
                                data-bat-serial={uIdx}
                                value={unit.serialNumber}
                                onFocus={() => setActiveBatUnitIdx(uIdx)}
                                onChange={(e) => updateFormBatteryUnit(uIdx, { serialNumber: e.target.value })}
                                placeholder="e.g. EXD-99201"
                                className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-1.5 font-mono font-bold uppercase text-zinc-900 focus:border-zinc-900 focus:outline-none"
                              />
                            </div>

                            <div className="space-y-1 lg:col-span-2">
                              <label className="font-bold text-purple-900 block">Warranty (Fetched / Manual)</label>
                              <input
                                type="text"
                                value={unit.warranty}
                                onFocus={() => setActiveBatUnitIdx(uIdx)}
                                onChange={(e) => updateFormBatteryUnit(uIdx, { warranty: e.target.value })}
                                placeholder="e.g. 45F + 20P"
                                className="w-full bg-purple-50 border border-purple-300 rounded-xl px-3 py-1.5 font-mono font-bold text-purple-950 focus:outline-none focus:border-purple-600"
                              />
                            </div>

                            <div className="space-y-1 lg:col-span-2">
                              <label className="font-bold text-emerald-900 block">Paid Amount (₹)</label>
                              <input
                                type="number"
                                step="any"
                                data-bat-paid={uIdx}
                                value={unit.paidAmount}
                                onFocus={() => setActiveBatUnitIdx(uIdx)}
                                onChange={(e) => updateFormBatteryUnit(uIdx, { paidAmount: e.target.value })}
                                placeholder="0"
                                className="w-full bg-emerald-50 border border-emerald-300 rounded-xl px-3 py-1.5 font-mono font-black text-emerald-950 focus:outline-none focus:border-emerald-600"
                              />
                            </div>
                          </div>

                          {String(unit.batteryModel || '').trim().length >= 2 &&
                            !modelCatalogOptions.some(m => String(m.name || '').toLowerCase() === String(unit.batteryModel || '').trim().toLowerCase()) && (
                            <div className="flex flex-wrap items-center gap-3 text-[11px]">
                              <label className="inline-flex items-center gap-1.5 font-semibold text-zinc-700 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(unit.saveModelToCustomList)}
                                  onChange={(e) => updateFormBatteryUnit(uIdx, { saveModelToCustomList: e.target.checked })}
                                />
                                <span>Save &quot;{String(unit.batteryModel).trim()}&quot; to model list</span>
                              </label>
                              <button
                                type="button"
                                onClick={() => openBatteryProductRegistration(unit, 'create', uIdx, false)}
                                className="px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold cursor-pointer"
                              >
                                + Register in Catalog
                              </button>
                            </div>
                          )}

                          <div className="border-t border-zinc-200/70 pt-2">
                            {(() => {
                              const replOpen = isReplPanelOpen(expandedReplUnits, uIdx, unit);
                              return (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setExpandedReplUnits(prev => ({ ...prev, [uIdx]: !replOpen }))}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer transition bg-blue-50 hover:bg-blue-100 text-blue-800 border-blue-200"
                                  >
                                    <Plus className={`w-3.5 h-3.5 transition-transform ${replOpen ? 'rotate-45 text-zinc-700' : ''}`} />
                                    <span>{replOpen ? 'Hide Replacement Battery' : 'Add Replacement'}</span>
                                  </button>

                                  {replOpen && (
                                    <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 bg-white border border-blue-200/80 rounded-xl p-3">
                                      <div className="space-y-1 sm:col-span-2 lg:col-span-2">
                                        <label className="font-bold text-zinc-700 block text-[11px]">Replacement Battery Model</label>
                                        <BatteryModelAutocomplete
                                          compact
                                          value={unit.replacementBatteryModel || ''}
                                          onChangeValue={(val) => updateFormBatteryUnit(uIdx, { replacementBatteryModel: val })}
                                          onPickOption={(opt) => {
                                            const patch = {
                                              replacementBatteryModel: opt.name,
                                              ...(opt.capacityAh && !unit.replacementBatteryAh ? { replacementBatteryAh: opt.capacityAh } : {})
                                            };
                                            const catProd = allProducts?.[opt.name];
                                            const p = Number(catProd?.finalPriceWithTax || catProd?.mrp || opt.mrp || opt.paidAmount || 0);
                                            if (p > 0 && !unit.replacementBatteryAmount) patch.replacementBatteryAmount = String(p);
                                            updateFormBatteryUnit(uIdx, patch);
                                          }}
                                          options={modelCatalogOptions}
                                          placeholder="Search replacement model..."
                                        />
                                      </div>
                                      <div className="space-y-1">
                                        <label className="font-bold text-zinc-700 block text-[11px]">Repl. AH / Spec</label>
                                        <input
                                          type="text"
                                          value={unit.replacementBatteryAh}
                                          onChange={(e) => updateFormBatteryUnit(uIdx, { replacementBatteryAh: e.target.value })}
                                          placeholder="e.g. 88Ah"
                                          className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-2.5 py-1.5 font-mono font-semibold text-zinc-900"
                                        />
                                      </div>
                                      <div className="space-y-1">
                                        <label className="font-bold text-zinc-700 block text-[11px]">Repl. Serial #</label>
                                        <input
                                          type="text"
                                          value={unit.replacementBatterySerial}
                                          onChange={(e) => updateFormBatteryUnit(uIdx, { replacementBatterySerial: e.target.value })}
                                          placeholder="e.g. OLD-4421"
                                          className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-2.5 py-1.5 font-mono font-bold uppercase text-zinc-900"
                                        />
                                      </div>
                                      <div className="space-y-1">
                                        <label className="font-bold text-zinc-700 block text-[11px]">Repl. Sale Date</label>
                                        <input
                                          type="text"
                                          value={unit.replacementBatterySaleDate}
                                          onChange={(e) => updateFormBatteryUnit(uIdx, { replacementBatterySaleDate: formatTypedDate(e.target.value, unit.replacementBatterySaleDate) })}
                                          placeholder="DD/MM/YYYY"
                                          className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-2.5 py-1.5 font-mono font-semibold text-zinc-900"
                                        />
                                      </div>
                                      <div className="space-y-1">
                                        <label className="font-bold text-zinc-700 block text-[11px]">Repl. Price / Amt (₹)</label>
                                        <input
                                          type="number"
                                          step="any"
                                          value={unit.replacementBatteryAmount}
                                          onChange={(e) => updateFormBatteryUnit(uIdx, { replacementBatteryAmount: e.target.value })}
                                          placeholder="e.g. 1500"
                                          className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-2.5 py-1.5 font-mono font-bold text-zinc-900"
                                        />
                                      </div>
                                    </div>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                        </div>
                      );
                    })}

                    {/* Added Extra Items only (no duplicate banner; add actions live cleanly in the footer below) */}
                    {(() => {
                      const hasOtherItems = (formState.otherItems || []).length > 0;
                      const OTHER_PRESETS = [
                        { id: 'inverter', label: 'Inverter', desc: 'Search catalog', preset: { category: 'Inverter', name: '' }, cls: 'bg-indigo-600 text-white border-indigo-600' },
                        { id: 'terminals', label: 'Terminals', desc: 'Pair of terminals', preset: { name: 'Battery Terminals (Pair)', category: 'Terminal', qty: 1, rate: '' }, cls: 'bg-emerald-600 text-white border-emerald-600' },
                        { id: 'water', label: 'Water (5L)', desc: 'Distilled water', preset: { name: 'Distilled Water (5L)', category: 'Accessory', qty: 1, rate: '' }, cls: 'bg-sky-600 text-white border-sky-600' },
                        { id: 'custom', label: 'Custom Item', desc: 'Trolley, cable, etc.', preset: {}, cls: 'bg-zinc-900 text-white border-zinc-900' }
                      ];

                      const pickOtherPreset = (itemDef) => {
                        setShowOtherTypePicker(false);
                        setShowOtherItemsSection(true);
                        handleAddOtherItem(false, itemDef.preset);
                        setTimeout(() => {
                          const otherWrap = chalanFormRef.current?.querySelector('[data-bat-other-items="1"]');
                          if (!otherWrap) return;
                          otherWrap.scrollIntoView({ block: 'nearest' });
                          const inputs = Array.from(otherWrap.querySelectorAll('input:not([disabled])'));
                          const start = Math.max(0, inputs.length - 6);
                          const targetEl = itemDef.preset?.name
                            ? (inputs.find((el, i) => i >= start && el.type === 'number' && el.step === 'any') || inputs[start])
                            : inputs[start];
                          if (targetEl) {
                            targetEl.focus();
                            if (typeof targetEl.select === 'function') {
                              try { targetEl.select(); } catch (_) {}
                            }
                          }
                        }, 50);
                      };

                      return (
                        <div className="space-y-3 pt-1">
                          {hasOtherItems && (
                            <div data-bat-other-items="1" className="space-y-2">
                              <div className="flex items-center justify-between px-0.5">
                                <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-800 flex items-center gap-1.5">
                                  <Package className="w-3.5 h-3.5" />
                                  Extra Items ({formState.otherItems.length})
                                </span>
                              </div>
                              <ChalanOtherItemsSection
                                compact
                                items={formState.otherItems || []}
                                options={otherItemCatalogOptions}
                                onAddItem={(preset) => handleAddOtherItem(false, preset)}
                                onUpdateItem={(oIdx, patch) => handleOtherItemChange(false, oIdx, patch)}
                                onPickOption={(oIdx, opt) => handlePickOtherItemOption(false, oIdx, opt)}
                                onRemoveItem={(oIdx) => handleRemoveOtherItem(false, oIdx)}
                                onRegisterItemProduct={(oIdx) => openOtherItemProductRegistration(formState.otherItems?.[oIdx], 'create', oIdx)}
                              />
                            </div>
                          )}

                          {/* Inline Type Picker — shown only when user clicks / selects "+ Extra Item" */}
                          {showOtherTypePicker && (
                            <div
                              tabIndex={0}
                              role="radiogroup"
                              aria-label="Choose extra item type"
                              data-bat-other-picker="1"
                              onKeyDown={(e) => {
                                if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setOtherTypePickIdx(i => (i + 1) % OTHER_PRESETS.length);
                                  return;
                                }
                                if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setOtherTypePickIdx(i => (i - 1 + OTHER_PRESETS.length) % OTHER_PRESETS.length);
                                  return;
                                }
                                if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  pickOtherPreset(OTHER_PRESETS[otherTypePickIdx]);
                                  return;
                                }
                                if (e.key === 'Escape' || e.key === 'Backspace') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setShowOtherTypePicker(false);
                                  setTimeout(() => {
                                    chalanFormRef.current?.querySelector('[data-bat-save-btn="1"]')?.focus();
                                  }, 20);
                                }
                              }}
                              className="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-3 space-y-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="font-extrabold text-indigo-950 flex items-center gap-1.5">
                                  <Package className="w-4 h-4 text-indigo-600" />
                                  Choose extra item to add
                                </span>
                                <div className="flex items-center gap-2 text-[11px] text-indigo-700">
                                  <span className="hidden sm:inline">
                                    <kbd className="px-1 bg-white border border-indigo-200 rounded font-mono text-[10px]">←/→</kbd> pick •{' '}
                                    <kbd className="px-1 bg-white border border-indigo-200 rounded font-mono text-[10px]">Enter</kbd> add
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setShowOtherTypePicker(false)}
                                    className="px-1.5 py-0.5 rounded text-indigo-700 hover:bg-indigo-100 font-bold cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                {OTHER_PRESETS.map((opt, idx) => {
                                  const active = otherTypePickIdx === idx;
                                  return (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      tabIndex={-1}
                                      role="radio"
                                      aria-checked={active}
                                      onMouseEnter={() => setOtherTypePickIdx(idx)}
                                      onClick={() => pickOtherPreset(opt)}
                                      className={`px-3 py-2 rounded-xl border text-left transition cursor-pointer ${
                                        active
                                          ? `${opt.cls} shadow-xs`
                                          : 'bg-white border-zinc-200 text-zinc-800 hover:border-indigo-300'
                                      }`}
                                    >
                                      <div className="text-xs font-extrabold">{opt.label}</div>
                                      <div className={`text-[10px] mt-0.5 ${active ? 'opacity-85' : 'text-zinc-500'}`}>
                                        {opt.desc}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Single Sophisticated Pinned Footer: Totals | Add Battery / Extra Item | Cancel | ONE Save Button */}
                  <div className="shrink-0 px-4 sm:px-5 py-2.5 border-t border-zinc-200 bg-zinc-50/95 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono">
                      <span className="text-zinc-500">Batteries <strong className="text-emerald-800">₹{formatRs(batSum)}</strong></span>
                      {(formState.otherItems || []).length > 0 && (
                        <span className="text-zinc-500">Extra <strong className="text-indigo-800">₹{formatRs(othSum)}</strong></span>
                      )}
                      <span className="px-3 py-1 rounded-xl bg-white border border-zinc-300 font-black text-zinc-950 text-sm shadow-2xs">
                        ₹{formatRs(batSum + othSum)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                      <button
                        type="button"
                        data-bat-footer-add="1"
                        onClick={() => {
                          const nextIdx = units.length;
                          setFormState(s => ({
                            ...s,
                            batteries: [...(s.batteries || []), emptyBatteryUnitDraft()]
                          }));
                          setActiveBatUnitIdx(nextIdx);
                          setSideModelSearch('');
                          setSideModelHighlightIdx(0);
                          setShowOtherTypePicker(false);
                          setTimeout(() => {
                            const el = chalanFormRef.current?.querySelector(`[data-bat-model="${nextIdx}"]`);
                            if (el) el.focus();
                          }, 30);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                            e.preventDefault();
                            e.stopPropagation();
                            chalanFormRef.current?.querySelector('[data-bat-footer-other="1"]')?.focus();
                          } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
                            e.preventDefault();
                            e.stopPropagation();
                            e.currentTarget.click();
                          }
                        }}
                        className="px-3 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-600"
                      >
                        <Plus className="w-3.5 h-3.5" /> Battery #{units.length + 1}
                      </button>

                      <button
                        type="button"
                        data-bat-footer-other="1"
                        onClick={() => {
                          setShowOtherTypePicker(prev => {
                            const next = !prev;
                            if (next) {
                              setOtherTypePickIdx(0);
                              setTimeout(() => {
                                const picker = chalanFormRef.current?.querySelector('[data-bat-other-picker="1"]');
                                if (picker) {
                                  picker.scrollIntoView({ block: 'nearest' });
                                  picker.focus();
                                }
                              }, 30);
                            }
                            return next;
                          });
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                            e.preventDefault();
                            e.stopPropagation();
                            chalanFormRef.current?.querySelector('[data-bat-footer-add="1"]')?.focus();
                          } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                            e.preventDefault();
                            e.stopPropagation();
                            chalanFormRef.current?.querySelector('[data-bat-save-btn="1"]')?.focus();
                          } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
                            e.preventDefault();
                            e.stopPropagation();
                            e.currentTarget.click();
                          }
                        }}
                        className="px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-600"
                      >
                        <Package className="w-3.5 h-3.5" /> Extra Item
                      </button>

                      <span className="h-5 w-px bg-zinc-300 mx-0.5 hidden sm:inline-block" aria-hidden="true" />

                      <button
                        type="button"
                        onClick={requestCloseChalan}
                        className="px-3.5 py-2 border border-zinc-300 bg-white hover:bg-zinc-100 rounded-xl text-zinc-700 font-bold cursor-pointer"
                      >
                        Cancel
                      </button>

                      <button
                        type="submit"
                        data-bat-save-btn="1"
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                            e.preventDefault();
                            e.stopPropagation();
                            chalanFormRef.current?.querySelector('[data-bat-footer-other="1"]')?.focus();
                          } else if (e.key === 'Backspace' && !e.ctrlKey && !e.metaKey && !e.altKey) {
                            e.preventDefault();
                            e.stopPropagation();
                            const prevPaid = chalanFormRef.current?.querySelector(`[data-bat-paid="${units.length - 1}"]`);
                            if (prevPaid) {
                              prevPaid.focus();
                              if (typeof prevPaid.select === 'function') {
                                try { prevPaid.select(); } catch (_) {}
                              }
                            }
                          }
                        }}
                        className="px-5 py-2 bg-zinc-900 hover:bg-zinc-800 text-white font-extrabold rounded-xl inline-flex items-center gap-1.5 cursor-pointer shadow-xs focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2"
                      >
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Save Battery Chalan</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* RIGHT PANE: Tally-Style Live Battery Model Browser Side Panel */}
                <aside
                  aria-label="Battery Model List Browser"
                  data-ssm-skip-enter="1"
                  className="w-full lg:w-[380px] xl:w-[420px] shrink-0 h-[32vh] lg:h-auto min-h-0 flex flex-col bg-slate-50 border-t lg:border-t-0 lg:border-l border-zinc-300"
                >
                  <div className="shrink-0 p-3 bg-white border-b border-zinc-200 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-zinc-900 flex items-center gap-1.5">
                        <BatteryCharging className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Battery Models</span>
                        <span className="text-[11px] font-mono font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                          Battery #{safeUnitIdx + 1}
                        </span>
                      </span>
                      <span className="text-[11px] font-mono text-zinc-500">
                        {panelModelMatches.length} shown
                      </span>
                    </div>

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2 pointer-events-none" />
                      <input
                        type="text"
                        data-ssm-skip-enter="1"
                        placeholder="Filter battery model, brand, warranty, Ah..."
                        value={sideModelSearch}
                        onChange={(e) => {
                          setSideModelSearch(e.target.value);
                          setSideModelHighlightIdx(0);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            if (panelModelMatches.length > 0) {
                              const next = sideModelHighlightIdx < panelModelMatches.length - 1 ? sideModelHighlightIdx + 1 : 0;
                              setSideModelHighlightIdx(next);
                              scrollModelIntoView(next);
                            }
                          } else if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            if (panelModelMatches.length > 0) {
                              const prev = sideModelHighlightIdx > 0 ? sideModelHighlightIdx - 1 : panelModelMatches.length - 1;
                              setSideModelHighlightIdx(prev);
                              scrollModelIntoView(prev);
                            }
                          } else if (e.key === 'Enter' && panelModelMatches[sideModelHighlightIdx]) {
                            e.preventDefault();
                            e.stopPropagation();
                            pickModelFromSidePanel(panelModelMatches[sideModelHighlightIdx]);
                          }
                        }}
                        className="w-full pl-8 pr-7 py-1.5 bg-zinc-50 border border-zinc-300 rounded-lg text-xs font-medium text-zinc-900 focus:bg-white focus:outline-none focus:border-blue-600"
                      />
                      {sideModelSearch && (
                        <button
                          type="button"
                          onClick={() => setSideModelSearch('')}
                          className="absolute right-2 top-1.5 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div ref={sideModelListRef} className="flex-1 min-h-0 overflow-y-auto divide-y divide-zinc-200/80">
                    {panelModelMatches.length === 0 ? (
                      <div className="p-6 text-center text-xs text-zinc-500 space-y-1.5">
                        <p>No matching battery model found.</p>
                        <p className="text-[11px] text-zinc-400">Type the model name on the left to add it manually.</p>
                      </div>
                    ) : (
                      panelModelMatches.map((opt, mIdx) => {
                        const priceNum = Number(opt.paidAmount || opt.mrp || 0);
                        const isHighlighted = sideModelHighlightIdx === mIdx;
                        return (
                          <button
                            key={opt.id || opt.name}
                            type="button"
                            data-bat-side-item={mIdx}
                            onMouseEnter={() => setSideModelHighlightIdx(mIdx)}
                            onClick={() => pickModelFromSidePanel(opt)}
                            className={`w-full px-3.5 py-2.5 text-left transition cursor-pointer flex flex-col gap-1 ${
                              isHighlighted ? 'bg-blue-100/90 ring-1 ring-inset ring-blue-400' : 'bg-white hover:bg-blue-50'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex flex-wrap items-center gap-1">
                                <span className="font-mono font-bold text-xs text-blue-700 break-all">
                                  {opt.name}
                                </span>
                                {opt.warranty && (
                                  <span className="px-1.5 py-0.2 rounded bg-purple-50 text-purple-900 border border-purple-200 text-[10px] font-mono font-bold shrink-0">
                                    {opt.warranty}
                                  </span>
                                )}
                                {opt.isCustom && (
                                  <span className="px-1.5 py-0.2 rounded bg-zinc-100 text-zinc-600 text-[10px] font-semibold shrink-0">
                                    Saved
                                  </span>
                                )}
                              </div>
                              {priceNum > 0 && (
                                <span className="font-mono font-black text-xs text-emerald-700 whitespace-nowrap shrink-0">
                                  ₹{formatRs(priceNum)}
                                </span>
                              )}
                            </div>
                            {opt.description && (
                              <div className="text-xs text-zinc-700 font-medium leading-snug line-clamp-2">
                                {opt.description}
                              </div>
                            )}
                            {(opt.brand || opt.capacityAh) && (
                              <div className="flex items-center gap-1.5 text-[10px] text-zinc-500">
                                {opt.brand && <span className="font-semibold text-zinc-600">{opt.brand}</span>}
                                {opt.capacityAh && <span>• {opt.capacityAh}</span>}
                              </div>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </aside>
              </div>
            </form>
          </div>
        );
      })()}

      {/* FULL CHALAN DETAILS + EDIT EVERYTHING MODAL */}
      {detailModalSale && editDraft && (
        <div {...backdropCloseProps(() => setDetailModalSale(null))} className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 animate-pop print:hidden">
          <div className="bg-white rounded-3xl shadow-elevated border border-zinc-200/90 w-full max-w-4xl overflow-hidden flex flex-col max-h-[92vh]">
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
                    <div><span className="text-[11px] text-zinc-400 font-bold uppercase block">Bill Number</span><strong className="font-mono">{detailModalSale.billNumber || '—'}</strong></div>
                    <div><span className="text-[11px] text-zinc-400 font-bold uppercase block">Chalan Number</span><strong className="font-mono text-blue-700">{detailModalSale.chalanNumber || '—'}</strong></div>
                    <div><span className="text-[11px] text-zinc-400 font-bold uppercase block">Sale Date</span><strong className="font-mono">{detailModalSale.saleDate}</strong></div>
                    <div><span className="text-[11px] text-zinc-400 font-bold uppercase block">Customer Name</span><strong>{detailModalSale.customerName || '—'}</strong></div>
                    <div><span className="text-[11px] text-zinc-400 font-bold uppercase block">Mobile Number</span><strong className="font-mono">{detailModalSale.customerPhone || '—'}</strong></div>
                    <div><span className="text-[11px] text-zinc-400 font-bold uppercase block">Address</span><strong>{detailModalSale.customerAddress || '—'}</strong></div>
                    <div><span className="text-[11px] text-zinc-400 font-bold uppercase block">Battery Fitment</span><strong>{detailModalSale.batteryFitment || '—'}</strong></div>
                    <div><span className="text-[11px] text-zinc-400 font-bold uppercase block">Vehicle Type</span><strong>{detailModalSale.vehicleType || '—'}</strong></div>
                    <div><span className="text-[11px] text-zinc-400 font-bold uppercase block">Vehicle Model</span><strong>{detailModalSale.vehicleModel || '—'}</strong></div>
                    <div><span className="text-[11px] text-zinc-400 font-bold uppercase block">Vehicle Reg #</span><strong className="font-mono">{detailModalSale.vehicleNumber || '—'}</strong></div>
                    <div><span className="text-[11px] text-zinc-400 font-bold uppercase block">Total Paid Amount</span><strong className="font-mono text-emerald-800">₹{formatRs(detailModalSale.paidAmount)}</strong></div>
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
                            <span className="font-mono font-extrabold text-[11px] bg-zinc-900 text-white px-2 py-0.5 rounded">
                              #{uIdx + 1}
                            </span>
                            <strong className="text-zinc-900">{u.batteryModel}</strong>
                            <span className="font-mono font-bold text-zinc-700">S/N: {u.serialNumber || '—'}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => toggleInlineProrataForUnit(detailModalSale, u, uIdx)}
                              className={`px-2.5 py-1 border font-bold rounded-lg text-[11px] flex items-center gap-1 cursor-pointer transition ${
                                inlineProrata?.unitIdx === uIdx
                                  ? 'bg-blue-600 border-blue-600 text-white'
                                  : 'bg-blue-50 hover:bg-blue-100 border-blue-200 text-blue-800'
                              }`}
                            >
                              <Calculator className="w-3 h-3" /> {inlineProrata?.unitIdx === uIdx ? 'Hide Pro-Rata' : 'Pro-Rata Check'}
                            </button>
                            {!detailModalSale._archiveFy && (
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
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] pt-1 border-t border-zinc-200/60">
                          <div><span className="text-zinc-400 font-bold uppercase text-[11px] block">Warranty</span><strong className="font-mono text-purple-800">{u.warranty}</strong></div>
                          <div><span className="text-zinc-400 font-bold uppercase text-[11px] block">Paid Amount</span><strong className="font-mono text-emerald-800">₹{formatRs(u.paidAmount)}</strong></div>
                          <div><span className="text-zinc-400 font-bold uppercase text-[11px] block">Status</span><strong className="font-mono">{u.status}{u.exideTicketNo ? ` (#${u.exideTicketNo})` : ''}</strong></div>
                          <div>
                            <span className="text-zinc-400 font-bold uppercase text-[11px] block">Repl. Battery</span>
                            <strong className="font-mono block">
                              {u.replacementBatteryModel || u.replacementBatteryAh || ((isValidReplacementSerial(u.replacementBatterySerial) || u.replacementBatterySaleDate) ? 'Replacement Battery' : (u.replacementBatteryAmount > 0 ? 'Old Battery Adj.' : 'None'))}
                              {u.replacementBatteryAmount > 0 ? ` (₹${formatRs(u.replacementBatteryAmount)})` : ''}
                            </strong>
                            {isValidReplacementSerial(u.replacementBatterySerial) && <span className="font-mono text-zinc-600 block">S/N: {u.replacementBatterySerial}</span>}
                            {u.replacementBatterySaleDate && <span className="font-mono text-blue-700 font-semibold block">Repl Sale: {u.replacementBatterySaleDate}</span>}
                          </div>
                        </div>
                        {u.claimNotes && (
                          <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
                            <strong>Claim Notes:</strong> {u.claimNotes}
                          </div>
                        )}

                        {/* Inline Pro-Rata Calculator right inside Details Modal */}
                        {inlineProrata && inlineProrata.unitIdx === uIdx && (() => {
                          const claimDtParsed = parseDmyToDateObj(inlineProrata.claimDate);
                          const ev = evaluateBatteryWarranty({
                            saleDateStr: inlineProrata.saleDate,
                            claimDateObj: claimDtParsed || new Date(),
                            warrantyStr: inlineProrata.warranty,
                            batteryModel: inlineProrata.batteryModel,
                            prevailingMrp: Number(inlineProrata.mrp) || 0,
                            charts: exideCharts,
                            explicitFreeMonths: Number(inlineProrata.freeMonths) || 0,
                            explicitProRataMonths: Number(inlineProrata.prorataMonths) || 0,
                            explicitConvention: inlineProrata.convention,
                            calcMethod: inlineProrata.calcMethod
                          });
                          const summaryNote = ev.stage === 'FREE_REPLACEMENT'
                            ? `Free Replacement Claim (Mo ${ev.runningMonth} of ${ev.freeMonths}F • 100% Off)`
                            : ev.stage === 'PRORATA'
                            ? `Pro-Rata Claim (Mo ${ev.runningMonth} • ${ev.discountPct}% Off • Customer Payable ₹${formatRs(ev.customerPayable)} on MRP ₹${formatRs(inlineProrata.mrp)})`
                            : `Out of Warranty Claim Check (Mo ${ev.runningMonth})`;

                          return (
                            <div className="mt-2 bg-white border-2 border-blue-200 rounded-2xl p-3.5 space-y-3 animate-pop">
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 pb-2">
                                <span className="font-extrabold text-blue-900 text-xs flex items-center gap-1.5">
                                  <Calculator className="w-3.5 h-3.5 text-blue-600" />
                                  <span>Instant Pro-Rata Calculation ({u.batteryModel})</span>
                                </span>
                                <div className="flex items-center gap-2 text-[11px]">
                                  <button
                                    type="button"
                                    onClick={() => setInlineProrata(p => ({ ...p, showSlabEditor: !p?.showSlabEditor }))}
                                    className={`font-bold cursor-pointer px-2 py-0.5 rounded-lg border transition ${
                                      inlineProrata.showSlabEditor
                                        ? 'bg-blue-600 border-blue-600 text-white'
                                        : 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100'
                                    }`}
                                  >
                                    {inlineProrata.showSlabEditor ? 'Hide Slab' : 'Edit Slab Chart'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setInlineProrata(null)}
                                    className="text-zinc-400 hover:text-zinc-700 font-bold cursor-pointer"
                                  >
                                    Close
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
                                <div>
                                  <label className="font-bold text-zinc-600 block mb-0.5">Claim Date</label>
                                  <input
                                    type="text"
                                    placeholder="DD/MM/YYYY"
                                    value={inlineProrata.claimDate}
                                    onChange={(e) => setInlineProrata(p => ({ ...p, claimDate: formatTypedDate(e.target.value, p.claimDate) }))}
                                    className="w-full bg-zinc-50 border border-zinc-300 rounded-lg px-2 py-1 font-mono font-bold text-zinc-900"
                                  />
                                </div>
                                <div>
                                  <label className="font-bold text-zinc-600 block mb-0.5">Curr. MRP (₹)</label>
                                  <input
                                    type="number"
                                    step="any"
                                    placeholder="Enter MRP"
                                    value={inlineProrata.mrp}
                                    onChange={(e) => setInlineProrata(p => ({ ...p, mrp: e.target.value }))}
                                    className="w-full bg-zinc-50 border border-zinc-300 rounded-lg px-2 py-1 font-mono font-black text-zinc-900"
                                  />
                                </div>
                                <div>
                                  <label className="font-bold text-zinc-600 block mb-0.5">Free Mo.</label>
                                  <input
                                    type="number"
                                    placeholder="e.g. 24"
                                    value={inlineProrata.freeMonths}
                                    onChange={(e) => setInlineProrata(p => ({ ...p, freeMonths: e.target.value }))}
                                    className="w-full bg-zinc-50 border border-zinc-300 rounded-lg px-2 py-1 font-mono font-bold text-zinc-900"
                                  />
                                </div>
                                <div>
                                  <label className="font-bold text-zinc-600 block mb-0.5">Pro-Rata Mo.</label>
                                  <input
                                    type="number"
                                    placeholder="e.g. 20"
                                    value={inlineProrata.prorataMonths}
                                    onChange={(e) => setInlineProrata(p => ({ ...p, prorataMonths: e.target.value }))}
                                    className="w-full bg-zinc-50 border border-zinc-300 rounded-lg px-2 py-1 font-mono font-bold text-zinc-900"
                                  />
                                </div>
                                <div>
                                  <label className="font-bold text-zinc-600 block mb-0.5">Formula</label>
                                  <select
                                    value={inlineProrata.calcMethod}
                                    onChange={(e) => setInlineProrata(p => ({ ...p, calcMethod: e.target.value }))}
                                    className="w-full bg-zinc-50 border border-zinc-300 rounded-lg px-1.5 py-1 font-bold text-zinc-900"
                                  >
                                    <option value="EXIDE_CHART">Exide Chart (%)</option>
                                    <option value="LINEAR">Straight-Line</option>
                                  </select>
                                </div>
                              </div>

                              <div className="bg-zinc-900 text-white rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
                                <div className="flex flex-wrap items-center gap-4 font-mono">
                                  <div>
                                    <span className="text-[11px] text-zinc-400 uppercase block">Usage / Stage</span>
                                    <span className="font-bold text-xs">
                                      Mo {ev.runningMonth} ({ev.daysUsed}d) •{' '}
                                      {inlineProrata.freeMonths === '' && inlineProrata.prorataMonths === '' ? (
                                        <span className="text-sky-300">ENTER WARRANTY &amp; MRP ABOVE</span>
                                      ) : (
                                        <span className={ev.stage === 'FREE_REPLACEMENT' ? 'text-emerald-400' : ev.stage === 'PRORATA' ? 'text-amber-400' : 'text-red-400'}>
                                          {ev.stage === 'FREE_REPLACEMENT' ? 'FREE REPL (100%)' : ev.stage === 'PRORATA' ? `PRO-RATA (${ev.discountPct}% OFF)` : 'EXPIRED (0%)'}
                                        </span>
                                      )}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-[11px] text-zinc-400 uppercase block">Credit Disc.</span>
                                    <span className="font-black text-amber-300 text-sm">-₹{formatRs(ev.discountAmount)}</span>
                                  </div>
                                  <div>
                                    <span className="text-[11px] text-zinc-400 uppercase block">Customer Payable</span>
                                    <span className="font-black text-emerald-400 text-base">₹{formatRs(ev.customerPayable)}</span>
                                  </div>
                                </div>

                                {!detailModalSale._archiveFy && (
                                  <button
                                    type="button"
                                    onClick={() => openClaimStatusModal(detailModalSale, u, summaryNote)}
                                    className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-zinc-950 font-black rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shrink-0 shadow-xs"
                                  >
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    <span>{u.status === 'CLAIMED' ? 'Update Claim Status' : 'Claim Battery Now'}</span>
                                  </button>
                                )}
                              </div>

                              {inlineProrata.showSlabEditor && (
                                <InlineSlabChartEditor
                                  matchedChart={ev.matchedChart}
                                  freeMonths={ev.freeMonths}
                                  prorataMonths={ev.prorataMonths}
                                  totalMonths={ev.totalMonths}
                                  runningMonth={ev.runningMonth}
                                  stage={ev.stage}
                                  onUpdateSlabField={handleUpdateChartSlabField}
                                  onAddSlab={handleAddChartSlab}
                                  onRemoveSlab={handleRemoveChartSlab}
                                  onCreateCustomChart={(dims) => {
                                    handleCreateCustomChart(dims);
                                    setInlineProrata(p => ({ ...p, calcMethod: 'EXIDE_CHART' }));
                                  }}
                                  onResetDefaults={() => setExideCharts(DEFAULT_EXIDE_CHARTS)}
                                  onOpenFullCalculator={() => handleOpenCalculatorForSale(detailModalSale, u)}
                                />
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    ))}
                  </div>

                  {Array.isArray(detailModalSale.otherItems) && detailModalSale.otherItems.length > 0 && (
                    <div className="space-y-2">
                      <div className="font-extrabold text-indigo-900 text-xs flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Other Items in Chalan ({detailModalSale.otherItems.length})</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {detailModalSale.otherItems.map((o, oIdx) => (
                          <div key={o.itemId || oIdx} className="bg-indigo-50/40 border border-indigo-200 rounded-xl p-3 flex items-start justify-between gap-2">
                            <div className="min-w-0 space-y-0.5">
                              <div className="font-bold text-zinc-900 truncate">{o.name}</div>
                              <div className="text-[11px] font-mono text-zinc-600">
                                {o.category ? `${o.category} • ` : ''}{o.qty || 1} × ₹{formatRs(o.rate)}
                              </div>
                              {o.serialNumber && <div className="text-[11px] font-mono text-zinc-700">S/N: {o.serialNumber}</div>}
                              {o.warranty && <div className="text-[11px] font-mono text-purple-800">Warranty: {o.warranty}</div>}
                            </div>
                            <span className="font-mono font-black text-emerald-800 shrink-0">₹{formatRs(o.amount)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Legacy Comma Serials Helper (splits into separate batteries inside this SAME chalan) */}
                  {(detailModalSale.batteries || [detailModalSale]).some(u => String(u.serialNumber || '').includes(',')) && (
                    <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="text-blue-950 font-semibold">
                        Multiple comma-separated serial numbers found. Split into individual batteries inside this chalan so pro-rata &amp; claims run separately!
                      </div>
                      {!detailModalSale._archiveFy && (
                        <button
                          type="button"
                          onClick={() => handleSplitCommaSerials(detailModalSale)}
                          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl cursor-pointer shrink-0"
                        >
                          Split Into Separate Batteries
                        </button>
                      )}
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
                        onClick={() => handleSaveChalanPdf(detailModalSale)}
                        className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" /> Save PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrintChalan(detailModalSale)}
                        className="px-3.5 py-2 bg-white hover:bg-zinc-50 border border-zinc-300 text-zinc-800 font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" /> Print Chalan
                      </button>
                      {!detailModalSale._archiveFy && (
                        <button
                          type="button"
                          onClick={() => handleConvertChalanToBill(detailModalSale)}
                          className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                          title="Convert this Chalan into a Tax Bill"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" /> Convert to Bill
                        </button>
                      )}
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
                    <div><label className="font-bold text-zinc-700 block mb-1">Sale Date (DD/MM/YYYY)</label><input type="text" value={editDraft.saleDate} onChange={(e) => setEditDraft(d => ({ ...d, saleDate: formatTypedDate(e.target.value, d.saleDate) }))} className="w-full border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono font-bold" /></div>
                    <div><label className="font-bold text-zinc-700 block mb-1">Name</label><input type="text" value={editDraft.customerName} onChange={(e) => setEditDraft(d => ({ ...d, customerName: e.target.value }))} className="w-full border border-zinc-300 rounded-xl px-2.5 py-1.5 font-semibold" /></div>
                    <div><label className="font-bold text-zinc-700 block mb-1">Mobile Number</label><input type="text" value={editDraft.customerPhone} onChange={(e) => setEditDraft(d => ({ ...d, customerPhone: e.target.value }))} className="w-full border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono" /></div>
                    <div><label className="font-bold text-zinc-700 block mb-1">Address</label><input type="text" value={editDraft.customerAddress} onChange={(e) => setEditDraft(d => ({ ...d, customerAddress: e.target.value }))} className="w-full border border-zinc-300 rounded-xl px-2.5 py-1.5" /></div>
                    <div>
                      <label className="font-bold text-zinc-700 block mb-1">Battery Fitment</label>
                      <CustomSelectField
                        value={editDraft.batteryFitment === '__CUSTOM__' ? '' : (editDraft.batteryFitment || '')}
                        onChange={(val) => setEditDraft(d => ({ ...d, batteryFitment: val, customFitmentInput: '' }))}
                        options={fitmentOptions}
                        showPlaceholder={false}
                        placeholder="-- Select Fitment --"
                        customOptionLabel="+ Custom..."
                        customInputPlaceholder="Type fitment"
                        onAddCustomOption={(val) => handleSaveCustomVehicleOption('batteryFitments', fitmentOptions, val)}
                        selectClassName="w-full border border-zinc-300 rounded-xl px-2.5 py-1.5 font-bold bg-white focus:border-zinc-900 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-zinc-700 block mb-1">Vehicle Type</label>
                      <CustomSelectField
                        value={editDraft.vehicleType || ''}
                        onChange={(val) => setEditDraft(d => ({ ...d, vehicleType: val }))}
                        options={vehicleTypeOptions}
                        placeholder="-- Select Type --"
                        customOptionLabel="+ Add Custom Type..."
                        customInputPlaceholder="e.g. Harvester, Combine..."
                        onAddCustomOption={(val) => handleSaveCustomVehicleOption('vehicleTypes', DEFAULT_VEHICLE_TYPES, val)}
                        selectClassName="w-full border border-zinc-300 rounded-xl px-2.5 py-1.5 font-bold bg-white"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-zinc-700 block mb-1">Vehicle Model</label>
                      <CustomSelectField
                        value={editDraft.vehicleModel || ''}
                        onChange={(val) => setEditDraft(d => ({ ...d, vehicleModel: val }))}
                        options={vehicleModelOptions}
                        placeholder="-- Select Model --"
                        customOptionLabel="+ Add Custom Model..."
                        customInputPlaceholder="e.g. Mahindra Novo 605..."
                        onAddCustomOption={(val) => handleSaveCustomVehicleOption('vehicleModels', DEFAULT_VEHICLE_MODELS, val)}
                        selectClassName="w-full border border-zinc-300 rounded-xl px-2.5 py-1.5 font-bold bg-white"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-zinc-700 block mb-1">Vehicle Reg #</label>
                      <input
                        type="text"
                        placeholder="e.g. MP 12 AB 1234"
                        value={editDraft.vehicleNumber || ''}
                        onChange={(e) => setEditDraft(d => ({ ...d, vehicleNumber: e.target.value }))}
                        className="w-full border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono font-bold uppercase"
                      />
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
                              onRegisterProduct={() => openBatteryProductRegistration(u, 'edit', uIdx, false)}
                            />
                          </div>
                          <div><label className="font-bold text-zinc-700 block mb-1">Serial Number</label><input type="text" required value={u.serialNumber || ''} onChange={(e) => updateEditDraftBatteryUnit(uIdx, { serialNumber: e.target.value })} className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono font-bold uppercase" /></div>
                          <div><label className="font-bold text-zinc-700 block mb-1">Warranty</label><input type="text" value={u.warranty || ''} onChange={(e) => updateEditDraftBatteryUnit(uIdx, { warranty: e.target.value })} className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono font-bold" /></div>
                          <div><label className="font-bold text-zinc-700 block mb-1">Paid Amount (₹)</label><input type="number" step="any" value={u.paidAmount} onChange={(e) => updateEditDraftBatteryUnit(uIdx, { paidAmount: e.target.value })} className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono font-bold" /></div>
                          <div><label className="font-bold text-zinc-700 block mb-1">Base MRP (₹)</label><input type="number" step="any" value={u.mrp} onChange={(e) => updateEditDraftBatteryUnit(uIdx, { mrp: e.target.value })} className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono" /></div>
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
                        {(() => {
                          const editReplOpen = isReplPanelOpen(expandedEditReplUnits, uIdx, u);
                          return (
                            <div className="pt-2 border-t border-zinc-200/70">
                              <button
                                type="button"
                                onClick={() => setExpandedEditReplUnits(prev => ({ ...prev, [uIdx]: !editReplOpen }))}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer transition bg-blue-50 hover:bg-blue-100 text-blue-800 border-blue-200"
                              >
                                <Plus className={`w-3.5 h-3.5 transition-transform ${editReplOpen ? 'rotate-45 text-zinc-700' : ''}`} />
                                <span>{editReplOpen ? 'Hide Replacement Battery' : 'Add Replacement'}</span>
                              </button>
                              {editReplOpen && (
                                <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 bg-white border border-blue-200/80 rounded-xl p-3">
                                  <div className="sm:col-span-2 lg:col-span-2">
                                    <label className="font-bold text-zinc-700 block mb-1">Replacement Battery Model</label>
                                    <BatteryModelAutocomplete
                                      compact
                                      value={u.replacementBatteryModel || ''}
                                      onChangeValue={(val) => updateEditDraftBatteryUnit(uIdx, { replacementBatteryModel: val })}
                                      onPickOption={(opt) => {
                                        const patch = {
                                          replacementBatteryModel: opt.name,
                                          ...(opt.capacityAh && !u.replacementBatteryAh ? { replacementBatteryAh: opt.capacityAh } : {})
                                        };
                                        const catProd = allProducts?.[opt.name];
                                        const p = Number(catProd?.finalPriceWithTax || catProd?.mrp || opt.mrp || opt.paidAmount || 0);
                                        if (p > 0 && !u.replacementBatteryAmount) patch.replacementBatteryAmount = String(p);
                                        updateEditDraftBatteryUnit(uIdx, patch);
                                      }}
                                      options={modelCatalogOptions}
                                      placeholder="Search replacement model..."
                                    />
                                  </div>
                                  <div><label className="font-bold text-zinc-700 block mb-1">Replacement AH</label><input type="text" value={u.replacementBatteryAh || ''} onChange={(e) => updateEditDraftBatteryUnit(uIdx, { replacementBatteryAh: e.target.value })} className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono" /></div>
                                  <div><label className="font-bold text-zinc-700 block mb-1">Replacement Serial #</label><input type="text" value={u.replacementBatterySerial || ''} onChange={(e) => updateEditDraftBatteryUnit(uIdx, { replacementBatterySerial: e.target.value })} className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono uppercase font-bold" /></div>
                                  <div><label className="font-bold text-zinc-700 block mb-1">Repl. Sale Date</label><input type="text" placeholder="DD/MM/YYYY" value={u.replacementBatterySaleDate || ''} onChange={(e) => updateEditDraftBatteryUnit(uIdx, { replacementBatterySaleDate: formatTypedDate(e.target.value, u.replacementBatterySaleDate) })} className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono font-bold" /></div>
                                  <div><label className="font-bold text-zinc-700 block mb-1">Replacement Price (₹)</label><input type="number" step="any" value={u.replacementBatteryAmount} onChange={(e) => updateEditDraftBatteryUnit(uIdx, { replacementBatteryAmount: e.target.value })} className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5 font-mono" /></div>
                                </div>
                              )}
                            </div>
                          );
                        })()}
                        <div>
                          <label className="font-bold text-zinc-700 block mb-1">Claim / Remarks Notes</label>
                          <input type="text" value={u.claimNotes || ''} onChange={(e) => updateEditDraftBatteryUnit(uIdx, { claimNotes: e.target.value })} className="w-full bg-white border border-zinc-300 rounded-xl px-2.5 py-1.5" />
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Other Items in Edit Mode */}
                  <ChalanOtherItemsSection
                    items={editDraft.otherItems || []}
                    options={otherItemCatalogOptions}
                    onAddItem={(preset) => handleAddOtherItem(true, preset)}
                    onUpdateItem={(oIdx, patch) => handleOtherItemChange(true, oIdx, patch)}
                    onPickOption={(oIdx, opt) => handlePickOtherItemOption(true, oIdx, opt)}
                    onRemoveItem={(oIdx) => handleRemoveOtherItem(true, oIdx)}
                    onRegisterItemProduct={(oIdx) => openOtherItemProductRegistration(editDraft.otherItems?.[oIdx], 'edit', oIdx)}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-zinc-100">
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono">
                      <span className="text-zinc-600">
                        Batteries: <strong className="text-emerald-800">₹{formatRs((editDraft.batteries || []).reduce((a, b) => a + (Number(b.paidAmount) || 0), 0))}</strong>
                      </span>
                      {(editDraft.otherItems || []).length > 0 && (
                        <span className="text-zinc-600">
                          Other: <strong className="text-indigo-800">₹{formatRs((editDraft.otherItems || []).reduce((a, b) => a + (Number(b.amount) || (Math.max(1, Number(b.qty) || 1) * (Number(b.rate) || 0))), 0))}</strong>
                        </span>
                      )}
                    </div>
                    <div className="flex gap-2 ml-auto">
                      <button type="button" onClick={() => setIsEditingDetail(false)} className="px-4 py-2 border border-zinc-200 rounded-xl font-semibold cursor-pointer">Cancel</button>
                      <button type="submit" className="px-5 py-2 bg-zinc-900 text-white font-bold rounded-xl cursor-pointer">Save Changes</button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* FIELD ORDER & SELECTION MODAL */}
      {showFieldsConfigModal && (
        <div {...backdropCloseProps(() => setShowFieldsConfigModal(false))} className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 animate-pop print:hidden">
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
                  <span className="text-[11px] font-bold uppercase text-zinc-400 block">Add Hidden Fields Back:</span>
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
        <div {...backdropCloseProps(() => setClaimTarget(null))} className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 animate-pop print:hidden">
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Replacement Battery Model</label>
                  <BatteryModelAutocomplete
                    compact
                    value={claimReplModel}
                    onChangeValue={setClaimReplModel}
                    onPickOption={(opt) => {
                      setClaimReplModel(opt.name);
                      const catProd = allProducts?.[opt.name];
                      const p = Number(catProd?.finalPriceWithTax || catProd?.mrp || opt.mrp || opt.paidAmount || 0);
                      if (p > 0) setClaimReplPrice(String(p));
                    }}
                    options={modelCatalogOptions}
                    placeholder="Search replacement model..."
                  />
                </div>
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Replacement Price (₹)</label>
                  <input
                    type="number"
                    step="any"
                    value={claimReplPrice}
                    onChange={(e) => setClaimReplPrice(e.target.value)}
                    placeholder="e.g. 4500"
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-1.5 font-mono font-bold focus:bg-white focus:border-zinc-900"
                  />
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
                    onChange={(e) => setClaimReplSaleDate(prev => formatTypedDate(e.target.value, prev))}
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

      {/* Popup Prompt: Register New Battery Model(s) Not Found in Catalog */}
      {newBatteryPrompt && (
        <div {...backdropCloseProps(() => setNewBatteryPrompt(null))} className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/60 p-4 animate-pop print:hidden">
          <div className="bg-white rounded-2xl shadow-2xl border border-zinc-200 w-full max-w-lg overflow-hidden flex flex-col max-h-[88vh]">
            <div className="px-5 py-4 bg-zinc-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center shrink-0">
                  <BatteryCharging className="w-4 h-4 text-white" />
                </div>
                <div>
                  <h4 className="text-sm font-black">Register New Battery Product in Catalog?</h4>
                  <p className="text-[11px] text-zinc-300">
                    This battery model is not in your Master Catalog yet. Register it with warranty &amp; pricing or save on this Chalan only.
                  </p>
                </div>
              </div>
              <button onClick={() => setNewBatteryPrompt(null)} className="text-zinc-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-2.5 overflow-y-auto text-xs">
              {newBatteryPrompt.units.map((nu) => (
                <div key={nu.uIdx} className="bg-zinc-50 border border-zinc-200 rounded-xl p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-mono font-black text-blue-700">{nu.batteryModel}</div>
                    <div className="text-[11px] font-mono text-zinc-600 mt-0.5">
                      {nu.warranty ? `Warranty: ${nu.warranty} • ` : ''}
                      Price / MRP: ₹{formatRs(nu.mrp || nu.paidAmount || 0)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openBatteryProductRegistration(nu, newBatteryPrompt.mode, nu.uIdx, true)}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-[11px] flex items-center gap-1 shrink-0 cursor-pointer shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Register Battery</span>
                  </button>
                </div>
              ))}
            </div>

            <div className="px-5 py-3.5 bg-zinc-50 border-t border-zinc-200 flex flex-wrap items-center justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setNewBatteryPrompt(null)}
                className="px-3.5 py-2 border border-zinc-200 rounded-xl font-semibold text-zinc-600 hover:bg-white cursor-pointer"
              >
                Back to Edit
              </button>
              <button
                type="button"
                onClick={handleSkipNewBatteriesAndSave}
                className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white font-bold rounded-xl cursor-pointer"
              >
                Skip — Save Chalan Only
              </button>
            </div>
          </div>
        </div>
      )}

      <AddProductModal
        isOpen={Boolean(registerBatteryProductModal)}
        onClose={() => setRegisterBatteryProductModal(null)}
        existingBrands={allUniqueBrands}
        settings={settings}
        initialValues={registerBatteryProductModal?.initialValues || null}
        customTitle={registerBatteryProductModal?.targetScope === 'other' ? 'Register Product in Catalog' : 'Register New Battery Product'}
        customSubtitle="Saves directly into your Master Product Catalog with Brand, Warranty, HSN & Pricing Formula"
        onProductAdded={handleBatteryProductAdded}
      />

      <ExcelImportModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        mode="chalan"
        allProducts={allProducts}
        settings={settings}
        onImportSuccess={() => {
          loadSales();
          if (onRefreshData) onRefreshData();
        }}
      />

      <UnsavedChangesModal
        isOpen={showChalanUnsavedModal}
        title="Unsaved Battery Chalan"
        message={`Save your battery chalan for ${String(formState.customerName || '').trim() || 'Walk-in'} before closing?`}
        onSave={() => {
          setShowChalanUnsavedModal(false);
          if (chalanFormRef.current && typeof chalanFormRef.current.requestSubmit === 'function') {
            chalanFormRef.current.requestSubmit();
          }
        }}
        onDiscard={() => {
          setShowChalanUnsavedModal(false);
          setShowNewModal(false);
        }}
        onKeepEditing={() => setShowChalanUnsavedModal(false)}
      />

    </div>
  );
}
