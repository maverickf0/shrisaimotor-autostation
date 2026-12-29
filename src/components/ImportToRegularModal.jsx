import React, { useState, useEffect, useMemo } from 'react';
import { X, Star, Tag, Check, Sparkles } from 'lucide-react';
import { applyBracketToRegularApi } from '../api';
import {
  PRICING_MODES,
  DEFAULT_PROFIT_BRACKETS,
  normalizePricingMode,
  resolveBrandRule,
  calculateItemPricingClient,
  formatExactCurrency
} from '../utils/pricing';
import ConfirmModal from './ConfirmModal';
import PricingRulePicker from './PricingRulePicker';
import { backdropCloseProps } from '../utils/modalHelper';

export default function ImportToRegularModal({
  isOpen,
  partCodes = [],
  initialBrand = '',
  existingBrands = [],
  products = {},
  settings = {},
  onClose,
  onSuccess
}) {
  const presets = Array.isArray(settings?.profitBrackets) && settings.profitBrackets.length > 0
    ? Array.from(new Set(settings.profitBrackets.map(b => Number(b.profitPercent)))).sort((a, b) => a - b)
    : DEFAULT_PROFIT_BRACKETS.map(b => b.profitPercent);

  const [selectedBrand, setSelectedBrand] = useState(initialBrand || 'KEEP_EXISTING');
  const [customBrand, setCustomBrand] = useState('');
  const [formulaMode, setFormulaMode] = useState('TIP_MARKUP');
  const [profitPercent, setProfitPercent] = useState(15);
  const [saveAsBrandRule, setSaveAsBrandRule] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const sampleProduct = useMemo(() => {
    const firstCode = String(partCodes[0] || '').trim().toUpperCase();
    return products?.[firstCode] || Object.values(products || {}).find(p => String(p?.partCode || '').toUpperCase() === firstCode) || null;
  }, [partCodes, products]);

  const effectivePreviewBrand = selectedBrand === 'KEEP_EXISTING'
    ? (initialBrand || sampleProduct?.brand || 'MG India')
    : selectedBrand === 'CUSTOM'
      ? (customBrand.trim() || sampleProduct?.brand || 'MG India')
      : selectedBrand;

  const existingBrandRule = useMemo(
    () => resolveBrandRule(settings, effectivePreviewBrand),
    [settings, effectivePreviewBrand]
  );

  useEffect(() => {
    if (isOpen) {
      const startBrand = initialBrand || sampleProduct?.brand || 'KEEP_EXISTING';
      setSelectedBrand(initialBrand || 'KEEP_EXISTING');
      setCustomBrand('');
      const existingOv = sampleProduct?.pricingOverride;
      if (partCodes.length === 1 && existingOv?.mode && existingOv.mode !== 'GLOBAL') {
        // Keep the selling rule the user already set on this Master item instead of overwriting it!
        setFormulaMode(normalizePricingMode(existingOv.mode));
        setProfitPercent(Number(existingOv.value) || 0);
      } else {
        const bRule = resolveBrandRule(settings, startBrand === 'KEEP_EXISTING' ? (sampleProduct?.brand || 'MG India') : startBrand);
        setFormulaMode(normalizePricingMode(bRule?.mode || settings?.calculationMode || 'TIP_MARKUP'));
        setProfitPercent(bRule ? (Number(bRule.profitPercent) || 0) : (presets[0] ?? 15));
      }
      // Default OFF so moving one item never accidentally overwrites other Regular items' brand rule!
      setSaveAsBrandRule(false);
      setShowConfirm(false);
    }
  }, [isOpen, initialBrand, sampleProduct?.partCode, partCodes.length, settings?.calculationMode]);

  if (!isOpen || partCodes.length === 0) return null;

  const resolvedBrand = selectedBrand === 'KEEP_EXISTING'
    ? null
    : selectedBrand === 'CUSTOM'
      ? (customBrand.trim() || null)
      : selectedBrand;

  const isPercentageMode = !['FIXED_PRICE', 'FIXED_PROFIT', 'MRP_MARKUP_RS'].includes(formulaMode);

  const previewResult = sampleProduct
    ? calculateItemPricingClient(
        { ...sampleProduct, brand: effectivePreviewBrand },
        settings,
        { mode: formulaMode, value: Number(profitPercent) || 0 }
      )
    : null;

  const executeApply = async () => {
    setIsSaving(true);
    try {
      const override = {
        mode: formulaMode,
        value: Number(profitPercent) || 0,
        bracketName: isPercentageMode ? `${Number(profitPercent) || 0}%` : undefined
      };
      await applyBracketToRegularApi(
        partCodes,
        resolvedBrand,
        override,
        Boolean(saveAsBrandRule && isPercentageMode)
      );
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      alert('Error adding to Store Regular List: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const modeLabel = PRICING_MODES.find(m => m.id === formulaMode)?.shortLabel
    || (formulaMode === 'FIXED_PROFIT' ? 'Cost + ₹' : formulaMode === 'MRP_MARKUP_RS' ? 'MRP + ₹' : formulaMode === 'FIXED_PRICE' ? 'Fixed ₹' : formulaMode);

  return (
    <div {...backdropCloseProps(onClose)} className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/65 p-4 animate-pop">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-slate-900 px-6 py-3.5 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
              <Star className="w-5 h-5 fill-amber-200" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-white">
                Add {partCodes.length === 1 ? partCodes[0] : `${partCodes.length} Products`} to Regular Store
              </h3>
              <p className="text-[11px] text-slate-300">
                Choose brand &amp; selling rule — live rate updates below
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close import modal" className="text-slate-300 hover:text-white p-1 rounded-lg cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body — compact so live preview ALWAYS fits on screen without scrolling */}
        <div className="p-5 overflow-y-auto space-y-3.5 text-xs">
          {/* 1. Brand */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-extrabold text-slate-800 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-blue-600" />
                <span>1. Brand</span>
              </label>
              {existingBrandRule && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200">
                  Saved Rule: {['MRP_MARKUP_RS', 'FIXED_PROFIT', 'FIXED_PRICE'].includes(existingBrandRule.mode) ? `₹${existingBrandRule.profitPercent}` : `${existingBrandRule.profitPercent}%`}
                </span>
              )}
            </div>
            <select
              value={selectedBrand}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedBrand(val);
                const nextBrand = val === 'KEEP_EXISTING' ? (initialBrand || sampleProduct?.brand || '') : val;
                const rule = nextBrand && val !== 'CUSTOM' ? resolveBrandRule(settings, nextBrand) : null;
                if (rule) {
                  setFormulaMode(normalizePricingMode(rule.mode));
                  setProfitPercent(Number(rule.profitPercent) || 0);
                }
              }}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900"
            >
              <option value="KEEP_EXISTING">
                Keep Existing ({initialBrand || sampleProduct?.brand || 'Brand'})
              </option>
              {existingBrands.map(b => (
                <option key={b} value={b}>{b}</option>
              ))}
              <option value="CUSTOM">+ Custom Brand...</option>
            </select>

            {selectedBrand === 'CUSTOM' && (
              <input
                type="text"
                placeholder="Type brand name (e.g. BKT, Bajaj)"
                value={customBrand}
                onChange={(e) => setCustomBrand(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-blue-400 rounded-xl font-semibold text-slate-900"
              />
            )}
          </div>

          {/* 2. Unified Compact Formula Picker */}
          <div className="space-y-1.5">
            <label className="font-extrabold text-slate-800 block">2. Selling Price Rule</label>
            <PricingRulePicker
              mode={formulaMode}
              value={profitPercent}
              onChangeMode={setFormulaMode}
              onChangeValue={setProfitPercent}
              presets={presets}
              costIncludesGst={formulaMode === 'NDP_INCL_GST' || Boolean(sampleProduct?.ndpIncludesGst)}
              hasCost={Number(sampleProduct?.ndp) > 0}
              hasMrp={Number(sampleProduct?.mrp) > 0}
              onPickFixedPrice={() => {
                if (sampleProduct && previewResult) setProfitPercent(Math.round(previewResult.finalPriceWithTax));
              }}
            />
          </div>

          {isPercentageMode && (
            <label className="flex items-start gap-2 bg-blue-50/60 border border-blue-200 rounded-xl px-3 py-2 font-semibold text-blue-950 cursor-pointer">
              <input
                type="checkbox"
                checked={saveAsBrandRule}
                onChange={(e) => setSaveAsBrandRule(e.target.checked)}
                className="w-4 h-4 mt-0.5 text-blue-600 rounded cursor-pointer"
              />
              <span>
                Save as <strong>{effectivePreviewBrand}</strong> brand rule <span className="text-[11px] font-normal text-slate-600">(auto-applies to future price uploads)</span>
              </span>
            </label>
          )}

          {/* Live 2-Stage Preview — ALWAYS visible */}
          {previewResult && (
            <div className={`rounded-2xl p-3.5 font-mono text-xs border flex flex-wrap items-center justify-between gap-2 ${
              previewResult.marginWarning
                ? 'bg-red-950 text-white border-red-500'
                : 'bg-zinc-900 text-white border-zinc-800'
            }`}>
              <div className="space-y-0.5 min-w-0">
                <div className="text-[11px] text-zinc-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Cost → MSP: <strong className="text-amber-300">₹{formatExactCurrency(previewResult.tip)}</strong></span>
                </div>
                <div className={`text-[11px] pl-5 font-bold ${previewResult.marginWarning ? 'text-red-300' : 'text-emerald-400'}`}>
                  {previewResult.marginWarning
                    ? `Below MSP (−₹${formatExactCurrency(Math.abs(previewResult.profitAmount))})`
                    : `Profit: +₹${formatExactCurrency(previewResult.profitAmount)} (${previewResult.profitPercentOnCost}%)`}
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="text-[11px] text-zinc-400 block">Selling Rate</span>
                <span className={`text-xl font-black ${previewResult.marginWarning ? 'text-red-300' : 'text-emerald-300'}`}>
                  ₹{formatExactCurrency(previewResult.finalPriceWithTax)}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-300 bg-white rounded-xl font-bold text-slate-700 hover:bg-slate-100 cursor-pointer text-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => setShowConfirm(true)}
            className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-extrabold rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 text-xs"
          >
            <Check className="w-4 h-4" />
            <span>Add to Regular List</span>
          </button>
        </div>
      </div>

      <ConfirmModal
        isOpen={showConfirm}
        title="Confirm Add to Regular Store"
        message={`Add ${partCodes.length} product(s) using "${modeLabel}" (${isPercentageMode ? `+${profitPercent}%` : `₹${profitPercent}`})${saveAsBrandRule && isPercentageMode ? ` and save as "${effectivePreviewBrand}" brand rule` : ''}?`}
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
