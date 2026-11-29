import React, { useState, useEffect } from 'react';
import {
  Sliders, Save, Sparkles, Check, Layers, RefreshCw, Tag, Package,
  Percent, Star, Lock, Trash2, Plus, X, AlertTriangle, Database
} from 'lucide-react';
import {
  updateGlobalSettings,
  updateAuthPinsApi,
  deleteBrandApi,
  deleteProductsBulkApi
} from '../api';
import { backdropCloseProps } from '../utils/modalHelper';
import {
  PRICING_MODES,
  DEFAULT_TAX_SLABS,
  DEFAULT_PROFIT_BRACKETS,
  normalizePricingMode,
  calculateItemPricingClient,
  formatExactCurrency
} from '../utils/pricing';
import ConfirmModal from './ConfirmModal';

export default function PricingSettings({
  settings,
  products = {},
  onSettingsUpdated,
  regularlySoldItemsCount = 0,
  onOpenRegularlySoldModal
}) {
  const [calculationMode, setCalculationMode] = useState(
    normalizePricingMode(settings?.calculationMode || 'TIP_MARKUP')
  );
  const [defaultProfitPercent, setDefaultProfitPercent] = useState(settings?.defaultProfitPercent ?? 15);
  const [rounding, setRounding] = useState(settings?.rounding || 'none');

  // Tax Slabs management
  const [taxSlabs, setTaxSlabs] = useState(
    Array.isArray(settings?.taxSlabs) && settings.taxSlabs.length > 0
      ? settings.taxSlabs
      : DEFAULT_TAX_SLABS
  );
  const [newTaxSlabInput, setNewTaxSlabInput] = useState('');

  // Customizable Profit Brackets
  const [profitBrackets, setProfitBrackets] = useState(
    Array.isArray(settings?.profitBrackets) && settings.profitBrackets.length > 0
      ? settings.profitBrackets
      : DEFAULT_PROFIT_BRACKETS
  );
  const [newBracketName, setNewBracketName] = useState('');
  const [newBracketMode, setNewBracketMode] = useState('TIP_MARKUP');
  const [newBracketPct, setNewBracketPct] = useState('15');

  // Auth PIN management
  const [currentOwnerPin, setCurrentOwnerPin] = useState('');
  const [newOwnerPin, setNewOwnerPin] = useState(settings?.ownerPin || '1234');
  const [workerPin, setWorkerPin] = useState(settings?.workerPin || '');
  const [pinSavedSuccess, setPinSavedSuccess] = useState(false);
  const [pinError, setPinError] = useState('');

  // Demo simulator inputs
  const [demoNdp, setDemoNdp] = useState(100);
  const [demoMrp, setDemoMrp] = useState(150);
  const [demoGst, setDemoGst] = useState('18%');
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Confirmations for Settings actions
  const [showSaveConfirm, setShowSaveConfirm] = useState(false);

  // Brand delete modal state
  const [brandDeleteModal, setBrandDeleteModal] = useState(null); // { brand, count }
  const [brandDeleteAction, setBrandDeleteAction] = useState('REASSIGN'); // 'REASSIGN' | 'DELETE_PRODUCTS'
  const [brandReassignTarget, setBrandReassignTarget] = useState('MG India');
  const [isProcessingBrand, setIsProcessingBrand] = useState(false);

  // Master Supplier Delete state
  const [masterClearConfirm, setMasterClearConfirm] = useState(false);

  useEffect(() => {
    if (settings) {
      setCalculationMode(normalizePricingMode(settings.calculationMode || 'TIP_MARKUP'));
      setDefaultProfitPercent(settings.defaultProfitPercent ?? 15);
      setRounding(settings.rounding || 'none');
      if (Array.isArray(settings.taxSlabs) && settings.taxSlabs.length > 0) {
        setTaxSlabs(settings.taxSlabs);
      }
      if (Array.isArray(settings.profitBrackets) && settings.profitBrackets.length > 0) {
        setProfitBrackets(settings.profitBrackets);
      }
    }
  }, [settings]);

  // Compute brands and counts from products
  const allProductsArr = Object.values(products || {});
  const brandStats = Object.entries(
    allProductsArr.reduce((acc, item) => {
      const b = (item.brand || 'MG India').trim();
      if (!acc[b]) acc[b] = { total: 0, regular: 0, masterOnly: 0 };
      acc[b].total++;
      if (item.isRegularlySold) acc[b].regular++;
      else acc[b].masterOnly++;
      return acc;
    }, {})
  )
    .map(([name, stats]) => ({ name, ...stats }))
    .sort((a, b) => b.total - a.total);

  const masterOnlyCodes = allProductsArr.filter(p => !p.isRegularlySold).map(p => p.partCode);

  // Live calculation simulator
  const simResult = calculateItemPricingClient(
    { ndp: demoNdp, mrp: demoMrp, gst: demoGst },
    { calculationMode, defaultProfitPercent, rounding },
    null
  );

  const persistSettings = async (overridePayload = {}) => {
    setIsSaving(true);
    setSaveSuccess(false);
    try {
      const newSettings = {
        ...settings,
        calculationMode,
        defaultProfitPercent: Number(defaultProfitPercent),
        rounding,
        taxSlabs,
        profitBrackets,
        ...overridePayload
      };
      await updateGlobalSettings(newSettings);
      setSaveSuccess(true);
      if (onSettingsUpdated) {
        onSettingsUpdated(newSettings);
      }
      setTimeout(() => setSaveSuccess(false), 4000);
    } catch (err) {
      alert('Error updating settings: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddTaxSlab = async (e) => {
    e.preventDefault();
    const num = parseFloat(String(newTaxSlabInput).replace('%', '').trim());
    if (isNaN(num) || num < 0 || num > 100) {
      alert('Please enter a valid GST percentage between 0 and 100.');
      return;
    }
    const formatted = `${num}%`;
    if (taxSlabs.includes(formatted)) {
      alert(`Tax slab ${formatted} already exists.`);
      return;
    }
    const nextSlabs = [...taxSlabs, formatted].sort((a, b) => parseFloat(a) - parseFloat(b));
    setTaxSlabs(nextSlabs);
    setNewTaxSlabInput('');
    await persistSettings({ taxSlabs: nextSlabs });
  };

  const handleRemoveTaxSlab = async (slab) => {
    if (taxSlabs.length <= 1) {
      alert('At least one tax slab must remain active.');
      return;
    }
    const nextSlabs = taxSlabs.filter(s => s !== slab);
    setTaxSlabs(nextSlabs);
    await persistSettings({ taxSlabs: nextSlabs });
  };

  const handleAddProfitBracket = async (e) => {
    e.preventDefault();
    const name = newBracketName.trim();
    const pct = Number(newBracketPct);
    if (!name || isNaN(pct) || pct < 0) {
      alert('Please enter a valid bracket name and percentage.');
      return;
    }
    const nextBrackets = [
      ...profitBrackets,
      {
        id: `br_${Date.now()}`,
        name,
        mode: newBracketMode,
        profitPercent: pct
      }
    ];
    setProfitBrackets(nextBrackets);
    setNewBracketName('');
    await persistSettings({ profitBrackets: nextBrackets });
  };

  const handleDeleteProfitBracket = async (id) => {
    const nextBrackets = profitBrackets.filter(b => b.id !== id);
    setProfitBrackets(nextBrackets);
    await persistSettings({ profitBrackets: nextBrackets });
  };

  const handleConfirmDeleteBrand = async () => {
    if (!brandDeleteModal) return;
    setIsProcessingBrand(true);
    try {
      await deleteBrandApi(
        brandDeleteModal.name,
        brandDeleteAction,
        brandReassignTarget || 'MG India'
      );
      setBrandDeleteModal(null);
      if (onSettingsUpdated) onSettingsUpdated();
    } catch (err) {
      alert('Error processing brand removal: ' + err.message);
    } finally {
      setIsProcessingBrand(false);
    }
  };

  const handleClearMasterOnly = async () => {
    try {
      await deleteProductsBulkApi(masterOnlyCodes);
      setMasterClearConfirm(false);
      if (onSettingsUpdated) onSettingsUpdated();
    } catch (err) {
      alert('Error clearing Master Supplier items: ' + err.message);
    }
  };

  const handleSavePins = async (e) => {
    e.preventDefault();
    setPinError('');
    setPinSavedSuccess(false);
    if (!currentOwnerPin) {
      setPinError('Please enter current Owner PIN (default: 1234) to confirm changes');
      return;
    }
    if (!newOwnerPin || newOwnerPin.length < 4) {
      setPinError('New Owner PIN must be at least 4 digits');
      return;
    }

    try {
      await updateAuthPinsApi(currentOwnerPin, newOwnerPin, workerPin);
      setPinSavedSuccess(true);
      setCurrentOwnerPin('');
      if (onSettingsUpdated) onSettingsUpdated();
      setTimeout(() => setPinSavedSuccess(false), 4000);
    } catch (err) {
      setPinError(err.message || 'Error updating PINs');
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-16">
      
      {/* Top Banner */}
      <div className="bg-white border border-slate-200/90 rounded-3xl p-7 shadow-subtle flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 flex items-center gap-2.5">
            <Sliders className="w-7 h-7 text-blue-600" /> Store Rules, Tax Slabs & Catalog Settings
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Configure your 3 exact pricing modes, GST slabs, customizable profit brackets, and manage brands or master supplier lists.
          </p>
        </div>

        <button
          onClick={() => setShowSaveConfirm(true)}
          disabled={isSaving}
          className="px-7 py-3 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-2xl shadow-lg shadow-blue-600/30 transition flex items-center gap-2 text-sm disabled:opacity-50 shrink-0 cursor-pointer"
        >
          {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {saveSuccess ? 'Saved & Recalculated!' : 'Save & Recalculate Catalog'}
        </button>
      </div>

      {saveSuccess && (
        <div className="bg-emerald-50 border-2 border-emerald-300 rounded-2xl p-5 flex items-center gap-3 text-emerald-950 font-bold text-sm shadow-sm animate-pop">
          <Check className="w-5 h-5 text-emerald-600 shrink-0" />
          Settings saved! All product selling prices, TIP values, GST breakdowns, and profits are updated.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Left Column: Rules Setup (2 cols) */}
        <div className="lg:col-span-2 space-y-6">

          {/* Section 1: Pricing Base Mode (Strictly the 3 requested options) */}
          <div className="bg-white border border-slate-200/90 rounded-3xl p-7 shadow-subtle space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  1. Store Global Pricing Formula
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  NDP + GST = TIP (Tax-Inclusive Purchase Price)
                </p>
              </div>
              <span className="text-xs text-blue-600 font-bold bg-blue-50 px-3 py-1 rounded-full border border-blue-100">
                3 Formulas Only
              </span>
            </div>

            <div className="space-y-3.5">
              
              {/* Option 1: NDP (with GST already included) + Profit % */}
              <div 
                onClick={() => setCalculationMode('NDP_INCL_GST')}
                className={`p-5 rounded-2xl border-2 cursor-pointer transition flex items-start gap-4 ${
                  calculationMode === 'NDP_INCL_GST' 
                    ? 'border-blue-600 bg-blue-50/50 shadow-sm ring-4 ring-blue-500/10' 
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className={`p-3 rounded-xl mt-0.5 ${calculationMode === 'NDP_INCL_GST' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                  <Package className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-base font-extrabold text-slate-900">
                      1. NDP (with GST Included) + Profit % = Selling Price
                    </span>
                    <span className="bg-blue-100 text-blue-800 text-xs font-bold px-2.5 py-0.5 rounded-md">
                      GST already in NDP
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Use when your supplier's NDP already includes GST. Simply adds your Profit % onto NDP without adding GST again. E.g. NDP ₹100 + 15% = ₹115.
                  </p>
                </div>
              </div>

              {/* Option 2: MRP + Profit % (GST already in MRP) */}
              <div 
                onClick={() => setCalculationMode('MRP_MARKUP')}
                className={`p-5 rounded-2xl border-2 cursor-pointer transition flex items-start gap-4 ${
                  calculationMode === 'MRP_MARKUP' 
                    ? 'border-emerald-600 bg-emerald-50/50 shadow-sm ring-4 ring-emerald-500/10' 
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className={`p-3 rounded-xl mt-0.5 ${calculationMode === 'MRP_MARKUP' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                  <Tag className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-base font-extrabold text-emerald-950">
                      2. MRP + Profit % = Selling Price (No Extra GST)
                    </span>
                    <span className="bg-emerald-200 text-emerald-900 text-xs font-black px-2.5 py-0.5 rounded-md">
                      GST already in MRP
                    </span>
                  </div>
                  <p className="text-xs text-emerald-800 mt-1 leading-relaxed">
                    MRP is already GST-inclusive. Adds your Profit % directly onto printed MRP without charging extra GST on top. E.g. MRP ₹150 + 10% = ₹165 final.
                  </p>
                </div>
              </div>

              {/* Option 3: TIP + Profit % of TIP (NDP + GST = TIP) */}
              <div 
                onClick={() => setCalculationMode('TIP_MARKUP')}
                className={`p-5 rounded-2xl border-2 cursor-pointer transition flex items-start gap-4 ${
                  calculationMode === 'TIP_MARKUP' 
                    ? 'border-indigo-600 bg-indigo-50/50 shadow-sm ring-4 ring-indigo-500/10' 
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className={`p-3 rounded-xl mt-0.5 ${calculationMode === 'TIP_MARKUP' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                  <Percent className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-base font-extrabold text-indigo-950">
                      3. TIP + (Profit % of TIP) = Selling Price
                    </span>
                    <span className="bg-indigo-100 text-indigo-800 text-xs font-bold px-2.5 py-0.5 rounded-md">
                      NDP Excludes GST
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Use when supplier NDP excludes GST. First computes <strong>TIP = NDP + GST%</strong> (your true purchase price), then adds your Profit % on top of TIP.
                  </p>
                </div>
              </div>

            </div>
          </div>

          {/* Section 2: Default Percentage & Rounding */}
          <div className="bg-white border border-slate-200/90 rounded-3xl p-7 shadow-subtle space-y-6">
            <h3 className="text-lg font-extrabold text-slate-900 border-b border-slate-100 pb-4">
              2. Default Profit Percentage & Rounding
            </h3>

            <div>
              <div className="flex items-center justify-between mb-3">
                <label className="text-sm font-extrabold text-slate-800">
                  Default Global Profit Percentage:
                </label>
                <div className="flex items-center gap-1 font-mono text-2xl font-black text-blue-600 bg-blue-50 px-4 py-1.5 rounded-2xl border border-blue-100">
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="200"
                    value={defaultProfitPercent}
                    onChange={(e) => setDefaultProfitPercent(e.target.value)}
                    className="w-20 bg-transparent text-right focus:outline-none"
                  />
                  <span>%</span>
                </div>
              </div>
              <input 
                type="range" 
                min="0" 
                max="50" 
                step="0.5"
                value={defaultProfitPercent} 
                onChange={(e) => setDefaultProfitPercent(e.target.value)}
                className="w-full accent-blue-600 h-2.5 bg-slate-200 rounded-lg cursor-pointer"
              />
              <div className="flex justify-between text-xs text-slate-400 font-bold mt-2">
                <span>0% (Break-Even)</span>
                <span>10%</span>
                <span>15% (Standard)</span>
                <span>25%</span>
                <span>50%</span>
              </div>
            </div>

            <div>
              <label className="text-sm font-extrabold text-slate-800 block mb-3">
                Price Rounding Rules (Exact Unrounded is recommended default):
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                {[
                  { id: 'none', label: 'Exact (No Rounding)', desc: 'Exact paise, e.g. ₹24,198.30' },
                  { id: 'round_1', label: 'Nearest ₹1', desc: 'e.g. ₹11.50 → ₹12' },
                  { id: 'round_5', label: 'Nearest ₹5', desc: 'e.g. ₹13 → ₹15' },
                  { id: 'round_10', label: 'Nearest ₹10', desc: 'e.g. ₹84 → ₹80' }
                ].map(r => (
                  <div
                    key={r.id}
                    onClick={() => setRounding(r.id)}
                    className={`p-4 rounded-xl border text-left cursor-pointer transition ${
                      rounding === r.id
                        ? 'border-zinc-900 bg-zinc-50 shadow-xs'
                        : 'border-zinc-200 hover:border-zinc-300'
                    }`}
                  >
                    <div className="font-bold text-zinc-900 text-sm">{r.label}</div>
                    <div className="text-xs text-zinc-500 mt-0.5">{r.desc}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Section 3: GST Tax Slabs Manager */}
          <div className="bg-white border border-slate-200/90 rounded-3xl p-7 shadow-subtle space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  3. GST Tax Slabs Configuration
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Add custom GST tax percentages available across Catalog Filters, Product Edit, Add Product, and Billing.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {taxSlabs.map(slab => (
                <div
                  key={slab}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-mono font-bold text-xs"
                >
                  <span>{slab} GST</span>
                  {taxSlabs.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveTaxSlab(slab)}
                      className="text-emerald-600 hover:text-red-600 p-0.5 rounded transition cursor-pointer"
                      title={`Remove ${slab} slab`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={handleAddTaxSlab} className="flex items-center gap-2.5 pt-2">
              <div className="relative w-44">
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="100"
                  placeholder="New slab % (e.g. 14)"
                  value={newTaxSlabInput}
                  onChange={(e) => setNewTaxSlabInput(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white font-bold text-xs rounded-xl transition flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Tax Slab</span>
              </button>
            </form>
          </div>

          {/* Section 4: Customizable Profit Brackets (for Importing to Store Regular List) */}
          <div className="bg-white border border-slate-200/90 rounded-3xl p-7 shadow-subtle space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <Layers className="w-5 h-5 text-amber-500" />
                  4. Profit Brackets for Store Regular List Imports
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Customize profit brackets shown in the popup whenever you move brand products from Master Catalog into your Store Regular List.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenRegularlySoldModal}
                className="px-3.5 py-2 bg-zinc-900 hover:bg-zinc-800 text-white font-semibold rounded-xl text-xs flex items-center gap-1.5 shrink-0 transition cursor-pointer"
              >
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" /> Bulk Price Regular ({regularlySoldItemsCount})
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {profitBrackets.map(br => (
                <div
                  key={br.id}
                  className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-xs text-slate-900">{br.name}</div>
                    <div className="text-[11px] font-mono text-blue-700 mt-0.5">
                      {br.mode === 'NDP_INCL_GST' ? 'NDP (with GST)' : br.mode === 'MRP_MARKUP' ? 'MRP' : 'TIP (NDP+GST)'} + {br.profitPercent}%
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteProfitBracket(br.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                    title="Delete bracket"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddProfitBracket} className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
              <div className="text-xs font-bold text-slate-700">+ Add Custom Profit Bracket</div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <input
                  type="text"
                  placeholder="Name (e.g. Fast Hardware)"
                  value={newBracketName}
                  onChange={(e) => setNewBracketName(e.target.value)}
                  className="sm:col-span-2 px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold focus:outline-none focus:border-blue-600"
                />
                <select
                  value={newBracketMode}
                  onChange={(e) => setNewBracketMode(e.target.value)}
                  className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-blue-600"
                >
                  <option value="TIP_MARKUP">TIP + %</option>
                  <option value="NDP_INCL_GST">NDP(incl GST) + %</option>
                  <option value="MRP_MARKUP">MRP + %</option>
                </select>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    step="0.5"
                    value={newBracketPct}
                    onChange={(e) => setNewBracketPct(e.target.value)}
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold text-center focus:outline-none focus:border-blue-600"
                  />
                  <span className="text-xs font-bold text-slate-600">%</span>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Bracket
                </button>
              </div>
            </form>
          </div>

          {/* Section 5: Brand Management & Master Supplier Delete */}
          <div className="bg-white border border-slate-200/90 rounded-3xl p-7 shadow-subtle space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <Database className="w-5 h-5 text-red-600" />
                  5. Manage Brands & Master Supplier Catalog
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Delete brands (with option to reassign or delete products) or clear non-regular Master Supplier items.
                </p>
              </div>

              {masterOnlyCodes.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMasterClearConfirm(true)}
                  className="px-3.5 py-2 bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border border-red-200 font-bold rounded-xl text-xs flex items-center gap-1.5 transition cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Non-Regular Master ({masterOnlyCodes.length})</span>
                </button>
              )}
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden text-xs">
              {brandStats.length === 0 ? (
                <div className="p-6 text-center text-slate-400">No brands found in catalog.</div>
              ) : (
                brandStats.map(b => (
                  <div key={b.name} className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70">
                    <div>
                      <div className="font-bold text-sm text-slate-900">{b.name}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                        {b.total.toLocaleString('en-IN')} total • {b.regular} in Store Regular • {b.masterOnly} Master-only
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const fallback = brandStats.find(x => x.name !== b.name)?.name || 'MG India';
                        setBrandReassignTarget(fallback);
                        setBrandDeleteAction('REASSIGN');
                        setBrandDeleteModal(b);
                      }}
                      className="px-3 py-1.5 bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border border-red-200 rounded-xl font-bold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Brand</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Section 6: Security PIN & Role Access */}
          <div className="bg-white border border-zinc-200/90 rounded-3xl p-7 shadow-subtle space-y-4">
            <div className="border-b border-zinc-100 pb-3">
              <h3 className="text-base font-bold text-zinc-900 flex items-center gap-2">
                <Lock className="w-4 h-4 text-zinc-600" /> 6. Security PINs & Role Access
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                Protect dealer purchase costs and profit margins from counter employees.
              </p>
            </div>

            {pinSavedSuccess && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center gap-2 text-emerald-900 text-xs font-semibold animate-pop">
                <Check className="w-4 h-4 text-emerald-600" />
                Security PINs updated successfully!
              </div>
            )}

            {pinError && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-red-900 text-xs font-semibold animate-pop">
                {pinError}
              </div>
            )}

            <form onSubmit={handleSavePins} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-zinc-700 block mb-1">Current Owner PIN:</label>
                  <input
                    type="password"
                    placeholder="e.g. 1234"
                    value={currentOwnerPin}
                    onChange={(e) => setCurrentOwnerPin(e.target.value)}
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-mono font-bold focus:outline-none focus:border-zinc-900"
                  />
                  <span className="text-[10px] text-zinc-400 mt-1 block">Default: 1234</span>
                </div>

                <div>
                  <label className="text-xs font-semibold text-zinc-700 block mb-1">New Owner PIN:</label>
                  <input
                    type="password"
                    placeholder="New 4-digit PIN"
                    value={newOwnerPin}
                    onChange={(e) => setNewOwnerPin(e.target.value)}
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-mono font-bold focus:outline-none focus:border-zinc-900"
                  />
                  <span className="text-[10px] text-zinc-400 mt-1 block">Protects Owner View</span>
                </div>

                <div>
                  <label className="text-xs font-semibold text-zinc-700 block mb-1">Worker PIN (Optional):</label>
                  <input
                    type="password"
                    placeholder="Leave blank for 1-click"
                    value={workerPin}
                    onChange={(e) => setWorkerPin(e.target.value)}
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-mono font-bold focus:outline-none focus:border-zinc-900"
                  />
                  <span className="text-[10px] text-zinc-400 mt-1 block">Blank = No PIN for workers</span>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  className="px-5 py-2 bg-zinc-900 hover:bg-zinc-800 text-white font-semibold rounded-xl text-xs transition shadow-xs cursor-pointer"
                >
                  Update Security PINs
                </button>
              </div>
            </form>
          </div>

        </div>

        {/* Right Column: Live Business Simulator */}
        <div>
          <div className="bg-gradient-to-br from-slate-900 via-slate-850 to-blue-950 text-white rounded-3xl p-7 shadow-elevated space-y-6 sticky top-6 border border-slate-800">
            <div className="border-b border-slate-800 pb-4 flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-2">
                <Sparkles className="w-4 h-4" /> Live Formula Simulator
              </span>
              <span className="text-xs bg-slate-800 text-slate-300 px-3 py-1 rounded-full border border-slate-700">
                Interactive Test
              </span>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="text-slate-400 block mb-1 font-bold">Sample Supplier NDP (₹):</label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-slate-500 font-mono font-bold text-sm">₹</span>
                  <input
                    type="number"
                    value={demoNdp}
                    onChange={(e) => setDemoNdp(Number(e.target.value))}
                    className="w-full pl-8 pr-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-white font-mono font-bold text-sm focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-400 block mb-1 font-bold">Sample Supplier MRP (₹):</label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-slate-500 font-mono font-bold text-sm">₹</span>
                  <input
                    type="number"
                    value={demoMrp}
                    onChange={(e) => setDemoMrp(Number(e.target.value))}
                    className="w-full pl-8 pr-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-white font-mono font-bold text-sm focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-400 block mb-1 font-bold">GST Slab Rate:</label>
                <select
                  value={demoGst}
                  onChange={(e) => setDemoGst(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-white font-bold text-xs focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  {taxSlabs.map(slab => (
                    <option key={slab} value={slab}>{slab} GST</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-5 space-y-3">
              <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Breakdown Result</div>
              
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-300">
                  {calculationMode === 'NDP_INCL_GST' ? 'Purchase Cost (GST Incl.):' : 'TIP (NDP + GST Purchase):'}
                </span>
                <span className="font-mono font-bold text-amber-300">₹{formatExactCurrency(simResult.tip)}</span>
              </div>

              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-300">Base Value (Excl. GST):</span>
                <span className="font-mono font-bold text-white">₹{formatExactCurrency(simResult.sellingPriceExclTax)}</span>
              </div>

              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-300">GST Tax Included ({demoGst}):</span>
                <span className="font-mono text-blue-300 font-bold">₹{formatExactCurrency(simResult.taxAmount)}</span>
              </div>

              <div className="pt-3 border-t border-slate-700 flex justify-between items-center">
                <span className="text-xs font-black text-emerald-300 uppercase tracking-wider">Customer Final Rate:</span>
                <span className="font-mono font-black text-3xl text-emerald-400">
                  ₹{formatExactCurrency(simResult.finalPriceWithTax)}
                </span>
              </div>

              <div className="pt-3 border-t border-slate-700 text-xs text-slate-300 flex justify-between items-center">
                <span>Net In-Pocket Profit:</span>
                <span className="font-bold text-white font-mono bg-emerald-950 px-2.5 py-1 rounded-lg border border-emerald-800">
                  ₹{formatExactCurrency(simResult.profitAmount)} ({simResult.profitPercentOnCost}%)
                </span>
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* Confirm Global Save */}
      <ConfirmModal
        isOpen={showSaveConfirm}
        title="Confirm Global Pricing Update"
        message="Apply this pricing formula across your entire catalog?"
        confirmText="Yes, Recalculate Catalog"
        cancelText="Cancel"
        type="primary"
        onConfirm={() => {
          setShowSaveConfirm(false);
          persistSettings();
        }}
        onCancel={() => setShowSaveConfirm(false)}
      />

      {/* Brand Delete Action Modal */}
      {brandDeleteModal && (
        <div {...backdropCloseProps(() => setBrandDeleteModal(null))} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 animate-pop">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="px-6 py-4 bg-red-50 border-b border-red-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-red-900">
                <AlertTriangle className="w-5 h-5 text-red-600" />
                <h3 className="text-sm font-black">Delete Brand: {brandDeleteModal.name}</h3>
              </div>
              <button onClick={() => setBrandDeleteModal(null)} className="text-slate-400 hover:text-slate-700 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <p className="text-slate-600 leading-relaxed">
                This brand currently has <strong className="text-slate-900 font-mono">{brandDeleteModal.total} products</strong> ({brandDeleteModal.regular} in Store Regular List). Choose what should happen to these products:
              </p>

              <div className="space-y-2.5">
                <label
                  onClick={() => setBrandDeleteAction('REASSIGN')}
                  className={`block p-3.5 rounded-2xl border-2 cursor-pointer transition ${
                    brandDeleteAction === 'REASSIGN' ? 'border-blue-600 bg-blue-50/50' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-slate-900">
                    <input
                      type="radio"
                      checked={brandDeleteAction === 'REASSIGN'}
                      onChange={() => setBrandDeleteAction('REASSIGN')}
                    />
                    <span>Move products to another Brand (Safe)</span>
                  </div>
                  {brandDeleteAction === 'REASSIGN' && (
                    <select
                      value={brandReassignTarget}
                      onChange={(e) => setBrandReassignTarget(e.target.value)}
                      className="mt-2.5 w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-800"
                    >
                      {brandStats.filter(x => x.name !== brandDeleteModal.name).map(x => (
                        <option key={x.name} value={x.name}>{x.name}</option>
                      ))}
                      {!brandStats.some(x => x.name === 'MG India' && x.name !== brandDeleteModal.name) && (
                        <option value="MG India">MG India</option>
                      )}
                      <option value="Uncategorized">Uncategorized</option>
                    </select>
                  )}
                </label>

                <label
                  onClick={() => setBrandDeleteAction('DELETE_PRODUCTS')}
                  className={`block p-3.5 rounded-2xl border-2 cursor-pointer transition ${
                    brandDeleteAction === 'DELETE_PRODUCTS' ? 'border-red-600 bg-red-50' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-red-900">
                    <input
                      type="radio"
                      checked={brandDeleteAction === 'DELETE_PRODUCTS'}
                      onChange={() => setBrandDeleteAction('DELETE_PRODUCTS')}
                    />
                    <span>Permanently Delete ALL {brandDeleteModal.total} products under "{brandDeleteModal.name}"</span>
                  </div>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setBrandDeleteModal(null)}
                  className="px-4 py-2 text-slate-600 font-bold hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isProcessingBrand}
                  onClick={handleConfirmDeleteBrand}
                  className={`px-5 py-2 text-white font-bold rounded-xl cursor-pointer ${
                    brandDeleteAction === 'DELETE_PRODUCTS' ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'
                  }`}
                >
                  {isProcessingBrand ? 'Processing...' : 'Confirm Action'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Clear Master-Only Products Confirmation */}
      <ConfirmModal
        isOpen={masterClearConfirm}
        title="Delete Non-Regular Master Supplier Products"
        message={`Are you sure you want to permanently remove ${masterOnlyCodes.length} products that are NOT in your Store Regular List?`}
        confirmText="Yes, Delete Non-Regular Master Items"
        cancelText="Cancel"
        type="danger"
        onConfirm={handleClearMasterOnly}
        onCancel={() => setMasterClearConfirm(false)}
      />

    </div>
  );
}
