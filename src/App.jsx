import React, { useState, useEffect, useRef } from 'react';
import { 
  Boxes, FileText, History, UploadCloud, RefreshCw, AlertCircle,
  Building2, Calculator, Receipt, BatteryCharging, Wrench, Settings, Download, X
} from 'lucide-react';

import { 
  fetchCatalogData, 
  updateItemOverride, 
  updateItemDetailsApi,
  toggleRegularlySoldApi, 
  bulkSetRegularlySoldApi,
  checkRemoteUpdateApi,
  getUpdateDownloadStatusApi,
  startRemoteUpdateDownloadApi
} from './api';

import PriceCatalog from './components/PriceCatalog';
import PriceHistory from './components/PriceHistory';
import QuoteSlip from './components/QuoteSlip';
import ItemPriceModal from './components/ItemPriceModal';
import BulkPriceModal from './components/BulkPriceModal';
import UploadModal from './components/UploadModal';
import LoginModal from './components/LoginModal';
import RegularlySoldModal from './components/RegularlySoldModal';
import PrintRateListModal from './components/PrintRateListModal';
import SupersessionModal from './components/SupersessionModal';
import PriceListComparisonModal from './components/PriceListComparisonModal';
import BrandLogo from './components/BrandLogo';
import BranchModal from './components/BranchModal';
import QuickCalcModal from './components/QuickCalcModal';
import BillingManager from './components/BillingManager';
import BatteryTracker from './components/BatteryTracker';
import WorkshopManager from './components/WorkshopManager';
import SettingsDrawer from './components/SettingsDrawer';

