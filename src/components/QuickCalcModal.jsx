import React, { useState } from 'react';
import { X, Calculator, Plus, Check } from 'lucide-react';
import { calculateItemPricingClient, formatExactCurrency, PRICING_MODES } from '../utils/pricing';
import { backdropCloseProps } from '../utils/modalHelper';

export default function QuickCalcModal({ isOpen, onClose, defaultProfitPercent = 15, onAddToQuote }) {
  if (!isOpen) return null;

  const [pricingMode, setPricingMode] = useState('TIP_MARKUP'); // 'NDP_INCL_GST', 'TIP_MARKUP', 'MRP_MARKUP'
  const [costNdp, setCostNdp] = useState('100');
  const [printedMrp, setPrintedMrp] = useState('150');
  const [markupPercent, setMarkupPercent] = useState(defaultProfitPercent);
  const [gstRate, setGstRate] = useState('18%');
  const [customDescription, setCustomDescription] = useState('Counter Spare Part');
  const [copied, setCopied] = useState(false);
  const [added, setAdded] = useState(false);

  const calc = calculateItemPricingClient(
    {
      ndp: parseFloat(costNdp) || 0,
      mrp: parseFloat(printedMrp) || 0,
      gst: gstRate,
      ndpIncludesGst: pricingMode === 'NDP_INCL_GST'
    },
    {
      calculationMode: pricingMode,
      defaultProfitPercent: parseFloat(markupPercent) || 0,
      rounding: 'none'
    },
    null
  );

  const handleAddSlip = () => {
    if (onAddToQuote) {
      onAddToQuote({
        partCode: `CUSTOM-${Date.now().toString().slice(-4)}`,
        description: customDescription || 'Custom Counter Part',
        hsn: '84329090',
        brand: 'Custom',
        gst: gstRate,
        mrp: Number(printedMrp) || calc.finalPriceWithTax,
        ndp: Number(costNdp) || 0,
        tip: calc.tip,
        sellingPriceExclTax: calc.sellingPriceExclTax,
        taxAmount: calc.taxAmount,
        finalPriceWithTax: calc.finalPriceWithTax,
        profitAmount: calc.profitAmount,
        profitPercentOnCost: calc.profitPercentOnCost
      });
      setAdded(true);
      setTimeout(() => {
        setAdded(false);
        onClose();
      }, 900);
    }
  };

  const handleCopyPrice = () => {
    navigator.clipboard.writeText(calc.finalPriceWithTax.toString());
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div {...backdropCloseProps(onClose)} className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/45 backdrop-blur-xs p-4 animate-pop">
      <div className="bg-white rounded-2xl shadow-2xl border border-zinc-200/80 w-full max-w-md overflow-hidden">
        
        <div className="px-5 py-3.5 border-b border-zinc-100 flex items-center justify-between bg-zinc-50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-zinc-900 text-white flex items-center justify-center shadow-xs">
              <Calculator className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-zinc-900">Quick Counter Rate Calculator</h3>
              <p className="text-[11px] text-zinc-500">NDP + GST = TIP • Exact pricing calculation</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 rounded-lg transition cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          
          <div>
            <label className="font-semibold text-zinc-700 block mb-1">Pricing Formula</label>
            <select
              value={pricingMode}
              onChange={(e) => setPricingMode(e.target.value)}
              className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-bold text-zinc-900 focus:outline-none focus:border-zinc-900"
            >
              {PRICING_MODES.map(m => (
                <option key={m.id} value={m.id}>{m.label}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-zinc-700 block">Cost / NDP (₹)</label>
              <input
                type="number"
                step="any"
                value={costNdp}
                onChange={(e) => setCostNdp(e.target.value)}
                className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-mono font-bold text-zinc-900"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-zinc-700 block">Printed MRP (₹)</label>
              <input
                type="number"
                step="any"
                value={printedMrp}
                onChange={(e) => setPrintedMrp(e.target.value)}
                className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-mono font-bold text-zinc-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-zinc-700 block">Profit Markup (%)</label>
              <input
                type="number"
                step="0.5"
                value={markupPercent}
                onChange={(e) => setMarkupPercent(e.target.value)}
                className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-mono font-bold text-zinc-900"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-zinc-700 block">GST Slab</label>
              <select
                value={gstRate}
                onChange={(e) => setGstRate(e.target.value)}
                className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-bold text-zinc-900 cursor-pointer"
              >
                <option value="0%">0% Exempt</option>
                <option value="5%">5% GST</option>
                <option value="12%">12% GST</option>
                <option value="18%">18% GST</option>
                <option value="28%">28% GST</option>
              </select>
            </div>
          </div>

          <div className="bg-zinc-900 text-white rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-zinc-400 border-b border-zinc-800 pb-2">
              <span>{pricingMode === 'NDP_INCL_GST' ? 'Purchase Cost (GST Incl.):' : 'Purchase Cost (with GST):'}</span>
              <span className="font-mono text-amber-300 font-bold">₹{formatExactCurrency(calc.tip)}</span>
            </div>
            <div className="flex items-center justify-between pt-1">
              <div>
                <span className="text-[11px] uppercase tracking-wider text-zinc-400 font-bold block">Customer Selling Rate</span>
                <span className="text-[10px] text-zinc-500">Tax-Inclusive Final Price</span>
              </div>
              <span className="font-mono text-2xl font-black text-emerald-400">
                ₹{formatExactCurrency(calc.finalPriceWithTax)}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] bg-zinc-800/80 px-2.5 py-1.5 rounded-lg text-emerald-400 font-medium">
              <span>Net Profit: ₹{formatExactCurrency(calc.profitAmount)}</span>
              <span>Margin: {calc.profitPercentOnCost}%</span>
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-zinc-700">Part Description (For Estimate Slip)</label>
            <input
              type="text"
              value={customDescription}
              onChange={(e) => setCustomDescription(e.target.value)}
              className="w-full px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-zinc-900"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button type="button" onClick={handleCopyPrice} className="px-3 py-2 border border-zinc-200 hover:bg-zinc-50 text-zinc-700 font-semibold rounded-xl cursor-pointer">
              {copied ? 'Copied ₹!' : 'Copy Price'}
            </button>
            <button type="button" onClick={handleAddSlip} className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white font-bold rounded-xl cursor-pointer flex items-center gap-1.5">
              {added ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{added ? 'Added to Slip!' : 'Add to Estimate Slip'}</span>
            </button>
          </div>

        </div>
      </div>
    </div>
  );
}
