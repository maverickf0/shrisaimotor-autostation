import React, { useState } from 'react';
import { X, Layers, Tag, Package, Percent, RotateCcw, DollarSign, PercentCircle, MapPin } from 'lucide-react';
import { bulkUpdateItemsApi, updateGlobalSettings } from '../api';
import { DEFAULT_TAX_SLABS } from '../utils/pricing';
import { getProductCategoriesList, getStockLocationsList } from '../utils/categories';
import ConfirmModal from './ConfirmModal';
import LocationField from './LocationField';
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

  const [mode, setMode] = useState('TIP_MARKUP'); // 'KEEP' | 'NDP_INCL_GST' | 'MRP_MARKUP' | 'TIP_MARKUP' | 'FIXED_PROFIT' | 'RESET'
  const [value, setValue] = useState(globalSettings?.defaultProfitPercent ?? 15);
  const [gstChoice, setGstChoice] = useState('KEEP');
  const [ndpInclGstChoice, setNdpInclGstChoice] = useState('KEEP'); // 'KEEP' | 'YES' | 'NO'
  const [brandChoice, setBrandChoice] = useState('KEEP');
  const [customBrand, setCustomBrand] = useState('');
  const [categoryChoice, setCategoryChoice] = useState('KEEP'); // 'KEEP' | 'CLEAR' | '__CUSTOM__' | catName
  const [customCategory, setCustomCategory] = useState('');
  const [locationAction, setLocationAction] = useState('KEEP'); // 'KEEP' | 'SET' | 'CLEAR'
  const [bulkLocation, setBulkLocation] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const categoryList = getProductCategoriesList(globalSettings);
  const stockLocationOptions = getStockLocationsList(globalSettings);
  const resolvedBrand = brandChoice === 'CUSTOM' ? customBrand.trim() : brandChoice;
  const resolvedCategory = categoryChoice === '__CUSTOM__' ? customCategory.trim() : categoryChoice;

  const handleSaveCustomLocation = async (newLoc) => {
    const clean = String(newLoc || '').trim();
    if (!clean) return;
    const existing = Array.isArray(globalSettings?.stockLocations) ? globalSettings.stockLocations : [];
    if (!existing.some(l => l.toLowerCase() === clean.toLowerCase())) {
      await updateGlobalSettings({ ...globalSettings, stockLocations: [...existing, clean] });
    }
  };

  const executeSave = async () => {
    setIsSaving(true);
    try {
      const updates = {};
      if (mode !== 'KEEP') {
        updates.override = mode === 'RESET' ? null : { mode, value: Number(value) };
      }
      if (gstChoice !== 'KEEP') {
        updates.gst = gstChoice;
      }
      if (ndpInclGstChoice !== 'KEEP') {
        updates.ndpIncludesGst = ndpInclGstChoice === 'YES';
      }
      if (brandChoice !== 'KEEP' && resolvedBrand) {
        updates.brand = resolvedBrand;
      }
      if (categoryChoice === 'CLEAR') {
        updates.category = '__CLEAR__';
      } else if (categoryChoice !== 'KEEP' && resolvedCategory) {
        updates.category = resolvedCategory;
      }
      if (locationAction === 'CLEAR') {
        updates.location = '__CLEAR__';
      } else if (locationAction === 'SET' && bulkLocation.trim()) {
        updates.location = bulkLocation.trim();
      }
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
    <div {...backdropCloseProps(onClose)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-4 animate-pop">
      <div className="bg-white rounded-3xl shadow-elevated border border-slate-200/80 w-full max-w-xl overflow-hidden flex flex-col max-h-[92vh]">
        
        <div className="bg-gradient-to-r from-slate-900 to-blue-950 px-8 py-6 flex items-center justify-between text-white border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-blue-600 rounded-2xl shadow-sm">
              <Layers className="w-6 h-6 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white">
                Bulk Edit {partCodes.length} Selected Parts
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Change GST %, Brand Name, or Pricing Formula across all chosen parts at once
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-2 rounded-xl cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => { e.preventDefault(); setShowConfirm(true); }} className="p-8 space-y-5 overflow-y-auto">
          {/* Bulk GST, NDP-Incl-GST & Brand Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs">
            <div className="space-y-1">
              <label className="font-bold text-slate-800 flex items-center gap-1.5">
                <PercentCircle className="w-3.5 h-3.5 text-emerald-600" />
                <span>Bulk Change GST Slab:</span>
              </label>
              <select
                value={gstChoice}
                onChange={(e) => setGstChoice(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900 focus:outline-none focus:border-blue-600"
              >
                <option value="KEEP">— Keep Existing GST —</option>
                {taxSlabs.map(slab => (
                  <option key={slab} value={slab}>{slab} GST</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-800 block">NDP Includes GST?</label>
              <select
                value={ndpInclGstChoice}
                onChange={(e) => setNdpInclGstChoice(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900 focus:outline-none focus:border-blue-600"
              >
                <option value="KEEP">— Keep Existing —</option>
                <option value="YES">Yes (NDP Already Incl. GST)</option>
                <option value="NO">No (Add GST onto NDP)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-800 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-blue-600" />
                <span>Bulk Change Brand:</span>
              </label>
              <select
                value={brandChoice}
                onChange={(e) => setBrandChoice(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900 focus:outline-none focus:border-blue-600"
              >
                <option value="KEEP">— Keep Existing Brand —</option>
                {existingBrands.map(b => (
                  <option key={b} value={b}>{b}</option>
                ))}
                <option value="CUSTOM">+ Custom Brand Name...</option>
              </select>
              {brandChoice === 'CUSTOM' && (
                <input
                  type="text"
                  placeholder="Type brand name"
                  value={customBrand}
                  onChange={(e) => setCustomBrand(e.target.value)}
                  className="mt-1.5 w-full px-3 py-1.5 bg-white border border-blue-400 rounded-xl font-semibold"
                />
              )}
            </div>
          </div>

          {/* Bulk Location & Category Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs">
            <div className="space-y-1.5">
              <label className="font-bold text-slate-800 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-rose-500" />
                <span>Bulk Set Rack / Location:</span>
              </label>
              <select
                value={locationAction}
                onChange={(e) => setLocationAction(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900"
              >
                <option value="KEEP">— Keep Existing Location —</option>
                <option value="SET">Set Location for All Selected</option>
                <option value="CLEAR">Clear Location</option>
              </select>
              {locationAction === 'SET' && (
                <LocationField
                  value={bulkLocation}
                  onChange={setBulkLocation}
                  options={stockLocationOptions}
                  onAddCustomLocation={handleSaveCustomLocation}
                  inputClassName="w-full pl-8 pr-14 py-2 bg-white border border-blue-400 rounded-xl font-semibold text-slate-900 focus:outline-none text-xs"
                />
              )}
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-slate-800 block">Bulk Change Category:</label>
              <select
                value={categoryChoice}
                onChange={(e) => setCategoryChoice(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900"
              >
                <option value="KEEP">— Keep Existing / Brand Default —</option>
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
                  className="w-full px-3 py-1.5 bg-white border border-blue-400 rounded-xl font-semibold"
                />
              )}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-3">
              Select Pricing Formula:
            </label>
            <div className="space-y-2.5 text-xs">

              <div
                onClick={() => setMode('KEEP')}
                className={`p-3 rounded-2xl border-2 cursor-pointer transition flex items-center gap-3 ${
                  mode === 'KEEP' ? 'border-slate-900 bg-slate-100 text-slate-950 font-bold' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <Layers className="w-4 h-4 text-slate-700 shrink-0" />
                <div>
                  <span className="block font-extrabold text-sm text-slate-900">Keep Existing Pricing Formula (Change GST / Brand Only)</span>
                  <span className="text-xs text-slate-500 font-normal">Recalculates prices with new GST/Brand while keeping each item&apos;s profit rule</span>
                </div>
              </div>
              
              <div 
                onClick={() => setMode('NDP_INCL_GST')}
                className={`p-3.5 rounded-2xl border-2 cursor-pointer transition flex items-center gap-3 ${
                  mode === 'NDP_INCL_GST' ? 'border-blue-600 bg-blue-50/50 text-blue-950 font-bold' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <Package className="w-5 h-5 text-blue-600 shrink-0" />
                <div>
                  <span className="block font-extrabold text-sm text-slate-900">1. NDP (with GST Included) + Profit %</span>
                  <span className="text-xs text-slate-500 font-normal">NDP already has GST; adds Profit % onto NDP</span>
                </div>
              </div>

              <div 
                onClick={() => setMode('MRP_MARKUP')}
                className={`p-3.5 rounded-2xl border-2 cursor-pointer transition flex items-center gap-3 ${
                  mode === 'MRP_MARKUP' ? 'border-emerald-600 bg-emerald-50/50 text-emerald-950 font-bold' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <Tag className="w-5 h-5 text-emerald-600 shrink-0" />
                <div>
                  <span className="block font-extrabold text-sm text-slate-900">2. MRP + Profit % (No Extra GST)</span>
                  <span className="text-xs text-slate-500 font-normal">Adds Profit % directly onto printed MRP (GST already included)</span>
                </div>
              </div>

              <div 
                onClick={() => setMode('TIP_MARKUP')}
                className={`p-3.5 rounded-2xl border-2 cursor-pointer transition flex items-center gap-3 ${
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
                onClick={() => setMode('FIXED_PROFIT')}
                className={`p-3.5 rounded-2xl border-2 cursor-pointer transition flex items-center gap-3 ${
                  mode === 'FIXED_PROFIT' ? 'border-amber-600 bg-amber-50/50 text-amber-950 font-bold' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <DollarSign className="w-5 h-5 text-amber-600 shrink-0" />
                <div>
                  <span className="block font-extrabold text-sm text-slate-900">Fixed Rupee Profit (+₹)</span>
                  <span className="text-xs text-slate-500 font-normal">Adds a flat rupee profit on purchase price (TIP)</span>
                </div>
              </div>

              <div 
                onClick={() => setMode('RESET')}
                className={`p-3.5 rounded-2xl border-2 cursor-pointer transition flex items-center gap-3 ${
                  mode === 'RESET' ? 'border-red-600 bg-red-50 text-red-950 font-bold' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <RotateCcw className="w-5 h-5 text-red-600 shrink-0" />
                <div>
                  <span className="block font-extrabold text-sm text-slate-900">Reset to Store Global Rule</span>
                  <span className="text-xs text-slate-500 font-normal">Removes custom overrides from all chosen items</span>
                </div>
              </div>

            </div>
          </div>

          {mode !== 'RESET' && mode !== 'KEEP' && (
            <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 flex items-center justify-between">
              <span className="text-sm font-extrabold text-slate-900">
                {mode === 'FIXED_PROFIT' ? 'Enter Flat Profit (₹):' : 'Enter Profit Percentage (%):'}
              </span>
              <div className="flex items-center gap-2 font-mono">
                {mode === 'FIXED_PROFIT' && <span className="text-base font-bold text-slate-600">₹</span>}
                <input
                  type="number"
                  step="any"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  className="w-24 px-4 py-2 bg-white border border-slate-300 rounded-xl text-xl font-bold text-center text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm"
                />
                {mode !== 'FIXED_PROFIT' && <span className="text-base font-bold text-slate-600">%</span>}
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
              className="px-7 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-xl text-sm transition shadow-md shadow-blue-600/30 disabled:opacity-50 cursor-pointer"
            >
              Apply to {partCodes.length} Products
            </button>
          </div>
        </form>

      </div>

      <ConfirmModal
        isOpen={showConfirm}
        title="Confirm Bulk Price Update"
        message={`Apply this pricing rule to ${partCodes.length} selected products?`}
        confirmText="Yes, Update All Selected"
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
