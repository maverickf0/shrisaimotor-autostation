import React, { useState } from 'react';
import {
  X, Check, RotateCcw, Sparkles, TrendingUp, History, Tag,
  Package, Percent, DollarSign, PercentCircle, GitFork, Share2, MapPin
} from 'lucide-react';
import ConfirmModal from './ConfirmModal';
import LocationField from './LocationField';
import { backdropCloseProps } from '../utils/modalHelper';
import { updateGlobalSettings } from '../api';
import { getProductCategoriesList, getStockLocationsList, resolveBrandCategory } from '../utils/categories';
import {
  DEFAULT_TAX_SLABS,
  PRICING_MODES,
  normalizePricingMode,
  resolveBrandRule,
  calculateItemPricingClient,
  formatExactCurrency
} from '../utils/pricing';
import { parseWarrantyDisplay } from '../utils/columns';

export default function ItemPriceModal({
  item,
  globalSettings,
  existingBrands = ['MG India', 'Bosch', 'Mahindra', 'Tractor Implements', 'Bajaj'],
  onClose,
  onSave
}) {
  if (!item) return null;

  const currentOverride = item.pricingOverride;
  const taxSlabs = Array.isArray(globalSettings?.taxSlabs) && globalSettings.taxSlabs.length > 0
    ? globalSettings.taxSlabs
    : DEFAULT_TAX_SLABS;

  const [partCodeInput, setPartCodeInput] = useState(item.partCode);
  const [oldSkusInput, setOldSkusInput] = useState(
    Array.isArray(item.previousPartCodes) ? item.previousPartCodes.join(', ') : ''
  );

  const [mode, setMode] = useState(
    currentOverride ? normalizePricingMode(currentOverride.mode) : 'GLOBAL'
  );
  const [value, setValue] = useState(
    currentOverride ? currentOverride.value : (globalSettings?.defaultProfitPercent ?? 15)
  );
  const [gst, setGst] = useState(item.gst || '18%');
  const [description, setDescription] = useState(item.description || '');
  const [ndp, setNdp] = useState(item.ndp ?? 0);
  const [mrp, setMrp] = useState(item.mrp ?? 0);
  const [ndpIncludesGst, setNdpIncludesGst] = useState(Boolean(item.ndpIncludesGst));
  const [hsn, setHsn] = useState(item.hsn || '84329090');
  const [warranty, setWarranty] = useState(item.warranty || '');
  const [location, setLocation] = useState(item.location || '');
  const [categoryOverride, setCategoryOverride] = useState(item.category || '');
  const [customCategoryInput, setCustomCategoryInput] = useState('');
  const [localSavedLocations, setLocalSavedLocations] = useState([]);
  const [customFields, setCustomFields] = useState(() => ({ ...(item.customFields || {}) }));

  const categoryList = getProductCategoriesList(globalSettings);
  const stockLocationOptions = Array.from(new Set([...getStockLocationsList(globalSettings), ...localSavedLocations]));

  const handleSaveCustomLocation = async (newLoc) => {
    const clean = String(newLoc || '').trim();
    if (!clean) return;
    setLocalSavedLocations(prev => Array.from(new Set([...prev, clean])));
    const existing = Array.isArray(globalSettings?.stockLocations) ? globalSettings.stockLocations : [];
    if (!existing.some(l => l.toLowerCase() === clean.toLowerCase())) {
      await updateGlobalSettings({
        ...globalSettings,
        stockLocations: [...existing, clean]
      });
    }
  };

  // Brand Dropdown + Custom Option
  const initialBrand = (item.brand || 'MG India').trim();
  const brandInList = existingBrands.some(b => b.toLowerCase() === initialBrand.toLowerCase());
  const [brandSelect, setBrandSelect] = useState(brandInList ? initialBrand : 'CUSTOM');
  const [customBrand, setCustomBrand] = useState(brandInList ? '' : initialBrand);

  // Carry Changes Scope
  const [carryScope, setCarryScope] = useState('SINGLE'); // 'SINGLE', 'BRAND_HSN', 'BRAND'
  const [carryFields, setCarryFields] = useState(['gst', 'pricingOverride']);

  const [activeTab, setActiveTab] = useState('pricing');
  const [isSaving, setIsSaving] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const resolvedBrand = brandSelect === 'CUSTOM' ? (customBrand.trim() || 'Custom') : brandSelect;

  const previewOverride = mode === 'GLOBAL' ? null : { mode, value: Number(value) || 0 };
  const preview = calculateItemPricingClient(
    {
      ...item,
      brand: resolvedBrand,
      ndp: Number(ndp) || 0,
      mrp: Number(mrp) || 0,
      gst,
      ndpIncludesGst
    },
    globalSettings,
    previewOverride
  );

  const brandRule = resolveBrandRule(globalSettings, resolvedBrand);
  const effectiveBrandMode = normalizePricingMode(brandRule?.mode || globalSettings?.calculationMode);
  const effectiveBrandPct = brandRule ? brandRule.profitPercent : (globalSettings?.defaultProfitPercent ?? 15);
  const globalModeMeta = PRICING_MODES.find(m => m.id === effectiveBrandMode);

  const parsedOldSkus = oldSkusInput
    .split(',')
    .map(s => s.trim().toUpperCase())
    .filter(Boolean);

  const resolvedCategory = categoryOverride === '__CUSTOM__'
    ? customCategoryInput.trim()
    : categoryOverride;

  const hasSkuChange = partCodeInput.trim().toUpperCase() !== item.partCode;
  const hasImportantChange =
    gst !== item.gst ||
    resolvedBrand !== (item.brand || 'MG India') ||
    location.trim() !== String(item.location || '') ||
    resolvedCategory !== String(item.category || '') ||
    Number(ndp) !== Number(item.ndp) ||
    Number(mrp) !== Number(item.mrp) ||
    mode !== (currentOverride ? normalizePricingMode(currentOverride.mode) : 'GLOBAL') ||
    Number(value) !== Number(currentOverride ? currentOverride.value : (globalSettings?.defaultProfitPercent ?? 15));

  const handleToggleCarryField = (field) => {
    setCarryFields(prev =>
      prev.includes(field) ? prev.filter(f => f !== field) : [...prev, field]
    );
  };

  const executeSave = async () => {
    setIsSaving(true);
    try {
      const overridePayload = mode === 'GLOBAL' ? null : { mode, value: Number(value) || 0 };
      await onSave(item.partCode, {
        newPartCode: partCodeInput.trim().toUpperCase(),
        previousPartCodes: parsedOldSkus,
        pricingOverride: overridePayload,
        gst: gst.endsWith('%') ? gst : `${gst}%`,
        description,
        brand: resolvedBrand,
        category: resolvedCategory,
        location: location.trim(),
        hsn,
        warranty,
        customFields,
        ndp: Number(ndp) || 0,
        mrp: Number(mrp) || 0,
        ndpIncludesGst,
        carryScope,
        carryFields: carryScope === 'SINGLE' ? [] : carryFields
      });
      onClose();
    } catch (err) {
      alert('Error saving product changes: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div {...backdropCloseProps(onClose)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-4 animate-pop">
      <div className="bg-white rounded-3xl shadow-elevated border border-slate-200/80 w-full max-w-3xl overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="bg-zinc-900 px-8 py-5 flex items-start justify-between text-white border-b border-zinc-800">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-sm bg-zinc-800 border border-zinc-700 px-3 py-1 rounded-xl font-bold text-white tracking-wide shadow-xs">
                {partCodeInput.trim().toUpperCase()}
              </span>
              {parsedOldSkus.length > 0 && (
                <span className="text-xs bg-amber-950/80 text-amber-300 font-mono font-bold px-2.5 py-1 rounded-lg border border-amber-700">
                  Old SKU: {parsedOldSkus.join(', ')}
                </span>
              )}
              <span className="text-xs bg-emerald-950/80 text-emerald-400 font-bold px-2.5 py-1 rounded-lg border border-emerald-800">
                GST {gst}
              </span>
              <span className="text-xs bg-blue-950/80 text-blue-300 font-semibold px-2.5 py-1 rounded-lg border border-blue-800">
                Brand: {resolvedBrand}
              </span>
              {location.trim() && (
                <span className="text-xs bg-rose-950/80 text-rose-200 font-semibold px-2.5 py-1 rounded-lg border border-rose-700 flex items-center gap-1">
                  <MapPin className="w-3 h-3" /> {location.trim()}
                </span>
              )}
            </div>
            <h2 className="text-lg font-bold text-white mt-2 leading-snug">
              {description || item.description}
            </h2>
          </div>
          <button 
            onClick={onClose}
            className="text-zinc-400 hover:text-white p-2 rounded-xl hover:bg-zinc-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-zinc-200 px-8 bg-zinc-50 text-xs font-bold">
          <button
            onClick={() => setActiveTab('pricing')}
            className={`py-3 px-4 border-b-2 flex items-center gap-2 transition cursor-pointer ${
              activeTab === 'pricing'
                ? 'border-zinc-900 text-zinc-900'
                : 'border-transparent text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <TrendingUp className="w-4 h-4" /> Edit SKU, Prices, Brand & Rule
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`py-3 px-4 border-b-2 flex items-center gap-2 transition cursor-pointer ${
              activeTab === 'history'
                ? 'border-zinc-900 text-zinc-900'
                : 'border-transparent text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <History className="w-4 h-4" /> Price Revisions ({item.priceHistory ? item.priceHistory.length : 0})
          </button>
        </div>

        {/* Content */}
        <div className="p-6 sm:p-8 overflow-y-auto space-y-5">
          {activeTab === 'pricing' ? (
            <form onSubmit={(e) => { e.preventDefault(); setShowConfirmModal(true); }} className="space-y-5">
              
              {/* SKU, Old SKU, Brand Dropdown, GST & HSN */}
              <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-4.5 space-y-4">
                <div className="flex items-center gap-2 border-b border-slate-200/80 pb-2">
                  <PercentCircle className="w-4 h-4 text-blue-600" />
                  <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    SKU, Old SKU, Brand & Tax Slab
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block">Active Part Number / SKU:</label>
                    <input
                      type="text"
                      value={partCodeInput}
                      onChange={(e) => setPartCodeInput(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold text-slate-900 uppercase focus:outline-none focus:border-blue-600"
                    />
                    {hasSkuChange && (
                      <span className="text-[10px] text-amber-700 font-semibold block">
                        Previous SKU "{item.partCode}" will be merged & tagged as Old SKU (no duplicate row).
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 flex items-center gap-1">
                      <GitFork className="w-3 h-3 text-amber-600" />
                      <span>Old SKU(s) / Previous Part # (comma separated):</span>
                    </label>
                    <input
                      type="text"
                      value={oldSkusInput}
                      onChange={(e) => setOldSkusInput(e.target.value)}
                      placeholder="e.g. OLD101, PREV202"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-mono font-semibold text-slate-900 uppercase focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  {/* Brand Dropdown */}
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block">Brand (Dropdown):</label>
                    <select
                      value={brandSelect}
                      onChange={(e) => setBrandSelect(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900 focus:outline-none focus:border-blue-600"
                    >
                      {existingBrands.map(b => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                      <option value="CUSTOM">+ Custom Brand...</option>
                    </select>
                    {brandSelect === 'CUSTOM' && (
                      <input
                        type="text"
                        value={customBrand}
                        onChange={(e) => setCustomBrand(e.target.value)}
                        placeholder="Type new brand name"
                        className="mt-1.5 w-full bg-white border border-blue-400 rounded-xl px-3 py-1.5 font-semibold text-slate-900 focus:outline-none"
                      />
                    )}
                  </div>

                  {/* Dynamic GST Slab Dropdown */}
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 flex items-center justify-between">
                      <span>GST Tax Slab:</span>
                      <span className="text-[10px] text-emerald-700 font-mono">{gst}</span>
                    </label>
                    <select
                      value={gst}
                      onChange={(e) => setGst(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900 focus:outline-none focus:border-blue-600"
                    >
                      {taxSlabs.map(slab => (
                        <option key={slab} value={slab}>{slab} GST</option>
                      ))}
                      {!taxSlabs.includes(gst) && <option value={gst}>{gst} GST</option>}
                    </select>
                  </div>

                  {/* HSN */}
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block">HSN Code:</label>
                    <input
                      type="text"
                      value={hsn}
                      onChange={(e) => setHsn(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block">Item Description:</label>
                    <input
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-medium text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 flex items-center justify-between">
                      <span>Warranty (e.g. 45G + 20P):</span>
                      {parseWarrantyDisplay(warranty)?.sublabel && (
                        <span className="text-[10px] text-purple-700 font-semibold">{parseWarrantyDisplay(warranty).sublabel}</span>
                      )}
                    </label>
                    <input
                      type="text"
                      value={warranty}
                      onChange={(e) => setWarranty(e.target.value)}
                      placeholder="e.g. 45G + 20P or 48M"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-mono font-semibold text-purple-900 focus:outline-none focus:border-purple-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-rose-500" />
                      <span>Rack / Stock Location (Pick or Type):</span>
                    </label>
                    <LocationField
                      value={location}
                      onChange={setLocation}
                      options={stockLocationOptions}
                      onAddCustomLocation={handleSaveCustomLocation}
                      inputClassName="w-full pl-8 pr-14 py-2 bg-white border border-slate-300 rounded-xl font-semibold text-slate-900 focus:border-blue-600 focus:outline-none text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block">
                      Category (Auto: {resolveBrandCategory(resolvedBrand, globalSettings)}):
                    </label>
                    <select
                      value={categoryOverride}
                      onChange={(e) => setCategoryOverride(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900 focus:outline-none focus:border-blue-600"
                    >
                      <option value="">Auto ({resolveBrandCategory(resolvedBrand, globalSettings)})</option>
                      {categoryList.map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                      <option value="__CUSTOM__">+ Custom Category...</option>
                    </select>
                    {categoryOverride === '__CUSTOM__' && (
                      <input
                        type="text"
                        value={customCategoryInput}
                        onChange={(e) => setCustomCategoryInput(e.target.value)}
                        placeholder="Type new category name"
                        className="mt-1.5 w-full bg-white border border-blue-400 rounded-xl px-3 py-1.5 font-semibold text-slate-900 focus:outline-none"
                      />
                    )}
                  </div>
                </div>

                {Array.isArray(globalSettings?.customColumns) && globalSettings.customColumns.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                    {globalSettings.customColumns.map(cCol => (
                      <div key={cCol.id} className="space-y-1">
                        <label className="font-bold text-purple-900 block">{cCol.label}:</label>
                        <input
                          type="text"
                          value={customFields[cCol.id] || ''}
                          onChange={(e) => setCustomFields(prev => ({ ...prev, [cCol.id]: e.target.value }))}
                          className="w-full bg-white border border-purple-200 rounded-xl px-3 py-1.5 font-medium text-slate-900 focus:outline-none focus:border-purple-600"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Editable NDP, Auto TIP, Editable MRP */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-1.5">
                  <label className="font-bold text-slate-600 uppercase tracking-wider block text-[10px]">
                    Purchase Cost (NDP) ₹
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={ndp}
                    onChange={(e) => setNdp(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono font-black text-lg text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                  <label className="flex items-center gap-1.5 pt-1 text-[11px] font-semibold text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ndpIncludesGst || mode === 'NDP_INCL_GST'}
                      disabled={mode === 'NDP_INCL_GST'}
                      onChange={(e) => setNdpIncludesGst(e.target.checked)}
                      className="rounded text-blue-600"
                    />
                    <span>NDP includes GST</span>
                  </label>
                </div>

                <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-3.5 space-y-1.5">
                  <span className="font-bold text-amber-800 uppercase tracking-wider block text-[10px]">
                    Purchase Cost (with GST)
                  </span>
                  <div className="text-2xl font-black text-amber-950 font-mono py-1">
                    ₹{formatExactCurrency(preview.tip)}
                  </div>
                  <span className="text-[11px] text-amber-700 block">
                    {preview.ndpIncludesGst ? 'GST already included in cost' : `Cost + ${gst} GST`}
                  </span>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-1.5">
                  <label className="font-bold text-slate-600 uppercase tracking-wider block text-[10px]">
                    Printed Retail MRP ₹
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={mrp}
                    onChange={(e) => setMrp(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono font-black text-lg text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                  <span className="text-[11px] text-slate-400 block">GST already included in MRP</span>
                </div>
              </div>

              {/* Pricing Mode Cards (Strictly 3 Formulas + Fixed Price + Fixed Profit + Global) */}
              <div>
                <label className="block text-xs font-bold text-slate-900 mb-2.5 uppercase tracking-wider">
                  Pricing & Fixed Amount Rule for this Product:
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  
                  {/* Global Default */}
                  <div 
                    onClick={() => setMode('GLOBAL')}
                    className={`p-3 rounded-2xl border-2 cursor-pointer transition flex items-start justify-between ${
                      mode === 'GLOBAL'
                        ? 'border-zinc-900 bg-zinc-900 text-white shadow-xs'
                        : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                        <span>Use {resolvedBrand} Brand Rule</span>
                      </div>
                      <p className={`text-[11px] mt-0.5 ${mode === 'GLOBAL' ? 'text-zinc-300' : 'text-slate-500'}`}>
                        {globalModeMeta?.shortLabel} @ {effectiveBrandPct}%
                      </p>
                    </div>
                    {mode === 'GLOBAL' && <Check className="w-4 h-4 text-white shrink-0" />}
                  </div>

                  {/* Mode 1: Cost (with GST Included) + Profit % */}
                  <div 
                    onClick={() => setMode('NDP_INCL_GST')}
                    className={`p-3 rounded-2xl border-2 cursor-pointer transition flex items-start justify-between ${
                      mode === 'NDP_INCL_GST'
                        ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                        : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <div>
                      <span className="text-xs font-bold block">1. Cost (GST Included) + Profit %</span>
                      <p className={`text-[11px] mt-0.5 ${mode === 'NDP_INCL_GST' ? 'text-blue-100' : 'text-slate-500'}`}>
                        Adds profit % directly onto cost
                      </p>
                    </div>
                    {mode === 'NDP_INCL_GST' && <Check className="w-4 h-4 text-white shrink-0" />}
                  </div>

                  {/* Mode 2: MRP + Profit % */}
                  <div 
                    onClick={() => setMode('MRP_MARKUP')}
                    className={`p-3 rounded-2xl border-2 cursor-pointer transition flex items-start justify-between ${
                      mode === 'MRP_MARKUP'
                        ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                        : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <div>
                      <span className="text-xs font-bold block">2. MRP + Profit %</span>
                      <p className={`text-[11px] mt-0.5 ${mode === 'MRP_MARKUP' ? 'text-emerald-100' : 'text-slate-500'}`}>
                        MRP + Profit % (GST included in MRP)
                      </p>
                    </div>
                    {mode === 'MRP_MARKUP' && <Check className="w-4 h-4 text-white shrink-0" />}
                  </div>

                  {/* Mode 3: Cost + GST + Profit % */}
                  <div 
                    onClick={() => setMode('TIP_MARKUP')}
                    className={`p-3 rounded-2xl border-2 cursor-pointer transition flex items-start justify-between ${
                      mode === 'TIP_MARKUP'
                        ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                        : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <div>
                      <span className="text-xs font-bold block">3. Cost + GST + Profit %</span>
                      <p className={`text-[11px] mt-0.5 ${mode === 'TIP_MARKUP' ? 'text-indigo-100' : 'text-slate-500'}`}>
                        Adds GST to cost, then adds Profit %
                      </p>
                    </div>
                    {mode === 'TIP_MARKUP' && <Check className="w-4 h-4 text-white shrink-0" />}
                  </div>

                  {/* Mode 4: Fixed Final Selling Price (₹) */}
                  <div 
                    onClick={() => {
                      if (mode !== 'FIXED_PRICE') setValue(Math.round(preview.finalPriceWithTax));
                      setMode('FIXED_PRICE');
                    }}
                    className={`p-3 rounded-2xl border-2 cursor-pointer transition flex items-start justify-between ${
                      mode === 'FIXED_PRICE'
                        ? 'border-amber-600 bg-amber-600 text-white shadow-xs'
                        : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <div>
                      <span className="text-xs font-bold block">Fixed Final Selling Price (₹)</span>
                      <p className={`text-[11px] mt-0.5 ${mode === 'FIXED_PRICE' ? 'text-amber-100' : 'text-slate-500'}`}>
                        Sell directly at an exact flat ₹ rate
                      </p>
                    </div>
                    {mode === 'FIXED_PRICE' && <Check className="w-4 h-4 text-white shrink-0" />}
                  </div>

                  {/* Mode 5: Fixed Rupee Profit (+₹) */}
                  <div 
                    onClick={() => {
                      if (mode !== 'FIXED_PROFIT') setValue(50);
                      setMode('FIXED_PROFIT');
                    }}
                    className={`p-3 rounded-2xl border-2 cursor-pointer transition flex items-start justify-between ${
                      mode === 'FIXED_PROFIT'
                        ? 'border-amber-600 bg-amber-600 text-white shadow-xs'
                        : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <div>
                      <span className="text-xs font-bold block">Fixed Profit Amount (+₹)</span>
                      <p className={`text-[11px] mt-0.5 ${mode === 'FIXED_PROFIT' ? 'text-amber-100' : 'text-slate-500'}`}>
                        Purchase (TIP) + flat ₹ profit
                      </p>
                    </div>
                    {mode === 'FIXED_PROFIT' && <Check className="w-4 h-4 text-white shrink-0" />}
                  </div>

                </div>

                {/* Input Box for Custom Mode */}
                {mode !== 'GLOBAL' && (
                  <div className="mt-3.5 p-4 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-slate-900 block">
                        {mode === 'FIXED_PRICE'
                          ? 'Enter Fixed Selling Price (₹ Incl. GST):'
                          : mode === 'FIXED_PROFIT'
                            ? 'Enter Fixed Profit Amount (₹ Above TIP/Cost):'
                            : 'Enter Profit Percentage (%):'}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {mode === 'FIXED_PRICE' || mode === 'FIXED_PROFIT'
                          ? 'Fixed rupee amount preserved cleanly on future uploads'
                          : 'Formula percentage for this item'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono">
                      {(mode === 'FIXED_PRICE' || mode === 'FIXED_PROFIT') && (
                        <span className="font-bold text-slate-700 text-sm">₹</span>
                      )}
                      <input
                        type="number"
                        step="any"
                        value={value}
                        onChange={(e) => setValue(e.target.value)}
                        className="w-28 px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-center font-mono font-bold text-sm text-slate-900 focus:outline-none focus:border-blue-600"
                      />
                      {mode !== 'FIXED_PRICE' && mode !== 'FIXED_PROFIT' && (
                        <span className="font-bold text-slate-700 text-sm">%</span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Carry Change to Similar Fields Option */}
              {hasImportantChange && (
                <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-4 space-y-3 text-xs">
                  <div className="flex items-center gap-2 font-bold text-blue-950">
                    <Share2 className="w-4 h-4 text-blue-600" />
                    <span>Carry this change to other similar products?</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      { id: 'SINGLE', label: 'Only This Product' },
                      { id: 'BRAND_HSN', label: `All "${item.brand}" + HSN ${hsn}` },
                      { id: 'BRAND', label: `All "${item.brand}" Products` }
                    ].map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setCarryScope(opt.id)}
                        className={`px-3 py-2 rounded-xl border font-bold text-center transition cursor-pointer ${
                          carryScope === opt.id
                            ? 'bg-blue-600 text-white border-blue-700'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-blue-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {carryScope !== 'SINGLE' && (
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <span className="font-semibold text-blue-900">Fields to carry:</span>
                      {[
                        { id: 'gst', label: `GST (${gst})` },
                        { id: 'pricingOverride', label: 'Pricing Rule / Fixed Value' },
                        { id: 'brand', label: `Brand (${resolvedBrand})` },
                        { id: 'ndpIncludesGst', label: 'NDP GST Mode' }
                      ].map(f => (
                        <label key={f.id} className="flex items-center gap-1.5 cursor-pointer font-semibold text-slate-800">
                          <input
                            type="checkbox"
                            checked={carryFields.includes(f.id)}
                            onChange={() => handleToggleCarryField(f.id)}
                            className="rounded text-blue-600"
                          />
                          <span>{f.label}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Live Impact Preview */}
              <div className="bg-zinc-900 text-white rounded-3xl p-5 space-y-3.5">
                <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                    <span className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                      Live Exact Rate Preview
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-amber-300">
                    TIP: ₹{formatExactCurrency(preview.tip)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-zinc-800/80 border border-zinc-700/80 rounded-2xl p-3">
                    <span className="text-[11px] text-zinc-400 block">Base Excl. GST</span>
                    <span className="text-lg font-bold font-mono text-white">
                      ₹{formatExactCurrency(preview.sellingPriceExclTax)}
                    </span>
                  </div>

                  <div className="bg-zinc-800/80 border border-zinc-700/80 rounded-2xl p-3">
                    <span className="text-[11px] text-zinc-400 block">GST Component ({gst})</span>
                    <span className="text-lg font-bold font-mono text-blue-300">
                      ₹{formatExactCurrency(preview.taxAmount)}
                    </span>
                  </div>

                  <div className="bg-zinc-800 border-2 border-emerald-500/60 rounded-2xl p-3">
                    <span className="text-[11px] font-bold text-emerald-400 uppercase block">
                      Final Customer Rate
                    </span>
                    <span className="text-2xl font-black font-mono text-emerald-300">
                      ₹{formatExactCurrency(preview.finalPriceWithTax)}
                    </span>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-zinc-800 flex items-center justify-between text-xs">
                  <span className="text-zinc-400">Net Profit (Final − TIP):</span>
                  <span className="font-bold text-emerald-400 font-mono text-sm bg-zinc-800 px-3 py-1 rounded-xl border border-zinc-700">
                    ₹{formatExactCurrency(preview.profitAmount)} ({preview.profitPercentOnCost}%)
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between pt-2">
                {currentOverride ? (
                  <button
                    type="button"
                    onClick={() => { setMode('GLOBAL'); setValue(globalSettings?.defaultProfitPercent ?? 15); }}
                    className="text-xs text-red-600 hover:text-red-700 font-bold flex items-center gap-1.5 hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset to Store Global Rule
                  </button>
                ) : <div />}

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 border border-slate-300 rounded-xl font-semibold text-slate-700 hover:bg-slate-100 transition text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-xs transition flex items-center gap-2 text-xs cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-4 h-4" /> Save Changes
                  </button>
                </div>
              </div>

            </form>
          ) : (
            <div className="space-y-4">
              {(!item.priceHistory || item.priceHistory.length === 0) ? (
                <div className="text-center py-16 bg-slate-50 rounded-2xl border border-dashed border-slate-300">
                  <History className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <p className="text-xs font-bold text-slate-700">No Prior Price Revisions</p>
                </div>
              ) : (
                <div className="border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
                  {item.priceHistory.map((rev, idx) => (
                    <div key={idx} className="p-3.5 hover:bg-slate-50 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-bold text-slate-900 block">{rev.sourceFile || 'Supplier Update'}</span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(rev.date).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <div className="flex items-center gap-5 font-mono text-xs">
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-bold">NDP</span>
                          <span className="font-bold text-slate-800">₹{formatExactCurrency(rev.ndp)}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-bold">MRP</span>
                          <span className="font-bold text-slate-800">₹{formatExactCurrency(rev.mrp)}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-bold">Selling</span>
                          <span className="font-bold text-emerald-700">₹{formatExactCurrency(rev.sellingPrice)}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

      </div>

      {/* Confirmation Modal */}
      <ConfirmModal
        isOpen={showConfirmModal}
        title="Confirm Product Update"
        message={`Save updates to ${partCodeInput.trim().toUpperCase()}?`}
        confirmText="Yes, Save Changes"
        cancelText="Cancel"
        type="primary"
        onConfirm={() => {
          setShowConfirmModal(false);
          executeSave();
        }}
        onCancel={() => setShowConfirmModal(false)}
      >
        <div className="mt-2.5 p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1 font-mono text-[11px]">
          <div>• Part Code: <strong>{partCodeInput.trim().toUpperCase()}</strong> {hasSkuChange && `(Old SKU tagged: ${item.partCode})`}</div>
          <div>• Brand: <strong>{resolvedBrand}</strong> | GST: <strong>{gst}</strong></div>
          <div>• NDP: <strong>₹{formatExactCurrency(ndp)}</strong> | TIP: <strong>₹{formatExactCurrency(preview.tip)}</strong></div>
          <div>• Customer Final Rate: <strong className="text-emerald-700">₹{formatExactCurrency(preview.finalPriceWithTax)}</strong></div>
          {carryScope !== 'SINGLE' && (
            <div className="text-blue-700 font-sans font-bold pt-1">
              • Carrying selected changes to {carryScope === 'BRAND_HSN' ? `matching Brand + HSN (${hsn})` : `all "${item.brand}" items`}!
            </div>
          )}
        </div>
      </ConfirmModal>
    </div>
  );
}
