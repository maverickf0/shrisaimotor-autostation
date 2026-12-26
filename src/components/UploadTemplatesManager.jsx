import React, { useState, useEffect } from 'react';
import { BookmarkCheck, Trash2, Edit3, Check, X, RefreshCw, UploadCloud } from 'lucide-react';
import {
  getUploadTemplatesApi,
  saveUploadTemplateApi,
  deleteUploadTemplateApi
} from '../api';
import { DEFAULT_TAX_SLABS } from '../utils/pricing';

export default function UploadTemplatesManager({ settings = {}, onUpdated }) {
  const taxSlabs = Array.isArray(settings?.taxSlabs) && settings.taxSlabs.length > 0
    ? settings.taxSlabs
    : DEFAULT_TAX_SLABS;

  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await getUploadTemplatesApi();
      setTemplates(res?.templates || []);
    } catch {
      setTemplates([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const flash = (text) => {
    setMsg(text);
    setTimeout(() => setMsg(m => (m === text ? '' : m)), 2800);
  };

  const startEdit = (tpl) => {
    setEditingId(tpl.id);
    setDraft({ ...tpl });
  };

  const handleSaveEdit = async () => {
    if (!draft || !String(draft.name || '').trim()) return;
    setSaving(true);
    try {
      const res = await saveUploadTemplateApi({
        ...draft,
        name: String(draft.name).trim(),
        brand: String(draft.brand || draft.uploadBrand || 'Custom').trim()
      });
      if (res?.success) {
        setTemplates(res.templates || []);
        setEditingId(null);
        setDraft(null);
        flash(`Updated "${draft.name.trim()}"`);
        if (onUpdated) onUpdated();
      }
    } catch (err) {
      alert('Failed to update template: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (tpl) => {
    if (!window.confirm(`Delete saved upload template "${tpl.name}"?`)) return;
    try {
      const res = await deleteUploadTemplateApi(tpl.id);
      if (res?.success) {
        setTemplates(res.templates || []);
        if (editingId === tpl.id) {
          setEditingId(null);
          setDraft(null);
        }
        flash(`Deleted "${tpl.name}"`);
        if (onUpdated) onUpdated();
      }
    } catch (err) {
      alert('Failed to delete template: ' + err.message);
    }
  };

  const describeColumnMap = (cm = {}) => {
    const labels = [
      ['partCode', 'Part #'],
      ['description', 'Desc'],
      ['ndp', 'Cost/NDP'],
      ['mrp', 'MRP/RCP'],
      ['gst', 'GST'],
      ['hsn', 'HSN'],
      ['warranty', 'Warranty'],
      ['oldSku', 'Old SKU']
    ];
    return labels
      .filter(([k]) => Number(cm?.[k]) >= 0)
      .map(([k, lbl]) => `${lbl}: Col ${Number(cm[k]) + 1}`)
      .join(' • ');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
        <div>
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <BookmarkCheck className="w-4 h-4 text-emerald-700" />
            <span>Saved Brand Upload Templates</span>
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Rename, update GST %, toggle &ldquo;Cost includes GST&rdquo;, or delete templates saved from <strong>Upload Supplier List</strong>.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {msg && (
        <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 font-bold flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600" />
          <span>{msg}</span>
        </div>
      )}

      {loading ? (
        <div className="py-10 text-center text-slate-400">Loading saved templates...</div>
      ) : templates.length === 0 ? (
        <div className="bg-slate-50 border border-dashed border-slate-300 rounded-2xl p-8 text-center space-y-2">
          <UploadCloud className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="font-bold text-slate-800">No saved upload templates yet</div>
          <p className="text-[11px] text-slate-500 max-w-md mx-auto">
            Open <strong>Price Book &amp; Lists → Upload Supplier List</strong>, upload a brand PDF/Excel (like BKT), match its columns once, and click <strong>Save as Template</strong>. It will appear here for easy editing anytime.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {templates.map(tpl => {
            const isEditing = editingId === tpl.id && draft;
            const gstLabel = String(tpl.gstMode || 'AUTO').startsWith('FIXED:')
              ? `Fixed ${tpl.gstMode.replace('FIXED:', '')}`
              : 'Auto from sheet';

            return (
              <div key={tpl.id} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-2xs">
                {!isEditing ? (
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-black text-slate-900">{tpl.name}</span>
                        <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 font-bold text-[11px]">
                          {tpl.brand || tpl.uploadBrand}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full font-bold text-[11px] border ${
                          tpl.ndpAlreadyInclGst
                            ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                            : 'bg-amber-50 text-amber-900 border-amber-200'
                        }`}>
                          {tpl.ndpAlreadyInclGst ? 'Cost Incl. GST' : 'Cost Excl. GST'}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-900 border border-purple-200 font-mono font-bold text-[11px]">
                          GST: {gstLabel}
                        </span>
                        {tpl.useCompositePartCode && (
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 font-bold text-[11px]">
                            Auto-Key
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] font-mono text-slate-600">
                        {describeColumnMap(tpl.columnMap) || 'No column mapping saved'}
                      </div>

                      {tpl.headerSignature && (
                        <div className="text-[11px] text-slate-400 truncate max-w-2xl" title={tpl.headerSignature}>
                          Matches headers: <span className="font-mono">{tpl.headerSignature}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(tpl)}
                        className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(tpl)}
                        aria-label={`Delete template ${tpl.name}`}
                        className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-xl border border-slate-200 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Template Name</label>
                        <input
                          type="text"
                          value={draft.name}
                          onChange={(e) => setDraft(d => ({ ...d, name: e.target.value }))}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Brand Name</label>
                        <input
                          type="text"
                          value={draft.brand || ''}
                          onChange={(e) => setDraft(d => ({ ...d, brand: e.target.value }))}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Default GST Mode</label>
                        <select
                          value={draft.gstMode || 'AUTO'}
                          onChange={(e) => setDraft(d => ({ ...d, gstMode: e.target.value }))}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900"
                        >
                          <option value="AUTO">Auto-read GST column from sheet</option>
                          {taxSlabs.map(slab => (
                            <option key={slab} value={`FIXED:${slab}`}>Fixed {slab} GST (when sheet has no GST column)</option>
                          ))}
                        </select>
                      </div>
                      <div className="flex flex-col justify-end gap-2 pb-1">
                        <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(draft.ndpAlreadyInclGst)}
                            onChange={(e) => setDraft(d => ({ ...d, ndpAlreadyInclGst: e.target.checked }))}
                            className="w-4 h-4 rounded text-emerald-600"
                          />
                          <span>Supplier cost (NDP / Landing) already includes GST</span>
                        </label>
                        <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(draft.useCompositePartCode)}
                            onChange={(e) => setDraft(d => ({ ...d, useCompositePartCode: e.target.checked }))}
                            className="w-4 h-4 rounded text-blue-600"
                          />
                          <span>Use Auto-Key / Composite Part # (for tyre lists without SKU)</span>
                        </label>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => { setEditingId(null); setDraft(null); }}
                        className="px-3.5 py-1.5 bg-white border border-slate-300 rounded-xl font-bold text-slate-600 flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" /> Cancel
                      </button>
                      <button
                        type="button"
                        disabled={saving || !String(draft.name || '').trim()}
                        onClick={handleSaveEdit}
                        className="px-4 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
