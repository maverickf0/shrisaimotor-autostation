import React, { useMemo, useState } from 'react';
import {
  IndianRupee, Calendar, CheckCircle2, Clock, Search, Plus, X,
  ArrowDownLeft, ArrowUpRight, Trash2, ExternalLink, MessageSquare,
  Layers, ListFilter, Wallet, AlertCircle, Check
} from 'lucide-react';
import {
  toLocalIsoDate,
  shiftIsoDate,
  formatIsoToLabel,
  formatIsoShortDmy,
  normalizeLedgerEntries,
  computeLedgerSummary
} from '../utils/salesLedger';
import {
  verifySaleEntryApi,
  addDailyCashEntryApi,
  deleteDailyCashEntryApi
} from '../api';
import { formatExactCurrency } from '../utils/pricing';
import { backdropCloseProps } from '../utils/modalHelper';

const TYPE_META = {
  BILL: { label: 'Bill', badge: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
  ESTIMATE: { label: 'Estimate', badge: 'bg-blue-50 text-blue-900 border-blue-200' },
  CHALAN: { label: 'Chalan', badge: 'bg-purple-50 text-purple-900 border-purple-200' },
  QUOTATION: { label: 'Quote', badge: 'bg-zinc-100 text-zinc-700 border-zinc-300' }
};

export default function DailySalesView({
  invoices = [],
  batterySales = [],
  quotations = [],
  cashEntries = [],
  includeTypes,
  onChangeIncludeTypes,
  onRefreshData,
  onOpenInvoice,
  onOpenBatteryTracker,
  onOpenQuotations
}) {
  const todayIso = toLocalIsoDate();
  const yesterdayIso = shiftIsoDate(todayIso, -1);

  const [rangePreset, setRangePreset] = useState('TODAY'); // 'TODAY' | 'YESTERDAY' | '7DAYS' | 'CUSTOM'
  const [fromIso, setFromIso] = useState(todayIso);
  const [toIso, setToIso] = useState(todayIso);
  const [viewMode, setViewMode] = useState('COMBINED'); // 'COMBINED' | 'BY_DAY'
  const [paymentFilter, setPaymentFilter] = useState('ALL');
  const [verificationFilter, setVerificationFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [busyUid, setBusyUid] = useState('');
  const [bulkVerifying, setBulkVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Inline verification note editor
  const [noteTarget, setNoteTarget] = useState(null); // entry
  const [noteDraft, setNoteDraft] = useState('');
  const [modeDraft, setModeDraft] = useState('CASH');
  const [statusDraft, setStatusDraft] = useState('PAID');
  const [savingNote, setSavingNote] = useState(false);

  // Manual Debit / Credit Cash Ledger modal
  const [showCashModal, setShowCashModal] = useState(false);
  const [cashDir, setCashDir] = useState('DEBIT');
  const [cashDate, setCashDate] = useState(todayIso);
  const [cashAmount, setCashAmount] = useState('');
  const [cashMode, setCashMode] = useState('CASH');
  const [cashNote, setCashNote] = useState('');
  const [savingCash, setSavingCash] = useState(false);

  const applyPreset = (preset) => {
    setRangePreset(preset);
    if (preset === 'TODAY') {
      setFromIso(todayIso);
      setToIso(todayIso);
      setViewMode('COMBINED');
    } else if (preset === 'YESTERDAY') {
      setFromIso(yesterdayIso);
      setToIso(yesterdayIso);
      setViewMode('COMBINED');
    } else if (preset === '7DAYS') {
      setFromIso(shiftIsoDate(todayIso, -6));
      setToIso(todayIso);
      setViewMode('BY_DAY');
    }
  };

  const allEntries = useMemo(
    () => normalizeLedgerEntries({ invoices, batterySales, quotations }),
    [invoices, batterySales, quotations]
  );

  const summary = useMemo(
    () => computeLedgerSummary(allEntries, {
      includeTypes,
      fromIso,
      toIso,
      paymentFilter,
      verificationFilter,
      search,
      cashEntries
    }),
    [allEntries, includeTypes, fromIso, toIso, paymentFilter, verificationFilter, search, cashEntries]
  );

  const isMultiDay = summary.fromIso !== summary.toIso;
  const rangeLabel = isMultiDay
    ? `${formatIsoShortDmy(summary.fromIso)} → ${formatIsoShortDmy(summary.toIso)}`
    : formatIsoToLabel(summary.fromIso);

  const toggleType = (key) => {
    const next = { ...includeTypes, [key]: !includeTypes[key] };
    // Never allow zero types selected
    if (!Object.values(next).some(Boolean)) return;
    onChangeIncludeTypes(next);
  };

  const handleToggleVerify = async (entry) => {
    if (busyUid) return;
    setErrorMsg('');
    setBusyUid(entry.uid);
    try {
      await verifySaleEntryApi({
        kind: entry.kind,
        id: entry.id,
        verified: !entry.isVerified
      });
      if (onRefreshData) await onRefreshData();
    } catch (err) {
      setErrorMsg(err.message || 'Could not update review status.');
    } finally {
      setBusyUid('');
    }
  };

  const handleOpenNoteModal = (entry) => {
    setNoteTarget(entry);
    setNoteDraft(entry.verifiedNote || '');
    setModeDraft(['CASH', 'UPI', 'CARD', 'CREDIT', 'BANK'].includes(entry.paymentMode) ? entry.paymentMode : 'CASH');
    setStatusDraft(['PAID', 'CREDIT', 'PENDING', 'ESTIMATE'].includes(entry.paymentStatus) ? entry.paymentStatus : 'PAID');
  };

  const handleSaveNote = async (e) => {
    e.preventDefault();
    if (!noteTarget) return;
    setSavingNote(true);
    setErrorMsg('');
    try {
      const payload = {
        kind: noteTarget.kind,
        id: noteTarget.id,
        verified: true,
        note: noteDraft.trim()
      };
      if (noteTarget.kind !== 'QUOTATION') {
        payload.paymentMode = modeDraft;
        payload.paymentStatus = modeDraft === 'CREDIT' ? 'CREDIT' : statusDraft;
      }
      await verifySaleEntryApi(payload);
      setNoteTarget(null);
      if (onRefreshData) await onRefreshData();
    } catch (err) {
      setErrorMsg(err.message || 'Could not save review note.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleMarkFilteredVerified = async () => {
    const targets = summary.filteredEntries.filter(e => !e.isVerified && !e.excludedAsDuplicate);
    if (targets.length === 0) return;
    setBulkVerifying(true);
    setErrorMsg('');
    try {
      for (const entry of targets) {
        await verifySaleEntryApi({ kind: entry.kind, id: entry.id, verified: true });
      }
      if (onRefreshData) await onRefreshData();
    } catch (err) {
      setErrorMsg(err.message || 'Could not mark all entries verified.');
    } finally {
      setBulkVerifying(false);
    }
  };

  const handleAddCashEntry = async (e) => {
    e.preventDefault();
    const amt = Number(cashAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setErrorMsg('Please enter a valid positive amount.');
      return;
    }
    setSavingCash(true);
    setErrorMsg('');
    try {
      await addDailyCashEntryApi({
        date: cashDate,
        direction: cashDir,
        amount: amt,
        paymentMode: cashMode,
        note: cashNote.trim()
      });
      setCashAmount('');
      setCashNote('');
      setShowCashModal(false);
      if (onRefreshData) await onRefreshData();
    } catch (err) {
      setErrorMsg(err.message || 'Could not record debit/credit entry.');
    } finally {
      setSavingCash(false);
    }
  };

  const handleDeleteCashEntry = async (id) => {
    if (!window.confirm('Delete this debit/credit entry?')) return;
    setErrorMsg('');
    try {
      await deleteDailyCashEntryApi(id);
      if (onRefreshData) await onRefreshData();
    } catch (err) {
      setErrorMsg(err.message || 'Could not delete entry.');
    }
  };

  const handleOpenEntry = (entry) => {
    if (entry.kind === 'BILL' || entry.kind === 'ESTIMATE') {
      if (onOpenInvoice) onOpenInvoice(entry.raw);
    } else if (entry.kind === 'CHALAN') {
      if (onOpenBatteryTracker) onOpenBatteryTracker();
    } else if (entry.kind === 'QUOTATION') {
      if (onOpenQuotations) onOpenQuotations();
    }
  };

  const unverifiedFilteredCount = summary.filteredEntries.filter(e => !e.isVerified && !e.excludedAsDuplicate).length;

  const renderEntryRow = (entry) => {
    const meta = TYPE_META[entry.kind] || TYPE_META.BILL;
    const isBusy = busyUid === entry.uid;
    return (
      <tr
        key={entry.uid}
        className={`hover:bg-zinc-50/90 transition-colors ${entry.excludedAsDuplicate ? 'opacity-55 bg-zinc-50/40' : ''}`}
      >
        <td className="py-2.5 px-3 whitespace-nowrap">
          {entry.excludedAsDuplicate ? (
            <span className="text-[11px] font-semibold text-zinc-500">Skipped (Converted)</span>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleToggleVerify(entry)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
                  entry.isVerified
                    ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                }`}
                title={entry.isVerified ? 'Marked reviewed — click to undo' : 'Click to mark payment reviewed'}
              >
                {entry.isVerified ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                <span>{entry.isVerified ? 'Verified' : 'Unverified'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenNoteModal(entry)}
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100 cursor-pointer"
                title={entry.verifiedNote ? `Edit note: ${entry.verifiedNote}` : 'Add review note / adjust payment mode'}
              >
                <MessageSquare className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </td>

        <td className="py-2.5 px-3 whitespace-nowrap">
          <div className="font-mono text-xs font-semibold text-zinc-800">{entry.displayDate}</div>
          {entry.timeLabel && <div className="text-[11px] text-zinc-400">{entry.timeLabel}</div>}
        </td>

        <td className="py-2.5 px-3 whitespace-nowrap">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleOpenEntry(entry)}
              className="font-mono text-xs font-bold text-blue-700 hover:underline cursor-pointer"
            >
              {entry.docNumber}
            </button>
            <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold uppercase ${meta.badge}`}>
              {meta.label}
            </span>
          </div>
          {entry.convertedToBill && (
            <div className="text-[11px] text-zinc-500 font-mono">→ {entry.convertedToBill}</div>
          )}
        </td>

        <td className="py-2.5 px-3 max-w-[220px]">
          <div className="text-xs font-semibold text-zinc-900 truncate">{entry.customerName}</div>
          <div className="text-[11px] text-zinc-500 truncate">
            {[entry.customerPhone, entry.vehicleNumber].filter(Boolean).join(' • ') || '—'}
          </div>
          {entry.verifiedNote && (
            <div className="text-[11px] text-emerald-800 bg-emerald-50/80 border border-emerald-200/80 rounded px-1.5 py-0.5 mt-0.5 truncate" title={entry.verifiedNote}>
              Note: {entry.verifiedNote}
            </div>
          )}
        </td>

        <td className="py-2.5 px-3 whitespace-nowrap">
          {entry.isCredit ? (
            <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-[11px] font-bold">
              CREDIT / PENDING
            </span>
          ) : entry.kind === 'QUOTATION' ? (
            <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-zinc-100 text-zinc-600 border border-zinc-200 text-[11px] font-semibold">
              Quote Only
            </span>
          ) : (
            <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-zinc-100 text-zinc-800 border border-zinc-200 text-[11px] font-bold">
              {entry.paymentMode}
            </span>
          )}
        </td>

        <td className="py-2.5 px-3 text-right whitespace-nowrap font-mono text-sm font-black text-zinc-900">
          ₹{formatExactCurrency(entry.amount)}
        </td>

        <td className="py-2.5 px-3 text-center whitespace-nowrap">
          <button
            type="button"
            onClick={() => handleOpenEntry(entry)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-zinc-100 border border-zinc-200 text-[11px] font-semibold text-zinc-700 cursor-pointer"
          >
            <ExternalLink className="w-3 h-3" />
            <span>Open</span>
          </button>
        </td>
      </tr>
    );
  };

  return (
    <div className="flex-1 flex flex-col gap-3 min-h-0 print:block print:space-y-4">
      {/* Top Controls Card (fixed above table scroll — never hides table header!) */}
      <div className="shrink-0 bg-white border border-zinc-200 rounded-2xl p-4 shadow-sm space-y-3 print:static print:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
              <IndianRupee className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-zinc-900">Daily Sales & Cash Review</h2>
              <p className="text-xs text-zinc-500">
                {rangeLabel} • Verify worker collections, credit (udhar) & cash paid out
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Quick Date Presets */}
            <div className="bg-zinc-100 border border-zinc-200 p-0.5 rounded-xl inline-flex items-center gap-0.5 text-xs">
              {[
                { id: 'TODAY', label: 'Today' },
                { id: 'YESTERDAY', label: 'Yesterday' },
                { id: '7DAYS', label: 'Last 7 Days' },
                { id: 'CUSTOM', label: 'Custom Range' }
              ].map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`px-2.5 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                    rangePreset === p.id ? 'bg-zinc-900 text-white shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setCashDate(summary.fromIso);
                setShowCashModal(true);
              }}
              className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Debit / Credit</span>
            </button>
          </div>
        </div>

        {/* Custom Date Range Pickers */}
        {rangePreset === 'CUSTOM' && (
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-zinc-100 text-xs">
            <Calendar className="w-4 h-4 text-zinc-500" />
            <label className="flex items-center gap-1.5 font-semibold text-zinc-700">
              <span>From:</span>
              <input
                type="date"
                value={fromIso}
                onChange={(e) => e.target.value && setFromIso(e.target.value)}
                className="bg-zinc-50 border border-zinc-300 rounded-lg px-2.5 py-1 font-mono font-semibold text-zinc-900"
              />
            </label>
            <label className="flex items-center gap-1.5 font-semibold text-zinc-700">
              <span>To:</span>
              <input
                type="date"
                value={toIso}
                onChange={(e) => e.target.value && setToIso(e.target.value)}
                className="bg-zinc-50 border border-zinc-300 rounded-lg px-2.5 py-1 font-mono font-semibold text-zinc-900"
              />
            </label>
          </div>
        )}

        {/* Compact "Include in Total" Toggles */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-100 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider mr-1">Include in total:</span>
            {[
              { key: 'BILL', label: 'Bills' },
              { key: 'ESTIMATE', label: 'Estimates' },
              { key: 'CHALAN', label: 'Battery Chalans' },
              { key: 'QUOTATION', label: 'Quotations' }
            ].map(item => {
              const active = Boolean(includeTypes[item.key]);
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => toggleType(item.key)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                    active
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : 'bg-white border-zinc-200 text-zinc-500 hover:bg-zinc-50'
                  }`}
                >
                  {active && <Check className="w-3 h-3" />}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {summary.skippedConvertedCount > 0 && (
            <span className="text-[11px] text-zinc-500">
              Auto-skipped {summary.skippedConvertedCount} converted Estimate/Chalan{summary.skippedConvertedCount === 1 ? '' : 's'} (no double counting)
            </span>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="shrink-0 bg-red-50 border border-red-200 rounded-2xl px-4 py-2.5 text-xs font-bold text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 4 Crisp Summary KPI Cards */}
      <div className="shrink-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">Total Sale</div>
          <div className="mt-1 text-2xl font-black font-mono text-zinc-900">₹{formatExactCurrency(summary.totalSale)}</div>
          <div className="mt-1 text-xs text-zinc-500">{summary.totalCount} document{summary.totalCount === 1 ? '' : 's'} in range</div>
        </div>

        <div className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Collected (Paid)</div>
          <div className="mt-1 text-2xl font-black font-mono text-emerald-800">₹{formatExactCurrency(summary.paidTotal)}</div>
          <div className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] font-mono text-zinc-600">
            <span>Cash ₹{formatExactCurrency(summary.cashTotal)}</span>
            <span>UPI ₹{formatExactCurrency(summary.upiTotal)}</span>
            {summary.cardTotal > 0 && <span>Card ₹{formatExactCurrency(summary.cardTotal)}</span>}
          </div>
        </div>

        <div className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1">
            <Wallet className="w-3.5 h-3.5" />
            <span>Credit / Debit / Drawer</span>
          </div>
          <div className="mt-1 text-xl font-black font-mono text-zinc-900">₹{formatExactCurrency(summary.netCashInDrawer)}</div>
          <div className="mt-1 text-[11px] space-y-0.5">
            <div className="text-rose-700 font-semibold font-mono">
              Credit Due: ₹{formatExactCurrency(summary.creditPendingTotal)} ({summary.creditCount})
            </div>
            {(summary.manualCreditTotal > 0 || summary.manualDebitTotal > 0) && (
              <div className="text-zinc-600 font-mono">
                +Cr ₹{formatExactCurrency(summary.manualCreditTotal)} / −Dr ₹{formatExactCurrency(summary.manualDebitTotal)}
              </div>
            )}
          </div>
        </div>

        <div className={`border rounded-2xl p-4 shadow-xs ${
          summary.unverifiedCount > 0 ? 'bg-amber-50/70 border-amber-300' : 'bg-emerald-50/70 border-emerald-200'
        }`}>
          <div className={`text-[11px] font-bold uppercase tracking-wider ${
            summary.unverifiedCount > 0 ? 'text-amber-800' : 'text-emerald-800'
          }`}>
            Payment Review
          </div>
          <div className={`mt-1 text-2xl font-black font-mono ${
            summary.unverifiedCount > 0 ? 'text-amber-950' : 'text-emerald-900'
          }`}>
            {summary.unverifiedCount > 0 ? `${summary.unverifiedCount} Pending` : 'All Verified'}
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 text-xs">
            <span className={`font-mono font-semibold ${summary.unverifiedCount > 0 ? 'text-amber-900' : 'text-emerald-800'}`}>
              {summary.unverifiedCount > 0 ? `₹${formatExactCurrency(summary.unverifiedTotal)} unreviewed` : `${summary.verifiedCount} reviewed`}
            </span>
            {summary.unverifiedCount > 0 && (
              <button
                type="button"
                onClick={() => setVerificationFilter(verificationFilter === 'UNVERIFIED' ? 'ALL' : 'UNVERIFIED')}
                className="text-[11px] font-bold text-amber-950 underline cursor-pointer"
              >
                {verificationFilter === 'UNVERIFIED' ? 'Show All' : 'Review'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Filters & View Mode Bar */}
      <div className="shrink-0 bg-white border border-zinc-200 rounded-2xl p-3 shadow-xs flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <ListFilter className="w-3.5 h-3.5 text-zinc-400 mr-0.5" />
          {[
            { id: 'ALL', label: 'All' },
            { id: 'PAID', label: 'Paid' },
            { id: 'CREDIT', label: 'Credit' },
            { id: 'CASH', label: 'Cash' },
            { id: 'UPI', label: 'UPI' },
            { id: 'CARD', label: 'Card' }
          ].map(f => (
            <button
              key={f.id}
              type="button"
              onClick={() => setPaymentFilter(f.id)}
              className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer transition ${
                paymentFilter === f.id ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
              }`}
            >
              {f.label}
            </button>
          ))}

          <span className="h-4 w-px bg-zinc-200 mx-1" />

          {[
            { id: 'ALL', label: 'All Status' },
            { id: 'UNVERIFIED', label: 'Unverified' },
            { id: 'VERIFIED', label: 'Verified' }
          ].map(v => (
            <button
              key={v.id}
              type="button"
              onClick={() => setVerificationFilter(v.id)}
              className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer transition ${
                verificationFilter === v.id
                  ? (v.id === 'UNVERIFIED' ? 'bg-amber-600 text-white' : 'bg-emerald-700 text-white')
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 ml-auto">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2" />
            <input
              type="text"
              placeholder="Search bill, customer..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 pr-7 py-1.5 bg-zinc-50 border border-zinc-200 rounded-lg text-xs font-medium text-zinc-900 w-48 focus:outline-none focus:border-blue-600"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1.5 text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {isMultiDay && (
            <div className="bg-zinc-100 border border-zinc-200 p-0.5 rounded-lg inline-flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => setViewMode('COMBINED')}
                className={`px-2 py-1 rounded-md font-bold cursor-pointer ${viewMode === 'COMBINED' ? 'bg-white text-zinc-900 shadow-2xs' : 'text-zinc-500'}`}
              >
                Combined
              </button>
              <button
                type="button"
                onClick={() => setViewMode('BY_DAY')}
                className={`px-2 py-1 rounded-md font-bold cursor-pointer flex items-center gap-1 ${viewMode === 'BY_DAY' ? 'bg-white text-zinc-900 shadow-2xs' : 'text-zinc-500'}`}
              >
                <Layers className="w-3 h-3" /> Day-by-Day
              </button>
            </div>
          )}

          {unverifiedFilteredCount > 0 && (
            <button
              type="button"
              disabled={bulkVerifying}
              onClick={handleMarkFilteredVerified}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg font-bold cursor-pointer inline-flex items-center gap-1"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{bulkVerifying ? 'Saving...' : `Verify All (${unverifiedFilteredCount})`}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Ledger Display */}
      {viewMode === 'BY_DAY' && isMultiDay ? (
        <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-0.5">
          {summary.byDay.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-12 text-center text-xs text-zinc-500">
              No sales recorded in {rangeLabel}.
            </div>
          ) : (
            summary.byDay.map(day => (
              <div key={day.dateIso} className="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="px-4 py-3 bg-zinc-50 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-extrabold text-zinc-900">{day.label}</span>
                    <span className="text-xs text-zinc-500">({day.count} doc{day.count === 1 ? '' : 's'})</span>
                    {day.unverifiedCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold">
                        {day.unverifiedCount} unverified
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
                    <span className="text-zinc-600">Cash ₹{formatExactCurrency(day.cash)}</span>
                    <span className="text-zinc-600">UPI ₹{formatExactCurrency(day.upi)}</span>
                    {day.credit > 0 && <span className="text-rose-700 font-bold">Credit ₹{formatExactCurrency(day.credit)}</span>}
                    {day.manualDebit > 0 && <span className="text-orange-700">−Dr ₹{formatExactCurrency(day.manualDebit)}</span>}
                    {day.manualCredit > 0 && <span className="text-emerald-700">+Cr ₹{formatExactCurrency(day.manualCredit)}</span>}
                    <span className="text-sm font-black text-zinc-900 bg-white border border-zinc-200 px-2.5 py-0.5 rounded-lg">
                      ₹{formatExactCurrency(day.total)}
                    </span>
                  </div>
                </div>
                {day.entries.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <tbody className="divide-y divide-zinc-100">
                        {day.entries.map(renderEntryRow)}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0 bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="flex-1 min-h-0 overflow-auto custom-h-scroll">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-zinc-100 shadow-[0_1px_0_0_#e4e4e7]">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-zinc-600">
                  <th className="py-3 px-3">Review</th>
                  <th className="py-3 px-3">Date / Time</th>
                  <th className="py-3 px-3">Document</th>
                  <th className="py-3 px-3">Customer</th>
                  <th className="py-3 px-3">Payment</th>
                  <th className="py-3 px-3 text-right">Amount (₹)</th>
                  <th className="py-3 px-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {summary.filteredEntries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-14 text-center text-xs text-zinc-500">
                      No matching bills, estimates, or chalans found for {rangeLabel}.
                    </td>
                  </tr>
                ) : (
                  summary.filteredEntries.map(renderEntryRow)
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Manual Debit / Credit Cash Adjustments Section (only rendered when entries exist) */}
      {summary.cashEntries.length > 0 && (
        <div className="shrink-0 max-h-40 overflow-y-auto bg-white border border-zinc-200 rounded-2xl shadow-xs">
          <div className="px-4 py-2.5 bg-zinc-50 border-b border-zinc-200 flex items-center justify-between text-xs">
            <span className="font-extrabold text-zinc-900">
              Debit / Credit Adjustments ({summary.cashEntries.length})
            </span>
            <span className="font-mono text-zinc-600">
              +Credit ₹{formatExactCurrency(summary.manualCreditTotal)} • −Debit ₹{formatExactCurrency(summary.manualDebitTotal)}
            </span>
          </div>
          <div className="divide-y divide-zinc-100">
            {summary.cashEntries.map(c => {
              const isCredit = c.direction === 'CREDIT';
              return (
                <div key={c.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      isCredit ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                    }`}>
                      {isCredit ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                    </span>
                    <div className="min-w-0">
                      <div className="font-semibold text-zinc-900 truncate">
                        {c.note || (isCredit ? 'Cash In / Credit Received' : 'Cash Out / Debit Paid')}
                      </div>
                      <div className="text-[11px] text-zinc-500 font-mono">
                        {formatIsoShortDmy(c.dateIso)} • {c.paymentMode} • {isCredit ? 'CREDIT (In)' : 'DEBIT (Out)'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className={`font-mono font-black text-sm ${isCredit ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {isCredit ? '+' : '−'}₹{formatExactCurrency(c.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteCashEntry(c.id)}
                      className="p-1.5 text-zinc-400 hover:text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                      title="Delete entry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Review Note / Payment Adjustment Modal */}
      {noteTarget && (
        <div {...backdropCloseProps(() => setNoteTarget(null))} role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-zinc-900/50 flex items-center justify-center p-4 animate-pop">
          <form onSubmit={handleSaveNote} className="bg-white border border-zinc-200 rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-zinc-900">Review {noteTarget.docNumber}</h3>
                <p className="text-xs text-zinc-500">{noteTarget.customerName} • ₹{formatExactCurrency(noteTarget.amount)}</p>
              </div>
              <button type="button" onClick={() => setNoteTarget(null)} className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              {noteTarget.kind !== 'QUOTATION' && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-bold text-zinc-700 block">Payment Mode</span>
                    <select
                      value={modeDraft}
                      onChange={(e) => setModeDraft(e.target.value)}
                      className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-2.5 py-2 font-bold text-zinc-900"
                    >
                      <option value="CASH">Cash</option>
                      <option value="UPI">UPI</option>
                      <option value="CARD">Card</option>
                      <option value="BANK">Bank Transfer</option>
                      <option value="CREDIT">Credit (Udhar)</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-zinc-700 block">Status</span>
                    <select
                      value={modeDraft === 'CREDIT' ? 'CREDIT' : statusDraft}
                      onChange={(e) => setStatusDraft(e.target.value)}
                      className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-2.5 py-2 font-bold text-zinc-900"
                    >
                      <option value="PAID">Paid</option>
                      <option value="CREDIT">Credit (Due)</option>
                      <option value="PENDING">Pending</option>
                    </select>
                  </label>
                </div>
              )}
              <label className="space-y-1 block">
                <span className="font-bold text-zinc-700 block">Owner Review Note</span>
                <textarea
                  rows={2}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="e.g. Cash counted, ₹500 extra returned to customer"
                  className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-zinc-900 focus:outline-none focus:border-blue-600"
                />
              </label>
            </div>
            <div className="px-5 py-3 bg-zinc-50 border-t border-zinc-100 flex items-center justify-end gap-2">
              <button type="button" onClick={() => setNoteTarget(null)} className="px-3.5 py-1.5 rounded-xl border border-zinc-300 text-xs font-semibold text-zinc-700 cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={savingNote} className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
                {savingNote ? 'Saving...' : 'Save & Mark Verified'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Record Debit / Credit Modal */}
      {showCashModal && (
        <div {...backdropCloseProps(() => setShowCashModal(false))} role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-zinc-900/50 flex items-center justify-center p-4 animate-pop">
          <form onSubmit={handleAddCashEntry} className="bg-white border border-zinc-200 rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-zinc-900">Record Debit / Credit</h3>
                <p className="text-xs text-zinc-500">Track cash paid out, refunds, expenses, or udhar received</p>
              </div>
              <button type="button" onClick={() => setShowCashModal(false)} className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCashDir('DEBIT')}
                  className={`py-2 px-3 rounded-xl border font-bold cursor-pointer transition ${
                    cashDir === 'DEBIT' ? 'bg-rose-50 border-rose-400 text-rose-900' : 'bg-white border-zinc-200 text-zinc-600'
                  }`}
                >
                  − Debit (Cash Out)
                </button>
                <button
                  type="button"
                  onClick={() => setCashDir('CREDIT')}
                  className={`py-2 px-3 rounded-xl border font-bold cursor-pointer transition ${
                    cashDir === 'CREDIT' ? 'bg-emerald-50 border-emerald-400 text-emerald-900' : 'bg-white border-zinc-200 text-zinc-600'
                  }`}
                >
                  + Credit (Money In)
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-bold text-zinc-700 block">Date</span>
                  <input
                    type="date"
                    value={cashDate}
                    onChange={(e) => setCashDate(e.target.value)}
                    required
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-2.5 py-2 font-mono font-semibold text-zinc-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-zinc-700 block">Amount (₹)</span>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={cashAmount}
                    onChange={(e) => setCashAmount(e.target.value)}
                    placeholder="e.g. 500"
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-2.5 py-2 font-mono font-bold text-zinc-900"
                  />
                </label>
              </div>
              <label className="space-y-1 block">
                <span className="font-bold text-zinc-700 block">Mode</span>
                <select
                  value={cashMode}
                  onChange={(e) => setCashMode(e.target.value)}
                  className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-2.5 py-2 font-bold text-zinc-900"
                >
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="CARD">Card</option>
                  <option value="BANK">Bank Transfer</option>
                </select>
              </label>
              <label className="space-y-1 block">
                <span className="font-bold text-zinc-700 block">Reason / Note</span>
                <input
                  type="text"
                  value={cashNote}
                  onChange={(e) => setCashNote(e.target.value)}
                  placeholder={cashDir === 'DEBIT' ? 'e.g. Returned extra cash, tea expense' : 'e.g. Old udhar collected from Ramesh'}
                  className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-2.5 py-2 text-zinc-900"
                />
              </label>
            </div>
            <div className="px-5 py-3 bg-zinc-50 border-t border-zinc-100 flex items-center justify-end gap-2">
              <button type="button" onClick={() => setShowCashModal(false)} className="px-3.5 py-1.5 rounded-xl border border-zinc-300 text-xs font-semibold text-zinc-700 cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={savingCash} className="px-4 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
                {savingCash ? 'Saving...' : 'Save Entry'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
