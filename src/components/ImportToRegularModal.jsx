import React, { useState, useEffect } from 'react';
import { X, Star, Tag, Check, Percent } from 'lucide-react';
import { applyBracketToRegularApi } from '../api';
import {
  PRICING_MODES,
  DEFAULT_PROFIT_BRACKETS,
  normalizePricingMode
} from '../utils/pricing';
import ConfirmModal from './ConfirmModal';
import { backdropCloseProps } from '../utils/modalHelper';

export default function ImportToRegularModal({
  isOpen,
  partCodes = [],
  initialBrand = '',
  existingBrands = [],
  settings = {},
  onClose,
  onSuccess
}) {
  const presets = Array.isArray(settings?.profitBrackets) && settings.profitBrackets.length > 0
    ? Array.from(new Set(settings.profitBrackets.map(b => Number(b.profitPercent)))).sort((a, b) => a - b)
    : DEFAULT_PROFIT_BRACKETS.map(b => b.profitPercent);

  const [selectedBrand, setSelectedBrand] = useState(initialBrand || 'KEEP_EXISTING');
  const [customBrand, setCustomBrand] = useState('');
  const [formulaMode, setFormulaMode] = useState('TIP_MARKUP'); // 'NDP_INCL_GST', 'TIP_MARKUP', 'MRP_MARKUP'
  const [profitPercent, setProfitPercent] = useState(15);
  const [isSaving, setIsSaving] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedBrand(initialBrand || 'KEEP_EXISTING');
      setCustomBrand('');
      setFormulaMode(normalizePricingMode(settings?.calculationMode || 'TIP_MARKUP'));
      setProfitPercent(presets[0] ?? 15);
    }
  }, [isOpen, initialBrand]);

  if (!isOpen || partCodes.length === 0) return null;

  const resolvedBrand = selectedBrand === 'KEEP_EXISTING'
    ? null
    : selectedBrand === 'CUSTOM'
      ? (customBrand.trim() || null)
      : selectedBrand;

  const executeApply = async () => {
    setIsSaving(true);
    try {
      const override = {
        mode: formulaMode,
        value: Number(profitPercent) || 0,
        bracketName: `${Number(profitPercent) || 0}%`
      };
      await applyBracketToRegularApi(partCodes, resolvedBrand, override);
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      alert('Error adding to Store Regular List: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const modeLabel = PRICING_MODES.find(m => m.id === formulaMode)?.label || formulaMode;

  return (
    <div {...backdropCloseProps(onClose)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4 animate-pop">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="bg-slate-900 px-6 py-4 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center">
              <Star className="w-5 h-5 fill-amber-200" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-white">
                Add {partCodes.length === 1 ? partCodes[0] : `${partCodes.length} Products`} to Regular List
              </h3>
              <p className="text-[11px] text-slate-400">
                Choose brand, pricing formula, and profit percentage
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs">
          
          {/* 1. Brand */}
          <div className="space-y-1.5">
            <label className="font-bold text-slate-800 flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-blue-600" />
              <span>1. Brand:</span>
            </label>
            <select
              value={selectedBrand}
              onChange={(e) => setSelectedBrand(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900 focus:outline-none focus:border-blue-600"
            >
              <option value="KEEP_EXISTING">Keep Existing Product Brand</option>
              {existingBrands.map(b => (
                <option key={b} value={b}>{b}</option>
              ))}
              <option value="CUSTOM">+ Custom Brand...</option>
            </select>

            {selectedBrand === 'CUSTOM' && (
              <input
                type="text"
                placeholder="Type brand name (e.g. Bajaj, Hero)"
                value={customBrand}
                onChange={(e) => setCustomBrand(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-blue-400 rounded-xl font-semibold text-slate-900"
              />
            )}
          </div>

          {/* 2. Simple Formula Selector (No Jargon!) */}
          <div className="space-y-2">
            <label className="font-bold text-slate-800 block">2. Choose Pricing Formula:</label>
            <div className="space-y-2">
              {PRICING_MODES.map(m => (
                <div
                  key={m.id}
                  onClick={() => setFormulaMode(m.id)}
                  className={`p-3 rounded-xl border-2 cursor-pointer transition flex items-start justify-between ${
                    formulaMode === m.id
                      ? 'border-blue-600 bg-blue-50/50 text-blue-950 font-bold'
                      : 'border-slate-200 hover:border-slate-300 text-slate-700'
                  }`}
                >
                  <div>
                    <div className="font-extrabold">{m.label}</div>
                    <div className="text-[11px] text-slate-500 font-normal mt-0.5">{m.description}</div>
                  </div>
                  {formulaMode === m.id && <Check className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />}
                </div>
              ))}
            </div>
          </div>

          {/* 3. Profit Percentage */}
          <div className="space-y-2.5 bg-slate-50 border border-slate-200 rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <label className="font-bold text-slate-800 flex items-center gap-1.5">
                <Percent className="w-3.5 h-3.5 text-emerald-600" />
                <span>3. Choose Profit Percentage:</span>
              </label>
              <div className="flex items-center gap-1 font-mono">
                <input
                  type="number"
                  step="0.5"
                  value={profitPercent}
                  onChange={(e) => setProfitPercent(e.target.value)}
                  className="w-20 px-2.5 py-1.5 bg-white border border-slate-300 rounded-xl text-center font-bold text-sm text-slate-900 focus:outline-none focus:border-blue-600"
                />
                <span className="font-bold text-slate-700">%</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {presets.map(pct => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setProfitPercent(pct)}
                  className={`px-3 py-1.5 rounded-xl font-mono font-bold transition cursor-pointer border ${
                    Number(profitPercent) === pct
                      ? 'bg-emerald-600 text-white border-emerald-700 shadow-2xs'
                      : 'bg-white hover:bg-emerald-50 text-slate-700 border-slate-300'
                  }`}
                >
                  +{pct}%
                </button>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => setShowConfirm(true)}
              className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-extrabold rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>Add to Regular List</span>
            </button>
          </div>

        </div>
      </div>

      <ConfirmModal
        isOpen={showConfirm}
        title="Confirm Add to Store Regular List"
        message={`Add ${partCodes.length} product(s) to Store Regular List using "${modeLabel}" with +${profitPercent}% profit?`}
        confirmText="Yes, Add"
        cancelText="Cancel"
        type="primary"
        onConfirm={() => {
          setShowConfirm(false);
          executeApply();
        }}
        onCancel={() => setShowConfirm(false)}
      />
    </div>
  );
}
