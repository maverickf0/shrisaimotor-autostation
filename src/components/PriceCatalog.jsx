import React, { useState, useMemo, useRef, useEffect } from 'react';
import { 
  Search, Copy, Check, Edit3, Plus, FileSpreadsheet, 
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ChevronDown, ChevronUp,
  X, Star, Printer, Sliders, Trash2, Columns, ShieldCheck,
  ArrowRight, CornerDownRight, Tag, Layers, MapPin, FolderKanban, GitFork
} from 'lucide-react';
import BrandFilterBar from './BrandFilterBar';
import AddProductModal from './AddProductModal';
import ConfirmModal from './ConfirmModal';
import ImportToRegularModal from './ImportToRegularModal';
import ColumnManagerModal from './ColumnManagerModal';
import { backdropCloseProps } from '../utils/modalHelper';
import { 
  triggerExcelExport, 
  getExcelDownloadUrl,
  updateItemBrandApi,
  bulkUpdateBrandsApi,
  addProductManualApi,
  deleteProductApi,
  deleteProductsBulkApi
} from '../api';
import { DEFAULT_TAX_SLABS, formatExactCurrency } from '../utils/pricing';
import { resolveVisibleColumns, parseWarrantyDisplay } from '../utils/columns';
import {
  getProductCategoriesList,
  resolveProductCategory,
  resolveBrandCategory,
  getStockLocationsList
} from '../utils/categories';

