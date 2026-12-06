import React, { useState, useRef } from 'react';
import { Tag, Plus, ChevronLeft, ChevronRight } from 'lucide-react';
import { addBrandApi } from '../api';
import { backdropCloseProps } from '../utils/modalHelper';
import { getProductCategoriesList } from '../utils/categories';

const BRAND_ACCENTS = [
  'border-blue-200 bg-blue-50/70 text-blue-900 hover:bg-blue-100',
  'border-emerald-200 bg-emerald-50/70 text-emerald-900 hover:bg-emerald-100',
  'border-amber-200 bg-amber-50/70 text-amber-900 hover:bg-amber-100',
  'border-indigo-200 bg-indigo-50/70 text-indigo-900 hover:bg-indigo-100',
  'border-rose-200 bg-rose-50/70 text-rose-900 hover:bg-rose-100',
  'border-teal-200 bg-teal-50/70 text-teal-900 hover:bg-teal-100'
];

export default function BrandFilterBar({ 
  brands = [], 
  selectedBrand = 'ALL', 
  onSelectBrand,
  totalPartsCount = 0,
  onAddNewBrand,
  settings = {},
  selectedCategory = 'ALL'
}) {
  const [showAddModal, setShowAddModal] = useState(false);
  const [newBrandName, setNewBrandName] = useState('');
  const [newBrandCategory, setNewBrandCategory] = useState('');
  const [customCategoryInput, setCustomCategoryInput] = useState('');
  const [saving, setSaving] = useState(false);
  const scrollContainerRef = useRef(null);

  const categoryOptions = getProductCategoriesList(settings);

  const handleOpenAddModal = () => {
    setNewBrandName('');
    setCustomCategoryInput('');
    setNewBrandCategory(selectedCategory && selectedCategory !== 'ALL' ? selectedCategory : (categoryOptions[0] || 'Spare Parts'));
    setShowAddModal(true);
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    const clean = newBrandName.trim();
    if (!clean) return;
    const resolvedCategory = newBrandCategory === '__CUSTOM__'
      ? customCategoryInput.trim()
      : newBrandCategory;
    setSaving(true);
    try {
      await addBrandApi(clean, resolvedCategory);
      setNewBrandName('');
      setCustomCategoryInput('');
      setShowAddModal(false);
      if (onAddNewBrand) onAddNewBrand(clean, resolvedCategory);
    } catch (err) {
      alert('Failed to add brand: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const scrollByAmount = (dx) => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollBy({ left: dx, behavior: 'smooth' });
    }
  };

  const handleWheelScroll = (e) => {
    if (scrollContainerRef.current && Math.abs(e.deltaY) > 0) {
      scrollContainerRef.current.scrollLeft += e.deltaY;
    }
  };

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => scrollByAmount(-220)}
        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 shrink-0 cursor-pointer transition"
        title="Scroll brands left"
      >
        <ChevronLeft className="w-3.5 h-3.5" />
      </button>

      <div
        ref={scrollContainerRef}
        onWheel={handleWheelScroll}
        className="flex items-center gap-2 overflow-x-auto custom-h-scroll py-1.5 flex-1 min-w-0"
      >
        <div className="flex items-center gap-1.5 shrink-0 text-slate-500 text-xs font-bold pr-1">
          <Tag className="w-3.5 h-3.5 text-blue-600" />
          <span>Brand:</span>
        </div>

        <button
          type="button"
          onClick={() => onSelectBrand('ALL')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 shrink-0 ${
            selectedBrand === 'ALL'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
          }`}
        >
          <span>All Brands</span>
          <span className={`font-mono text-[10px] px-1.5 py-0.2 rounded ${
            selectedBrand === 'ALL' ? 'bg-slate-700 text-slate-100' : 'bg-white text-slate-600'
          }`}>
            {totalPartsCount.toLocaleString('en-IN')}
          </span>
        </button>

        {brands.filter(b => (b.count || 0) > 0).map((b, idx) => {
          const isSelected = selectedBrand === b.name;
          const accentClass = BRAND_ACCENTS[idx % BRAND_ACCENTS.length];
          return (
            <button
              key={b.name}
              type="button"
              onClick={() => onSelectBrand(b.name)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 shrink-0 border ${
                isSelected
                  ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                  : accentClass
              }`}
            >
              <span>{b.name}</span>
              <span className={`font-mono text-[10px] px-1.5 py-0.2 rounded ${
                isSelected ? 'bg-blue-700 text-white' : 'bg-white/80 text-slate-700 font-bold'
              }`}>
                {b.count.toLocaleString('en-IN')}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={handleOpenAddModal}
          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-blue-700 hover:text-blue-900 bg-blue-50/50 hover:bg-blue-100 border border-dashed border-blue-300 transition cursor-pointer flex items-center gap-1 shrink-0"
          title="Add and save a new brand inside category"
        >
          <Plus className="w-3 h-3" />
          <span>New Brand</span>
        </button>
      </div>

      <button
        type="button"
        onClick={() => scrollByAmount(220)}
        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 shrink-0 cursor-pointer transition"
        title="Scroll brands right"
      >
        <ChevronRight className="w-3.5 h-3.5" />
      </button>

      {showAddModal && (
        <div {...backdropCloseProps(() => setShowAddModal(false))} className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 backdrop-blur-xs p-4 animate-pop">
          <div className="bg-white rounded-2xl shadow-xl border border-zinc-200 p-5 w-full max-w-sm space-y-4">
            <div>
              <h4 className="text-sm font-bold text-zinc-900">Add Brand to Category</h4>
              <p className="text-xs text-zinc-500 mt-0.5">
                Saves permanently so you can filter by Category → Brand anytime
              </p>
            </div>
            <form onSubmit={handleAddSubmit} className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-zinc-600 block mb-1">Brand Name *</label>
                <input
                  type="text"
                  autoFocus
                  placeholder="e.g. Exide, Amaron, BKT, MRF, Bajaj"
                  value={newBrandName}
                  onChange={(e) => setNewBrandName(e.target.value)}
                  className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 focus:bg-white focus:border-zinc-900 rounded-xl text-xs font-medium text-zinc-900 focus:outline-none transition"
                  required
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-zinc-600 block mb-1">Category</label>
                <select
                  value={newBrandCategory}
                  onChange={(e) => setNewBrandCategory(e.target.value)}
                  className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-900 focus:outline-none focus:border-zinc-900"
                >
                  {categoryOptions.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                  <option value="__CUSTOM__">+ Add Custom Category...</option>
                </select>
                {newBrandCategory === '__CUSTOM__' && (
                  <input
                    type="text"
                    placeholder="Type category (e.g. Tyres & Tubes)"
                    value={customCategoryInput}
                    onChange={(e) => setCustomCategoryInput(e.target.value)}
                    className="mt-1.5 w-full px-3 py-1.5 bg-white border border-blue-400 rounded-xl text-xs font-semibold"
                    required
                  />
                )}
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3 py-1.5 text-xs text-zinc-600 hover:bg-zinc-100 rounded-lg transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Add Brand'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
