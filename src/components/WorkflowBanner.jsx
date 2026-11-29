import React, { useState } from 'react';
import { Sliders, Search, ChevronDown, ChevronUp, UploadCloud, Info } from 'lucide-react';
import {
  PRICING_MODES,
  normalizePricingMode,
  calculateItemPricingClient,
  formatExactCurrency
} from '../utils/pricing';

export default function WorkflowBanner({ 
  productsCount = 0, 
  activeTitle = '', 
  settings, 
  isOwner, 
  onUploadClick, 
  onAdjustRuleClick,
  onSearchFocus
}) {
  const [showRuleDetails, setShowRuleDetails] = useState(false);

  const mode = normalizePricingMode(settings?.calculationMode || 'TIP_MARKUP');
  const percent = settings?.defaultProfitPercent ?? 15;
  const rounding = settings?.rounding || 'none';
  const modeMeta = PRICING_MODES.find(m => m.id === mode) || PRICING_MODES[1];

  let ruleBadge = `TIP +${percent}%`;
  if (mode === 'NDP_INCL_GST') ruleBadge = `NDP (Incl GST) +${percent}%`;
  else if (mode === 'MRP_MARKUP') ruleBadge = `MRP +${percent}% (No Extra GST)`;

  const sample = calculateItemPricingClient(
    { ndp: 100, mrp: 150, gst: '18%' },
    { calculationMode: mode, defaultProfitPercent: percent, rounding },
    null
  );

  return (
    <div className="bg-white border border-slate-200/90 rounded-2xl px-4 py-3 mb-4 shadow-xs space-y-2.5 text-xs">
      <div className="flex flex-col md:flex-row items-center justify-between gap-3">
        
        {/* Left: Supplier Catalog Status */}
        <div className="flex items-center gap-2.5 w-full md:w-auto">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0"></div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-slate-900 truncate max-w-xs" title={activeTitle}>
              {activeTitle || 'Supplier Spare Parts Catalog'}
            </span>
            <span className="font-mono text-[11px] text-blue-800 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md font-bold">
              {productsCount.toLocaleString('en-IN')} parts
            </span>
          </div>
        </div>

        {/* Middle: Store Global Rule Details & Quick Update */}
        <div className="flex items-center gap-2 flex-wrap w-full md:w-auto justify-start md:justify-center">
          <span className="text-slate-500 font-semibold">Store Global Rule:</span>
          <button
            type="button"
            onClick={() => setShowRuleDetails(v => !v)}
            className="font-mono font-bold text-emerald-900 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 px-2.5 py-1 rounded-lg flex items-center gap-1.5 transition cursor-pointer"
            title="Click to inspect full Store Global Rule breakdown"
          >
            <Info className="w-3.5 h-3.5 text-emerald-600" />
            <span>{ruleBadge}</span>
            {showRuleDetails ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>

          {isOwner && (
            <button
              type="button"
              onClick={onAdjustRuleClick}
              className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition cursor-pointer flex items-center gap-1 shadow-2xs"
            >
              <Sliders className="w-3 h-3" />
              <span>Update Rule</span>
            </button>
          )}
        </div>

        {/* Right: Quick Search & Upload */}
        <div className="flex items-center gap-2.5 w-full md:w-auto justify-end">
          <button
            onClick={onSearchFocus}
            className="text-xs text-slate-600 hover:text-slate-900 flex items-center gap-1.5 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <span>Search Part / Old SKU</span>
            <kbd className="hidden sm:inline-block px-1.5 py-0.2 text-[10px] font-mono text-slate-500 bg-slate-100 rounded border border-slate-200">
              /
            </kbd>
          </button>

          {isOwner && (
            <>
              <span className="text-slate-300">|</span>
              <button
                onClick={onUploadClick}
                className="text-xs font-bold text-blue-700 hover:text-blue-900 flex items-center gap-1 cursor-pointer"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Upload New List</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Expandable Store Global Rule Full Details Panel */}
      {showRuleDetails && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-pop">
          <div className="space-y-1">
            <div className="font-bold text-slate-900 flex items-center gap-2">
              <span>Active Formula:</span>
              <span className="text-blue-700">{modeMeta.label}</span>
              <span className="font-mono text-[11px] px-2 py-0.5 bg-white border border-slate-200 rounded text-slate-700">
                Profit: {percent}%
              </span>
              <span className="font-mono text-[11px] px-2 py-0.5 bg-white border border-slate-200 rounded text-slate-700">
                Rounding: {rounding === 'none' ? 'Exact (No Rounding)' : rounding}
              </span>
            </div>
            <p className="text-[11px] text-slate-500">{modeMeta.description}</p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2 font-mono text-[11px] shrink-0">
            <div className="text-slate-500">Example (NDP ₹100 • MRP ₹150 • 18% GST):</div>
            <div className="font-bold text-emerald-700 mt-0.5">
              TIP ₹{formatExactCurrency(sample.tip)} → Sell ₹{formatExactCurrency(sample.finalPriceWithTax)} (Profit +₹{formatExactCurrency(sample.profitAmount)})
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
