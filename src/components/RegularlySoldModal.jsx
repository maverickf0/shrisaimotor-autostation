import React, { useState } from 'react';
import { X, Star, Check, Tag, Package, Percent, RotateCcw } from 'lucide-react';
import { bulkSetRegularlySoldPricingApi } from '../api';
import ConfirmModal from './ConfirmModal';
import { backdropCloseProps } from '../utils/modalHelper';

export default function RegularlySoldModal({ isOpen, onClose, regularlySoldItemsCount, onSuccess }) {
  if (!isOpen) return null;

  const [mode, setMode] = useState('TIP_MARKUP');
  const [value, setValue] = useState(15);
  const [isSaving, setIsSaving] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (regularlySoldItemsCount === 0) {
      alert('You have not selected any products in your Store Regular List yet.');
      return;
    }
    setShowConfirm(true);
  };

  const executeSave = async () => {
    setIsSaving(true);
    try {
      const override = mode === 'RESET' ? null : { mode, value: Number(value) };
      const res = await bulkSetRegularlySoldPricingApi(override);
      if (res && res.success) {
        if (onSuccess) onSuccess();
        onClose();
      }
    } catch (err) {
      alert('Error updating Store Regular prices: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div {...backdropCloseProps(onClose)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-4 animate-pop">
      <div className="bg-white rounded-3xl shadow-elevated border border-slate-200/90 w-full max-w-xl overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-amber-950 via-slate-900 to-blue-950 px-8 py-6 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-amber-500 text-white rounded-2xl shadow-md shadow-amber-500/20">
              <Star className="w-6 h-6 fill-amber-300" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-white">Store Regular List Pricing</h2>
              <p className="text-xs text-amber-200/80 mt-0.5">
                Apply a pricing formula specifically to items in your Store Regular List
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="text-slate-400 hover:text-white p-2 rounded-xl hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-8 space-y-5 overflow-y-auto">
          
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="text-2xl">⭐</span>
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-amber-700 block">
                  Active Store Regular Products:
                </span>
                <span className="text-xl font-black text-amber-950 font-mono">
                  {regularlySoldItemsCount.toLocaleString('en-IN')} Products
                </span>
              </div>
            </div>
            <span className="text-xs text-amber-700 font-semibold max-w-[140px] text-right">
              Prices apply ONLY to these items
            </span>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-3">
              Choose Pricing Formula:
            </label>

            <div className="space-y-2.5 text-xs">
              
              <div 
                onClick={() => setMode('NDP_INCL_GST')}
                className={`p-3.5 rounded-2xl border-2 cursor-pointer transition flex items-center gap-3.5 ${
                  mode === 'NDP_INCL_GST' ? 'border-blue-600 bg-blue-50/50 text-blue-950 font-bold' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <Package className="w-5 h-5 text-blue-600 shrink-0" />
                <div>
                  <span className="block font-extrabold text-sm text-slate-900">1. NDP (with GST) + Profit %</span>
                  <span className="text-xs text-slate-500 font-normal">NDP already includes GST; adds Profit % onto NDP</span>
                </div>
              </div>

              <div 
                onClick={() => setMode('MRP_MARKUP')}
                className={`p-3.5 rounded-2xl border-2 cursor-pointer transition flex items-center gap-3.5 ${
                  mode === 'MRP_MARKUP' ? 'border-emerald-600 bg-emerald-50/50 text-emerald-950 font-bold' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <Tag className="w-5 h-5 text-emerald-600 shrink-0" />
                <div>
                  <span className="block font-extrabold text-sm text-slate-900">2. MRP + Profit % (No Extra GST)</span>
                  <span className="text-xs text-slate-500 font-normal">Calculates directly from printed MRP (GST already in MRP)</span>
                </div>
              </div>

              <div 
                onClick={() => setMode('TIP_MARKUP')}
                className={`p-3.5 rounded-2xl border-2 cursor-pointer transition flex items-center gap-3.5 ${
                  mode === 'TIP_MARKUP' ? 'border-indigo-600 bg-indigo-50/50 text-indigo-950 font-bold' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <Percent className="w-5 h-5 text-indigo-600 shrink-0" />
                <div>
                  <span className="block font-extrabold text-sm text-slate-900">3. Cost + GST + Profit %</span>
                  <span className="text-xs text-slate-500 font-normal">Adds GST to cost, then adds Profit %</span>
                </div>
              </div>

              <div 
                onClick={() => setMode('RESET')}
                className={`p-3.5 rounded-2xl border-2 cursor-pointer transition flex items-center gap-3.5 ${
                  mode === 'RESET' ? 'border-red-600 bg-red-50 text-red-950 font-bold' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <RotateCcw className="w-5 h-5 text-red-600 shrink-0" />
                <div>
                  <span className="block font-extrabold text-sm text-slate-900">Reset to Global Store Rule</span>
                  <span className="text-xs text-slate-500 font-normal">Removes custom overrides and uses Store Global Rule</span>
                </div>
              </div>

            </div>
          </div>

          {mode !== 'RESET' && (
            <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 flex items-center justify-between">
              <div>
                <span className="text-sm font-extrabold text-slate-900 block">
                  Profit Percentage:
                </span>
                <span className="text-xs text-slate-400">Applies to all Store Regular List items</span>
              </div>
              <div className="flex items-center gap-2 font-mono">
                <input
                  type="number"
                  step="0.5"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  className="w-24 px-4 py-2 bg-white border border-slate-300 rounded-xl text-xl font-bold text-center text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-sm"
                />
                <span className="text-base font-bold text-slate-600">%</span>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 border border-slate-300 rounded-xl font-bold text-slate-700 text-sm hover:bg-slate-100 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-7 py-3 bg-amber-600 hover:bg-amber-700 text-white font-extrabold rounded-2xl text-sm transition shadow-lg shadow-amber-600/30 flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Apply to {regularlySoldItemsCount} Regular Items</span>
            </button>
          </div>

        </form>

      </div>

      <ConfirmModal
        isOpen={showConfirm}
        title="Confirm Regular Store List Pricing"
        message={`Apply this pricing formula to all ${regularlySoldItemsCount} items in your Store Regular List?`}
        confirmText="Yes, Apply Formula"
        cancelText="Cancel"
        type="warning"
        onConfirm={() => {
          setShowConfirm(false);
          executeSave();
        }}
        onCancel={() => setShowConfirm(false)}
      />
    </div>
  );
}
