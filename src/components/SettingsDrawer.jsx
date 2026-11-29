import React, { useState, useEffect } from 'react';
import {
  X, Settings, Tag, Percent, Lock, Trash2, Plus, Check,
  AlertTriangle, Database, Building2, Edit3, Landmark, Sliders, BatteryCharging, ShieldCheck
} from 'lucide-react';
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
import BackupCenter from './BackupCenter';
import { backdropCloseProps } from '../utils/modalHelper';

export default function SettingsDrawer({
  isOpen,
  onClose,
  settings = {},
  products = {},
  customBrands = [],
  onUpdated,
  onOpenBranchModal
}) {
  const [activeSection, setActiveSection] = useState('general'); // 'general', 'brands', 'tax', 'cleanup'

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

  // Brand Add / Rename / Delete State
  const [newBrandInput, setNewBrandInput] = useState('');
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
      setNewOwnerPin(settings.ownerPin || '1234');
      setWorkerPin(settings.workerPin || '');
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
    e.preventDefault();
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
      await addBrandApi(clean);
      setNewBrandInput('');
      if (onUpdated) onUpdated();
    } catch (err) {
      setBrandError(err.message || 'Failed to add brand');
    } finally {
      setAddingBrand(false);
    }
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
    e.preventDefault();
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
    e.preventDefault();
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
    <div {...backdropCloseProps(onClose)} className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs animate-pop">
      <div className={`bg-white w-full ${activeSection === 'backup' ? 'max-w-4xl' : 'max-w-2xl'} h-full shadow-2xl border-l border-slate-200 flex flex-col transition-all`}>
        
        {/* Drawer Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Settings className="w-5 h-5 text-blue-400" />
            <div>
              <h2 className="text-sm font-black">All Store Settings</h2>
              <p className="text-[11px] text-slate-400">Store, Exide Dealership, Bank, Global Rule, Brands, Tax Slabs, Backup &amp; PIN</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-Tabs */}
        <div className="px-6 pt-3 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-2 text-xs font-bold shrink-0">
          {[
            { id: 'general', label: 'Store & Bank', icon: Building2 },
            { id: 'brands', label: 'Brands', icon: Tag },
            { id: 'tax', label: 'Pricing, Tax & Fitments', icon: Percent },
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

          {/* TAB 0: STORE, EXIDE DEALERSHIP & BANK DETAILS */}
          {activeSection === 'general' && (
            <form onSubmit={handleSaveStoreAndBank} className="space-y-5">
              {storeSaveMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 font-bold flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span>{storeSaveMsg}</span>
                </div>
              )}

              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="font-extrabold text-slate-900 flex items-center gap-1.5 text-xs">
                  <Building2 className="w-4 h-4 text-blue-600" />
                  <span>Store &amp; Branch Details (Headers for Bills, Quotes &amp; Chalans)</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Store / Company Name</label>
                    <input
                      type="text"
                      value={storeForm.storeName}
                      onChange={(e) => setStoreForm(f => ({ ...f, storeName: e.target.value }))}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-semibold text-slate-900"
                      required
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Branch Name</label>
                    <input
                      type="text"
                      value={storeForm.branchName}
                      onChange={(e) => setStoreForm(f => ({ ...f, branchName: e.target.value }))}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-semibold text-slate-900"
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
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">GSTIN / Tax ID</label>
                    <input
                      type="text"
                      value={storeForm.branchGstin}
                      onChange={(e) => setStoreForm(f => ({ ...f, branchGstin: e.target.value }))}
                      placeholder="24AAAAA0000A1Z5"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono uppercase"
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
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200/80">
                  <div>
                    <label className="font-bold text-red-900 block mb-1">Exide Dealer Code (Claim Sheet)</label>
                    <input
                      type="text"
                      value={storeForm.dealerCode}
                      onChange={(e) => setStoreForm(f => ({ ...f, dealerCode: e.target.value }))}
                      placeholder="16301"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-red-900 block mb-1">Exide Dealer Name (Claim Sheet)</label>
                    <input
                      type="text"
                      value={storeForm.exideDealerName}
                      onChange={(e) => setStoreForm(f => ({ ...f, exideDealerName: e.target.value }))}
                      placeholder="SHREE SAI MOTORS"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold uppercase"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-blue-50/40 border border-blue-200 rounded-2xl p-4 space-y-3">
                <div className="font-extrabold text-blue-950 flex items-center gap-1.5 text-xs">
                  <Landmark className="w-4 h-4 text-blue-600" />
                  <span>Bank &amp; UPI Payment Details (Prints on Bills &amp; Quotations)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Bank Name</label>
                    <input
                      type="text"
                      value={storeForm.bankName}
                      onChange={(e) => setStoreForm(f => ({ ...f, bankName: e.target.value }))}
                      placeholder="State Bank of India"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Account Holder Name</label>
                    <input
                      type="text"
                      value={storeForm.bankAccountName}
                      onChange={(e) => setStoreForm(f => ({ ...f, bankAccountName: e.target.value }))}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Account Number</label>
                    <input
                      type="text"
                      value={storeForm.bankAccountNumber}
                      onChange={(e) => setStoreForm(f => ({ ...f, bankAccountNumber: e.target.value }))}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">IFSC Code</label>
                    <input
                      type="text"
                      value={storeForm.bankIfsc}
                      onChange={(e) => setStoreForm(f => ({ ...f, bankIfsc: e.target.value }))}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Bank Branch</label>
                    <input
                      type="text"
                      value={storeForm.bankBranch}
                      onChange={(e) => setStoreForm(f => ({ ...f, bankBranch: e.target.value }))}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">UPI ID</label>
                    <input
                      type="text"
                      value={storeForm.bankUpiId}
                      onChange={(e) => setStoreForm(f => ({ ...f, bankUpiId: e.target.value }))}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingStore}
                  className="px-5 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-white font-bold rounded-xl cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>{savingStore ? 'Saving...' : 'Save Store, Dealership & Bank Settings'}</span>
                </button>
              </div>
            </form>
          )}
          
          {/* TAB 1: BRANDS ADD / DELETE */}
          {activeSection === 'brands' && (
            <div className="space-y-4">
              <form onSubmit={handleAddBrand} className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5">
                <label className="font-bold text-slate-800 block">+ Add New Brand</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="e.g. Bajaj, Hero, TVS, Mahindra"
                    value={newBrandInput}
                    onChange={(e) => setNewBrandInput(e.target.value)}
                    className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-xl font-semibold text-slate-900 focus:outline-none focus:border-blue-600"
                    required
                  />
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

              <div className="space-y-2">
                <div className="font-bold text-slate-600 uppercase tracking-wider text-[11px]">
                  Active Brands ({activeBrandStats.length})
                </div>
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

                          <div className="flex items-center gap-1.5 shrink-0">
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
                              <span className="text-[10px] text-slate-500">Custom product rules & fixed prices stay untouched</span>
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
              </div>
            </div>
          )}

          {/* TAB 2: GLOBAL PRICING FORMULA, TAX SLABS, PRESETS, ROUNDING & FITMENTS */}
          {activeSection === 'tax' && (
            <div className="space-y-6">
              {/* Store Global Formula */}
              <form onSubmit={handleSaveGlobalFormula} className="bg-blue-50/50 border border-blue-200 rounded-2xl p-4 space-y-3">
                <div className="font-bold text-blue-950 text-sm flex items-center gap-1.5">
                  <Sliders className="w-4 h-4 text-blue-600" />
                  <span>Default Store Global Pricing Formula</span>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={globalCalcMode}
                    onChange={(e) => setGlobalCalcMode(e.target.value)}
                    className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900"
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
                    className="w-20 px-2 py-2 bg-white border border-slate-300 rounded-xl font-mono font-bold text-center"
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

              {/* GST Tax Slabs */}
              <div className="space-y-3">
                <div className="font-bold text-slate-900 text-sm">GST Tax Slabs</div>
                <div className="flex flex-wrap gap-2">
                  {taxSlabs.map(slab => (
                    <span key={slab} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-mono font-bold">
                      <span>{slab}</span>
                      {taxSlabs.length > 1 && (
                        <button type="button" onClick={() => handleRemoveTaxSlab(slab)} className="text-emerald-600 hover:text-red-600 cursor-pointer">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>

                <form onSubmit={handleAddTaxSlab} className="flex gap-2">
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="100"
                    placeholder="Add GST % (e.g. 14)"
                    value={newTaxSlabInput}
                    onChange={(e) => setNewTaxSlabInput(e.target.value)}
                    className="w-40 px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold text-slate-900"
                  />
                  <button type="submit" className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl cursor-pointer flex items-center gap-1">
                    <Plus className="w-3.5 h-3.5" /> Add Tax Slab
                  </button>
                </form>
              </div>

              {/* Quick Profit % Presets */}
              <div className="space-y-3 pt-4 border-t border-slate-100">
                <div>
                  <div className="font-bold text-slate-900 text-sm">Quick Profit % Buttons</div>
                  <p className="text-[11px] text-slate-500">Shown when adding products into your Store Regular List</p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {profitBrackets.map(br => (
                    <span key={br.id} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 font-mono font-bold">
                      <span>{br.profitPercent}%</span>
                      <button type="button" onClick={() => handleDeleteProfitPreset(br.id)} className="text-blue-600 hover:text-red-600 cursor-pointer">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>

                <form onSubmit={handleAddProfitPreset} className="flex items-center gap-2">
                  <input
                    type="number"
                    step="0.5"
                    value={newBracketPct}
                    onChange={(e) => setNewBracketPct(e.target.value)}
                    placeholder="%"
                    className="w-24 px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold text-center"
                  />
                  <span className="font-bold text-slate-600">%</span>
                  <button type="submit" className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl cursor-pointer flex items-center gap-1">
                    <Plus className="w-3.5 h-3.5" /> Add % Button
                  </button>
                </form>
              </div>

              {/* Price Rounding */}
              <div className="space-y-2.5 pt-4 border-t border-slate-100">
                <div className="font-bold text-slate-900 text-sm">Selling Price Rounding</div>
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
                      className={`p-2.5 rounded-xl border text-left font-bold cursor-pointer ${
                        rounding === r.id ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Battery Fitments List */}
              <div className="space-y-3 pt-4 border-t border-slate-100">
                <div className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                  <BatteryCharging className="w-4 h-4 text-emerald-600" />
                  <span>Battery Fitment Categories</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {batteryFitments.map(fit => (
                    <span key={fit} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-100 border border-slate-200 text-slate-800 font-bold">
                      <span>{fit}</span>
                      <button type="button" onClick={() => handleRemoveFitment(fit)} className="text-slate-400 hover:text-red-600 cursor-pointer">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
                <form onSubmit={handleAddFitment} className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Add fitment (e.g. Combine Harvester)"
                    value={newFitmentInput}
                    onChange={(e) => setNewFitmentInput(e.target.value)}
                    className="flex-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900"
                  />
                  <button type="submit" className="px-4 py-2 bg-zinc-900 text-white font-bold rounded-xl cursor-pointer flex items-center gap-1">
                    <Plus className="w-3.5 h-3.5" /> Add Fitment
                  </button>
                </form>
              </div>

              {/* Vehicle Types List (Billing & Workshop) */}
              <div className="space-y-3 pt-4 border-t border-slate-100">
                <div className="font-bold text-slate-900 text-sm">Vehicle Types (Billing Dropdown)</div>
                <div className="flex flex-wrap gap-2">
                  {vehicleTypes.map(vt => (
                    <span key={vt} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-100 border border-slate-200 text-slate-800 font-bold">
                      <span>{vt}</span>
                      <button type="button" onClick={() => handleRemoveListValue('vehicleTypes', vehicleTypes, setVehicleTypes, vt)} className="text-slate-400 hover:text-red-600 cursor-pointer">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAddListValue('vehicleTypes', vehicleTypes, setVehicleTypes, newVehicleTypeInput, setNewVehicleTypeInput);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    placeholder="Add vehicle type (e.g. Combine Harvester)"
                    value={newVehicleTypeInput}
                    onChange={(e) => setNewVehicleTypeInput(e.target.value)}
                    className="flex-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900"
                  />
                  <button type="submit" className="px-4 py-2 bg-zinc-900 text-white font-bold rounded-xl cursor-pointer flex items-center gap-1">
                    <Plus className="w-3.5 h-3.5" /> Add Type
                  </button>
                </form>
              </div>

              {/* Vehicle Models / Makes List (Billing & Workshop) */}
              <div className="space-y-3 pt-4 border-t border-slate-100">
                <div className="font-bold text-slate-900 text-sm">Vehicle Models / Makes (Dropdown List)</div>
                <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto">
                  {vehicleModels.map(vm => (
                    <span key={vm} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-100 border border-slate-200 text-slate-800 font-bold">
                      <span>{vm}</span>
                      <button type="button" onClick={() => handleRemoveListValue('vehicleModels', vehicleModels, setVehicleModels, vm)} className="text-slate-400 hover:text-red-600 cursor-pointer">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAddListValue('vehicleModels', vehicleModels, setVehicleModels, newVehicleModelInput, setNewVehicleModelInput);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    placeholder="Add vehicle model (e.g. Mahindra Novo 605)"
                    value={newVehicleModelInput}
                    onChange={(e) => setNewVehicleModelInput(e.target.value)}
                    className="flex-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900"
                  />
                  <button type="submit" className="px-4 py-2 bg-zinc-900 text-white font-bold rounded-xl cursor-pointer flex items-center gap-1">
                    <Plus className="w-3.5 h-3.5" /> Add Model
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* TAB 3: MASTER CLEANUP, BRANCH & SECURITY PINS */}
          {activeSection === 'cleanup' && (
            <div className="space-y-6">
              {/* Store & Branch */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <div className="font-bold text-slate-900">Store & Branch Header Details</div>
                  <div className="text-[11px] text-slate-500">Edit shop name, phone, address, and GSTIN for invoices</div>
                </div>
                <button
                  type="button"
                  onClick={() => { onClose(); onOpenBranchModal && onOpenBranchModal(); }}
                  className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-xl font-bold text-slate-800 cursor-pointer flex items-center gap-1.5"
                >
                  <Building2 className="w-3.5 h-3.5" /> Edit
                </button>
              </div>

              {/* Master Catalog Cleanup */}
              <div className="bg-red-50/50 border border-red-200 rounded-2xl p-4 space-y-3">
                <div>
                  <div className="font-bold text-red-900">Delete From Master List (Choose Brands or Full Wipe)</div>
                  <p className="text-[11px] text-red-800 mt-0.5">
                    Currently <strong>{allProductsArr.length.toLocaleString('en-IN')} total products</strong> across <strong>{brandStats.filter(b => b.total > 0).length} brands</strong> in Master List.
                  </p>
                </div>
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
              </div>

              {/* Security PINs */}
              <form onSubmit={handleSavePins} className="border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" /> Security PINs
                </div>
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
            </div>
          )}

          {/* TAB 4: ENCRYPTED BACKUP VAULT, ONEDRIVE SYNC & ARCHIVES */}
          {activeSection === 'backup' && (
            <BackupCenter onDataRestored={onUpdated} />
          )}

        </div>
      </div>

      {/* Brand Delete Modal */}
      {brandDeleteModal && (
        <div {...backdropCloseProps(() => setBrandDeleteModal(null))} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden text-xs">
            <div className="px-6 py-4 bg-red-50 border-b border-red-100 flex items-center justify-between">
              <div className="flex items-center gap-2 font-black text-red-900">
                <AlertTriangle className="w-4 h-4 text-red-600" />
                <span>Delete Brand: {brandDeleteModal.name}</span>
              </div>
              <button onClick={() => setBrandDeleteModal(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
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
        <div {...backdropCloseProps(() => setShowMasterDeletePicker(false))} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 animate-pop">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden text-xs flex flex-col max-h-[88vh]">
            <div className="px-6 py-4 bg-red-50 border-b border-red-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 font-black text-red-950">
                <AlertTriangle className="w-4 h-4 text-red-600" />
                <span>What all brand data do you want to delete from Master List?</span>
              </div>
              <button onClick={() => setShowMasterDeletePicker(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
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
                          <span className="text-[10px] bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded font-semibold">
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
