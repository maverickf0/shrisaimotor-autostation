import React, { useState, useEffect } from 'react';
import { X, ArrowRight, RefreshCw, AlertCircle, Check, Trash2, Search, GitFork } from 'lucide-react';
import { recordPartSupersessionApi, fetchPartSupersessionsApi, deletePartSupersessionApi } from '../api';
import ConfirmModal from './ConfirmModal';
import { backdropCloseProps } from '../utils/modalHelper';

export default function SupersessionModal({ isOpen, onClose, allProducts = {}, onMappingUpdated, initialOldCode = '', initialNewCode = '' }) {
  if (!isOpen) return null;

  const [oldCode, setOldCode] = useState(initialOldCode);
  const [newCode, setNewCode] = useState(initialNewCode);
  const [reason, setReason] = useState('Supplier part number update');
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [pendingDeleteCode, setPendingDeleteCode] = useState(null);

  useEffect(() => {
    loadSupersessions();
  }, []);

  const loadSupersessions = async () => {
    setLoading(true);
    try {
      const res = await fetchPartSupersessionsApi();
      if (res && res.success) {
        setRecords(res.history || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const cleanOld = oldCode.trim().toUpperCase();
    const cleanNew = newCode.trim().toUpperCase();

    if (!cleanOld || !cleanNew) {
      setError('Please provide both the earlier and the new part number.');
      return;
    }

    if (cleanOld === cleanNew) {
      setError('Earlier part number and new part number cannot be the same.');
      return;
    }

    setSaving(true);
    try {
      await recordPartSupersessionApi(cleanOld, cleanNew, reason);
      setSuccessMsg(`Part mapping saved: ${cleanOld} → ${cleanNew}`);
      setOldCode('');
      setNewCode('');
      await loadSupersessions();
      if (onMappingUpdated) onMappingUpdated();
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setError(err.message || 'Failed to save part mapping');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (recordOldCode) => {
    setPendingDeleteCode(recordOldCode);
  };

  const executeDeleteMapping = async () => {
    if (!pendingDeleteCode) return;
    try {
      await deletePartSupersessionApi(pendingDeleteCode);
      setPendingDeleteCode(null);
      await loadSupersessions();
      if (onMappingUpdated) onMappingUpdated();
    } catch (err) {
      alert('Error removing mapping: ' + err.message);
    }
  };

  const filteredRecords = records.filter(r => 
    r.oldPartCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
    r.newPartCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (r.description && r.description.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const matchedOldProd = allProducts[oldCode.trim().toUpperCase()];
  const matchedNewProd = allProducts[newCode.trim().toUpperCase()];

  return (
    <div {...backdropCloseProps(onClose)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-pop">
      <div className="bg-white rounded-3xl shadow-elevated border border-slate-200/90 w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Modal Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <GitFork className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                SKU Revisions & Old SKU Merging
              </h3>
              <p className="text-xs text-slate-500">
                Merges Old SKU into the single Updated SKU with an "Old SKU" tag (no duplicates on search)
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-xl hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-bold flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Form: Add New Mapping */}
          <form onSubmit={handleSave} className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4.5 space-y-4">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
              + Map Part Number Change
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="text-[11px] font-bold text-slate-500 uppercase block mb-1">
                  Earlier / Old Part Number:
                </label>
                <input
                  type="text"
                  placeholder="e.g. A50051800R"
                  value={oldCode}
                  onChange={(e) => setOldCode(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 focus:border-blue-600 rounded-xl text-sm font-mono font-bold text-slate-900 focus:outline-none"
                />
                {matchedOldProd && (
                  <p className="text-[11px] text-emerald-700 mt-1 truncate">
                    ✓ Found: {matchedOldProd.description} (MRP: ₹{matchedOldProd.mrp})
                  </p>
                )}
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-500 uppercase block mb-1">
                  Replaced by / New Part Number:
                </label>
                <input
                  type="text"
                  placeholder="e.g. A50051801R"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 focus:border-blue-600 rounded-xl text-sm font-mono font-bold text-slate-900 focus:outline-none"
                />
                {matchedNewProd && (
                  <p className="text-[11px] text-emerald-700 mt-1 truncate">
                    ✓ Found: {matchedNewProd.description} (MRP: ₹{matchedNewProd.mrp})
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
              <input
                type="text"
                placeholder="Notes / Reason (e.g. Redesigned bracket by MG 2026)"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full sm:flex-1 px-3 py-2 bg-white border border-slate-300 focus:border-blue-600 rounded-xl text-xs text-slate-700 focus:outline-none"
              />
              <button
                type="submit"
                disabled={saving}
                className="w-full sm:w-auto px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs rounded-xl shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <span>{saving ? 'Saving...' : 'Link Part Revision'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>

          {/* List of Tracked Part Revisions */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Part Number Change Registry ({records.length})
              </span>

              {records.length > 3 && (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    placeholder="Search revisions..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-7 pr-3 py-1 bg-slate-100 rounded-lg text-xs font-medium text-slate-800 focus:outline-none w-44"
                  />
                </div>
              )}
            </div>

            {loading ? (
              <div className="py-8 text-center text-slate-400">
                <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" />
                <span className="text-xs">Loading revisions...</span>
              </div>
            ) : filteredRecords.length === 0 ? (
              <div className="py-8 text-center border-2 border-dashed border-slate-200 rounded-2xl text-slate-400 text-xs">
                {searchTerm ? 'No revisions match your search.' : 'No part revisions tracked yet. Use the form above to link an earlier part number to its replacement.'}
              </div>
            ) : (
              <div className="border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden text-xs">
                {filteredRecords.map((r) => (
                  <div key={r.id || r.oldPartCode} className="p-3 hover:bg-slate-50 flex items-center justify-between gap-3 transition">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-500 line-through bg-slate-100 px-2 py-0.5 rounded">
                          {r.oldPartCode}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-blue-500" />
                        <span className="font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                          {r.newPartCode}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {new Date(r.date).toLocaleDateString('en-IN')}
                        </span>
                      </div>
                      <p className="text-slate-700 font-semibold truncate max-w-md">
                        {r.description}
                      </p>
                      {r.reason && (
                        <p className="text-[11px] text-slate-400 italic">
                          "{r.reason}"
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDelete(r.oldPartCode)}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition cursor-pointer"
                      title="Delete this mapping"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>Searching either the old or new part code in the catalog will locate the product.</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 font-bold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition cursor-pointer"
          >
            Close
          </button>
        </div>

      </div>

      <ConfirmModal
        isOpen={Boolean(pendingDeleteCode)}
        title="Remove Old SKU Mapping"
        message={`Remove Old SKU revision mapping for "${pendingDeleteCode}"?`}
        confirmText="Yes, Remove Mapping"
        cancelText="Cancel"
        type="danger"
        onConfirm={executeDeleteMapping}
        onCancel={() => setPendingDeleteCode(null)}
      />
    </div>
  );
}
