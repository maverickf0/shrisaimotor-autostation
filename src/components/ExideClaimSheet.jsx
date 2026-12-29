import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Plus, Printer, Trash2, Check, FileText, Save, RefreshCw, Search, ShieldCheck, X,
  ArrowLeft, FolderOpen, Clock, CheckCircle2, XCircle, BatteryCharging
} from 'lucide-react';
import {
  fetchExideClaimSheetsApi,
  saveExideClaimSheetApi,
  deleteExideClaimSheetApi,
  updateBatterySaleApi,
  removeBatteryClaimApi
} from '../api';
import ConfirmModal from './ConfirmModal';
import { previewOrPrint, exportAsPdf } from '../utils/printHelper';
import { backdropCloseProps } from '../utils/modalHelper';
import { formatTypedDate, formatTypedTime } from '../utils/dateHelper';

const getTodayDmy = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

const NO_REPL_PREFILL = 'Not Given (Pending)';

const STATUS_BADGE_STYLES = {
  APPROVED: 'bg-emerald-50 text-emerald-800 border-emerald-300',
  REJECTED: 'bg-red-50 text-red-800 border-red-300',
  PENDING: 'bg-amber-50 text-amber-800 border-amber-300'
};

const makeRowFromSale = (sale) => ({
  rowId: `row_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
  saleId: sale.saleId || null,
  unitId: sale.unitId || null,
  ticketNo: sale.exideTicketNo || '',
  batteryType: [sale.batteryModel || sale.model, sale.capacityAh].filter(Boolean).join(' ').trim(),
  serialNumber: sale.serialNumber || '',
  saleDate: sale.saleDate || '',
  newBatteryModel: sale.replacementBatteryModel || '',
  newBatterySerial: (sale.replacementBatterySerial && sale.replacementBatterySerial.trim())
    ? sale.replacementBatterySerial.trim().toUpperCase()
    : NO_REPL_PREFILL,
  replacementPrice: Number(sale.replacementBatteryAmount || 0) || 0,
  claimStatus: (sale.claimStatus && sale.claimStatus !== 'NONE') ? sale.claimStatus : 'PENDING'
});

const emptySheetRow = () => ({
  rowId: `row_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
  saleId: null,
  unitId: null,
  ticketNo: '',
  batteryType: '',
  serialNumber: '',
  saleDate: '',
  newBatterySerial: NO_REPL_PREFILL,
  claimStatus: 'PENDING'
});

function ExideBrandHeaderGraphic() {
  return (
    <div className="flex flex-col items-center justify-center py-1">
      <svg viewBox="0 0 260 44" className="h-9 w-auto" role="img" aria-label="EXIDE">
        {/* Official Exide Red Geometric Wordmark */}
        <g transform="skewX(-12) translate(16, 4)">
          <text
            x="0"
            y="29"
            fill="#E31E24"
            fontFamily="Arial Black, Impact, sans-serif"
            fontWeight="900"
            fontSize="33"
            letterSpacing="4"
          >
            EXIDE
          </text>
        </g>
        <rect x="26" y="38" width="208" height="2.8" rx="1.4" fill="#E31E24" />
      </svg>
      <div className="text-[11px] font-black tracking-[0.42em] text-zinc-900 uppercase mt-1">
        INDUSTRIES LIMITED
      </div>
    </div>
  );
}

