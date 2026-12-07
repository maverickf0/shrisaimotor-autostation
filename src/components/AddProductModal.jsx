import React, { useState, useEffect } from 'react';
import { X, Check, Plus, Sparkles, MapPin } from 'lucide-react';
import ConfirmModal from './ConfirmModal';
import LocationField from './LocationField';
import { backdropCloseProps } from '../utils/modalHelper';
import { updateGlobalSettings } from '../api';
import { getProductCategoriesList, getStockLocationsList, resolveBrandCategory } from '../utils/categories';
import {
  DEFAULT_TAX_SLABS,
  PRICING_MODES,
  normalizePricingMode,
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
    : ['MG India', 'Bajaj', 'Bosch', 'Mahindra', 'Tractor Implements'];

  const taxSlabs = Array.isArray(settings?.taxSlabs) && settings.taxSlabs.length > 0
    ? settings.taxSlabs
    : DEFAULT_TAX_SLABS;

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

  const categoryList = getProductCategoriesList(settings);
  const stockLocationOptions = Array.from(new Set([...getStockLocationsList(settings), ...localSavedLocations]));

  // Formula selection inside Add Product
  const [formulaMode, setFormulaMode] = useState('GLOBAL'); // 'GLOBAL', 'NDP_INCL_GST', 'TIP_MARKUP', 'MRP_MARKUP', 'FIXED_PRICE', 'FIXED_PROFIT'
  const [formulaValue, setFormulaValue] = useState(settings?.defaultProfitPercent ?? 15);

  const [isRegularlySold, setIsRegularlySold] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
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
    setFormulaMode('GLOBAL');
    setFormulaValue(settings?.defaultProfitPercent ?? 15);
    setIsRegularlySold(Boolean(initialValues?.isRegularlySold));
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

  const previewOverride = formulaMode === 'GLOBAL'
    ? null
    : { mode: formulaMode, value: Number(formulaValue) || 0 };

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

  const effectiveMrp = (mrp !== '' && Number(mrp) > 0)
    ? Number(mrp)
    : preview.finalPriceWithTax;

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    if (!partCode.trim()) {
      setError('Part Code is required');
      return;
    }
    if (ndp === '' || isNaN(Number(ndp))) {
      setError('Cost NDP is required');
      return;
    }
    if (mrp !== '' && isNaN(Number(mrp))) {
      setError('Retail MRP must be a valid number');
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
        description: description.trim() || 'Automotive Spare Part',
        brand: resolvedBrand,
        category: categoryOverride === '__CUSTOM__' ? customCategoryInput.trim() : categoryOverride,
        location: location.trim(),
        hsn: hsn.trim() || '84329090',
        gst: gst.endsWith('%') ? gst : `${gst}%`,
        ndp: Number(ndp),
        mrp: mrp !== '' && Number(mrp) > 0 ? Number(mrp) : 0,
        warranty: warranty.trim() || undefined,
        customFields,
        ndpIncludesGst,
        pricingOverride: previewOverride,
        isRegularlySold
      });
      onClose();
      setPartCode('');
      setOldSku('');
      setDescription('');
      setNdp('');
      setMrp('');
      setLocation('');
      setCategoryOverride('');
      setCustomCategoryInput('');
    } catch (err) {
      setError(err.message || 'Failed to add product');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div {...backdropCloseProps(onClose)} className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 animate-pop print:hidden">
      <div className="bg-white rounded-3xl shadow-elevated border border-slate-200/90 w-full max-w-xl overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="bg-zinc-900 px-6 py-4 flex items-center justify-between text-white border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center text-white">
              <Plus className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">{customTitle || 'Add New Product with Live Formula'}</h2>
              <p className="text-[11px] text-zinc-400">{customSubtitle || 'Supports Brand, Old SKU, Tax Slab & Selling Price Calculation'}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-zinc-400 hover:text-white p-1 rounded-lg hover:bg-zinc-800 transition cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 text-xs">
          
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-900 font-semibold text-[11px]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="font-bold text-slate-700 block">Part Code / SKU *</label>
              <input
                type="text"
                required
                value={partCode}
                onChange={(e) => setPartCode(e.target.value)}
                placeholder="e.g. BAJ-1002"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold text-slate-900 uppercase focus:bg-white focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 block">Old SKU (Optional)</label>
              <input
                type="text"
                value={oldSku}
                onChange={(e) => setOldSku(e.target.value)}
                placeholder="e.g. BAJ-OLD-01"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono font-semibold text-slate-900 uppercase focus:bg-white focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 block">Brand *</label>
              <select
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600"
              >
                {brandOptions.map(b => (
                  <option key={b} value={b}>{b}</option>
                ))}
                <option value="CUSTOM">+ Custom Brand Name...</option>
              </select>
            </div>
          </div>

          {brand === 'CUSTOM' && (
            <div className="space-y-1">
              <label className="font-bold text-slate-700 block">Custom Brand Name</label>
              <input
                type="text"
                value={customBrand}
                onChange={(e) => setCustomBrand(e.target.value)}
                placeholder="Type brand name (e.g. Tata, Eicher, Hero)"
                className="w-full bg-slate-50 border border-blue-400 rounded-xl px-3 py-2 font-semibold text-slate-900 focus:bg-white focus:outline-none"
              />
            </div>
          )}

          <div className="space-y-1">
            <label className="font-bold text-slate-700 block">Description / Item Name</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Clutch Plate Assembly"
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-medium text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className="font-bold text-slate-700 block">Cost (NDP) ₹ *</label>
              <input
                type="number"
                step="any"
                required
                value={ndp}
                onChange={(e) => setNdp(e.target.value)}
                placeholder="0.00"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 block">Retail MRP ₹ (Optional)</label>
              <input
                type="number"
                step="any"
                value={mrp}
                onChange={(e) => setMrp(e.target.value)}
                placeholder={preview.finalPriceWithTax > 0 ? `Auto: ${formatExactCurrency(preview.finalPriceWithTax)}` : 'Optional'}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 block">GST Slab</label>
              <select
                value={gst}
                onChange={(e) => setGst(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600"
              >
                {taxSlabs.map(slab => (
                  <option key={slab} value={slab}>{slab}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 block">HSN Code</label>
              <input
                type="text"
                value={hsn}
                onChange={(e) => setHsn(e.target.value)}
                placeholder="84329090"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-bold text-slate-700 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-rose-500" />
                <span>Rack / Stock Location (Pick or Type)</span>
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
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600"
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
                  placeholder="Type new category name"
                  className="mt-1.5 w-full bg-white border border-blue-400 rounded-xl px-3 py-1.5 font-semibold"
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-bold text-slate-700 block">Warranty (Optional, e.g. 45F + 20P)</label>
              <input
                type="text"
                value={warranty}
                onChange={(e) => setWarranty(e.target.value)}
                placeholder="e.g. 45F + 20P"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono text-slate-900 focus:bg-white focus:outline-none focus:border-purple-600"
              />
            </div>

            {Array.isArray(settings?.customColumns) && settings.customColumns.map(cCol => (
              <div key={cCol.id} className="space-y-1">
                <label className="font-bold text-purple-900 block">{cCol.label}</label>
                <input
                  type="text"
                  value={customFields[cCol.id] || ''}
                  onChange={(e) => setCustomFields(prev => ({ ...prev, [cCol.id]: e.target.value }))}
                  className="w-full bg-slate-50 border border-purple-200 rounded-xl px-3 py-2 text-slate-900 focus:bg-white focus:outline-none focus:border-purple-600"
                />
              </div>
            ))}
          </div>

          {/* Pricing Formula Calculator Logic */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800">Selling Price Calculation Formula:</span>
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ndpIncludesGst || formulaMode === 'NDP_INCL_GST'}
                  disabled={formulaMode === 'NDP_INCL_GST'}
                  onChange={(e) => setNdpIncludesGst(e.target.checked)}
                />
                <span>NDP already includes GST</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={formulaMode}
                onChange={(e) => setFormulaMode(e.target.value)}
                className="sm:col-span-2 bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900 focus:outline-none focus:border-blue-600"
              >
                <option value="TIP_MARKUP">Cost + GST + Profit %</option>
                <option value="NDP_INCL_GST">Cost (GST Included) + Profit %</option>
                <option value="MRP_MARKUP">MRP + Profit % (GST already in MRP)</option>
                <option value="FIXED_PRICE">Fixed Final Selling Price (₹)</option>
                <option value="FIXED_PROFIT">Fixed Profit Amount (+₹)</option>
              </select>

              {formulaMode !== 'GLOBAL' && (
                <div className="flex items-center gap-1 bg-white border border-slate-300 rounded-xl px-2.5">
                  {(formulaMode === 'FIXED_PRICE' || formulaMode === 'FIXED_PROFIT') && (
                    <span className="font-mono font-bold text-slate-500">₹</span>
                  )}
                  <input
                    type="number"
                    step="any"
                    value={formulaValue}
                    onChange={(e) => setFormulaValue(e.target.value)}
                    className="w-full py-2 font-mono font-bold text-center text-slate-900 focus:outline-none"
                  />
                  {formulaMode !== 'FIXED_PRICE' && formulaMode !== 'FIXED_PROFIT' && (
                    <span className="font-mono font-bold text-slate-500">%</span>
                  )}
                </div>
              )}
            </div>

            {/* Live Calculation Output Bar */}
            <div className="bg-zinc-900 text-white rounded-xl p-3 flex items-center justify-between font-mono text-xs">
              <div>
                <div className="text-[10px] text-zinc-400">Purchase Cost (Incl GST): <strong className="text-amber-300">₹{formatExactCurrency(preview.tip)}</strong></div>
                <div className="text-[10px] text-emerald-400">Net Profit: +₹{formatExactCurrency(preview.profitAmount)} ({preview.profitPercentOnCost}%)</div>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-zinc-400 block">Selling Rate:</span>
                <span className="text-base font-black text-emerald-300">₹{formatExactCurrency(preview.finalPriceWithTax)}</span>
              </div>
            </div>
          </div>

          <div className="pt-1">
            <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={isRegularlySold}
                onChange={(e) => setIsRegularlySold(e.target.checked)}
                className="w-4 h-4 text-blue-600 rounded cursor-pointer"
              />
              <span>Add directly to <strong>Store Regular List</strong></span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Add Product</span>
            </button>
          </div>

        </form>
      </div>

      <ConfirmModal
        isOpen={showConfirm}
        title="Confirm New Product"
        message={`Add ${partCode.toUpperCase()} under brand "${resolvedBrand}" to your catalog?`}
        confirmText="Yes, Add to Catalog"
        cancelText="Cancel"
        type="primary"
        onConfirm={() => {
          setShowConfirm(false);
          executeAdd();
        }}
        onCancel={() => setShowConfirm(false)}
      >
        <div className="mt-2 p-2.5 bg-slate-50 rounded-xl border border-slate-200 text-[11px] font-mono space-y-0.5">
          <div>• Part Code: {partCode.toUpperCase()} {oldSku && `(Old SKU: ${oldSku.toUpperCase()})`}</div>
          <div>• Brand: {resolvedBrand} | GST: {gst}</div>
          <div>• NDP: ₹{formatExactCurrency(ndp)} | TIP: ₹{formatExactCurrency(preview.tip)} | MRP: ₹{formatExactCurrency(effectiveMrp)}{!(Number(mrp) > 0) ? ' (Auto)' : ''}</div>
          <div>• Calculated Selling Price: <strong className="text-emerald-700">₹{formatExactCurrency(preview.finalPriceWithTax)}</strong></div>
        </div>
      </ConfirmModal>
    </div>
  );
}
