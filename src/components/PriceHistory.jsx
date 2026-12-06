import React, { useState, useEffect, useMemo } from 'react';
import {
  History, ShieldCheck, RotateCcw, ArrowUpRight, ArrowDownRight, Trash2,
  Calendar, Sparkles, Tag, Check, HelpCircle
} from 'lucide-react';
import {
  fetchBackups,
  restoreBackup,
  deleteHistoryRecordApi,
  updateHistoryRecordApi,
  trimHistoryRecordsApi,
  pruneBackupsApi,
  deleteBackupFileApi
} from '../api';
import ConfirmModal from './ConfirmModal';
import BackupCenter from './BackupCenter';
import { formatTypedDate, toDisplayDmy, formatPrettyDateLabel } from '../utils/dateHelper';

const formatValidDateLabel = (dateStr) => formatPrettyDateLabel(dateStr);

export default function PriceHistory({
  history = [],
  products = {},
  onRestoreSuccess,
  defaultTab = 'uploads',
  embedded = false
}) {
  const [backups, setBackups] = useState([]);
  const [restoring, setRestoring] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState(defaultTab === 'archived' || defaultTab === 'priceChanges' ? 'uploads' : defaultTab);
  const [selectedBrandFilter, setSelectedBrandFilter] = useState('ALL');
  const [keepPerBrand, setKeepPerBrand] = useState(2); // Default N-1 (Latest 2 per brand: Active + Previous)
  const [effectiveDateDrafts, setEffectiveDateDrafts] = useState({});
  const [savingDateId, setSavingDateId] = useState(null);
  const [savedDateId, setSavedDateId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null); // { type: 'HISTORY' | 'BACKUP' | 'TRIM_HISTORY' | 'PRUNE_BACKUPS', id, label, extra }
  const [isDeleting, setIsDeleting] = useState(false);
  const [showCostRevisions, setShowCostRevisions] = useState(false);

  useEffect(() => {
    setActiveSubTab(defaultTab === 'archived' || defaultTab === 'priceChanges' ? 'uploads' : defaultTab);
  }, [defaultTab]);

  useEffect(() => {
    loadBackupsList();
  }, []);

  const loadBackupsList = async () => {
    try {
      const bkRes = await fetchBackups().catch(() => ({ success: false, backups: [] }));
      if (bkRes && bkRes.success) {
        setBackups(bkRes.backups || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Group supplier upload history cleanly by Brand (newest first inside each brand)
  const { brandNames, groupedHistory } = useMemo(() => {
    const groups = new Map();
    (history || []).forEach(rec => {
      const brand = String(rec.brand || 'MG India').trim() || 'MG India';
      if (!groups.has(brand)) groups.set(brand, []);
      groups.get(brand).push(rec);
    });
    const names = Array.from(groups.keys()).sort((a, b) => a.localeCompare(b));
    return { brandNames: names, groupedHistory: groups };
  }, [history]);

  const visibleBrandGroups = useMemo(() => {
    if (selectedBrandFilter === 'ALL') {
      return brandNames.map(b => [b, groupedHistory.get(b) || []]);
    }
    if (!groupedHistory.has(selectedBrandFilter)) return [];
    return [[selectedBrandFilter, groupedHistory.get(selectedBrandFilter) || []]];
  }, [brandNames, groupedHistory, selectedBrandFilter]);

  const olderHistoryCount = useMemo(() => {
    let older = 0;
    groupedHistory.forEach((records) => {
      if (records.length > keepPerBrand) older += (records.length - keepPerBrand);
    });
    return older;
  }, [groupedHistory, keepPerBrand]);

  const handleSaveEffectiveFrom = async (importId, dateValue) => {
    if (!importId) return;
    setSavingDateId(importId);
    try {
      const cleanDate = String(dateValue || '').trim();
      await updateHistoryRecordApi(importId, { effectiveFrom: cleanDate, validFrom: cleanDate });
      setSavedDateId(importId);
      setTimeout(() => setSavedDateId(prev => (prev === importId ? null : prev)), 2000);
      if (onRestoreSuccess) onRestoreSuccess();
    } catch (err) {
      alert('Failed to update Effective From date: ' + err.message);
    } finally {
      setSavingDateId(null);
    }
  };

  const handleConfirmAction = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      if (deleteTarget.type === 'HISTORY') {
        await deleteHistoryRecordApi(deleteTarget.id);
        if (onRestoreSuccess) onRestoreSuccess();
      } else if (deleteTarget.type === 'TRIM_HISTORY') {
        await trimHistoryRecordsApi(deleteTarget.extra?.keepCount || keepPerBrand, deleteTarget.extra?.brand || null);
        if (onRestoreSuccess) onRestoreSuccess();
      } else if (deleteTarget.type === 'BACKUP') {
        await deleteBackupFileApi(deleteTarget.id);
      } else if (deleteTarget.type === 'PRUNE_BACKUPS') {
        await pruneBackupsApi(deleteTarget.extra?.keepCount || 3);
      }
      setDeleteTarget(null);
      await loadBackupsList();
    } catch (err) {
      alert('Action failed: ' + err.message);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleRestore = async (filename) => {
    const ok = window.confirm(`Are you sure you want to restore from backup "${filename}"? Your current catalog will revert to that state.`);
    if (!ok) return;

    setRestoring(true);
    try {
      const res = await restoreBackup(filename);
      if (res && res.success) {
        alert('Database restored successfully from backup!');
        if (onRestoreSuccess) onRestoreSuccess(res.data);
      }
    } catch (err) {
      alert('Error restoring backup: ' + err.message);
    } finally {
      setRestoring(false);
    }
  };

  const priceChangedItems = Object.values(products || {}).filter(p => p.priceChange);

  return (
    <div className={embedded ? 'space-y-4' : 'space-y-6 max-w-5xl mx-auto pb-16'}>
      {/* Standalone Top Banner */}
      {!embedded && (
        <div className="bg-white border border-slate-200/90 rounded-3xl p-7 shadow-subtle flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-black text-slate-900 flex items-center gap-2.5">
              <History className="w-7 h-7 text-blue-600" /> Price List History &amp; Organized Backups
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Cleanly organized by Brand: keep latest list versions with Valid From dates, manage Encrypted Vault &amp; trim old safety snapshots.
            </p>
          </div>
          <span className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-4 py-2 rounded-2xl flex items-center gap-2 shrink-0">
            <ShieldCheck className="w-4 h-4 text-emerald-600" /> Auto-Backup Active
          </span>
        </div>
      )}

      {/* Clean 3-Tab Switcher */}
      <div className={embedded
        ? 'flex flex-wrap items-center gap-2 bg-slate-100/90 p-1.5 rounded-2xl border border-slate-200 text-xs font-bold'
        : 'flex flex-wrap border-b border-slate-200 gap-6 text-sm font-bold'
      }>
        {[
          { id: 'vault', label: 'Encrypted Vault & Sync (.ssmbak)' },
          { id: 'uploads', label: `Uploaded Lists by Brand (${history?.length || 0})` },
          { id: 'backups', label: `Safety Snapshots & Revisions (${backups.length})` }
        ].map(tab => {
          const isActive = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={embedded
                ? `px-3.5 py-2 rounded-xl transition cursor-pointer ${
                    isActive
                      ? 'bg-zinc-900 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`
                : `pb-3.5 border-b-2 transition cursor-pointer ${
                    isActive
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`
              }
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: ENCRYPTED VAULT (.ssmbak), ONEDRIVE SYNC & ARCHIVES */}
      {activeSubTab === 'vault' && (
        <BackupCenter
          onDataRestored={() => {
            loadBackupsList();
            if (onRestoreSuccess) onRestoreSuccess();
          }}
        />
      )}

      {/* TAB 2: UPLOADED LIST HISTORY (SEPARATED BY BRAND + VALID FROM DATE + N-1 / N-2 CLEANUP) */}
      {activeSubTab === 'uploads' && (
        <div className="space-y-4">
          {/* Top Brand Filter + Retention Cleanup Strip */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-black text-slate-900">
                  Supplier Price Lists — Brand-Wise History
                </div>
                <p className="text-[11px] text-slate-500">
                  Set each list&apos;s official <strong>Effective From</strong> date and clean old uploads to keep only latest versions per brand.
                </p>
              </div>

              {history.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={keepPerBrand}
                    onChange={(e) => setKeepPerBrand(Number(e.target.value))}
                    className="bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1.5 font-bold text-slate-800 cursor-pointer"
                    title="How many recent versions to keep per brand"
                  >
                    <option value={1}>Keep Latest 1 / Brand (Active Only)</option>
                    <option value={2}>Keep Latest 2 / Brand (Active + N-1)</option>
                    <option value={3}>Keep Latest 3 / Brand (Active + N-2)</option>
                  </select>
                  <button
                    type="button"
                    disabled={olderHistoryCount === 0}
                    onClick={() => setDeleteTarget({
                      type: 'TRIM_HISTORY',
                      id: 'ALL',
                      label: `Clean ${olderHistoryCount} older list entries (keep latest ${keepPerBrand} per brand)`,
                      extra: { keepCount: keepPerBrand, brand: null }
                    })}
                    className="px-3 py-1.5 bg-red-50 hover:bg-red-600 disabled:opacity-40 text-red-700 hover:text-white border border-red-200 font-bold rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Clean Old History {olderHistoryCount > 0 ? `(-${olderHistoryCount})` : '(Clean)'}</span>
                  </button>
                </div>
              )}
            </div>

            {brandNames.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setSelectedBrandFilter('ALL')}
                  className={`px-3 py-1 rounded-full border cursor-pointer transition ${
                    selectedBrandFilter === 'ALL'
                      ? 'bg-zinc-900 text-white border-zinc-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  All Brands ({history.length})
                </button>
                {brandNames.map(brand => (
                  <button
                    key={brand}
                    type="button"
                    onClick={() => setSelectedBrandFilter(brand)}
                    className={`px-3 py-1 rounded-full border cursor-pointer transition ${
                      selectedBrandFilter === brand
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {brand} ({groupedHistory.get(brand)?.length || 0})
                  </button>
                ))}
              </div>
            )}
          </div>

          {(!history || history.length === 0) ? (
            <div className="text-center py-14 bg-white rounded-3xl border border-slate-200">
              <History className="w-10 h-10 text-slate-300 mx-auto mb-2.5" />
              <h3 className="text-sm font-bold text-slate-700">No Supplier Uploads Recorded Yet</h3>
              <p className="text-xs text-slate-400 mt-1">
                Upload your supplier price list PDF from Master List / Upload Price List to track history by brand here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {visibleBrandGroups.map(([brand, records]) => {
                const brandOlderCount = Math.max(0, records.length - keepPerBrand);
                return (
                  <div key={brand} className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-2xs">
                    {/* Brand Group Header */}
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center">
                          <Tag className="w-3.5 h-3.5" />
                        </span>
                        <span className="font-black text-slate-900 text-xs uppercase tracking-wide">{brand}</span>
                        <span className="text-[11px] font-mono font-bold bg-white border border-slate-200 text-slate-600 px-2 py-0.5 rounded-full">
                          {records.length} {records.length === 1 ? 'list' : 'lists'}
                        </span>
                      </div>

                      {brandOlderCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({
                            type: 'TRIM_HISTORY',
                            id: brand,
                            label: `Remove ${brandOlderCount} older "${brand}" lists (keep latest ${keepPerBrand})`,
                            extra: { keepCount: keepPerBrand, brand }
                          })}
                          className="text-[11px] font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 px-2.5 py-1 rounded-lg cursor-pointer"
                        >
                          Keep Latest {keepPerBrand} Only (-{brandOlderCount})
                        </button>
                      )}
                    </div>

                    {/* Records for this Brand */}
                    <div className="divide-y divide-slate-100">
                      {records.map((record, idx) => {
                        const storedEff = toDisplayDmy(record.effectiveFrom || record.validFrom || '');
                        const dateDraft = effectiveDateDrafts[record.importId] ?? storedEff;
                        const isDirty = dateDraft !== storedEff;
                        const versionBadge = idx === 0
                          ? { text: 'Latest (Active)', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' }
                          : idx === 1
                          ? { text: 'N-1 (Previous)', cls: 'bg-blue-50 text-blue-800 border-blue-200' }
                          : { text: `N-${idx}`, cls: 'bg-slate-100 text-slate-600 border-slate-200' };

                        return (
                          <div key={record.importId || idx} className="p-4 hover:bg-slate-50/50 transition space-y-3">
                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-extrabold text-sm text-slate-900 truncate">
                                    {record.docTitle || record.filename}
                                  </span>
                                  <span className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full border ${versionBadge.cls}`}>
                                    {versionBadge.text}
                                  </span>
                                  {(record.effectiveFrom || record.validFrom) && (
                                    <span className="text-[10px] font-mono font-bold bg-indigo-50 text-indigo-800 border border-indigo-200 px-2 py-0.5 rounded-full">
                                      Effective From: {formatValidDateLabel(record.effectiveFrom || record.validFrom)}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  File: <span className="font-mono text-slate-700">{record.filename}</span> • Uploaded{' '}
                                  {new Date(record.timestamp).toLocaleDateString('en-IN', {
                                    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                                  })}
                                </div>
                              </div>

                              {/* Effective From Date Editor + Actions */}
                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1 text-[11px]">
                                  <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                  <span className="font-bold text-slate-600">Effective From:</span>
                                  <input
                                    type="text"
                                    placeholder="DD/MM/YYYY"
                                    aria-label={`Effective From date for ${record.docTitle || record.filename}`}
                                    value={dateDraft}
                                    onChange={(e) => {
                                      const formatted = formatTypedDate(e.target.value, dateDraft);
                                      setEffectiveDateDrafts(prev => ({ ...prev, [record.importId]: formatted }));
                                    }}
                                    className="w-28 bg-white border border-slate-300 rounded-lg px-2 py-0.5 font-mono text-slate-900 focus:outline-none focus:border-blue-600"
                                  />
                                  <button
                                    type="button"
                                    disabled={savingDateId === record.importId}
                                    onClick={() => handleSaveEffectiveFrom(record.importId, dateDraft)}
                                    className={`px-2 py-0.5 rounded-lg font-bold cursor-pointer transition flex items-center gap-1 ${
                                      isDirty
                                        ? 'bg-blue-600 hover:bg-blue-700 text-white'
                                        : savedDateId === record.importId
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-zinc-200 hover:bg-zinc-300 text-zinc-800'
                                    }`}
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>{savedDateId === record.importId ? 'Saved' : 'Save Date'}</span>
                                  </button>
                                </div>

                                {record.backupFile && (
                                  <button
                                    type="button"
                                    onClick={() => handleRestore(record.backupFile)}
                                    disabled={restoring}
                                    className="px-2.5 py-1.5 border border-slate-300 hover:border-blue-500 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-[11px] font-bold rounded-xl transition flex items-center gap-1 cursor-pointer"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" /> Rollback
                                  </button>
                                )}

                                {record.importId && (
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget({
                                      type: 'HISTORY',
                                      id: record.importId,
                                      label: `${brand}: ${record.docTitle || record.filename}`
                                    })}
                                    className="px-2.5 py-1.5 border border-red-200 bg-red-50 hover:bg-red-600 text-red-700 hover:text-white text-[11px] font-bold rounded-xl transition flex items-center gap-1 cursor-pointer"
                                    title="Delete this upload record"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" /> Delete
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Compact Stats Row */}
                            <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
                              <div className="bg-slate-50 rounded-xl py-1.5 px-2">
                                <span className="text-slate-400 font-bold uppercase mr-1">Total:</span>
                                <span className="font-black text-slate-800 font-mono">{record.totalItems?.toLocaleString('en-IN') || 0}</span>
                              </div>
                              <div className="bg-emerald-50 rounded-xl py-1.5 px-2">
                                <span className="text-emerald-700 font-bold uppercase mr-1">New:</span>
                                <span className="font-black text-emerald-800 font-mono">{record.newItemsCount?.toLocaleString('en-IN') || 0}</span>
                              </div>
                              <div className="bg-amber-50 rounded-xl py-1.5 px-2">
                                <span className="text-amber-700 font-bold uppercase mr-1">Changed:</span>
                                <span className="font-black text-amber-800 font-mono">{record.priceChangedCount?.toLocaleString('en-IN') || 0}</span>
                              </div>
                              <div className="bg-slate-50 rounded-xl py-1.5 px-2">
                                <span className="text-slate-400 font-bold uppercase mr-1">Same:</span>
                                <span className="font-black text-slate-700 font-mono">{record.unchangedCount?.toLocaleString('en-IN') || 0}</span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SAFETY SNAPSHOTS (EXPLAINED + PRUNE) & COST REVISIONS */}
      {activeSubTab === 'backups' && (
        <div className="space-y-4">
          {/* Plain-English Explanation of What Safety Snapshots Are */}
          <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-4 text-xs text-blue-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <HelpCircle className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-black text-slate-900">What is a Safety Snapshot? (Why multiple files appear)</div>
                <p className="text-[11px] text-blue-900 leading-relaxed">
                  Before every PDF upload or bulk delete, the app saves an automatic JSON safety copy so you can roll back immediately if anything looks wrong.
                  Older snapshots pile up over time — keeping only the latest <strong>3</strong> snapshots keeps your backup folder clean (future uploads now auto-limit to 5).
                </p>
              </div>
            </div>

            {backups.length > 3 && (
              <button
                type="button"
                onClick={() => setDeleteTarget({
                  type: 'PRUNE_BACKUPS',
                  id: 'PRUNE',
                  label: `Delete ${backups.length - 3} older safety snapshots (keep latest 3)`,
                  extra: { keepCount: 3 }
                })}
                className="px-3.5 py-2 bg-zinc-900 hover:bg-zinc-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Keep Latest 3 Only (-{backups.length - 3})</span>
              </button>
            )}
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-2xs">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Safety Snapshot Files ({backups.length})
              </span>
              <button
                type="button"
                onClick={loadBackupsList}
                className="text-xs text-blue-600 font-bold hover:underline cursor-pointer"
              >
                Refresh List
              </button>
            </div>

            {backups.length === 0 ? (
              <div className="text-center py-10 text-xs text-slate-400">
                No snapshot files found.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 text-xs max-h-80 overflow-y-auto">
                {backups.map((b, idx) => (
                  <div key={b.filename} className="px-4 py-3 hover:bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-800 truncate">{b.filename}</span>
                        {idx < 3 && (
                          <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                            Recent #{idx + 1}
                          </span>
                        )}
                      </div>
                      <span className="text-slate-400 text-[11px]">
                        Created: {new Date(b.createdAt).toLocaleString('en-IN')} • Size: {(b.size / (1024 * 1024)).toFixed(2)} MB
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleRestore(b.filename)}
                        disabled={restoring}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition text-[11px] flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ type: 'BACKUP', id: b.filename, label: b.filename })}
                        className="px-2.5 py-1.5 bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border border-red-200 font-bold rounded-xl transition text-[11px] flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Collapsible Cost Revisions Summary (kept out of main clutter) */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowCostRevisions(s => !s)}
              className="w-full px-4 py-3 bg-slate-50/70 hover:bg-slate-50 flex items-center justify-between text-xs font-bold text-slate-800 cursor-pointer"
            >
              <span>Recent Supplier Cost Revisions ({priceChangedItems.length} parts changed in last import)</span>
              <span className="text-blue-600">{showCostRevisions ? 'Hide' : 'View List'}</span>
            </button>
            {showCostRevisions && (
              priceChangedItems.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">No supplier price revisions recorded in active catalog.</div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto text-xs">
                  {priceChangedItems.map((p) => {
                    const chg = p.priceChange;
                    const isHike = chg.ndpDiff > 0;
                    return (
                      <div key={p.partCode} className="px-4 py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-blue-700 mr-2">{p.partCode}</span>
                          <span className="font-semibold text-slate-800">{p.description}</span>
                        </div>
                        <div className="flex items-center gap-3 font-mono shrink-0">
                          <span className="text-slate-400 line-through">₹{chg.oldNdp?.toLocaleString('en-IN')}</span>
                          <span className="font-bold text-slate-900">₹{chg.newNdp?.toLocaleString('en-IN')}</span>
                          <span className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-lg font-bold ${
                            isHike ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'
                          }`}>
                            {isHike ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                            {isHike ? '+' : ''}{chg.ndpPct}%
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Confirm Cleanup / Delete"
        message={`Are you sure you want to proceed with: "${deleteTarget?.label}"?`}
        confirmText={isDeleting ? 'Working...' : 'Confirm'}
        cancelText="Cancel"
        type="danger"
        onConfirm={handleConfirmAction}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
