import React, { useState } from 'react';
import { X, Layers, Tag, PercentCircle, MapPin } from 'lucide-react';
import { bulkUpdateItemsApi, updateGlobalSettings } from '../api';
import { DEFAULT_TAX_SLABS, DEFAULT_PROFIT_BRACKETS } from '../utils/pricing';
import { getProductCategoriesList, getStockLocationsList } from '../utils/categories';
import ConfirmModal from './ConfirmModal';
import LocationField from './LocationField';
import PricingRulePicker from './PricingRulePicker';
import { backdropCloseProps } from '../utils/modalHelper';

export default function BulkPriceModal({
  partCodes,
  globalSettings = {},
  existingBrands = ['MG India', 'Bosch', 'Mahindra', 'Tractor Implements', 'Bajaj'],
  onClose,
  onSuccess
}) {
  const taxSlabs = Array.isArray(globalSettings?.taxSlabs) && globalSettings.taxSlabs.length > 0
    ? globalSettings.taxSlabs
    : DEFAULT_TAX_SLABS;
  const presets = Array.isArray(globalSettings?.profitBrackets) && globalSettings.profitBrackets.length > 0
    ? Array.from(new Set(globalSettings.profitBrackets.map(b => Number(b.profitPercent)))).sort((a, b) => a - b)
    : DEFAULT_PROFIT_BRACKETS.map(b => b.profitPercent);

  const [mode, setMode] = useState('KEEP');
  const [value, setValue] = useState(globalSettings?.defaultProfitPercent ?? 15);
  const [gstChoice, setGstChoice] = useState('KEEP');
  const [ndpInclGstChoice, setNdpInclGstChoice] = useState('KEEP');
  const [brandChoice, setBrandChoice] = useState('KEEP');
  const [customBrand, setCustomBrand] = useState('');
  const [categoryChoice, setCategoryChoice] = useState('KEEP');
  const [customCategory, setCustomCategory] = useState('');
  const [locationAction, setLocationAction] = useState('KEEP');
  const [bulkLocation, setBulkLocation] = useState('');
  const [alsoAddToRegular, setAlsoAddToRegular] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const categoryList = getProductCategoriesList(globalSettings);
  const stockLocationOptions = getStockLocationsList(globalSettings);
  const resolvedBrand = brandChoice === 'CUSTOM' ? customBrand.trim() : brandChoice;
  const resolvedCategory = categoryChoice === '__CUSTOM__' ? customCategory.trim() : categoryChoice;
  const count = partCodes.length;
  const partWord = count === 1 ? 'Part' : 'Parts';

  const handleSaveCustomLocation = async (newLoc) => {
    const clean = String(newLoc || '').trim();
    if (!clean) return;
    const existing = Array.isArray(globalSettings?.stockLocations) ? globalSettings.stockLocations : [];
    if (!existing.some(l => l.toLowerCase() === clean.toLowerCase())) {
      await updateGlobalSettings({ ...globalSettings, stockLocations: [...existing, clean] });
    }
  };

  const executeSave = async () => {
    if (mode === 'FIXED_PRICE' && !(Number(value) > 0)) {
      alert('Please enter a Fixed Selling Price greater than ₹0.');
      setShowConfirm(false);
      return;
    }
    if (mode !== 'KEEP' && mode !== 'RESET' && (value === '' || Number.isNaN(Number(value)) || Number(value) < 0)) {
      alert('Please enter a valid non-negative value for the selected pricing rule.');
      setShowConfirm(false);
      return;
    }
    setIsSaving(true);
    try {
      const updates = {};
      if (mode !== 'KEEP') {
        updates.override = mode === 'RESET' ? null : { mode, value: Number(value) };
      }
      if (gstChoice !== 'KEEP') updates.gst = gstChoice;
      if (ndpInclGstChoice !== 'KEEP') updates.ndpIncludesGst = ndpInclGstChoice === 'YES';
      if (brandChoice !== 'KEEP' && resolvedBrand) updates.brand = resolvedBrand;
      if (categoryChoice === 'CLEAR') updates.category = '__CLEAR__';
      else if (categoryChoice !== 'KEEP' && resolvedCategory) updates.category = resolvedCategory;
      if (locationAction === 'CLEAR') updates.location = '__CLEAR__';
      else if (locationAction === 'SET' && bulkLocation.trim()) updates.location = bulkLocation.trim();
      if (alsoAddToRegular) updates.isRegularlySold = true;

      if (Object.keys(updates).length === 0) {
        onClose();
        return;
      }
      await bulkUpdateItemsApi(partCodes, updates);
      onSuccess();
      onClose();
    } catch (err) {
      alert('Error updating selected parts: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div {...backdropCloseProps(onClose)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 animate-pop">
      <div className="bg-white rounded-3xl shadow-elevated border border-slate-200/80 w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-slate-900 px-6 py-4 flex items-center justify-between text-white border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">
                Bulk Edit {count} Selected {partWord}
              </h2>
              <p className="text-[11px] text-slate-300">
                Leave any dropdown on &ldquo;Keep Existing&rdquo; to skip changing it
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close bulk edit modal" className="text-slate-300 hover:text-white p-1.5 rounded-xl cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => { e.preventDefault(); setShowConfirm(true); }} className="flex flex-col flex-1 min-h-0">
          <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
            {/* Clean 2-column grid — ZERO truncated labels! */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-4">
              <div className="space-y-1">
                <label className="font-bold text-slate-800 flex items-center gap-1.5">
                  <PercentCircle className="w-3.5 h-3.5 text-emerald-600" />
                  <span>GST Slab</span>
                </label>
                <select
                  value={gstChoice}
                  onChange={(e) => setGstChoice(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900"
                >
                  <option value="KEEP">Keep Existing</option>
                  {taxSlabs.map(slab => (
                    <option key={slab} value={slab}>{slab} GST</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-800 block">Cost Includes GST?</label>
                <select
                  value={ndpInclGstChoice}
                  onChange={(e) => setNdpInclGstChoice(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900"
                >
                  <option value="KEEP">Keep Existing</option>
                  <option value="YES">Yes (GST already included)</option>
                  <option value="NO">No (Add GST to cost)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-blue-600" />
                  <span>Brand</span>
                </label>
                <select
                  value={brandChoice}
                  onChange={(e) => setBrandChoice(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900"
                >
                  <option value="KEEP">Keep Existing</option>
                  {existingBrands.map(b => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                  <option value="CUSTOM">+ Custom Brand...</option>
                </select>
                {brandChoice === 'CUSTOM' && (
                  <input
                    type="text"
                    placeholder="Type brand name"
                    value={customBrand}
                    onChange={(e) => setCustomBrand(e.target.value)}
                    className="mt-1 w-full px-3 py-1.5 bg-white border border-blue-400 rounded-xl font-semibold"
                  />
                )}
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-800 block">Category</label>
                <select
                  value={categoryChoice}
                  onChange={(e) => setCategoryChoice(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900"
                >
                  <option value="KEEP">Keep Existing</option>
                  {categoryList.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                  <option value="__CUSTOM__">+ Custom Category...</option>
                  <option value="CLEAR">Reset to Brand Default</option>
                </select>
                {categoryChoice === '__CUSTOM__' && (
                  <input
                    type="text"
                    placeholder="Type category name"
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    className="mt-1 w-full px-3 py-1.5 bg-white border border-blue-400 rounded-xl font-semibold"
                  />
                )}
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="font-bold text-slate-800 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-rose-500" />
                  <span>Rack / Stock Location</span>
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={locationAction}
                    onChange={(e) => setLocationAction(e.target.value)}
                    className="sm:w-48 px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900"
                  >
                    <option value="KEEP">Keep Existing</option>
                    <option value="SET">Set New Location</option>
                    <option value="CLEAR">Clear Location</option>
                  </select>
                  {locationAction === 'SET' && (
                    <div className="flex-1">
                      <LocationField
                        value={bulkLocation}
                        onChange={setBulkLocation}
                        options={stockLocationOptions}
                        onAddCustomLocation={handleSaveCustomLocation}
                        inputClassName="w-full pl-8 pr-14 py-2 bg-white border border-blue-400 rounded-xl font-semibold text-slate-900 text-xs"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Unified Formula Selector */}
            <div className="space-y-2">
              <label className="font-extrabold text-slate-900 uppercase tracking-wider text-[11px] block">
                Selling Price Rule
              </label>
              <PricingRulePicker
                mode={mode}
                value={value}
                onChangeMode={setMode}
                onChangeValue={setValue}
                presets={presets}
                costIncludesGst={ndpInclGstChoice === 'YES' || mode === 'NDP_INCL_GST'}
                onToggleCostIncludesGst={(incl) => setNdpInclGstChoice(incl ? 'YES' : 'NO')}
                onPickFixedPrice={() => setValue('')}
                extraTopOptions={[
                  { id: 'KEEP', label: 'Keep Existing Rule', hint: 'Only update GST / Brand / Location' },
                  { id: 'RESET', label: 'Clear / Reset Rule', hint: 'Regular → Brand rule • Master → MSP only', danger: true }
                ]}
              />
              {mode !== 'KEEP' && mode !== 'RESET' && (
                <label className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-amber-50/70 border border-amber-200 cursor-pointer text-[11px] text-amber-950">
                  <input
                    type="checkbox"
                    checked={alsoAddToRegular}
                    onChange={(e) => setAlsoAddToRegular(e.target.checked)}
                    className="mt-0.5 rounded text-blue-600"
                  />
                  <span>
                    <strong className="block">Also add selected {partWord.toLowerCase()} to Store Regular List</strong>
                    <span className="text-amber-800">Optional — Selling Price &amp; Profit calculate immediately even if left in Master Catalog.</span>
                  </span>
                </label>
              )}
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 bg-white rounded-xl font-bold text-slate-700 text-xs hover:bg-slate-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-xl text-xs shadow-sm disabled:opacity-50 cursor-pointer"
            >
              Apply to {count} {partWord}
            </button>
          </div>
        </form>
      </div>

      <ConfirmModal
        isOpen={showConfirm}
        title="Confirm Bulk Update"
        message={`Apply these changes to ${count} selected ${partWord.toLowerCase()}?`}
        confirmText="Yes, Update"
        cancelText="Cancel"
        type="primary"
        onConfirm={() => {
          setShowConfirm(false);
          executeSave();
        }}
        onCancel={() => setShowConfirm(false)}
      />
    </div>
  );
}
