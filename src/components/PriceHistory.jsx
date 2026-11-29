import React, { useState, useEffect } from 'react';
import { History, ShieldCheck, RotateCcw, ArrowUpRight, ArrowDownRight, Trash2, Database } from 'lucide-react';
import {
  fetchBackups,
  restoreBackup,
  deleteHistoryRecordApi,
  deleteBackupFileApi,
  fetchPreviousListsApi,
  deletePreviousListApi
} from '../api';
import ConfirmModal from './ConfirmModal';
import BackupCenter from './BackupCenter';

export default function PriceHistory({ history, products, onRestoreSuccess }) {
  const [backups, setBackups] = useState([]);
  const [previousLists, setPreviousLists] = useState([]);
  const [loadingBackups, setLoadingBackups] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState('uploads');
  const [deleteTarget, setDeleteTarget] = useState(null); // { type: 'HISTORY' | 'BACKUP' | 'ARCHIVE', id, label }
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    loadBackupsList();
  }, []);

  const loadBackupsList = async () => {
    setLoadingBackups(true);
    try {
      const [bkRes, prevRes] = await Promise.all([
        fetchBackups().catch(() => ({ success: false, backups: [] })),
        fetchPreviousListsApi().catch(() => ({ success: false, lists: [] }))
      ]);
      if (bkRes && bkRes.success) {
        setBackups(bkRes.backups || []);
      }
      if (prevRes && prevRes.success) {
        setPreviousLists(prevRes.lists || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingBackups(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      if (deleteTarget.type === 'HISTORY') {
        await deleteHistoryRecordApi(deleteTarget.id);
        if (onRestoreSuccess) onRestoreSuccess();
      } else if (deleteTarget.type === 'BACKUP') {
        await deleteBackupFileApi(deleteTarget.id);
      } else if (deleteTarget.type === 'ARCHIVE') {
        await deletePreviousListApi(deleteTarget.id);
      }
      setDeleteTarget(null);
      await loadBackupsList();
    } catch (err) {
      alert('Failed to delete: ' + err.message);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleRestore = async (filename) => {
    const ok = window.confirm(`Are you sure you want to restore from backup "${filename}"? Your current price catalog will revert to that state.`);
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

  // Find all items that had price changes
  const priceChangedItems = Object.values(products || {}).filter(p => p.priceChange);

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-16">
      
      {/* Top Banner */}
      <div className="bg-white border border-slate-200/90 rounded-3xl p-7 shadow-subtle flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 flex items-center gap-2.5">
            <History className="w-7 h-7 text-blue-600" /> Price List History & Automatic Backups
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Every supplier upload is safely archived. Track supplier cost increases and restore prior versions anytime.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-4 py-2 rounded-2xl flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" /> Auto-Backup Active
          </span>
        </div>
      </div>

      {/* Subtab navigation */}
      <div className="flex border-b border-slate-200 space-x-8 text-sm font-bold">
        <button
          onClick={() => setActiveSubTab('uploads')}
          className={`pb-4 border-b-2 transition ${
            activeSubTab === 'uploads'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          Supplier Uploads History ({history?.length || 0})
        </button>

        <button
          onClick={() => setActiveSubTab('priceChanges')}
          className={`pb-4 border-b-2 transition flex items-center gap-2 ${
            activeSubTab === 'priceChanges'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          Recent Cost Revisions
          {priceChangedItems.length > 0 && (
            <span className="text-xs bg-amber-100 text-amber-800 font-mono px-2 py-0.5 rounded-full">
              {priceChangedItems.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveSubTab('backups')}
          className={`pb-4 border-b-2 transition ${
            activeSubTab === 'backups'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          Snapshot Backups ({backups.length})
        </button>

        <button
          onClick={() => setActiveSubTab('archived')}
          className={`pb-4 border-b-2 transition ${
            activeSubTab === 'archived'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          Uploaded Lists DB ({previousLists.length})
        </button>

        <button
          onClick={() => setActiveSubTab('vault')}
          className={`pb-4 border-b-2 transition ${
            activeSubTab === 'vault'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          Encrypted Backup &amp; Sync (.ssmbak)
        </button>
      </div>

      {/* TAB 1: Uploads List */}
      {activeSubTab === 'uploads' && (
        <div className="space-y-4">
          {(!history || history.length === 0) ? (
            <div className="text-center py-16 bg-white rounded-3xl border border-slate-200">
              <History className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <h3 className="text-lg font-bold text-slate-700">No Supplier Uploads Recorded Yet</h3>
              <p className="text-xs text-slate-400 mt-1">
                Upload your first supplier PDF using the &quot;Upload Price List&quot; button in the sidebar.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {history.map((record, index) => (
                <div 
                  key={record.importId || index} 
                  className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-subtle hover:border-blue-300 transition space-y-4"
                >
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-3">
                        <span className="font-extrabold text-lg text-slate-900">
                          {record.docTitle || record.filename}
                        </span>
                        {index === 0 && (
                          <span className="text-[10px] font-extrabold uppercase tracking-wider bg-blue-100 text-blue-800 px-2.5 py-0.5 rounded-md border border-blue-200">
                            Active Catalog
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-400 block mt-1">
                        File: {record.filename} • Uploaded {new Date(record.timestamp).toLocaleDateString('en-IN', {
                          year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                        })}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {record.backupFile && (
                        <button
                          onClick={() => handleRestore(record.backupFile)}
                          disabled={restoring}
                          className="px-4 py-2 border border-slate-300 hover:border-blue-500 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-xs font-bold rounded-xl transition flex items-center gap-2 cursor-pointer"
                        >
                          <RotateCcw className="w-4 h-4" /> Rollback to This State
                        </button>
                      )}
                      {record.importId && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({
                            type: 'HISTORY',
                            id: record.importId,
                            label: record.docTitle || record.filename
                          })}
                          className="px-3 py-2 border border-red-200 bg-red-50 hover:bg-red-600 text-red-700 hover:text-white text-xs font-bold rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                          title="Remove this entry from Upload History"
                        >
                          <Trash2 className="w-4 h-4" /> Delete
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Badges breakdown */}
                  <div className="grid grid-cols-4 gap-3 text-center text-xs pt-3 border-t border-slate-100">
                    <div className="bg-slate-50 rounded-2xl p-3">
                      <span className="text-slate-400 block text-[11px] font-bold uppercase">Total Parts</span>
                      <span className="font-black text-slate-800 font-mono text-base mt-0.5 block">
                        {record.totalItems?.toLocaleString('en-IN') || 0}
                      </span>
                    </div>

                    <div className="bg-emerald-50 rounded-2xl p-3">
                      <span className="text-emerald-700 block text-[11px] font-bold uppercase">New Parts</span>
                      <span className="font-black text-emerald-800 font-mono text-base mt-0.5 block">
                        {record.newItemsCount?.toLocaleString('en-IN') || 0}
                      </span>
                    </div>

                    <div className="bg-amber-50 rounded-2xl p-3">
                      <span className="text-amber-700 block text-[11px] font-bold uppercase">Prices Hiked</span>
                      <span className="font-black text-amber-800 font-mono text-base mt-0.5 block">
                        {record.priceChangedCount?.toLocaleString('en-IN') || 0}
                      </span>
                    </div>

                    <div className="bg-slate-50 rounded-2xl p-3">
                      <span className="text-slate-400 block text-[11px] font-bold uppercase">Unchanged</span>
                      <span className="font-black text-slate-700 font-mono text-base mt-0.5 block">
                        {record.unchangedCount?.toLocaleString('en-IN') || 0}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Price Changes Inspector */}
      {activeSubTab === 'priceChanges' && (
        <div className="space-y-4">
          {priceChangedItems.length === 0 ? (
            <div className="text-center py-16 bg-white rounded-3xl border border-slate-200">
              <ShieldCheck className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
              <h3 className="text-lg font-bold text-slate-700">No Cost Changes in Current Catalog</h3>
              <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                When you upload an updated supplier list (e.g. next month), items that have cost increases or decreases will be detailed here.
              </p>
            </div>
          ) : (
            <div className="bg-white border border-slate-200/90 rounded-3xl overflow-hidden shadow-subtle">
              <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/80">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Showing {priceChangedItems.length} Products with Price Revisions
                </span>
              </div>
              <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto text-sm">
                {priceChangedItems.map((p) => {
                  const chg = p.priceChange;
                  const isHike = chg.ndpDiff > 0;
                  return (
                    <div key={p.partCode} className="p-4 hover:bg-slate-50 flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono font-bold text-blue-600 text-base">{p.partCode}</span>
                          <span className="text-slate-800 font-bold">{p.description}</span>
                        </div>
                        <span className="text-slate-400 text-xs block mt-1 font-mono">
                          HSN: {p.hsn} • GST: {p.gst}
                        </span>
                      </div>

                      <div className="flex items-center gap-6 font-mono text-sm text-right">
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-bold">Previous Cost</span>
                          <span className="text-slate-500 line-through">₹{chg.oldNdp?.toLocaleString('en-IN')}</span>
                        </div>

                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-bold">New Cost</span>
                          <span className="font-black text-slate-900 text-base">₹{chg.newNdp?.toLocaleString('en-IN')}</span>
                        </div>

                        <div>
                          <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-xl font-bold text-xs ${
                            isHike ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'
                          }`}>
                            {isHike ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                            {isHike ? '+' : ''}{chg.ndpPct}%
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Snapshots */}
      {activeSubTab === 'backups' && (
        <div className="space-y-4">
          <div className="bg-blue-50/50 border border-blue-200 rounded-2xl p-5 text-sm text-blue-900 flex items-start gap-3">
            <ShieldCheck className="w-6 h-6 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <strong className="block font-bold">Automatic Safety Snapshots:</strong>
              A complete copy of your product catalog and custom overrides is backed up before every import. You can roll back anytime with zero data loss.
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-3xl overflow-hidden shadow-subtle">
            <div className="p-5 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Snapshot Archive Files</span>
              <button
                onClick={loadBackupsList}
                className="text-xs text-blue-600 font-bold hover:underline"
              >
                Refresh List
              </button>
            </div>

            {backups.length === 0 ? (
              <div className="text-center py-10 text-xs text-slate-400">
                No backup files found yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 text-sm">
                {backups.map((b) => (
                  <div key={b.filename} className="p-4 hover:bg-slate-50 flex items-center justify-between">
                    <div>
                      <span className="font-mono font-bold text-slate-800 block">{b.filename}</span>
                      <span className="text-slate-400 text-xs">
                        Created: {new Date(b.createdAt).toLocaleString('en-IN')} • Size: {(b.size / (1024 * 1024)).toFixed(2)} MB
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => handleRestore(b.filename)}
                        disabled={restoring}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition text-xs flex items-center gap-2 shadow-sm cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Restore This Backup
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ type: 'BACKUP', id: b.filename, label: b.filename })}
                        className="px-3 py-2 bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border border-red-200 font-bold rounded-xl transition text-xs flex items-center gap-1.5 cursor-pointer"
                        title="Delete snapshot backup file permanently"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Archived Uploaded Lists DB (previous_lists_db.json) */}
      {activeSubTab === 'archived' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200/90 rounded-3xl overflow-hidden shadow-subtle">
            <div className="p-5 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Database className="w-4 h-4 text-blue-600" /> Archived Lists in Comparison DB ({previousLists.length})
              </span>
              <button
                onClick={loadBackupsList}
                className="text-xs text-blue-600 font-bold hover:underline cursor-pointer"
              >
                Refresh
              </button>
            </div>
            {previousLists.length === 0 ? (
              <div className="text-center py-10 text-xs text-slate-400">
                No archived comparison lists saved yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 text-sm">
                {previousLists.map(l => (
                  <div key={l.listId} className="p-4 hover:bg-slate-50 flex items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 bg-blue-50 text-blue-800 border border-blue-200 rounded text-[10px] font-bold">
                          {l.brand || 'MG India'}
                        </span>
                        <span className="font-bold text-slate-900">{l.docTitle || l.filename}</span>
                      </div>
                      <span className="text-slate-400 text-xs block mt-0.5">
                        {l.filename} • {(l.itemCount || l.totalItems || 0).toLocaleString('en-IN')} parts • {new Date(l.timestamp).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ type: 'ARCHIVE', id: l.listId, label: `${l.brand}: ${l.filename}` })}
                      className="px-3 py-2 bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border border-red-200 font-bold rounded-xl transition text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeSubTab === 'vault' && (
        <BackupCenter
          onDataRestored={() => {
            loadBackupsList();
            if (onRestoreSuccess) onRestoreSuccess();
          }}
        />
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Saved List / Backup"
        message={`Are you sure you want to permanently delete "${deleteTarget?.label}" from History & Rollback?`}
        confirmText={isDeleting ? 'Deleting...' : 'Yes, Delete'}
        cancelText="Cancel"
        type="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

    </div>
  );
}
