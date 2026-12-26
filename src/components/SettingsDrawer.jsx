import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Settings, Tag, Percent, Lock, Trash2, Plus, Check,
  AlertTriangle, Database, Building2, Edit3, Landmark, Sliders, BatteryCharging, ShieldCheck,
  ChevronDown, ChevronRight, Eye, Image as ImageIcon, Upload, BookmarkCheck
} from 'lucide-react';
import UploadTemplatesManager from './UploadTemplatesManager';
import {
  addBrandApi,
  deleteBrandApi,
  renameBrandApi,
  updateBrandRuleApi,
  updateBranchDetailsApi,
  updateGlobalSettings,
  updateAuthPinsApi,
  deleteProductsBulkApi
} from '../api';
import {
  DEFAULT_TAX_SLABS,
  DEFAULT_PROFIT_BRACKETS,
  PRICING_MODES,
  normalizePricingMode,
  resolveBrandRule
} from '../utils/pricing';
import ConfirmModal from './ConfirmModal';
import PriceHistory from './PriceHistory';
import { backdropCloseProps } from '../utils/modalHelper';
import {
  DEFAULT_PRODUCT_CATEGORIES,
  DEFAULT_STOCK_LOCATIONS,
  resolveBrandCategory
} from '../utils/categories';
import {
  DEFAULT_QUOTE_FIELDS,
  QUOTE_FIELD_LABELS,
  PRESET_BRAND_LOGOS,
  PresetLogoSvg,
  compressImageToDataUrl,
  resolveQuoteCustomization
} from '../utils/quoteBranding';

function SettingListDropdown({
  label,
  items = [],
  valueToAdd,
  onChangeAddInput,
  addPlaceholder = 'Add new option...',
  addButtonLabel = 'Add',
  inputType = 'text',
  inputStep,
  inputSuffix = '',
  minItems = 0,
  onAdd,
  onDeleteSelected
}) {
  const normalized = items.map(it => (typeof it === 'object' && it !== null ? { value: String(it.value), label: String(it.label) } : { value: String(it), label: String(it) }));
  const [selectedVal, setSelectedVal] = useState(normalized[0]?.value || '');
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState(null);
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const dropdownRef = useRef(null);
  const triggerRef = useRef(null);
  const menuPortalRef = useRef(null);
  const prevLenRef = useRef(normalized.length);

  useEffect(() => {
    if (!normalized.some(o => o.value === selectedVal)) {
      setSelectedVal(normalized[0]?.value || '');
    } else if (normalized.length > prevLenRef.current) {
      // Auto-select newly added option so user immediately sees it
      const newest = normalized[normalized.length - 1];
      if (newest) setSelectedVal(newest.value);
    }
    prevLenRef.current = normalized.length;
  }, [items]);

  const computeMenuPosition = () => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
    const maxHeight = Math.min(260, Math.max(120, openUp ? spaceAbove : spaceBelow));
    setMenuPos({
      left: rect.left,
      width: rect.width,
      maxHeight,
      ...(openUp
        ? { bottom: window.innerHeight - rect.top + 6, top: 'auto' }
        : { top: rect.bottom + 6, bottom: 'auto' })
    });
  };

  useEffect(() => {
    if (!menuOpen) {
      setHighlightIdx(-1);
      setMenuPos(null);
      return;
    }
    computeMenuPosition();
    const handleReposition = () => computeMenuPosition();
    const handleOutside = (ev) => {
      const inTrigger = dropdownRef.current && dropdownRef.current.contains(ev.target);
      const inPortal = menuPortalRef.current && menuPortalRef.current.contains(ev.target);
      if (!inTrigger && !inPortal) {
        setMenuOpen(false);
      }
    };
    const handleKey = (ev) => {
      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        if (normalized.length > 0) {
          setHighlightIdx(prev => (prev < normalized.length - 1 ? prev + 1 : 0));
        }
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        if (normalized.length > 0) {
          setHighlightIdx(prev => (prev > 0 ? prev - 1 : normalized.length - 1));
        }
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        ev.stopPropagation();
        if (highlightIdx >= 0 && normalized[highlightIdx]) {
          setSelectedVal(normalized[highlightIdx].value);
        }
        setMenuOpen(false);
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        setMenuOpen(false);
      }
    };
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen, normalized, highlightIdx]);

  const triggerAdd = (e) => {
    if (onAdd) onAdd(e);
  };

  const selectedOption = normalized.find(o => o.value === selectedVal) || normalized[0];
  const canDelete = Boolean(onDeleteSelected) && normalized.length > minItems;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="font-bold text-slate-800 text-xs">{label}</span>
        <span className="text-[11px] font-mono font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
          {normalized.length} saved
        </span>
      </div>

      {/* Custom Dropdown with Delete button on the side of each list item (portaled to avoid clipping) */}
      <div className="relative" ref={dropdownRef}>
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setMenuOpen(o => !o)}
          aria-expanded={menuOpen}
          className="w-full px-3 py-2 bg-slate-50 hover:bg-white border border-slate-300 rounded-xl font-bold text-slate-900 flex items-center justify-between gap-2 focus:outline-none focus:border-blue-600 cursor-pointer text-left transition"
        >
          <span className="truncate">
            {selectedOption ? selectedOption.label : '-- Empty List --'}
          </span>
          <ChevronDown className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${menuOpen ? 'rotate-180 text-blue-600' : ''}`} />
        </button>

        {menuOpen && menuPos && createPortal(
          <div
            ref={menuPortalRef}
            style={{
              position: 'fixed',
              left: `${menuPos.left}px`,
              width: `${menuPos.width}px`,
              top: menuPos.top === 'auto' ? 'auto' : `${menuPos.top}px`,
              bottom: menuPos.bottom === 'auto' ? 'auto' : `${menuPos.bottom}px`,
              maxHeight: `${menuPos.maxHeight}px`
            }}
            className="bg-white border border-slate-200 rounded-2xl shadow-2xl z-[120] overflow-y-auto py-1 divide-y divide-slate-100 text-xs"
          >
            {normalized.length === 0 ? (
              <div className="px-3 py-2.5 text-slate-400 italic text-center">Empty list</div>
            ) : (
              normalized.map((o, idx) => {
                const isSelected = o.value === selectedVal;
                const isHighlighted = highlightIdx === idx;
                return (
                  <div
                    key={o.value}
                    className={`flex items-center justify-between gap-2 px-3 py-1.5 transition ${
                      isHighlighted ? 'bg-blue-100' : isSelected ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedVal(o.value);
                        setMenuOpen(false);
                      }}
                      className="flex-1 text-left flex items-center gap-2 font-semibold text-slate-800 truncate cursor-pointer py-0.5"
                    >
                      <Check className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-blue-600 opacity-100' : 'opacity-0'}`} />
                      <span className="truncate">{o.label}</span>
                    </button>
                    {onDeleteSelected && (
                      <button
                        type="button"
                        disabled={!canDelete}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          onDeleteSelected(o.value);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-25 disabled:pointer-events-none cursor-pointer shrink-0 transition"
                        title={`Remove "${o.label}"`}
                        aria-label={`Remove ${o.label}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>,
          document.body
        )}
      </div>

      <div className="flex items-center gap-2">
        <input
          type={inputType}
          step={inputStep}
          placeholder={addPlaceholder}
          value={valueToAdd}
          onChange={(e) => onChangeAddInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              triggerAdd(e);
            }
          }}
          className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-xl font-semibold text-slate-900 focus:outline-none focus:border-blue-600"
        />
        {inputSuffix && <span className="font-bold text-slate-600">{inputSuffix}</span>}
        <button
          type="button"
          onClick={(e) => triggerAdd(e)}
          className="px-3.5 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white font-bold rounded-xl cursor-pointer flex items-center gap-1 shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{addButtonLabel}</span>
        </button>
      </div>
    </div>
  );
}

function SettingAccordionCard({
  icon: Icon,
  iconClass = 'text-blue-600 bg-blue-50',
  title,
  subtitle,
  badge = null,
  badgeClass = 'bg-slate-100 text-slate-700 border-slate-200',
  isOpen,
  onToggle,
  children
}) {
  return (
    <div className="border border-slate-200/90 rounded-2xl bg-white overflow-visible shadow-2xs">
      <button
        type="button"
        onClick={onToggle}
        className={`w-full px-4 py-3 flex items-center justify-between gap-3 bg-slate-50/70 hover:bg-slate-100/80 transition text-left cursor-pointer ${isOpen ? 'rounded-t-2xl' : 'rounded-2xl'}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {Icon && (
            <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${iconClass}`}>
              <Icon className="w-4 h-4" />
            </div>
          )}
          <div className="min-w-0">
            <div className="font-extrabold text-slate-900 text-xs flex items-center gap-2 flex-wrap">
              <span>{title}</span>
              {badge && (
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${badgeClass}`}>
                  {badge}
                </span>
              )}
            </div>
            {subtitle && (
              <div className="text-[11px] text-slate-500 truncate mt-0.5">{subtitle}</div>
            )}
          </div>
        </div>
        <div className="text-slate-400 shrink-0">
          {isOpen ? <ChevronDown className="w-4 h-4 text-slate-700" /> : <ChevronRight className="w-4 h-4" />}
        </div>
      </button>
      {isOpen && (
        <div className="p-4 border-t border-slate-100 space-y-3 bg-white rounded-b-2xl">
          {children}
        </div>
      )}
    </div>
  );
}