function ClaimBatteryModelInput({ value, onChange, options = [] }) {
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const wrapRef = useRef(null);

  useEffect(() => {
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const matches = useMemo(() => {
    const q = String(value || '').trim().toLowerCase();
    if (!q) return options.slice(0, 35);
    const tokens = q.split(/\s+/).filter(Boolean);
    return options
      .filter(o => {
        const hay = `${o.name} ${o.description || ''} ${o.capacityAh || ''} ${o.brand || ''}`.toLowerCase();
        return tokens.every(t => hay.includes(t));
      })
      .slice(0, 35);
  }, [value, options]);

  return (
    <div className="relative" ref={wrapRef}>
      <input
        type="text"
        placeholder="Battery Model"
        value={value}
        onFocus={() => {
          setOpen(true);
          setHighlightIdx(-1);
        }}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setHighlightIdx(-1);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (!open) setOpen(true);
            if (matches.length > 0) setHighlightIdx(prev => (prev < matches.length - 1 ? prev + 1 : 0));
            return;
          }
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (!open) setOpen(true);
            if (matches.length > 0) setHighlightIdx(prev => (prev > 0 ? prev - 1 : matches.length - 1));
            return;
          }
          if (e.key === 'Enter' && open) {
            e.preventDefault();
            e.stopPropagation();
            if (highlightIdx >= 0 && matches[highlightIdx]) {
              const opt = matches[highlightIdx];
              onChange([opt.name, opt.capacityAh].filter(Boolean).join(' ').trim() || opt.name);
            }
            setOpen(false);
            setHighlightIdx(-1);
            return;
          }
          if (e.key === 'Escape' && open) {
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
            setHighlightIdx(-1);
          }
        }}
        className="w-full font-semibold bg-transparent focus:bg-blue-50/50 px-1 py-0.5 focus:outline-none print:placeholder-transparent"
      />
      {open && matches.length > 0 && (
        <div className="absolute left-0 top-full mt-1 w-72 bg-white border border-zinc-300 rounded-xl shadow-2xl z-40 max-h-52 overflow-y-auto divide-y divide-zinc-100 print:hidden text-left">
          {matches.map((opt, idx) => {
            const label = [opt.name, opt.capacityAh].filter(Boolean).join(' ').trim();
            return (
              <button
                key={`${opt.partCode || opt.name}_${opt.capacityAh || ''}`}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(label || opt.name);
                  setOpen(false);
                  setHighlightIdx(-1);
                }}
                className={`w-full text-left px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer ${
                  highlightIdx === idx ? 'bg-blue-100' : 'hover:bg-blue-50'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-bold text-zinc-900 text-xs truncate">{opt.name}</div>
                  {(opt.description || opt.warranty) && (
                    <div className="text-[10px] text-zinc-500 truncate">
                      {[opt.brand, opt.capacityAh, opt.warranty].filter(Boolean).join(' • ') || opt.description}
                    </div>
                  )}
                </div>
                {Number(opt.mrp) > 0 && (
                  <span className="text-[10px] font-mono font-bold text-zinc-700 shrink-0">
                    ₹{Number(opt.mrp).toLocaleString('en-IN')}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function ExideClaimSheet({
  sales = [],
  settings = {},
  modelOptions = [],
  onSynced
}) {
  const defaultDealerCode = settings?.dealerCode || '16301';
  const defaultDealerName = settings?.exideDealerName || 'SHREE SAI MOTORS';

  // Primary UX: Default to Individual Claimed Batteries list ('list' -> 'batteries'); open full SOP form ('editor') on demand
  const [viewMode, setViewMode] = useState('list');
  const [listTab, setListTab] = useState('batteries'); // 'batteries' | 'sheets'
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'
  const [listSearch, setListSearch] = useState('');
  const [selectedBatteryKeys, setSelectedBatteryKeys] = useState(new Set());

  // Saved Sheets & Loading State
  const [savedSheets, setSavedSheets] = useState([]);
  const [loadingSheets, setLoadingSheets] = useState(false);

  // Full Sheet Editor State
  const [sheetId, setSheetId] = useState(null);
  const [dealerCode, setDealerCode] = useState(defaultDealerCode);
  const [dealerName, setDealerName] = useState(defaultDealerName);
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [visitTime, setVisitTime] = useState('');
  const [outTime, setOutTime] = useState('');
  const [driverName, setDriverName] = useState('');
  const [sheetDate, setSheetDate] = useState(getTodayDmy);
  const [totalCountOverride, setTotalCountOverride] = useState('');
  const [rows, setRows] = useState([]);
  const [editorRowStatusFilter, setEditorRowStatusFilter] = useState('ALL');

  const [saleSearch, setSaleSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveBanner, setSaveBanner] = useState('');
  const [sheetToDelete, setSheetToDelete] = useState(null);
  const [claimEntriesToDelete, setClaimEntriesToDelete] = useState(null); // array of entry objects to remove from Claims
  const [deletingClaims, setDeletingClaims] = useState(false);

  // Quick Status Edit Modal for individual claimed battery
  const [statusEditEntry, setStatusEditEntry] = useState(null);
  const [statusDraft, setStatusDraft] = useState('PENDING');
  const [ticketDraft, setTicketDraft] = useState('');
  const [replModelDraft, setReplModelDraft] = useState('');
  const [replSerialDraft, setReplSerialDraft] = useState('');
  const [replPriceDraft, setReplPriceDraft] = useState('');
  const [savingRowStatus, setSavingRowStatus] = useState(false);

  useEffect(() => {
    loadSavedSheets();
  }, [sales]);

  useEffect(() => {
    if (!sheetId) {
      setDealerCode(settings?.dealerCode || '16301');
      setDealerName(settings?.exideDealerName || 'SHREE SAI MOTORS');
    }
  }, [settings?.dealerCode, settings?.exideDealerName, sheetId]);

  const loadSavedSheets = async () => {
    setLoadingSheets(true);
    try {
      const res = await fetchExideClaimSheetsApi();
      if (res && res.success) {
        setSavedSheets(res.sheets || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingSheets(false);
    }
  };

  // Flatten individual battery units across all chalans so multi-battery chalans expose each battery separately
  const allFlatUnits = useMemo(() => {
    const flat = [];
    sales.forEach(s => {
      const units = Array.isArray(s.batteries) && s.batteries.length > 0 ? s.batteries : [s];
      units.forEach(u => {
        flat.push({
          ...s,
          ...u,
          saleId: s.saleId,
          unitId: u.unitId || `${s.saleId}-U1`,
          saleDate: s.saleDate || '',
          customerName: s.customerName || '',
          chalanNumber: s.chalanNumber || '',
          billNumber: s.billNumber || ''
        });
      });
    });
    return flat;
  }, [sales]);

  // All individual batteries marked CLAIMED in Battery Chalan Register
  const claimedSales = useMemo(
    () => allFlatUnits.filter(u => u.status === 'CLAIMED' || (u.claimStatus && u.claimStatus !== 'NONE')),
    [allFlatUnits]
  );

  // Strict 1-entry-per-battery deduplicated list across Chalan Register & any manual unlinked sheet rows
  const allClaimedBatteries = useMemo(() => {
    const latestSheetInfoByUnitId = new Map();
    const latestSheetInfoBySerial = new Map();

    // savedSheets is newest-first; keep newest linked sheet metadata per battery
    savedSheets.forEach(sh => {
      (sh.rows || []).forEach((r, idx) => {
        const ser = String(r.serialNumber || '').trim().toUpperCase();
        const info = {
          sheetId: sh.sheetId,
          sheetDate: sh.sheetDate || '',
          rowId: r.rowId,
          rowIdx: idx,
          ticketNo: r.ticketNo || '',
          newBatteryModel: r.newBatteryModel || '',
          newBatterySerial: r.newBatterySerial || '',
          replacementPrice: Number(r.replacementPrice || 0) || 0,
          claimStatus: r.claimStatus || 'PENDING'
        };
        if (r.unitId) {
          if (!latestSheetInfoByUnitId.has(r.unitId)) latestSheetInfoByUnitId.set(r.unitId, info);
        } else if (r.saleId && !latestSheetInfoByUnitId.has(r.saleId)) {
          latestSheetInfoByUnitId.set(r.saleId, info);
        }
        if (ser && !latestSheetInfoBySerial.has(ser)) {
          latestSheetInfoBySerial.set(ser, info);
        }
      });
    });

    const entries = [];
    const seenUnitKeys = new Set();
    const seenSerials = new Set();

    // Pass 1: Authoritative individual claimed battery units from Battery Chalan Register
    claimedSales.forEach(u => {
      const ser = String(u.serialNumber || '').trim().toUpperCase();
      const uKey = u.unitId || u.saleId;
      if (uKey && seenUnitKeys.has(uKey)) return;
      if (ser && seenSerials.has(ser)) return;

      if (uKey) seenUnitKeys.add(uKey);
      if (ser) seenSerials.add(ser);

      const linkedSh = (u.unitId && latestSheetInfoByUnitId.get(u.unitId)) ||
        (ser && latestSheetInfoBySerial.get(ser)) ||
        (u.saleId && latestSheetInfoByUnitId.get(u.saleId)) ||
        null;

      const rawStatus = (u.claimStatus && u.claimStatus !== 'NONE')
        ? u.claimStatus
        : (linkedSh?.claimStatus || 'PENDING');
      const effStatus = String(rawStatus).toUpperCase();

      entries.push({
        entryKey: u.unitId || u.saleId || `ser_${ser}`,
        saleId: u.saleId || null,
        unitId: u.unitId || null,
        sheetId: linkedSh?.sheetId || null,
        sheetDate: linkedSh?.sheetDate || '',
        rowId: linkedSh?.rowId || null,
        rowIdx: linkedSh?.rowIdx ?? -1,
        ticketNo: (u.exideTicketNo || linkedSh?.ticketNo || '').trim(),
        batteryType: [u.batteryModel || u.model, u.capacityAh].filter(Boolean).join(' ').trim(),
        serialNumber: ser,
        saleDate: u.saleDate || '',
        newBatteryModel: (u.replacementBatteryModel || u.replacementBatteryAh || linkedSh?.newBatteryModel || '').trim(),
        newBatterySerial: (u.replacementBatterySerial && u.replacementBatterySerial.trim())
          ? u.replacementBatterySerial.trim().toUpperCase()
          : (linkedSh?.newBatterySerial || NO_REPL_PREFILL),
        replacementPrice: Number(u.replacementBatteryAmount || linkedSh?.replacementPrice || 0) || 0,
        customerName: u.customerName || '',
        chalanNumber: u.chalanNumber || u.billNumber || '',
        claimStatus: ['PENDING', 'APPROVED', 'REJECTED'].includes(effStatus) ? effStatus : 'PENDING'
      });
    });

    // Pass 2: Include any standalone manual battery added on a dispatch sheet that isn't in register
    savedSheets.forEach(sh => {
      (sh.rows || []).forEach((r, idx) => {
        const ser = String(r.serialNumber || '').trim().toUpperCase();
        const uKey = r.unitId || r.saleId;
        if (uKey && seenUnitKeys.has(uKey)) return;
        if (ser && seenSerials.has(ser)) return;
        if (!ser && !r.batteryType && !r.ticketNo) return;

        if (uKey) seenUnitKeys.add(uKey);
        if (ser) seenSerials.add(ser);

        const effStatus = String(r.claimStatus || 'PENDING').toUpperCase();
        entries.push({
          entryKey: `manual_${sh.sheetId}_${r.rowId || idx}`,
          saleId: r.saleId || null,
          unitId: r.unitId || null,
          sheetId: sh.sheetId,
          sheetDate: sh.sheetDate || '',
          rowId: r.rowId,
          rowIdx: idx,
          ticketNo: (r.ticketNo || '').trim(),
          batteryType: r.batteryType || '',
          serialNumber: ser,
          saleDate: r.saleDate || '',
          newBatteryModel: r.newBatteryModel || '',
          newBatterySerial: r.newBatterySerial || NO_REPL_PREFILL,
          replacementPrice: Number(r.replacementPrice || 0) || 0,
          customerName: '',
          chalanNumber: '',
          claimStatus: ['PENDING', 'APPROVED', 'REJECTED'].includes(effStatus) ? effStatus : 'PENDING'
        });
      });
    });

    return entries;
  }, [claimedSales, savedSheets]);

  const statusCounts = useMemo(() => {
    const counts = { ALL: allClaimedBatteries.length, PENDING: 0, APPROVED: 0, REJECTED: 0 };
    allClaimedBatteries.forEach(e => {
      if (e.claimStatus === 'APPROVED') counts.APPROVED++;
      else if (e.claimStatus === 'REJECTED') counts.REJECTED++;
      else counts.PENDING++;
    });
    return counts;
  }, [allClaimedBatteries]);

  const filteredClaimedBatteries = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return allClaimedBatteries.filter(e => {
      if (statusFilter !== 'ALL' && e.claimStatus !== statusFilter) return false;
      if (!q) return true;
      const hay = `${e.ticketNo} ${e.batteryType} ${e.serialNumber} ${e.newBatterySerial} ${e.customerName} ${e.chalanNumber} ${e.sheetId || ''} ${e.saleDate}`.toLowerCase();
      return hay.includes(q);
    });
  }, [allClaimedBatteries, statusFilter, listSearch]);

  const filteredSavedSheets = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return savedSheets.filter(sh => {
      const sheetRows = sh.rows || [];
      if (statusFilter !== 'ALL') {
        const hasMatch = sheetRows.some(r => (r.claimStatus || 'PENDING').toUpperCase() === statusFilter);
        if (!hasMatch) return false;
      }
      if (!q) return true;
      const rowText = sheetRows.map(r => `${r.ticketNo || ''} ${r.batteryType || ''} ${r.serialNumber || ''} ${r.newBatterySerial || ''}`).join(' ');
      const hay = `${sh.sheetId} ${sh.sheetDate || ''} ${sh.vehicleNumber || ''} ${sh.driverName || ''} ${rowText}`.toLowerCase();
      return hay.includes(q);
    });
  }, [savedSheets, statusFilter, listSearch]);

  const matchingRegisterBatteries = useMemo(() => {
    const q = saleSearch.trim().toLowerCase();
    const list = allFlatUnits.filter(s => {
      if (!q) return true;
      const hay = `${s.customerName || ''} ${s.batteryModel || ''} ${s.serialNumber || ''} ${s.exideTicketNo || ''} ${s.billNumber || ''} ${s.chalanNumber || ''}`.toLowerCase();
      return hay.includes(q);
    });
    return list.slice(0, 40);
  }, [allFlatUnits, saleSearch]);

  const allFilteredBatteriesSelected =
    filteredClaimedBatteries.length > 0 &&
    filteredClaimedBatteries.every(e => selectedBatteryKeys.has(e.entryKey));

  const toggleSelectBattery = (entryKey) => {
    setSelectedBatteryKeys(prev => {
      const next = new Set(prev);
      if (next.has(entryKey)) next.delete(entryKey);
      else next.add(entryKey);
      return next;
    });
  };

  const toggleSelectAllBatteries = () => {
    if (allFilteredBatteriesSelected) {
      setSelectedBatteryKeys(new Set());
    } else {
      setSelectedBatteryKeys(new Set(filteredClaimedBatteries.map(e => e.entryKey)));
    }
  };

  const handleSelectKpiCard = (cardId) => {
    setStatusFilter(cardId);
    setListTab('batteries');
  };

  const handleCreateSheetFromSelected = () => {
    const chosen = allClaimedBatteries.filter(e => selectedBatteryKeys.has(e.entryKey));
    setSheetId(null);
    setDealerCode(defaultDealerCode);
    setDealerName(defaultDealerName);
    setVehicleNumber('');
    setVisitTime('');
    setOutTime('');
    setDriverName('');
    setSheetDate(getTodayDmy());
    setTotalCountOverride('');
    setRows(chosen.map(entry => ({
      rowId: `row_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      saleId: entry.saleId || null,
      unitId: entry.unitId || null,
      ticketNo: entry.ticketNo || '',
      batteryType: entry.batteryType || '',
      serialNumber: entry.serialNumber || '',
      saleDate: entry.saleDate || '',
      newBatteryModel: entry.newBatteryModel || '',
      newBatterySerial: entry.newBatterySerial || NO_REPL_PREFILL,
      replacementPrice: Number(entry.replacementPrice || 0) || 0,
      claimStatus: entry.claimStatus || 'PENDING'
    })));
    setEditorRowStatusFilter('ALL');
    setSaveBanner('');
    setViewMode('editor');
  };

  const handleLoadClaimedFromRegister = () => {
    const existingSerials = new Set(rows.map(r => String(r.serialNumber || '').trim().toUpperCase()).filter(Boolean));
    const additions = claimedSales
      .filter(s => !existingSerials.has(String(s.serialNumber || '').trim().toUpperCase()))
      .map(makeRowFromSale);
    if (additions.length === 0) {
      alert('All currently Claimed batteries are already added to this sheet. You can pick any battery from the search box below or add a blank row.');
      return;
    }
    setRows(prev => [...prev, ...additions]);
  };

  const handleAddSaleToSheet = (sale) => {
    if (!sale) return;
    setRows(prev => [...prev, makeRowFromSale(sale)]);
    setSaleSearch('');
  };

  const handleRowChange = (idx, field, val) => {
    setRows(prev => prev.map((r, i) => (i === idx ? { ...r, [field]: val } : r)));
  };

  const handleStatusChangeSync = async (idx, nextStatus) => {
    const targetRow = rows[idx];
    handleRowChange(idx, 'claimStatus', nextStatus);
    if (targetRow?.saleId) {
      try {
        // Only patch status so we never overwrite a ticket number with a stale empty string
        await updateBatterySaleApi(targetRow.saleId, {
          unitId: targetRow.unitId || undefined,
          status: 'CLAIMED',
          claimStatus: nextStatus
        });
        if (onSynced) onSynced();
      } catch (err) {
        console.error(err);
      }
    }
  };

  const openStatusEditModal = (entry) => {
    setStatusEditEntry(entry);
    setStatusDraft(entry.claimStatus || 'PENDING');
    setTicketDraft(entry.ticketNo || '');
    setReplModelDraft(entry.newBatteryModel || '');
    setReplSerialDraft(entry.newBatterySerial === NO_REPL_PREFILL ? '' : (entry.newBatterySerial || ''));
    setReplPriceDraft(entry.replacementPrice > 0 ? String(entry.replacementPrice) : '');
  };

  const handleSaveEntryStatus = async (e) => {
    e.preventDefault();
    if (!statusEditEntry) return;
    setSavingRowStatus(true);
    try {
      const nextTicket = ticketDraft.trim().toUpperCase();
      const nextReplModel = replModelDraft.trim();
      const nextRepl = replSerialDraft.trim().toUpperCase();
      const nextReplPrice = Number(replPriceDraft) || 0;

      if (statusEditEntry.saleId) {
        // Backend updateBatterySale syncs both the specific battery unit and any matching rows in db.exideClaimSheets
        await updateBatterySaleApi(statusEditEntry.saleId, {
          unitId: statusEditEntry.unitId || undefined,
          status: 'CLAIMED',
          claimStatus: statusDraft,
          exideTicketNo: nextTicket,
          replacementBatteryModel: nextReplModel,
          replacementBatterySerial: nextRepl,
          replacementBatteryAmount: nextReplPrice
        });
      } else if (statusEditEntry.sheetId) {
        const targetSheet = savedSheets.find(s => s.sheetId === statusEditEntry.sheetId);
        if (targetSheet) {
          const updatedRows = (targetSheet.rows || []).map((r, idx) => {
            if (r.rowId === statusEditEntry.rowId || idx === statusEditEntry.rowIdx) {
              return {
                ...r,
                claimStatus: statusDraft,
                ticketNo: nextTicket,
                newBatteryModel: nextReplModel,
                newBatterySerial: nextRepl || NO_REPL_PREFILL,
                replacementPrice: nextReplPrice
              };
            }
            return r;
          });
          await saveExideClaimSheetApi({
            ...targetSheet,
            rows: updatedRows
          });
        }
      }

      setStatusEditEntry(null);
      await loadSavedSheets();
      if (onSynced) await onSynced();
    } catch (err) {
      alert('Failed to update claim status: ' + err.message);
    } finally {
      setSavingRowStatus(false);
    }
  };

  const handleSaveSheet = async () => {
    setSaving(true);
    setSaveBanner('');
    try {
      const res = await saveExideClaimSheetApi({
        sheetId: sheetId || undefined,
        dealerCode,
        dealerName,
        vehicleNumber,
        visitTime,
        outTime,
        driverName,
        sheetDate: sheetDate.trim() || getTodayDmy(),
        totalCountOverride,
        rows
      });
      if (res && res.success && res.sheet) {
        setSheetId(res.sheet.sheetId);
        setRows(res.sheet.rows || []);
        setSelectedBatteryKeys(new Set());
        setSaveBanner('Exide Claim Sheet saved & Claim Status / Ticket Numbers synced to Battery Register!');
        await loadSavedSheets();
        if (onSynced) await onSynced();
        setTimeout(() => setSaveBanner(''), 4000);
      }
    } catch (err) {
      alert('Error saving claim sheet: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleLoadSavedSheet = (sh, openEditor = true) => {
    setSheetId(sh.sheetId);
    setDealerCode(sh.dealerCode || defaultDealerCode);
    setDealerName(sh.dealerName || defaultDealerName);
    setVehicleNumber(sh.vehicleNumber || '');
    setVisitTime(sh.visitTime || '');
    setOutTime(sh.outTime || '');
    setDriverName(sh.driverName || '');
    setSheetDate(sh.sheetDate || getTodayDmy());
    setTotalCountOverride(sh.totalCountOverride !== undefined ? sh.totalCountOverride : '');
    setRows((sh.rows || []).map(r => ({
      ...r,
      newBatterySerial: r.newBatterySerial || NO_REPL_PREFILL,
      claimStatus: r.claimStatus || 'PENDING'
    })));
    setEditorRowStatusFilter('ALL');
    setSaveBanner('');
    if (openEditor) setViewMode('editor');
  };

  const handleNewBlankSheet = () => {
    setSheetId(null);
    setDealerCode(defaultDealerCode);
    setDealerName(defaultDealerName);
    setVehicleNumber('');
    setVisitTime('');
    setOutTime('');
    setDriverName('');
    setSheetDate(getTodayDmy());
    setTotalCountOverride('');
    setRows([]);
    setEditorRowStatusFilter('ALL');
    setSaveBanner('');
    setViewMode('editor');
  };

  const handlePrintSavedSopSheet = (sh) => {
    handleLoadSavedSheet(sh, true);
    previewOrPrint(`Exide_Claim_Sheet_${(sh.sheetDate || sh.sheetId || 'SOP').replace(/\//g, '-')}`);
  };

  const combinedBatteryModelOptions = useMemo(() => {
    const byName = new Map();
    (modelOptions || []).forEach(opt => {
      const k = String(opt?.name || '').trim().toUpperCase();
      if (k && !byName.has(k)) byName.set(k, opt);
    });
    allFlatUnits.forEach(u => {
      const k = String(u.batteryModel || u.model || '').trim().toUpperCase();
      if (k && !byName.has(k)) {
        byName.set(k, {
          partCode: k,
          name: String(u.batteryModel || u.model).trim(),
          capacityAh: u.capacityAh || '',
          warranty: u.warranty || '',
          brand: 'Exide',
          mrp: Number(u.mrp) || 0
        });
      }
    });
    return Array.from(byName.values());
  }, [modelOptions, allFlatUnits]);

  const handleConfirmDeleteSheet = async () => {
    if (!sheetToDelete) return;
    try {
      await deleteExideClaimSheetApi(sheetToDelete);
      if (sheetId === sheetToDelete) {
        setSheetId(null);
        setViewMode('list');
      }
      setSheetToDelete(null);
      await loadSavedSheets();
    } catch (err) {
      alert('Failed to delete claim sheet: ' + err.message);
    }
  };

  const handleConfirmDeleteClaimedEntries = async () => {
    if (!claimEntriesToDelete || claimEntriesToDelete.length === 0) return;
    setDeletingClaims(true);
    try {
      for (const entry of claimEntriesToDelete) {
        await removeBatteryClaimApi({
          saleId: entry.saleId || null,
          unitId: entry.unitId || null,
          sheetId: entry.sheetId || null,
          rowId: entry.rowId || null,
          serialNumber: entry.serialNumber || ''
        });
      }
      setSelectedBatteryKeys(new Set());
      setClaimEntriesToDelete(null);
      await loadSavedSheets();
      if (onSynced) await onSynced();
    } catch (err) {
      alert('Failed to remove claimed battery: ' + err.message);
    } finally {
      setDeletingClaims(false);
    }
  };

  const filteredEditorRowsWithIdx = useMemo(() => {
    return rows
      .map((r, origIdx) => ({ ...r, origIdx }))
      .filter(r => editorRowStatusFilter === 'ALL' || (r.claimStatus || 'PENDING').toUpperCase() === editorRowStatusFilter);
  }, [rows, editorRowStatusFilter]);

  const effectiveTotalCount = editorRowStatusFilter !== 'ALL'
    ? filteredEditorRowsWithIdx.length
    : (String(totalCountOverride).trim() !== '' ? totalCountOverride : rows.length);

  const minPrintRows = editorRowStatusFilter === 'ALL' ? 14 : 0;
  const printBlankFillerCount = Math.max(0, minPrintRows - filteredEditorRowsWithIdx.length);

  const printStatusReportTitle = statusFilter === 'PENDING'
    ? 'EXIDE WARRANTY CLAIMS — PENDING BATTERIES LIST'
    : statusFilter === 'APPROVED'
    ? 'EXIDE WARRANTY CLAIMS — APPROVED BATTERIES LIST'
    : statusFilter === 'REJECTED'
    ? 'EXIDE WARRANTY CLAIMS — REJECTED BATTERIES LIST'
    : 'EXIDE WARRANTY CLAIMS — ALL CLAIMED BATTERIES';

  const printFilterLabelShort = statusFilter === 'ALL'
    ? 'All Claims'
    : `${statusFilter.charAt(0)}${statusFilter.slice(1).toLowerCase()} List`;

  // =========================================================================
  // VIEW 1: CLEAN DEFAULT CLAIMED BATTERIES LIST + CHECKBOX SELECTION + SHEETS
  // =========================================================================
  if (viewMode === 'list') {
    return (
      <div className="space-y-4">

        {/* PRINTABLE REPORT FOR FILTERED INDIVIDUAL BATTERIES (Pending / Approved / Rejected / All) */}
        <div className="hidden print:block printable-slip bg-white p-6 print:p-3 border-2 border-zinc-900 text-xs text-zinc-950">
          <div className="border-b-2 border-zinc-900 pb-3 mb-3 flex items-center justify-between">
            <div>
              <div className="text-xl font-black tracking-wide uppercase text-zinc-950">
                {defaultDealerName}
              </div>
              <div className="font-mono text-[11px] font-bold text-zinc-700">
                Exide Dealer Code: {defaultDealerCode} • Printed: {getTodayDmy()}
              </div>
            </div>
            <div className="text-right">
              <div className="text-sm font-black uppercase text-zinc-950">{printStatusReportTitle}</div>
              <div className="text-[11px] font-bold text-zinc-700">
                Total Batteries: {filteredClaimedBatteries.length}
              </div>
            </div>
          </div>

          <table className="w-full border-collapse border border-zinc-900 text-[11px]">
            <thead className="bg-zinc-100">
              <tr>
                <th className="border border-zinc-900 px-2 py-1.5 text-center w-10">#</th>
                <th className="border border-zinc-900 px-2 py-1.5 text-left">Ticket No.</th>
                <th className="border border-zinc-900 px-2 py-1.5 text-left">Battery Type / Model</th>
                <th className="border border-zinc-900 px-2 py-1.5 text-left">Battery Serial No.</th>
                <th className="border border-zinc-900 px-2 py-1.5 text-center">Date of Sale</th>
                <th className="border border-zinc-900 px-2 py-1.5 text-left">New Battery Sr. No.</th>
                <th className="border border-zinc-900 px-2 py-1.5 text-left">Customer / Chalan</th>
                <th className="border border-zinc-900 px-2 py-1.5 text-center">Claim Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredClaimedBatteries.length === 0 ? (
                <tr>
                  <td colSpan={8} className="border border-zinc-900 px-3 py-6 text-center text-zinc-500">
                    No {statusFilter === 'ALL' ? '' : statusFilter.toLowerCase()} claimed batteries found.
                  </td>
                </tr>
              ) : (
                filteredClaimedBatteries.map((entry, idx) => (
                  <tr key={entry.entryKey}>
                    <td className="border border-zinc-900 px-2 py-1.5 text-center font-mono">{idx + 1}</td>
                    <td className="border border-zinc-900 px-2 py-1.5 font-mono font-bold">{entry.ticketNo || '—'}</td>
                    <td className="border border-zinc-900 px-2 py-1.5 font-semibold">{entry.batteryType || '—'}</td>
                    <td className="border border-zinc-900 px-2 py-1.5 font-mono font-bold">{entry.serialNumber || '—'}</td>
                    <td className="border border-zinc-900 px-2 py-1.5 text-center font-mono">{entry.saleDate || '—'}</td>
                    <td className="border border-zinc-900 px-2 py-1.5 font-mono">{entry.newBatterySerial || NO_REPL_PREFILL}</td>
                    <td className="border border-zinc-900 px-2 py-1.5">
                      {[entry.customerName, entry.chalanNumber].filter(Boolean).join(' • ') || '—'}
                    </td>
                    <td className="border border-zinc-900 px-2 py-1.5 text-center font-extrabold">{entry.claimStatus}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* SCREEN CONTROLS & CLAIMED BATTERIES / SAVED SHEETS */}
        <div className="space-y-4 print:hidden">

          {/* Header Strip */}
          <div className="bg-white border border-zinc-200/90 rounded-2xl p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-zinc-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-red-600" />
                <span>Exide Claimed Batteries &amp; Dispatch Sheets</span>
              </h3>
              <p className="text-[11px] text-zinc-500">
                Track individual claimed batteries, change Pending / Approved / Rejected status, print filtered lists, or select batteries to create a dispatch sheet
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => exportAsPdf(`Exide_Claims_${statusFilter}_${getTodayDmy().replace(/\//g, '-')}.pdf`)}
                className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl cursor-pointer flex items-center gap-1.5"
                title={`Save PDF of ${printFilterLabelShort}`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>PDF ({printFilterLabelShort})</span>
              </button>
              <button
                type="button"
                onClick={() => previewOrPrint(`Exide_Claims_${statusFilter}_${getTodayDmy()}`)}
                className="px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-900 border border-zinc-300 font-bold rounded-xl cursor-pointer flex items-center gap-1.5"
                title={`Print ${printFilterLabelShort}`}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print {printFilterLabelShort}</span>
              </button>
              <button
                type="button"
                onClick={selectedBatteryKeys.size > 0 ? handleCreateSheetFromSelected : handleNewBlankSheet}
                className="px-3.5 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white font-bold rounded-xl cursor-pointer flex items-center gap-1.5 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  {selectedBatteryKeys.size > 0
                    ? `Create Claim Sheet (${selectedBatteryKeys.size})`
                    : 'New Claim Sheet'}
                </span>
              </button>
            </div>
          </div>

          {/* KPI Filter Cards — Matching Battery Chalan List Styling */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { id: 'ALL', label: 'All Claimed Batteries', count: statusCounts.ALL, activeClass: 'bg-zinc-900 text-white border-zinc-900' },
              { id: 'PENDING', label: 'Pending Claims', count: statusCounts.PENDING, activeClass: 'bg-amber-600 text-white border-amber-600' },
              { id: 'APPROVED', label: 'Approved Claims', count: statusCounts.APPROVED, activeClass: 'bg-emerald-700 text-white border-emerald-700' },
              { id: 'REJECTED', label: 'Rejected Claims', count: statusCounts.REJECTED, activeClass: 'bg-red-600 text-white border-red-600' }
            ].map(card => (
              <div
                key={card.id}
                onClick={() => handleSelectKpiCard(card.id)}
                className={`p-3.5 rounded-2xl border cursor-pointer transition ${
                  statusFilter === card.id
                    ? card.activeClass
                    : 'bg-white border-zinc-200 text-zinc-800 hover:bg-zinc-50'
                }`}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider block opacity-75">{card.label}</span>
                <span className="text-2xl font-black font-mono mt-0.5 block">{card.count}</span>
              </div>
            ))}
          </div>

          {/* Search + Tabs (Claimed Batteries DEFAULT vs Saved Dispatch Sheets History) */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="inline-flex bg-zinc-100 p-1 rounded-xl border border-zinc-200/80 text-xs shrink-0">
              <button
                type="button"
                onClick={() => setListTab('batteries')}
                className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition ${
                  listTab === 'batteries' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-500 hover:text-zinc-900'
                }`}
              >
                <BatteryCharging className="w-3.5 h-3.5" />
                <span>Claimed Batteries ({filteredClaimedBatteries.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setListTab('sheets')}
                className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition ${
                  listTab === 'sheets' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-500 hover:text-zinc-900'
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Saved Dispatch Sheets ({filteredSavedSheets.length})</span>
              </button>
            </div>

            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value)}
                placeholder="Search Battery Serial #, Model, Ticket #, Customer, Chalan # or Sheet #..."
                className="w-full bg-white border border-zinc-200/90 rounded-xl pl-10 pr-8 py-2 text-xs font-medium text-zinc-900 focus:outline-none focus:border-zinc-900 shadow-2xs"
              />
              {listSearch && (
                <button
                  type="button"
                  onClick={() => setListSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Bulk Selection Action Bar for Creating Exide Dispatch Sheet */}
          {listTab === 'batteries' && selectedBatteryKeys.size > 0 && (
            <div className="bg-zinc-900 text-white px-4 py-2.5 rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs animate-pop">
              <div className="flex items-center gap-2.5">
                <span className="bg-blue-600 px-2.5 py-0.5 rounded-md font-mono font-bold">
                  {selectedBatteryKeys.size} Battery Selected
                </span>
                <button
                  type="button"
                  onClick={toggleSelectAllBatteries}
                  className="text-blue-300 hover:underline font-bold cursor-pointer"
                >
                  {allFilteredBatteriesSelected ? 'Clear All' : `Select All ${filteredClaimedBatteries.length}`}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setClaimEntriesToDelete(allClaimedBatteries.filter(e => selectedBatteryKeys.has(e.entryKey)))}
                  className="px-3 py-1.5 bg-zinc-800 hover:bg-red-700 text-red-200 hover:text-white border border-zinc-700 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove Selected ({selectedBatteryKeys.size})</span>
                </button>
                <button
                  type="button"
                  onClick={handleCreateSheetFromSelected}
                  className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Exide Claim Sheet ({selectedBatteryKeys.size})</span>
                </button>
              </div>
            </div>
          )}

          {/* SUB-TAB 1 (DEFAULT): INDIVIDUAL CLAIMED BATTERIES LIST */}
          {listTab === 'batteries' && (
            <div className="bg-white border border-zinc-200/80 rounded-2xl overflow-hidden shadow-2xs">
              <div className="px-4 py-2 bg-zinc-50/70 border-b border-zinc-200/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-600 font-semibold">
                <div className="flex items-center gap-2">
                  <span>
                    Showing {filteredClaimedBatteries.length} {statusFilter === 'ALL' ? '' : statusFilter.toLowerCase()} claimed {filteredClaimedBatteries.length === 1 ? 'battery' : 'batteries'}
                  </span>
                  {filteredClaimedBatteries.length > 0 && (
                    <button
                      type="button"
                      onClick={toggleSelectAllBatteries}
                      className="px-2 py-0.5 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 rounded-md font-bold cursor-pointer"
                    >
                      {allFilteredBatteriesSelected ? 'Clear Selection' : `Select All (${filteredClaimedBatteries.length})`}
                    </button>
                  )}
                </div>
                <span className="text-[10px] text-zinc-400">
                  Select batteries to build an Exide dispatch sheet • Click status pill or double-click row to update
                </span>
              </div>
              <div className="overflow-auto max-h-[calc(100vh-240px)] print:overflow-visible print:max-h-none">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-zinc-50 border-b border-zinc-200/80 shadow-[0_1px_0_0_#e4e4e7] text-zinc-600 font-bold uppercase text-[11px] print:static print:shadow-none">
                    <tr>
                      <th className="py-3 px-3 w-9 text-center">
                        <input
                          type="checkbox"
                          checked={allFilteredBatteriesSelected}
                          onChange={toggleSelectAllBatteries}
                          className="w-3.5 h-3.5 cursor-pointer"
                        />
                      </th>
                      <th className="py-3 px-3.5">Battery Type</th>
                      <th className="py-3 px-3.5">Battery Serial #</th>
                      <th className="py-3 px-3.5">Sale Date</th>
                      <th className="py-3 px-3.5">Exide Ticket No.</th>
                      <th className="py-3 px-3.5">New Battery Sr. #</th>
                      <th className="py-3 px-3.5">Customer / Chalan</th>
                      <th className="py-3 px-3.5">Status</th>
                      <th className="py-3 px-3.5 text-right">Claim Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {filteredClaimedBatteries.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-14 text-center text-zinc-400 space-y-1.5">
                          <BatteryCharging className="w-8 h-8 text-zinc-300 mx-auto" />
                          <div>
                            No {statusFilter === 'ALL' ? '' : statusFilter.toLowerCase()} claimed batteries found.
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            Mark any battery as Claimed in the Chalan Register or create a sheet using &quot;New Claim Sheet&quot;.
                          </div>
                        </td>
                      </tr>
                    ) : (
                      filteredClaimedBatteries.map(entry => {
                        const isSelected = selectedBatteryKeys.has(entry.entryKey);
                        return (
                          <tr
                            key={entry.entryKey}
                            onClick={() => toggleSelectBattery(entry.entryKey)}
                            onDoubleClick={() => openStatusEditModal(entry)}
                            className={`hover:bg-blue-50/40 cursor-pointer transition ${isSelected ? 'bg-blue-50/60' : ''}`}
                            title="Click to select for Dispatch Sheet • Double-click to update Claim Status / Ticket #"
                          >
                            <td
                              className="py-3 px-3 text-center"
                              onClick={(e) => e.stopPropagation()}
                              onDoubleClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleSelectBattery(entry.entryKey)}
                                className="w-3.5 h-3.5 cursor-pointer"
                              />
                            </td>
                            <td className="py-3 px-3.5 font-semibold text-zinc-900">{entry.batteryType || '—'}</td>
                            <td className="py-3 px-3.5 font-mono font-bold text-zinc-900">{entry.serialNumber || '—'}</td>
                            <td className="py-3 px-3.5 font-mono text-zinc-600">{entry.saleDate || '—'}</td>
                            <td className="py-3 px-3.5 font-mono font-bold text-zinc-900">
                              {entry.ticketNo || <span className="text-zinc-300 font-normal">—</span>}
                            </td>
                            <td className="py-3 px-3.5 text-zinc-700">
                              <div className="font-mono font-semibold">{entry.newBatterySerial}</div>
                              {(entry.newBatteryModel || entry.replacementPrice > 0) && (
                                <div className="text-[10px] text-zinc-500">
                                  {entry.newBatteryModel}{entry.newBatteryModel && entry.replacementPrice > 0 ? ' • ' : ''}
                                  {entry.replacementPrice > 0 ? `₹${Number(entry.replacementPrice).toLocaleString('en-IN')}` : ''}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3.5 text-[11px]">
                              <div className="font-semibold text-zinc-800">{entry.customerName || 'Walk-in Customer'}</div>
                              <div className="text-[10px] text-zinc-500 font-mono">
                                {[entry.chalanNumber, entry.sheetId ? `Sheet: ${entry.sheetId}` : null].filter(Boolean).join(' • ') || '—'}
                              </div>
                            </td>
                            <td className="py-3 px-3.5">
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${STATUS_BADGE_STYLES[entry.claimStatus] || STATUS_BADGE_STYLES.PENDING}`}>
                                {entry.claimStatus === 'APPROVED' && <CheckCircle2 className="w-3 h-3" />}
                                {entry.claimStatus === 'REJECTED' && <XCircle className="w-3 h-3" />}
                                {entry.claimStatus === 'PENDING' && <Clock className="w-3 h-3" />}
                                <span>{entry.claimStatus}</span>
                              </span>
                            </td>
                            <td
                              className="py-3 px-3.5 text-right whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                              onDoubleClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openStatusEditModal(entry)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${STATUS_BADGE_STYLES[entry.claimStatus] || STATUS_BADGE_STYLES.PENDING}`}
                                  title="Change Claim Status (Pending / Approved / Rejected)"
                                >
                                  {entry.claimStatus === 'APPROVED'
                                    ? 'Approved ▾'
                                    : entry.claimStatus === 'REJECTED'
                                    ? 'Rejected ▾'
                                    : 'Pending ▾'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setClaimEntriesToDelete([entry])}
                                  className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                                  title="Delete / Remove from Claims"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SUB-TAB 2: SAVED DISPATCH SHEETS ARCHIVE */}
          {listTab === 'sheets' && (
            <div className="bg-white border border-zinc-200/80 rounded-2xl overflow-hidden shadow-2xs">
              <div className="px-4 py-2 bg-zinc-50/70 border-b border-zinc-200/70 flex items-center justify-between text-[11px] text-zinc-500 font-semibold">
                <span>Showing {filteredSavedSheets.length} previously created Exide dispatch sheets</span>
                <span className="text-[10px] text-zinc-400">Double-click any sheet to reopen or reprint</span>
              </div>
              <div className="overflow-auto max-h-[calc(100vh-240px)] print:overflow-visible print:max-h-none">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-zinc-50 border-b border-zinc-200/80 shadow-[0_1px_0_0_#e4e4e7] text-zinc-600 font-bold uppercase text-[11px] print:static print:shadow-none">
                    <tr>
                      <th className="py-3 px-4">Sheet ID</th>
                      <th className="py-3 px-4">Dispatch Date</th>
                      <th className="py-3 px-4">Vehicle &amp; Timings</th>
                      <th className="py-3 px-4">Driver</th>
                      <th className="py-3 px-4 text-center">Batteries</th>
                      <th className="py-3 px-4">Status Summary</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {loadingSheets && (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-zinc-400">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2" />
                          Loading saved claim sheets...
                        </td>
                      </tr>
                    )}

                    {!loadingSheets && filteredSavedSheets.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-14 text-center text-zinc-400 space-y-2">
                          <ShieldCheck className="w-8 h-8 text-zinc-300 mx-auto" />
                          <div>No saved Exide claim dispatch sheets yet.</div>
                        </td>
                      </tr>
                    )}

                    {!loadingSheets && filteredSavedSheets.map(sh => {
                      const sRows = sh.rows || [];
                      const pCnt = sRows.filter(r => !r.claimStatus || r.claimStatus === 'PENDING').length;
                      const aCnt = sRows.filter(r => r.claimStatus === 'APPROVED').length;
                      const rCnt = sRows.filter(r => r.claimStatus === 'REJECTED').length;

                      return (
                        <tr
                          key={sh.sheetId}
                          onClick={() => handleLoadSavedSheet(sh, true)}
                          onDoubleClick={() => handleLoadSavedSheet(sh, true)}
                          className="hover:bg-blue-50/40 cursor-pointer transition"
                          title="Click to open Exide SOP Claim Sheet"
                        >
                          <td className="py-3 px-4 font-mono font-extrabold text-zinc-900">{sh.sheetId}</td>
                          <td className="py-3 px-4 font-mono font-semibold text-zinc-700">{sh.sheetDate || '—'}</td>
                          <td className="py-3 px-4">
                            <div className="font-mono font-bold text-zinc-800">{sh.vehicleNumber || '—'}</div>
                            {(sh.visitTime || sh.outTime) && (
                              <div className="text-[10px] text-zinc-500 font-mono">
                                {sh.visitTime || '?'} → {sh.outTime || '?'}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-medium text-zinc-700">{sh.driverName || '—'}</td>
                          <td className="py-3 px-4 text-center font-mono font-black text-zinc-900">{sRows.length}</td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap items-center gap-1">
                              {pCnt > 0 && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                  {pCnt} Pending
                                </span>
                              )}
                              {aCnt > 0 && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                  {aCnt} Approved
                                </span>
                              )}
                              {rCnt > 0 && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-800 border border-red-200">
                                  {rCnt} Rejected
                                </span>
                              )}
                              {sRows.length === 0 && <span className="text-zinc-400 text-[11px]">Empty sheet</span>}
                            </div>
                          </td>
                          <td
                            className="py-3 px-4 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                            onDoubleClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleLoadSavedSheet(sh, true)}
                                className="px-2.5 py-1 bg-zinc-100 hover:bg-zinc-200 text-zinc-900 font-bold rounded-lg text-[11px] cursor-pointer"
                              >
                                Open
                              </button>
                              <button
                                type="button"
                                onClick={() => handlePrintSavedSopSheet(sh)}
                                className="p-1.5 text-zinc-700 hover:bg-zinc-100 rounded-lg cursor-pointer"
                                title="Print Exide SOP Dispatch Sheet"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setSheetToDelete(sh.sheetId)}
                                className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                                title="Delete Sheet"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Quick Claim Status Update Modal for Individual Battery */}
        {statusEditEntry && (
          <div {...backdropCloseProps(() => setStatusEditEntry(null))} className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-4 animate-pop print:hidden">
            <div className="bg-white rounded-3xl shadow-elevated border border-zinc-200/90 w-full max-w-md overflow-hidden p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-extrabold text-zinc-900">Change Claim Status</h3>
                  <p className="text-[11px] text-zinc-500 font-mono">
                    {statusEditEntry.batteryType} • {statusEditEntry.serialNumber || 'No Serial'}
                  </p>
                </div>
                <button onClick={() => setStatusEditEntry(null)} className="text-zinc-400 hover:text-zinc-700 p-1 rounded cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveEntryStatus} className="space-y-3 text-xs">
                <div>
                  <label className="font-bold text-zinc-700 block mb-1.5">Claim Decision</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'PENDING', label: 'Pending', active: 'bg-amber-500 text-white border-amber-500' },
                      { id: 'APPROVED', label: 'Approved', active: 'bg-emerald-600 text-white border-emerald-600' },
                      { id: 'REJECTED', label: 'Rejected', active: 'bg-red-600 text-white border-red-600' }
                    ].map(st => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setStatusDraft(st.id)}
                        className={`py-2 px-3 rounded-xl border font-bold cursor-pointer transition ${
                          statusDraft === st.id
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
                    <div className="bg-zinc-50 border border-zinc-200 rounded-xl px-2 py-1 focus-within:bg-white focus-within:border-zinc-900">
                      <ClaimBatteryModelInput
                        value={replModelDraft}
                        onChange={(val) => {
                          setReplModelDraft(val);
                          const matched = combinedBatteryModelOptions.find(o => {
                            const lbl = [o.name, o.capacityAh].filter(Boolean).join(' ').trim();
                            return lbl.toLowerCase() === String(val || '').trim().toLowerCase() || o.name.toLowerCase() === String(val || '').trim().toLowerCase();
                          });
                          if (matched && Number(matched.mrp || matched.paidAmount) > 0) {
                            setReplPriceDraft(String(matched.mrp || matched.paidAmount));
                          }
                        }}
                        options={combinedBatteryModelOptions}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="font-bold text-zinc-700 block mb-1">Replacement Price (₹)</label>
                    <input
                      type="number"
                      step="any"
                      value={replPriceDraft}
                      onChange={(e) => setReplPriceDraft(e.target.value)}
                      placeholder="e.g. 4500"
                      className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-1.5 font-mono font-bold focus:bg-white focus:border-zinc-900"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-zinc-700 block mb-1">Exide Ticket No.</label>
                    <input
                      type="text"
                      value={ticketDraft}
                      onChange={(e) => setTicketDraft(e.target.value)}
                      placeholder="e.g. EX-90421"
                      className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-1.5 font-mono font-bold uppercase focus:bg-white focus:border-zinc-900"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-zinc-700 block mb-1">New Battery Sr. No.</label>
                    <input
                      type="text"
                      value={replSerialDraft}
                      onChange={(e) => setReplSerialDraft(e.target.value)}
                      placeholder="Replacement serial"
                      className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-1.5 font-mono font-bold uppercase focus:bg-white focus:border-zinc-900"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100">
                  <button
                    type="button"
                    onClick={() => setStatusEditEntry(null)}
                    className="px-4 py-2 border border-zinc-200 rounded-xl font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingRowStatus}
                    className="px-5 py-2 bg-zinc-900 hover:bg-zinc-800 text-white font-bold rounded-xl cursor-pointer"
                  >
                    {savingRowStatus ? 'Saving...' : 'Save Status'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        <ConfirmModal
          isOpen={Boolean(sheetToDelete)}
          title="Delete Saved Claim Sheet"
          message={`Delete Exide Claim Sheet ${sheetToDelete}? Your claimed battery records stay safe in the register.`}
          confirmText="Delete Sheet"
          cancelText="Cancel"
          type="danger"
          onConfirm={handleConfirmDeleteSheet}
          onCancel={() => setSheetToDelete(null)}
        />

        <ConfirmModal
          isOpen={Boolean(claimEntriesToDelete && claimEntriesToDelete.length > 0)}
          title="Remove Claimed Battery"
          message={claimEntriesToDelete && claimEntriesToDelete.length > 1
            ? `Remove ${claimEntriesToDelete.length} selected batteries from Exide Claims and linked dispatch sheets?`
            : `Remove "${claimEntriesToDelete?.[0]?.batteryType || 'Battery'} (${claimEntriesToDelete?.[0]?.serialNumber || 'No Serial'})" from Exide Claims and linked dispatch sheets?`}
          confirmText={deletingClaims ? 'Removing...' : 'Remove from Claims'}
          cancelText="Cancel"
          type="danger"
          onConfirm={handleConfirmDeleteClaimedEntries}
          onCancel={() => setClaimEntriesToDelete(null)}
        />
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: FULL EXIDE SERVICE SOP CLAIM DISPATCH SHEET EDITOR
  // =========================================================================
  return (
    <div className="space-y-4">

      {/* Top Screen Controls Bar */}
      <div className="no-print bg-white border border-zinc-200/90 rounded-2xl p-4 shadow-2xs space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className="px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
              title="Back to Claimed Batteries List"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Claimed Batteries</span>
            </button>
            <div>
              <h3 className="text-sm font-black text-zinc-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-red-600" />
                <span>Exide Service SOP Claim Dispatch Sheet</span>
                {sheetId ? (
                  <span className="font-mono text-[10px] bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 rounded-full">
                    {sheetId}
                  </span>
                ) : (
                  <span className="font-mono text-[10px] bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full">
                    NEW SHEET
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-zinc-500">
                Prefill selected/claimed batteries, enter Exide Ticket No., track Approved / Rejected / Pending &amp; print dispatch sheet
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={handleLoadClaimedFromRegister}
              className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 font-bold rounded-xl cursor-pointer flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5 text-amber-700" />
              <span>Pull All Claimed ({claimedSales.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setRows(prev => [...prev, emptySheetRow()])}
              className="px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 font-bold rounded-xl cursor-pointer flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Row
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveSheet}
              className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl cursor-pointer flex items-center gap-1.5 shadow-2xs"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save & Sync Status'}</span>
            </button>
            <button
              type="button"
              onClick={() => exportAsPdf(`Exide_Claim_Sheet_${(sheetDate || getTodayDmy()).replace(/\//g, '-')}.pdf`)}
              className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl cursor-pointer flex items-center gap-1"
            >
              <FileText className="w-3.5 h-3.5" /> Save PDF
            </button>
            <button
              type="button"
              onClick={() => previewOrPrint(`Exide_Claim_Sheet_${sheetDate || getTodayDmy()}`)}
              className="px-3.5 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white font-bold rounded-xl cursor-pointer flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" /> Print {editorRowStatusFilter === 'ALL' ? 'Sheet' : editorRowStatusFilter}
            </button>
          </div>
        </div>

        {saveBanner && (
          <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 text-xs font-bold flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600" />
            <span>{saveBanner}</span>
          </div>
        )}

        {/* Quick Picker from Battery Register + Sheet Row Status Filter */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs pt-2 border-t border-zinc-100">
          <div className="space-y-1 relative">
            <label className="font-bold text-zinc-700 block">Add Any Battery From Register (Search Name, Model, Serial #):</label>
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={saleSearch}
                onChange={(e) => setSaleSearch(e.target.value)}
                placeholder="Type serial #, model, customer name to insert..."
                className="w-full pl-8 pr-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl font-semibold text-zinc-900 focus:bg-white focus:border-zinc-900 focus:outline-none"
              />
            </div>
            {saleSearch.trim().length > 0 && (
              <div className="absolute left-0 right-0 mt-1 bg-white border border-zinc-200 rounded-xl shadow-xl z-30 max-h-52 overflow-y-auto divide-y divide-zinc-100">
                {matchingRegisterBatteries.length === 0 ? (
                  <div className="p-3 text-zinc-400">No battery matched &quot;{saleSearch}&quot;.</div>
                ) : (
                  matchingRegisterBatteries.map((s, idx) => (
                    <button
                      key={s.unitId || `${s.saleId}_${idx}`}
                      type="button"
                      onClick={() => handleAddSaleToSheet(s)}
                      className="w-full text-left px-3 py-2 hover:bg-amber-50 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-zinc-900 mr-2">{s.serialNumber}</span>
                        <span className="font-semibold text-zinc-700 mr-2">{s.batteryModel}</span>
                        <span className="text-zinc-500">({s.customerName || 'Walk-in'} • {s.saleDate})</span>
                      </div>
                      <span className="text-[10px] font-bold bg-zinc-100 px-2 py-0.5 rounded shrink-0">
                        {s.replacementBatterySerial ? `Repl: ${s.replacementBatterySerial}` : 'No Repl.'}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label className="font-bold text-zinc-700 block">
              Filter / Print Sheet Rows by Status:
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'ALL', label: `All (${rows.length})`, active: 'bg-zinc-900 text-white border-zinc-900' },
                { id: 'PENDING', label: `Pending (${rows.filter(r => !r.claimStatus || r.claimStatus === 'PENDING').length})`, active: 'bg-amber-600 text-white border-amber-600' },
                { id: 'APPROVED', label: `Approved (${rows.filter(r => r.claimStatus === 'APPROVED').length})`, active: 'bg-emerald-700 text-white border-emerald-700' },
                { id: 'REJECTED', label: `Rejected (${rows.filter(r => r.claimStatus === 'REJECTED').length})`, active: 'bg-red-600 text-white border-red-600' }
              ].map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setEditorRowStatusFilter(f.id)}
                  className={`px-3 py-1.5 rounded-xl font-bold border transition cursor-pointer ${
                    editorRowStatusFilter === f.id
                      ? f.active
                      : 'bg-zinc-50 hover:bg-zinc-100 text-zinc-700 border-zinc-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
              {sheetId && (
                <button
                  type="button"
                  onClick={() => setSheetToDelete(sheetId)}
                  className="ml-auto px-2.5 py-1.5 text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl font-bold flex items-center gap-1 cursor-pointer"
                  title="Delete Saved Sheet"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Sheet</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* PRINTABLE & EDITABLE EXIDE CLAIM SHEET DOCUMENT */}
      <div className="bg-white border-2 border-zinc-900 p-5 sm:p-7 shadow-xs printable-slip text-xs text-zinc-950 max-w-5xl mx-auto">

        <div className="border-2 border-zinc-900">
          {/* Header Banner */}
          <div className="border-b border-zinc-900 px-4 py-3 text-center space-y-1.5">
            <ExideBrandHeaderGraphic />
            <p className="text-[11px] font-bold text-zinc-900 leading-snug max-w-2xl mx-auto">
              Pls find the list of claims batteries to be submitted as per new service SOP. I hereby acknowledge the new service process &amp; confirm to provide correct batterys details
            </p>
            {editorRowStatusFilter !== 'ALL' && (
              <div className="inline-block px-3.5 py-0.5 bg-zinc-100 text-zinc-950 border-2 border-zinc-900 print:bg-white print:text-black text-[10px] font-black uppercase tracking-wider rounded-full">
                Filtered: {editorRowStatusFilter} Claims Only
              </div>
            )}
          </div>

          {/* Metadata Header Rows */}
          <table className="w-full border-collapse text-xs">
            <tbody>
              <tr className="border-b border-zinc-900">
                <td className="border-r border-zinc-900 px-2.5 py-1 font-bold w-44">Dealer Code -</td>
                <td className="border-r border-zinc-900 px-2 py-0.5 w-64">
                  <input
                    type="text"
                    value={dealerCode}
                    onChange={(e) => setDealerCode(e.target.value)}
                    className="w-full font-mono font-bold text-zinc-950 bg-transparent focus:bg-blue-50/40 px-1 py-0.5 focus:outline-none text-center"
                  />
                </td>
                <td className="border-r border-zinc-900 px-2 py-0.5"></td>
                <td className="px-2 py-0.5"></td>
              </tr>
              <tr className="border-b border-zinc-900">
                <td className="border-r border-zinc-900 px-2.5 py-1 font-bold">Dealer Name -</td>
                <td className="border-r border-zinc-900 px-2 py-0.5">
                  <input
                    type="text"
                    value={dealerName}
                    onChange={(e) => setDealerName(e.target.value)}
                    className="w-full font-bold uppercase text-zinc-950 bg-transparent focus:bg-blue-50/40 px-1 py-0.5 focus:outline-none text-center"
                  />
                </td>
                <td className="border-r border-zinc-900 px-2 py-0.5"></td>
                <td className="px-2 py-0.5"></td>
              </tr>
              <tr className="border-b border-zinc-900">
                <td className="border-r border-zinc-900 px-2.5 py-1 font-bold">Vehicle Number</td>
                <td className="border-r border-zinc-900 px-2 py-0.5">
                  <input
                    type="text"
                    placeholder="Enter vehicle no."
                    value={vehicleNumber}
                    onChange={(e) => setVehicleNumber(e.target.value)}
                    className="w-full font-mono font-bold uppercase text-zinc-950 bg-transparent focus:bg-blue-50/40 px-1 py-0.5 focus:outline-none text-center print:placeholder-transparent"
                  />
                </td>
                <td className="border-r border-zinc-900 px-2 py-0.5"></td>
                <td className="px-2 py-0.5"></td>
              </tr>
              <tr className="border-b border-zinc-900">
                <td className="border-r border-zinc-900 px-2.5 py-1 font-bold">Vehicle visit Time</td>
                <td className="border-r border-zinc-900 px-2 py-0.5">
                  <input
                    type="text"
                    placeholder="e.g. 11:30 AM"
                    value={visitTime}
                    onChange={(e) => setVisitTime(prev => formatTypedTime(e.target.value, prev))}
                    className="w-full font-mono font-semibold text-zinc-950 bg-transparent focus:bg-blue-50/40 px-1 py-0.5 focus:outline-none text-center print:placeholder-transparent"
                  />
                </td>
                <td className="border-r border-zinc-900 px-2.5 py-1 font-bold text-right">Out Time -</td>
                <td className="px-2 py-0.5">
                  <input
                    type="text"
                    placeholder="e.g. 12:00 PM"
                    value={outTime}
                    onChange={(e) => setOutTime(prev => formatTypedTime(e.target.value, prev))}
                    className="w-full font-mono font-semibold text-zinc-950 bg-transparent focus:bg-blue-50/40 px-1 py-0.5 focus:outline-none text-center print:placeholder-transparent"
                  />
                </td>
              </tr>
            </tbody>
          </table>

          {/* Main Claim Batteries Table */}
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-900 bg-zinc-50 text-center font-extrabold text-zinc-950">
                <th className="border-r border-zinc-900 px-2 py-1.5 w-36">Tickets No</th>
                <th className="border-r border-zinc-900 px-2 py-1.5">Battery Type</th>
                <th className="border-r border-zinc-900 px-2 py-1.5 w-44">Battery Serial Number</th>
                <th className="border-r border-zinc-900 px-2 py-1.5 w-28">Date of Sale</th>
                <th className="border-r border-zinc-900 px-2 py-1.5 w-44">New Battery Sr. No.</th>
                <th className="px-2 py-1.5 w-36 print:hidden">Claim Status &amp; Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredEditorRowsWithIdx.length === 0 && (
                <tr className="print:hidden">
                  <td colSpan={6} className="py-8 text-center text-zinc-400 border-b border-zinc-900">
                    {rows.length === 0 ? (
                      <>
                        No batteries added yet. Click <strong>&quot;Pull All Claimed&quot;</strong> or <strong>&quot;Add Row&quot;</strong> above.
                      </>
                    ) : (
                      <>No rows match the <strong>{editorRowStatusFilter}</strong> status filter.</>
                    )}
                  </td>
                </tr>
              )}
              {filteredEditorRowsWithIdx.map((r) => {
                const idx = r.origIdx;
                return (
                  <tr key={r.rowId || idx} className="border-b border-zinc-900 hover:bg-blue-50/20">
                    <td className="border-r border-zinc-900 px-1.5 py-1">
                      <input
                        type="text"
                        placeholder="Ticket #"
                        value={r.ticketNo}
                        onChange={(e) => handleRowChange(idx, 'ticketNo', e.target.value)}
                        className="w-full font-mono font-bold uppercase text-center bg-transparent focus:bg-blue-50/50 px-1 py-0.5 focus:outline-none print:placeholder-transparent"
                      />
                    </td>
                    <td className="border-r border-zinc-900 px-1.5 py-1">
                      <ClaimBatteryModelInput
                        value={r.batteryType}
                        onChange={(val) => handleRowChange(idx, 'batteryType', val)}
                        options={combinedBatteryModelOptions}
                      />
                    </td>
                    <td className="border-r border-zinc-900 px-1.5 py-1">
                      <input
                        type="text"
                        placeholder="Serial No."
                        value={r.serialNumber}
                        onChange={(e) => handleRowChange(idx, 'serialNumber', e.target.value)}
                        className="w-full font-mono font-bold uppercase text-center bg-transparent focus:bg-blue-50/50 px-1 py-0.5 focus:outline-none print:placeholder-transparent"
                      />
                    </td>
                    <td className="border-r border-zinc-900 px-1.5 py-1">
                      <input
                        type="text"
                        placeholder="DD/MM/YYYY"
                        value={r.saleDate}
                        onChange={(e) => handleRowChange(idx, 'saleDate', formatTypedDate(e.target.value, r.saleDate))}
                        className="w-full font-mono text-center bg-transparent focus:bg-blue-50/50 px-1 py-0.5 focus:outline-none print:placeholder-transparent"
                      />
                    </td>
                    <td className="border-r border-zinc-900 px-1.5 py-1">
                      <input
                        type="text"
                        placeholder={NO_REPL_PREFILL}
                        value={r.newBatterySerial}
                        onChange={(e) => handleRowChange(idx, 'newBatterySerial', e.target.value)}
                        className="w-full font-mono font-semibold uppercase text-center bg-transparent focus:bg-blue-50/50 px-1 py-0.5 focus:outline-none print:placeholder-transparent"
                      />
                    </td>
                    <td className="px-1.5 py-1 print:hidden">
                      <div className="flex items-center gap-1">
                        <select
                          value={r.claimStatus || 'PENDING'}
                          onChange={(e) => handleStatusChangeSync(idx, e.target.value)}
                          className={`flex-1 px-1.5 py-0.5 rounded font-bold text-[10px] border cursor-pointer ${
                            r.claimStatus === 'APPROVED'
                              ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                              : r.claimStatus === 'REJECTED'
                              ? 'bg-red-50 border-red-400 text-red-900'
                              : 'bg-amber-50 border-amber-400 text-amber-900'
                          }`}
                        >
                          <option value="PENDING">PENDING</option>
                          <option value="APPROVED">APPROVED</option>
                          <option value="REJECTED">REJECTED</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => setRows(prev => prev.filter((_, i) => i !== idx))}
                          className="p-1 text-zinc-400 hover:text-red-600 cursor-pointer"
                          title="Remove row"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {Array.from({ length: printBlankFillerCount }).map((_, bi) => (
                <tr key={`blank_${bi}`} className="hidden print:table-row border-b border-zinc-900 h-6">
                  <td className="border-r border-zinc-900">&nbsp;</td>
                  <td className="border-r border-zinc-900">&nbsp;</td>
                  <td className="border-r border-zinc-900">&nbsp;</td>
                  <td className="border-r border-zinc-900">&nbsp;</td>
                  <td>&nbsp;</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer Declaration & Driver / Date / Signature Block */}
        <div className="pt-5 space-y-4">
          <div className="font-bold text-xs flex flex-wrap items-center gap-1.5">
            <span>ConfirmThat I have provided Total No</span>
            <input
              type="text"
              value={effectiveTotalCount}
              onChange={(e) => setTotalCountOverride(e.target.value)}
              className="w-16 text-center font-mono font-black border-b-2 border-zinc-900 bg-transparent focus:bg-blue-50/40 focus:outline-none"
            />
            <span>batteries to service centre</span>
          </div>

          <table className="w-full max-w-md border-2 border-zinc-900 border-collapse text-xs">
            <tbody>
              <tr className="border-b border-zinc-900">
                <td className="border-r border-zinc-900 px-3 py-1.5 font-bold w-36">Driver Name</td>
                <td className="px-2 py-0.5">
                  <input
                    type="text"
                    placeholder="Driver name"
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    className="w-full bg-transparent focus:bg-blue-50/40 px-1 py-0.5 font-semibold focus:outline-none print:placeholder-transparent"
                  />
                </td>
              </tr>
              <tr className="border-b border-zinc-900">
                <td className="border-r border-zinc-900 px-3 py-1.5 font-bold">Date</td>
                <td className="px-2 py-0.5">
                  <input
                    type="text"
                    value={sheetDate}
                    onChange={(e) => setSheetDate(prev => formatTypedDate(e.target.value, prev))}
                    className="w-full bg-transparent focus:bg-blue-50/40 px-1 py-0.5 font-mono font-bold focus:outline-none"
                  />
                </td>
              </tr>
              <tr>
                <td className="border-r border-zinc-900 px-3 py-2 font-bold">Signature</td>
                <td className="px-3 py-2">&nbsp;</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(sheetToDelete)}
        title="Delete Saved Claim Sheet"
        message={`Delete Exide Claim Sheet ${sheetToDelete}? Your claimed battery records stay safe in the register.`}
        confirmText="Delete Sheet"
        cancelText="Cancel"
        type="danger"
        onConfirm={handleConfirmDeleteSheet}
        onCancel={() => setSheetToDelete(null)}
      />
    </div>
  );
}
