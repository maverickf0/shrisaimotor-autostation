import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { 
  Boxes, FileText, History, UploadCloud, RefreshCw, AlertCircle,
  Building2, Calculator, Receipt, BatteryCharging, Wrench, Settings, Download, X,
  ChevronRight, ChevronLeft, Menu, Search, Camera, Tablet, IndianRupee, Minus
} from 'lucide-react';

import { 
  fetchCatalogData, 
  updateItemOverride, 
  updateItemDetailsApi,
  toggleRegularlySoldApi, 
  bulkSetRegularlySoldApi,
  checkRemoteUpdateApi,
  getUpdateDownloadStatusApi,
  startRemoteUpdateDownloadApi,
  getNetworkInfoApi
} from './api';

import PriceCatalog from './components/PriceCatalog';
import PriceHistory from './components/PriceHistory';
import QuoteSlip from './components/QuoteSlip';
import ItemPriceModal from './components/ItemPriceModal';
import BulkPriceModal from './components/BulkPriceModal';
import UploadModal from './components/UploadModal';
import LoginModal from './components/LoginModal';
import PrintRateListModal from './components/PrintRateListModal';
import BrandLogo from './components/BrandLogo';
import BranchModal from './components/BranchModal';
import QuickCalcModal from './components/QuickCalcModal';
import BillingManager from './components/BillingManager';
import BatteryTracker from './components/BatteryTracker';
import WorkshopManager from './components/WorkshopManager';
import SettingsDrawer from './components/SettingsDrawer';
import PhotoToBillModal from './components/PhotoToBillModal';
import DailySalesView from './components/DailySalesView';
import { formatExactCurrency } from './utils/pricing';
import {
  toLocalIsoDate,
  loadSavedIncludeTypes,
  saveIncludeTypes,
  normalizeLedgerEntries,
  computeLedgerSummary
} from './utils/salesLedger';

const EMPTY_OBJ = {};
const EMPTY_ARR = [];

const MemoPriceCatalog = React.memo(PriceCatalog);
const MemoPriceHistory = React.memo(PriceHistory);
const MemoQuoteSlip = React.memo(QuoteSlip);
const MemoBillingManager = React.memo(BillingManager);
const MemoBatteryTracker = React.memo(BatteryTracker);
const MemoWorkshopManager = React.memo(WorkshopManager);
const MemoDailySalesView = React.memo(DailySalesView);

