import React from 'react';
import { Check, AlertTriangle } from 'lucide-react';

/**
 * Single unified, finance-grade Pricing Rule Picker shared across
 * AddProductModal, ImportToRegularModal, BulkPriceModal, and ItemPriceModal.
 *
 * Clear 2-step mental model for shop staff & owners:
 *   1. Pick basis:  [ On Cost (MSP) ]  [ On MRP ]  [ Fixed Price ]
 *   2. Configure:
 *      - On Cost:     Cost GST (Add GST / GST Included) + Add as (+ % / + ₹) + value
 *      - On MRP:      Add as (+ % / + ₹) + value  (e.g. Tyre MRP + ₹500!)
 *      - Fixed Price: Exact selling price ₹ (works even when Cost & MRP are blank!)
 *
 * Maps 1:1 onto existing backend modes:
 *   - 'TIP_MARKUP'    -> Cost (Add GST) + %
 *   - 'NDP_INCL_GST'  -> Cost (GST Included) + %
 *   - 'FIXED_PROFIT'  -> Cost + ₹
 *   - 'MRP_MARKUP'    -> MRP + %
 *   - 'MRP_MARKUP_RS' -> MRP + ₹
 *   - 'FIXED_PRICE'   -> Exact Fixed Rate ₹
 */
const DEFAULT_PCT_PRESETS = [10, 15, 25];
const DEFAULT_MRP_PCT_PRESETS = [5, 10, 15];
const DEFAULT_RUPEE_PRESETS = [100, 250, 500, 1000];

