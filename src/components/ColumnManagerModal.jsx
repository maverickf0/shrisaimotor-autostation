import React, { useState, useEffect } from 'react';
import {
  X, Columns, ArrowUp, ArrowDown, Plus, Trash2, Check, GripVertical, RotateCcw
} from 'lucide-react';
import {
  DEFAULT_VISIBLE_COLUMNS,
  BUILT_IN_COLUMNS,
  getAllColumnDefinitions,
  getRawColumnOrderForBrand
} from '../utils/columns';
import { updateGlobalSettings } from '../api';
import { backdropCloseProps } from '../utils/modalHelper';

export default function ColumnManagerModal({
  isOpen,
  onClose,
  settings = {},
  selectedBrand = 'ALL',
  onSaved
}) {
  const [scope, setScope] = useState(selectedBrand !== 'ALL' ? selectedBrand : 'DEFAULT');
  const [activeOrder, setActiveOrder] = useState(DEFAULT_VISIBLE_COLUMNS);
  const [customCols, setCustomCols] = useState([]);
  const [newColName, setNewColName] = useState('');
  const [dragIdx, setDragIdx] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const initialScope = selectedBrand !== 'ALL' ? selectedBrand : 'DEFAULT';
      setScope(initialScope);
      setCustomCols(Array.isArray(settings?.customColumns) ? settings.customColumns : []);
      setActiveOrder(
        getRawColumnOrderForBrand(settings, initialScope === 'DEFAULT' ? 'ALL' : initialScope)
      );
      setNewColName('');
    }
  }, [isOpen, selectedBrand, settings]);

  if (!isOpen) return null;

  const handleScopeChange = (nextScope) => {
    setScope(nextScope);
    setActiveOrder(
      getRawColumnOrderForBrand(
        { ...settings, customColumns: customCols },
        nextScope === 'DEFAULT' ? 'ALL' : nextScope
      )
    );
  };

  const allDefs = getAllColumnDefinitions({ customColumns: customCols });
  const defMap = new Map(allDefs.map(c => [c.id, c]));

  const visibleDefs = activeOrder.map(id => defMap.get(id)).filter(Boolean);
  const hiddenDefs = allDefs.filter(c => !activeOrder.includes(c.id));

  const moveColumn = (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= activeOrder.length) return;
    const next = [...activeOrder];
    const tmp = next[idx];
    next[idx] = next[target];
    next[target] = tmp;
    setActiveOrder(next);
  };

  const handleDragStart = (idx) => setDragIdx(idx);
  const handleDrop = (dropIdx) => {
    if (dragIdx === null || dragIdx === dropIdx) {
      setDragIdx(null);
      return;
    }
    const next = [...activeOrder];
    const [moved] = next.splice(dragIdx, 1);
    next.splice(dropIdx, 0, moved);
    setActiveOrder(next);
    setDragIdx(null);
  };

  const removeColumn = (colId) => {
    if (activeOrder.length <= 1) return;
    setActiveOrder(prev => prev.filter(id => id !== colId));
  };

  const addColumnToOrder = (colId) => {
    if (!activeOrder.includes(colId)) {
      setActiveOrder(prev => [...prev, colId]);
    }
  };

  const handleCreateCustomColumn = (e) => {
    e.preventDefault();
    const label = newColName.trim();
    if (!label) return;
    const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const id = `custom_${slug || Date.now()}`;
    if (!customCols.some(c => c.id === id) && !BUILT_IN_COLUMNS.some(b => b.id === id)) {
      setCustomCols(prev => [...prev, { id, label }]);
    }
    if (!activeOrder.includes(id)) {
      setActiveOrder(prev => [...prev, id]);
    }
    setNewColName('');
  };

  const handleDeleteCustomDefinition = (colId) => {
    setCustomCols(prev => prev.filter(c => c.id !== colId));
    setActiveOrder(prev => prev.filter(id => id !== colId));
  };

  const handleResetToDefault = async () => {
    if (scope !== 'DEFAULT') {
      const nextBrandCols = { ...(settings?.brandColumns || {}) };
      delete nextBrandCols[scope];
      setIsSaving(true);
      try {
        await updateGlobalSettings({
          ...settings,
          customColumns: customCols,
          brandColumns: nextBrandCols
        });
        if (onSaved) onSaved();
        onClose();
      } finally {
        setIsSaving(false);
      }
    } else {
      setActiveOrder([...DEFAULT_VISIBLE_COLUMNS]);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const nextSettings = {
        ...settings,
        customColumns: customCols,
        defaultColumns: scope === 'DEFAULT'
          ? activeOrder
          : (settings?.defaultColumns || DEFAULT_VISIBLE_COLUMNS),
        brandColumns: {
          ...(settings?.brandColumns || {}),
          ...(scope !== 'DEFAULT' ? { [scope]: activeOrder } : {})
        }
      };
      await updateGlobalSettings(nextSettings);
      if (onSaved) onSaved();
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div {...backdropCloseProps(onClose)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 animate-pop">
      <div className="bg-white rounded-3xl shadow-elevated border border-slate-200 w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">

        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center">
              <Columns className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Customize List Columns</h3>
              <p className="text-xs text-slate-500">Add, remove, or reorder columns globally or per brand (e.g. Warranty for Exide).</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 text-xs">

          {/* Layout Scope Switch */}
          <div className="bg-blue-50/60 border border-blue-200 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-bold text-slate-800 block">Applying Columns To:</span>
              <span className="text-[11px] text-slate-500">
                Each brand can have its own columns (e.g. Exide keeps Warranty; other brands stay compact).
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {selectedBrand !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => handleScopeChange(selectedBrand)}
                  className={`px-3 py-1.5 rounded-xl font-bold border transition cursor-pointer ${
                    scope === selectedBrand
                      ? 'bg-blue-600 text-white border-blue-700'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  {selectedBrand} Only
                </button>
              )}
              <button
                type="button"
                onClick={() => handleScopeChange('DEFAULT')}
                className={`px-3 py-1.5 rounded-xl font-bold border transition cursor-pointer ${
                  scope === 'DEFAULT'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                Default (All Brands)
              </button>
            </div>
          </div>

          {/* Active Ordered Columns */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-slate-800 uppercase tracking-wider text-[11px]">
                Visible Columns (Left to Right Order — Drag or Use Arrows)
              </span>
              <span className="text-[11px] font-mono text-slate-500">{visibleDefs.length} active</span>
            </div>

            <div className="space-y-1.5">
              {visibleDefs.map((col, idx) => (
                <div
                  key={col.id}
                  draggable
                  onDragStart={() => handleDragStart(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDrop(idx)}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border transition bg-white ${
                    dragIdx === idx ? 'border-blue-500 bg-blue-50/40' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <GripVertical className="w-3.5 h-3.5 text-slate-400 cursor-grab shrink-0" />
                    <span className="font-mono text-[10px] font-bold text-slate-400 w-4">{idx + 1}.</span>
                    <span className="font-bold text-slate-900 truncate">{col.label}</span>
                    {col.isCustom && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                        Custom
                      </span>
                    )}
                    {col.ownerOnly && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                        Owner Only
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveColumn(idx, -1)}
                      disabled={idx === 0}
                      className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded disabled:opacity-30 cursor-pointer"
                      title="Move Left / Up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveColumn(idx, 1)}
                      disabled={idx === visibleDefs.length - 1}
                      className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded disabled:opacity-30 cursor-pointer"
                      title="Move Right / Down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeColumn(col.id)}
                      disabled={visibleDefs.length <= 1}
                      className="p-1 text-red-500 hover:text-red-700 hover:bg-red-50 rounded disabled:opacity-30 cursor-pointer ml-1"
                      title="Remove column from list"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Add Available Columns */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <span className="font-extrabold text-slate-800 uppercase tracking-wider text-[11px] block">
              Add Column to List
            </span>
            {hiddenDefs.length === 0 ? (
              <p className="text-[11px] text-slate-400">All available columns are currently visible.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {hiddenDefs.map(col => (
                  <div key={col.id} className="inline-flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
                    <button
                      type="button"
                      onClick={() => addColumnToOrder(col.id)}
                      className="font-bold text-slate-800 hover:text-blue-700 flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3 text-blue-600" />
                      <span>{col.label}</span>
                    </button>
                    {col.isCustom && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomDefinition(col.id)}
                        className="text-slate-400 hover:text-red-600 ml-1 cursor-pointer"
                        title="Delete custom column permanently"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Create New Custom Column */}
          <form onSubmit={handleCreateCustomColumn} className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2">
            <label className="font-bold text-slate-800 block">
              + Create Custom Column (e.g. Capacity Ah, Series, Rack No):
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Type column name..."
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                className="flex-1 bg-white border border-slate-300 rounded-xl px-3 py-1.5 font-medium text-slate-900 focus:outline-none focus:border-blue-600"
              />
              <button
                type="submit"
                disabled={!newColName.trim()}
                className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-bold rounded-xl cursor-pointer flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          </form>

        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
          <button
            type="button"
            onClick={handleResetToDefault}
            disabled={isSaving}
            className="px-3 py-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-xl flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{scope !== 'DEFAULT' ? `Use Default for ${scope}` : 'Reset Default'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200/60 rounded-xl cursor-pointer">
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Saving...' : 'Save Columns'}</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