export default function SettingsDrawer({
  isOpen,
  onClose,
  settings = {},
  products = {},
  history = [],
  customBrands = [],
  onUpdated,
  initialFocus = null
}) {
  const [activeSection, setActiveSection] = useState('general'); // 'general', 'brands', 'tax', 'dropdowns', 'quotation', 'backup', 'cleanup'
  const [openCards, setOpenCards] = useState({
    store: true,
    bank: false,
    exide: false,
    quoteLayout: true,
    categories: false,
    brandsList: true,
    formula: true,
    taxPresets: false,
    dropdowns: true,
    cleanupData: true,
    securityPin: false
  });
  const toggleCard = (key) => setOpenCards(prev => ({ ...prev, [key]: !prev[key] }));

  // Quotation Print Fields & Brand Logos State (moved cleanly into Settings)
  const [quoteVisibleFields, setQuoteVisibleFields] = useState(DEFAULT_QUOTE_FIELDS);
  const [quotePresetLogos, setQuotePresetLogos] = useState([]);
  const [quoteCustomLogos, setQuoteCustomLogos] = useState([]);
  const [quoteLogoPosition, setQuoteLogoPosition] = useState('TOP');
  const quoteLogoFileInputRef = useRef(null);

  // General Store, Exide Dealership & Bank Details State
  const [storeForm, setStoreForm] = useState({
    storeName: 'Shrisaimotor',
    branchName: 'Main Auto Spares Branch',
    branchPhone: '',
    branchGstin: '',
    branchAddress: '',
    dealerCode: '16301',
    exideDealerName: 'SHREE SAI MOTORS',
    bankName: '',
    bankAccountName: '',
    bankAccountNumber: '',
    bankIfsc: '',
    bankBranch: '',
    bankUpiId: ''
  });
  const [savingStore, setSavingStore] = useState(false);
  const [storeSaveMsg, setStoreSaveMsg] = useState('');

  // Global Formula & Battery Fitments State
  const [globalCalcMode, setGlobalCalcMode] = useState('TIP_MARKUP');
  const [globalProfitPct, setGlobalProfitPct] = useState(15);
  const [savingGlobalRule, setSavingGlobalRule] = useState(false);
  const [batteryFitments, setBatteryFitments] = useState([]);
  const [newFitmentInput, setNewFitmentInput] = useState('');
  const [vehicleTypes, setVehicleTypes] = useState([]);
  const [newVehicleTypeInput, setNewVehicleTypeInput] = useState('');
  const [vehicleModels, setVehicleModels] = useState([]);
  const [newVehicleModelInput, setNewVehicleModelInput] = useState('');
  const [productCategories, setProductCategories] = useState([]);
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [brandCategories, setBrandCategories] = useState({});
  const [stockLocations, setStockLocations] = useState([]);
  const [newLocationInput, setNewLocationInput] = useState('');

  // Brand Add / Rename / Delete State
  const [newBrandInput, setNewBrandInput] = useState('');
  const [newBrandCategory, setNewBrandCategory] = useState('Spare Parts');
  const [addingBrand, setAddingBrand] = useState(false);
  const [brandError, setBrandError] = useState('');
  const [renamingBrand, setRenamingBrand] = useState(null); // { oldName, nextName }
  const [savingRename, setSavingRename] = useState(false);
  const [brandDeleteModal, setBrandDeleteModal] = useState(null);
  const [brandDeleteAction, setBrandDeleteAction] = useState('REASSIGN');
  const [brandReassignTarget, setBrandReassignTarget] = useState('MG India');
  const [isProcessingBrand, setIsProcessingBrand] = useState(false);

  // Per-Brand Default Rule Editor State
  const [editingBrandRule, setEditingBrandRule] = useState(null); // { name, mode, profitPercent }
  const [savingBrandRule, setSavingBrandRule] = useState(false);

  // Tax Slabs State
  const [taxSlabs, setTaxSlabs] = useState(DEFAULT_TAX_SLABS);
  const [newTaxSlabInput, setNewTaxSlabInput] = useState('');

  // Quick Profit Presets State
  const [profitBrackets, setProfitBrackets] = useState(DEFAULT_PROFIT_BRACKETS);
  const [newBracketPct, setNewBracketPct] = useState('12');
  const [newBracketMode, setNewBracketMode] = useState('TIP_MARKUP');

  // Rounding
  const [rounding, setRounding] = useState('none');

  // Master Cleanup ('ALL' | 'NON_REGULAR' | null) & Brand-Selective Master Delete Modal
  const [masterClearMode, setMasterClearMode] = useState(null);
  const [showMasterDeletePicker, setShowMasterDeletePicker] = useState(false);
  const [selectedDeleteBrands, setSelectedDeleteBrands] = useState(new Set());
  const [masterDeleteScope, setMasterDeleteScope] = useState('ALL'); // 'ALL' | 'NON_REGULAR'
  const [isDeletingMasterBrands, setIsDeletingMasterBrands] = useState(false);

  // Security PIN State
  const [currentOwnerPin, setCurrentOwnerPin] = useState('');
  const [newOwnerPin, setNewOwnerPin] = useState('');
  const [workerPin, setWorkerPin] = useState('');
  const [pinMsg, setPinMsg] = useState({ type: '', text: '' });

  useEffect(() => {
    if (!isOpen || !initialFocus) return;
    if (initialFocus.section === 'quoteLayout') {
      setActiveSection('quotation');
    } else if (initialFocus.section === 'dropdowns') {
      setActiveSection('dropdowns');
    } else if (initialFocus.tab) {
      setActiveSection(initialFocus.tab);
    }
    if (initialFocus.section) {
      setOpenCards(prev => ({ ...prev, [initialFocus.section]: true }));
    }
  }, [isOpen, initialFocus]);

  useEffect(() => {
    if (isOpen && settings) {
      setStoreForm({
        storeName: settings.storeName || 'Shrisaimotor',
        branchName: settings.branchName || 'Main Auto Spares Branch',
        branchPhone: settings.branchPhone || '',
        branchGstin: settings.branchGstin || '',
        branchAddress: settings.branchAddress || '',
        dealerCode: settings.dealerCode || '16301',
        exideDealerName: settings.exideDealerName || 'SHREE SAI MOTORS',
        bankName: settings.bankName || '',
        bankAccountName: settings.bankAccountName || '',
        bankAccountNumber: settings.bankAccountNumber || '',
        bankIfsc: settings.bankIfsc || '',
        bankBranch: settings.bankBranch || '',
        bankUpiId: settings.bankUpiId || ''
      });
      setStoreSaveMsg('');
      const qc = resolveQuoteCustomization(settings);
      setQuoteVisibleFields(qc.visibleFields);
      setQuotePresetLogos(qc.activePresetLogos);
      setQuoteCustomLogos(qc.customLogos);
      setQuoteLogoPosition(qc.logoPosition);
      setGlobalCalcMode(normalizePricingMode(settings.calculationMode || 'TIP_MARKUP'));
      setGlobalProfitPct(settings.defaultProfitPercent ?? 15);
      setBatteryFitments(
        Array.isArray(settings.batteryFitments) && settings.batteryFitments.length > 0
          ? settings.batteryFitments
          : ['Tractor', 'Car / SUV', 'Truck / Commercial', '2-Wheeler', 'Inverter / Home UPS', 'E-Rickshaw']
      );
      setVehicleTypes(
        Array.isArray(settings.vehicleTypes) && settings.vehicleTypes.length > 0
          ? settings.vehicleTypes
          : ['Tractor', 'Car / SUV', 'Truck / Commercial', 'Harvester', 'Rotavator / Implement', '2-Wheeler', '3-Wheeler / Auto', 'Inverter / Home UPS']
      );
      setVehicleModels(
        Array.isArray(settings.vehicleModels) && settings.vehicleModels.length > 0
          ? settings.vehicleModels
          : ['Mahindra 575 DI', 'Mahindra Arjun 555 DI', 'Swaraj 744 FE', 'Swaraj 855 FE', 'John Deere 5310', 'Sonalika DI 750 III', 'Eicher 380', 'Farmtrac 60', 'New Holland 3630', 'Mahindra Bolero Pickup', 'Tata Ace Gold', 'Maruti Swift / Dzire']
      );
      setProductCategories(
        Array.isArray(settings.productCategories) && settings.productCategories.length > 0
          ? settings.productCategories
          : DEFAULT_PRODUCT_CATEGORIES
      );
      setBrandCategories(settings.brandCategories && typeof settings.brandCategories === 'object' ? settings.brandCategories : {});
      setStockLocations(
        Array.isArray(settings.stockLocations) && settings.stockLocations.length > 0
          ? settings.stockLocations
          : DEFAULT_STOCK_LOCATIONS
      );
      setTaxSlabs(
        Array.isArray(settings.taxSlabs) && settings.taxSlabs.length > 0
          ? settings.taxSlabs
          : DEFAULT_TAX_SLABS
      );
      setProfitBrackets(
        Array.isArray(settings.profitBrackets) && settings.profitBrackets.length > 0
          ? settings.profitBrackets
          : DEFAULT_PROFIT_BRACKETS
      );
      setRounding(settings.rounding || 'none');
      // Never pre-fill plaintext PINs (backend redacts them for security)
      setNewOwnerPin('');
      setWorkerPin('');
      setBrandError('');
      setRenamingBrand(null);
      setPinMsg({ type: '', text: '' });
    }
  }, [isOpen, settings]);

  if (!isOpen) return null;

  const allProductsArr = Object.values(products || {});
  const masterOnlyCodes = allProductsArr.filter(p => !p.isRegularlySold).map(p => p.partCode);

  // Merge product brands + customBrands
  const brandStatsMap = {};
  (customBrands || []).forEach(b => {
    if (b && b.trim()) brandStatsMap[b.trim()] = { total: 0, regular: 0 };
  });
  allProductsArr.forEach(item => {
    const b = (item.brand || 'MG India').trim();
    if (!brandStatsMap[b]) brandStatsMap[b] = { total: 0, regular: 0 };
    brandStatsMap[b].total++;
    if (item.isRegularlySold) brandStatsMap[b].regular++;
  });
  const brandStats = Object.entries(brandStatsMap)
    .map(([name, s]) => ({ name, ...s }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  const activeBrandStats = brandStats.filter(b => b.total > 0);

  const persistSettings = async (patch) => {
    await updateGlobalSettings({
      ...settings,
      taxSlabs,
      profitBrackets,
      rounding,
      batteryFitments,
      vehicleTypes,
      vehicleModels,
      productCategories,
      brandCategories,
      stockLocations,
      calculationMode: globalCalcMode,
      defaultProfitPercent: Number(globalProfitPct) || 0,
      ...patch
    });
    if (onUpdated) onUpdated();
  };

  const handleSaveStoreAndBank = async (e) => {
    e.preventDefault();
    setSavingStore(true);
    setStoreSaveMsg('');
    try {
      await updateBranchDetailsApi({
        storeName: storeForm.storeName.trim() || 'Shrisaimotor',
        branchName: storeForm.branchName.trim() || 'Main Auto Spares Branch',
        branchPhone: storeForm.branchPhone.trim(),
        branchGstin: storeForm.branchGstin.trim().toUpperCase(),
        branchAddress: storeForm.branchAddress.trim(),
        dealerCode: storeForm.dealerCode.trim(),
        exideDealerName: storeForm.exideDealerName.trim(),
        bankName: storeForm.bankName.trim(),
        bankAccountName: storeForm.bankAccountName.trim(),
        bankAccountNumber: storeForm.bankAccountNumber.trim(),
        bankIfsc: storeForm.bankIfsc.trim().toUpperCase(),
        bankBranch: storeForm.bankBranch.trim(),
        bankUpiId: storeForm.bankUpiId.trim()
      });
      setStoreSaveMsg('Store, Dealership & Bank details saved!');
      if (onUpdated) onUpdated();
      setTimeout(() => setStoreSaveMsg(''), 3000);
    } catch (err) {
      alert('Failed to save store details: ' + err.message);
    } finally {
      setSavingStore(false);
    }
  };

  const handleSaveGlobalFormula = async (e) => {
    e.preventDefault();
    setSavingGlobalRule(true);
    try {
      await persistSettings({
        calculationMode: globalCalcMode,
        defaultProfitPercent: Number(globalProfitPct) || 0
      });
    } finally {
      setSavingGlobalRule(false);
    }
  };

  const handleAddListValue = async (settingKey, list, setList, inputVal, setInputVal) => {
    const clean = inputVal.trim();
    if (!clean) return;
    if (list.some(item => item.toLowerCase() === clean.toLowerCase())) {
      setInputVal('');
      return;
    }
    const next = [...list, clean];
    setList(next);
    setInputVal('');
    await persistSettings({ [settingKey]: next });
  };

  const handleRemoveListValue = async (settingKey, list, setList, target) => {
    const next = list.filter(item => item !== target);
    setList(next);
    await persistSettings({ [settingKey]: next });
  };

  const handleAddFitment = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    await handleAddListValue('batteryFitments', batteryFitments, setBatteryFitments, newFitmentInput, setNewFitmentInput);
  };

  const handleRemoveFitment = async (fit) => {
    await handleRemoveListValue('batteryFitments', batteryFitments, setBatteryFitments, fit);
  };

  const handleConfirmRenameBrand = async (e) => {
    e.preventDefault();
    if (!renamingBrand) return;
    const nextName = renamingBrand.nextName.trim();
    if (!nextName || nextName === renamingBrand.oldName) {
      setRenamingBrand(null);
      return;
    }
    setSavingRename(true);
    try {
      await renameBrandApi(renamingBrand.oldName, nextName);
      setRenamingBrand(null);
      if (onUpdated) onUpdated();
    } catch (err) {
      alert('Error renaming brand: ' + err.message);
    } finally {
      setSavingRename(false);
    }
  };

  const handleAddBrand = async (e) => {
    e.preventDefault();
    setBrandError('');
    const clean = newBrandInput.trim();
    if (!clean) return;
    setAddingBrand(true);
    try {
      await addBrandApi(clean, newBrandCategory);
      setNewBrandInput('');
      if (onUpdated) onUpdated();
    } catch (err) {
      setBrandError(err.message || 'Failed to add brand');
    } finally {
      setAddingBrand(false);
    }
  };

  const handleAssignBrandCategory = async (brandName, categoryName) => {
    const nextMap = { ...brandCategories, [brandName]: categoryName };
    setBrandCategories(nextMap);
    await persistSettings({ brandCategories: nextMap });
  };

  const handleConfirmDeleteBrand = async () => {
    if (!brandDeleteModal) return;
    setIsProcessingBrand(true);
    try {
      await deleteBrandApi(brandDeleteModal.name, brandDeleteAction, brandReassignTarget || 'MG India');
      setBrandDeleteModal(null);
      if (onUpdated) onUpdated();
    } catch (err) {
      alert('Error deleting brand: ' + err.message);
    } finally {
      setIsProcessingBrand(false);
    }
  };

  const handleSaveBrandRule = async (e) => {
    e.preventDefault();
    if (!editingBrandRule) return;
    setSavingBrandRule(true);
    try {
      await updateBrandRuleApi(
        editingBrandRule.name,
        editingBrandRule.mode,
        Number(editingBrandRule.profitPercent) || 0
      );
      setEditingBrandRule(null);
      if (onUpdated) onUpdated();
    } catch (err) {
      alert('Error updating brand rule: ' + err.message);
    } finally {
      setSavingBrandRule(false);
    }
  };

  const handleAddTaxSlab = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    const num = parseFloat(String(newTaxSlabInput).replace('%', '').trim());
    if (isNaN(num) || num < 0 || num > 100) return;
    const formatted = `${num}%`;
    if (taxSlabs.includes(formatted)) return;
    const next = [...taxSlabs, formatted].sort((a, b) => parseFloat(a) - parseFloat(b));
    setTaxSlabs(next);
    setNewTaxSlabInput('');
    await persistSettings({ taxSlabs: next });
  };

  const handleRemoveTaxSlab = async (slab) => {
    if (taxSlabs.length <= 1) return;
    const next = taxSlabs.filter(s => s !== slab);
    setTaxSlabs(next);
    await persistSettings({ taxSlabs: next });
  };

  const handleAddProfitPreset = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    const pct = Number(newBracketPct);
    if (isNaN(pct) || pct < 0) return;
    const next = [
      ...profitBrackets,
      { id: `br_${Date.now()}`, name: `${pct}% Margin`, mode: newBracketMode, profitPercent: pct }
    ];
    setProfitBrackets(next);
    await persistSettings({ profitBrackets: next });
  };

  const handleDeleteProfitPreset = async (id) => {
    const next = profitBrackets.filter(b => b.id !== id);
    setProfitBrackets(next);
    await persistSettings({ profitBrackets: next });
  };

  const saveQuoteLayout = async (patch) => {
    const nextFields = patch.quoteVisibleFields ?? quoteVisibleFields;
    const nextPresets = patch.quotePresetLogos ?? quotePresetLogos;
    const nextCustom = patch.quoteCustomLogos ?? quoteCustomLogos;
    const nextPos = patch.quoteLogoPosition ?? quoteLogoPosition;
    try {
      localStorage.setItem('ssm_quote_visible_fields_v1', JSON.stringify(nextFields));
      localStorage.setItem('ssm_quote_preset_logos_v1', JSON.stringify(nextPresets));
      localStorage.setItem('ssm_quote_custom_logos_v1', JSON.stringify(nextCustom));
      localStorage.setItem('ssm_quote_logo_pos_v1', nextPos);
    } catch (_) {}
    await persistSettings({
      quoteVisibleFields: nextFields,
      quotePresetLogos: nextPresets,
      quoteCustomLogos: nextCustom,
      quoteLogoPosition: nextPos
    });
  };

  const handleUploadQuoteLogoFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    try {
      const added = [];
      for (const f of files) {
        const dataUrl = await compressImageToDataUrl(f, 140);
        const cleanName = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        added.push({
          id: `logo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          label: cleanName.slice(0, 24),
          dataUrl,
          enabled: true
        });
      }
      const next = [...quoteCustomLogos, ...added];
      setQuoteCustomLogos(next);
      await saveQuoteLayout({ quoteCustomLogos: next });
    } catch (err) {
      alert('Could not load logo image: ' + err.message);
    }
  };

  const handleRoundingChange = async (nextRounding) => {
    setRounding(nextRounding);
    await persistSettings({ rounding: nextRounding });
  };

  const handleOpenMasterDeletePicker = (defaultAll = true) => {
    const activeBrandNames = brandStats.filter(b => b.total > 0).map(b => b.name);
    setSelectedDeleteBrands(new Set(defaultAll ? activeBrandNames : []));
    setMasterDeleteScope('ALL');
    setShowMasterDeletePicker(true);
  };

  const toggleDeleteBrand = (brandName) => {
    setSelectedDeleteBrands(prev => {
      const next = new Set(prev);
      if (next.has(brandName)) next.delete(brandName);
      else next.add(brandName);
      return next;
    });
  };

  const targetMasterDeleteCodes = allProductsArr
    .filter(p => {
      const b = (p.brand || 'MG India').trim();
      if (!selectedDeleteBrands.has(b)) return false;
      if (masterDeleteScope === 'NON_REGULAR' && p.isRegularlySold) return false;
      return true;
    })
    .map(p => p.partCode);

  const handleConfirmSelectedBrandsMasterDelete = async () => {
    if (targetMasterDeleteCodes.length === 0) return;
    setIsDeletingMasterBrands(true);
    try {
      const deletingEntireCatalog = targetMasterDeleteCodes.length === allProductsArr.length;
      if (deletingEntireCatalog) {
        await deleteProductsBulkApi([], true);
      } else {
        await deleteProductsBulkApi(targetMasterDeleteCodes, false);
      }
      setShowMasterDeletePicker(false);
      if (onUpdated) onUpdated();
    } catch (err) {
      alert('Error deleting selected brand data from Master List: ' + err.message);
    } finally {
      setIsDeletingMasterBrands(false);
    }
  };

  const handleConfirmMasterCleanup = async () => {
    try {
      if (masterClearMode === 'ALL') {
        await deleteProductsBulkApi([], true);
      } else if (masterClearMode === 'NON_REGULAR') {
        await deleteProductsBulkApi(masterOnlyCodes, false);
      }
      setMasterClearMode(null);
      if (onUpdated) onUpdated();
    } catch (err) {
      alert('Error clearing Master Catalog: ' + err.message);
    }
  };

  const handleSavePins = async (e) => {
    e.preventDefault();
    setPinMsg({ type: '', text: '' });
    if (!currentOwnerPin) {
      setPinMsg({ type: 'error', text: 'Enter current Owner PIN (default 1234)' });
      return;
    }
    if (!newOwnerPin || newOwnerPin.length < 4) {
      setPinMsg({ type: 'error', text: 'New Owner PIN must be at least 4 digits' });
      return;
    }
    try {
      await updateAuthPinsApi(currentOwnerPin, newOwnerPin, workerPin);
      setCurrentOwnerPin('');
      setPinMsg({ type: 'success', text: 'Security PINs updated!' });
      if (onUpdated) onUpdated();
    } catch (err) {
      setPinMsg({ type: 'error', text: err.message || 'PIN update failed' });
    }
  };

  return (
    <div {...backdropCloseProps(onClose)} role="dialog" aria-modal="true" aria-label="All Store Settings" className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 animate-pop">
      <div className="bg-white w-full max-w-5xl h-full shadow-2xl border-l border-slate-200 flex flex-col">
        
        {/* Drawer Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Settings className="w-5 h-5 text-blue-400" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-black">All Store Settings</h2>
              <p className="text-[11px] text-slate-300">Store &amp; Bank, Brands, Pricing &amp; Tax, Vehicles &amp; Fitments, Print &amp; Quotations, Backup &amp; PIN</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close settings" className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer transition-colors">
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Sub-Tabs */}
        <div className="px-6 pt-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-1.5 text-xs font-bold shrink-0">
          {[
            { id: 'general', label: 'Store & Bank', icon: Building2 },
            { id: 'brands', label: 'Brands', icon: Tag },
            { id: 'tax', label: 'Pricing & Tax', icon: Percent },
            { id: 'templates', label: 'Upload Templates', icon: BookmarkCheck },
            { id: 'dropdowns', label: 'Vehicles & Fitments', icon: BatteryCharging },
            { id: 'quotation', label: 'Print & Quotations', icon: Eye },
            { id: 'backup', label: 'Backup & Vault', icon: ShieldCheck },
            { id: 'cleanup', label: 'Cleanup & PIN', icon: Database }
          ].map(t => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setActiveSection(t.id)}
                className={`px-3 py-2.5 border-b-2 flex items-center gap-1.5 transition cursor-pointer ${
                  activeSection === t.id
                    ? 'border-blue-600 text-blue-700'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6 text-xs">

          {/* TAB 0: STORE, BANK & EXIDE DEALERSHIP */}
          {activeSection === 'general' && (
            <form onSubmit={handleSaveStoreAndBank} className="space-y-3.5">
              {storeSaveMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 font-bold flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span>{storeSaveMsg}</span>
                </div>
              )}

              <SettingAccordionCard
                icon={Building2}
                iconClass="text-blue-700 bg-blue-50"
                title="Store & Branch Identity"
                subtitle="Shop name, branch, phone, GSTIN & address printed on all documents"
                badge={storeForm.storeName || 'Set'}
                isOpen={openCards.store}
                onToggle={() => toggleCard('store')}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Store / Company Name</label>
                    <input
                      type="text"
                      value={storeForm.storeName}
                      onChange={(e) => setStoreForm(f => ({ ...f, storeName: e.target.value }))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600"
                      required
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Branch Name</label>
                    <input
                      type="text"
                      value={storeForm.branchName}
                      onChange={(e) => setStoreForm(f => ({ ...f, branchName: e.target.value }))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600"
                      required
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Contact Phone</label>
                    <input
                      type="text"
                      value={storeForm.branchPhone}
                      onChange={(e) => setStoreForm(f => ({ ...f, branchPhone: e.target.value }))}
                      placeholder="+91 ..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono focus:bg-white focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">GSTIN / Tax ID</label>
                    <input
                      type="text"
                      value={storeForm.branchGstin}
                      onChange={(e) => setStoreForm(f => ({ ...f, branchGstin: e.target.value }))}
                      placeholder="24AAAAA0000A1Z5"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono uppercase focus:bg-white focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Shop / Branch Address</label>
                  <input
                    type="text"
                    value={storeForm.branchAddress}
                    onChange={(e) => setStoreForm(f => ({ ...f, branchAddress: e.target.value }))}
                    placeholder="Full shop address"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-blue-600"
                  />
                </div>
              </SettingAccordionCard>

              <SettingAccordionCard
                icon={Landmark}
                iconClass="text-emerald-700 bg-emerald-50"
                title="Bank & UPI Payment Details"
                subtitle="Prints at the bottom of Estimates, Tax Bills & Quotations"
                badge={(storeForm.bankAccountNumber || storeForm.bankUpiId || storeForm.bankName) ? 'Configured' : 'Not Set'}
                badgeClass={(storeForm.bankAccountNumber || storeForm.bankUpiId || storeForm.bankName)
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'}
                isOpen={openCards.bank}
                onToggle={() => toggleCard('bank')}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Bank Name</label>
                    <input
                      type="text"
                      value={storeForm.bankName}
                      onChange={(e) => setStoreForm(f => ({ ...f, bankName: e.target.value }))}
                      placeholder="State Bank of India"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Account Holder Name</label>
                    <input
                      type="text"
                      value={storeForm.bankAccountName}
                      onChange={(e) => setStoreForm(f => ({ ...f, bankAccountName: e.target.value }))}
                      placeholder="e.g. Shrisaimotor"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Account Number</label>
                    <input
                      type="text"
                      value={storeForm.bankAccountNumber}
                      onChange={(e) => setStoreForm(f => ({ ...f, bankAccountNumber: e.target.value }))}
                      placeholder="e.g. 30123456789"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold focus:bg-white focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">IFSC Code</label>
                    <input
                      type="text"
                      value={storeForm.bankIfsc}
                      onChange={(e) => setStoreForm(f => ({ ...f, bankIfsc: e.target.value }))}
                      placeholder="e.g. SBIN0001234"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono uppercase focus:bg-white focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Bank Branch</label>
                    <input
                      type="text"
                      value={storeForm.bankBranch}
                      onChange={(e) => setStoreForm(f => ({ ...f, bankBranch: e.target.value }))}
                      placeholder="Main Market Branch"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">UPI ID (Optional)</label>
                    <input
                      type="text"
                      value={storeForm.bankUpiId}
                      onChange={(e) => setStoreForm(f => ({ ...f, bankUpiId: e.target.value }))}
                      placeholder="shrisaimotor@sbi"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono focus:bg-white focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>
              </SettingAccordionCard>

              <SettingAccordionCard
                icon={ShieldCheck}
                iconClass="text-red-700 bg-red-50"
                title="Exide Dealership (Claim Sheet)"
                subtitle="Dealer Code & Name auto-filled on Exide SOP Claim Dispatch Sheets"
                badge={storeForm.dealerCode || '16301'}
                isOpen={openCards.exide}
                onToggle={() => toggleCard('exide')}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-red-900 block mb-1">Exide Dealer Code (Claim Sheet)</label>
                    <input
                      type="text"
                      value={storeForm.dealerCode}
                      onChange={(e) => setStoreForm(f => ({ ...f, dealerCode: e.target.value }))}
                      placeholder="16301"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold focus:bg-white focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-red-900 block mb-1">Exide Dealer Name (Claim Sheet)</label>
                    <input
                      type="text"
                      value={storeForm.exideDealerName}
                      onChange={(e) => setStoreForm(f => ({ ...f, exideDealerName: e.target.value }))}
                      placeholder="SHREE SAI MOTORS"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold uppercase focus:bg-white focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>
              </SettingAccordionCard>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={savingStore}
                  className="px-5 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-white font-bold rounded-xl cursor-pointer flex items-center gap-1.5 shadow-xs"
                >
                  <Check className="w-4 h-4" />
                  <span>{savingStore ? 'Saving...' : 'Save Store & Bank Settings'}</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB: PRINT & QUOTATIONS */}
          {activeSection === 'quotation' && (
            <div className="space-y-4">
              <SettingAccordionCard
                icon={Eye}
                iconClass="text-amber-700 bg-amber-50"
                title="Quotation Fields & Brand Logos"
                subtitle="Choose visible columns, bank/footer blocks & brand logos printed on Quotations"
                badge={`${quotePresetLogos.length + quoteCustomLogos.filter(c => c.enabled).length} logos`}
                isOpen={openCards.quoteLayout}
                onToggle={() => toggleCard('quoteLayout')}
              >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">Show / Hide Fields on Quote &amp; Print</span>
                  <button
                    type="button"
                    onClick={() => {
                      setQuoteVisibleFields(DEFAULT_QUOTE_FIELDS);
                      saveQuoteLayout({ quoteVisibleFields: DEFAULT_QUOTE_FIELDS });
                    }}
                    className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
                  >
                    Reset All Visible
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {QUOTE_FIELD_LABELS.map(f => {
                    const active = Boolean(quoteVisibleFields[f.key]);
                    return (
                      <label key={f.key} className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-white cursor-pointer font-semibold text-slate-800">
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={() => {
                            const next = { ...quoteVisibleFields, [f.key]: !active };
                            setQuoteVisibleFields(next);
                            saveQuoteLayout({ quoteVisibleFields: next });
                          }}
                        />
                        <span>{f.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-amber-600" />
                    <span>Dealership Brand &amp; Product Logos</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <select
                      value={quoteLogoPosition}
                      onChange={(e) => {
                        const pos = e.target.value;
                        setQuoteLogoPosition(pos);
                        saveQuoteLayout({ quoteLogoPosition: pos });
                      }}
                      className="bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-800"
                    >
                      <option value="TOP">Under Header</option>
                      <option value="BOTTOM">Above Footer</option>
                      <option value="HIDDEN">Hidden</option>
                    </select>
                    <input
                      ref={quoteLogoFileInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleUploadQuoteLogoFiles}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => quoteLogoFileInputRef.current?.click()}
                      className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-[11px] flex items-center gap-1 cursor-pointer"
                    >
                      <Upload className="w-3 h-3" /> Upload Logo
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {PRESET_BRAND_LOGOS.map(p => {
                    const selected = quotePresetLogos.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          const next = selected ? quotePresetLogos.filter(x => x !== p.id) : [...quotePresetLogos, p.id];
                          setQuotePresetLogos(next);
                          saveQuoteLayout({ quotePresetLogos: next });
                        }}
                        className={`px-2 py-1 rounded-xl border font-bold text-[11px] flex items-center gap-1.5 cursor-pointer transition ${
                          selected
                            ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <PresetLogoSvg iconType={p.iconType} accent={p.accent} />
                        <span>{p.label}</span>
                      </button>
                    );
                  })}
                </div>

                {quoteCustomLogos.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {quoteCustomLogos.map(cl => (
                      <div
                        key={cl.id}
                        className={`flex items-center gap-2 px-2 py-1 rounded-xl border ${
                          cl.enabled ? 'bg-blue-50/60 border-blue-300' : 'bg-slate-50 border-slate-200 opacity-60'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={cl.enabled}
                          onChange={() => {
                            const next = quoteCustomLogos.map(l => l.id === cl.id ? { ...l, enabled: !l.enabled } : l);
                            setQuoteCustomLogos(next);
                            saveQuoteLayout({ quoteCustomLogos: next });
                          }}
                          className="cursor-pointer"
                        />
                        <img src={cl.dataUrl} alt={cl.label} className="h-6 w-auto max-w-[60px] object-contain bg-white rounded p-0.5 border border-slate-200" />
                        <span className="text-[11px] font-semibold text-slate-800 max-w-[90px] truncate">{cl.label}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const next = quoteCustomLogos.filter(l => l.id !== cl.id);
                            setQuoteCustomLogos(next);
                            saveQuoteLayout({ quoteCustomLogos: next });
                          }}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                          title="Delete logo"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </SettingAccordionCard>
            </div>
          )}
          
          {/* TAB 1: BRANDS & CATEGORIES ADD / DELETE / MAP */}
          {activeSection === 'brands' && (
            <div className="space-y-3.5">
              <SettingAccordionCard
                icon={Tag}
                iconClass="text-indigo-700 bg-indigo-50"
                title="Product Categories"
                subtitle="Group brands cleanly (e.g. Battery → Exide, Amaron; Tyre → BKT, MRF)"
                badge={`${productCategories.length} categories`}
                isOpen={openCards.categories}
                onToggle={() => toggleCard('categories')}
              >
                <SettingListDropdown
                  label="Select or Add Product Category"
                  items={productCategories}
                  valueToAdd={newCategoryInput}
                  onChangeAddInput={setNewCategoryInput}
                  addPlaceholder="Add category (e.g. Tyres & Tubes, Filters)"
                  addButtonLabel="Add Category"
                  minItems={1}
                  onAdd={() => handleAddListValue('productCategories', productCategories, setProductCategories, newCategoryInput, setNewCategoryInput)}
                  onDeleteSelected={(cat) => handleRemoveListValue('productCategories', productCategories, setProductCategories, cat)}
                />
              </SettingAccordionCard>

              <SettingAccordionCard
                icon={Sliders}
                iconClass="text-blue-700 bg-blue-50"
                title="Add Brand & Manage Brand Rules"
                subtitle="Create brands, assign categories & configure custom profit rules"
                badge={`${activeBrandStats.length} active`}
                isOpen={openCards.brandsList}
                onToggle={() => toggleCard('brandsList')}
              >
                <form onSubmit={handleAddBrand} className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                  <label className="font-bold text-slate-800 block">+ Add New Brand &amp; Assign Category</label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      placeholder="e.g. Exide, Amaron, BKT, MRF, Bajaj"
                      value={newBrandInput}
                      onChange={(e) => setNewBrandInput(e.target.value)}
                      className="flex-1 min-w-[160px] px-3 py-2 bg-white border border-slate-300 rounded-xl font-semibold text-slate-900 focus:outline-none focus:border-blue-600"
                      required
                    />
                    <select
                      value={newBrandCategory}
                      onChange={(e) => setNewBrandCategory(e.target.value)}
                      className="px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-800"
                    >
                      {productCategories.map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      disabled={addingBrand}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl cursor-pointer flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>
                  {brandError && <p className="text-red-600 font-semibold">{brandError}</p>}
                </form>

                <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                  {activeBrandStats.length === 0 && (
                    <div className="p-4 text-center text-slate-400">
                      No brands with products yet.
                    </div>
                  )}
                  {activeBrandStats.map(b => {
                    const bRule = resolveBrandRule(settings, b.name);
                    const activeMode = normalizePricingMode(bRule?.mode || settings?.calculationMode || 'TIP_MARKUP');
                    const activePct = bRule ? bRule.profitPercent : (settings?.defaultProfitPercent ?? 15);
                    const modeShort = PRICING_MODES.find(m => m.id === activeMode)?.shortLabel || activeMode;
                    const isEditing = editingBrandRule?.name === b.name;

                    return (
                      <div key={b.name} className="p-3 hover:bg-slate-50/70 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="font-bold text-sm text-slate-900">{b.name}</div>
                            <div className="text-[11px] text-slate-500 font-mono flex items-center gap-2 flex-wrap mt-0.5">
                              <span>{b.total} total ({b.regular} regular)</span>
                              <span className={`px-1.5 py-0.2 rounded font-bold ${
                                bRule ? 'bg-blue-50 text-blue-800 border border-blue-200' : 'bg-slate-100 text-slate-600'
                              }`}>
                                {bRule ? `Rule: ${modeShort} ${activePct}%` : `Default: ${modeShort} ${activePct}%`}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                            <select
                              value={resolveBrandCategory(b.name, { brandCategories })}
                              onChange={(e) => handleAssignBrandCategory(b.name, e.target.value)}
                              className="px-2 py-1.5 bg-indigo-50 border border-indigo-200 text-indigo-900 rounded-lg font-bold text-[11px] cursor-pointer"
                              title="Assign Category for this Brand"
                            >
                              {productCategories.map(c => (
                                <option key={c} value={c}>{c}</option>
                              ))}
                            </select>

                            <button
                              type="button"
                              onClick={() => setRenamingBrand(
                                renamingBrand?.oldName === b.name ? null : { oldName: b.name, nextName: b.name }
                              )}
                              className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-800 text-slate-700 hover:text-white border border-slate-300 rounded-lg font-bold transition cursor-pointer flex items-center gap-1"
                              title="Rename Brand Name"
                            >
                              <Edit3 className="w-3 h-3" /> Rename
                            </button>

                            <button
                              type="button"
                              onClick={() => setEditingBrandRule(
                                isEditing ? null : { name: b.name, mode: activeMode, profitPercent: activePct }
                              )}
                              className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200 rounded-lg font-bold transition cursor-pointer"
                            >
                              {isEditing ? 'Close' : 'Rule'}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                const fallback = brandStats.find(x => x.name !== b.name)?.name || 'MG India';
                                setBrandReassignTarget(fallback);
                                setBrandDeleteAction('REASSIGN');
                                setBrandDeleteModal(b);
                              }}
                              className="px-2.5 py-1.5 bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border border-red-200 rounded-lg font-bold flex items-center gap-1 transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {renamingBrand?.oldName === b.name && (
                          <form onSubmit={handleConfirmRenameBrand} className="bg-slate-100 border border-slate-300 rounded-xl p-2.5 flex items-center gap-2">
                            <input
                              type="text"
                              value={renamingBrand.nextName}
                              onChange={(e) => setRenamingBrand(r => ({ ...r, nextName: e.target.value }))}
                              className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-bold text-slate-900"
                              required
                            />
                            <button
                              type="submit"
                              disabled={savingRename}
                              className="px-3 py-1.5 bg-zinc-900 text-white font-bold rounded-lg cursor-pointer"
                            >
                              {savingRename ? 'Saving...' : 'Save Name'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingBrand(null)}
                              className="px-2 py-1.5 text-slate-600 font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </form>
                        )}

                        {isEditing && (
                          <form onSubmit={handleSaveBrandRule} className="bg-blue-50/60 border border-blue-200 rounded-xl p-3 space-y-2.5">
                            <div className="font-bold text-blue-950 text-[11px]">
                              Default Formula & Profit % for "{b.name}"
                            </div>
                            <div className="flex items-center gap-2">
                              <select
                                value={editingBrandRule.mode}
                                onChange={(e) => setEditingBrandRule({ ...editingBrandRule, mode: e.target.value })}
                                className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-bold text-slate-900"
                              >
                                {PRICING_MODES.map(m => (
                                  <option key={m.id} value={m.id}>{m.label}</option>
                                ))}
                              </select>
                              <input
                                type="number"
                                step="0.5"
                                value={editingBrandRule.profitPercent}
                                onChange={(e) => setEditingBrandRule({ ...editingBrandRule, profitPercent: e.target.value })}
                                className="w-16 px-2 py-1.5 bg-white border border-slate-300 rounded-lg font-mono font-bold text-center"
                              />
                              <span className="font-bold text-slate-700">%</span>
                            </div>
                            <div className="flex items-center justify-between pt-1">
                              <span className="text-[11px] text-slate-500">Custom product rules & fixed prices stay untouched</span>
                              <button
                                type="submit"
                                disabled={savingBrandRule}
                                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg cursor-pointer flex items-center gap-1"
                              >
                                <Check className="w-3 h-3" /> {savingBrandRule ? 'Saving...' : 'Save Rule'}
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    );
                  })}
                </div>
              </SettingAccordionCard>
            </div>
          )}

          {/* TAB 2: PRICING, TAX SLABS, PRESETS & DROPDOWN LISTS */}
          {activeSection === 'tax' && (
            <div className="space-y-3.5">
              <SettingAccordionCard
                icon={Sliders}
                iconClass="text-blue-700 bg-blue-50"
                title="Default Formula & Price Rounding"
                subtitle="Global store profit formula & selling price rounding"
                badge={`${globalProfitPct}% • ${rounding === 'none' ? 'Exact' : rounding.replace('_', ' ₹')}`}
                isOpen={openCards.formula}
                onToggle={() => toggleCard('formula')}
              >
                <form onSubmit={handleSaveGlobalFormula} className="space-y-2">
                  <div className="flex items-center gap-2">
                    <select
                      value={globalCalcMode}
                      onChange={(e) => setGlobalCalcMode(e.target.value)}
                      className="flex-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900"
                    >
                      {PRICING_MODES.map(m => (
                        <option key={m.id} value={m.id}>{m.label}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="0.5"
                      value={globalProfitPct}
                      onChange={(e) => setGlobalProfitPct(e.target.value)}
                      className="w-20 px-2 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold text-center"
                    />
                    <span className="font-bold text-slate-700">%</span>
                    <button
                      type="submit"
                      disabled={savingGlobalRule}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl cursor-pointer"
                    >
                      {savingGlobalRule ? 'Applying...' : 'Save Rule'}
                    </button>
                  </div>
                </form>

                <div className="space-y-2 pt-3 border-t border-slate-100">
                  <div className="font-bold text-slate-800 text-xs">Selling Price Rounding</div>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'none', label: 'Exact (No Rounding)' },
                      { id: 'round_1', label: 'Nearest ₹1' },
                      { id: 'round_5', label: 'Nearest ₹5' },
                      { id: 'round_10', label: 'Nearest ₹10' }
                    ].map(r => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => handleRoundingChange(r.id)}
                        className={`p-2 rounded-xl border text-left font-bold cursor-pointer ${
                          rounding === r.id ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>
              </SettingAccordionCard>

              <SettingAccordionCard
                icon={Percent}
                iconClass="text-emerald-700 bg-emerald-50"
                title="GST Tax Slabs & Profit % Buttons"
                subtitle="Manage GST slabs and quick profit % presets via simple dropdowns"
                badge={`${taxSlabs.length} slabs`}
                isOpen={openCards.taxPresets}
                onToggle={() => toggleCard('taxPresets')}
              >
                <SettingListDropdown
                  label="GST Tax Slabs"
                  items={taxSlabs}
                  valueToAdd={newTaxSlabInput}
                  onChangeAddInput={setNewTaxSlabInput}
                  addPlaceholder="Add GST % (e.g. 14)"
                  addButtonLabel="Add Tax Slab"
                  inputType="number"
                  inputStep="0.5"
                  inputSuffix="%"
                  minItems={1}
                  onAdd={handleAddTaxSlab}
                  onDeleteSelected={handleRemoveTaxSlab}
                />

                <div className="pt-3 border-t border-slate-100">
                  <SettingListDropdown
                    label="Quick Profit % Presets"
                    items={profitBrackets.map(br => ({ value: br.id, label: `${br.profitPercent}%` }))}
                    valueToAdd={newBracketPct}
                    onChangeAddInput={setNewBracketPct}
                    addPlaceholder="Add %"
                    addButtonLabel="Add % Preset"
                    inputType="number"
                    inputStep="0.5"
                    inputSuffix="%"
                    minItems={0}
                    onAdd={handleAddProfitPreset}
                    onDeleteSelected={handleDeleteProfitPreset}
                  />
                </div>
              </SettingAccordionCard>
            </div>
          )}

          {/* TAB: VEHICLES, FITMENTS & RACK LOCATIONS */}
          {activeSection === 'dropdowns' && (
            <div className="space-y-4">
              <SettingAccordionCard
                icon={BatteryCharging}
                iconClass="text-amber-700 bg-amber-50"
                title="Vehicles, Fitments & Rack Locations"
                subtitle="Manage dropdown options used in Billing, Battery Chalan, Quotes & Stock Inventory"
                badge={`${stockLocations.length} loc · ${vehicleTypes.length} types`}
                isOpen={openCards.dropdowns}
                onToggle={() => toggleCard('dropdowns')}
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/50">
                    <SettingListDropdown
                      label="Battery Fitment Categories"
                      items={batteryFitments}
                      valueToAdd={newFitmentInput}
                      onChangeAddInput={setNewFitmentInput}
                      addPlaceholder="Add fitment (e.g. Combine Harvester)"
                      addButtonLabel="Add Fitment"
                      minItems={1}
                      onAdd={handleAddFitment}
                      onDeleteSelected={handleRemoveFitment}
                    />
                  </div>

                  <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/50">
                    <SettingListDropdown
                      label="Vehicle Types (Billing & Chalan)"
                      items={vehicleTypes}
                      valueToAdd={newVehicleTypeInput}
                      onChangeAddInput={setNewVehicleTypeInput}
                      addPlaceholder="Add vehicle type"
                      addButtonLabel="Add Type"
                      minItems={1}
                      onAdd={() => handleAddListValue('vehicleTypes', vehicleTypes, setVehicleTypes, newVehicleTypeInput, setNewVehicleTypeInput)}
                      onDeleteSelected={(vt) => handleRemoveListValue('vehicleTypes', vehicleTypes, setVehicleTypes, vt)}
                    />
                  </div>

                  <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/50">
                    <SettingListDropdown
                      label="Vehicle Models / Makes"
                      items={vehicleModels}
                      valueToAdd={newVehicleModelInput}
                      onChangeAddInput={setNewVehicleModelInput}
                      addPlaceholder="Add vehicle model (e.g. Mahindra Novo 605)"
                      addButtonLabel="Add Model"
                      minItems={1}
                      onAdd={() => handleAddListValue('vehicleModels', vehicleModels, setVehicleModels, newVehicleModelInput, setNewVehicleModelInput)}
                      onDeleteSelected={(vm) => handleRemoveListValue('vehicleModels', vehicleModels, setVehicleModels, vm)}
                    />
                  </div>

                  <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/50">
                    <SettingListDropdown
                      label="Spare Parts Rack / Stock Locations"
                      items={stockLocations}
                      valueToAdd={newLocationInput}
                      onChangeAddInput={setNewLocationInput}
                      addPlaceholder="Add rack/location (e.g. Rack C-2, Upper Shelf)"
                      addButtonLabel="Add Location"
                      minItems={1}
                      onAdd={() => handleAddListValue('stockLocations', stockLocations, setStockLocations, newLocationInput, setNewLocationInput)}
                      onDeleteSelected={(loc) => handleRemoveListValue('stockLocations', stockLocations, setStockLocations, loc)}
                    />
                  </div>
                </div>
              </SettingAccordionCard>
            </div>
          )}

          {/* TAB 3: MASTER CLEANUP & SECURITY PINS */}
          {activeSection === 'cleanup' && (
            <div className="space-y-3.5">
              <SettingAccordionCard
                icon={Trash2}
                iconClass="text-red-700 bg-red-50"
                title="Delete From Master Catalog"
                subtitle="Pick specific brands to delete, or clean unused master parts"
                badge={`${allProductsArr.length.toLocaleString('en-IN')} items`}
                badgeClass="bg-red-50 text-red-700 border-red-200"
                isOpen={openCards.cleanupData}
                onToggle={() => toggleCard('cleanupData')}
              >
                <p className="text-[11px] text-slate-600">
                  Currently <strong>{allProductsArr.length.toLocaleString('en-IN')} total products</strong> across <strong>{brandStats.filter(b => b.total > 0).length} brands</strong> in Master List.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={allProductsArr.length === 0}
                    onClick={() => handleOpenMasterDeletePicker(true)}
                    className="px-3.5 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete Master Data (Pick Brands...)
                  </button>
                  {masterOnlyCodes.length > 0 && masterOnlyCodes.length < allProductsArr.length && (
                    <button
                      type="button"
                      onClick={() => setMasterClearMode('NON_REGULAR')}
                      className="px-3.5 py-2 bg-white hover:bg-red-100 border border-red-300 text-red-900 font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete Unused Only ({masterOnlyCodes.length.toLocaleString('en-IN')})
                    </button>
                  )}
                </div>
              </SettingAccordionCard>

              <SettingAccordionCard
                icon={Lock}
                iconClass="text-slate-700 bg-slate-100"
                title="Security PINs (Owner & Worker)"
                subtitle="Update Owner login PIN or optional Counter Worker PIN"
                isOpen={openCards.securityPin}
                onToggle={() => toggleCard('securityPin')}
              >
                <form onSubmit={handleSavePins} className="space-y-3">
                  {pinMsg.text && (
                    <div className={`p-2.5 rounded-xl font-semibold ${pinMsg.type === 'error' ? 'bg-red-50 text-red-800' : 'bg-emerald-50 text-emerald-800'}`}>
                      {pinMsg.text}
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="password"
                      placeholder="Curr PIN (1234)"
                      value={currentOwnerPin}
                      onChange={(e) => setCurrentOwnerPin(e.target.value)}
                      className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold"
                    />
                    <input
                      type="password"
                      placeholder="New Owner PIN"
                      value={newOwnerPin}
                      onChange={(e) => setNewOwnerPin(e.target.value)}
                      className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold"
                    />
                    <input
                      type="password"
                      placeholder="Worker PIN"
                      value={workerPin}
                      onChange={(e) => setWorkerPin(e.target.value)}
                      className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold"
                    />
                  </div>
                  <button type="submit" className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl cursor-pointer">
                    Save Security PINs
                  </button>
                </form>
              </SettingAccordionCard>
            </div>
          )}

          {/* TAB: SAVED BRAND UPLOAD TEMPLATES */}
          {activeSection === 'templates' && (
            <UploadTemplatesManager
              settings={settings}
              onUpdated={onUpdated}
            />
          )}

          {/* TAB: BACKUP, UPLOADED LISTS HISTORY & ENCRYPTED VAULT */}
          {activeSection === 'backup' && (
            <PriceHistory
              history={history}
              products={products}
              onRestoreSuccess={onUpdated}
              defaultTab="vault"
              embedded
            />
          )}

        </div>
      </div>

      {/* Brand Delete Modal */}
      {brandDeleteModal && (
        <div {...backdropCloseProps(() => setBrandDeleteModal(null))} role="dialog" aria-modal="true" aria-label={`Delete Brand ${brandDeleteModal.name}`} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden text-xs">
            <div className="px-6 py-4 bg-red-50 border-b border-red-100 flex items-center justify-between">
              <div className="flex items-center gap-2 font-black text-red-900">
                <AlertTriangle className="w-4 h-4 text-red-600" aria-hidden="true" />
                <span>Delete Brand: {brandDeleteModal.name}</span>
              </div>
              <button type="button" onClick={() => setBrandDeleteModal(null)} aria-label="Close delete brand dialog" className="text-slate-500 hover:text-slate-800 cursor-pointer p-1 rounded-lg">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-slate-600">
                Brand has <strong>{brandDeleteModal.total} products</strong>. What should happen to them?
              </p>
              <label onClick={() => setBrandDeleteAction('REASSIGN')} className={`block p-3 rounded-xl border-2 cursor-pointer ${brandDeleteAction === 'REASSIGN' ? 'border-blue-600 bg-blue-50/50' : 'border-slate-200'}`}>
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <input type="radio" checked={brandDeleteAction === 'REASSIGN'} onChange={() => setBrandDeleteAction('REASSIGN')} />
                  <span>Move products to another brand</span>
                </div>
                {brandDeleteAction === 'REASSIGN' && (
                  <select value={brandReassignTarget} onChange={(e) => setBrandReassignTarget(e.target.value)} className="mt-2 w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-bold">
                    {brandStats.filter(x => x.name !== brandDeleteModal.name).map(x => (
                      <option key={x.name} value={x.name}>{x.name}</option>
                    ))}
                    <option value="MG India">MG India</option>
                  </select>
                )}
              </label>

              <label onClick={() => setBrandDeleteAction('DELETE_PRODUCTS')} className={`block p-3 rounded-xl border-2 cursor-pointer ${brandDeleteAction === 'DELETE_PRODUCTS' ? 'border-red-600 bg-red-50' : 'border-slate-200'}`}>
                <div className="flex items-center gap-2 font-bold text-red-900">
                  <input type="radio" checked={brandDeleteAction === 'DELETE_PRODUCTS'} onChange={() => setBrandDeleteAction('DELETE_PRODUCTS')} />
                  <span>Permanently Delete ALL {brandDeleteModal.total} products</span>
                </div>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setBrandDeleteModal(null)} className="px-4 py-2 text-slate-600 font-bold hover:bg-slate-100 rounded-xl cursor-pointer">Cancel</button>
                <button type="button" disabled={isProcessingBrand} onClick={handleConfirmDeleteBrand} className={`px-4 py-2 text-white font-bold rounded-xl cursor-pointer ${brandDeleteAction === 'DELETE_PRODUCTS' ? 'bg-red-600' : 'bg-blue-600'}`}>
                  Confirm
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Select Brands to Delete from Master List Modal */}
      {showMasterDeletePicker && (
        <div {...backdropCloseProps(() => setShowMasterDeletePicker(false))} role="dialog" aria-modal="true" aria-label="Delete Brand Data from Master List" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 animate-pop">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden text-xs flex flex-col max-h-[88vh]">
            <div className="px-6 py-4 bg-red-50 border-b border-red-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 font-black text-red-950">
                <AlertTriangle className="w-4 h-4 text-red-600" aria-hidden="true" />
                <span>What all brand data do you want to delete from Master List?</span>
              </div>
              <button type="button" onClick={() => setShowMasterDeletePicker(false)} aria-label="Close delete brands dialog" className="text-slate-500 hover:text-slate-800 cursor-pointer p-1 rounded-lg">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-700">Select Brands to Delete:</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedDeleteBrands(new Set(brandStats.filter(b => b.total > 0).map(b => b.name)))}
                    className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
                  >
                    Select All
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => setSelectedDeleteBrands(new Set())}
                    className="text-[11px] font-bold text-slate-500 hover:underline cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>
              </div>

              <div className="border border-slate-200 rounded-2xl divide-y divide-slate-100 max-h-56 overflow-y-auto">
                {brandStats.filter(b => b.total > 0).map(b => {
                  const checked = selectedDeleteBrands.has(b.name);
                  return (
                    <label
                      key={b.name}
                      className={`flex items-center justify-between px-3.5 py-2.5 cursor-pointer transition ${
                        checked ? 'bg-red-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDeleteBrand(b.name)}
                          className="cursor-pointer"
                        />
                        <span className="font-bold text-slate-900">{b.name}</span>
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        <span className="text-slate-700 font-bold">{b.total.toLocaleString('en-IN')} items</span>
                        {b.regular > 0 && (
                          <span className="text-[11px] bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded font-semibold">
                            {b.regular} regular
                          </span>
                        )}
                      </div>
                    </label>
                  );
                })}
              </div>

              <div className="space-y-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
                <label className="flex items-center gap-2 font-bold text-red-900 cursor-pointer">
                  <input
                    type="radio"
                    checked={masterDeleteScope === 'ALL'}
                    onChange={() => setMasterDeleteScope('ALL')}
                  />
                  <span>Delete ALL products of selected brands (including Regular Store List items)</span>
                </label>
                <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input
                    type="radio"
                    checked={masterDeleteScope === 'NON_REGULAR'}
                    onChange={() => setMasterDeleteScope('NON_REGULAR')}
                  />
                  <span>Keep Regular Store items (delete only unused catalog items in selected brands)</span>
                </label>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <span className="font-mono font-bold text-red-800">
                Will delete {targetMasterDeleteCodes.length.toLocaleString('en-IN')} of {allProductsArr.length.toLocaleString('en-IN')} items
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowMasterDeletePicker(false)}
                  className="px-4 py-2 border border-slate-200 bg-white rounded-xl font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={targetMasterDeleteCodes.length === 0 || isDeletingMasterBrands}
                  onClick={handleConfirmSelectedBrandsMasterDelete}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white font-bold rounded-xl cursor-pointer flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isDeletingMasterBrands ? 'Deleting...' : `Delete Selected (${targetMasterDeleteCodes.length.toLocaleString('en-IN')})`}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(masterClearMode)}
        title={masterClearMode === 'ALL' ? 'Delete Entire Master List' : 'Delete Non-Regular Master Items'}
        message={
          masterClearMode === 'ALL'
            ? `Permanently delete ALL ${allProductsArr.length.toLocaleString('en-IN')} products from the entire Master List (including Regular Store List items)? This cannot be undone.`
            : `Permanently delete ${masterOnlyCodes.length.toLocaleString('en-IN')} unused Master Catalog products? Your Store Regular List will NOT be touched.`
        }
        confirmText={masterClearMode === 'ALL' ? 'Yes, Delete Whole Master List' : 'Yes, Delete'}
        cancelText="Cancel"
        type="danger"
        onConfirm={handleConfirmMasterCleanup}
        onCancel={() => setMasterClearMode(null)}
      />
    </div>
  );
}