export default function PriceCatalog({ 
  products, 
  customBrands = [],
  settings, 
  role = 'OWNER',
  onEditItem, 
  onAddToQuote, 
  onBulkEdit,
  onToggleRegularlySold,
  onBulkSetRegularlySold,
  onOpenPrintModal,
  searchInputRef,
  onRefreshData,
  requestedViewMode = null
}) {
  // Main view mode defaults to 'REGULAR' (Store Regular Items)
  const [viewMode, setViewMode] = useState('REGULAR'); // 'REGULAR' or 'ALL'

  useEffect(() => {
    if (!requestedViewMode?.mode) return;
    setViewMode(requestedViewMode.mode);
    setCurrentPage(1);
    setSelectedCodes(new Set());
  }, [requestedViewMode]);
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedBrand, setSelectedBrand] = useState('ALL');
  const [locationFilter, setLocationFilter] = useState('ALL'); // 'ALL' | '__UNASSIGNED__' | location string
  const [profitFilter, setProfitFilter] = useState('ALL'); // Separate filter for profit % inside brand in Regular List
  const [search, setSearch] = useState('');
  const [gstFilter, setGstFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('partCode_asc');
  const [pageSize, setPageSize] = useState(50);
  const [currentPage, setCurrentPage] = useState(1);
  const [copiedCode, setCopiedCode] = useState(null);
  const [selectedCodes, setSelectedCodes] = useState(new Set());
  const [isExporting, setIsExporting] = useState(false);
  const [addedItemCode, setAddedItemCode] = useState(null);
  const [showFacetFilters, setShowFacetFilters] = useState(true);

  // Modals
  const [brandAssignTarget, setBrandAssignTarget] = useState(null);
  const [customBrandInput, setCustomBrandInput] = useState('');
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [itemToRemoveFromRegular, setItemToRemoveFromRegular] = useState(null);
  const [itemToDeleteFromMaster, setItemToDeleteFromMaster] = useState(null);
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);
  const [importRegularTarget, setImportRegularTarget] = useState(null); // { partCodes, initialBrand }
  const [showColumnManager, setShowColumnManager] = useState(false);

  const localSearchRef = useRef(null);
  const searchRef = searchInputRef || localSearchRef;
  const tableScrollRef = useRef(null);
  const autoCollapsedRef = useRef(false);
  const scrollLockRef = useRef(false);

  const handleTableScroll = (e) => {
    if (scrollLockRef.current) return;
    const top = e.currentTarget.scrollTop;
    if (top > 48 && showFacetFilters) {
      scrollLockRef.current = true;
      autoCollapsedRef.current = true;
      setShowFacetFilters(false);
      setTimeout(() => { scrollLockRef.current = false; }, 220);
    } else if (top <= 4 && !showFacetFilters && autoCollapsedRef.current) {
      scrollLockRef.current = true;
      autoCollapsedRef.current = false;
      setShowFacetFilters(true);
      setTimeout(() => { scrollLockRef.current = false; }, 220);
    }
  };

  const isOwner = role === 'OWNER';

  const activeColumns = useMemo(
    () => resolveVisibleColumns(settings, selectedBrand, isOwner),
    [settings, selectedBrand, isOwner]
  );

  const scrollTable = (dx) => {
    if (tableScrollRef.current) {
      tableScrollRef.current.scrollBy({ left: dx, behavior: 'smooth' });
    }
  };

  // Convert products object to array
  const allItems = useMemo(() => Object.values(products || {}), [products]);

  const regularCount = useMemo(() => {
    return allItems.filter(it => it.isRegularlySold).length;
  }, [allItems]);

  const categoryBuckets = useMemo(() => {
    const pool = viewMode === 'REGULAR' ? allItems.filter(it => it.isRegularlySold) : allItems;
    const configured = getProductCategoriesList(settings);
    const counts = {};
    configured.forEach(c => { counts[c] = 0; });
    pool.forEach(it => {
      const cat = resolveProductCategory(it, settings);
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return Object.entries(counts)
      .filter(([name, count]) => count > 0 || configured.includes(name))
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [allItems, viewMode, settings]);

  const categoryFilteredPool = useMemo(() => {
    const pool = viewMode === 'REGULAR' ? allItems.filter(it => it.isRegularlySold) : allItems;
    if (selectedCategory === 'ALL') return pool;
    return pool.filter(it => resolveProductCategory(it, settings) === selectedCategory);
  }, [allItems, viewMode, selectedCategory, settings]);

  const brandsList = useMemo(() => {
    const map = {};
    categoryFilteredPool.forEach(it => {
      const b = (it.brand || 'MG India').trim();
      map[b] = (map[b] || 0) + 1;
    });
    // Also include saved customBrands matching selectedCategory even if count is 0? Wait: BrandFilterBar filters count > 0; keep mapped brands with items + customBrands when matching
    return Object.entries(map)
      .map(([name, count]) => ({ name, count, category: resolveBrandCategory(name, settings) }))
      .filter(b => b.count > 0)
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [categoryFilteredPool, settings]);

  const locationOptions = useMemo(() => getStockLocationsList(settings, products), [settings, products]);

  const allUniqueBrands = useMemo(() => {
    const set = new Set(customBrands || []);
    allItems.forEach(it => {
      if (it.brand) set.add(it.brand.trim());
    });
    set.add('MG India');
    set.add('Bosch');
    set.add('Mahindra');
    set.add('Tractor Implements');
    return Array.from(set).sort();
  }, [allItems, customBrands]);

  // Helper to get clean Profit Filter bucket key for an item
  const getProfitBucket = (item) => {
    const rule = item.pricingRule;
    if (!rule) return 'Default';
    if (rule.mode === 'FIXED_PRICE') return 'Fixed Price (₹)';
    if (rule.mode === 'FIXED_PROFIT') return `Cost +₹${rule.fixedAmount ?? rule.percent}`;
    if (rule.mode === 'MRP_MARKUP_RS') return `MRP +₹${rule.fixedAmount ?? rule.percent}`;
    return `${rule.percent ?? 15}%`;
  };

  // Available Profit % buckets inside current Store Regular List + Selected Brand
  const profitBuckets = useMemo(() => {
    if (viewMode !== 'REGULAR') return [];
    let pool = allItems.filter(it => Boolean(it.isRegularlySold));
    if (selectedBrand !== 'ALL') {
      pool = pool.filter(it => (it.brand || 'MG India') === selectedBrand);
    }
    const countsMap = {};
    pool.forEach(it => {
      const key = getProfitBucket(it);
      countsMap[key] = (countsMap[key] || 0) + 1;
    });
    return Object.entries(countsMap)
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => {
        const na = parseFloat(a.label);
        const nb = parseFloat(b.label);
        if (!isNaN(na) && !isNaN(nb)) return na - nb;
        return a.label.localeCompare(b.label);
      });
  }, [allItems, viewMode, selectedBrand]);

  // Dynamic GST Tax Slabs (Settings + any present in products)
  const activeTaxSlabs = useMemo(() => {
    const set = new Set(Array.isArray(settings?.taxSlabs) && settings.taxSlabs.length > 0 ? settings.taxSlabs : DEFAULT_TAX_SLABS);
    allItems.forEach(it => {
      if (it.gst) set.add(it.gst);
    });
    return Array.from(set).sort((a, b) => parseFloat(a) - parseFloat(b));
  }, [settings?.taxSlabs, allItems]);

  const slabCounts = useMemo(() => {
    let pool = viewMode === 'REGULAR' ? allItems.filter(it => it.isRegularlySold) : allItems;
    if (selectedCategory !== 'ALL') {
      pool = pool.filter(it => resolveProductCategory(it, settings) === selectedCategory);
    }
    if (selectedBrand !== 'ALL') {
      pool = pool.filter(it => (it.brand || 'MG India') === selectedBrand);
    }
    const countsMap = { total: pool.length };
    pool.forEach(it => {
      const g = it.gst || '18%';
      countsMap[g] = (countsMap[g] || 0) + 1;
    });
    return countsMap;
  }, [allItems, viewMode, selectedCategory, selectedBrand, settings]);

  // Filter items for current view (including Old SKU, Category & Location search)
  const filteredItems = useMemo(() => {
    let pool = viewMode === 'REGULAR'
      ? allItems.filter(it => Boolean(it.isRegularlySold))
      : allItems;

    if (selectedCategory !== 'ALL') {
      pool = pool.filter(it => resolveProductCategory(it, settings) === selectedCategory);
    }

    if (selectedBrand !== 'ALL') {
      pool = pool.filter(it => (it.brand || 'MG India') === selectedBrand);
    }

    if (locationFilter === '__UNASSIGNED__') {
      pool = pool.filter(it => !String(it.location || '').trim());
    } else if (locationFilter !== 'ALL') {
      pool = pool.filter(it => String(it.location || '').trim().toLowerCase() === locationFilter.toLowerCase());
    }

    const q = search.trim().toLowerCase();
    if (q) {
      const tokens = q.split(/\s+/).filter(Boolean);
      pool = pool.filter(item => {
        const cat = resolveProductCategory(item, settings);
        const hay = [
          item.partCode,
          item.description,
          item.hsn,
          item.brand,
          cat,
          item.location,
          ...(item.previousPartCodes || []),
          item.supersededBy,
          item.warranty,
          ...(item.customFields ? Object.values(item.customFields) : [])
        ].filter(Boolean).join(' ').toLowerCase();
        return tokens.every(t => hay.includes(t));
      });
    }

    if (gstFilter !== 'ALL') {
      pool = pool.filter(item => item.gst === gstFilter);
    }

    if (viewMode === 'REGULAR' && profitFilter !== 'ALL') {
      pool = pool.filter(item => getProfitBucket(item) === profitFilter);
    }

    return pool.sort((a, b) => {
      switch (sortBy) {
        case 'partCode_asc':
          return a.partCode.localeCompare(b.partCode);
        case 'description_asc':
          return a.description.localeCompare(b.description);
        case 'final_desc':
          return (b.finalPriceWithTax || 0) - (a.finalPriceWithTax || 0);
        case 'final_asc':
          return (a.finalPriceWithTax || 0) - (b.finalPriceWithTax || 0);
        case 'profit_desc':
          return (b.profitAmount || 0) - (a.profitAmount || 0);
        case 'ndp_asc':
          return (a.ndp || 0) - (b.ndp || 0);
        case 'location_asc':
          return String(a.location || 'zzz').localeCompare(String(b.location || 'zzz'));
        default:
          return a.partCode.localeCompare(b.partCode);
      }
    });
  }, [allItems, viewMode, selectedCategory, selectedBrand, locationFilter, profitFilter, search, gstFilter, sortBy, settings]);

  // Unimported matches in Master Catalog when searching in Store Regular view (also checks Old SKU & Location)
  const unimportedMatches = useMemo(() => {
    if (viewMode !== 'REGULAR' || !search.trim()) return [];
    const q = search.trim().toLowerCase();
    return allItems
      .filter(it => !it.isRegularlySold)
      .filter(item =>
        (item.partCode && item.partCode.toLowerCase().includes(q)) ||
        (item.description && item.description.toLowerCase().includes(q)) ||
        (item.location && item.location.toLowerCase().includes(q)) ||
        (item.brand && item.brand.toLowerCase().includes(q)) ||
        (item.previousPartCodes && item.previousPartCodes.some(c => c.toLowerCase().includes(q)))
      )
      .slice(0, 4);
  }, [allItems, viewMode, search]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const validPage = Math.min(currentPage, totalPages);
  const startIndex = (validPage - 1) * pageSize;
  const paginatedItems = filteredItems.slice(startIndex, startIndex + pageSize);

  const handleCopy = (code, e) => {
    e.stopPropagation();
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1800);
  };

  const handleSelectAllOnPage = () => {
    const next = new Set(selectedCodes);
    const allPageSelected = paginatedItems.length > 0 && paginatedItems.every(it => next.has(it.partCode));
    if (allPageSelected) {
      paginatedItems.forEach(it => next.delete(it.partCode));
    } else {
      paginatedItems.forEach(it => next.add(it.partCode));
    }
    setSelectedCodes(next);
  };

  const allPageSelected = paginatedItems.length > 0 && paginatedItems.every(it => selectedCodes.has(it.partCode));
  const allFilteredSelected = filteredItems.length > 0 && filteredItems.every(it => selectedCodes.has(it.partCode));

  const handleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      setSelectedCodes(new Set());
    } else {
      setSelectedCodes(new Set(filteredItems.map(it => it.partCode)));
    }
  };

  const toggleSelectOne = (code) => {
    const next = new Set(selectedCodes);
    if (next.has(code)) next.delete(code);
    else next.add(code);
    setSelectedCodes(next);
  };

  const handleAddWithFeedback = (item) => {
    onAddToQuote(item);
    setAddedItemCode(item.partCode);
    setTimeout(() => setAddedItemCode(null), 1200);
  };

  // Trigger Profit Bracket Modal when adding product(s) to Store Regular List
  const handleOpenImportBracketModal = (partCodes, initialBrand = '', e) => {
    if (e) e.stopPropagation();
    setImportRegularTarget({ partCodes, initialBrand });
  };

  const handleRemoveSingle = (partCode, e) => {
    if (e) e.stopPropagation();
    setItemToRemoveFromRegular(partCode);
  };

  const confirmRemoveFromRegular = () => {
    if (itemToRemoveFromRegular) {
      onToggleRegularlySold(itemToRemoveFromRegular, false);
      setItemToRemoveFromRegular(null);
    }
  };

  const executeDeleteFromMaster = async () => {
    if (!itemToDeleteFromMaster) return;
    try {
      await deleteProductApi(itemToDeleteFromMaster);
      setItemToDeleteFromMaster(null);
      if (onRefreshData) onRefreshData();
    } catch (err) {
      alert('Error deleting product: ' + err.message);
    }
  };

  const executeBulkDeleteFromMaster = async () => {
    try {
      await deleteProductsBulkApi(Array.from(selectedCodes));
      setSelectedCodes(new Set());
      setShowBulkDeleteConfirm(false);
      if (onRefreshData) onRefreshData();
    } catch (err) {
      alert('Error deleting selected products: ' + err.message);
    }
  };

  const handleExportExcel = async () => {
    setIsExporting(true);
    try {
      if (window.electronAPI?.saveFileDialog) {
        const filePath = await window.electronAPI.saveFileDialog(`Shrisaimotor_Price_List_${Date.now()}.xlsx`);
        if (filePath) {
          await triggerExcelExport(filePath);
          alert(`Excel price list exported to:\n${filePath}`);
        }
      } else {
        window.open(getExcelDownloadUrl(), '_blank');
      }
    } catch (err) {
      alert('Export error: ' + err.message);
    } finally {
      setIsExporting(false);
    }
  };

  const handleSaveBrandAssignment = async (brandName) => {
    if (!brandAssignTarget || !brandName.trim()) return;
    try {
      const target = brandName.trim();
      if (brandAssignTarget.mode === 'single') {
        await updateItemBrandApi(brandAssignTarget.partCodes[0], target);
      } else {
        await bulkUpdateBrandsApi(brandAssignTarget.partCodes, target);
        setSelectedCodes(new Set());
      }
      setBrandAssignTarget(null);
      setCustomBrandInput('');
      if (onRefreshData) onRefreshData();
    } catch (err) {
      alert('Error updating brand: ' + err.message);
    }
  };

  const getGstBadgeClass = (gst) => {
    const val = parseFloat(String(gst || '0'));
    if (val === 0) return 'bg-slate-100 text-slate-700 border-slate-300';
    if (val <= 5) return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    if (val <= 12) return 'bg-sky-50 text-sky-800 border-sky-200';
    if (val <= 18) return 'bg-indigo-50 text-indigo-800 border-indigo-200';
    return 'bg-amber-50 text-amber-800 border-amber-300';
  };

  return (
    <div className="flex-1 flex flex-col gap-3 min-h-0 print:block print:h-auto print:space-y-4">
      
      {/* Fixed Top Header + Search, Filter & Brand Card (never overlaps table header) */}
      <div className="shrink-0 bg-white border border-slate-200/90 rounded-2xl p-3.5 sm:p-4 shadow-sm space-y-2.5 print:static print:shadow-none">
        
        {/* Row 1: Mode Switcher (Store Regular Items vs Master Supplier Catalog) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-100">
          
          <div className="bg-slate-100 p-1 rounded-xl flex items-center gap-1 w-full sm:w-auto">
            <button
              onClick={() => { setViewMode('REGULAR'); setCurrentPage(1); setSelectedCodes(new Set()); }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition cursor-pointer flex-1 sm:flex-none justify-center ${
                viewMode === 'REGULAR'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${viewMode === 'REGULAR' ? 'text-amber-500 fill-amber-400' : 'text-slate-400'}`} />
              <span>Store Regular Items</span>
              <span className={`font-mono text-[11px] px-1.5 py-0.2 rounded font-bold ${
                viewMode === 'REGULAR' ? 'bg-amber-100 text-amber-900' : 'text-slate-500'
              }`}>
                {regularCount}
              </span>
            </button>

            <button
              onClick={() => { setViewMode('ALL'); setCurrentPage(1); setSelectedCodes(new Set()); }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition cursor-pointer flex-1 sm:flex-none justify-center ${
                viewMode === 'ALL'
                  ? 'bg-white text-blue-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>Master Supplier Catalog</span>
              <span className={`font-mono text-[11px] px-1.5 py-0.2 rounded font-bold ${
                viewMode === 'ALL' ? 'bg-blue-100 text-blue-900' : 'text-slate-500'
              }`}>
                {allItems.length.toLocaleString('en-IN')}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs flex-wrap">
            {(() => {
              const activeFacetCount =
                (selectedCategory !== 'ALL' ? 1 : 0) +
                (selectedBrand !== 'ALL' ? 1 : 0) +
                (profitFilter !== 'ALL' ? 1 : 0);
              return (
                <button
                  type="button"
                  onClick={() => {
                    autoCollapsedRef.current = false;
                    setShowFacetFilters(v => !v);
                  }}
                  aria-expanded={showFacetFilters}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                    activeFacetCount > 0 && !showFacetFilters
                      ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border-indigo-300'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                  }`}
                  title={showFacetFilters ? 'Collapse Category, Brand & Profit filters' : 'Show Category, Brand & Profit filters'}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>{showFacetFilters ? 'Hide Filters' : 'Filters'}</span>
                  {activeFacetCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-indigo-700 text-white font-mono text-[10px] font-bold">
                      {activeFacetCount}
                    </span>
                  )}
                  {showFacetFilters ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              );
            })()}
            {viewMode === 'REGULAR' && (
              <button
                onClick={() => { setViewMode('ALL'); setCurrentPage(1); }}
                className="text-xs font-bold text-blue-700 hover:text-blue-900 flex items-center gap-1 cursor-pointer ml-1"
              >
                <span>+ Import from Master</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>

        </div>

        {showFacetFilters && (
        <div className="space-y-2.5">
        {/* Row 2a: Category Hierarchy Filter Bar (Batteries -> Exide/Amaron, Tyres -> BKT/MRF, etc.) */}
        <div className="flex items-center gap-1.5 flex-wrap pt-0.5 text-xs">
          <div className="flex items-center gap-1 text-slate-500 font-bold pr-1">
            <FolderKanban className="w-3.5 h-3.5 text-indigo-600" />
            <span>Category:</span>
          </div>
          <button
            type="button"
            onClick={() => { setSelectedCategory('ALL'); setSelectedBrand('ALL'); setProfitFilter('ALL'); setCurrentPage(1); }}
            className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer flex items-center gap-1.5 ${
              selectedCategory === 'ALL'
                ? 'bg-indigo-700 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
            }`}
          >
            <span>All Categories</span>
            <span className={`font-mono text-[11px] px-1 rounded ${selectedCategory === 'ALL' ? 'bg-indigo-800 text-indigo-100' : 'bg-white text-slate-600'}`}>
              {(viewMode === 'REGULAR' ? regularCount : allItems.length).toLocaleString('en-IN')}
            </span>
          </button>
          {categoryBuckets.filter(c => c.count > 0 || selectedCategory === c.name).map(c => (
            <button
              key={c.name}
              type="button"
              onClick={() => {
                const nextCat = selectedCategory === c.name ? 'ALL' : c.name;
                setSelectedCategory(nextCat);
                setSelectedBrand('ALL');
                setProfitFilter('ALL');
                setCurrentPage(1);
              }}
              className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer flex items-center gap-1.5 border ${
                selectedCategory === c.name
                  ? 'bg-indigo-700 text-white border-indigo-800 shadow-xs'
                  : 'bg-indigo-50/70 hover:bg-indigo-100 text-indigo-950 border-indigo-200'
              }`}
            >
              <span>{c.name}</span>
              <span className={`font-mono text-[11px] px-1 rounded ${selectedCategory === c.name ? 'bg-indigo-800 text-indigo-100' : 'bg-white/80 text-indigo-800 font-bold'}`}>
                {c.count.toLocaleString('en-IN')}
              </span>
            </button>
          ))}
        </div>

        {/* Row 2b: Mouse-friendly Brand Filter Bar (Scoped to Selected Category) */}
        <BrandFilterBar
          brands={brandsList}
          selectedBrand={selectedBrand}
          onSelectBrand={(brand) => { setSelectedBrand(brand); setProfitFilter('ALL'); setCurrentPage(1); }}
          totalPartsCount={categoryFilteredPool.length}
          settings={settings}
          selectedCategory={selectedCategory}
          onAddNewBrand={(newBrand) => {
            if (onRefreshData) onRefreshData();
            setSelectedBrand(newBrand);
            setProfitFilter('ALL');
            setCurrentPage(1);
          }}
        />

        {/* Row 2b: Separate Profit % Filter inside Store Regular List */}
        {viewMode === 'REGULAR' && profitBuckets.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap pt-1 text-xs">
            <span className="text-slate-500 font-bold flex items-center gap-1 shrink-0">
              <Sliders className="w-3.5 h-3.5 text-emerald-600" />
              Profit Filter:
            </span>
            <button
              type="button"
              onClick={() => { setProfitFilter('ALL'); setCurrentPage(1); }}
              className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${
                profitFilter === 'ALL'
                  ? 'bg-emerald-600 text-white shadow-2xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              All Profits
            </button>
            {profitBuckets.map(pb => (
              <button
                key={pb.label}
                type="button"
                onClick={() => { setProfitFilter(profitFilter === pb.label ? 'ALL' : pb.label); setCurrentPage(1); }}
                className={`px-2.5 py-1 rounded-lg font-mono font-bold transition cursor-pointer flex items-center gap-1.5 border ${
                  profitFilter === pb.label
                    ? 'bg-emerald-600 text-white border-emerald-700 shadow-2xs'
                    : 'bg-emerald-50/70 hover:bg-emerald-100 text-emerald-900 border-emerald-200'
                }`}
              >
                <span>{pb.label}</span>
                <span className={`text-[11px] ${profitFilter === pb.label ? 'text-emerald-100' : 'text-emerald-700'}`}>
                  ({pb.count})
                </span>
              </button>
            ))}
          </div>
        )}
        </div>
        )}

        {/* Row 3: Search Box (supports New & Old SKU!) + Global Action Buttons */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-3 pt-1">
          
          <div className="relative w-full md:flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
            <input
              ref={searchRef}
              type="text"
              placeholder={
                viewMode === 'REGULAR'
                  ? `Search ${selectedBrand !== 'ALL' ? selectedBrand : (selectedCategory !== 'ALL' ? selectedCategory : 'Store')} Regular Items by Part #, Old SKU, Description, Location, HSN...`
                  : `Search Master Catalog (${allItems.length.toLocaleString('en-IN')} parts) by New/Old SKU, Name, Brand, Location...`
              }
              value={search}
              onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
              className="w-full pl-10 pr-20 py-2.5 bg-slate-50 hover:bg-slate-100/60 focus:bg-white border border-slate-200 focus:border-blue-600 rounded-xl text-xs sm:text-sm font-medium text-slate-900 placeholder-slate-400 focus:outline-none transition"
            />
            <div className="absolute right-3 top-2.5 flex items-center gap-1.5">
              {search && (
                <button
                  onClick={() => setSearch('')}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[11px] font-mono text-slate-500 bg-slate-200/60 rounded border border-slate-300/70" title="Press / anywhere to search">
                /
              </kbd>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto justify-end flex-wrap">
            {isOwner && (
              <button
                onClick={() => setShowAddProductModal(true)}
                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition cursor-pointer shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Product</span>
              </button>
            )}

            <button
              onClick={() => onOpenPrintModal && onOpenPrintModal(
                `${viewMode === 'REGULAR' ? 'Regular Store' : 'Master'} Rate Sheet ${selectedBrand !== 'ALL' ? `(${selectedBrand})` : ''}`, 
                filteredItems
              )}
              className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-semibold rounded-xl text-xs flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500" />
              <span>Print Rates</span>
            </button>

            {isOwner && (
              <button
                onClick={handleExportExcel}
                disabled={isExporting}
                className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 font-semibold rounded-xl text-xs flex items-center gap-1.5 transition cursor-pointer shadow-2xs disabled:opacity-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>{isExporting ? 'Exporting...' : 'Export Excel'}</span>
              </button>
            )}
          </div>

        </div>

        {/* Row 4: Dynamic Tax Slab Pills & Sorter */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-slate-100 text-xs">
          
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              onClick={() => { setGstFilter('ALL'); setCurrentPage(1); }}
              className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                gstFilter === 'ALL'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <span>All Slabs</span>
              <span className={`font-mono text-[11px] ${gstFilter === 'ALL' ? 'text-slate-300' : 'text-slate-500'}`}>
                ({(slabCounts.total || 0).toLocaleString('en-IN')})
              </span>
            </button>

            {activeTaxSlabs
              .filter(slab => (slabCounts[slab] || 0) > 0 || gstFilter === slab)
              .map(slab => (
                <button
                  key={slab}
                  onClick={() => { setGstFilter(gstFilter === slab ? 'ALL' : slab); setCurrentPage(1); }}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer flex items-center gap-1.5 border ${
                    gstFilter === slab
                      ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                      : getGstBadgeClass(slab)
                  }`}
                >
                  <span>{slab} GST</span>
                  <span className={`font-mono text-[11px] ${gstFilter === slab ? 'text-blue-100' : 'opacity-75'}`}>
                    ({(slabCounts[slab] || 0).toLocaleString('en-IN')})
                  </span>
                </button>
              ))}
          </div>

          <div className="flex items-center gap-2 ml-auto flex-wrap">
            <div className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-rose-500" />
              <select
                value={locationFilter}
                onChange={(e) => { setLocationFilter(e.target.value); setCurrentPage(1); }}
                className="bg-white hover:bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-600 transition cursor-pointer"
                title="Filter spare parts by stock rack / location"
              >
                <option value="ALL">All Locations</option>
                {locationOptions.map(loc => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
                <option value="__UNASSIGNED__">No Location Set</option>
              </select>
            </div>

            <span className="text-slate-400 font-semibold uppercase tracking-wider text-[11px]">Sort:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="bg-white hover:bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-600 transition cursor-pointer"
            >
              <option value="partCode_asc">Part Code (A-Z)</option>
              <option value="description_asc">Description (A-Z)</option>
              <option value="location_asc">Location (A-Z)</option>
              <option value="final_desc">Customer Price (High to Low)</option>
              <option value="final_asc">Customer Price (Low to High)</option>
              {isOwner && <option value="profit_desc">Net Profit (Highest ₹)</option>}
              {isOwner && <option value="ndp_asc">Cost NDP (Low to High)</option>}
            </select>
          </div>

        </div>

      </div>

      {/* Bulk Selection Notification Bar */}
      {selectedCodes.size > 0 && (
        <div className="shrink-0 bg-slate-900 text-white px-5 py-3 rounded-xl shadow-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs animate-pop">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="bg-blue-600 text-white px-2.5 py-1 rounded-md font-mono font-bold">
              {selectedCodes.size.toLocaleString('en-IN')} Selected
            </span>
            {filteredItems.length > selectedCodes.size && (
              <button
                type="button"
                onClick={handleSelectAllFiltered}
                className="px-2.5 py-1 bg-blue-500/20 hover:bg-blue-500/30 border border-blue-400/50 text-blue-200 font-bold rounded-md cursor-pointer transition"
              >
                Select All {filteredItems.length.toLocaleString('en-IN')} Matching
              </button>
            )}
            <span className="font-medium text-slate-300">
              Bulk actions:
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isOwner && (
              <button
                onClick={() => onBulkEdit && onBulkEdit(Array.from(selectedCodes))}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-semibold rounded-lg transition flex items-center gap-1.5 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-blue-400" />
                <span>Bulk Edit Price / GST</span>
              </button>
            )}

            {isOwner && (
              <button
                onClick={() => setBrandAssignTarget({ mode: 'bulk', partCodes: Array.from(selectedCodes), currentBrand: '' })}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-semibold rounded-lg transition flex items-center gap-1.5 cursor-pointer"
              >
                <Tag className="w-3.5 h-3.5 text-slate-300" />
                <span>Assign Brand</span>
              </button>
            )}

            {/* Smart Regular List Bulk Actions (checks whether selected items are already Regular) */}
            {viewMode === 'ALL' && isOwner && (() => {
              const selectedItemsList = allItems.filter(it => selectedCodes.has(it.partCode));
              const selectedRegularCodes = selectedItemsList.filter(it => Boolean(it.isRegularlySold)).map(it => it.partCode);
              const selectedNonRegularCodes = selectedItemsList.filter(it => !it.isRegularlySold).map(it => it.partCode);
              const isMixed = selectedRegularCodes.length > 0 && selectedNonRegularCodes.length > 0;
              return (
                <>
                  {selectedNonRegularCodes.length > 0 && (
                    <button
                      onClick={(e) => handleOpenImportBracketModal(selectedNonRegularCodes, selectedBrand !== 'ALL' ? selectedBrand : '', e)}
                      className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-lg transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <Star className="w-3.5 h-3.5 fill-amber-200 text-amber-100" />
                      <span>{isMixed ? `Add ${selectedNonRegularCodes.length} New to Regular` : 'Add to Regular List'}</span>
                    </button>
                  )}
                  {selectedRegularCodes.length > 0 && (
                    <button
                      onClick={() => {
                        onBulkSetRegularlySold(selectedRegularCodes, false);
                        setSelectedCodes(new Set());
                      }}
                      className="px-3 py-1.5 bg-amber-900/60 hover:bg-amber-800 border border-amber-400/50 text-amber-100 font-semibold rounded-lg transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <Star className="w-3.5 h-3.5 text-amber-300" />
                      <span>{isMixed ? `Remove ${selectedRegularCodes.length} from Regular` : 'Remove from Regular List'}</span>
                    </button>
                  )}
                </>
              );
            })()}

            {/* Delete Selected from Master Catalog */}
            {viewMode === 'ALL' && isOwner && (
              <button
                onClick={() => setShowBulkDeleteConfirm(true)}
                className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg transition flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Selected</span>
              </button>
            )}

            {viewMode === 'REGULAR' && isOwner && (
              <button
                onClick={() => {
                  onBulkSetRegularlySold(Array.from(selectedCodes), false);
                  setSelectedCodes(new Set());
                }}
                className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg transition cursor-pointer"
              >
                <span>Remove from Store List</span>
              </button>
            )}

            <button
              onClick={() => onOpenPrintModal && onOpenPrintModal('Selected Items Rate Sheet', allItems.filter(it => selectedCodes.has(it.partCode)))}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-semibold rounded-lg transition flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print
            </button>

            <button
              onClick={() => setSelectedCodes(new Set())}
              className="px-2 py-1.5 text-slate-400 hover:text-white transition cursor-pointer ml-1"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Main Table Container with Mouse-Friendly Horizontal Scroll Controls */}
      <div className="flex-1 flex flex-col min-h-0 bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs print:block print:overflow-visible">
        
        {/* Top Table Mouse Scroll Controls */}
        <div className="shrink-0 px-4 py-2 bg-slate-50/90 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <div className="flex items-center gap-2 font-semibold flex-wrap">
            <span className={`px-2 py-0.5 rounded font-bold ${viewMode === 'REGULAR' ? 'bg-amber-100 text-amber-900' : 'bg-blue-100 text-blue-900'}`}>
              {viewMode === 'REGULAR' ? 'Store Regular List' : 'Master Supplier Catalog'}
            </span>
            <span>Showing {paginatedItems.length} of {filteredItems.length.toLocaleString('en-IN')} parts</span>
            {filteredItems.length > 0 && (
              <button
                type="button"
                onClick={handleSelectAllFiltered}
                className={`px-2 py-0.5 rounded-md border font-bold cursor-pointer transition ${
                  allFilteredSelected
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white hover:bg-blue-50 text-blue-700 border-blue-200'
                }`}
                title="Select or deselect every matching product across all pages"
              >
                {allFilteredSelected
                  ? `✓ All ${filteredItems.length.toLocaleString('en-IN')} Selected (Clear)`
                  : `Select All ${filteredItems.length.toLocaleString('en-IN')}`}
              </button>
            )}
            {isOwner && (
              <span className="hidden md:inline text-[11px] text-slate-400">• Double-click any row to edit</span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {isOwner && (
              <button
                type="button"
                onClick={() => setShowColumnManager(true)}
                className="px-2.5 py-1 bg-white hover:bg-blue-50 text-slate-800 hover:text-blue-700 border border-slate-300 hover:border-blue-300 rounded-lg font-bold flex items-center gap-1 cursor-pointer shadow-2xs mr-1"
                title="Add, remove, or reorder columns for this list"
              >
                <Columns className="w-3.5 h-3.5 text-blue-600" />
                <span>Columns ({activeColumns.length})</span>
              </button>
            )}
            <span className="hidden sm:inline text-slate-400 mr-1">Scroll Table:</span>
            <button
              type="button"
              onClick={() => scrollTable(-280)}
              className="px-2 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg font-bold flex items-center gap-0.5 cursor-pointer shadow-2xs"
              title="Scroll table left"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Left
            </button>
            <button
              type="button"
              onClick={() => scrollTable(280)}
              className="px-2 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg font-bold flex items-center gap-0.5 cursor-pointer shadow-2xs"
              title="Scroll table right"
            >
              Right <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Gmail-style All-Matching Selection Banner when entire page is selected */}
        {allPageSelected && filteredItems.length > paginatedItems.length && (
          <div className="px-4 py-2 bg-blue-50 border-b border-blue-200 text-xs text-blue-950 flex items-center justify-center gap-2">
            {allFilteredSelected ? (
              <>
                <span>All <strong>{filteredItems.length.toLocaleString('en-IN')}</strong> matching products across all pages are selected.</span>
                <button
                  type="button"
                  onClick={() => setSelectedCodes(new Set())}
                  className="font-bold text-blue-700 hover:underline cursor-pointer"
                >
                  Clear selection
                </button>
              </>
            ) : (
              <>
                <span>All <strong>{paginatedItems.length}</strong> products on this page are selected.</span>
                <button
                  type="button"
                  onClick={handleSelectAllFiltered}
                  className="font-bold text-blue-700 hover:underline cursor-pointer"
                >
                  Select all {filteredItems.length.toLocaleString('en-IN')} matching products across all pages
                </button>
              </>
            )}
          </div>
        )}

        {/* High-Visibility Horizontal Scroll Table Area (Single vertical scroll container — thead NEVER hides behind filters!) */}
        <div
          ref={tableScrollRef}
          onScroll={handleTableScroll}
          className="flex-1 min-h-0 overflow-auto custom-h-scroll print:overflow-visible print:max-h-none"
        >
          <table className="w-full text-left border-collapse ssm-zebra-table">
            
            <thead className="sticky top-0 z-10 bg-slate-100 shadow-[0_1px_0_0_#e2e8f0] print:static print:shadow-none">
              <tr className="bg-slate-100 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-2.5 w-9 text-center">
                  <input
                    type="checkbox"
                    checked={paginatedItems.length > 0 && paginatedItems.every(it => selectedCodes.has(it.partCode))}
                    onChange={handleSelectAllOnPage}
                    className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-600 cursor-pointer"
                  />
                </th>
                {activeColumns.map(col => (
                  <th
                    key={col.id}
                    className={`py-3 px-3 whitespace-nowrap ${
                      col.id === 'sellingPrice'
                        ? 'px-4 text-right text-emerald-900 bg-emerald-50/70'
                        : col.align === 'right'
                          ? 'text-right'
                          : col.align === 'center'
                            ? 'text-center'
                            : 'text-left'
                    }`}
                  >
                    {viewMode === 'ALL' && col.id === 'sellingPrice'
                      ? 'Master MSP / Rate'
                      : col.id === 'tip'
                        ? 'MSP (Cost + GST)'
                        : col.label}
                  </th>
                ))}
                <th className="py-3 px-3 text-center whitespace-nowrap">Action</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 text-xs">
              {paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={activeColumns.length + 2} className="py-16 text-center text-slate-400">
                    <div className="w-10 h-10 bg-slate-100 text-slate-400 rounded-xl flex items-center justify-center mx-auto mb-2.5">
                      <Search className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-semibold text-slate-800">
                      {viewMode === 'REGULAR' 
                        ? (regularCount === 0 ? 'Your Store Regular List is empty' : 'No matching items in Store Regular List')
                        : 'No matching spare parts found'}
                    </p>
                    <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                      {viewMode === 'REGULAR' && regularCount === 0
                        ? `Browse Master Supplier Catalog (${allItems.length.toLocaleString('en-IN')} parts) and add items you stock.`
                        : 'Try searching by Old SKU, Part Code, or clearing brand/GST filters.'}
                    </p>
                  </td>
                </tr>
              ) : (
                paginatedItems.map((item) => {
                  const isSelected = selectedCodes.has(item.partCode);
                  const isRegular = Boolean(item.isRegularlySold);
                  const isAdded = addedItemCode === item.partCode;

                  return (
                    <tr 
                      key={item.partCode}
                      onDoubleClick={() => isOwner && onEditItem && onEditItem(item)}
                      title={isOwner ? 'Double-click row to open Edit Panel' : undefined}
                      className={`hover:bg-blue-100 transition group ${
                        isOwner ? 'cursor-pointer' : ''
                      } ${isSelected ? 'bg-blue-50/50' : ''}`}
                    >
                      {/* Checkbox */}
                      <td className="py-2.5 px-2.5 text-center" onDoubleClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(item.partCode)}
                          className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-600 cursor-pointer"
                        />
                      </td>

                      {/* Dynamic Reorderable Columns */}
                      {activeColumns.map((col) => {
                        switch (col.id) {
                          case 'partCode':
                            return (
                              <td key={col.id} className="py-2.5 px-3 whitespace-nowrap">
                                <div className="space-y-1">
                                  <div className="flex items-center gap-1">
                                    <span 
                                      onClick={() => isOwner && onEditItem(item)}
                                      className={`font-mono text-xs font-bold px-2 py-0.5 rounded-md border transition tracking-wide inline-block ${
                                        isOwner 
                                          ? 'cursor-pointer hover:border-blue-600 text-slate-900 bg-slate-100 border-slate-200' 
                                          : 'text-slate-900 bg-slate-100 border-slate-200'
                                      }`}
                                    >
                                      {item.partCode}
                                    </span>
                                    <button
                                      onClick={(e) => handleCopy(item.partCode, e)}
                                      title="Copy Part Code"
                                      className="p-1 text-slate-300 hover:text-slate-700 rounded hover:bg-slate-100 opacity-0 group-hover:opacity-100 transition cursor-pointer"
                                    >
                                      {copiedCode === item.partCode ? (
                                        <Check className="w-3 h-3 text-emerald-600" />
                                      ) : (
                                        <Copy className="w-3 h-3" />
                                      )}
                                    </button>
                                  </div>

                                  {item.previousPartCodes && item.previousPartCodes.length > 0 && (
                                    <div className="inline-flex items-center gap-1 text-[11px] text-amber-900 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200 font-mono font-semibold">
                                      <GitFork className="w-2.5 h-2.5 shrink-0 text-amber-600" />
                                      <span>Old SKU: {item.previousPartCodes.join(', ')}</span>
                                    </div>
                                  )}
                                </div>
                              </td>
                            );

                          case 'description':
                            return (
                              <td key={col.id} className="py-2.5 px-3 max-w-xs">
                                <div className="font-semibold text-slate-900 text-xs leading-snug truncate" title={item.description}>
                                  {item.description}
                                </div>
                                <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                                  <span 
                                    onClick={() => isOwner && setBrandAssignTarget({ mode: 'single', partCodes: [item.partCode], currentBrand: item.brand || 'MG India' })}
                                    className={`text-[11px] font-semibold px-1.5 py-0.2 rounded border ${
                                      isOwner 
                                        ? 'bg-blue-50 hover:bg-blue-100 text-blue-800 border-blue-200 cursor-pointer' 
                                        : 'bg-slate-100 text-slate-600 border-slate-200'
                                    }`}
                                    title={isOwner ? "Click to change brand" : undefined}
                                  >
                                    {item.brand || 'MG India'}
                                  </span>

                                  {item.hsn && (
                                    <span className="text-[11px] text-slate-400 font-mono">
                                      HSN:{item.hsn}
                                    </span>
                                  )}

                                  <span className={`text-[11px] font-bold px-1.5 py-0.2 rounded border ${getGstBadgeClass(item.gst)}`}>
                                    {item.gst} GST
                                  </span>

                                  {item.warranty && !activeColumns.some(c => c.id === 'warranty') && (
                                    <span className="text-[11px] font-bold px-1.5 py-0.2 rounded bg-purple-50 text-purple-800 border border-purple-200">
                                      Warr: {item.warranty}
                                    </span>
                                  )}

                                  {item.location && !activeColumns.some(c => c.id === 'location') && (
                                    <span className="text-[11px] font-bold px-1.5 py-0.2 rounded bg-rose-50 text-rose-800 border border-rose-200 inline-flex items-center gap-0.5">
                                      <MapPin className="w-2.5 h-2.5" /> {item.location}
                                    </span>
                                  )}

                                  {viewMode === 'ALL' && isRegular && (
                                    <span className="text-[11px] font-bold px-1.5 py-0.2 rounded bg-amber-50 text-amber-900 border border-amber-200 flex items-center gap-0.5">
                                      <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-500" /> Regular
                                    </span>
                                  )}

                                  {item.pricingOverride && (
                                    <span className={`text-[11px] font-bold px-1.5 py-0.2 rounded border ${
                                      item.pricingRule?.mode === 'FIXED_PRICE' || item.pricingRule?.mode === 'FIXED_PROFIT'
                                        ? 'bg-amber-50 text-amber-900 border-amber-300'
                                        : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                    }`}>
                                      {item.pricingRule?.label || 'Custom'}
                                    </span>
                                  )}

                                  {isOwner && isRegular && item.profitAmount !== null && item.profitAmount !== undefined && item.profitAmount <= 0 && (
                                    <span className="text-[11px] font-bold px-1.5 py-0.2 rounded bg-red-100 text-red-800 border border-red-300">
                                      ⚠ Check Margin
                                    </span>
                                  )}
                                </div>
                              </td>
                            );

                          case 'warranty': {
                            const w = parseWarrantyDisplay(item.warranty);
                            return (
                              <td key={col.id} className="py-2.5 px-3 text-center whitespace-nowrap">
                                {w ? (
                                  <div className="inline-flex flex-col items-center">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-purple-50 text-purple-900 border border-purple-200 font-mono font-bold text-[11px]">
                                      <ShieldCheck className="w-3 h-3 text-purple-600" />
                                      {w.raw}
                                    </span>
                                    {w.sublabel && (
                                      <span className="text-[11px] text-slate-500 mt-0.5">{w.sublabel}</span>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-slate-300">—</span>
                                )}
                              </td>
                            );
                          }

                          case 'brand':
                            return (
                              <td key={col.id} className="py-2.5 px-3 whitespace-nowrap">
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 border border-blue-200">
                                  {item.brand || 'MG India'}
                                </span>
                              </td>
                            );

                          case 'category':
                            return (
                              <td key={col.id} className="py-2.5 px-3 whitespace-nowrap">
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200">
                                  {resolveProductCategory(item, settings)}
                                </span>
                              </td>
                            );

                          case 'location':
                            return (
                              <td key={col.id} className="py-2.5 px-3 whitespace-nowrap">
                                {item.location ? (
                                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-rose-50 text-rose-800 border border-rose-200 inline-flex items-center gap-1">
                                    <MapPin className="w-3 h-3" /> {item.location}
                                  </span>
                                ) : (
                                  <span className="text-slate-300">—</span>
                                )}
                              </td>
                            );

                          case 'oldSku':
                            return (
                              <td key={col.id} className="py-2.5 px-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                                {Array.isArray(item.previousPartCodes) && item.previousPartCodes.length > 0
                                  ? item.previousPartCodes.join(', ')
                                  : <span className="text-slate-300">—</span>}
                              </td>
                            );

                          case 'hsn':
                            return (
                              <td key={col.id} className="py-2.5 px-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                                {item.hsn || <span className="text-slate-300">—</span>}
                              </td>
                            );

                          case 'gst':
                            return (
                              <td key={col.id} className="py-2.5 px-3 text-center whitespace-nowrap">
                                <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${getGstBadgeClass(item.gst)}`}>
                                  {item.gst}
                                </span>
                              </td>
                            );

                          case 'mrp':
                            return (
                              <td key={col.id} className="py-2.5 px-3 text-right font-mono text-slate-600 whitespace-nowrap">
                                ₹{formatExactCurrency(item.mrp)}
                              </td>
                            );

                          case 'sellingPrice': {
                            const hasSellingPrice = isRegular || (item.finalPriceWithTax !== null && item.finalPriceWithTax !== undefined && Boolean(item.pricingRule));
                            if (!hasSellingPrice) {
                              const itemMsp = item.msp !== undefined ? item.msp : (item.tip !== undefined ? item.tip : item.ndp);
                              return (
                                <td key={col.id} className="py-2.5 px-4 text-right whitespace-nowrap bg-amber-50/35">
                                  <div className="inline-flex flex-col items-end">
                                    <span className="font-mono text-xs font-extrabold text-amber-900 bg-amber-100/80 border border-amber-300 px-2 py-0.5 rounded-lg">
                                      MSP: ₹{formatExactCurrency(itemMsp)}
                                    </span>
                                    <span className="text-[11px] text-slate-400 font-medium mt-0.5">
                                      No Rule Yet (Master)
                                    </span>
                                  </div>
                                </td>
                              );
                            }
                            return (
                              <td key={col.id} className={`py-2.5 px-4 text-right whitespace-nowrap ${isRegular ? 'bg-emerald-50/35' : 'bg-blue-50/35'}`}>
                                <div className="inline-flex flex-col items-end">
                                  <span className={`font-mono text-sm font-black tracking-tight ${isRegular ? 'text-emerald-950' : 'text-blue-950'}`}>
                                    ₹{formatExactCurrency(item.finalPriceWithTax)}
                                  </span>
                                  <span className={`text-[11px] font-medium ${isRegular ? 'text-emerald-700' : 'text-blue-700'}`}>
                                    {!isRegular ? 'Master · ' : ''}
                                    {item.pricingRule?.mode === 'MRP_MARKUP' || item.pricingRule?.mode === 'MRP_MARKUP_RS'
                                      ? 'MRP + Markup'
                                      : item.pricingRule?.mode === 'FIXED_PRICE'
                                        ? 'Fixed Rate'
                                        : `Incl. ${item.gst} GST`}
                                  </span>
                                </div>
                              </td>
                            );
                          }

                          case 'ndp':
                            return (
                              <td key={col.id} className="py-2.5 px-3 text-right font-mono font-semibold text-slate-800 whitespace-nowrap">
                                ₹{formatExactCurrency(item.ndp)}
                              </td>
                            );

                          case 'tip':
                            return (
                              <td key={col.id} className="py-2.5 px-3 text-right font-mono font-semibold text-slate-700 whitespace-nowrap">
                                ₹{formatExactCurrency(item.tip !== undefined ? item.tip : item.ndp)}
                              </td>
                            );

                          case 'purchaseCost':
                            return (
                              <td key={col.id} className="py-2.5 px-3 text-right font-mono text-xs whitespace-nowrap">
                                <div className="text-slate-700 font-semibold">₹{formatExactCurrency(item.ndp)}</div>
                                {item.tip !== undefined && item.tip !== item.ndp && (
                                  <div className="text-[11px] text-slate-400">Incl. GST: ₹{formatExactCurrency(item.tip)}</div>
                                )}
                              </td>
                            );

                          case 'profit': {
                            const hasSellingPrice = isRegular || (item.finalPriceWithTax !== null && item.finalPriceWithTax !== undefined && Boolean(item.pricingRule));
                            if (!hasSellingPrice) {
                              return (
                                <td key={col.id} className="py-2.5 px-3 text-right whitespace-nowrap">
                                  <span className="text-[11px] font-semibold text-slate-400 italic">No Rule Yet</span>
                                </td>
                              );
                            }
                            if (item.profitAmount === null || item.profitAmount === undefined) {
                              return (
                                <td key={col.id} className="py-2.5 px-3 text-right whitespace-nowrap">
                                  <span className="text-[11px] font-semibold text-slate-400 italic">N/A (No Cost)</span>
                                </td>
                              );
                            }
                            return (
                              <td key={col.id} className="py-2.5 px-3 text-right whitespace-nowrap">
                                <div className="inline-flex flex-col items-end">
                                  <span className={`font-mono text-xs font-bold ${
                                    item.profitAmount >= 0 ? 'text-emerald-700' : 'text-red-600'
                                  }`}>
                                    ₹{formatExactCurrency(item.profitAmount)}
                                  </span>
                                  <span className="text-[11px] text-slate-400 font-mono">
                                    {item.profitPercentOnCost}%
                                  </span>
                                </div>
                              </td>
                            );
                          }

                          default:
                            return (
                              <td key={col.id} className="py-2.5 px-3 text-xs text-slate-700 whitespace-nowrap">
                                {item.customFields?.[col.id] || <span className="text-slate-300">—</span>}
                              </td>
                            );
                        }
                      })}

                      {/* Actions */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap" onDoubleClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center gap-1">
                          
                          {/* Add to Estimate Slip */}
                          <button
                            type="button"
                            onClick={() => handleAddWithFeedback(item)}
                            className={`px-2 py-1 rounded-lg font-bold text-[11px] flex items-center gap-1 transition cursor-pointer ${
                              isAdded 
                                ? 'bg-emerald-600 text-white' 
                                : 'bg-slate-900 hover:bg-slate-800 text-white'
                            }`}
                            title="Add to Customer Estimate Slip"
                          >
                            {isAdded ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                            <span>{isAdded ? 'Added' : 'Quote'}</span>
                          </button>

                          {/* When in ALL view: Add to Store Regular (opens Profit Bracket modal) OR Remove Regular */}
                          {viewMode === 'ALL' && isOwner && (
                            <button
                              type="button"
                              onClick={(e) => isRegular
                                ? handleRemoveSingle(item.partCode, e)
                                : handleOpenImportBracketModal([item.partCode], item.brand || '', e)
                              }
                              className={`px-2 py-1 rounded-lg font-bold text-[11px] flex items-center gap-1 transition cursor-pointer border ${
                                isRegular
                                  ? 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100'
                                  : 'bg-white hover:bg-amber-50 text-slate-700 border-slate-300'
                              }`}
                              title={isRegular ? 'Remove from Store Regular List' : 'Add to Store Regular List with Profit Bracket'}
                            >
                              <Star className={`w-3 h-3 ${isRegular ? 'fill-amber-500 text-amber-500' : 'text-slate-400'}`} />
                              <span>{isRegular ? 'Added' : '+ Store'}</span>
                            </button>
                          )}

                          {/* When in REGULAR view: Option to remove from regular list */}
                          {viewMode === 'REGULAR' && isOwner && (
                            <button
                              type="button"
                              onClick={(e) => handleRemoveSingle(item.partCode, e)}
                              className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition cursor-pointer"
                              title="Remove from Store Regular List"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Edit Product Button */}
                          {isOwner && (
                            <button
                              type="button"
                              onClick={() => onEditItem(item)}
                              className="p-1 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded transition cursor-pointer"
                              title="Edit Product, Price, Brand, SKU & GST"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Delete Product from Master Supplier Catalog */}
                          {viewMode === 'ALL' && isOwner && (
                            <button
                              type="button"
                              onClick={() => setItemToDeleteFromMaster(item.partCode)}
                              className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition cursor-pointer"
                              title="Delete permanently from Master Supplier Catalog"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}

                        </div>
                      </td>

                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Unimported search matches banner */}
        {unimportedMatches.length > 0 && (
          <div className="shrink-0 bg-amber-50/40 border-t border-amber-200/80 p-3 sm:p-4 max-h-40 overflow-y-auto">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <CornerDownRight className="w-3.5 h-3.5 text-amber-600" />
                Also found in Master Catalog ({unimportedMatches.length} not in Store Regular List):
              </span>
              <button
                onClick={() => { setViewMode('ALL'); setCurrentPage(1); }}
                className="text-xs font-bold text-blue-700 hover:text-blue-900 hover:underline cursor-pointer"
              >
                View all in Master Catalog →
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2">
              {unimportedMatches.map(m => (
                <div key={m.partCode} className="bg-white border border-slate-200 rounded-xl p-2.5 flex items-center justify-between gap-2 shadow-2xs">
                  <div className="truncate">
                    <span className="font-mono font-bold text-slate-900 text-xs mr-1">{m.partCode}</span>
                    {m.previousPartCodes?.length > 0 && (
                      <span className="text-[11px] text-amber-700 font-mono block">Old: {m.previousPartCodes.join(', ')}</span>
                    )}
                    <span className="text-slate-600 text-xs truncate block">{m.description}</span>
                    <span className="text-[11px] text-amber-800 font-mono font-bold">
                      MSP: ₹{formatExactCurrency(m.msp ?? m.tip)}
                      {Number(m.mrp) > 0 ? ` • MRP ₹${formatExactCurrency(m.mrp)}` : ''}
                    </span>
                  </div>
                  {isOwner && (
                    <button
                      type="button"
                      onClick={(e) => handleOpenImportBracketModal([m.partCode], m.brand || '', e)}
                      className="px-2 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] rounded-lg shadow-2xs cursor-pointer shrink-0"
                    >
                      + Store
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Pagination Bar */}
        <div className="shrink-0 px-5 py-2.5 bg-slate-50 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600 font-medium">
          <div className="flex items-center gap-3">
            <span>
              Showing <strong className="font-mono text-slate-900">{filteredItems.length === 0 ? 0 : startIndex + 1}</strong> to <strong className="font-mono text-slate-900">{Math.min(startIndex + pageSize, filteredItems.length)}</strong> of <strong className="font-mono text-slate-900">{filteredItems.length.toLocaleString('en-IN')}</strong> parts
            </span>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">Rows:</span>
              <select
                value={pageSize}
                onChange={(e) => { setPageSize(Number(e.target.value)); setCurrentPage(1); }}
                className="bg-white border border-slate-200 rounded-md px-2 py-0.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-600 cursor-pointer"
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
                <option value={200}>200</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setCurrentPage(1)}
              disabled={validPage <= 1}
              className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
            >
              <ChevronsLeft className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={validPage <= 1}
              className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-30 font-semibold flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-3 h-3" /> Prev
            </button>
            <span className="px-2.5 py-1 font-bold text-slate-800">
              Page {validPage} of {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={validPage >= totalPages}
              className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-30 font-semibold flex items-center gap-1 cursor-pointer"
            >
              Next <ChevronRight className="w-3 h-3" />
            </button>
            <button
              onClick={() => setCurrentPage(totalPages)}
              disabled={validPage >= totalPages}
              className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
            >
              <ChevronsRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

      </div>

      {/* Brand Assignment Modal */}
      {brandAssignTarget && (
        <div {...backdropCloseProps(() => setBrandAssignTarget(null))} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 animate-pop">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 p-5 w-full max-w-sm space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Tag className="w-4 h-4 text-blue-600" />
                <span>
                  {brandAssignTarget.mode === 'single'
                    ? `Assign Brand (${brandAssignTarget.partCodes[0]})`
                    : `Assign Brand to ${brandAssignTarget.partCodes.length} Parts`}
                </span>
              </h4>
              <button onClick={() => setBrandAssignTarget(null)} className="text-slate-400 hover:text-slate-700 p-1 rounded">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto py-1">
              {allUniqueBrands.map(b => (
                <button
                  key={b}
                  type="button"
                  onClick={() => handleSaveBrandAssignment(b)}
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 hover:border-blue-600 hover:bg-blue-50 text-slate-700 transition cursor-pointer"
                >
                  {b}
                </button>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <label className="text-xs font-medium text-slate-700">Or enter custom brand:</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. Tata, Mahindra, Bajaj"
                  value={customBrandInput}
                  onChange={(e) => setCustomBrandInput(e.target.value)}
                  className="flex-1 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-600"
                />
                <button
                  type="button"
                  onClick={() => handleSaveBrandAssignment(customBrandInput)}
                  disabled={!customBrandInput.trim()}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-bold rounded-xl transition cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Single Product Modal */}
      <AddProductModal
        isOpen={showAddProductModal}
        onClose={() => setShowAddProductModal(false)}
        existingBrands={allUniqueBrands}
        settings={settings}
        onProductAdded={async (productData) => {
          await addProductManualApi(productData);
          if (onRefreshData) onRefreshData();
        }}
      />

      {/* Profit Bracket + Brand Modal for Store Regular Imports */}
      <ImportToRegularModal
        isOpen={Boolean(importRegularTarget)}
        partCodes={importRegularTarget?.partCodes || []}
        initialBrand={importRegularTarget?.initialBrand || ''}
        existingBrands={allUniqueBrands}
        products={products}
        settings={settings}
        onClose={() => setImportRegularTarget(null)}
        onSuccess={() => {
          setSelectedCodes(new Set());
          if (onRefreshData) onRefreshData();
        }}
      />

      {/* Remove from Regular Confirmation */}
      <ConfirmModal
        isOpen={Boolean(itemToRemoveFromRegular)}
        title="Remove from Store Regular List"
        message={`Remove part "${itemToRemoveFromRegular}" from your Store Regular List?`}
        confirmText="Yes, Remove"
        cancelText="Cancel"
        type="warning"
        onConfirm={confirmRemoveFromRegular}
        onCancel={() => setItemToRemoveFromRegular(null)}
      >
        <p className="mt-2 text-[11px] text-slate-500">
          This product will still remain in your Master Supplier Catalog.
        </p>
      </ConfirmModal>

      {/* Delete Single Product from Master Confirmation */}
      <ConfirmModal
        isOpen={Boolean(itemToDeleteFromMaster)}
        title="Delete Product Permanently"
        message={`Permanently delete "${itemToDeleteFromMaster}" from your entire Master Supplier Catalog?`}
        confirmText="Yes, Delete Forever"
        cancelText="Cancel"
        type="danger"
        onConfirm={executeDeleteFromMaster}
        onCancel={() => setItemToDeleteFromMaster(null)}
      />

      {/* Bulk Delete Selected Confirmation */}
      <ConfirmModal
        isOpen={showBulkDeleteConfirm}
        title="Delete Selected Products"
        message={`Permanently delete ${selectedCodes.size} selected products from Master Supplier Catalog?`}
        confirmText={`Yes, Delete ${selectedCodes.size} Items`}
        cancelText="Cancel"
        type="danger"
        onConfirm={executeBulkDeleteFromMaster}
        onCancel={() => setShowBulkDeleteConfirm(false)}
      />

      {/* Column Add / Remove / Reorder Modal */}
      <ColumnManagerModal
        isOpen={showColumnManager}
        onClose={() => setShowColumnManager(false)}
        settings={settings}
        selectedBrand={selectedBrand}
        onSaved={() => onRefreshData && onRefreshData()}
      />

    </div>
  );
}
