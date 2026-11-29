import React, { useState, useEffect } from 'react';
import {
  ShieldCheck, Download, UploadCloud, Lock, FolderSync, FolderOpen,
  Archive, Search, Check, AlertTriangle, X, RefreshCw, ChevronDown,
  ChevronUp, FileArchive, PlusCircle, Replace, GitMerge
} from 'lucide-react';
import {
  fetchBackupStatusApi,
  updateBackupSettingsApi,
  exportPortableBackupApi,
  getLocalBackupDownloadUrl,
  runMirrorBackupNowApi,
  inspectEncryptedBackupApi,
  searchInsideBackupApi,
  applyEncryptedBackupApi,
  runYearlyArchiveApi,
  searchArchivesApi,
  checkRemoteUpdateApi,
  startRemoteUpdateDownloadApi,
  getUpdateDownloadStatusApi
} from '../api';
import { backdropCloseProps } from '../utils/modalHelper';

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const commaIdx = res.indexOf(',');
      resolve(commaIdx !== -1 ? res.slice(commaIdx + 1) : res);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const DEFAULT_MODULES = {
  catalog: true,
  invoices: true,
  battery: true,
  quotations: true,
  workshop: true,
  settings: true,
  archives: true,
  previousLists: false
};

export default function BackupCenter({ onDataRestored }) {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [bannerMsg, setBannerMsg] = useState(null);

  // Settings / Mirror State
  const [masterPassInput, setMasterPassInput] = useState('');
  const [mirrorFolderInput, setMirrorFolderInput] = useState('');
  const [autoMirrorEnabled, setAutoMirrorEnabled] = useState(true);
  const [autoOneDriveSync, setAutoOneDriveSync] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);

  // Export State
  const [exportScope, setExportScope] = useState('FULL'); // 'FULL' | 'SELECTIVE'
  const [exportModules, setExportModules] = useState(DEFAULT_MODULES);
  const [exportFy, setExportFy] = useState('ALL');
  const [exportPassword, setExportPassword] = useState('');
  const [isExporting, setIsExporting] = useState(false);

  // Upload / Inspect Modal State
  const [uploadPassword, setUploadPassword] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [uploadedBase64, setUploadedBase64] = useState('');
  const [inspectResult, setInspectResult] = useState(null);
  const [isInspecting, setIsInspecting] = useState(false);
  const [inspectorTab, setInspectorTab] = useState('sync'); // 'sync' | 'search'

  // Selective Merge State inside Modal
  const [selectedModules, setSelectedModules] = useState({
    catalog: true,
    invoices: true,
    battery: true,
    quotations: true,
    workshop: true,
    settings: true,
    archives: true
  });
  const [expandedModule, setExpandedModule] = useState(null);
  const [selectedKeysByMod, setSelectedKeysByMod] = useState({});
  const [conflictStrategy, setConflictStrategy] = useState('KEEP_BOTH_RENUMBER');
  const [isApplying, setIsApplying] = useState(false);

  // Search Inside Uploaded Backup File
  const [backupSearchQuery, setBackupSearchQuery] = useState('');
  const [backupSearchType, setBackupSearchType] = useState('ALL');
  const [backupSearchHits, setBackupSearchHits] = useState(null);
  const [isSearchingBackup, setIsSearchingBackup] = useState(false);

  // Yearly Archive + Deep Local Archive Search
  const [isArchivingYears, setIsArchivingYears] = useState(false);
  const [archiveSearchQuery, setArchiveSearchQuery] = useState('');
  const [archiveSearchHits, setArchiveSearchHits] = useState(null);
  const [isSearchingArchives, setIsSearchingArchives] = useState(false);

  // Remote GitHub Updates State
  const [updateRepoInput, setUpdateRepoInput] = useState('');
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateCheckResult, setUpdateCheckResult] = useState(null);
  const [updateProgress, setUpdateProgress] = useState(null);

  useEffect(() => {
    loadStatus();
  }, []);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const res = await fetchBackupStatusApi();
      setStatus(res);
      setMirrorFolderInput(res.backupMirrorFolder || '');
      setAutoMirrorEnabled(res.autoMirrorEnabled !== false);
      setAutoOneDriveSync(res.autoOneDriveSync !== false);
      setUpdateRepoInput(res.updateRepo || '');
    } catch (err) {
      setBannerMsg({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleSelectMirrorFolder = async () => {
    if (window.electronAPI?.selectFolderDialog) {
      const picked = await window.electronAPI.selectFolderDialog(mirrorFolderInput || status?.suggestedOneDriveFolder || undefined);
      if (picked) setMirrorFolderInput(picked);
    }
  };

  const handleSaveVaultSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    setBannerMsg(null);
    try {
      const payload = {
        backupMirrorFolder: mirrorFolderInput,
        autoMirrorEnabled,
        autoOneDriveSync
      };
      if (masterPassInput.trim()) {
        payload.masterBackupPassword = masterPassInput.trim();
      }
      const res = await updateBackupSettingsApi(payload);
      setStatus(res);
      setMasterPassInput('');
      setBannerMsg({ type: 'success', text: 'Backup vault & mirror settings saved.' });
    } catch (err) {
      setBannerMsg({ type: 'error', text: err.message });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSyncNow = async () => {
    setSyncingNow(true);
    setBannerMsg(null);
    try {
      const res = await runMirrorBackupNowApi({ reason: 'manual_sync' });
      if (res.skipped) {
        setBannerMsg({ type: 'error', text: res.message || 'Auto-backup skipped.' });
      } else {
        setStatus(res.status);
        setBannerMsg({
          type: 'success',
          text: res.mirroredPath
            ? `Encrypted backup saved locally & synced to: ${res.mirroredPath}`
            : `Encrypted backup saved locally (${res.filename}).`
        });
      }
    } catch (err) {
      setBannerMsg({ type: 'error', text: err.message });
    } finally {
      setSyncingNow(false);
    }
  };

  const handleExportPortable = async () => {
    const pass = exportPassword.trim();
    if (!pass && !status?.hasMasterBackupPassword) {
      setBannerMsg({ type: 'error', text: 'Please enter a backup password (or save a Master Backup Password above).' });
      return;
    }
    setIsExporting(true);
    setBannerMsg(null);
    try {
      const modules = exportScope === 'FULL' ? DEFAULT_MODULES : exportModules;
      const { blob, filename } = await exportPortableBackupApi({
        password: pass || undefined,
        includeModules: modules,
        targetFy: exportScope === 'SELECTIVE' ? exportFy : 'ALL'
      });
      triggerBlobDownload(blob, filename);
      setBannerMsg({ type: 'success', text: `Downloaded encrypted portable backup: ${filename}` });
    } catch (err) {
      setBannerMsg({ type: 'error', text: err.message });
    } finally {
      setIsExporting(false);
    }
  };

  const handleBackupFilePicked = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedFileName(file.name);
    const b64 = await fileToBase64(file);
    setUploadedBase64(b64);
    e.target.value = '';
  };

  const handleInspectUploadedBackup = async () => {
    if (!uploadedBase64) {
      setBannerMsg({ type: 'error', text: 'Please select an encrypted .ssmbak file first.' });
      return;
    }
    if (!uploadPassword.trim()) {
      setBannerMsg({ type: 'error', text: 'Please enter the password for this .ssmbak file.' });
      return;
    }
    setIsInspecting(true);
    setBannerMsg(null);
    try {
      const res = await inspectEncryptedBackupApi(uploadedBase64, uploadPassword.trim());
      setInspectResult(res);
      setInspectorTab('sync');
      setSelectedKeysByMod({});
      setExpandedModule(null);
      setBackupSearchHits(null);
      setSelectedModules({
        catalog: Boolean(res.modules?.catalog),
        invoices: Boolean(res.modules?.invoices),
        battery: Boolean(res.modules?.battery),
        quotations: Boolean(res.modules?.quotations),
        workshop: Boolean(res.modules?.workshop),
        settings: Boolean(res.modules?.settings),
        archives: Boolean(res.hasArchives)
      });
    } catch (err) {
      setBannerMsg({ type: 'error', text: err.message });
    } finally {
      setIsInspecting(false);
    }
  };

  const toggleSelectiveItem = (modKey, itemKey) => {
    setSelectedKeysByMod(prev => {
      const cur = new Set(prev[modKey] || []);
      if (cur.has(itemKey)) cur.delete(itemKey);
      else cur.add(itemKey);
      return { ...prev, [modKey]: Array.from(cur) };
    });
  };

  const handleApplyBackup = async (mode) => {
    if (mode === 'REPLACE_ALL') {
      const ok = window.confirm(
        'FULL REPLACE will replace matching sections on this PC with the uploaded backup (after taking an automatic safety snapshot). Continue?'
      );
      if (!ok) return;
    }
    setIsApplying(true);
    setBannerMsg(null);
    try {
      const res = await applyEncryptedBackupApi(uploadedBase64, uploadPassword.trim(), {
        mode,
        selectedModules,
        selectedKeys: selectedKeysByMod,
        conflictStrategy
      });
      setInspectResult(null);
      await loadStatus();
      if (onDataRestored) onDataRestored();
      setBannerMsg({
        type: 'success',
        text: `Applied (${mode}): +${res.stats?.added || 0} added, ${res.stats?.updated || 0} updated, ${res.stats?.renamedConflicts || 0} conflicts kept safely. Pre-merge snapshot: ${res.safetyBackupFilename}`
      });
    } catch (err) {
      alert('Failed applying backup: ' + err.message);
    } finally {
      setIsApplying(false);
    }
  };

  const handleSearchInsideBackup = async (e) => {
    e?.preventDefault?.();
    if (!uploadedBase64 || !uploadPassword.trim()) return;
    setIsSearchingBackup(true);
    try {
      const res = await searchInsideBackupApi(uploadedBase64, uploadPassword.trim(), backupSearchQuery, backupSearchType);
      setBackupSearchHits(res.results || { invoices: [], batterySales: [], quotations: [] });
    } catch (err) {
      alert(err.message);
    } finally {
      setIsSearchingBackup(false);
    }
  };

  const handlePullSingleRecord = async (modKey, recordKey, label) => {
    setIsApplying(true);
    try {
      await applyEncryptedBackupApi(uploadedBase64, uploadPassword.trim(), {
        mode: 'MERGE_UPDATED',
        selectedModules: {
          catalog: false,
          invoices: modKey === 'invoices',
          battery: modKey === 'battery',
          quotations: modKey === 'quotations',
          workshop: modKey === 'workshop',
          settings: false,
          archives: true
        },
        selectedKeys: { [modKey]: [recordKey] },
        conflictStrategy: 'KEEP_BOTH_RENUMBER'
      });
      if (onDataRestored) onDataRestored();
      setBannerMsg({ type: 'success', text: `Imported ${label} into your active PC database.` });
    } catch (err) {
      alert('Could not pull record: ' + err.message);
    } finally {
      setIsApplying(false);
    }
  };

  const handleRunArchive = async (targetFys = null) => {
    setIsArchivingYears(true);
    setBannerMsg(null);
    try {
      const res = await runYearlyArchiveApi(targetFys);
      setStatus(prev => ({ ...prev, archiveStatus: res.status }));
      if (onDataRestored) onDataRestored();
      const totalMoved = (res.archivedSummary || []).reduce((a, b) => a + b.movedCount, 0);
      setBannerMsg({
        type: 'success',
        text: totalMoved > 0
          ? `Archived ${totalMoved} records into yearly files (and kept them live-searchable).`
          : 'No older closed-year records needed archiving right now.'
      });
      await loadStatus();
    } catch (err) {
      setBannerMsg({ type: 'error', text: err.message });
    } finally {
      setIsArchivingYears(false);
    }
  };

  const handleCheckRemoteUpdates = async () => {
    setCheckingUpdate(true);
    setBannerMsg(null);
    try {
      if (updateRepoInput.trim() !== String(status?.updateRepo || '')) {
        const updated = await updateBackupSettingsApi({ updateRepo: updateRepoInput.trim() });
        setStatus(updated);
      }
      const res = await checkRemoteUpdateApi(updateRepoInput.trim());
      setUpdateCheckResult(res);
      if (!res.configured) {
        setBannerMsg({ type: 'error', text: res.message || 'Enter your GitHub public repo (username/repo) first.' });
      } else if (!res.updateAvailable) {
        setBannerMsg({ type: 'success', text: `You are up to date (v${res.currentVersion}).` });
      }
    } catch (err) {
      setBannerMsg({ type: 'error', text: err.message });
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleInstallRemoteUpdate = async () => {
    if (!updateCheckResult?.downloadUrl) {
      if (updateCheckResult?.releasePageUrl) window.open(updateCheckResult.releasePageUrl, '_blank');
      return;
    }
    try {
      await startRemoteUpdateDownloadApi(updateCheckResult.downloadUrl, updateCheckResult.installerName);
      setUpdateProgress({ status: 'BACKING_UP', percent: 0 });
      const poll = setInterval(async () => {
        try {
          const st = await getUpdateDownloadStatusApi();
          setUpdateProgress(st);
          if (st.status === 'READY' && st.filePath) {
            clearInterval(poll);
            if (window.electronAPI?.launchUpdateInstaller) {
              await window.electronAPI.launchUpdateInstaller(st.filePath);
            } else {
              alert('Installer downloaded to: ' + st.filePath);
            }
          } else if (st.status === 'ERROR') {
            clearInterval(poll);
            alert('Update download failed: ' + (st.error || 'Unknown error'));
            setUpdateProgress(null);
          }
        } catch (_) {
          clearInterval(poll);
          setUpdateProgress(null);
        }
      }, 400);
    } catch (err) {
      alert(err.message);
      setUpdateProgress(null);
    }
  };

  const handleSearchLocalArchives = async (e) => {
    e?.preventDefault?.();
    if (!archiveSearchQuery.trim()) {
      setArchiveSearchHits(null);
      return;
    }
    setIsSearchingArchives(true);
    try {
      const res = await searchArchivesApi({ q: archiveSearchQuery.trim(), includeActive: true });
      setArchiveSearchHits(res.results || { invoices: [], batterySales: [], quotations: [] });
    } catch (err) {
      setBannerMsg({ type: 'error', text: err.message });
    } finally {
      setIsSearchingArchives(false);
    }
  };

  const allFyOptions = Array.from(new Set([
    ...(status?.archiveStatus?.activeByFy || []).map(x => x.fy),
    ...(status?.archiveStatus?.archivedYears || []).map(x => x.fy)
  ])).sort().reverse();

  const olderActiveFys = (status?.archiveStatus?.activeByFy || []).filter(x => !x.isCurrent);

  return (
    <div className="space-y-6">
      {bannerMsg && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-3 ${
            bannerMsg.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <span className="flex items-center gap-2">
            {bannerMsg.type === 'error' ? <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" /> : <Check className="w-4 h-4 text-emerald-600 shrink-0" />}
            <span>{bannerMsg.text}</span>
          </span>
          <button type="button" onClick={() => setBannerMsg(null)} className="opacity-60 hover:opacity-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* SECTION 1: Auto-Mirror & OneDrive Vault Setup */}
      <form onSubmit={handleSaveVaultSettings} className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-subtle space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center">
              <FolderSync className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <span>Encrypted Cloud / USB Auto-Backup Vault</span>
                {status?.hasMasterBackupPassword && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold">
                    Password Set (AES-256)
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-500">
                {status?.oneDriveDetected
                  ? `OneDrive detected automatically (${status.oneDriveRoot}). Daily encrypted backups mirror to cloud automatically.`
                  : 'No OneDrive detected (offline mode — ideal for USB / D:\\ Drive / portable .ssmbak transfers).'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={syncingNow || loading}
            onClick={handleSyncNow}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingNow ? 'animate-spin' : ''}`} />
            <span>{syncingNow ? 'Encrypting & Syncing...' : 'Backup & Sync Now'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1.5">
            <label className="font-bold text-slate-700 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-blue-600" />
              <span>{status?.hasMasterBackupPassword ? 'Change Master Backup Password' : 'Set Master Backup Password *'}</span>
            </label>
            <input
              type="password"
              value={masterPassInput}
              onChange={(e) => setMasterPassInput(e.target.value)}
              placeholder={status?.hasMasterBackupPassword ? 'Leave blank to keep existing password' : 'Min 4 chars (encrypts daily & .ssmbak files)'}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono"
            />
            <p className="text-[11px] text-slate-400">
              Used for silent daily AES-256 backups and 1-click exports. Never forget this password when restoring on a new PC.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="font-bold text-slate-700 flex items-center justify-between">
              <span>Auto-Backup Mirror Folder (OneDrive / D:\ / USB)</span>
              {status?.oneDriveDetected && status.suggestedOneDriveFolder && (
                <button
                  type="button"
                  onClick={() => {
                    setMirrorFolderInput('');
                    setAutoOneDriveSync(true);
                    setAutoMirrorEnabled(true);
                  }}
                  className="text-[11px] text-blue-600 hover:underline font-bold cursor-pointer"
                >
                  Use Default OneDrive Folder
                </button>
              )}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={mirrorFolderInput}
                onChange={(e) => setMirrorFolderInput(e.target.value)}
                placeholder={status?.suggestedOneDriveFolder || 'e.g. D:\\Shrisaimotor_Backups'}
                className="flex-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono text-[11px]"
              />
              {window.electronAPI?.selectFolderDialog && (
                <button
                  type="button"
                  onClick={handleSelectMirrorFolder}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl font-bold text-slate-700 flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <FolderOpen className="w-3.5 h-3.5" /> Browse
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px]">
              <label className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoMirrorEnabled}
                  onChange={(e) => setAutoMirrorEnabled(e.target.checked)}
                />
                <span>Enable daily encrypted auto-mirror</span>
              </label>
              {status?.effectiveMirrorFolder && autoMirrorEnabled && (
                <span className="font-mono text-emerald-700 truncate max-w-xs" title={status.effectiveMirrorFolder}>
                  Active target: {status.effectiveMirrorFolder}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <span className="text-slate-400 font-mono">
            {status?.lastAutoBackupAt
              ? `Last encrypted sync: ${new Date(status.lastAutoBackupAt).toLocaleString('en-IN')} (${status.lastAutoBackupFile})`
              : 'No encrypted auto-sync recorded yet.'}
          </span>
          <button
            type="submit"
            disabled={savingSettings}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl cursor-pointer disabled:opacity-50"
          >
            {savingSettings ? 'Saving...' : 'Save Vault Settings'}
          </button>
        </div>
      </form>

      {/* SECTION 2: Portable Export & Cross-PC Upload */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Export / Save Portable .ssmbak */}
        <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-subtle space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center">
              <Download className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">Export Portable Backup (.ssmbak)</h3>
              <p className="text-xs text-slate-500">
                Single encrypted file for switching PCs, USB backup, or early CA audit.
              </p>
            </div>
          </div>

          <div className="flex gap-2 bg-slate-100 p-1 rounded-xl text-xs font-bold">
            <button
              type="button"
              onClick={() => setExportScope('FULL')}
              className={`flex-1 py-1.5 rounded-lg cursor-pointer transition ${
                exportScope === 'FULL' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              Full Shop Portable File
            </button>
            <button
              type="button"
              onClick={() => setExportScope('SELECTIVE')}
              className={`flex-1 py-1.5 rounded-lg cursor-pointer transition ${
                exportScope === 'SELECTIVE' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              Selective / Yearly Export
            </button>
          </div>

          {exportScope === 'SELECTIVE' && (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-700">Financial Year Scope:</span>
                <select
                  value={exportFy}
                  onChange={(e) => setExportFy(e.target.value)}
                  className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg font-mono font-bold"
                >
                  <option value="ALL">All Years</option>
                  {allFyOptions.map(fy => (
                    <option key={fy} value={fy}>{fy.replace(/^FY_/, 'FY ')}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  ['catalog', 'Parts Catalog & Rules'],
                  ['invoices', 'Bills & Estimates'],
                  ['battery', 'Battery Chalans & Claims'],
                  ['quotations', 'Saved Quotations'],
                  ['workshop', 'Workshop Job Cards'],
                  ['settings', 'Store / Bank Settings'],
                  ['archives', 'Archived Old Years'],
                  ['previousLists', 'Uploaded Lists History']
                ].map(([key, label]) => (
                  <label key={key} className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(exportModules[key])}
                      onChange={(e) => setExportModules(m => ({ ...m, [key]: e.target.checked }))}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5 text-xs">
            <label className="font-bold text-slate-700 block">
              Encryption Password {status?.hasMasterBackupPassword ? '(Optional Override)' : '*'}
            </label>
            <input
              type="password"
              value={exportPassword}
              onChange={(e) => setExportPassword(e.target.value)}
              placeholder={status?.hasMasterBackupPassword ? 'Leave blank to use Master Backup Password' : 'Enter password to lock this .ssmbak file'}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono"
            />
          </div>

          <button
            type="button"
            disabled={isExporting}
            onClick={handleExportPortable}
            className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>{isExporting ? 'Generating Encrypted Backup...' : 'Download Portable .ssmbak File'}</span>
          </button>
        </div>

        {/* Upload / Selective Merge / Inspect .ssmbak */}
        <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-subtle space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center">
              <UploadCloud className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">Upload / Restore / Audit (.ssmbak)</h3>
              <p className="text-xs text-slate-500">
                Inspect changes first, selectively add/append/replace data, or search old bills inside a backup file.
              </p>
            </div>
          </div>

          <label className="block border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-2xl p-4 text-center cursor-pointer bg-slate-50/70 transition text-xs">
            <input type="file" accept=".ssmbak" onChange={handleBackupFilePicked} className="hidden" />
            <FileArchive className="w-6 h-6 text-blue-600 mx-auto mb-1" />
            <span className="font-bold text-slate-800 block">
              {uploadedFileName || 'Click to choose .ssmbak backup file from PC or USB'}
            </span>
            <span className="text-[11px] text-slate-400">Encrypted check runs in memory — zero changes until you confirm</span>
          </label>

          <div className="space-y-1.5 text-xs">
            <label className="font-bold text-slate-700 block">Backup Password *</label>
            <input
              type="password"
              value={uploadPassword}
              onChange={(e) => setUploadPassword(e.target.value)}
              placeholder="Enter password used when backup was created"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono"
            />
          </div>

          <button
            type="button"
            disabled={isInspecting || !uploadedBase64}
            onClick={handleInspectUploadedBackup}
            className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
          >
            <Search className="w-4 h-4" />
            <span>{isInspecting ? 'Decrypting & Comparing...' : 'Unlock, Compare & Open Backup Inspector'}</span>
          </button>
        </div>
      </div>

      {/* SECTION 3: Yearly Archives + Deep Archive Search + Recent .ssmbak Files */}
      <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-subtle space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <Archive className="w-5 h-5 text-amber-600" />
            <div>
              <h3 className="text-sm font-black text-slate-900">Yearly Archives &amp; 6–7 Year Instant Bill / Battery Search</h3>
              <p className="text-xs text-slate-500">
                Archive past Financial Years to keep daily billing fast while searching any old bill, chalan, or tyre serial in milliseconds.
              </p>
            </div>
          </div>

          {olderActiveFys.length > 0 && (
            <button
              type="button"
              disabled={isArchivingYears}
              onClick={() => handleRunArchive(null)}
              className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>{isArchivingYears ? 'Archiving...' : `Archive ${olderActiveFys.length} Closed Year(s)`}</span>
            </button>
          )}
        </div>

        {/* Search across all active + archived years */}
        <form onSubmit={handleSearchLocalArchives} className="flex flex-wrap gap-2 text-xs">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={archiveSearchQuery}
              onChange={(e) => setArchiveSearchQuery(e.target.value)}
              placeholder="Search ALL years (active + archived): Battery Serial #, Tyre Note, Chalan #, Bill #, Name, Phone..."
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-medium"
            />
          </div>
          <button
            type="submit"
            disabled={isSearchingArchives}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl cursor-pointer"
          >
            {isSearchingArchives ? 'Searching...' : 'Search All Years'}
          </button>
        </form>

        {archiveSearchHits && (
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2 text-xs max-h-64 overflow-y-auto">
            <div className="font-bold text-slate-700 flex items-center justify-between">
              <span>
                Matches: {archiveSearchHits.invoices?.length || 0} Bills, {archiveSearchHits.batterySales?.length || 0} Battery Chalans, {archiveSearchHits.quotations?.length || 0} Quotes
              </span>
              <button type="button" onClick={() => setArchiveSearchHits(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                Clear
              </button>
            </div>
            {(archiveSearchHits.invoices || []).map(inv => (
              <div key={`${inv._archiveFy}_${inv.invoiceNumber}`} className="p-2.5 bg-white border border-slate-200 rounded-xl flex items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-bold text-slate-900 mr-2">{inv.invoiceNumber}</span>
                  {inv.chalanNumber && <span className="text-[10px] bg-indigo-50 text-indigo-800 px-1.5 py-0.5 rounded font-mono mr-1.5">Ch: {inv.chalanNumber}</span>}
                  <span className="text-[10px] bg-amber-100 text-amber-900 px-1.5 py-0.5 rounded font-bold mr-2">{inv._archiveLabel}</span>
                  <span className="font-semibold text-slate-800">{inv.customerName}</span>
                  <span className="text-slate-500 ml-2">{inv.documentDate}</span>
                </div>
                <span className="font-mono font-bold text-slate-900">₹{Number(inv.grandTotal || 0).toFixed(2)}</span>
              </div>
            ))}
            {(archiveSearchHits.batterySales || []).map(bat => (
              <div key={`${bat._archiveFy}_${bat.saleId}`} className="p-2.5 bg-white border border-slate-200 rounded-xl flex items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-bold text-blue-700 mr-2">{bat.chalanNumber || bat.billNumber}</span>
                  <span className="text-[10px] bg-amber-100 text-amber-900 px-1.5 py-0.5 rounded font-bold mr-2">{bat._archiveLabel}</span>
                  <span className="font-semibold text-slate-800">{bat.customerName}</span>
                  <span className="text-slate-500 ml-2">{bat.batteryModel} • S/N: {bat.serialNumber} • {bat.saleDate}</span>
                </div>
                <span className="font-mono font-bold text-slate-900">₹{Number(bat.paidAmount || 0)}</span>
              </div>
            ))}
          </div>
        )}

        {/* Archived Year Files + Encrypted .ssmbak Local Snapshots */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="border border-slate-200 rounded-2xl p-4 space-y-2">
            <div className="font-bold text-slate-800 uppercase text-[11px]">Financial Year Ledger Summary</div>
            {(status?.archiveStatus?.activeByFy || []).map(y => (
              <div key={y.fy} className="flex items-center justify-between py-1 border-b border-slate-100 last:border-0">
                <span className="font-bold text-slate-800">
                  {y.label} {y.isCurrent && <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded ml-1">Active</span>}
                </span>
                <span className="font-mono text-slate-500">
                  {y.invoices} Bills • {y.batterySales} Chalans • {y.quotations} Quotes
                </span>
              </div>
            ))}
            {(status?.archiveStatus?.archivedYears || []).map(a => (
              <div key={a.fy} className="flex items-center justify-between py-1 border-b border-slate-100 last:border-0">
                <span className="font-bold text-amber-900">
                  {a.label} <span className="text-[10px] bg-amber-100 px-1.5 py-0.5 rounded ml-1">Archived</span>
                </span>
                <span className="font-mono text-slate-500">
                  {a.counts.invoices} Bills • {a.counts.batterySales} Chalans
                </span>
              </div>
            ))}
          </div>

          <div className="border border-slate-200 rounded-2xl p-4 space-y-2 max-h-52 overflow-y-auto">
            <div className="font-bold text-slate-800 uppercase text-[11px]">Encrypted .ssmbak Snapshots ({status?.portableBackups?.length || 0})</div>
            {(status?.portableBackups || []).length === 0 ? (
              <div className="text-slate-400 py-4 text-center">No .ssmbak files generated yet.</div>
            ) : (
              (status?.portableBackups || []).map(b => (
                <div key={b.filename} className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 last:border-0">
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-slate-800 block truncate">{b.filename}</span>
                    <span className="text-[10px] text-slate-400">
                      {new Date(b.createdAt).toLocaleString('en-IN')} • {(b.size / 1024).toFixed(0)} KB
                    </span>
                  </div>
                  <a
                    href={getLocalBackupDownloadUrl(b.filename)}
                    download={b.filename}
                    className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg font-bold text-slate-700 shrink-0"
                  >
                    Download
                  </a>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* SECTION 4: Remote App Updates via Public GitHub Releases */}
      <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-subtle space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-slate-900">
              Remote App Updates (GitHub Public Releases) — Current: v{status?.currentVersion || '1.3.0'}
            </h3>
            <p className="text-xs text-slate-500">
              Point to your public GitHub repository so your father’s shop PC automatically gets a notification whenever you release a new update.
            </p>
          </div>
          <button
            type="button"
            disabled={checkingUpdate}
            onClick={handleCheckRemoteUpdates}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs cursor-pointer disabled:opacity-50"
          >
            {checkingUpdate ? 'Checking GitHub...' : 'Save Repo & Check Updates'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs items-center">
          <div>
            <label className="font-bold text-slate-700 block mb-1">GitHub Repository (`username/repo`)</label>
            <input
              type="text"
              value={updateRepoInput}
              onChange={(e) => setUpdateRepoInput(e.target.value)}
              placeholder="e.g. manav/shrisaimotor-autostation"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono"
            />
          </div>
          <div className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3">
            Updates replace only the app executable — your father&apos;s shop database inside Windows <code className="font-mono">%APPDATA%</code> stays untouched (plus a safety backup runs automatically before every update).
          </div>
        </div>

        {updateCheckResult?.updateAvailable && (
          <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <span className="font-black text-blue-950">Update Available: v{updateCheckResult.latestVersion}</span>
              {updateCheckResult.releaseNotes && (
                <p className="text-blue-800 mt-0.5 line-clamp-2">{updateCheckResult.releaseNotes}</p>
              )}
            </div>
            <button
              type="button"
              disabled={Boolean(updateProgress?.inProgress)}
              onClick={handleInstallRemoteUpdate}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl cursor-pointer"
            >
              {updateProgress?.status === 'BACKING_UP'
                ? 'Backing Up Data...'
                : updateProgress?.status === 'DOWNLOADING'
                ? `Downloading ${updateProgress.percent || 0}%...`
                : 'Backup Data & Install Update'}
            </button>
          </div>
        )}
      </div>

      {/* INSPECTOR / SELECTIVE MERGE / BACKUP AUDIT MODAL */}
      {inspectResult && (
        <div {...backdropCloseProps(() => setInspectResult(null))} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 animate-pop">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-4xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-black flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Encrypted Backup Inspector: {uploadedFileName}</span>
                </h3>
                <p className="text-[11px] text-slate-300">
                  From: {inspectResult.meta?.storeName || 'Store'} • Exported: {inspectResult.meta?.createdAt ? new Date(inspectResult.meta.createdAt).toLocaleString('en-IN') : ''}
                </p>
              </div>
              <button type="button" onClick={() => setInspectResult(null)} className="text-slate-300 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 pt-3 border-b border-slate-200 flex gap-6 text-xs font-bold shrink-0 bg-slate-50">
              <button
                type="button"
                onClick={() => setInspectorTab('sync')}
                className={`pb-2.5 border-b-2 cursor-pointer ${inspectorTab === 'sync' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500'}`}
              >
                Select Data &amp; Merge / Restore
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('search')}
                className={`pb-2.5 border-b-2 cursor-pointer ${inspectorTab === 'search' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500'}`}
              >
                Search Inside This Backup (Audit / Old Bill)
              </button>
            </div>

            {inspectorTab === 'sync' ? (
              <>
                <div className="p-6 overflow-y-auto flex-1 space-y-4 text-xs">
                  <div className="space-y-2">
                    {Object.entries(inspectResult.modules || {}).map(([modKey, info]) => {
                      const isExpanded = expandedModule === modKey;
                      const pickedCount = (selectedKeysByMod[modKey] || []).length;
                      return (
                        <div key={modKey} className="border border-slate-200 rounded-2xl overflow-hidden">
                          <div className="p-3.5 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                            <label className="flex items-center gap-2.5 font-bold text-slate-900 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(selectedModules[modKey])}
                                onChange={(e) => setSelectedModules(s => ({ ...s, [modKey]: e.target.checked }))}
                              />
                              <span>{info.label}</span>
                              <span className="font-mono text-[11px] text-slate-500">({info.total} total)</span>
                            </label>

                            <div className="flex items-center gap-2 font-mono text-[11px]">
                              {info.newCount > 0 && <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-full font-bold">+{info.newCount} New</span>}
                              {info.updatedCount > 0 && <span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded-full font-bold">{info.updatedCount} Updated</span>}
                              {info.conflictCount > 0 && <span className="px-2 py-0.5 bg-amber-100 text-amber-900 rounded-full font-bold">{info.conflictCount} Conflict</span>}
                              {info.sameCount > 0 && <span className="text-slate-400">{info.sameCount} Same</span>}
                              {info.items?.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setExpandedModule(isExpanded ? null : modKey)}
                                  className="px-2 py-1 border border-slate-300 bg-white rounded-lg text-slate-700 font-sans font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <span>{pickedCount > 0 ? `${pickedCount} Selected` : 'Pick Individual'}</span>
                                  {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                </button>
                              )}
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 p-2 bg-white">
                              {(info.items || []).map(item => {
                                const checked = (selectedKeysByMod[modKey] || []).includes(item.key);
                                return (
                                  <label key={item.key} className="flex items-center justify-between gap-2 p-2 hover:bg-slate-50 rounded-lg cursor-pointer">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => toggleSelectiveItem(modKey, item.key)}
                                      />
                                      <div className="min-w-0">
                                        <span className="font-mono font-bold text-slate-900 mr-2">{item.title}</span>
                                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold mr-2 ${
                                          item.status === 'NEW' ? 'bg-emerald-100 text-emerald-800' : item.status === 'CONFLICT' ? 'bg-amber-100 text-amber-900' : 'bg-blue-100 text-blue-800'
                                        }`}>
                                          {item.status}
                                        </span>
                                        <span className="text-slate-500 truncate">{item.subtitle}</span>
                                      </div>
                                    </div>
                                    <span className="font-mono font-bold text-slate-700 shrink-0">{item.meta}</span>
                                  </label>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {inspectResult.hasArchives && (
                      <label className="flex items-center gap-2.5 p-3.5 bg-amber-50 border border-amber-200 rounded-2xl font-bold text-amber-950 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedModules.archives)}
                          onChange={(e) => setSelectedModules(s => ({ ...s, archives: e.target.checked }))}
                        />
                        <span>Include Archived Past Financial Years ({inspectResult.meta?.counts?.archiveYears || 0} years)</span>
                      </label>
                    )}
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-1.5">
                    <div className="font-bold text-slate-800">If two PCs created different bills with the same Bill #:</div>
                    <div className="flex flex-wrap gap-4">
                      <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
                        <input
                          type="radio"
                          checked={conflictStrategy === 'KEEP_BOTH_RENUMBER'}
                          onChange={() => setConflictStrategy('KEEP_BOTH_RENUMBER')}
                        />
                        <span>Keep Both (Add `-IMP` to imported copy — Safe)</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
                        <input
                          type="radio"
                          checked={conflictStrategy === 'OVERWRITE'}
                          onChange={() => setConflictStrategy('OVERWRITE')}
                        />
                        <span>Replace local bill with backup copy</span>
                      </label>
                    </div>
                  </div>
                </div>

                <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs">
                  <button
                    type="button"
                    onClick={() => setInspectResult(null)}
                    className="px-4 py-2 border border-slate-300 bg-white hover:bg-slate-100 font-bold text-slate-700 rounded-xl cursor-pointer"
                  >
                    Cancel
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isApplying}
                      onClick={() => handleApplyBackup('APPEND_NEW')}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>Append New Only</span>
                    </button>
                    <button
                      type="button"
                      disabled={isApplying}
                      onClick={() => handleApplyBackup('MERGE_UPDATED')}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <GitMerge className="w-3.5 h-3.5" />
                      <span>Add Updated + Append</span>
                    </button>
                    <button
                      type="button"
                      disabled={isApplying}
                      onClick={() => handleApplyBackup('REPLACE_ALL')}
                      className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Replace className="w-3.5 h-3.5" />
                      <span>Full Replace</span>
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="p-6 overflow-y-auto flex-1 space-y-4 text-xs">
                <form onSubmit={handleSearchInsideBackup} className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={backupSearchQuery}
                    onChange={(e) => setBackupSearchQuery(e.target.value)}
                    placeholder="Search Battery Serial #, Tyre Note, Chalan #, Bill #, Customer..."
                    className="flex-1 min-w-[220px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                  <select
                    value={backupSearchType}
                    onChange={(e) => setBackupSearchType(e.target.value)}
                    className="px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold"
                  >
                    <option value="ALL">All Types</option>
                    <option value="INVOICE">Bills &amp; Estimates</option>
                    <option value="BATTERY">Battery Chalans</option>
                    <option value="QUOTATION">Quotations</option>
                  </select>
                  <button
                    type="submit"
                    disabled={isSearchingBackup}
                    className="px-4 py-2 bg-slate-900 text-white font-bold rounded-xl cursor-pointer"
                  >
                    {isSearchingBackup ? 'Searching...' : 'Search File'}
                  </button>
                </form>

                {backupSearchHits && (
                  <div className="space-y-2">
                    {(backupSearchHits.invoices || []).map(inv => (
                      <div key={inv.invoiceNumber} className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3">
                        <div>
                          <div className="font-mono font-bold text-slate-900">
                            {inv.invoiceNumber} {inv.chalanNumber && <span className="text-indigo-700 ml-1">(Ch: {inv.chalanNumber})</span>}
                            <span className="text-[10px] bg-amber-100 text-amber-900 px-1.5 py-0.5 rounded ml-2">{inv._archiveLabel}</span>
                          </div>
                          <div className="text-slate-600">{inv.customerName} • {inv.documentDate} • ₹{Number(inv.grandTotal || 0).toFixed(2)}</div>
                          {(inv.items || []).some(it => it.subDescription) && (
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              Notes: {(inv.items || []).map(it => it.subDescription).filter(Boolean).join(' | ')}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={isApplying}
                          onClick={() => handlePullSingleRecord('invoices', inv.invoiceNumber, `Bill ${inv.invoiceNumber}`)}
                          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg shrink-0 cursor-pointer"
                        >
                          Import This Bill
                        </button>
                      </div>
                    ))}
                    {(backupSearchHits.batterySales || []).map(bat => (
                      <div key={bat.saleId || bat.billNumber} className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3">
                        <div>
                          <div className="font-mono font-bold text-blue-700">
                            {bat.chalanNumber || bat.billNumber}
                            <span className="text-[10px] bg-amber-100 text-amber-900 px-1.5 py-0.5 rounded ml-2">{bat._archiveLabel}</span>
                          </div>
                          <div className="text-slate-600">{bat.customerName} • {bat.batteryModel} • S/N: {bat.serialNumber} • {bat.saleDate}</div>
                        </div>
                        <button
                          type="button"
                          disabled={isApplying}
                          onClick={() => handlePullSingleRecord('battery', bat.saleId || bat.billNumber, `Chalan ${bat.chalanNumber || bat.billNumber}`)}
                          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg shrink-0 cursor-pointer"
                        >
                          Import This Chalan
                        </button>
                      </div>
                    ))}
                    {(backupSearchHits.invoices?.length || 0) + (backupSearchHits.batterySales?.length || 0) === 0 && (
                      <div className="text-center py-8 text-slate-400">No matching bills or chalans found in this backup file.</div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
