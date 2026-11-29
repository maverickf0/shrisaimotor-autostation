import React, { useState, useEffect } from 'react';
import { X, RefreshCw, AlertCircle, Star, GitCompare, Check, Database } from 'lucide-react';
import {
  fetchBackups,
  compareBackupsApi,
  fetchPreviousListsApi,
  comparePreviousListsApi,
  bulkSetRegularlySoldApi
} from '../api';
import { formatExactCurrency } from '../utils/pricing';
import ConfirmModal from './ConfirmModal';
import { backdropCloseProps } from '../utils/modalHelper';

export default function PriceListComparisonModal({ isOpen, onClose, onDataUpdated }) {
  if (!isOpen) return null;

  const [sourceType, setSourceType] = useState('PREVIOUS_LISTS'); // 'PREVIOUS_LISTS' | 'BACKUPS'
  const [previousLists, setPreviousLists] = useState([]);
  const [backups, setBackups] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [comparison, setComparison] = useState(null);
  const [loading, setLoading] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('new'); // 'new', 'changed', 'discontinued', 'unchanged'
  const [actionSuccess, setActionSuccess] = useState('');
  const [confirmAction, setConfirmAction] = useState(null);

  useEffect(() => {
    loadSources();
  }, []);

  const loadSources = async () => {
    setLoading(true);
    try {
      const [prevRes, bkRes] = await Promise.all([
        fetchPreviousListsApi().catch(() => ({ success: false, lists: [] })),
        fetchBackups().catch(() => ({ success: false, backups: [] }))
      ]);

      const lists = prevRes?.lists || [];
      const bks = bkRes?.backups || [];
      setPreviousLists(lists);
      setBackups(bks);

      if (lists.length > 0) {
        setSourceType('PREVIOUS_LISTS');
        setSelectedId(lists[0].listId);
        runComparison('PREVIOUS_LISTS', lists[0].listId);
      } else if (bks.length > 0) {
        setSourceType('BACKUPS');
        setSelectedId(bks[0].filename);
        runComparison('BACKUPS', bks[0].filename);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const runComparison = async (type, id) => {
    if (!id) return;
    setComparing(true);
    setError('');
    try {
      const res = type === 'PREVIOUS_LISTS'
        ? await comparePreviousListsApi('CURRENT', id)
        : await compareBackupsApi('CURRENT', id);

      if (res && res.success) {
        setComparison(res);
      } else {
        throw new Error('Comparison failed');
      }
    } catch (err) {
      setError(err.message || 'Error comparing lists');
    } finally {
      setComparing(false);
    }
  };

  const executeConfirmedAction = async () => {
    if (!confirmAction || !comparison) return;
    try {
      if (confirmAction.type === 'ADD_NEW') {
        const codes = comparison.newProducts.map(p => p.partCode);
        await bulkSetRegularlySoldApi(codes, true);
        setActionSuccess(`Added ${codes.length} new products to Store Regular List!`);
      } else if (confirmAction.type === 'REMOVE_DISC') {
        const codes = comparison.discontinuedProducts.map(p => p.partCode);
        await bulkSetRegularlySoldApi(codes, false);
        setActionSuccess(`Removed ${codes.length} discontinued products from Store Regular List.`);
      }
      if (onDataUpdated) onDataUpdated();
      setTimeout(() => setActionSuccess(''), 4000);
    } catch (err) {
      alert('Error updating regular list: ' + err.message);
    } finally {
      setConfirmAction(null);
    }
  };

  return (
    <div {...backdropCloseProps(onClose)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-pop">
      <div className="bg-white rounded-3xl shadow-elevated border border-slate-200/90 w-full max-w-3xl overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="px-6 py-4.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <GitCompare className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Compare Catalog Against Previous Lists DB
              </h3>
              <p className="text-xs text-slate-500">
                Inspect differences from your separate Uploaded Lists database (`previous_lists_db.json`) or snapshot backups
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 p-1.5 rounded-xl hover:bg-slate-100 transition cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {actionSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-bold flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{actionSuccess}</span>
            </div>
          )}

          {/* Source Switcher & List Selector */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3 text-xs">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSourceType('PREVIOUS_LISTS');
                  if (previousLists[0]) {
                    setSelectedId(previousLists[0].listId);
                    runComparison('PREVIOUS_LISTS', previousLists[0].listId);
                  }
                }}
                className={`px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer ${
                  sourceType === 'PREVIOUS_LISTS' ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-700'
                }`}
              >
                <Database className="w-3.5 h-3.5" />
                <span>Uploaded Lists DB ({previousLists.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSourceType('BACKUPS');
                  if (backups[0]) {
                    setSelectedId(backups[0].filename);
                    runComparison('BACKUPS', backups[0].filename);
                  }
                }}
                className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${
                  sourceType === 'BACKUPS' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-700'
                }`}
              >
                <span>DB Backups ({backups.length})</span>
              </button>
            </div>

            <select
              value={selectedId}
              onChange={(e) => {
                setSelectedId(e.target.value);
                runComparison(sourceType, e.target.value);
              }}
              disabled={loading || comparing}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-blue-600"
            >
              {sourceType === 'PREVIOUS_LISTS' ? (
                previousLists.length === 0 ? (
                  <option value="">No uploaded lists archived yet (Upload a list to populate separate DB)</option>
                ) : (
                  previousLists.map(l => (
                    <option key={l.listId} value={l.listId}>
                      [{l.brand}] {l.filename} — {l.itemCount} items ({new Date(l.timestamp).toLocaleDateString('en-IN')})
                    </option>
                  ))
                )
              ) : (
                backups.map(b => (
                  <option key={b.filename} value={b.filename}>
                    {b.filename} ({new Date(b.createdAt).toLocaleDateString('en-IN')})
                  </option>
                ))
              )}
            </select>
          </div>

          {comparing && (
            <div className="py-12 text-center text-slate-400 space-y-2">
              <RefreshCw className="w-8 h-8 animate-spin mx-auto text-blue-600" />
              <p className="text-xs font-bold text-slate-700">Comparing price lists...</p>
            </div>
          )}

          {!comparing && comparison && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div onClick={() => setActiveTab('new')} className={`p-3 rounded-2xl border-2 cursor-pointer transition ${activeTab === 'new' ? 'border-blue-600 bg-blue-50/50' : 'border-slate-200 bg-slate-50'}`}>
                  <span className="text-[10px] font-extrabold text-blue-700 uppercase block">✨ New</span>
                  <span className="text-2xl font-black text-blue-950 font-mono mt-0.5 block">{comparison.totalNewCount}</span>
                </div>

                <div onClick={() => setActiveTab('changed')} className={`p-3 rounded-2xl border-2 cursor-pointer transition ${activeTab === 'changed' ? 'border-amber-500 bg-amber-50/50' : 'border-slate-200 bg-slate-50'}`}>
                  <span className="text-[10px] font-extrabold text-amber-800 uppercase block">▲ Price Changed</span>
                  <span className="text-2xl font-black text-amber-950 font-mono mt-0.5 block">{comparison.totalPriceChangedCount}</span>
                </div>

                <div onClick={() => setActiveTab('discontinued')} className={`p-3 rounded-2xl border-2 cursor-pointer transition ${activeTab === 'discontinued' ? 'border-red-500 bg-red-50/50' : 'border-slate-200 bg-slate-50'}`}>
                  <span className="text-[10px] font-extrabold text-red-700 uppercase block">⚠️ Discontinued</span>
                  <span className="text-2xl font-black text-red-950 font-mono mt-0.5 block">{comparison.totalDiscontinuedCount}</span>
                </div>

                <div onClick={() => setActiveTab('unchanged')} className={`p-3 rounded-2xl border-2 cursor-pointer transition ${activeTab === 'unchanged' ? 'border-emerald-600 bg-emerald-50/50' : 'border-slate-200 bg-slate-50'}`}>
                  <span className="text-[10px] font-extrabold text-emerald-800 uppercase block">✓ Unchanged</span>
                  <span className="text-2xl font-black text-emerald-950 font-mono mt-0.5 block">{(comparison.unchangedProducts?.length ?? comparison.unchangedCount ?? 0).toLocaleString('en-IN')}</span>
                </div>
              </div>

              {(comparison.totalNewCount > 0 || comparison.totalDiscontinuedCount > 0) && (
                <div className="flex flex-wrap items-center justify-between gap-2.5 p-3.5 bg-amber-50/60 border border-amber-200 rounded-2xl text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-amber-950">
                    <Star className="w-4 h-4 fill-amber-500 text-amber-600" />
                    <span>Quick Actions:</span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {comparison.totalNewCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ type: 'ADD_NEW', count: comparison.totalNewCount })}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl cursor-pointer"
                      >
                        + Add {comparison.totalNewCount} New to Regular
                      </button>
                    )}
                    {comparison.totalDiscontinuedCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ type: 'REMOVE_DISC', count: comparison.totalDiscontinuedCount })}
                        className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl cursor-pointer"
                      >
                        Remove {comparison.totalDiscontinuedCount} Missing from Regular
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="border border-slate-200 rounded-2xl overflow-hidden max-h-60 overflow-y-auto text-xs custom-h-scroll">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px] sticky top-0">
                    <tr>
                      <th className="py-2 px-3">Part #</th>
                      <th className="py-2 px-3">Description</th>
                      <th className="py-2 px-3 text-right">NDP / Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(activeTab === 'new' ? comparison.newProducts :
                      activeTab === 'changed' ? comparison.priceChangedProducts :
                      activeTab === 'discontinued' ? comparison.discontinuedProducts :
                      (comparison.unchangedProducts || []))
                      .slice(0, 100)
                      .map((p) => (
                        <tr key={p.partCode} className="hover:bg-slate-50">
                          <td className="py-2 px-3 font-mono font-bold text-blue-700">{p.partCode}</td>
                          <td className="py-2 px-3 font-medium text-slate-800 truncate max-w-xs">{p.description}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                            ₹{formatExactCurrency(p.ndp)} → ₹{formatExactCurrency(p.finalPriceWithTax)}
                          </td>
                        </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(confirmAction)}
        title="Confirm Regular Store List Action"
        message={confirmAction?.type === 'ADD_NEW'
          ? `Add ${confirmAction.count} new parts into your Store Regular List?`
          : `Remove ${confirmAction?.count} discontinued parts from Store Regular List?`}
        confirmText="Yes, Proceed"
        cancelText="Cancel"
        type="warning"
        onConfirm={executeConfirmedAction}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
