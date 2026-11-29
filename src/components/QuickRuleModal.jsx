import React, { useState } from 'react';
import { X, Check, Sliders, ArrowRight, AlertCircle } from 'lucide-react';
import { updateGlobalSettings } from '../api';
import {
  PRICING_MODES,
  normalizePricingMode,
  calculateItemPricingClient,
  formatExactCurrency
} from '../utils/pricing';
import ConfirmModal from './ConfirmModal';
import { backdropCloseProps } from '../utils/modalHelper';

export default function QuickRuleModal({ isOpen, onClose, currentSettings, onSettingsUpdated }) {
  if (!isOpen) return null;

  const [mode, setMode] = useState(normalizePricingMode(currentSettings?.calculationMode || 'TIP_MARKUP'));
  const [percent, setPercent] = useState(currentSettings?.defaultProfitPercent ?? 15);
  const [rounding, setRounding] = useState(currentSettings?.rounding || 'none');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);

  // Sample simulation item
  const sampleMrp = 150;
  const sampleNdp = 100;
  const sampleGst = '18%';

  const sim = calculateItemPricingClient(
    { ndp: sampleNdp, mrp: sampleMrp, gst: sampleGst },
    { calculationMode: mode, defaultProfitPercent: percent, rounding },
    null
  );

  const executeApply = async () => {
    setError('');
    setSaving(true);
    try {
      const updated = {
        ...currentSettings,
        calculationMode: mode,
        defaultProfitPercent: Number(percent),
        rounding
      };
      await updateGlobalSettings(updated);
      if (onSettingsUpdated) onSettingsUpdated(updated);
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to update settings');
    } finally {
      setSaving(false);
    }
  };

  const presetPercentages = [5, 10, 12, 15, 18, 20, 25];

  return (
    <div {...backdropCloseProps(onClose)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-pop">
      <div className="bg-white rounded-3xl shadow-elevated border border-slate-200/90 w-full max-w-xl overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Store Global Pricing Rule</h3>
              <p className="text-xs text-slate-500">NDP + GST = TIP • Changes recalculate all store parts</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-xl hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 overflow-y-auto">
          
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Active Global Rule Summary */}
          <div className="bg-zinc-900 text-white rounded-2xl p-4 text-xs flex items-center justify-between">
            <div>
              <span className="text-[10px] uppercase tracking-wider text-zinc-400 font-bold block">Currently Saved Rule</span>
              <span className="font-bold text-sm">
                {PRICING_MODES.find(m => m.id === normalizePricingMode(currentSettings?.calculationMode))?.label || 'TIP + Profit %'} @ {currentSettings?.defaultProfitPercent ?? 15}%
              </span>
            </div>
            <span className="px-2.5 py-1 bg-zinc-800 rounded-lg font-mono text-[11px] text-emerald-400 border border-zinc-700">
              {currentSettings?.rounding === 'none' ? 'Exact Price' : currentSettings?.rounding}
            </span>
          </div>

          {/* 3 Clean Pricing Modes */}
          <div>
            <label className="text-xs font-bold text-slate-600 uppercase tracking-wider block mb-2">
              1. Choose Store Pricing Formula:
            </label>
            <div className="space-y-2.5">
              {PRICING_MODES.map(m => (
                <div
                  key={m.id}
                  onClick={() => setMode(m.id)}
                  className={`p-3.5 rounded-2xl border-2 cursor-pointer transition flex items-start justify-between gap-2 ${
                    mode === m.id
                      ? 'border-blue-600 bg-blue-50/40 text-blue-950 font-bold'
                      : 'border-slate-200 hover:border-slate-300 text-slate-700'
                  }`}
                >
                  <div>
                    <div className="text-xs font-extrabold">{m.label}</div>
                    <p className="text-[11px] text-slate-500 font-normal mt-0.5">{m.description}</p>
                  </div>
                  {mode === m.id && <Check className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />}
                </div>
              ))}
            </div>
          </div>

          {/* Percentage Value */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                2. Profit Percentage:
              </label>
              <span className="text-base font-extrabold font-mono text-blue-700">
                {percent}%
              </span>
            </div>

            <div className="flex items-center gap-3">
              <input 
                type="range"
                min="0"
                max="100"
                step="0.5"
                value={percent}
                onChange={(e) => setPercent(Number(e.target.value))}
                className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
              />
              <input 
                type="number"
                min="0"
                max="200"
                step="0.5"
                value={percent}
                onChange={(e) => setPercent(Number(e.target.value))}
                className="w-20 px-3 py-1.5 border border-slate-300 rounded-xl text-center font-mono font-bold text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="flex items-center gap-1.5 mt-2.5 flex-wrap">
              <span className="text-[11px] text-slate-400 mr-1">Presets:</span>
              {presetPercentages.map(p => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPercent(p)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                    Number(percent) === p 
                      ? 'bg-blue-600 text-white shadow-2xs' 
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  {p}%
                </button>
              ))}
            </div>
          </div>

          {/* Live Preview Box */}
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 text-xs text-emerald-950 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div>
              <span className="font-extrabold uppercase tracking-wider text-[10px] text-emerald-800 block">
                Live Example (NDP ₹100 • MRP ₹150 • GST 18%)
              </span>
              <p className="text-xs font-semibold mt-0.5">
                {mode === 'NDP_INCL_GST' ? 'Purchase (Incl GST): ₹100' : `TIP (NDP+GST): ₹${formatExactCurrency(sim.tip)}`}
              </p>
            </div>
            <div className="text-right w-full sm:w-auto bg-white border border-emerald-200/80 px-3.5 py-2 rounded-xl">
              <div className="text-lg font-black text-emerald-800 font-mono">
                ₹{formatExactCurrency(sim.finalPriceWithTax)}
              </div>
              <div className="text-[10px] text-slate-500">
                Profit: +₹{formatExactCurrency(sim.profitAmount)} ({sim.profitPercentOnCost}%)
              </div>
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:text-slate-800 rounded-xl hover:bg-slate-200 transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => setShowConfirm(true)}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs rounded-xl shadow-md shadow-blue-600/20 flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer"
          >
            <span>{saving ? 'Applying...' : 'Update Global Rule'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

      </div>

      <ConfirmModal
        isOpen={showConfirm}
        title="Confirm Global Rule Change"
        message={`Apply "${PRICING_MODES.find(m => m.id === mode)?.shortLabel} @ ${percent}%" as your Store Global Rule?`}
        confirmText="Yes, Update All Parts"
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
