import React, { useState, useEffect } from 'react';
import { X, Check, Plus, MapPin, BatteryCharging, CircleDot, Package, ChevronDown } from 'lucide-react';
import ConfirmModal from './ConfirmModal';
import LocationField from './LocationField';
import PricingRulePicker from './PricingRulePicker';
import { backdropCloseProps } from '../utils/modalHelper';
import { updateGlobalSettings } from '../api';
import { getProductCategoriesList, getStockLocationsList, resolveBrandCategory } from '../utils/categories';
import {
  DEFAULT_TAX_SLABS,
  calculateItemPricingClient,
  formatExactCurrency
} from '../utils/pricing';

export default function AddProductModal({
  isOpen,
  onClose,
  onProductAdded,
  existingBrands = [],
  settings = {},
  initialValues = null,
  customTitle = '',
  customSubtitle = ''
}) {
  const brandOptions = existingBrands.length > 0
    ? existingBrands
    : ['MG India', 'Bajaj', 'Bosch', 'Exide', 'BKT', 'MRF', 'Mahindra', 'Tractor Implements'];

  const taxSlabs = Array.isArray(settings?.taxSlabs) && settings.taxSlabs.length > 0
    ? settings.taxSlabs
    : DEFAULT_TAX_SLABS;

  const categoryList = getProductCategoriesList(settings);
  const pickBrand = (preferred, fallback) => {
    for (const p of preferred) {
      const hit = brandOptions.find(b => b.toLowerCase().includes(p.toLowerCase()));
      if (hit) return hit;
    }
    return fallback;
  };
  const pickCategory = (preferred) => {
    for (const p of preferred) {
      const hit = categoryList.find(c => c.toLowerCase().includes(p.toLowerCase()));
      if (hit) return hit;
    }
    return '';
  };

  // Template selector: 'NONE' | 'BATTERY' | 'TYRE'
  const [templateType, setTemplateType] = useState('NONE');
  const [showMoreDetails, setShowMoreDetails] = useState(false);

  const [partCode, setPartCode] = useState('');
  const [oldSku, setOldSku] = useState('');
  const [description, setDescription] = useState('');
  const [brand, setBrand] = useState(brandOptions.includes('Bajaj') ? 'Bajaj' : brandOptions[0]);
  const [customBrand, setCustomBrand] = useState('');
  const [hsn, setHsn] = useState('84329090');
  const [gst, setGst] = useState(taxSlabs.includes('18%') ? '18%' : taxSlabs[0]);
  const [ndp, setNdp] = useState('');
  const [mrp, setMrp] = useState('');
  const [warranty, setWarranty] = useState('');
  const [location, setLocation] = useState('');
  const [categoryOverride, setCategoryOverride] = useState('');
  const [customCategoryInput, setCustomCategoryInput] = useState('');
  const [localSavedLocations, setLocalSavedLocations] = useState([]);
  const [customFields, setCustomFields] = useState({});
  const [ndpIncludesGst, setNdpIncludesGst] = useState(false);

  const stockLocationOptions = Array.from(new Set([...getStockLocationsList(settings), ...localSavedLocations]));

  const [formulaMode, setFormulaMode] = useState('TIP_MARKUP');
  const [formulaValue, setFormulaValue] = useState(settings?.defaultProfitPercent ?? 15);
  const [isRegularlySold, setIsRegularlySold] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);

  const applyTemplate = (type) => {
    setTemplateType(type);
    setError('');
    if (type === 'BATTERY') {
      setBrand(pickBrand(['exide', 'amaron', 'luminous'], brandOptions[0]));
      setCategoryOverride(pickCategory(['battery', 'batteries']));
      setHsn('85071000');
      setGst(taxSlabs.includes('28%') ? '28%' : (taxSlabs.includes('18%') ? '18%' : taxSlabs[0]));
      setNdpIncludesGst(false);
      setFormulaMode('TIP_MARKUP');
      setFormulaValue(settings?.defaultProfitPercent ?? 12);
      if (!warranty) setWarranty('24F + 24P');
    } else if (type === 'TYRE') {
      setBrand(pickBrand(['bkt', 'mrf', 'ceat', 'apollo'], brandOptions[0]));
      setCategoryOverride(pickCategory(['tyre', 'tire']));
      setHsn('40117000');
      setGst(taxSlabs.includes('18%') ? '18%' : taxSlabs[0]);
      setNdpIncludesGst(true);
      setFormulaMode('MRP_MARKUP_RS');
      setFormulaValue(500);
      setWarranty('');
    } else {
      setCategoryOverride('');
      setHsn('84329090');
      setGst(taxSlabs.includes('18%') ? '18%' : taxSlabs[0]);
      setNdpIncludesGst(false);
      setFormulaMode('TIP_MARKUP');
      setFormulaValue(settings?.defaultProfitPercent ?? 15);
      setWarranty('');
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setTemplateType('NONE');
    setShowMoreDetails(false);
    setPartCode(initialValues?.partCode ? String(initialValues.partCode).trim().toUpperCase() : '');
    setOldSku(initialValues?.oldSku || '');
    setDescription(initialValues?.description || '');
    const initBrand = initialValues?.brand;
    setBrand(
      initBrand && brandOptions.some(b => b.toLowerCase() === String(initBrand).toLowerCase())
        ? brandOptions.find(b => b.toLowerCase() === String(initBrand).toLowerCase())
        : (brandOptions.includes('Bajaj') ? 'Bajaj' : brandOptions[0])
    );
    setCustomBrand('');
    setHsn(initialValues?.hsn || '84329090');
    const initGst = initialValues?.gst;
    setGst(
      initGst && taxSlabs.includes(initGst)
        ? initGst
        : (taxSlabs.includes('18%') ? '18%' : taxSlabs[0])
    );
    setNdp(initialValues?.ndp !== undefined && initialValues?.ndp !== null && initialValues?.ndp !== '' ? String(initialValues.ndp) : '');
    setMrp(initialValues?.mrp !== undefined && initialValues?.mrp !== null && initialValues?.mrp !== '' ? String(initialValues.mrp) : '');
    setWarranty(initialValues?.warranty || '');
    setLocation(initialValues?.location || '');
    setCategoryOverride(initialValues?.category || '');
    setCustomCategoryInput('');
    setCustomFields({});
    setNdpIncludesGst(Boolean(initialValues?.ndpIncludesGst));
    setFormulaMode('TIP_MARKUP');
    setFormulaValue(settings?.defaultProfitPercent ?? 15);
    setIsRegularlySold(initialValues?.isRegularlySold !== undefined ? Boolean(initialValues.isRegularlySold) : true);
    setError('');
    setShowConfirm(false);
  }, [isOpen, initialValues]);

  const handleSaveCustomLocation = async (newLoc) => {
    const clean = String(newLoc || '').trim();
    if (!clean) return;
    setLocalSavedLocations(prev => Array.from(new Set([...prev, clean])));
    const existing = Array.isArray(settings?.stockLocations) ? settings.stockLocations : [];
    if (!existing.some(l => l.toLowerCase() === clean.toLowerCase())) {
      await updateGlobalSettings({ ...settings, stockLocations: [...existing, clean] });
    }
  };

  if (!isOpen) return null;

  const resolvedBrand = brand === 'CUSTOM' ? (customBrand.trim() || 'Custom') : brand;
  const previewOverride = { mode: formulaMode, value: Number(formulaValue) || 0 };

  const preview = calculateItemPricingClient(
    {
      ndp: Number(ndp) || 0,
      mrp: Number(mrp) || 0,
      gst,
      ndpIncludesGst,
      brand: resolvedBrand
    },
    settings,
    previewOverride
  );

  const effectiveMrp = (mrp !== '' && Number(mrp) > 0) ? Number(mrp) : preview.finalPriceWithTax;

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    if (!partCode.trim()) {
      setError(templateType === 'TYRE' ? 'Tyre size / key is required.' : 'Part Code / SKU is required.');
      return;
    }
    const ndpNum = ndp === '' ? 0 : Number(ndp);
    const mrpNum = mrp === '' ? 0 : Number(mrp);
    if (ndp !== '' && (isNaN(ndpNum) || ndpNum < 0)) {
      setError('Cost (NDP) must be a valid non-negative number.');
      return;
    }
    if (mrp !== '' && (isNaN(mrpNum) || mrpNum < 0)) {
      setError('Retail MRP must be a valid non-negative number.');
      return;
    }
    if (Number(formulaValue) < 0 || Number.isNaN(Number(formulaValue))) {
      setError('Profit / selling value cannot be negative.');
      return;
    }
    if (formulaMode === 'FIXED_PRICE' && !(Number(formulaValue) > 0)) {
      setError('Enter a Fixed Selling Price greater than ₹0.');
      return;
    }
    if (formulaMode !== 'FIXED_PRICE' && ndpNum <= 0 && mrpNum <= 0) {
      setError('Enter Cost (NDP), Retail MRP, or choose Fixed Price (e.g. ₹20 for a small pin).');
      return;
    }
    setShowConfirm(true);
  };

  const executeAdd = async () => {
    setIsSubmitting(true);
    try {
      const oldSkusArr = oldSku
        .split(',')
        .map(s => s.trim().toUpperCase())
        .filter(Boolean);

      await onProductAdded({
        partCode: partCode.trim().toUpperCase(),
        previousPartCodes: oldSkusArr,
        description: description.trim() || (templateType === 'TYRE' ? partCode.trim().toUpperCase() : 'Automotive Spare Part'),
        brand: resolvedBrand,
        category: categoryOverride === '__CUSTOM__' ? customCategoryInput.trim() : categoryOverride,
        location: location.trim(),
        hsn: hsn.trim() || '84329090',
        gst: gst.endsWith('%') ? gst : `${gst}%`,
        ndp: ndp !== '' ? Number(ndp) : 0,
        mrp: mrp !== '' && Number(mrp) > 0 ? Number(mrp) : 0,
        warranty: warranty.trim() || undefined,
        customFields,
        ndpIncludesGst,
        pricingOverride: previewOverride,
        isRegularlySold
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to add product');
    } finally {
      setIsSubmitting(false);
    }
  };

  const templates = [
    { id: 'NONE', label: 'No Template', sub: 'Part / Pin / Any', icon: Package },
    { id: 'BATTERY', label: 'Battery', sub: 'Warranty + Cost Rule', icon: BatteryCharging },
    { id: 'TYRE', label: 'Tyre', sub: 'Size + MRP + ₹ Rule', icon: CircleDot }
  ];

  return (
    <div {...backdropCloseProps(onClose)} className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 p-4 animate-pop print:hidden">
      <div className="bg-white rounded-3xl shadow-elevated border border-slate-200/90 w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Sticky Header */}
        <div className="bg-zinc-900 px-6 py-3.5 flex items-center justify-between text-white border-b border-zinc-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center text-white shrink-0">
              <Plus className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-black text-white">{customTitle || 'Add New Product'}</h2>
              <p className="text-[11px] text-zinc-400">{customSubtitle || 'Pick a quick template or start blank — Cost & MRP are optional'}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close add product modal" className="text-zinc-300 hover:text-white p-1.5 rounded-lg hover:bg-zinc-800 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
            {/* Quick Start Template Selector */}
            <div className="grid grid-cols-3 gap-2">
              {templates.map(t => {
                const Icon = t.icon;
                const active = templateType === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => applyTemplate(t.id)}
                    className={`px-3 py-2.5 rounded-2xl border-2 text-left transition-colors cursor-pointer flex items-center gap-2.5 ${
                      active
                        ? 'border-zinc-900 bg-zinc-900 text-white'
                        : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-400' : 'text-slate-500'}`} />
                    <div className="min-w-0">
                      <div className="font-extrabold text-xs leading-tight truncate">{t.label}</div>
                      <div className={`text-[11px] truncate ${active ? 'text-zinc-300' : 'text-slate-500'}`}>{t.sub}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            {error && (
              <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-900 font-bold text-xs">
                {error}
              </div>
            )}

            {/* Essential Identity Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1 sm:col-span-2">
                <label className="font-bold text-slate-700 block">
                  {templateType === 'TYRE' ? 'Tyre Size / Key *' : templateType === 'BATTERY' ? 'Battery Model / SKU *' : 'Part Code / SKU *'}
                </label>
                <input
                  type="text"
                  required
                  value={partCode}
                  onChange={(e) => setPartCode(e.target.value)}
                  placeholder={
                    templateType === 'TYRE'
                      ? 'e.g. 12.4-28 12PR COMMANDER'
                      : templateType === 'BATTERY'
                        ? 'e.g. EPIQ35L'
                        : 'e.g. PIN-20 or BAJ-1002'
                  }
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold text-slate-900 uppercase focus:bg-white focus:border-blue-600"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 block">Brand *</label>
                <select
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900 focus:bg-white focus:border-blue-600"
                >
                  {brandOptions.map(b => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                  <option value="CUSTOM">+ Custom Brand...</option>
                </select>
              </div>
            </div>

            {brand === 'CUSTOM' && (
              <input
                type="text"
                value={customBrand}
                onChange={(e) => setCustomBrand(e.target.value)}
                placeholder="Type custom brand name (e.g. BKT, Tata, Hero)"
                className="w-full bg-white border border-blue-400 rounded-xl px-3 py-2 font-semibold text-slate-900"
              />
            )}

            <div className={`grid gap-3 ${templateType === 'BATTERY' ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1'}`}>
              <div className={`space-y-1 ${templateType === 'BATTERY' ? 'sm:col-span-2' : ''}`}>
                <label className="font-bold text-slate-700 block">Description / Item Name</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={
                    templateType === 'TYRE'
                      ? 'Optional (defaults to Tyre Size above)'
                      : templateType === 'BATTERY'
                        ? 'e.g. Exide EPIQ 35Ah Battery'
                        : 'e.g. Small Pin / Clutch Plate'
                  }
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-medium text-slate-900 focus:bg-white focus:border-blue-600"
                />
              </div>

              {templateType === 'BATTERY' && (
                <div className="space-y-1">
                  <label className="font-bold text-purple-900 block">Warranty (e.g. 24F + 24P)</label>
                  <input
                    type="text"
                    value={warranty}
                    onChange={(e) => setWarranty(e.target.value)}
                    placeholder="e.g. 45F + 20P"
                    className="w-full bg-purple-50/40 border border-purple-300 rounded-xl px-3 py-2 font-mono font-bold text-purple-950 focus:bg-white focus:border-purple-600"
                  />
                </div>
              )}
            </div>

            {/* Clean Price & GST Row */}
            <div className="grid grid-cols-3 gap-3 items-end">
              <div className="space-y-1">
                <label className="font-bold text-slate-700 block truncate">Cost (NDP) ₹</label>
                <input
                  type="number"
                  step="any"
                  value={ndp}
                  onChange={(e) => setNdp(e.target.value)}
                  placeholder="Optional"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold text-slate-900 focus:bg-white focus:border-blue-600"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 block truncate">
                  {templateType === 'TYRE' ? 'MRP / RCP ₹' : 'Retail MRP ₹'}
                </label>
                <input
                  type="number"
                  step="any"
                  value={mrp}
                  onChange={(e) => setMrp(e.target.value)}
                  placeholder="Optional"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold text-slate-900 focus:bg-white focus:border-blue-600"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 block truncate">GST Slab</label>
                <select
                  value={gst}
                  onChange={(e) => setGst(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900 focus:bg-white focus:border-blue-600"
                >
                  {taxSlabs.map(slab => (
                    <option key={slab} value={slab}>{slab}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Unified Pricing Rule Picker */}
            <div className="space-y-2 pt-1">
              <span className="font-extrabold text-slate-900 uppercase tracking-wider text-[11px] block">
                Selling Price Rule
              </span>
              <PricingRulePicker
                mode={formulaMode}
                value={formulaValue}
                onChangeMode={setFormulaMode}
                onChangeValue={setFormulaValue}
                costIncludesGst={ndpIncludesGst || formulaMode === 'NDP_INCL_GST'}
                onToggleCostIncludesGst={(incl) => setNdpIncludesGst(incl)}
                onPickFixedPrice={() => {
                  if (preview.finalPriceWithTax > 0) setFormulaValue(Math.round(preview.finalPriceWithTax));
                  else setFormulaValue('');
                }}
                hasCost={Number(ndp) > 0}
                hasMrp={Number(mrp) > 0}
              />

              {/* Compact Finance Glass-Box Summary */}
              <div className={`rounded-2xl p-3.5 font-mono text-xs border flex flex-wrap items-center justify-between gap-2 ${
                preview.marginWarning
                  ? 'bg-red-950 text-white border-red-500'
                  : 'bg-zinc-900 text-white border-zinc-800'
              }`}>
                <div className="space-y-0.5 min-w-0">
                  <div className="text-[11px] text-zinc-300">
                    {preview.hasCost ? (
                      <>MSP: <strong className="text-amber-300">₹{formatExactCurrency(preview.tip)}</strong> • Excl. GST: ₹{formatExactCurrency(preview.sellingPriceExclTax)}</>
                    ) : (
                      <>Cost not entered • Excl. GST: ₹{formatExactCurrency(preview.sellingPriceExclTax)}</>
                    )}
                  </div>
                  <div className={`text-[11px] font-bold ${
                    !preview.hasCost
                      ? 'text-zinc-400'
                      : preview.marginWarning
                        ? 'text-red-300'
                        : 'text-emerald-400'
                  }`}>
                    {!preview.hasCost
                      ? 'Profit N/A until Cost (NDP) is added'
                      : preview.marginWarning
                        ? `⚠ Below MSP (−₹${formatExactCurrency(Math.abs(preview.profitAmount))})`
                        : `Profit: +₹${formatExactCurrency(preview.profitAmount)} (${preview.profitPercentOnCost}%)`}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[11px] text-zinc-400 block">Selling Rate</span>
                  <span className={`text-xl font-black ${preview.marginWarning ? 'text-red-300' : 'text-emerald-300'}`}>
                    ₹{formatExactCurrency(preview.finalPriceWithTax)}
                  </span>
                </div>
              </div>
            </div>

            {/* Collapsible Extra Details (keeps default modal super clean!) */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowMoreDetails(v => !v)}
                aria-expanded={showMoreDetails}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
              >
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showMoreDetails ? 'rotate-180' : ''}`} />
                <span>{showMoreDetails ? 'Hide Extra Details' : '+ More Details (Old SKU, HSN, Rack, Category)'}</span>
              </button>

              {showMoreDetails && (
                <div className="mt-3 p-3.5 bg-slate-50 border border-slate-200 rounded-2xl grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block">Old SKU (Optional)</label>
                    <input
                      type="text"
                      value={oldSku}
                      onChange={(e) => setOldSku(e.target.value)}
                      placeholder="e.g. BAJ-OLD-01"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-mono text-slate-900 uppercase"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block">HSN Code</label>
                    <input
                      type="text"
                      value={hsn}
                      onChange={(e) => setHsn(e.target.value)}
                      placeholder="84329090"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-mono text-slate-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-rose-500" />
                      <span>Rack / Location</span>
                    </label>
                    <LocationField
                      value={location}
                      onChange={setLocation}
                      options={stockLocationOptions}
                      onAddCustomLocation={handleSaveCustomLocation}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block">
                      Category (Auto: {resolveBrandCategory(resolvedBrand, settings)})
                    </label>
                    <select
                      value={categoryOverride}
                      onChange={(e) => setCategoryOverride(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900"
                    >
                      <option value="">Auto ({resolveBrandCategory(resolvedBrand, settings)})</option>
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
                        placeholder="Type category name"
                        className="mt-1.5 w-full bg-white border border-blue-400 rounded-xl px-3 py-1.5 font-semibold"
                      />
                    )}
                  </div>
                  {templateType !== 'BATTERY' && (
                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 block">Warranty (Optional)</label>
                      <input
                        type="text"
                        value={warranty}
                        onChange={(e) => setWarranty(e.target.value)}
                        placeholder="e.g. 45F + 20P"
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-mono text-slate-900"
                      />
                    </div>
                  )}
                  {Array.isArray(settings?.customColumns) && settings.customColumns.map(cCol => (
                    <div key={cCol.id} className="space-y-1">
                      <label className="font-bold text-purple-900 block">{cCol.label}</label>
                      <input
                        type="text"
                        value={customFields[cCol.id] || ''}
                        onChange={(e) => setCustomFields(prev => ({ ...prev, [cCol.id]: e.target.value }))}
                        className="w-full bg-white border border-purple-200 rounded-xl px-3 py-2 text-slate-900"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs">
            <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={isRegularlySold}
                onChange={(e) => setIsRegularlySold(e.target.checked)}
                className="w-4 h-4 text-blue-600 rounded cursor-pointer"
              />
              <span>Add to <strong>Regular Store</strong></span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl font-bold text-slate-600 border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                <span>Add Product</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      <ConfirmModal
        isOpen={showConfirm}
        title="Confirm New Product"
        message={`Add ${partCode.toUpperCase()} under brand "${resolvedBrand}"?`}
        confirmText="Yes, Add Product"
        cancelText="Cancel"
        type="primary"
        onConfirm={() => {
          setShowConfirm(false);
          executeAdd();
        }}
        onCancel={() => setShowConfirm(false)}
      >
        <div className="mt-2 p-2.5 bg-slate-50 rounded-xl border border-slate-200 text-[11px] font-mono space-y-0.5">
          <div>• Key: {partCode.toUpperCase()} {oldSku && `(Old: ${oldSku.toUpperCase()})`}</div>
          <div>• Brand: {resolvedBrand} | GST: {gst} | Template: {templateType}</div>
          <div>• Cost: ₹{formatExactCurrency(ndp || 0)} | MRP: ₹{formatExactCurrency(effectiveMrp)}{!(Number(mrp) > 0) ? ' (Auto)' : ''}</div>
          <div>• Selling Rate: <strong className="text-emerald-700">₹{formatExactCurrency(preview.finalPriceWithTax)}</strong></div>
        </div>
      </ConfirmModal>
    </div>
  );
}