export default function PricingRulePicker({
  mode,
  value,
  onChangeMode,
  onChangeValue,
  presets = DEFAULT_PCT_PRESETS,
  rupeePresets = DEFAULT_RUPEE_PRESETS,
  extraTopOptions = [],
  showTaxBasisToggle = true,
  costIncludesGst = false,
  onToggleCostIncludesGst,
  onPickFixedPrice,
  hasCost = true,
  hasMrp = true
}) {
  const isCostMode = mode === 'TIP_MARKUP' || mode === 'NDP_INCL_GST' || mode === 'FIXED_PROFIT';
  const isMrpMode = mode === 'MRP_MARKUP' || mode === 'MRP_MARKUP_RS';
  const isFixedPriceMode = mode === 'FIXED_PRICE';
  const isRupeeInput = mode === 'FIXED_PROFIT' || mode === 'MRP_MARKUP_RS' || mode === 'FIXED_PRICE';
  const showDetailPanel = isCostMode || isMrpMode || isFixedPriceMode;

  const effectiveInclGst = mode === 'NDP_INCL_GST' ? true : mode === 'TIP_MARKUP' ? false : Boolean(costIncludesGst);

  const selectCostBasis = () => onChangeMode(effectiveInclGst ? 'NDP_INCL_GST' : 'TIP_MARKUP');
  const selectMrpBasis = () => onChangeMode(mode === 'MRP_MARKUP_RS' ? 'MRP_MARKUP_RS' : 'MRP_MARKUP');
  const selectFixedBasis = () => {
    if (mode !== 'FIXED_PRICE' && onPickFixedPrice) onPickFixedPrice();
    onChangeMode('FIXED_PRICE');
  };

  const setUnit = (unit) => {
    if (isCostMode) {
      if (unit === 'RS') {
        if (mode !== 'FIXED_PROFIT' && onChangeValue && (value === '' || Number(value) <= 30)) onChangeValue(250);
        onChangeMode('FIXED_PROFIT');
      } else {
        // Clamp any large rupee amount back to a sensible % when switching ₹ -> %
        if (mode === 'FIXED_PROFIT' && onChangeValue && Number(value) > 30) onChangeValue(15);
        onChangeMode(effectiveInclGst ? 'NDP_INCL_GST' : 'TIP_MARKUP');
      }
    } else if (isMrpMode) {
      if (unit === 'RS') {
        if (mode !== 'MRP_MARKUP_RS' && onChangeValue && (value === '' || Number(value) <= 30)) onChangeValue(500);
        onChangeMode('MRP_MARKUP_RS');
      } else {
        if (mode === 'MRP_MARKUP_RS' && onChangeValue && Number(value) > 30) onChangeValue(10);
        onChangeMode('MRP_MARKUP');
      }
    }
  };

  const setGstIncluded = (incl) => {
    if (onToggleCostIncludesGst) onToggleCostIncludesGst(incl);
    if (mode === 'TIP_MARKUP' || mode === 'NDP_INCL_GST') {
      onChangeMode(incl ? 'NDP_INCL_GST' : 'TIP_MARKUP');
    }
  };

  const basisTabs = [
    { id: 'COST', active: isCostMode, label: 'On Cost (MSP)', sub: 'Add % or ₹' },
    { id: 'MRP', active: isMrpMode, label: 'On MRP', sub: 'Add % or ₹' },
    { id: 'FIXED', active: isFixedPriceMode, label: 'Fixed Price', sub: 'Exact ₹ rate' }
  ];

  const activeChips = isFixedPriceMode
    ? []
    : isRupeeInput
      ? rupeePresets
      : isMrpMode
        ? DEFAULT_MRP_PCT_PRESETS
        : presets;

  return (
    <div className="space-y-2.5 text-xs">
      {/* Optional context pills (Use Brand Rule / Keep Existing / Reset) */}
      {extraTopOptions.length > 0 && (
        <div className={`grid gap-2 ${extraTopOptions.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
          {extraTopOptions.map(opt => {
            const active = mode === opt.id;
            const tone = opt.danger
              ? (active ? 'bg-red-600 border-red-700 text-white' : 'bg-white border-slate-200 text-red-700 hover:bg-red-50')
              : (active ? 'bg-zinc-900 border-zinc-900 text-white' : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100');
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeMode(opt.id)}
                className={`px-3 py-2 rounded-xl border-2 text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${tone}`}
              >
                <div className="min-w-0">
                  <div className="font-extrabold text-xs truncate">{opt.label}</div>
                  {opt.hint && (
                    <div className={`text-[11px] truncate ${active ? 'text-zinc-200' : 'text-slate-500'}`}>
                      {opt.hint}
                    </div>
                  )}
                </div>
                {active && <Check className="w-4 h-4 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}

      {/* Step 1: 3 Clear Basis Tabs */}
      <div className="grid grid-cols-3 gap-2">
        {basisTabs.map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => (t.id === 'COST' ? selectCostBasis() : t.id === 'MRP' ? selectMrpBasis() : selectFixedBasis())}
            className={`px-3 py-2.5 rounded-xl border-2 text-left transition-colors cursor-pointer ${
              t.active
                ? 'border-blue-600 bg-blue-50 text-blue-950'
                : 'border-slate-200 bg-white hover:border-slate-300 text-slate-800'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="font-black text-xs sm:text-sm leading-tight truncate">{t.label}</span>
              {t.active && <Check className="w-4 h-4 text-blue-600 shrink-0" />}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 truncate">{t.sub}</div>
          </button>
        ))}
      </div>

      {/* Step 2: Contextual Controls */}
      {showDetailPanel && (
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-3">
          {(isCostMode || isMrpMode) && (
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80">
              {isCostMode && showTaxBasisToggle ? (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-600">Supplier cost:</span>
                  <div className="inline-flex bg-slate-200/80 p-0.5 rounded-lg text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setGstIncluded(false)}
                      className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                        !effectiveInclGst ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      Excl. GST (+ GST)
                    </button>
                    <button
                      type="button"
                      onClick={() => setGstIncluded(true)}
                      className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                        effectiveInclGst ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      Incl. GST
                    </button>
                  </div>
                </div>
              ) : (
                <span className="text-[11px] font-semibold text-slate-500">
                  GST is already included in MRP
                </span>
              )}

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-slate-600">Add as:</span>
                <div className="inline-flex bg-slate-200/80 p-0.5 rounded-lg text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setUnit('PCT')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                      !isRupeeInput ? 'bg-blue-600 text-white shadow-2xs' : 'text-slate-700'
                    }`}
                  >
                    + % Profit
                  </button>
                  <button
                    type="button"
                    onClick={() => setUnit('RS')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                      isRupeeInput ? 'bg-blue-600 text-white shadow-2xs' : 'text-slate-700'
                    }`}
                  >
                    + ₹ Fixed
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Input + Presets */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="space-y-1.5 min-w-0 flex-1">
              <span className="font-extrabold text-slate-900 block">
                {isFixedPriceMode
                  ? 'Exact Selling Rate (₹ Incl. GST)'
                  : mode === 'FIXED_PROFIT'
                    ? 'Fixed Amount Added on Cost (₹)'
                    : mode === 'MRP_MARKUP_RS'
                      ? 'Fixed Amount Added on MRP (₹)'
                      : isMrpMode
                        ? 'Profit Added on MRP (%)'
                        : 'Profit Added on Cost (%)'}
              </span>

              {activeChips.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {activeChips.map(n => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => onChangeValue(n)}
                      className={`px-2.5 py-0.5 rounded-lg font-mono font-bold text-[11px] border cursor-pointer ${
                        Number(value) === n
                          ? 'bg-emerald-600 text-white border-emerald-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-emerald-50'
                      }`}
                    >
                      {isRupeeInput ? `+₹${n}` : `+${n}%`}
                    </button>
                  ))}
                </div>
              )}

              {isFixedPriceMode && (
                <span className="text-[11px] text-slate-500 block">
                  Works even if Cost &amp; MRP are blank (e.g. ₹20 small pin, bolt, washer).
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 font-mono shrink-0">
              {isRupeeInput && <span className="font-bold text-slate-600 text-base">₹</span>}
              <input
                type="number"
                step="any"
                value={value}
                onChange={(e) => onChangeValue(e.target.value)}
                className="w-28 px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-center font-black text-lg text-slate-900 focus:border-blue-600"
              />
              {!isRupeeInput && <span className="font-bold text-slate-600 text-base">%</span>}
            </div>
          </div>

          {/* Gentle Finance Notes */}
          {isMrpMode && !hasMrp && (
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>No MRP entered yet — falls back to Cost (MSP) until you add MRP.</span>
            </div>
          )}
          {isCostMode && !hasCost && (
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>Enter Cost (NDP) above — or switch to <strong>Fixed Price</strong> if cost isn&apos;t known.</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