export default function App() {
  // Station Hub Modules: 'spares', 'quotes', 'billing', 'battery', 'workshop'
  const [stationModule, setStationModule] = useState('spares');
  const [visitedModules, setVisitedModules] = useState(() => ({ spares: true }));
  const [batterySubView, setBatterySubView] = useState('register'); // 'register' | 'calculator' | 'claims'
  const [quickCreateNonces, setQuickCreateNonces] = useState({ billing: 0, quotes: 0, battery: 0, workshop: 0 });
  const [minimizedDrafts, setMinimizedDrafts] = useState({});
  const [draftActionReqs, setDraftActionReqs] = useState({ billing: null, battery: null, quotes: null });
  const [salesIncludeTypes, setSalesIncludeTypes] = useState(() => loadSavedIncludeTypes());

  const handleDraftStatusChange = useCallback((mod, info) => {
    setMinimizedDrafts(prev => {
      const cur = prev[mod];
      if (!info && !cur) return prev;
      if (info && cur && cur.label === info.label && cur.dirty === info.dirty && cur.open === info.open && cur.minimized === info.minimized) return prev;
      if (!info) {
        const next = { ...prev };
        delete next[mod];
        return next;
      }
      return { ...prev, [mod]: info };
    });
  }, []);

  const handleQuoteDraftStatus = useCallback((info) => handleDraftStatusChange('quotes', info), [handleDraftStatusChange]);
  const handleBillDraftStatus = useCallback((info) => handleDraftStatusChange('billing', info), [handleDraftStatusChange]);
  const handleBatteryDraftStatus = useCallback((info) => handleDraftStatusChange('battery', info), [handleDraftStatusChange]);

  const activateModule = useCallback((mod) => {
    setVisitedModules(prev => (prev[mod] ? prev : { ...prev, [mod]: true }));
    setStationModule(mod);
  }, []);

  const handleRestoreDraft = useCallback((mod) => {
    activateModule(mod);
    setDraftActionReqs(prev => ({ ...prev, [mod]: { type: 'restore', ts: Date.now() } }));
  }, [activateModule]);

  const handleCloseDraftChip = useCallback((mod) => {
    activateModule(mod);
    setDraftActionReqs(prev => ({ ...prev, [mod]: { type: 'close', ts: Date.now() } }));
  }, [activateModule]);

  const handleMinimizeToSpares = useCallback(() => {
    activateModule('spares');
    setActiveTab('catalog');
  }, [activateModule]);

  const handleQuickAccess = useCallback((mod) => {
    if (mod === 'spares') {
      activateModule('spares');
      setActiveTab('catalog');
      return;
    }
    if (mod === 'battery') {
      setBatterySubView('register');
    }
    // If that module already has an open/minimized draft, restore it directly!
    if ((mod === 'billing' || mod === 'quotes' || mod === 'battery') && minimizedDrafts[mod]?.open) {
      handleRestoreDraft(mod);
      return;
    }
    if (mod === 'billing' || mod === 'quotes' || mod === 'battery' || mod === 'workshop') {
      setQuickCreateNonces(prev => ({ ...prev, [mod]: Date.now() }));
    }
    activateModule(mod);
  }, [activateModule, minimizedDrafts, handleRestoreDraft]);

  const handleQuickAccessRef = useRef(handleQuickAccess);
  useEffect(() => {
    handleQuickAccessRef.current = handleQuickAccess;
  }, [handleQuickAccess]);

  const handleChangeSalesIncludeTypes = useCallback((nextTypes) => {
    setSalesIncludeTypes(nextTypes);
    saveIncludeTypes(nextTypes);
  }, []);

  // Clean Spares sub-tabs: 'catalog', 'history' (Settings moved to right gear!)
  const [activeTab, setActiveTab] = useState('catalog');
  // Sidebar collapsible + scroll-safe accordion state (grouped by topic so similar tools stay together)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [openGroups, setOpenGroups] = useState({ billing: true, pricebook: true, battery: false, workshop: false });
  const [catalogViewRequest, setCatalogViewRequest] = useState(null);
  const [showGlobalPhotoScanner, setShowGlobalPhotoScanner] = useState(false);
  const [incomingPhotoBill, setIncomingPhotoBill] = useState(null);
  const [incomingPhotoChalan, setIncomingPhotoChalan] = useState(null);
  const [showTabletModal, setShowTabletModal] = useState(false);
  const [tabletNetInfo, setTabletNetInfo] = useState(null);
  const [copiedTabUrl, setCopiedTabUrl] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Authentication & Role State: 'OWNER' or 'WORKER'
  const [userRole, setUserRole] = useState(() => {
    return localStorage.getItem('shrisaimotor_userRole') || 'OWNER';
  });
  const [showLoginModal, setShowLoginModal] = useState(false);

  // Modals state
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [settingsFocus, setSettingsFocus] = useState({ tab: 'general', section: 'store', ts: 0 });
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showBranchModal, setShowBranchModal] = useState(false);
  const [showQuickCalcModal, setShowQuickCalcModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [bulkEditCodes, setBulkEditCodes] = useState(null);
  const [printModalData, setPrintModalData] = useState({ isOpen: false, title: '', items: [] });

  // Quotation slip items
  const [quoteItems, setQuoteItems] = useState([]);

  // Remote GitHub Update Notification State
  const [remoteUpdate, setRemoteUpdate] = useState(null);
  const [incomingConvertedBill, setIncomingConvertedBill] = useState(null);
  const [dismissedUpdateBanner, setDismissedUpdateBanner] = useState(false);
  const [showUpdateNotes, setShowUpdateNotes] = useState(false);
  const [updateDlProgress, setUpdateDlProgress] = useState(null);

  const searchInputRef = useRef(null);
  const hasLoadedOnceRef = useRef(false);
  const returnModuleAfterBillRef = useRef(null);

  useEffect(() => {
    loadData();

    const updateTimer = setTimeout(() => {
      checkRemoteUpdateApi()
        .then(info => {
          if (info && info.updateAvailable) setRemoteUpdate(info);
        })
        .catch(() => {});
    }, 3500);

    const handleKeyDown = (e) => {
      if (e.ctrlKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarCollapsed(c => !c);
        return;
      }
      if (e.key === 'F1') { e.preventDefault(); handleQuickAccessRef.current('billing'); return; }
      if (e.key === 'F4') { e.preventDefault(); handleQuickAccessRef.current('spares'); return; }
      if (e.key === 'F6') { e.preventDefault(); handleQuickAccessRef.current('quotes'); return; }
      if (e.key === 'F7') { e.preventDefault(); handleQuickAccessRef.current('battery'); return; }
      if (e.key === 'F8') { e.preventDefault(); handleQuickAccessRef.current('workshop'); return; }
      if ((e.key === '/' || (e.ctrlKey && e.key.toLowerCase() === 'k')) && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        handleFocusSearch();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(updateTimer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const loadData = useCallback(async (forceSpinner = false) => {
    const isInitialLoad = !hasLoadedOnceRef.current || forceSpinner === true;
    if (isInitialLoad) {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await fetchCatalogData();
      if (res && res.success) {
        hasLoadedOnceRef.current = true;
        setData(res.data);
      } else {
        throw new Error('Failed to load catalog data');
      }
    } catch (err) {
      console.error(err);
      if (isInitialLoad) {
        setError(err.message || 'Cannot connect to backend server.');
      }
    } finally {
      if (isInitialLoad) {
        setLoading(false);
      }
    }
  }, []);

  const handleRoleChange = (newRole) => {
    setUserRole(newRole);
    localStorage.setItem('shrisaimotor_userRole', newRole);
    if (newRole === 'WORKER') {
      if (activeTab === 'history') setActiveTab('catalog');
      if (stationModule === 'sales') activateModule('spares');
    }
  };

  const handleApplyRemoteUpdate = async (updateInfo = remoteUpdate) => {
    if (!updateInfo) return;
    if (!updateInfo.downloadUrl) {
      window.open(updateInfo.releasePageUrl, '_blank');
      return;
    }
    try {
      await startRemoteUpdateDownloadApi(updateInfo.downloadUrl, updateInfo.installerName);
      setUpdateDlProgress({ status: 'BACKING_UP', percent: 0 });
      const poll = setInterval(async () => {
        try {
          const st = await getUpdateDownloadStatusApi();
          setUpdateDlProgress(st);
          if (st.status === 'READY' && st.filePath) {
            clearInterval(poll);
            if (window.electronAPI?.launchUpdateInstaller) {
              const launchRes = await window.electronAPI.launchUpdateInstaller(st.filePath);
              if (launchRes && !launchRes.success) {
                alert('Installer saved, please run manually: ' + st.filePath);
              }
            } else {
              alert('Update installer downloaded to: ' + st.filePath);
            }
          } else if (st.status === 'ERROR') {
            clearInterval(poll);
            alert('Update download failed: ' + (st.error || 'Unknown error'));
            setUpdateDlProgress(null);
          }
        } catch (err) {
          clearInterval(poll);
          setUpdateDlProgress(null);
        }
      }, 400);
    } catch (err) {
      alert('Could not start update: ' + err.message);
      setUpdateDlProgress(null);
    }
  };

  const handleSaveItemOverride = async (partCode, overrideOrDetails) => {
    if (
      overrideOrDetails &&
      typeof overrideOrDetails === 'object' &&
      ('gst' in overrideOrDetails ||
       'description' in overrideOrDetails ||
       'ndp' in overrideOrDetails ||
       'mrp' in overrideOrDetails ||
       'newPartCode' in overrideOrDetails ||
       'brand' in overrideOrDetails ||
       'carryScope' in overrideOrDetails)
    ) {
      await updateItemDetailsApi(partCode, overrideOrDetails);
    } else {
      await updateItemOverride(partCode, overrideOrDetails);
    }
    await loadData();
  };

  const handleToggleRegularlySold = useCallback(async (partCode, isRegularlySold) => {
    try {
      await toggleRegularlySoldApi(partCode, isRegularlySold);
      setData(prev => {
        if (!prev || !prev.products) return prev;
        const updated = { ...prev.products };
        if (updated[partCode]) {
          updated[partCode] = { ...updated[partCode], isRegularlySold };
        }
        return { ...prev, products: updated };
      });
    } catch (err) {
      alert('Error updating product: ' + err.message);
    }
  }, []);

  const handleBulkSetRegularlySold = useCallback(async (partCodes, isRegularlySold) => {
    try {
      await bulkSetRegularlySoldApi(partCodes, isRegularlySold);
      await loadData();
    } catch (err) {
      alert('Error updating products: ' + err.message);
    }
  }, [loadData]);

  const handleOpenPrintModal = useCallback((title, items) => {
    setPrintModalData({
      isOpen: true,
      title: title || 'Spare Parts Selling Rate List',
      items: items || []
    });
  }, []);

  const handleAddToQuote = useCallback((item) => {
    setQuoteItems(prev => {
      const existing = prev.find(p => p.partCode === item.partCode);
      if (existing) {
        return prev.map(p => p.partCode === item.partCode ? { ...p, qty: p.qty + 1 } : p);
      }
      return [...prev, { ...item, qty: 1 }];
    });
  }, []);

  const handleUpdateQuoteQty = useCallback((item, qty) => {
    setQuoteItems(prev => {
      const existing = prev.find(p => p.partCode === item.partCode);
      if (existing) {
        return prev.map(p => p.partCode === item.partCode ? { ...p, qty } : p);
      }
      return [...prev, { ...item, qty }];
    });
  }, []);

  const handleRemoveQuoteItem = useCallback((partCode) => {
    setQuoteItems(prev => prev.filter(p => p.partCode !== partCode));
  }, []);

  const handleEditQuoteItem = useCallback((originalPartCode, updatedItem) => {
    setQuoteItems(prev =>
      prev.map(p => (p.partCode === originalPartCode ? { ...p, ...updatedItem } : p))
    );
  }, []);

  const handleClearQuote = useCallback(() => {
    setQuoteItems([]);
  }, []);

  const handleLoadQuoteItems = useCallback((items) => {
    setQuoteItems(items || []);
  }, []);

  const handleClearIncomingBill = useCallback(() => {
    setIncomingConvertedBill(null);
  }, []);

  const handleClearIncomingPhotoBill = useCallback(() => {
    setIncomingPhotoBill(null);
  }, []);

  const handleClearIncomingPhotoChalan = useCallback(() => {
    setIncomingPhotoChalan(null);
  }, []);

  const handleGlobalPhotoToBill = useCallback((extracted) => {
    setIncomingPhotoBill({ extracted, nonce: Date.now() });
    activateModule('billing');
  }, [activateModule]);

  const handleGlobalPhotoToChalan = useCallback((extracted) => {
    setIncomingPhotoChalan({ extracted, nonce: Date.now() });
    activateModule('battery');
    setBatterySubView('register');
  }, [activateModule]);

  const handleConvertedToBill = useCallback((invoice) => {
    returnModuleAfterBillRef.current = null;
    loadData();
    setIncomingConvertedBill({ invoice, nonce: Date.now() });
    activateModule('billing');
  }, [loadData, activateModule]);

  const handleOpenInvoiceFromSales = useCallback((invoice) => {
    returnModuleAfterBillRef.current = 'sales';
    setIncomingConvertedBill({ invoice, nonce: Date.now() });
    activateModule('billing');
  }, [activateModule]);

  const handleBillPreviewClosed = useCallback(() => {
    const target = returnModuleAfterBillRef.current;
    returnModuleAfterBillRef.current = null;
    if (target) activateModule(target);
  }, [activateModule]);

  const handleOpenEditItem = useCallback((item) => setEditingItem(item), []);
  const handleOpenBulkEdit = useCallback((codes) => setBulkEditCodes(codes), []);

  const handleFocusSearch = () => {
    setStationModule('spares');
    setActiveTab('catalog');
    setTimeout(() => {
      if (searchInputRef.current) {
        searchInputRef.current.focus();
        searchInputRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 100);
  };

  const productsObj = data?.products || EMPTY_OBJ;
  const customBrandsArr = data?.customBrands || EMPTY_ARR;
  const historyArr = data?.history || EMPTY_ARR;
  const invoicesArr = data?.invoices || EMPTY_ARR;
  const batterySalesArr = data?.batterySales || EMPTY_ARR;
  const quotationsArr = data?.quotations || EMPTY_ARR;
  const dailyCashEntriesArr = data?.dailyCashEntries || EMPTY_ARR;
  const settingsObj = data?.settings;

  const productsCount = useMemo(() => Object.keys(productsObj).length, [productsObj]);
  const isOwner = userRole === 'OWNER';

  const todaySalesSummary = useMemo(() => {
    if (!isOwner) return null;
    const todayIso = toLocalIsoDate();
    const entries = normalizeLedgerEntries({
      invoices: invoicesArr,
      batterySales: batterySalesArr,
      quotations: quotationsArr
    });
    return computeLedgerSummary(entries, {
      includeTypes: salesIncludeTypes,
      fromIso: todayIso,
      toIso: todayIso,
      cashEntries: dailyCashEntriesArr
    });
  }, [isOwner, invoicesArr, batterySalesArr, quotationsArr, dailyCashEntriesArr, salesIncludeTypes]);

  const storeName = settingsObj?.storeName || 'SHRISAIMOTOR';
  const branchName = settingsObj?.branchName || 'Main Auto Spares Branch';

  const branchDetails = useMemo(() => ({
    storeName,
    branchName,
    phone: settingsObj?.branchPhone,
    address: settingsObj?.branchAddress,
    gstin: settingsObj?.branchGstin,
    dealerCode: settingsObj?.dealerCode,
    exideDealerName: settingsObj?.exideDealerName,
    bankName: settingsObj?.bankName,
    bankAccountName: settingsObj?.bankAccountName,
    bankAccountNumber: settingsObj?.bankAccountNumber,
    bankIfsc: settingsObj?.bankIfsc,
    bankBranch: settingsObj?.bankBranch,
    bankUpiId: settingsObj?.bankUpiId
  }), [storeName, branchName, settingsObj]);

  const allBrandNames = useMemo(() => Array.from(new Set([
    'MG India', 'Bosch', 'Mahindra', 'Tractor Implements', 'Bajaj',
    ...customBrandsArr,
    ...Object.values(productsObj).map(p => p.brand).filter(Boolean)
  ])).sort(), [customBrandsArr, productsObj]);

  const navigationItems = [
    {
      id: 'spares',
      label: 'Parts & Spares',
      icon: Boxes,
      badge: productsCount > 0 ? productsCount.toLocaleString('en-IN') : null,
      desc: 'Regular List & Master'
    },
    {
      id: 'billing',
      label: 'Estimate & Billing',
      icon: Receipt,
      badge: null,
      desc: 'Estimates & Tax Bills'
    },
    {
      id: 'quotes',
      label: 'Quotation',
      icon: FileText,
      badge: quoteItems.length > 0 ? quoteItems.length : null,
      desc: 'Formal Quotes & Validity'
    },
    {
      id: 'battery',
      label: 'Battery & Warranty',
      icon: BatteryCharging,
      badge: null,
      desc: 'Serial Tracker & Claims'
    },
    {
      id: 'workshop',
      label: 'Workshop & Job Cards',
      icon: Wrench,
      badge: null,
      desc: 'Mechanic Work Orders'
    }
  ];

  const toggleAccordion = (groupId) => {
    setOpenGroups(prev => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const allGroupsOpen = openGroups.billing && openGroups.pricebook && openGroups.battery && openGroups.workshop;
  const toggleAllAccordions = () => {
    const next = !allGroupsOpen;
    setOpenGroups({ billing: next, pricebook: next, battery: next, workshop: next });
  };

  const openRegularCatalog = () => {
    activateModule('spares');
    setActiveTab('catalog');
    setCatalogViewRequest({ mode: 'REGULAR', nonce: Date.now() });
  };

  const openMasterCatalog = () => {
    activateModule('spares');
    setActiveTab('catalog');
    setCatalogViewRequest({ mode: 'ALL', nonce: Date.now() });
  };

  const accordionGroups = [
    {
      id: 'billing',
      label: 'Billing & Quotes',
      icon: Receipt,
      iconTone: 'bg-blue-50 text-blue-700',
      badge: quoteItems.length > 0 ? quoteItems.length : null,
      defaultAction: () => activateModule('billing'),
      items: [
        {
          label: 'Estimate & Billing',
          keyHint: 'F1',
          active: stationModule === 'billing',
          onClick: () => activateModule('billing')
        },
        {
          label: 'Quotations',
          keyHint: 'F6',
          active: stationModule === 'quotes',
          onClick: () => activateModule('quotes')
        },
        ...(isOwner ? [{
          label: 'Daily Sales & Review',
          active: stationModule === 'sales',
          onClick: () => activateModule('sales')
        }] : [])
      ]
    },
    {
      id: 'pricebook',
      label: 'Price Book & Lists',
      icon: Boxes,
      iconTone: 'bg-emerald-50 text-emerald-700',
      badge: productsCount > 0 ? productsCount.toLocaleString('en-IN') : null,
      defaultAction: openRegularCatalog,
      items: [
        {
          label: 'Regular Store',
          keyHint: 'F4',
          active: stationModule === 'spares' && activeTab === 'catalog' && catalogViewRequest?.mode !== 'ALL',
          onClick: openRegularCatalog
        },
        ...(isOwner ? [
          {
            label: 'Master Catalog (MSP)',
            active: stationModule === 'spares' && activeTab === 'catalog' && catalogViewRequest?.mode === 'ALL',
            onClick: openMasterCatalog
          },
          {
            label: 'Upload Supplier List',
            active: false,
            onClick: () => setShowUploadModal(true)
          },
          {
            label: 'Uploaded Lists & Backups',
            active: stationModule === 'spares' && activeTab === 'history',
            onClick: () => { activateModule('spares'); setActiveTab('history'); }
          }
        ] : [])
      ]
    },
    {
      id: 'battery',
      label: 'Battery & Claims',
      icon: BatteryCharging,
      iconTone: 'bg-amber-50 text-amber-700',
      badge: null,
      defaultAction: () => activateModule('battery'),
      items: [
        {
          label: 'Chalan Register',
          keyHint: 'F7',
          active: stationModule === 'battery' && batterySubView === 'register',
          onClick: () => { activateModule('battery'); setBatterySubView('register'); }
        },
        {
          label: 'Pro-Rata Calculator',
          active: stationModule === 'battery' && batterySubView === 'calculator',
          onClick: () => { activateModule('battery'); setBatterySubView('calculator'); }
        },
        {
          label: 'Exide Claim Sheet',
          active: stationModule === 'battery' && batterySubView === 'claims',
          onClick: () => { activateModule('battery'); setBatterySubView('claims'); }
        }
      ]
    },
    {
      id: 'workshop',
      label: 'Workshop & Tools',
      icon: Wrench,
      iconTone: 'bg-stone-100 text-stone-700',
      badge: null,
      defaultAction: () => activateModule('workshop'),
      items: [
        {
          label: 'Workshop Job Cards',
          keyHint: 'F8',
          active: stationModule === 'workshop',
          onClick: () => activateModule('workshop')
        },
        {
          label: 'Quick Calculator',
          active: false,
          onClick: () => setShowQuickCalcModal(true)
        },
        ...(isOwner ? [{
          label: 'Settings & AI Aliases',
          active: showSettingsDrawer,
          onClick: () => {
            setSettingsFocus({ tab: 'general', section: 'store', ts: Date.now() });
            setShowSettingsDrawer(true);
          }
        }] : [])
      ]
    }
  ];

  const currentModuleTitle = stationModule === 'sales'
    ? 'Daily Sales & Review'
    : (navigationItems.find(i => i.id === stationModule)?.label || 'Parts & Spares');

  return (
    <div className="h-dvh overflow-hidden flex flex-row gap-3 p-3 print:h-auto print:overflow-visible print:block print:p-0 print:min-h-0 print:bg-white font-sans selection:bg-zinc-900 selection:text-white text-zinc-900">
      
      {/* SCROLL-SAFE, ZERO-GLITCH COLLAPSIBLE ACCORDION SIDEBAR */}
      <aside
        aria-label="Primary navigation"
        className={`${
          sidebarCollapsed ? 'w-[68px] px-2 items-center' : 'w-[260px] px-3'
        } shrink-0 bg-white border border-zinc-200 rounded-2xl shadow-sm h-[calc(100dvh-24px)] sticky top-3 z-40 select-none flex flex-col py-3 overflow-hidden print:hidden`}
      >
        {/* Brand Header + Collapse Toggle */}
        <div className={`shrink-0 pb-3 border-b border-zinc-900/10 flex items-center ${sidebarCollapsed ? 'flex-col gap-2' : 'justify-between gap-2'}`}>
          <button
            type="button"
            onClick={() => { setStationModule('spares'); setActiveTab('catalog'); }}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
            title={storeName}
          >
            <BrandLogo size={34} />
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <h1 className="text-sm font-black tracking-tight text-zinc-900 leading-none uppercase truncate">
                  {storeName}
                </h1>
                <span className="mt-1 flex items-center gap-1 text-[11.5px] text-zinc-500 truncate max-w-[140px]">
                  <Building2 className="w-3 h-3 text-zinc-400 shrink-0" />
                  <span className="font-medium truncate">{branchName}</span>
                </span>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSidebarCollapsed(c => !c)}
            className="w-7 h-7 rounded-lg border border-zinc-300/80 bg-white hover:bg-zinc-50 text-zinc-700 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            title={sidebarCollapsed ? 'Expand Sidebar (Ctrl+B)' : 'Collapse Sidebar (Ctrl+B)'}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!sidebarCollapsed}
          >
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" aria-hidden="true" /> : <ChevronLeft className="w-4 h-4" aria-hidden="true" />}
          </button>
        </div>

        {/* Role & Branch Controls */}
        {!sidebarCollapsed && (
          <div className="shrink-0 mt-2.5 px-2.5 py-2 bg-white/70 border border-zinc-900/8 rounded-xl flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${isOwner ? 'bg-emerald-600' : 'bg-blue-600'}`} />
              <span className="font-bold text-zinc-800">{isOwner ? 'Owner Mode' : 'Staff Mode'}</span>
            </div>
            <div className="flex items-center gap-2">
              {isOwner && (
                <button
                  type="button"
                  onClick={() => setShowBranchModal(true)}
                  className="font-semibold text-zinc-500 hover:text-zinc-900 cursor-pointer"
                >
                  Branch
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowLoginModal(true)}
                className="font-bold text-blue-700 hover:underline cursor-pointer"
              >
                Switch
              </button>
            </div>
          </div>
        )}

        {/* Pinned Quick Action: Global Scan Paper Slip (Bill / Estimate / Chalan) */}
        <div className="shrink-0 mt-2.5">
          <button
            type="button"
            onClick={() => setShowGlobalPhotoScanner(true)}
            title="Scan Paper Slip → Bill, Estimate, or Battery Chalan"
            aria-label="Scan Paper Slip"
            className="w-full px-2.5 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
          >
            <Camera className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            {!sidebarCollapsed && <span>Scan Paper Slip</span>}
          </button>
        </div>

        {/* Single Scroll Container for Accordion Groups (zero double scrollbars, zero clipping!) */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden py-2.5 space-y-2 pr-0.5">
          {accordionGroups.map(group => {
            const Icon = group.icon;
            const isOpen = !sidebarCollapsed && Boolean(openGroups[group.id]);
            const hasActive = group.items.some(i => i.active);
            return (
              <div
                key={group.id}
                className={`shrink-0 rounded-xl border transition-colors ${
                  isOpen
                    ? 'bg-zinc-50/70 border-zinc-200'
                    : hasActive
                    ? 'bg-emerald-50/50 border-emerald-300'
                    : 'bg-transparent border-transparent hover:border-zinc-200/80'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (sidebarCollapsed) group.defaultAction();
                    else toggleAccordion(group.id);
                  }}
                  title={group.label}
                  aria-expanded={!sidebarCollapsed ? isOpen : undefined}
                  aria-controls={`nav-group-${group.id}`}
                  className={`w-full flex items-center ${
                    sidebarCollapsed ? 'justify-center py-2.5' : 'justify-between px-2.5 py-2.5'
                  } text-left cursor-pointer hover:bg-zinc-100/80 rounded-xl whitespace-nowrap`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${group.iconTone}`}>
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </span>
                    {!sidebarCollapsed && (
                      <span className="text-[13.5px] font-bold text-zinc-900 truncate whitespace-nowrap">
                        {group.label}
                      </span>
                    )}
                  </div>
                  {!sidebarCollapsed && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {group.badge !== null && (
                        <span className="font-mono text-[11px] px-1.5 py-0.5 rounded-full bg-zinc-200/80 text-zinc-700 font-bold">
                          {group.badge}
                        </span>
                      )}
                      <ChevronRight
                        aria-hidden="true"
                        className={`w-3.5 h-3.5 text-zinc-500 transition-transform duration-150 ${isOpen ? 'rotate-90 text-zinc-900' : ''}`}
                      />
                    </div>
                  )}
                </button>

                {isOpen && (
                  <div id={`nav-group-${group.id}`} className="px-2 pb-2 space-y-0.5">
                    {group.items.map(sub => (
                      <button
                        key={sub.label}
                        type="button"
                        onClick={sub.onClick}
                        aria-current={sub.active ? 'page' : undefined}
                        className={`w-full px-2.5 py-2 rounded-lg text-[13px] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                          sub.active
                            ? 'bg-emerald-700 text-white font-bold shadow-xs'
                            : 'text-zinc-700 hover:bg-zinc-200/60 hover:text-zinc-950 font-medium'
                        }`}
                      >
                        <span className="truncate">{sub.label}</span>
                        {sub.keyHint && (
                          <span className={`font-mono text-[11px] shrink-0 ${sub.active ? 'text-yellow-200' : 'text-zinc-500'}`}>
                            {sub.keyHint}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Minimal Sidebar Footer (no duplicate links!) */}
        <div className="shrink-0 pt-2.5 border-t border-zinc-900/10">
          {!sidebarCollapsed ? (
            <div className="flex items-center justify-between px-1 text-[11px] text-zinc-500">
              <span className="font-mono">v1.4.1</span>
              <button
                type="button"
                onClick={toggleAllAccordions}
                className="font-bold text-blue-700 hover:underline cursor-pointer"
              >
                {allGroupsOpen ? 'Collapse All' : 'Expand All'}
              </button>
            </div>
          ) : (
            <div className="text-center text-[11px] font-mono text-zinc-400">v1.4</div>
          )}
        </div>
      </aside>

      {/* MAIN FLUID CONTENT AREA */}
      <div className={`flex-1 flex flex-col min-w-0 h-[calc(100dvh-24px)] gap-3 print:h-auto print:overflow-visible print:block print:min-h-0 ${printModalData.isOpen ? 'print:hidden' : ''}`}>
        
        {/* Fixed Top Header Bar (scroll container lives below in <main> so nothing ever bleeds behind it) */}
        <header className="shrink-0 bg-white border border-zinc-200 rounded-2xl z-30 px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3 shadow-sm print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarCollapsed(c => !c)}
              className="p-1.5 rounded-lg border border-zinc-300/70 bg-white hover:bg-zinc-50 text-zinc-700 cursor-pointer shrink-0 transition-colors"
              title="Toggle Sidebar (Ctrl+B)"
              aria-label="Toggle sidebar navigation"
              aria-expanded={!sidebarCollapsed}
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="text-[15px] font-extrabold text-zinc-900 truncate">
              {currentModuleTitle}
            </span>
          </div>

          <button
            type="button"
            onClick={handleFocusSearch}
            className="hidden md:flex items-center justify-between gap-4 w-72 px-3 py-1.5 bg-white hover:border-blue-600 border border-zinc-300/80 rounded-xl text-xs text-zinc-600 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
              <span>Search part, old SKU, price...</span>
            </span>
            <kbd className="font-mono text-[11px] px-1.5 bg-zinc-100 border border-zinc-200 rounded text-zinc-600">Ctrl+K</kbd>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            {isOwner && todaySalesSummary && (
              <button
                type="button"
                onClick={() => activateModule('sales')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                  stationModule === 'sales'
                    ? 'bg-zinc-900 text-white border-zinc-900 shadow-xs'
                    : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-950 border-emerald-200'
                }`}
                title="Open Daily Sales, Yesterday / Date Range & Cash Review"
              >
                <IndianRupee className={`w-3.5 h-3.5 ${stationModule === 'sales' ? 'text-emerald-300' : 'text-emerald-700'}`} aria-hidden="true" />
                <span className="hidden sm:inline font-semibold opacity-80">Today:</span>
                <span className="font-mono font-black">₹{formatExactCurrency(todaySalesSummary.totalSale)}</span>
                {todaySalesSummary.unverifiedCount > 0 && (
                  <span
                    className={`w-2 h-2 rounded-full ${stationModule === 'sales' ? 'bg-amber-400' : 'bg-amber-500'}`}
                    title={`${todaySalesSummary.unverifiedCount} payment(s) pending owner review`}
                  />
                )}
              </button>
            )}

            <span className="hidden lg:inline text-xs font-mono text-zinc-600 bg-white/70 border border-zinc-200 px-2.5 py-1 rounded-lg">
              {branchName}
            </span>

            <button
              type="button"
              onClick={() => {
                setShowTabletModal(true);
                getNetworkInfoApi().then(setTabletNetInfo).catch(() => setTabletNetInfo({ urls: [], localUrl: 'http://localhost:4321/tab' }));
              }}
              className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Open Counter Tablet / Mobile App URL"
            >
              <Tablet className="w-4 h-4 text-emerald-700" aria-hidden="true" />
              <span>Tablet App</span>
            </button>

            {/* Settings Gear Button (Owner Only) */}
            {isOwner && (
              <button
                type="button"
                onClick={() => {
                  setSettingsFocus({ tab: 'general', section: 'store', ts: Date.now() });
                  setShowSettingsDrawer(true);
                }}
                className="px-3 py-1.5 bg-white/85 hover:bg-white text-zinc-900 border border-zinc-300/80 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                title="Manage Brands, Tax Slabs, Presets, Cleanup & PINs"
              >
                <Settings className="w-4 h-4 text-zinc-700" />
                <span>Settings</span>
              </button>
            )}
          </div>
        </header>

        <main className={`flex-1 w-full px-0.5 print:overflow-visible print:p-0 min-w-0 ${
          !loading && !error && (
            (stationModule === 'spares' && activeTab === 'catalog') ||
            stationModule === 'billing' ||
            stationModule === 'sales' ||
            stationModule === 'quotes' ||
            stationModule === 'workshop' ||
            stationModule === 'battery'
          )
            ? 'overflow-hidden flex flex-col pb-1'
            : 'overflow-y-auto pb-6'
        }`}>
          {remoteUpdate?.updateAvailable && !dismissedUpdateBanner && (
            <div className="mb-4 bg-gradient-to-r from-blue-600 to-indigo-700 text-white rounded-2xl px-5 py-3 shadow-md flex flex-col gap-2 print:hidden animate-pop">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-xs">
                  <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                    <Download className="w-4 h-4 text-white" />
                  </div>
                  <div>
                    <div className="font-black text-sm">
                      New Update Ready: v{remoteUpdate.latestVersion}
                      <span className="ml-2 text-[11px] font-mono font-normal opacity-80">
                        (Installed: v{remoteUpdate.currentVersion})
                      </span>
                    </div>
                    <div className="text-[11px] text-blue-100">
                      Automatically creates a safety backup first — your shop bills, chalans &amp; settings remain 100% safe.
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  {remoteUpdate.releaseNotes && (
                    <button
                      type="button"
                      onClick={() => setShowUpdateNotes(n => !n)}
                      className="px-3 py-1.5 bg-white/15 hover:bg-white/25 rounded-xl font-bold cursor-pointer"
                    >
                      {showUpdateNotes ? 'Hide Notes' : 'What’s New'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={Boolean(updateDlProgress?.inProgress)}
                    onClick={() => handleApplyRemoteUpdate(remoteUpdate)}
                    className="px-4 py-1.5 bg-white text-blue-900 hover:bg-blue-50 font-black rounded-xl cursor-pointer disabled:opacity-70"
                  >
                    {updateDlProgress?.status === 'BACKING_UP'
                      ? 'Backing Up Data...'
                      : updateDlProgress?.status === 'DOWNLOADING'
                      ? `Downloading ${updateDlProgress.percent || 0}%...`
                      : updateDlProgress?.status === 'READY'
                      ? 'Launching Installer...'
                      : 'Backup & Update Now'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDismissedUpdateBanner(true)}
                    className="p-1.5 text-white/70 hover:text-white cursor-pointer"
                    title="Remind me next time"
                    aria-label="Dismiss update notification"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
              {showUpdateNotes && remoteUpdate.releaseNotes && (
                <pre className="text-[11px] bg-black/20 rounded-xl p-3 whitespace-pre-wrap font-sans text-blue-50 max-h-40 overflow-y-auto">
                  {remoteUpdate.releaseNotes}
                </pre>
              )}
            </div>
          )}

          {loading && (
            <div role="status" aria-live="polite" className="min-h-[60vh] flex flex-col items-center justify-center px-4">
              <div className="bg-zinc-950 text-white rounded-3xl border border-zinc-800 shadow-2xl px-10 py-9 flex flex-col items-center gap-4 max-w-sm w-full relative overflow-hidden">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-56 h-32 rounded-full bg-emerald-500/20 blur-2xl"
                />
                <BrandLogo size={64} className="relative" />
                <div className="text-center relative">
                  <div className="text-lg font-extrabold tracking-widest text-white">SHRISAIMOTOR</div>
                  <div className="text-[11px] font-bold tracking-[0.22em] uppercase text-emerald-400 mt-0.5">
                    AutoStation OS
                  </div>
                </div>
                <div className="w-48 h-1 rounded-full bg-zinc-800 overflow-hidden relative mt-1">
                  <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-emerald-600 via-emerald-400 to-emerald-200 animate-[ssm-slide_1.3s_ease-in-out_infinite]" />
                </div>
                <p className="text-xs text-zinc-400 font-medium relative">Loading Store Catalog…</p>
              </div>
            </div>
          )}

          {error && (
            <div role="alert" className="max-w-xl mx-auto my-12 bg-white border border-red-200 rounded-2xl p-6 text-zinc-900 space-y-3 text-center shadow-xs">
              <AlertCircle className="w-8 h-8 text-red-600 mx-auto" aria-hidden="true" />
              <h3 className="text-base font-bold text-red-900">Could Not Connect to Database</h3>
              <p className="text-xs text-zinc-600 text-pretty">{error}</p>
              <button type="button" onClick={() => loadData(true)} className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white font-medium rounded-xl text-xs cursor-pointer">
                Retry Connection
              </button>
            </div>
          )}

          {!loading && !error && (
            <>
              {/* MODULE 1: Spare Parts & Catalog (Clean 2-tab layout) */}
              <div className={stationModule === 'spares'
                ? (activeTab === 'catalog' ? 'flex-1 flex flex-col gap-3 min-h-0' : 'block space-y-4')
                : 'hidden print:hidden'}>
                
                {isOwner && (
                  <div className="shrink-0 flex items-center justify-between">
                    <div className="bg-white border border-zinc-200 p-1 rounded-xl inline-flex items-center gap-1 shadow-2xs">
                      <button
                        onClick={() => setActiveTab('catalog')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                          activeTab === 'catalog'
                            ? 'bg-zinc-900 text-white shadow-xs'
                            : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        <Boxes className="w-3.5 h-3.5" />
                        <span>Catalog</span>
                      </button>

                      <button
                        onClick={() => setActiveTab('history')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                          activeTab === 'history'
                            ? 'bg-zinc-900 text-white shadow-xs'
                            : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        <History className="w-3.5 h-3.5" />
                        <span>Uploaded Lists & Backups</span>
                      </button>
                    </div>
                  </div>
                )}

                {activeTab === 'catalog' && (
                  <MemoPriceCatalog
                    products={productsObj}
                    customBrands={customBrandsArr}
                    settings={settingsObj}
                    role={userRole}
                    onEditItem={handleOpenEditItem}
                    onAddToQuote={handleAddToQuote}
                    onBulkEdit={handleOpenBulkEdit}
                    onToggleRegularlySold={handleToggleRegularlySold}
                    onBulkSetRegularlySold={handleBulkSetRegularlySold}
                    onOpenPrintModal={handleOpenPrintModal}
                    searchInputRef={searchInputRef}
                    onRefreshData={loadData}
                    requestedViewMode={catalogViewRequest}
                  />
                )}

                {isOwner && activeTab === 'history' && (
                  <MemoPriceHistory
                    history={historyArr}
                    products={productsObj}
                    onRestoreSuccess={loadData}
                  />
                )}
              </div>

              {/* MODULE 2: Quotation (Separate from Estimate & Billing) */}
              {visitedModules.quotes && (
                <div className={stationModule === 'quotes' ? 'flex-1 flex flex-col min-h-0 print:block' : 'hidden print:hidden'}>
                  <MemoQuoteSlip
                    quoteItems={quoteItems}
                    onUpdateQty={handleUpdateQuoteQty}
                    onEditItem={handleEditQuoteItem}
                    onRemoveItem={handleRemoveQuoteItem}
                    onClearAll={handleClearQuote}
                    onLoadQuoteItems={handleLoadQuoteItems}
                    allProducts={productsObj}
                    settings={settingsObj}
                    onRefreshData={loadData}
                    branchDetails={branchDetails}
                    quickCreateNonce={quickCreateNonces.quotes}
                    onDraftStatusChange={handleQuoteDraftStatus}
                    draftActionReq={draftActionReqs.quotes}
                    onMinimizeNavigate={handleMinimizeToSpares}
                  />
                </div>
              )}

              {/* MODULE 3: Merged Estimate & Billing */}
              {visitedModules.billing && (
                <div className={stationModule === 'billing' ? 'flex-1 flex flex-col min-h-0 print:block' : 'hidden print:hidden'}>
                  <MemoBillingManager
                    allProducts={productsObj}
                    branchDetails={branchDetails}
                    settings={settingsObj}
                    isOwner={isOwner}
                    onCatalogUpdated={loadData}
                    incomingConvertedBill={incomingConvertedBill}
                    onClearIncomingBill={handleClearIncomingBill}
                    onCloseIncomingBillPreview={handleBillPreviewClosed}
                    incomingPhotoBill={incomingPhotoBill}
                    onClearIncomingPhotoBill={handleClearIncomingPhotoBill}
                    quickCreateNonce={quickCreateNonces.billing}
                    onDraftStatusChange={handleBillDraftStatus}
                    draftActionReq={draftActionReqs.billing}
                    onMinimizeNavigate={handleMinimizeToSpares}
                  />
                </div>
              )}

              {/* MODULE 4: Battery & Warranty */}
              {visitedModules.battery && (
                <div className={stationModule === 'battery' ? 'flex-1 flex flex-col min-h-0 print:block' : 'hidden print:hidden'}>
                  <MemoBatteryTracker
                    branchDetails={branchDetails}
                    allProducts={productsObj}
                    settings={settingsObj}
                    onRefreshData={loadData}
                    activeSubView={batterySubView}
                    onSubViewChange={setBatterySubView}
                    onConvertedToBill={handleConvertedToBill}
                    incomingPhotoChalan={incomingPhotoChalan}
                    onClearIncomingPhotoChalan={handleClearIncomingPhotoChalan}
                    quickCreateNonce={quickCreateNonces.battery}
                    onDraftStatusChange={handleBatteryDraftStatus}
                    draftActionReq={draftActionReqs.battery}
                    onMinimizeNavigate={handleMinimizeToSpares}
                  />
                </div>
              )}

              {/* MODULE 5: Workshop */}
              {visitedModules.workshop && (
                <div className={stationModule === 'workshop' ? 'flex-1 flex flex-col min-h-0 print:block' : 'hidden print:hidden'}>
                  <MemoWorkshopManager
                    allProducts={productsObj}
                    branchDetails={branchDetails}
                    settings={settingsObj}
                    onSettingsUpdated={loadData}
                    quickCreateNonce={quickCreateNonces.workshop}
                  />
                </div>
              )}

              {/* MODULE 6: Owner Daily Sales & Cash Review */}
              {isOwner && visitedModules.sales && (
                <div className={stationModule === 'sales' ? 'flex-1 flex flex-col min-h-0 print:block' : 'hidden print:hidden'}>
                  <MemoDailySalesView
                    invoices={invoicesArr}
                    batterySales={batterySalesArr}
                    quotations={quotationsArr}
                    cashEntries={dailyCashEntriesArr}
                    includeTypes={salesIncludeTypes}
                    onChangeIncludeTypes={handleChangeSalesIncludeTypes}
                    onRefreshData={loadData}
                    onOpenInvoice={handleOpenInvoiceFromSales}
                    onOpenBatteryTracker={() => { activateModule('battery'); setBatterySubView('register'); }}
                    onOpenQuotations={() => activateModule('quotes')}
                  />
                </div>
              )}
            </>
          )}
        </main>
      </div>

      <div className="print:hidden">
      {/* Right-Side Settings Drawer */}
      {isOwner && (
        <SettingsDrawer
          isOpen={showSettingsDrawer}
          onClose={() => setShowSettingsDrawer(false)}
          settings={data?.settings}
          products={data?.products || {}}
          history={data?.history || []}
          customBrands={data?.customBrands || []}
          onUpdated={loadData}
          initialFocus={settingsFocus}
        />
      )}

      <LoginModal
        isOpen={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        currentRole={userRole}
        onLoginSuccess={handleRoleChange}
        hasWorkerPin={Boolean(data?.settings?.hasWorkerPin)}
      />

      {isOwner && (
        <BranchModal
          isOpen={showBranchModal}
          onClose={() => setShowBranchModal(false)}
          currentSettings={data?.settings}
          onSaved={loadData}
        />
      )}

      <QuickCalcModal
        isOpen={showQuickCalcModal}
        onClose={() => setShowQuickCalcModal(false)}
        defaultProfitPercent={data?.settings?.defaultProfitPercent || 15}
        onAddToQuote={handleAddToQuote}
      />

      <PhotoToBillModal
        isOpen={showGlobalPhotoScanner}
        onClose={() => setShowGlobalPhotoScanner(false)}
        onLoadIntoBill={handleGlobalPhotoToBill}
        onLoadIntoChalan={handleGlobalPhotoToChalan}
        allProducts={productsObj}
      />

      {showTabletModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Open Tablet Counter App"
          onClick={() => setShowTabletModal(false)}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-zinc-950/60 p-4 print:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-zinc-200 w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-4 bg-zinc-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Tablet className="w-5 h-5 text-emerald-400" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-black">Tablet / Mobile Counter App</h3>
                  <p className="text-[11px] text-zinc-300">Same live database • Touch-first • No app store</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTabletModal(false)}
                aria-label="Close tablet instructions"
                className="p-1.5 text-zinc-300 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-zinc-700">
              <p className="text-pretty">
                Connect your tablet or phone to the <strong>same Wi-Fi</strong> as this shop PC, then open this link in Chrome / Safari:
              </p>

              <div className="space-y-2">
                {(tabletNetInfo?.urls?.length > 0 ? tabletNetInfo.urls : ['http://localhost:4321/tab']).map(u => (
                  <div key={u} className="flex items-center gap-2 bg-zinc-50 border border-zinc-200 rounded-xl p-2.5">
                    <code className="flex-1 font-mono font-bold text-xs text-zinc-900 truncate">{u}</code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(u);
                        setCopiedTabUrl(u);
                        setTimeout(() => setCopiedTabUrl(''), 1600);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-zinc-900 text-white font-bold text-[11px] cursor-pointer shrink-0"
                    >
                      {copiedTabUrl === u ? 'Copied!' : 'Copy'}
                    </button>
                  </div>
                ))}
              </div>

              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-emerald-950 space-y-1">
                <div className="font-bold">Install as a Fullscreen App on Tablet:</div>
                <div>• <strong>Android Chrome:</strong> Menu (⋮) → <strong>Add to Home screen</strong></div>
                <div>• <strong>iPad Safari:</strong> Share button → <strong>Add to Home Screen</strong></div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <a
                  href="/tab"
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
                >
                  Preview /tab on This PC
                </a>
                <button
                  type="button"
                  onClick={() => setShowTabletModal(false)}
                  className="px-4 py-2 rounded-xl border border-zinc-300 font-bold text-zinc-700 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      </div>

      <PrintRateListModal
        isOpen={printModalData.isOpen}
        onClose={() => setPrintModalData({ isOpen: false, title: '', items: [] })}
        title={printModalData.title}
        items={printModalData.items}
        role={userRole}
        branchDetails={branchDetails}
      />

      <div className="print:hidden">
      {isOwner && showUploadModal && (
        <UploadModal
          currentSettings={data?.settings}
          existingBrands={allBrandNames}
          onClose={() => setShowUploadModal(false)}
          onImportSuccess={() => {
            loadData();
            setShowUploadModal(false);
          }}
        />
      )}

      {isOwner && editingItem && (
        <ItemPriceModal
          item={editingItem}
          globalSettings={data?.settings}
          existingBrands={allBrandNames}
          onClose={() => setEditingItem(null)}
          onSave={handleSaveItemOverride}
        />
      )}

      {isOwner && bulkEditCodes && (
        <BulkPriceModal
          partCodes={bulkEditCodes}
          globalSettings={data?.settings}
          existingBrands={allBrandNames}
          onClose={() => setBulkEditCodes(null)}
          onSuccess={loadData}
        />
      )}
      </div>

      {/* Minimized / Dirty Background Draft Chips (sits cleanly beside the bottom F-key dock — zero overlap with Totals bar!) */}
      {(() => {
        const activeChips = Object.entries(minimizedDrafts).filter(
          ([mod, info]) => info && info.open && (info.minimized || (stationModule !== mod && info.dirty))
        );
        if (activeChips.length === 0) return null;
        const meta = {
          billing: { dot: 'bg-emerald-400', ring: 'border-emerald-500/40', Icon: Receipt },
          battery: { dot: 'bg-teal-400', ring: 'border-teal-500/40', Icon: BatteryCharging },
          quotes: { dot: 'bg-blue-400', ring: 'border-blue-500/40', Icon: FileText }
        };
        return (
          <div
            aria-label="Minimized drafts"
            className="fixed right-3 bottom-2.5 z-[56] flex items-center gap-1.5 max-w-[38vw] overflow-x-auto print:hidden"
          >
            {activeChips.map(([mod, info]) => {
              const m = meta[mod] || meta.billing;
              const Icon = m.Icon;
              return (
                <div
                  key={mod}
                  className={`inline-flex items-center bg-zinc-900/95 text-white border ${m.ring} rounded-xl shadow-lg overflow-hidden text-[11px] shrink-0`}
                >
                  <button
                    type="button"
                    onClick={() => handleRestoreDraft(mod)}
                    className="px-2.5 py-1.5 flex items-center gap-1.5 hover:bg-white/10 cursor-pointer transition-colors"
                    title="Click to resume this saved-in-memory draft"
                  >
                    <span className={`w-2 h-2 rounded-full ${info.dirty ? 'bg-amber-400' : m.dot} shrink-0`} />
                    <Icon className="w-3.5 h-3.5 text-zinc-200 shrink-0" />
                    <span className="font-bold whitespace-nowrap max-w-[160px] truncate">{info.label}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCloseDraftChip(mod)}
                    aria-label={`Close ${info.label}`}
                    title="Close draft"
                    className="px-1.5 py-1.5 border-l border-white/10 text-zinc-400 hover:text-white hover:bg-red-600/80 cursor-pointer transition-colors"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        );
      })()}

      {/* Floating F-Key Shortcut Dock (visible above full-screen billing, below confirm popups) */}
      <nav aria-label="Quick module shortcuts" className="fixed left-1/2 bottom-2.5 -translate-x-1/2 z-[55] bg-zinc-900/95 border border-white/15 rounded-xl px-2.5 py-1.5 flex items-center gap-1.5 shadow-xl print:hidden">
        {[
          ['F1', 'Bill', 'billing'],
          ['F4', 'Price Book', 'spares'],
          ['F6', 'Quotes', 'quotes'],
          ['F7', 'Battery', 'battery'],
          ['F8', 'Workshop', 'workshop']
        ].map(([k, lbl, mod]) => (
          <button
            key={k}
            type="button"
            onClick={() => handleQuickAccess(mod)}
            aria-current={stationModule === mod ? 'page' : undefined}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors border ${
              stationModule === mod
                ? 'bg-emerald-700 border-emerald-500 text-white'
                : 'bg-white/10 hover:bg-white/20 border-white/10 text-zinc-100'
            }`}
          >
            <kbd className="font-mono text-[11px] font-bold text-yellow-300">{k}</kbd>
            <span>{lbl}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => setSidebarCollapsed(c => !c)}
          aria-label="Toggle sidebar"
          className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 border border-white/10 text-zinc-100 cursor-pointer transition-colors"
          title="Collapse / Expand Sidebar"
        >
          <kbd className="font-mono text-[11px] font-bold text-yellow-300">Ctrl+B</kbd>
        </button>
      </nav>

    </div>
  );
}