export default function App() {
  // Station Hub Modules: 'spares', 'quotes', 'billing', 'battery', 'workshop'
  const [stationModule, setStationModule] = useState('spares');
  const [batterySubView, setBatterySubView] = useState('register'); // 'register' | 'calculator' | 'claims'

  // Clean Spares sub-tabs: 'catalog', 'history' (Settings moved to right gear!)
  const [activeTab, setActiveTab] = useState('catalog');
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
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showComparisonModal, setShowComparisonModal] = useState(false);
  const [showSupersessionModal, setShowSupersessionModal] = useState(false);
  const [showBranchModal, setShowBranchModal] = useState(false);
  const [showQuickCalcModal, setShowQuickCalcModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [bulkEditCodes, setBulkEditCodes] = useState(null);
  const [showRegularlySoldModal, setShowRegularlySoldModal] = useState(false);
  const [printModalData, setPrintModalData] = useState({ isOpen: false, title: '', items: [] });

  // Quotation slip items
  const [quoteItems, setQuoteItems] = useState([]);

  // Remote GitHub Update Notification State
  const [remoteUpdate, setRemoteUpdate] = useState(null);
  const [dismissedUpdateBanner, setDismissedUpdateBanner] = useState(false);
  const [showUpdateNotes, setShowUpdateNotes] = useState(false);
  const [updateDlProgress, setUpdateDlProgress] = useState(null);

  const searchInputRef = useRef(null);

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

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCatalogData();
      if (res && res.success) {
        setData(res.data);
      } else {
        throw new Error('Failed to load catalog data');
      }
    } catch (err) {
      console.error(err);
      setError(err.message || 'Cannot connect to backend server.');
    } finally {
      setLoading(false);
    }
  };

  const handleRoleChange = (newRole) => {
    setUserRole(newRole);
    localStorage.setItem('shrisaimotor_userRole', newRole);
    if (newRole === 'WORKER' && activeTab === 'history') {
      setActiveTab('catalog');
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

  const handleToggleRegularlySold = async (partCode, isRegularlySold) => {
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
  };

  const handleBulkSetRegularlySold = async (partCodes, isRegularlySold) => {
    try {
      await bulkSetRegularlySoldApi(partCodes, isRegularlySold);
      await loadData();
    } catch (err) {
      alert('Error updating products: ' + err.message);
    }
  };

  const handleOpenPrintModal = (title, items) => {
    setPrintModalData({
      isOpen: true,
      title: title || 'Spare Parts Selling Rate List',
      items: items || []
    });
  };

  const handleAddToQuote = (item) => {
    setQuoteItems(prev => {
      const existing = prev.find(p => p.partCode === item.partCode);
      if (existing) {
        return prev.map(p => p.partCode === item.partCode ? { ...p, qty: p.qty + 1 } : p);
      }
      return [...prev, { ...item, qty: 1 }];
    });
  };

  const handleUpdateQuoteQty = (item, qty) => {
    setQuoteItems(prev => {
      const existing = prev.find(p => p.partCode === item.partCode);
      if (existing) {
        return prev.map(p => p.partCode === item.partCode ? { ...p, qty } : p);
      }
      return [...prev, { ...item, qty }];
    });
  };

  const handleRemoveQuoteItem = (partCode) => {
    setQuoteItems(prev => prev.filter(p => p.partCode !== partCode));
  };

  const handleEditQuoteItem = (originalPartCode, updatedItem) => {
    setQuoteItems(prev =>
      prev.map(p => (p.partCode === originalPartCode ? { ...p, ...updatedItem } : p))
    );
  };

  const handleClearQuote = () => {
    setQuoteItems([]);
  };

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

  const productsCount = data ? Object.keys(data.products || {}).length : 0;
  const isOwner = userRole === 'OWNER';
  const regularlySoldItemsCount = data
    ? Object.values(data.products || {}).filter(p => p.isRegularlySold).length
    : 0;

  const storeName = data?.settings?.storeName || 'SHRISAIMOTOR';
  const branchName = data?.settings?.branchName || 'Main Auto Spares Branch';

  const branchDetails = {
    storeName,
    branchName,
    phone: data?.settings?.branchPhone,
    address: data?.settings?.branchAddress,
    gstin: data?.settings?.branchGstin,
    dealerCode: data?.settings?.dealerCode,
    exideDealerName: data?.settings?.exideDealerName,
    bankName: data?.settings?.bankName,
    bankAccountName: data?.settings?.bankAccountName,
    bankAccountNumber: data?.settings?.bankAccountNumber,
    bankIfsc: data?.settings?.bankIfsc,
    bankBranch: data?.settings?.bankBranch,
    bankUpiId: data?.settings?.bankUpiId
  };

  const allBrandNames = Array.from(new Set([
    'MG India', 'Bosch', 'Mahindra', 'Tractor Implements', 'Bajaj',
    ...(data?.customBrands || []),
    ...Object.values(data?.products || {}).map(p => p.brand).filter(Boolean)
  ])).sort();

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

  return (
    <div className="min-h-screen bg-[#F4F5F7] flex flex-row font-sans selection:bg-zinc-900 selection:text-white text-zinc-900">
      
      {/* LEFT SIDEBAR STATION NAVIGATION */}
      <aside className="w-60 shrink-0 bg-white border-r border-zinc-200/80 flex flex-col justify-between h-screen sticky top-0 z-40 select-none shadow-2xs overflow-y-auto">
        <div>
          <div className="p-4 border-b border-zinc-100 flex items-center gap-3">
            <BrandLogo size={34} />
            <div className="min-w-0">
              <h1 className="text-sm font-black tracking-tight text-zinc-900 leading-none uppercase truncate">
                {storeName}
              </h1>
              <button
                type="button"
                onClick={() => setShowBranchModal(true)}
                className="mt-1 flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-900 transition cursor-pointer truncate max-w-[140px]"
              >
                <Building2 className="w-3 h-3 text-zinc-400 shrink-0" />
                <span className="font-medium truncate">{branchName}</span>
              </button>
            </div>
          </div>

          <div className="px-4 py-2 bg-zinc-50/70 border-b border-zinc-100 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${isOwner ? 'bg-emerald-500' : 'bg-blue-500'}`} />
              <span className="text-[11px] font-bold text-zinc-700 uppercase tracking-wider">
                {isOwner ? 'Owner' : 'Counter'}
              </span>
            </div>
            <button
              onClick={() => setShowLoginModal(true)}
              className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
            >
              Switch
            </button>
          </div>

          <div className="p-2.5 space-y-1">
            {navigationItems.map(item => {
              const Icon = item.icon;
              const isActive = stationModule === item.id;
              return (
                <div key={item.id} className="space-y-1">
                  <button
                    onClick={() => setStationModule(item.id)}
                    className={`w-full px-3 py-2.5 rounded-xl text-left transition flex items-center justify-between cursor-pointer group ${
                      isActive
                        ? 'bg-zinc-900 text-white shadow-xs font-semibold'
                        : 'text-zinc-700 hover:bg-zinc-100/80 font-medium'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-zinc-500 group-hover:text-zinc-900'}`} />
                      <div className="truncate">
                        <div className="text-xs leading-none truncate">{item.label}</div>
                        <div className="text-[10px] mt-1 text-zinc-400 truncate">{item.desc}</div>
                      </div>
                    </div>
                    {item.badge !== null && (
                      <span className={`font-mono text-[10px] px-1.5 py-0.5 rounded-full font-bold shrink-0 ${
                        isActive ? 'bg-zinc-800 text-zinc-200' : 'bg-zinc-200 text-zinc-700'
                      }`}>
                        {item.badge}
                      </span>
                    )}
                  </button>

                  {/* Subsections under Battery & Warranty (#15) */}
                  {item.id === 'battery' && (
                    <div className="ml-5 pl-2.5 border-l-2 border-zinc-200 space-y-0.5 py-0.5">
                      {[
                        { id: 'register', label: 'Chalan Register' },
                        { id: 'calculator', label: 'Pro-Rata Calculator' },
                        { id: 'claims', label: 'Exide Claim Sheet' }
                      ].map(sub => {
                        const subActive = stationModule === 'battery' && batterySubView === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => {
                              setStationModule('battery');
                              setBatterySubView(sub.id);
                            }}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                              subActive
                                ? 'bg-blue-50 text-blue-800 border border-blue-200'
                                : 'text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100'
                            }`}
                          >
                            {sub.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Actions */}
        <div className="p-3 border-t border-zinc-100 bg-zinc-50/50 space-y-2">
          <button
            type="button"
            onClick={() => setShowQuickCalcModal(true)}
            className="w-full px-3 py-2 rounded-xl text-xs font-semibold border border-zinc-200 hover:border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-700 flex items-center justify-center gap-1.5 transition shadow-2xs cursor-pointer"
          >
            <Calculator className="w-3.5 h-3.5 text-zinc-500" />
            <span>Quick Calculator</span>
          </button>

          {isOwner && (
            <button
              onClick={() => setShowUploadModal(true)}
              className="w-full px-3 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-xs transition cursor-pointer"
            >
              <UploadCloud className="w-4 h-4" />
              <span>Upload Price List</span>
            </button>
          )}

          <div className="pt-0.5 flex items-center justify-between text-[10px] text-zinc-400 font-mono">
            <span>AutoStation</span>
            <span>v1.3.0</span>
          </div>
        </div>
      </aside>

      {/* MAIN FLUID CONTENT AREA */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        
        {/* Clean Top Header with Right-Side Settings Gear */}
        <header className="bg-white/90 backdrop-blur-md border-b border-zinc-200/80 sticky top-0 z-30 px-6 py-2.5 flex items-center justify-between gap-4 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <span className="text-sm font-extrabold text-zinc-900">
              {navigationItems.find(i => i.id === stationModule)?.label}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline text-xs font-mono text-zinc-400">
              {branchName}
            </span>

            {/* Settings Gear Button on Right Panel (Owner Only) */}
            {isOwner && (
              <button
                type="button"
                onClick={() => setShowSettingsDrawer(true)}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                title="Manage Brands, Tax Slabs, Presets, Cleanup & PINs"
              >
                <Settings className="w-4 h-4 text-slate-700" />
                <span>Settings</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full p-5 md:p-6 min-w-0">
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
                  >
                    <X className="w-4 h-4" />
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
            <div className="py-24 text-center space-y-3">
              <RefreshCw className="w-8 h-8 text-zinc-500 animate-spin mx-auto" />
              <h3 className="text-sm font-semibold text-zinc-700">Loading Store Catalog...</h3>
            </div>
          )}

          {error && (
            <div className="max-w-xl mx-auto my-12 bg-white border border-red-200 rounded-2xl p-6 text-zinc-900 space-y-3 text-center shadow-xs">
              <AlertCircle className="w-8 h-8 text-red-600 mx-auto" />
              <h3 className="text-base font-bold text-red-900">Could Not Connect to Database</h3>
              <p className="text-xs text-zinc-500">{error}</p>
              <button onClick={loadData} className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white font-medium rounded-xl text-xs cursor-pointer">
                Retry Connection
              </button>
            </div>
          )}

          {!loading && !error && (
            <>
              {/* MODULE 1: Spare Parts & Catalog (Clean 2-tab layout) */}
              <div className={stationModule === 'spares' ? 'block space-y-4' : 'hidden'}>
                
                {isOwner && (
                  <div className="flex items-center justify-between">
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
                  <PriceCatalog
                    products={data?.products || {}}
                    customBrands={data?.customBrands || []}
                    settings={data?.settings}
                    role={userRole}
                    onEditItem={(item) => setEditingItem(item)}
                    onAddToQuote={handleAddToQuote}
                    onBulkEdit={(codes) => setBulkEditCodes(codes)}
                    onToggleRegularlySold={handleToggleRegularlySold}
                    onBulkSetRegularlySold={handleBulkSetRegularlySold}
                    onOpenRegularlySoldModal={() => setShowRegularlySoldModal(true)}
                    onOpenPrintModal={handleOpenPrintModal}
                    onOpenSupersessionModal={() => setShowSupersessionModal(true)}
                    onOpenComparisonModal={() => setShowComparisonModal(true)}
                    searchInputRef={searchInputRef}
                    onRefreshData={loadData}
                  />
                )}

                {isOwner && activeTab === 'history' && (
                  <PriceHistory
                    history={data?.history || []}
                    products={data?.products || {}}
                    onRestoreSuccess={loadData}
                  />
                )}
              </div>

              {/* MODULE 2: Quotation (Separate from Estimate & Billing) */}
              <div className={stationModule === 'quotes' ? 'block' : 'hidden'}>
                <QuoteSlip
                  quoteItems={quoteItems}
                  onUpdateQty={handleUpdateQuoteQty}
                  onEditItem={handleEditQuoteItem}
                  onRemoveItem={handleRemoveQuoteItem}
                  onClearAll={handleClearQuote}
                  onLoadQuoteItems={(items) => setQuoteItems(items || [])}
                  allProducts={data?.products || {}}
                  settings={data?.settings}
                  onRefreshData={loadData}
                  branchDetails={branchDetails}
                  onOpenBranchModal={() => setShowBranchModal(true)}
                />
              </div>

              {/* MODULE 3: Merged Estimate & Billing */}
              <div className={stationModule === 'billing' ? 'block' : 'hidden'}>
                <BillingManager
                  allProducts={data?.products || {}}
                  branchDetails={branchDetails}
                  settings={data?.settings}
                  isOwner={isOwner}
                  onCatalogUpdated={loadData}
                  onOpenBranchModal={() => setShowBranchModal(true)}
                />
              </div>

              {/* MODULE 4: Battery & Warranty */}
              <div className={stationModule === 'battery' ? 'block' : 'hidden'}>
                <BatteryTracker
                  branchDetails={branchDetails}
                  allProducts={data?.products || {}}
                  settings={data?.settings}
                  onRefreshData={loadData}
                  activeSubView={batterySubView}
                  onSubViewChange={setBatterySubView}
                />
              </div>

              {/* MODULE 5: Workshop */}
              <div className={stationModule === 'workshop' ? 'block' : 'hidden'}>
                <WorkshopManager
                  allProducts={data?.products || {}}
                  branchDetails={branchDetails}
                  settings={data?.settings}
                  onSettingsUpdated={loadData}
                />
              </div>
            </>
          )}
        </main>
      </div>

      {/* Right-Side Settings Drawer */}
      {isOwner && (
        <SettingsDrawer
          isOpen={showSettingsDrawer}
          onClose={() => setShowSettingsDrawer(false)}
          settings={data?.settings}
          products={data?.products || {}}
          customBrands={data?.customBrands || []}
          onUpdated={loadData}
          onOpenBranchModal={() => setShowBranchModal(true)}
        />
      )}

      <LoginModal
        isOpen={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        currentRole={userRole}
        onLoginSuccess={handleRoleChange}
        hasWorkerPin={Boolean(data?.settings?.workerPin)}
      />

      <BranchModal
        isOpen={showBranchModal}
        onClose={() => setShowBranchModal(false)}
        currentSettings={data?.settings}
        onSaved={loadData}
      />

      <QuickCalcModal
        isOpen={showQuickCalcModal}
        onClose={() => setShowQuickCalcModal(false)}
        defaultProfitPercent={data?.settings?.defaultProfitPercent || 15}
        onAddToQuote={handleAddToQuote}
      />

      <SupersessionModal
        isOpen={showSupersessionModal}
        onClose={() => setShowSupersessionModal(false)}
        allProducts={data?.products || {}}
        onMappingUpdated={loadData}
      />

      <RegularlySoldModal
        isOpen={showRegularlySoldModal}
        onClose={() => setShowRegularlySoldModal(false)}
        regularlySoldItemsCount={regularlySoldItemsCount}
        onSuccess={loadData}
      />

      <PrintRateListModal
        isOpen={printModalData.isOpen}
        onClose={() => setPrintModalData({ isOpen: false, title: '', items: [] })}
        title={printModalData.title}
        items={printModalData.items}
        role={userRole}
        branchDetails={branchDetails}
      />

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

      {isOwner && showComparisonModal && (
        <PriceListComparisonModal
          isOpen={showComparisonModal}
          onClose={() => setShowComparisonModal(false)}
          onDataUpdated={loadData}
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
  );
}
