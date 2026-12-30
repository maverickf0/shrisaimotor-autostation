import React, { useState, useEffect } from 'react';
import { 
  UploadCloud, AlertTriangle, Sparkles, X, RefreshCw, Check, ArrowRight,
  ArrowLeft, Star, Tag, FileSpreadsheet, Download, ClipboardPaste, Plus,
  GripVertical, Eye, Columns, Scissors, Search, Calendar, BookmarkCheck, Trash2
} from 'lucide-react';
import { 
  parsePdfPreview, parsePastedTableApi, ingestPdfData, checkDefaultSample, compareUploadApi,
  fetchDemoFiles, loadDemoFile, getDownloadDemoUrl, getPreviewSourceUrl,
  updateItemDetailsApi, recordPartSupersessionApi,
  getUploadTemplatesApi, saveUploadTemplateApi, deleteUploadTemplateApi
} from '../api';
import {
  PRICING_MODES,
  DEFAULT_TAX_SLABS,
  DEFAULT_PROFIT_BRACKETS,
  normalizePricingMode,
  formatExactCurrency
} from '../utils/pricing';
import ConfirmModal from './ConfirmModal';
import { backdropCloseProps } from '../utils/modalHelper';
import { formatTypedDate } from '../utils/dateHelper';

export default function UploadModal({ onClose, onImportSuccess, currentSettings, existingBrands = [] }) {
  const taxSlabs = Array.isArray(currentSettings?.taxSlabs) && currentSettings.taxSlabs.length > 0
    ? currentSettings.taxSlabs
    : DEFAULT_TAX_SLABS;
  const brackets = Array.isArray(currentSettings?.profitBrackets) && currentSettings.profitBrackets.length > 0
    ? currentSettings.profitBrackets
    : DEFAULT_PROFIT_BRACKETS;

  // Steps: 'select', 'parsing', 'mapping', 'comparing', 'compare', 'importing', 'success'
  const [step, setStep] = useState('select');
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [sampleAvailable, setSampleAvailable] = useState(false);
  const [samplePath, setSamplePath] = useState('');
  const [selectedFileOrPath, setSelectedFileOrPath] = useState(null);
  const [parsedData, setParsedData] = useState(null);
  const [comparison, setComparison] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [importResult, setImportResult] = useState(null);

  // Field Mapping State
  const EMPTY_COLUMN_MAP = {
    partCode: -1,
    oldSku: -1,
    description: -1,
    warranty: -1,
    ndp: -1,
    mrp: -1,
    gst: -1,
    hsn: -1
  };
  const [columnMap, setColumnMap] = useState(EMPTY_COLUMN_MAP);
  const [customFieldMap, setCustomFieldMap] = useState({});
  const [uploadCustomCols, setUploadCustomCols] = useState(() =>
    Array.isArray(currentSettings?.customColumns) ? currentSettings.customColumns : []
  );
  const [newCustomColInput, setNewCustomColInput] = useState('');
  const [gstMode, setGstMode] = useState('AUTO'); // 'AUTO' | `FIXED:${slab}`
  const [autoNdpDiscountPct, setAutoNdpDiscountPct] = useState(''); // Optional: auto-compute NDP = MRP*(1 - pct/100)
  const [extractionMode, setExtractionMode] = useState('AUTO'); // 'AUTO' | 'RAW_COLUMNS'
  const [columnSplits, setColumnSplits] = useState([]); // [{ colIndex, mode: 'FIRST_TOKEN' | 'WHITESPACE' }]
  const [showFixColumns, setShowFixColumns] = useState(false);
  const [showUnmappedFields, setShowUnmappedFields] = useState(false);
  const [showLivePreview, setShowLivePreview] = useState(true);
  const [appliedProfileLabel, setAppliedProfileLabel] = useState('');
  const [savedProfileMsg, setSavedProfileMsg] = useState('');
  const [previewSearch, setPreviewSearch] = useState('');
  const [draggedFileColIdx, setDraggedFileColIdx] = useState(null);
  const [pickedFileColIdx, setPickedFileColIdx] = useState(null);
  const [dragOverAppColKey, setDragOverAppColKey] = useState(null);
  const [leftPaneTab, setLeftPaneTab] = useState('grid'); // 'grid' | 'pdf'
  const [pdfBlobUrl, setPdfBlobUrl] = useState(null);
  const [isDemoFile, setIsDemoFile] = useState(false);
  const [isPastedSource, setIsPastedSource] = useState(false);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pastedTextInput, setPastedTextInput] = useState('');
  const [isRemapping, setIsRemapping] = useState(false);
  const [uploadBrand, setUploadBrand] = useState('MG India');
  const [customUploadBrand, setCustomUploadBrand] = useState('');
  const [effectiveFromDate, setEffectiveFromDate] = useState('');

  // Composite Part Number (for sheets without a single Part # column, e.g. BKT Size + Pattern)
  const [useCompositePartCode, setUseCompositePartCode] = useState(false);
  const [compositeCols, setCompositeCols] = useState([-1, -1, -1]);
  const [compositeSeparator, setCompositeSeparator] = useState('-');
  const [compositePrefix, setCompositePrefix] = useState('');

  // Selective Column Sync on Upload (e.g. Exide MRP-only sheet preserves existing NDP!)
  const [syncFields, setSyncFields] = useState({
    description: true,
    ndp: true,
    mrp: true,
    gst: true,
    hsn: true,
    warranty: true,
    oldSku: true,
    customFields: true
  });

  // Inline Missing-Item Part Number Remap in Compare Step
  const [remapMissingTarget, setRemapMissingTarget] = useState(null); // { oldPartCode, newPartCodeInput }
  const [isRemappingMissingSku, setIsRemappingMissingSku] = useState(false);

  // Cost GST flag for MSP (Cost + GST) calculation during Master List import (no selling formula needed at upload!)
  const [ndpAlreadyInclGst, setNdpAlreadyInclGst] = useState(
    normalizePricingMode(currentSettings?.calculationMode) === 'NDP_INCL_GST'
  );

  // Regular Store List Choices (new products land in Master Catalog by default with MSP only)
  const [addNewToRegular, setAddNewToRegular] = useState(false);
  const [selectedNewRegularCodes, setSelectedNewRegularCodes] = useState(new Set());
  const [removeDiscontinuedFromRegular, setRemoveDiscontinuedFromRegular] = useState(true);
  const [keepDiscontinuedInCatalog, setKeepDiscontinuedInCatalog] = useState(true);

  // Existing Product Price Conflict Resolution: Set of partCodes where user chooses "Keep Previous Price"
  const [keepOldPriceCodes, setKeepOldPriceCodes] = useState(new Set());
  const [resetFixedPriceCodes, setResetFixedPriceCodes] = useState(new Set());

  const [compareSubTab, setCompareSubTab] = useState('changed'); // 'changed', 'fixed', 'new', 'unchanged', 'discontinued'
  const [demoLists, setDemoLists] = useState([]);
  const [savedTemplates, setSavedTemplates] = useState([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [showSaveTemplateBox, setShowSaveTemplateBox] = useState(false);
  const [templateNameInput, setTemplateNameInput] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);

  const loadUploadTemplates = () => {
    getUploadTemplatesApi()
      .then(res => {
        if (res?.success && Array.isArray(res.templates)) {
          setSavedTemplates(res.templates);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadUploadTemplates();
    checkDefaultSample().then(res => {
      if (res && res.exists) {
        setSampleAvailable(true);
        setSamplePath(res.path);
      }
    });

    fetchDemoFiles().then(res => {
      if (res && res.success && res.demos) {
        setDemoLists(res.demos);
      }
    }).catch(console.error);
  }, []);

  useEffect(() => {
    return () => {
      if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl);
    };
  }, [pdfBlobUrl]);

  const buildMappingConfig = (
    colMap,
    activeGstMode,
    activeCustomFieldMap = customFieldMap,
    activeAutoNdpPct = autoNdpDiscountPct,
    activeExtractionMode = extractionMode,
    activeColumnSplits = columnSplits,
    activeComposite = {
      enabled: useCompositePartCode,
      cols: compositeCols,
      separator: compositeSeparator,
      prefix: compositePrefix
    }
  ) => {
    const fixedSlab = activeGstMode.startsWith('FIXED:') ? activeGstMode.replace('FIXED:', '') : null;
    const discPct = Number(activeAutoNdpPct);
    const validCompositeCols = activeComposite?.enabled
      ? (activeComposite.cols || []).map(Number).filter(n => !Number.isNaN(n) && n >= 0)
      : [];
    return {
      columnMap: colMap,
      customFieldMap: activeCustomFieldMap,
      gstMode: fixedSlab ? 'CUSTOM_FIXED' : 'AUTO',
      defaultGst: fixedSlab,
      autoNdpDiscountPct: (!Number.isNaN(discPct) && discPct > 0 && discPct < 100) ? discPct : null,
      extractionMode: activeExtractionMode,
      columnSplits: activeColumnSplits,
      compositePartCodeCols: validCompositeCols.length >= 2 ? validCompositeCols : [],
      compositeSeparator: activeComposite?.separator ?? '-',
      compositePrefix: activeComposite?.prefix ?? ''
    };
  };

  const reparseWithMapping = async (
    nextColMap,
    nextGstMode = gstMode,
    nextCustomFieldMap = customFieldMap,
    nextAutoNdpPct = autoNdpDiscountPct,
    nextExtractionMode = extractionMode,
    nextColumnSplits = columnSplits,
    nextComposite = {
      enabled: useCompositePartCode,
      cols: compositeCols,
      separator: compositeSeparator,
      prefix: compositePrefix
    }
  ) => {
    if (!selectedFileOrPath && !isPastedSource) return;
    setIsRemapping(true);
    setErrorMsg('');
    try {
      const mappingConfig = buildMappingConfig(
        nextColMap,
        nextGstMode,
        nextCustomFieldMap,
        nextAutoNdpPct,
        nextExtractionMode,
        nextColumnSplits,
        nextComposite
      );
      const res = isPastedSource
        ? await parsePastedTableApi(pastedTextInput, mappingConfig)
        : isDemoFile
          ? await loadDemoFile(selectedFileOrPath, mappingConfig)
          : await parsePdfPreview(selectedFileOrPath, mappingConfig);
      if (res && res.success) {
        setParsedData(res);
        // When changing extractionMode or splitting a column (passing null map), adopt the fresh detected column indices
        if (!nextColMap) {
          const freshMap = { ...EMPTY_COLUMN_MAP, ...(res.appliedMapping || res.detectedMapping || {}) };
          setColumnMap(freshMap);
          setSyncFields(prev => ({
            ...prev,
            ndp: freshMap.ndp !== -1 || Boolean(nextAutoNdpPct),
            mrp: freshMap.mrp !== -1,
            warranty: freshMap.warranty !== -1,
            hsn: freshMap.hsn !== -1,
            oldSku: freshMap.oldSku !== -1
          }));
        }
      } else {
        throw new Error(res?.error || 'Failed to apply field mapping');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Error applying column mapping');
    } finally {
      setIsRemapping(false);
    }
  };

  const handleExtractionModeChange = (nextMode) => {
    setExtractionMode(nextMode);
    setColumnSplits([]);
    setPickedFileColIdx(null);
    reparseWithMapping(null, gstMode, customFieldMap, autoNdpDiscountPct, nextMode, []);
  };

  const handleSplitFileColumn = (colIdx, mode = 'FIRST_TOKEN') => {
    const nextSplits = [...columnSplits, { colIndex: Number(colIdx), mode }];
    setColumnSplits(nextSplits);
    setPickedFileColIdx(null);
    reparseWithMapping(null, gstMode, customFieldMap, autoNdpDiscountPct, extractionMode, nextSplits);
  };

  const handleResetColumnSplits = () => {
    setColumnSplits([]);
    setPickedFileColIdx(null);
    reparseWithMapping(null, gstMode, customFieldMap, autoNdpDiscountPct, extractionMode, []);
  };

  const handleColumnMapChange = (fieldKey, colValue) => {
    const numVal = Number(colValue);
    const nextMap = { ...columnMap, [fieldKey]: numVal };
    setColumnMap(nextMap);
    let nextGst = gstMode;
    if (fieldKey === 'gst') {
      nextGst = numVal !== -1 ? 'AUTO' : 'FIXED:0%';
      setGstMode(nextGst);
      setSyncFields(prev => ({ ...prev, gst: numVal !== -1 }));
    }
    if (['ndp', 'mrp', 'description', 'warranty', 'hsn', 'oldSku'].includes(fieldKey)) {
      setSyncFields(prev => ({
        ...prev,
        [fieldKey]: fieldKey === 'ndp' ? (numVal !== -1 || Boolean(autoNdpDiscountPct)) : numVal !== -1
      }));
    }
    reparseWithMapping(nextMap, nextGst, customFieldMap, autoNdpDiscountPct);
  };

  const handleCustomFieldMapChange = (customColId, colValue) => {
    const nextCustomMap = { ...customFieldMap, [customColId]: Number(colValue) };
    setCustomFieldMap(nextCustomMap);
    reparseWithMapping(columnMap, gstMode, nextCustomMap, autoNdpDiscountPct);
  };

  const handleDropOrAssignToAppCol = (targetKey, isCustom, fileColIdx) => {
    const idx = Number(fileColIdx);
    if (Number.isNaN(idx)) return;
    setDraggedFileColIdx(null);
    setDragOverAppColKey(null);
    setPickedFileColIdx(null);
    if (isCustom) {
      handleCustomFieldMapChange(targetKey, idx);
    } else {
      handleColumnMapChange(targetKey, idx);
    }
  };

  const handleCreateCustomColDuringUpload = (e) => {
    e.preventDefault();
    const label = newCustomColInput.trim();
    if (!label) return;
    const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const id = `custom_${slug || Date.now()}`;
    if (!uploadCustomCols.some(c => c.id === id)) {
      setUploadCustomCols(prev => [...prev, { id, label }]);
    }
    if (pickedFileColIdx !== null) {
      handleDropOrAssignToAppCol(id, true, pickedFileColIdx);
    }
    setNewCustomColInput('');
  };

  const handleGstOverrideChange = (nextGstMode) => {
    setGstMode(nextGstMode);
    const isNonZeroFixed = nextGstMode.startsWith('FIXED:') && nextGstMode !== 'FIXED:0%';
    const isMappedAuto = nextGstMode === 'AUTO' && columnMap.gst !== -1;
    if (isNonZeroFixed || isMappedAuto) {
      setSyncFields(prev => ({ ...prev, gst: true }));
    } else if (nextGstMode === 'FIXED:0%' && columnMap.gst === -1) {
      setSyncFields(prev => ({ ...prev, gst: false }));
    }
    reparseWithMapping(columnMap, nextGstMode, customFieldMap, autoNdpDiscountPct);
  };

  const handleAutoNdpDiscountChange = (val) => {
    setAutoNdpDiscountPct(val);
    setSyncFields(prev => ({ ...prev, ndp: columnMap.ndp !== -1 || Boolean(val) }));
    reparseWithMapping(columnMap, gstMode, customFieldMap, val);
  };

  const applyInitialSyncDefaultsFromResult = (res) => {
    const am = res?.appliedMapping || res?.detectedMapping || {};
    const hasGstCol = (am.gst ?? -1) !== -1;
    setGstMode(hasGstCol ? 'AUTO' : 'FIXED:0%');
    setSyncFields({
      description: (am.description ?? -1) !== -1,
      ndp: (am.ndp ?? -1) !== -1,
      mrp: (am.mrp ?? -1) !== -1,
      // Do NOT wipe existing product GST slabs to 0% when the uploaded file has no GST column
      gst: hasGstCol,
      hsn: (am.hsn ?? -1) !== -1,
      warranty: (am.warranty ?? -1) !== -1,
      oldSku: (am.oldSku ?? -1) !== -1,
      customFields: true
    });
    setUseCompositePartCode(false);
    setCompositeCols([
      (am.partCode ?? -1) !== -1 ? am.partCode : 0,
      (am.description ?? -1) !== -1 ? am.description : 1,
      -1
    ]);
  };

  const getHeaderSignature = (fileCols) =>
    (fileCols || []).map(c => String(c.name || '').trim().toLowerCase()).join('|');

  const applyTemplateObject = async (saved, sourceTarget = selectedFileOrPath, modeFlags = { isPasted: isPastedSource, isDemo: isDemoFile }) => {
    if (!saved || !saved.columnMap) return false;
    const nextMap = { ...EMPTY_COLUMN_MAP, ...saved.columnMap };
    const nextCustomMap = saved.customFieldMap || {};
    const nextGstMode = saved.gstMode || 'AUTO';
    const nextAutoDisc = saved.autoNdpDiscountPct !== undefined ? saved.autoNdpDiscountPct : '';
    const nextExtractMode = saved.extractionMode || 'AUTO';
    const nextSplits = Array.isArray(saved.columnSplits) ? saved.columnSplits : [];
    const nextComp = {
      enabled: Boolean(saved.useCompositePartCode),
      cols: Array.isArray(saved.compositeCols) ? saved.compositeCols : [-1, -1, -1],
      separator: saved.compositeSeparator ?? '-',
      prefix: saved.compositePrefix || ''
    };

    setColumnMap(nextMap);
    setCustomFieldMap(nextCustomMap);
    setGstMode(nextGstMode);
    setAutoNdpDiscountPct(nextAutoDisc);
    setExtractionMode(nextExtractMode);
    setColumnSplits(nextSplits);
    if (saved.uploadBrand) setUploadBrand(saved.uploadBrand);
    if (saved.customUploadBrand !== undefined) setCustomUploadBrand(saved.customUploadBrand);
    if (typeof saved.ndpAlreadyInclGst === 'boolean') setNdpAlreadyInclGst(saved.ndpAlreadyInclGst);
    if (saved.syncFields && typeof saved.syncFields === 'object') setSyncFields(prev => ({ ...prev, ...saved.syncFields }));
    setUseCompositePartCode(nextComp.enabled);
    setCompositeCols(nextComp.cols);
    setCompositeSeparator(nextComp.separator);
    setCompositePrefix(nextComp.prefix);
    setSelectedTemplateId(saved.id || '');
    setAppliedProfileLabel(saved.name || saved.label || saved.brand || saved.uploadBrand || 'Saved Template');

    if (sourceTarget || modeFlags?.isPasted) {
      setIsRemapping(true);
      try {
        const mappingConfig = buildMappingConfig(
          nextMap,
          nextGstMode,
          nextCustomMap,
          nextAutoDisc,
          nextExtractMode,
          nextSplits,
          nextComp
        );
        const updatedRes = modeFlags.isPasted
          ? await parsePastedTableApi(pastedTextInput, mappingConfig)
          : modeFlags.isDemo
            ? await loadDemoFile(sourceTarget, mappingConfig)
            : await parsePdfPreview(sourceTarget, mappingConfig);
        if (updatedRes && updatedRes.success) {
          setParsedData(updatedRes);
        }
      } finally {
        setIsRemapping(false);
      }
    }
    return true;
  };

  const tryApplySavedProfile = async (res, sourceTarget, modeFlags) => {
    try {
      const sig = getHeaderSignature(res?.fileColumns);
      if (!sig) return false;
      // 1. Prefer DB-synced Brand Upload Templates
      const dbMatch = savedTemplates.find(t => t.headerSignature && t.headerSignature === sig);
      if (dbMatch) {
        return await applyTemplateObject(dbMatch, sourceTarget, modeFlags);
      }
      // 2. Fallback to legacy localStorage profiles
      const store = JSON.parse(localStorage.getItem('ssm_upload_mapping_profiles_v1') || '{}');
      const saved = store[sig];
      if (!saved || !saved.columnMap) return false;
      return await applyTemplateObject(saved, sourceTarget, modeFlags);
    } catch {
      return false;
    }
  };

  const handleSaveMappingProfile = async () => {
    const activeBrandLabel = uploadBrand === 'CUSTOM' ? (customUploadBrand.trim() || 'Custom') : uploadBrand;
    const defaultName = templateNameInput.trim() || `${activeBrandLabel} Template`;
    setTemplateNameInput(defaultName);
    setShowSaveTemplateBox(true);
  };

  const handleConfirmSaveTemplate = async () => {
    const sig = getHeaderSignature(parsedData?.fileColumns);
    const activeBrandLabel = uploadBrand === 'CUSTOM' ? (customUploadBrand.trim() || 'Custom') : uploadBrand;
    const name = templateNameInput.trim() || `${activeBrandLabel} Template`;
    setSavingTemplate(true);
    try {
      const res = await saveUploadTemplateApi({
        name,
        headerSignature: sig,
        brand: activeBrandLabel,
        uploadBrand,
        customUploadBrand,
        columnMap,
        customFieldMap,
        gstMode,
        ndpAlreadyInclGst,
        autoNdpDiscountPct,
        extractionMode,
        columnSplits,
        syncFields,
        useCompositePartCode,
        compositeCols,
        compositeSeparator,
        compositePrefix
      });
      if (res?.success) {
        setSavedTemplates(res.templates || []);
        setSelectedTemplateId(res.template?.id || '');
        setAppliedProfileLabel(name);
        setShowSaveTemplateBox(false);
        setSavedProfileMsg(`Saved brand template "${name}" to database!`);
        setTimeout(() => setSavedProfileMsg(''), 3500);
      }
    } catch (err) {
      alert('Could not save template: ' + err.message);
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleDeleteTemplate = async (id, label) => {
    if (!id) return;
    if (!window.confirm(`Delete saved upload template "${label || 'this template'}"?`)) return;
    try {
      const res = await deleteUploadTemplateApi(id);
      if (res?.success) {
        setSavedTemplates(res.templates || []);
        if (selectedTemplateId === id) {
          setSelectedTemplateId('');
          setAppliedProfileLabel('');
        }
      }
    } catch (err) {
      alert('Could not delete template: ' + err.message);
    }
  };

  const handleResetAutoMapping = () => {
    const autoMap = parsedData?.detectedMapping || EMPTY_COLUMN_MAP;
    const defaultGst = (autoMap.gst ?? -1) !== -1 ? 'AUTO' : 'FIXED:0%';
    setColumnMap(autoMap);
    setCustomFieldMap({});
    setGstMode(defaultGst);
    setAutoNdpDiscountPct('');
    setExtractionMode('AUTO');
    setColumnSplits([]);
    setAppliedProfileLabel('');
    setPreviewSearch('');
    setPickedFileColIdx(null);
    reparseWithMapping(autoMap, defaultGst, {}, '', 'AUTO', []);
  };

  const detectBrandHintFromResult = (res, fileOrName) => {
    const label = String(typeof fileOrName === 'string' ? fileOrName : fileOrName?.name || res?.metadata?.filename || '').toLowerCase();
    if (label.includes('exide')) setUploadBrand('Exide');
    else if (label.includes('amaron')) setUploadBrand('Amaron');
    else if (label.includes('bosch')) setUploadBrand('Bosch');
    else if (label.includes('mahindra')) setUploadBrand('Mahindra');
    else if (label.includes('bajaj')) setUploadBrand('Bajaj');
  };

  const handleParsePastedTable = async () => {
    if (!pastedTextInput.trim()) return;
    setIsPastedSource(true);
    setIsDemoFile(false);
    setLeftPaneTab('grid');
    setPdfBlobUrl(null);
    setSelectedFileOrPath('PASTE');
    setErrorMsg('');
    setStep('parsing');
    try {
      const res = await parsePastedTableApi(pastedTextInput);
      if (res && res.success) {
        setParsedData(res);
        setColumnMap({ ...EMPTY_COLUMN_MAP, ...(res.appliedMapping || res.detectedMapping || {}) });
        applyInitialSyncDefaultsFromResult(res);
        setCustomFieldMap({});
        setAutoNdpDiscountPct('');
        setExtractionMode('AUTO');
        setColumnSplits([]);
        setShowFixColumns(false);
        setAppliedProfileLabel('');
        setPreviewSearch('');
        setPickedFileColIdx(null);
        await tryApplySavedProfile(res, 'PASTE', { isPasted: true, isDemo: false });
        setStep('mapping');
      } else {
        throw new Error(res?.error || 'Could not parse pasted text');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Error parsing pasted table data');
      setStep('select');
    }
  };

  const handleLoadDemo = async (filename) => {
    setSelectedFileOrPath(filename);
    setIsDemoFile(true);
    setIsPastedSource(false);
    setLeftPaneTab('grid');
    setPdfBlobUrl(null);
    setErrorMsg('');
    setStep('parsing');
    try {
      const res = await loadDemoFile(filename);
      if (res && res.success) {
        setParsedData(res);
        setColumnMap({ ...EMPTY_COLUMN_MAP, ...(res.appliedMapping || res.detectedMapping || {}) });
        applyInitialSyncDefaultsFromResult(res);
        setCustomFieldMap({});
        setAutoNdpDiscountPct('');
        setExtractionMode('AUTO');
        setColumnSplits([]);
        setShowFixColumns(false);
        setAppliedProfileLabel('');
        setPreviewSearch('');
        setPickedFileColIdx(null);
        detectBrandHintFromResult(res, filename);
        await tryApplySavedProfile(res, filename, { isPasted: false, isDemo: true });
        setStep('mapping');
      } else {
        throw new Error(res.error || 'Failed to parse demo file');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Error loading demo file');
      setStep('select');
    }
  };

  const handleNativeBrowse = async () => {
    if (window.electronAPI?.openFileDialog) {
      const filePath = await window.electronAPI.openFileDialog();
      if (filePath) {
        setSelectedFileOrPath(filePath);
        setIsDemoFile(false);
        setIsPastedSource(false);
        setLeftPaneTab('grid');
        setPdfBlobUrl(null);
        processPdfFile(filePath);
      }
    } else {
      document.getElementById('web-file-input')?.click();
    }
  };

  const handleWebFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFileOrPath(file);
      setIsDemoFile(false);
      setIsPastedSource(false);
      setLeftPaneTab('grid');
      if (file.name.toLowerCase().endsWith('.pdf')) {
        setPdfBlobUrl(URL.createObjectURL(file));
      } else {
        setPdfBlobUrl(null);
      }
      processPdfFile(file);
    }
  };

  const handleSampleClick = () => {
    if (samplePath) {
      setSelectedFileOrPath(samplePath);
      setIsDemoFile(false);
      setIsPastedSource(false);
      setLeftPaneTab('grid');
      setPdfBlobUrl(null);
      processPdfFile(samplePath);
    }
  };

  const processPdfFile = async (fileOrPath, mappingConfig = null) => {
    setErrorMsg('');
    setStep('parsing');
    try {
      const res = await parsePdfPreview(fileOrPath, mappingConfig);
      if (res && res.success) {
        setParsedData(res);
        setColumnMap({ ...EMPTY_COLUMN_MAP, ...(res.appliedMapping || res.detectedMapping || {}) });
        applyInitialSyncDefaultsFromResult(res);
        setCustomFieldMap({});
        setAutoNdpDiscountPct('');
        setExtractionMode('AUTO');
        setColumnSplits([]);
        setShowFixColumns(false);
        setAppliedProfileLabel('');
        setPreviewSearch('');
        setPickedFileColIdx(null);
        detectBrandHintFromResult(res, fileOrPath);
        if (!mappingConfig) {
          await tryApplySavedProfile(res, fileOrPath, { isPasted: false, isDemo: false });
        }
        setStep('mapping');
      } else {
        throw new Error(res.error || 'Failed to parse document');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Error reading supplier list.');
      setStep('select');
    }
  };

  const handleProceedToComparison = async () => {
    setErrorMsg('');
    setStep('comparing');
    try {
      const mappingConfig = buildMappingConfig(columnMap, gstMode, customFieldMap, autoNdpDiscountPct);
      let activeItems = parsedData.items;
      const reParsed = isPastedSource
        ? await parsePastedTableApi(pastedTextInput, mappingConfig)
        : isDemoFile
          ? await loadDemoFile(selectedFileOrPath, mappingConfig)
          : await parsePdfPreview(selectedFileOrPath, mappingConfig);
      if (reParsed && reParsed.success) {
        setParsedData(reParsed);
        activeItems = reParsed.items;
      }

      const targetBrand = uploadBrand === 'CUSTOM' ? (customUploadBrand.trim() || 'Custom') : uploadBrand;
      const compRes = await compareUploadApi(activeItems, targetBrand, syncFields, ndpAlreadyInclGst);
      if (compRes && compRes.success) {
        setComparison(compRes);
        setSelectedNewRegularCodes(new Set());
        // Default: update prices unless item has a fixed custom override, in which case pre-check Keep Old Price!
        const defaultKeepOld = new Set(
          (compRes.priceChangedProducts || [])
            .filter(p => p.existingOverride && (p.existingOverride.mode === 'FIXED_PRICE' || p.existingOverride.mode === 'FIXED_PROFIT'))
            .map(p => p.partCode)
        );
        setKeepOldPriceCodes(defaultKeepOld);
        setResetFixedPriceCodes(new Set());

        // Focus on fixed alerts if present, or changed tab if existing items have price updates
        if (compRes.fixedPriceAlertsCount > 0) setCompareSubTab('fixed');
        else if (compRes.priceChangedProducts?.length > 0) setCompareSubTab('changed');
        else if (compRes.newProducts?.length > 0) setCompareSubTab('new');
        else setCompareSubTab('unchanged');

        setStep('compare');
      } else {
        throw new Error('Comparison failed');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Error comparing with current price list');
      setStep('mapping');
    }
  };

  const handleToggleSelectNewCode = (code) => {
    const next = new Set(selectedNewRegularCodes);
    if (next.has(code)) next.delete(code);
    else next.add(code);
    setSelectedNewRegularCodes(next);
  };

  const handleToggleAllNew = () => {
    if (!comparison) return;
    if (selectedNewRegularCodes.size === comparison.newProducts.length) {
      setSelectedNewRegularCodes(new Set());
    } else {
      setSelectedNewRegularCodes(new Set(comparison.newProducts.map(p => p.partCode)));
    }
  };

  const toggleKeepOldPrice = (partCode) => {
    const next = new Set(keepOldPriceCodes);
    if (next.has(partCode)) next.delete(partCode);
    else next.add(partCode);
    setKeepOldPriceCodes(next);
  };

  const toggleResetFixedPrice = (partCode) => {
    const next = new Set(resetFixedPriceCodes);
    if (next.has(partCode)) next.delete(partCode);
    else next.add(partCode);
    setResetFixedPriceCodes(next);
  };

  const applyCompositeSettings = (enabled, cols = compositeCols, sep = compositeSeparator, pref = compositePrefix) => {
    setUseCompositePartCode(enabled);
    setCompositeCols(cols);
    setCompositeSeparator(sep);
    setCompositePrefix(pref);
    reparseWithMapping(columnMap, gstMode, customFieldMap, autoNdpDiscountPct, extractionMode, columnSplits, {
      enabled,
      cols,
      separator: sep,
      prefix: pref
    });
  };

  const handleConfirmRemapMissingSku = async () => {
    if (!remapMissingTarget) return;
    const oldCode = remapMissingTarget.oldPartCode;
    const newCode = remapMissingTarget.newPartCodeInput.trim().toUpperCase();
    if (!newCode || newCode === oldCode) {
      setRemapMissingTarget(null);
      return;
    }
    setIsRemappingMissingSku(true);
    try {
      // updateItemDetailsApi already renames the SKU and records partReplacements + partHistoryRecords with old NDP/MRP
      await updateItemDetailsApi(oldCode, { newPartCode: newCode });
      setRemapMissingTarget(null);
      const targetBrand = uploadBrand === 'CUSTOM' ? (customUploadBrand.trim() || 'Custom') : uploadBrand;
      const compRes = await compareUploadApi(parsedData?.items || [], targetBrand, syncFields, ndpAlreadyInclGst);
      if (compRes && compRes.success) {
        setComparison(compRes);
        const validChangedCodes = new Set((compRes.priceChangedProducts || []).map(p => p.partCode));
        setKeepOldPriceCodes(prev => new Set([...prev].filter(c => validChangedCodes.has(c))));
        setResetFixedPriceCodes(prev => new Set([...prev].filter(c => validChangedCodes.has(c))));
      }
      if (onImportSuccess) {
        // Note: onImportSuccess closes modal in App.jsx — don't call it here! Catalog will reload cleanly on final import.
      }
    } catch (err) {
      alert('Failed to rename part number: ' + err.message);
    } finally {
      setIsRemappingMissingSku(false);
    }
  };

  const handleConfirmImport = async () => {
    setStep('importing');
    try {
      const targetBrand = uploadBrand === 'CUSTOM' ? (customUploadBrand.trim() || 'Custom') : uploadBrand;

      const options = {
        addNewToRegular: addNewToRegular && selectedNewRegularCodes.size > 0 && selectedNewRegularCodes.size === comparison?.newProducts?.length,
        selectedNewRegularCodes: Array.from(selectedNewRegularCodes),
        removeDiscontinuedFromRegular,
        keepDiscontinuedInCatalog,
        keepExistingPriceCodes: Array.from(keepOldPriceCodes),
        resetFixedPriceCodes: Array.from(resetFixedPriceCodes),
        ndpIncludesGst: ndpAlreadyInclGst,
        newCustomColumns: uploadCustomCols,
        syncFields,
        brand: targetBrand,
        effectiveFrom: effectiveFromDate.trim()
      };

      const res = await ingestPdfData(parsedData, currentSettings, options);
      if (res && res.success) {
        setImportResult(res.result);
        setStep('success');
        if (onImportSuccess) {
          onImportSuccess(res.result);
        }
      } else {
        throw new Error(res.error || 'Import failed');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Error saving price list to catalog');
      setStep('compare');
    }
  };

  const resolvedTargetBrand = uploadBrand === 'CUSTOM' ? (customUploadBrand.trim() || 'Custom') : uploadBrand;
  const pdfVisualPreviewUrl = pdfBlobUrl || (
    String(parsedData?.metadata?.filename || selectedFileOrPath || '').toLowerCase().endsWith('.pdf')
      ? getPreviewSourceUrl(selectedFileOrPath, isDemoFile)
      : null
  );

  return (
    <div {...backdropCloseProps(() => { if (step !== 'parsing' && step !== 'importing') onClose(); })} role="dialog" aria-modal="true" aria-label="Upload Supplier Price List" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-4 animate-pop">
      <div className={`bg-white rounded-3xl shadow-elevated border border-slate-200/90 w-full overflow-hidden flex flex-col max-h-[94vh] ${
        step === 'mapping' ? 'max-w-[96vw] xl:max-w-7xl' : 'max-w-4xl'
      }`}>
        
        {/* Header */}
        <div className="px-6 py-4.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <UploadCloud className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">Upload Supplier Price List</h2>
              <p className="text-xs text-slate-500">
                Saves to separate Uploaded Lists DB • Side-by-side price approval • Old SKU auto-merge
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-xl hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          
          {errorMsg && (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-start gap-3 text-red-900 text-xs font-bold">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div>
                <strong className="block">Notice:</strong>
                {errorMsg}
              </div>
            </div>
          )}

          {/* STEP 1: Select File */}
          {step === 'select' && (
            <div className="space-y-5">
              <input 
                id="web-file-input" 
                type="file" 
                accept=".pdf,.xlsx,.xls,.csv" 
                onChange={handleWebFileSelect} 
                className="hidden" 
              />

              <div 
                onClick={handleNativeBrowse}
                className="border-2 border-dashed border-blue-200 hover:border-blue-500 bg-blue-50/20 hover:bg-blue-50/50 rounded-3xl p-8 text-center cursor-pointer transition flex flex-col items-center justify-center group shadow-2xs"
              >
                <div className="w-14 h-14 bg-blue-100 group-hover:bg-blue-200 text-blue-600 rounded-2xl flex items-center justify-center mb-3 transition shadow-xs">
                  <UploadCloud className="w-7 h-7" />
                </div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Click to Browse Supplier Price List
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-sm">
                  Supports <strong>PDF (.pdf)</strong>, <strong>Excel (.xlsx, .xls)</strong>, and <strong>CSV (.csv)</strong> files (auto-detects Old SKU column if present).
                </p>
                <button
                  type="button"
                  className="mt-4 px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-xl shadow-xs transition text-xs flex items-center gap-2 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" /> Select PDF / Excel / CSV
                </button>
              </div>

              {/* Saved Brand Upload Templates Strip */}
              {savedTemplates.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                      <BookmarkCheck className="w-4 h-4 text-emerald-700" />
                      <span>Saved Brand Upload Templates ({savedTemplates.length})</span>
                    </div>
                    <span className="text-[11px] text-slate-500">Auto-applied when matching sheet is dropped</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {savedTemplates.map(tpl => (
                      <div
                        key={tpl.id}
                        className="inline-flex items-center gap-2 bg-emerald-50/70 border border-emerald-200 rounded-xl pl-3 pr-1.5 py-1.5"
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-emerald-950">{tpl.name}</span>
                          <span className="ml-1.5 text-[11px] font-mono text-emerald-800">
                            {tpl.ndpAlreadyInclGst ? 'Incl. GST' : 'Excl. GST'}
                            {String(tpl.gstMode || '').startsWith('FIXED:') ? ` • ${tpl.gstMode.replace('FIXED:', '')}` : ''}
                            {tpl.useCompositePartCode ? ' • Auto-Key' : ''}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteTemplate(tpl.id, tpl.name)}
                          aria-label={`Delete template ${tpl.name}`}
                          title="Delete template"
                          className="p-1 text-emerald-700/70 hover:text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Effective From Date input asked during Upload */}
              <div className="bg-indigo-50/60 border border-indigo-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-indigo-600 shrink-0" />
                  <div>
                    <div className="font-extrabold text-indigo-950">List Effective From Date</div>
                    <div className="text-[11px] text-indigo-700">
                      Official supplier price list effective date (e.g. type <span className="font-mono font-bold">11122026</span> → <span className="font-mono font-bold">11/12/2026</span>)
                    </div>
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="DD/MM/YYYY"
                  value={effectiveFromDate}
                  onChange={(e) => setEffectiveFromDate(prev => formatTypedDate(e.target.value, prev))}
                  className="w-36 bg-white border border-indigo-300 rounded-xl px-3 py-1.5 font-mono font-bold text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>

              {/* Paste Copied Table Option */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-slate-800">
                    <ClipboardPaste className="w-4 h-4 text-purple-600" />
                    <span>Or Paste Copied Rate Table (from Exide PDF / Excel / WhatsApp)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPasteBox(v => !v)}
                    className="px-3 py-1 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg font-bold text-slate-700 cursor-pointer"
                  >
                    {showPasteBox ? 'Hide' : 'Paste Table Data'}
                  </button>
                </div>

                {showPasteBox && (
                  <div className="space-y-2 pt-1">
                    <textarea
                      rows={4}
                      placeholder="Select rows in PDF or Excel, press Ctrl+C, then Ctrl+V here..."
                      value={pastedTextInput}
                      onChange={(e) => setPastedTextInput(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl p-2.5 font-mono text-[11px] text-slate-800 focus:outline-none focus:border-blue-600"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleParsePastedTable}
                        disabled={!pastedTextInput.trim()}
                        className="px-4 py-1.5 bg-purple-600 hover:bg-purple-700 disabled:opacity-40 text-white font-bold rounded-xl cursor-pointer"
                      >
                        Parse Pasted Rows →
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {demoLists.length > 0 && (
                <div className="bg-slate-50/80 border border-slate-200/90 rounded-2xl p-4.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-blue-600" />
                      <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                        Quick-Test Demo Lists
                      </h4>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {demoLists.map(d => (
                      <div key={d.id} className="bg-white border border-slate-200/90 rounded-xl p-3 flex flex-col justify-between gap-2.5">
                        <div>
                          <div className="text-xs font-bold text-slate-900">{d.title}</div>
                          <p className="text-[11px] text-slate-500 mt-0.5">{d.scenario}</p>
                        </div>
                        <div className="flex items-center gap-1.5 pt-1 border-t border-slate-100">
                          <button type="button" onClick={() => handleLoadDemo(d.filename)} className="flex-1 py-1 px-2.5 bg-blue-50 hover:bg-blue-600 hover:text-white text-blue-700 text-[11px] font-bold rounded-lg transition cursor-pointer">
                            ▶ Excel (.xlsx)
                          </button>
                          <button type="button" onClick={() => handleLoadDemo(d.pdfFilename)} className="flex-1 py-1 px-2.5 bg-slate-100 hover:bg-blue-600 hover:text-white text-slate-700 text-[11px] font-bold rounded-lg transition cursor-pointer">
                            ▶ PDF (.pdf)
                          </button>
                          <a href={getDownloadDemoUrl(d.filename)} download={d.filename} className="p-1 text-slate-400 hover:text-slate-700 rounded-lg">
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {sampleAvailable && (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Original Supplier PDF:</div>
                    <div className="text-xs font-bold text-slate-900">MG INDIA SPARE PARTS PRICE LIST 02.07.2026.pdf</div>
                  </div>
                  <button type="button" onClick={handleSampleClick} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer">
                    Load Original PDF
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Parsing / Comparing / Saving Spinner */}
          {(step === 'parsing' || step === 'importing' || step === 'comparing') && (
            <div className="py-20 text-center space-y-3">
              <RefreshCw className="w-10 h-10 text-blue-600 animate-spin mx-auto" />
              <h3 className="text-base font-extrabold text-slate-900">
                {step === 'parsing' ? 'Analyzing Supplier File...' :
                 step === 'comparing' ? 'Comparing Against Existing Catalog...' :
                 'Archiving List & Updating Catalog...'}
              </h3>
            </div>
          )}

          {/* STEP 2: Side-by-Side Visual PDF / Excel -> Application Column Drag-Drop Workbench */}
          {step === 'mapping' && parsedData && (() => {
            const fileCols = parsedData.fileColumns || [];
            const fileColByIdx = new Map(fileCols.map(c => [c.index, c]));
            const appTargets = [
              { key: 'partCode', label: 'Part Code / SKU', required: true, isCustom: false },
              { key: 'description', label: 'Description', required: false, isCustom: false },
              { key: 'warranty', label: 'Warranty', required: false, isCustom: false },
              { key: 'ndp', label: 'NDP (Cost ₹)', required: false, isCustom: false },
              { key: 'mrp', label: 'Retail MRP (₹)', required: true, isCustom: false },
              { key: 'gst', label: 'GST %', required: false, isCustom: false },
              { key: 'hsn', label: 'HSN Code', required: false, isCustom: false },
              { key: 'oldSku', label: 'Old SKU', required: false, isCustom: false },
              ...uploadCustomCols.map(c => ({ key: c.id, label: c.label, required: false, isCustom: true }))
            ];

            const mappedTargetsForFileCol = (idx) => {
              const labels = [];
              appTargets.forEach(t => {
                const cur = t.isCustom ? customFieldMap[t.key] : columnMap[t.key];
                if (Number(cur) === idx) labels.push(t.label);
              });
              return labels;
            };

            const rawPreviewRows = parsedData.rawRowsSample || [];
            const rightPreviewRows = parsedData.sampleItems || parsedData.items.slice(0, 40);
            const qPrev = previewSearch.trim().toLowerCase();
            const filteredRawRows = qPrev
              ? rawPreviewRows.filter(r => r.some(c => String(c || '').toLowerCase().includes(qPrev)))
              : rawPreviewRows;
            const filteredRightRows = qPrev
              ? rightPreviewRows.filter(row =>
                  `${row.partCode} ${row.description} ${row.warranty || ''} ${row.ndp} ${row.mrp}`.toLowerCase().includes(qPrev)
                )
              : rightPreviewRows;

            return (
              <div className="space-y-4">
                {/* Clean Top Bar: Header Matching + Optional Fix Columns Toggle */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Step 1 of 2: Match Sheet Headers to Your App Table
                    </h3>
                    <p className="text-xs text-slate-500">
                      Pick which column from <strong>{parsedData.metadata?.filename || 'your file'}</strong> fills each field below, then verify the live preview.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {isRemapping && (
                      <span className="text-[11px] font-bold text-blue-600 flex items-center gap-1">
                        <RefreshCw className="w-3 h-3 animate-spin" /> Updating...
                      </span>
                    )}
                    {appliedProfileLabel && (
                      <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                        ✓ Saved Layout: {appliedProfileLabel}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowFixColumns(s => !s)}
                      className={`px-2.5 py-1 text-[11px] font-bold rounded-lg border cursor-pointer transition ${
                        showFixColumns
                          ? 'bg-amber-600 text-white border-amber-700'
                          : 'text-amber-900 bg-amber-50 hover:bg-amber-100 border-amber-200'
                      }`}
                    >
                      {showFixColumns ? 'Hide Fix Columns Tools' : 'Columns look wrong? Fix columns'}
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveMappingProfile}
                      className="px-2.5 py-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer flex items-center gap-1"
                      title="Save column mapping, GST & brand settings as a reusable template"
                    >
                      <BookmarkCheck className="w-3.5 h-3.5" />
                      <span>Save as Template</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleResetAutoMapping}
                      className="px-2.5 py-1 text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer"
                    >
                      Reset
                    </button>
                    <span className="text-xs font-mono font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200">
                      {parsedData.items.length.toLocaleString('en-IN')} rows
                    </span>
                  </div>
                </div>

                {/* Reusable Brand Upload Templates Bar */}
                {(savedTemplates.length > 0 || showSaveTemplateBox) && (
                  <div className="bg-emerald-50/50 border border-emerald-200 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                    {savedTemplates.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-emerald-950 flex items-center gap-1">
                          <BookmarkCheck className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Apply Template:</span>
                        </span>
                        <select
                          value={selectedTemplateId}
                          onChange={(e) => {
                            const id = e.target.value;
                            const found = savedTemplates.find(t => t.id === id);
                            if (found) applyTemplateObject(found);
                            else setSelectedTemplateId('');
                          }}
                          className="px-2.5 py-1.5 bg-white border border-emerald-300 rounded-xl font-bold text-emerald-950 text-xs"
                        >
                          <option value="">-- Select Saved Brand Template --</option>
                          {savedTemplates.map(t => (
                            <option key={t.id} value={t.id}>
                              {t.name} ({t.ndpAlreadyInclGst ? 'Incl. GST' : 'Excl. GST'}{String(t.gstMode || '').startsWith('FIXED:') ? `, ${t.gstMode.replace('FIXED:', '')}` : ''})
                            </option>
                          ))}
                        </select>
                        {selectedTemplateId && (
                          <button
                            type="button"
                            onClick={() => {
                              const found = savedTemplates.find(t => t.id === selectedTemplateId);
                              handleDeleteTemplate(selectedTemplateId, found?.name);
                            }}
                            className="p-1.5 text-red-700 hover:bg-red-50 rounded-lg border border-red-200 cursor-pointer"
                            title="Delete selected template"
                            aria-label="Delete selected template"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}

                    {showSaveTemplateBox && (
                      <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
                        <input
                          type="text"
                          value={templateNameInput}
                          onChange={(e) => setTemplateNameInput(e.target.value)}
                          placeholder="e.g. BKT — Hindustan Abhikaran"
                          className="px-3 py-1.5 bg-white border border-emerald-400 rounded-xl text-xs font-bold text-slate-900 min-w-[220px]"
                        />
                        <button
                          type="button"
                          disabled={savingTemplate || !templateNameInput.trim()}
                          onClick={handleConfirmSaveTemplate}
                          className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs cursor-pointer disabled:opacity-50"
                        >
                          {savingTemplate ? 'Saving...' : 'Save Template'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowSaveTemplateBox(false)}
                          className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-xl font-semibold text-slate-600 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {savedProfileMsg && (
                  <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold px-3 py-2 rounded-xl flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>{savedProfileMsg}</span>
                  </div>
                )}

                {/* TOP MISTAKE-PROOF SETUP: Brand, GST Basis & Update Columns asked FIRST */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {/* Brand Selector */}
                  <div className="p-3.5 bg-blue-50/40 border border-blue-200 rounded-2xl space-y-1.5">
                    <label className="font-extrabold text-slate-900 flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-blue-600" />
                      <span>Brand Category:</span>
                    </label>
                    <select
                      value={uploadBrand}
                      onChange={(e) => setUploadBrand(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 font-bold text-slate-800"
                    >
                      {Array.from(new Set(['MG India', 'Exide', 'Amaron', 'Bajaj', 'Bosch', 'Mahindra', 'Tractor Implements', 'Tata', ...existingBrands])).sort().map(b => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                      <option value="CUSTOM">+ Custom Brand Name...</option>
                    </select>
                    {uploadBrand === 'CUSTOM' && (
                      <input
                        type="text"
                        placeholder="Type custom brand"
                        value={customUploadBrand}
                        onChange={(e) => setCustomUploadBrand(e.target.value)}
                        className="w-full bg-white border border-blue-400 rounded-xl px-2.5 py-1.5 font-medium text-slate-800"
                      />
                    )}
                    <p className="text-[11px] text-slate-500 leading-snug pt-0.5">
                      Master Catalog computes <strong>MSP (Cost + GST)</strong> only. Existing <strong>Regular Store</strong> items automatically recalculate Selling Price using the new NDP.
                    </p>
                  </div>

                  {/* Sheet GST Slab Selector & Cost Tax Basis */}
                  <div className={`p-3.5 rounded-2xl space-y-2 border ${
                    columnMap.gst === -1 && gstMode === 'FIXED:0%'
                      ? 'bg-amber-50/70 border-amber-400'
                      : 'bg-slate-50 border-slate-200'
                  }`}>
                    <label className="font-extrabold text-slate-900 flex items-center justify-between gap-1">
                      <span>GST % for Uploaded List:</span>
                      {columnMap.gst === -1 && (
                        <span className="text-[11px] font-bold text-amber-900 bg-amber-200/80 px-2 py-0.5 rounded-lg">
                          No GST col — confirm!
                        </span>
                      )}
                    </label>
                    <select
                      value={gstMode}
                      onChange={(e) => handleGstOverrideChange(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 font-bold text-slate-800"
                    >
                      {columnMap.gst !== -1 && (
                        <option value="AUTO">Use GST Column From Sheet</option>
                      )}
                      <option value="FIXED:0%">0% — None / Not Applied</option>
                      {taxSlabs.filter(s => s !== '0%').map(slab => (
                        <option key={slab} value={`FIXED:${slab}`}>
                          Apply {slab} GST to All Rows
                        </option>
                      ))}
                    </select>
                    <label className="flex items-start gap-2 text-[11px] font-semibold text-blue-900 bg-blue-50/80 border border-blue-200 rounded-xl px-2.5 py-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ndpAlreadyInclGst}
                        onChange={(e) => setNdpAlreadyInclGst(e.target.checked)}
                        className="mt-0.5 cursor-pointer"
                      />
                      <span>
                        Imported NDP / Dealer Price <strong>already includes GST</strong> (so MSP = NDP without adding GST again)
                      </span>
                    </label>
                  </div>
                </div>

                {/* Selective Column Sync Options (Prevents MRP-only list from zeroing NDP!) */}
                <div className="bg-amber-50/50 border border-amber-200 rounded-2xl p-3.5 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-amber-950">
                      Which Columns Should Update Existing Products?
                    </span>
                    {!syncFields.ndp && (
                      <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg">
                        ✓ Existing NDP values will be preserved (not reset to ₹0)
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { key: 'mrp', label: 'MRP' },
                      { key: 'ndp', label: 'NDP (Cost ₹)' },
                      { key: 'description', label: 'Description' },
                      { key: 'gst', label: 'GST %' },
                      { key: 'hsn', label: 'HSN Code' },
                      { key: 'warranty', label: 'Warranty' },
                      { key: 'oldSku', label: 'Old SKU' }
                    ].map(f => (
                      <label
                        key={f.key}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-bold text-[11px] cursor-pointer transition ${
                          syncFields[f.key]
                            ? 'bg-white border-emerald-400 text-emerald-950 shadow-2xs'
                            : 'bg-slate-100 border-slate-200 text-slate-500'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(syncFields[f.key])}
                          onChange={(e) => setSyncFields(prev => ({ ...prev, [f.key]: e.target.checked }))}
                          className="cursor-pointer"
                        />
                        <span>{f.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* SIMPLE HEADER-TO-FIELD MAPPER CARDS */}
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
                  {(() => {
                    const isMappedTarget = (t) => {
                      const idx = Number(t.isCustom ? customFieldMap[t.key] : columnMap[t.key]);
                      return !Number.isNaN(idx) && idx >= 0;
                    };
                    const visibleTargets = showUnmappedFields
                      ? appTargets
                      : appTargets.filter(t => t.required || isMappedTarget(t));
                    const hiddenCount = appTargets.length - appTargets.filter(t => t.required || isMappedTarget(t)).length;

                    return (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="font-extrabold text-slate-800 uppercase tracking-wider">
                            1. Match Imported Sheet Headers ({fileCols.length} columns found)
                          </span>
                          {hiddenCount > 0 && (
                            <button
                              type="button"
                              onClick={() => setShowUnmappedFields(v => !v)}
                              className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold cursor-pointer"
                            >
                              {showUnmappedFields
                                ? 'Hide not-included fields'
                                : `+ Show ${hiddenCount} not-included field${hiddenCount === 1 ? '' : 's'}`}
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                          {visibleTargets.map((target) => {
                            const mappedIdx = Number(target.isCustom ? customFieldMap[target.key] : columnMap[target.key]);
                            const hasMapped = !Number.isNaN(mappedIdx) && mappedIdx >= 0;
                            return (
                              <div
                                key={target.key}
                                className={`p-2 rounded-xl border bg-white transition ${
                                  hasMapped ? 'border-emerald-300 shadow-2xs' : 'border-slate-200'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1 mb-1">
                                  <span className="font-extrabold text-[11px] text-slate-900 truncate">
                                    {target.label}{target.required ? ' *' : ''}
                                  </span>
                                  {hasMapped && (
                                    <button
                                      type="button"
                                      onClick={() => handleDropOrAssignToAppCol(target.key, target.isCustom, -1)}
                                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                                      title="Clear"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                                <select
                                  aria-label={target.label}
                                  value={hasMapped ? mappedIdx : -1}
                                  onChange={(e) => handleDropOrAssignToAppCol(target.key, target.isCustom, e.target.value)}
                                  className={`w-full rounded-lg px-2 py-1 text-[11px] font-semibold border focus:outline-none ${
                                    hasMapped
                                      ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950'
                                      : 'bg-slate-50 border-slate-200 text-slate-500'
                                  }`}
                                >
                                  <option value={-1}>— Not included —</option>
                                  {fileCols.map(fc => (
                                    <option key={fc.index} value={fc.index}>
                                      {fc.name}{fc.sample ? ` (e.g. ${fc.sample.slice(0, 22)})` : ''}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    );
                  })()}

                  {/* Composite Part Code Option (hidden unless "Fix columns" is open or already enabled) */}
                  {(showFixColumns || useCompositePartCode) && (
                    <div className="pt-2 border-t border-slate-200/80 space-y-2 text-xs">
                      <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={useCompositePartCode}
                          onChange={(e) => applyCompositeSettings(e.target.checked)}
                          className="rounded text-blue-600 cursor-pointer"
                        />
                        <span>No single Part # column? Build Composite Part Number (combine 2–3 columns, e.g. Tyre Size + Pattern)</span>
                      </label>

                      {useCompositePartCode && (
                        <div className="bg-white border border-blue-200 rounded-xl p-3 grid grid-cols-1 sm:grid-cols-5 gap-2 items-end">
                          {[0, 1, 2].map((slotIdx) => (
                            <div key={slotIdx} className="space-y-1">
                              <label className="text-[11px] font-bold text-slate-600 uppercase block">
                                Part {slotIdx + 1}{slotIdx < 2 ? ' *' : ' (Optional)'}
                              </label>
                              <select
                                value={compositeCols[slotIdx] ?? -1}
                                onChange={(e) => {
                                  const next = [...compositeCols];
                                  next[slotIdx] = Number(e.target.value);
                                  applyCompositeSettings(true, next, compositeSeparator, compositePrefix);
                                }}
                                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-[11px] font-semibold"
                              >
                                <option value={-1}>— None —</option>
                                {fileCols.map(fc => (
                                  <option key={fc.index} value={fc.index}>{fc.name}</option>
                                ))}
                              </select>
                            </div>
                          ))}
                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-slate-600 uppercase block">Separator</label>
                            <select
                              value={compositeSeparator}
                              onChange={(e) => applyCompositeSettings(true, compositeCols, e.target.value, compositePrefix)}
                              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-[11px] font-bold"
                            >
                              <option value="-">Hyphen (-)</option>
                              <option value=" ">Space ( )</option>
                              <option value=" / ">Slash ( / )</option>
                              <option value="_">Underscore (_)</option>
                            </select>
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-slate-600 uppercase block">Prefix (Optional)</label>
                            <input
                              type="text"
                              placeholder="e.g. BKT"
                              value={compositePrefix}
                              onChange={(e) => applyCompositeSettings(true, compositeCols, compositeSeparator, e.target.value)}
                              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-[11px] font-mono font-bold uppercase"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* COLLAPSIBLE FIX COLUMNS & RAW PDF RESCUE TOOLS (Hidden by default so normal flow stays ultra clean) */}
                {showFixColumns && (
                  <div className="bg-amber-50/50 border border-amber-200 rounded-2xl p-3.5 space-y-3 text-xs animate-pop">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-amber-950 text-[11px]">PDF Column Mode:</span>
                        <div className="bg-white border border-amber-300 rounded-lg p-0.5 inline-flex items-center gap-0.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => handleExtractionModeChange('AUTO')}
                            className={`px-2 py-1 rounded-md font-bold cursor-pointer ${
                              extractionMode === 'AUTO' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            Smart Table Detect
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExtractionModeChange('RAW_COLUMNS')}
                            className={`px-2 py-1 rounded-md font-bold cursor-pointer ${
                              extractionMode === 'RAW_COLUMNS' ? 'bg-amber-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            Force Raw X-Columns Grid
                          </button>
                        </div>
                        {columnSplits.length > 0 && (
                          <button
                            type="button"
                            onClick={handleResetColumnSplits}
                            className="px-2 py-1 bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 rounded-lg text-[11px] font-bold cursor-pointer"
                          >
                            Undo Splits ({columnSplits.length})
                          </button>
                        )}
                      </div>

                      {pdfVisualPreviewUrl && (
                        <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-slate-200 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setLeftPaneTab('grid')}
                            className={`px-2 py-1 rounded-md font-bold cursor-pointer flex items-center gap-1 ${
                              leftPaneTab === 'grid' ? 'bg-slate-900 text-white' : 'text-slate-600'
                            }`}
                          >
                            <FileSpreadsheet className="w-3 h-3" /> Raw File Columns
                          </button>
                          <button
                            type="button"
                            onClick={() => setLeftPaneTab('pdf')}
                            className={`px-2 py-1 rounded-md font-bold cursor-pointer flex items-center gap-1 ${
                              leftPaneTab === 'pdf' ? 'bg-blue-600 text-white' : 'text-slate-600'
                            }`}
                          >
                            <Eye className="w-3 h-3" /> View PDF
                          </button>
                        </div>
                      )}
                    </div>

                    {leftPaneTab === 'pdf' && pdfVisualPreviewUrl ? (
                      <iframe
                        src={pdfVisualPreviewUrl}
                        title="Uploaded PDF Preview"
                        className="w-full h-[300px] rounded-xl border border-slate-300 bg-white"
                      />
                    ) : (
                      <div className="overflow-auto max-h-[260px] custom-h-scroll bg-white border border-slate-200 rounded-xl">
                        <table className="w-full text-left text-[11px] border-collapse">
                          <thead className="sticky top-0 z-10 bg-slate-100 border-b border-slate-300">
                            <tr>
                              <th className="py-1.5 px-2 text-slate-400 font-mono text-[11px] w-8 border-r border-slate-200">#</th>
                              {fileCols.map((col) => (
                                <th key={col.index} className="py-1.5 px-2.5 border-r border-slate-200 min-w-[125px]">
                                  <div className="flex items-center justify-between gap-1 font-extrabold text-slate-800">
                                    <span className="truncate">{col.name}</span>
                                    {col.sample && /\s/.test(col.sample) && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const mode = /(\t|\s{2,})/.test(col.sample) ? 'WHITESPACE' : 'FIRST_TOKEN';
                                          handleSplitFileColumn(col.index, mode);
                                        }}
                                        className="px-1.5 py-0.5 bg-white hover:bg-amber-100 text-amber-800 border border-amber-300 rounded text-[11px] font-bold flex items-center gap-0.5 cursor-pointer shrink-0"
                                        title="Split this column into 2 separate columns"
                                      >
                                        <Scissors className="w-2.5 h-2.5" /> Split
                                      </button>
                                    )}
                                  </div>
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredRawRows.slice(0, 30).map((rCells, rIdx) => (
                              <tr key={rIdx}>
                                <td className="py-1 px-2 text-slate-400 font-mono text-[11px] border-r border-slate-100">{rIdx + 1}</td>
                                {fileCols.map((col) => (
                                  <td key={col.index} className="py-1 px-2.5 border-r border-slate-100 max-w-[160px] truncate text-slate-700">
                                    {rCells[col.index] || <span className="text-slate-300">—</span>}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Quick Create Extra Custom App Column */}
                    <form onSubmit={handleCreateCustomColDuringUpload} className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        placeholder="+ Add extra App column (e.g. Capacity Ah, Series)..."
                        value={newCustomColInput}
                        onChange={(e) => setNewCustomColInput(e.target.value)}
                        className="flex-1 min-w-[180px] bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-[11px] font-medium text-slate-800"
                      />
                      <button
                        type="submit"
                        disabled={!newCustomColInput.trim()}
                        className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-[11px] font-bold rounded-lg flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" /> Add Column
                      </button>
                    </form>
                  </div>
                )}

                {/* 2. ALWAYS-VISIBLE LIVE APPLICATION TABLE PREVIEW */}
                <div className="bg-white border border-emerald-200 rounded-2xl overflow-hidden shadow-2xs">
                  <div className="px-3.5 py-2.5 bg-emerald-50/70 border-b border-emerald-200/80 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setShowLivePreview(v => !v)}
                      className="flex items-center gap-2 text-xs font-extrabold text-emerald-950 text-left cursor-pointer"
                      aria-expanded={showLivePreview}
                    >
                      <Columns className="w-3.5 h-3.5 text-emerald-700" />
                      <span>2. Live Preview of Imported Data (Verify Before Comparing)</span>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-white border border-emerald-300 text-emerald-800">
                        {showLivePreview ? 'Hide' : `Show (${filteredRightRows.length} rows)`}
                      </span>
                    </button>
                    {showLivePreview && (
                    <div className="relative w-full sm:w-64">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                      <input
                        type="text"
                        placeholder="Search preview rows..."
                        value={previewSearch}
                        onChange={(e) => setPreviewSearch(e.target.value)}
                        className="w-full bg-white border border-emerald-300 rounded-lg pl-8 pr-6 py-1 text-[11px] font-medium text-slate-900 focus:outline-none focus:border-emerald-600"
                      />
                      {previewSearch && (
                        <button
                          type="button"
                          onClick={() => setPreviewSearch('')}
                          className="absolute right-1.5 top-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    )}
                  </div>

                  {showLivePreview && (() => {
                    const showWarrantyCol = showUnmappedFields || Number(columnMap.warranty) >= 0 || rightPreviewRows.some(r => Boolean(r.warranty));
                    const showHsnCol = showUnmappedFields || Number(columnMap.hsn) >= 0;
                    const showOldSkuCol = showUnmappedFields || Number(columnMap.oldSku) >= 0 || rightPreviewRows.some(r => Boolean(r.oldSku));
                    const showGstCol = showUnmappedFields || Number(columnMap.gst) >= 0 || String(gstMode || 'AUTO').startsWith('FIXED:');
                    const activePreviewCustomCols = showUnmappedFields
                      ? uploadCustomCols
                      : uploadCustomCols.filter(c => Number(customFieldMap[c.id]) >= 0);

                    return (
                  <div className="overflow-auto max-h-[300px] custom-h-scroll bg-white">
                    <table className="w-full text-left text-[11px] border-collapse">
                      <thead className="sticky top-0 z-10 bg-slate-100 border-b border-slate-300 text-slate-700 font-bold uppercase text-[11px]">
                        <tr>
                          <th className="py-2 px-2.5 border-r border-slate-200 w-8 text-center">#</th>
                          <th className="py-2 px-2.5 border-r border-slate-200">Part Code</th>
                          <th className="py-2 px-2.5 border-r border-slate-200">Description</th>
                          {showWarrantyCol && <th className="py-2 px-2.5 border-r border-slate-200">Warranty</th>}
                          <th className="py-2 px-2.5 border-r border-slate-200 text-right">NDP (₹)</th>
                          <th className="py-2 px-2.5 border-r border-slate-200 text-right">MRP (₹)</th>
                          {showGstCol && <th className="py-2 px-2.5 border-r border-slate-200 text-center">GST</th>}
                          {showHsnCol && <th className="py-2 px-2.5 border-r border-slate-200">HSN</th>}
                          {showOldSkuCol && <th className="py-2 px-2.5 border-r border-slate-200">Old SKU</th>}
                          {activePreviewCustomCols.map(c => (
                            <th key={c.id} className="py-2 px-2.5 border-r border-slate-200">{c.label}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRightRows.slice(0, 60).map((row, idx) => (
                          <tr key={idx} className="hover:bg-emerald-50/20">
                            <td className="py-1.5 px-2.5 border-r border-slate-100 text-center text-slate-400 font-mono text-[11px]">{idx + 1}</td>
                            <td className="py-1.5 px-2.5 border-r border-slate-100 font-mono font-bold text-slate-900 whitespace-nowrap">{row.partCode}</td>
                            <td className="py-1.5 px-2.5 border-r border-slate-100 text-slate-700 max-w-[180px] truncate" title={row.description}>{row.description}</td>
                            {showWarrantyCol && (
                              <td className="py-1.5 px-2.5 border-r border-slate-100 font-mono font-semibold text-purple-800 whitespace-nowrap">{row.warranty || <span className="text-slate-300">—</span>}</td>
                            )}
                            <td className="py-1.5 px-2.5 border-r border-slate-100 font-mono text-right text-slate-800 whitespace-nowrap">{formatExactCurrency(row.ndp)}</td>
                            <td className="py-1.5 px-2.5 border-r border-slate-100 font-mono text-right font-bold text-slate-900 whitespace-nowrap">{formatExactCurrency(row.mrp)}</td>
                            {showGstCol && (
                              <td className="py-1.5 px-2.5 border-r border-slate-100 font-mono text-slate-700 text-center whitespace-nowrap">{row.gst}</td>
                            )}
                            {showHsnCol && (
                              <td className="py-1.5 px-2.5 border-r border-slate-100 font-mono text-slate-500 whitespace-nowrap">{row.hsn || '—'}</td>
                            )}
                            {showOldSkuCol && (
                              <td className="py-1.5 px-2.5 border-r border-slate-100 font-mono text-slate-500 whitespace-nowrap">{row.oldSku || '—'}</td>
                            )}
                            {activePreviewCustomCols.map(c => (
                              <td key={c.id} className="py-1.5 px-2.5 border-r border-slate-100 text-purple-900 whitespace-nowrap">
                                {row.customFields?.[c.id] || <span className="text-slate-300">—</span>}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                    );
                  })()}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                  <button type="button" onClick={() => setStep('select')} className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer flex items-center gap-1.5">
                    <ArrowLeft className="w-3.5 h-3.5" /> Back
                  </button>
                  <button type="button" onClick={handleProceedToComparison} className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer">
                    <span>Compare Existing Prices & Review</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })()}

          {/* STEP 3: Comparison & Existing Product Price Conflict Resolution */}
          {step === 'compare' && comparison && (
            <div className="space-y-5">
              
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Step 2 of 2: Review Price Updates & Existing Product Matches
                  </h3>
                  <p className="text-xs text-slate-500">
                    For existing products, choose whether to update to the new uploaded price or keep your previous store price.
                  </p>
                </div>
              </div>

              {/* Comparison Cards */}
              <div className={`grid grid-cols-2 gap-2.5 text-center ${
                (comparison.totalGstChangedCount > 0 ? 1 : 0) + (comparison.fixedPriceAlertsCount > 0 ? 1 : 0) >= 2
                  ? 'sm:grid-cols-6'
                  : 'sm:grid-cols-5'
              }`}>
                <div onClick={() => setCompareSubTab('changed')} className={`p-3 rounded-2xl border-2 cursor-pointer transition ${compareSubTab === 'changed' ? 'border-amber-500 bg-amber-50/60' : 'border-slate-200 bg-slate-50'}`}>
                  <span className="text-[11px] font-extrabold text-amber-800 uppercase block">▲ Price Changed</span>
                  <span className="text-xl font-black text-amber-950 font-mono mt-0.5 block">{comparison.totalPriceChangedCount}</span>
                </div>

                {comparison.totalGstChangedCount > 0 && (
                  <div onClick={() => setCompareSubTab('gst')} className={`p-3 rounded-2xl border-2 cursor-pointer transition ${compareSubTab === 'gst' ? 'border-purple-600 bg-purple-50' : 'border-purple-200 bg-purple-50/40'}`}>
                    <span className="text-[11px] font-extrabold text-purple-800 uppercase block">% GST Changed</span>
                    <span className="text-xl font-black text-purple-950 font-mono mt-0.5 block">{comparison.totalGstChangedCount}</span>
                  </div>
                )}

                {comparison.fixedPriceAlertsCount > 0 && (
                  <div onClick={() => setCompareSubTab('fixed')} className={`p-3 rounded-2xl border-2 cursor-pointer transition ${compareSubTab === 'fixed' ? 'border-orange-500 bg-orange-50' : 'border-orange-200 bg-orange-50/40'}`}>
                    <span className="text-[11px] font-extrabold text-orange-800 uppercase block">🔒 Fixed Prices</span>
                    <span className="text-xl font-black text-orange-950 font-mono mt-0.5 block">{comparison.fixedPriceAlertsCount}</span>
                  </div>
                )}

                <div onClick={() => setCompareSubTab('new')} className={`p-3 rounded-2xl border-2 cursor-pointer transition ${compareSubTab === 'new' ? 'border-blue-600 bg-blue-50/50' : 'border-slate-200 bg-slate-50'}`}>
                  <span className="text-[11px] font-extrabold text-blue-700 uppercase block">✨ New Parts</span>
                  <span className="text-xl font-black text-blue-950 font-mono mt-0.5 block">{comparison.totalNewCount}</span>
                </div>

                <div onClick={() => setCompareSubTab('unchanged')} className={`p-3 rounded-2xl border-2 cursor-pointer transition ${compareSubTab === 'unchanged' ? 'border-emerald-600 bg-emerald-50/50' : 'border-slate-200 bg-slate-50'}`}>
                  <span className="text-[11px] font-extrabold text-emerald-800 uppercase block">✓ Unchanged</span>
                  <span className="text-xl font-black text-emerald-950 font-mono mt-0.5 block">{(comparison.unchangedProducts?.length ?? comparison.unchangedCount ?? 0).toLocaleString('en-IN')}</span>
                </div>

                <div onClick={() => setCompareSubTab('discontinued')} className={`p-3 rounded-2xl border-2 cursor-pointer transition ${compareSubTab === 'discontinued' ? 'border-red-500 bg-red-50/50' : 'border-slate-200 bg-slate-50'}`}>
                  <span className="text-[11px] font-extrabold text-red-700 uppercase block">⚠️ Missing</span>
                  <span className="text-xl font-black text-red-950 font-mono mt-0.5 block">{comparison.totalDiscontinuedCount}</span>
                </div>
              </div>

              {/* Explicit GST Change Alert Banner */}
              {comparison.totalGstChangedCount > 0 && (
                <div className="bg-purple-50 border-2 border-purple-300 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 text-purple-700 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-extrabold text-purple-950">
                        GST Slab Change Detected on {comparison.totalGstChangedCount} Product(s)!
                      </div>
                      <p className="text-purple-900 mt-0.5">
                        Review landed cost (MSP) and net profit before applying — GST changes directly impact your margin even when NDP stays the same.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCompareSubTab('gst')}
                    className="px-3.5 py-2 bg-purple-700 hover:bg-purple-800 text-white font-bold rounded-xl shrink-0 cursor-pointer"
                  >
                    Review GST Changes
                  </button>
                </div>
              )}

              {/* Explicit Notification Banner for Fixed Price Products */}
              {comparison.fixedPriceAlertsCount > 0 && (
                <div className="bg-orange-50 border-2 border-orange-300 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 text-orange-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-extrabold text-orange-950">
                        Notice: {comparison.fixedPriceAlertsCount} Product(s) Have Custom Fixed Prices!
                      </div>
                      <p className="text-orange-900 mt-0.5">
                        These items have a locked Fixed Price / Fixed Profit ({comparison.fixedPriceAlerts?.slice(0, 3).map(f => `${f.partCode}: ₹${formatExactCurrency(f.previousFinalPrice)}`).join(', ')}{comparison.fixedPriceAlertsCount > 3 ? '...' : ''}). Choose whether to keep their Fixed Price or switch them to the new Brand Formula.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCompareSubTab('fixed')}
                    className="px-3.5 py-2 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-xl shrink-0 cursor-pointer"
                  >
                    Review Fixed Prices
                  </button>
                </div>
              )}

              {/* Master Catalog Upload Behavior Card (No formula until imported to Store Regular List) */}
              <div className="bg-blue-50/60 border border-blue-200 rounded-2xl p-4 space-y-2 text-xs">
                <div className="font-extrabold text-blue-950 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-blue-600" />
                  <span>Master Catalog Import Mode</span>
                </div>
                <p className="text-[11px] text-blue-900">
                  New products land in the <strong>Master Supplier Catalog</strong> with NDP, GST, MRP &amp; <strong>MSP (Cost + GST)</strong> only. Existing <strong>Store Regular List</strong> products automatically update their Selling Prices from the new NDP.
                </p>

                {comparison.totalDiscontinuedCount > 0 && (
                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800 pt-1">
                    <input
                      type="checkbox"
                      checked={removeDiscontinuedFromRegular}
                      onChange={(e) => setRemoveDiscontinuedFromRegular(e.target.checked)}
                      className="w-4 h-4 text-blue-600 rounded"
                    />
                    <span>Remove missing/discontinued items from Store Regular List (Keep in Master archive)</span>
                  </label>
                )}
              </div>

              {/* Tab Inspector with Interactive Price Conflict Toggle */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 flex-wrap gap-2">
                  <span>
                    {compareSubTab === 'fixed' ? `Products with Fixed Price Overrides (${comparison.fixedPriceAlertsCount || 0})` :
                     compareSubTab === 'gst' ? `Products with GST Slab Changes (${comparison.totalGstChangedCount || 0})` :
                     compareSubTab === 'changed' ? `Existing Products with New Prices (${comparison.priceChangedProducts.length})` :
                     compareSubTab === 'new' ? `New Products (${comparison.newProducts.length})` :
                     compareSubTab === 'unchanged' ? `Unchanged Products (${(comparison.unchangedProducts?.length ?? comparison.unchangedCount) || 0})` :
                     `Missing from New File (${comparison.discontinuedProducts.length})`}
                  </span>

                  {compareSubTab === 'changed' && comparison.priceChangedProducts.length > 0 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setKeepOldPriceCodes(new Set())}
                        className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg cursor-pointer"
                      >
                        Update All to New Prices
                      </button>
                      <button
                        type="button"
                        onClick={() => setKeepOldPriceCodes(new Set(comparison.priceChangedProducts.map(p => p.partCode)))}
                        className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-lg cursor-pointer"
                      >
                        Keep All Previous Prices
                      </button>
                    </div>
                  )}

                  {compareSubTab === 'new' && comparison.newProducts.length > 0 && (
                    <button type="button" onClick={handleToggleAllNew} className="text-blue-600 hover:underline cursor-pointer">
                      {selectedNewRegularCodes.size === comparison.newProducts.length ? 'Deselect All' : 'Select All to Regular'}
                    </button>
                  )}
                </div>

                <div className="border border-slate-200 rounded-2xl overflow-hidden max-h-64 overflow-y-auto text-xs custom-h-scroll">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[11px] sticky top-0">
                      <tr>
                        {(compareSubTab === 'changed' || compareSubTab === 'fixed') && <th className="py-2 px-3">Price & Rule Action</th>}
                        {compareSubTab === 'new' && (
                          <th className="py-2 px-2.5 w-10">
                            <input
                              type="checkbox"
                              checked={comparison.newProducts.length > 0 && selectedNewRegularCodes.size === comparison.newProducts.length}
                              onChange={handleToggleAllNew}
                              title="Select / Deselect All New Products"
                              className="w-3.5 h-3.5 text-blue-600 rounded cursor-pointer"
                            />
                          </th>
                        )}
                        <th className="py-2 px-3">Part #</th>
                        <th className="py-2 px-3">Description</th>
                        {(compareSubTab === 'changed' || compareSubTab === 'fixed') ? (
                          <>
                            <th className="py-2 px-3 text-right">Cost / MSP (Old → New)</th>
                            <th className="py-2 px-3 text-right">MRP (Old → New)</th>
                            <th className="py-2 px-3 text-right">Profit Impact</th>
                          </>
                        ) : compareSubTab === 'gst' ? (
                          <>
                            <th className="py-2 px-3 text-center">GST Slab</th>
                            <th className="py-2 px-3 text-right">MSP (Old → New)</th>
                            <th className="py-2 px-3 text-right">Profit Impact</th>
                          </>
                        ) : (
                          <>
                            <th className="py-2 px-3 text-right">Cost (NDP)</th>
                            <th className="py-2 px-3 text-right">Selling Price</th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {compareSubTab === 'fixed' && (comparison.fixedPriceAlerts || []).map((f) => {
                        const isKeepOldCost = keepOldPriceCodes.has(f.partCode);
                        const willResetFixed = resetFixedPriceCodes.has(f.partCode);
                        return (
                          <tr key={f.partCode} className="hover:bg-orange-50/40 bg-orange-50/20">
                            <td className="py-2 px-3 whitespace-nowrap space-y-1">
                              <button
                                type="button"
                                onClick={() => {
                                  toggleResetFixedPrice(f.partCode);
                                  if (!willResetFixed && keepOldPriceCodes.has(f.partCode)) {
                                    toggleKeepOldPrice(f.partCode);
                                  }
                                }}
                                className={`px-2 py-1 rounded-lg font-bold text-[11px] border cursor-pointer transition block ${
                                  willResetFixed
                                    ? 'bg-blue-600 text-white border-blue-700'
                                    : 'bg-orange-100 text-orange-950 border-orange-300'
                                }`}
                              >
                                {willResetFixed
                                  ? `Switch to Brand Formula (₹${formatExactCurrency(f.wouldBecomeWithBrandRule)})`
                                  : `Keep Fixed Price (₹${formatExactCurrency(f.previousFinalPrice)})`}
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleKeepOldPrice(f.partCode)}
                                className="text-[11px] underline text-slate-600 hover:text-slate-900 cursor-pointer"
                              >
                                {isKeepOldCost
                                  ? (syncFields.mrp && f.newMrp > 0 ? 'Cost: Keep Old (MRP syncs)' : 'Cost: Keep Old')
                                  : 'Cost: Update to New'}
                              </button>
                            </td>
                            <td className="py-2 px-3 font-mono font-bold text-orange-800">
                              {f.partCode}
                              <span className="block text-[11px] text-orange-700 font-sans">
                                {f.fixedMode === 'FIXED_PRICE' ? `Fixed ₹${f.fixedValue}` : `+₹${f.fixedValue} Profit`}
                              </span>
                            </td>
                            <td className="py-2 px-3 font-medium text-slate-800 truncate max-w-xs">{f.description}</td>
                            <td className="py-2 px-3 text-right font-mono whitespace-nowrap">
                              <span className="text-slate-400 line-through mr-1">₹{formatExactCurrency(f.oldMsp ?? f.previousNdp)}</span>
                              <span className="font-bold text-slate-900">₹{formatExactCurrency(f.newMsp ?? f.newNdp)}</span>
                              {f.gstChanged && (
                                <span className="block text-[11px] font-bold text-purple-800">
                                  GST {f.previousGst} → {f.newGst}
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold whitespace-nowrap">
                              <span className="text-slate-400 line-through mr-1">₹{formatExactCurrency(f.previousMrp)}</span>
                              <span>₹{formatExactCurrency(f.newMrp)}</span>
                            </td>
                            <td className="py-2 px-3 text-right font-mono whitespace-nowrap">
                              <span className={`font-bold ${f.belowMspAlert ? 'text-red-700' : f.marginDropped ? 'text-amber-700' : 'text-emerald-700'}`}>
                                ₹{formatExactCurrency(f.previousProfit ?? 0)} → ₹{formatExactCurrency(f.newProfit ?? 0)}
                              </span>
                              {f.belowMspAlert && (
                                <span className="block text-[11px] font-extrabold text-red-700">⚠ Below MSP</span>
                              )}
                              {!f.belowMspAlert && f.marginDropped && (
                                <span className="block text-[11px] font-bold text-amber-800">Margin dropped</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}

                      {compareSubTab === 'gst' && (comparison.gstChangedProducts || []).map((g) => (
                        <tr key={g.partCode} className={`hover:bg-purple-50/40 ${g.isRegularlySold ? 'bg-purple-50/20' : ''}`}>
                          <td className="py-2 px-3 font-mono font-bold text-purple-800">
                            {g.partCode}
                            {g.isRegularlySold && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900 font-sans text-[11px] font-bold">Regular</span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-medium text-slate-800 truncate max-w-xs">{g.description}</td>
                          <td className="py-2 px-3 text-center whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-900 border border-purple-300 font-mono font-bold text-[11px]">
                              {g.previousGst} → {g.newGst}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono whitespace-nowrap">
                            <span className="text-slate-400 line-through mr-1">₹{formatExactCurrency(g.oldMsp)}</span>
                            <span className="font-bold text-slate-900">₹{formatExactCurrency(g.newMsp)}</span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono whitespace-nowrap">
                            {g.isRegularlySold ? (
                              <>
                                <span className={`font-bold ${g.belowMspAlert ? 'text-red-700' : g.marginDropped ? 'text-amber-700' : 'text-emerald-700'}`}>
                                  ₹{formatExactCurrency(g.previousProfit)} → ₹{formatExactCurrency(g.newProfit)}
                                </span>
                                {g.belowMspAlert && <span className="block text-[11px] font-extrabold text-red-700">⚠ Below MSP</span>}
                              </>
                            ) : (
                              <span className="text-slate-400 text-[11px]">Master Only</span>
                            )}
                          </td>
                        </tr>
                      ))}

                      {compareSubTab === 'changed' && comparison.priceChangedProducts.length === 0 && (
                        <tr><td colSpan={6} className="py-8 text-center text-slate-400">No existing items have price or GST changes.</td></tr>
                      )}
                      {compareSubTab === 'changed' && comparison.priceChangedProducts.map((p) => {
                        const isKeepOld = keepOldPriceCodes.has(p.partCode);
                        const willResetFixed = resetFixedPriceCodes.has(p.partCode);
                        return (
                          <tr key={p.partCode} className={`hover:bg-slate-50 ${isKeepOld ? 'bg-amber-50/30' : ''}`}>
                            <td className="py-2 px-3 whitespace-nowrap space-y-1">
                              <button
                                type="button"
                                onClick={() => toggleKeepOldPrice(p.partCode)}
                                className={`px-2 py-1 rounded-lg font-bold text-[11px] border cursor-pointer transition ${
                                  isKeepOld
                                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                                    : 'bg-emerald-600 text-white border-emerald-700'
                                }`}
                              >
                                {isKeepOld
                                  ? (syncFields.mrp && p.previousMrp === 0 && p.mrp > 0 ? 'Keep Cost (Fill MRP)' : 'Keep Previous')
                                  : 'Update to New'}
                              </button>
                              {p.isFixedOverride && (
                                <button
                                  type="button"
                                  onClick={() => toggleResetFixedPrice(p.partCode)}
                                  className={`block px-2 py-0.5 rounded text-[11px] font-bold border cursor-pointer ${
                                    willResetFixed
                                      ? 'bg-blue-600 text-white border-blue-700'
                                      : 'bg-orange-100 text-orange-900 border-orange-300'
                                  }`}
                                >
                                  {willResetFixed ? 'Using Brand Formula' : `Fixed ₹${formatExactCurrency(p.previousFinalPrice)} Locked`}
                                </button>
                              )}
                            </td>
                            <td className="py-2 px-3 font-mono font-bold text-blue-700">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span>{p.partCode}</span>
                                {p.isRegularlySold && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900 font-sans text-[11px] font-bold">Regular</span>
                                )}
                              </div>
                              {p.existingOverride && (
                                <span className="block text-[11px] text-indigo-700 font-sans">Has Custom Rule</span>
                              )}
                            </td>
                            <td className="py-2 px-3 font-medium text-slate-800 truncate max-w-xs">{p.description}</td>
                            <td className="py-2 px-3 text-right font-mono whitespace-nowrap">
                              <span className="text-slate-400 line-through mr-1">₹{formatExactCurrency(p.oldMsp ?? p.previousNdp)}</span>
                              <span className="font-bold text-slate-900">₹{formatExactCurrency(p.newMsp ?? p.ndp)}</span>
                              {p.gstChanged && (
                                <span className="block text-[11px] font-bold text-purple-800">
                                  GST {p.previousGst} → {p.newGst}
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold whitespace-nowrap">
                              <span className="text-slate-400 line-through mr-1">₹{formatExactCurrency(p.previousMrp)}</span>
                              <span>₹{formatExactCurrency(p.mrp)}</span>
                            </td>
                            <td className="py-2 px-3 text-right font-mono whitespace-nowrap">
                              {p.isRegularlySold ? (
                                <>
                                  <span className={`font-bold ${p.belowMspAlert ? 'text-red-700' : p.marginDropped ? 'text-amber-700' : 'text-emerald-700'}`}>
                                    ₹{formatExactCurrency(p.previousProfit ?? 0)} → ₹{formatExactCurrency(p.newProfit ?? 0)}
                                  </span>
                                  {p.belowMspAlert && <span className="block text-[11px] font-extrabold text-red-700">⚠ Below MSP</span>}
                                  {!p.belowMspAlert && p.marginDropped && <span className="block text-[11px] font-bold text-amber-800">Margin dropped</span>}
                                </>
                              ) : (
                                <span className="text-slate-400 text-[11px]">Master Only</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}

                      {compareSubTab === 'new' && comparison.newProducts.map((p) => (
                        <tr key={p.partCode} className="hover:bg-slate-50">
                          <td className="py-2 px-2.5">
                            <input
                              type="checkbox"
                              checked={selectedNewRegularCodes.has(p.partCode)}
                              onChange={() => handleToggleSelectNewCode(p.partCode)}
                              className="w-3.5 h-3.5 text-blue-600 rounded cursor-pointer"
                            />
                          </td>
                          <td className="py-2 px-3 font-mono font-bold text-blue-700">{p.partCode}</td>
                          <td className="py-2 px-3 font-medium text-slate-800 truncate max-w-xs">{p.description}</td>
                          <td className="py-2 px-3 text-right font-mono">₹{formatExactCurrency(p.ndp)}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700">₹{formatExactCurrency(p.finalPriceWithTax)}</td>
                        </tr>
                      ))}

                      {compareSubTab === 'unchanged' && (comparison.unchangedProducts || []).map((p) => (
                        <tr key={p.partCode} className="hover:bg-slate-50">
                          <td className="py-2 px-3 font-mono font-bold text-blue-700">{p.partCode}</td>
                          <td className="py-2 px-3 font-medium text-slate-800 truncate max-w-xs">{p.description}</td>
                          <td className="py-2 px-3 text-right font-mono">₹{formatExactCurrency(p.ndp)}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700">₹{formatExactCurrency(p.finalPriceWithTax)}</td>
                        </tr>
                      ))}

                      {compareSubTab === 'discontinued' && comparison.discontinuedProducts.map((p) => {
                        const isRemappingThis = remapMissingTarget?.oldPartCode === p.partCode;
                        return (
                          <tr key={p.partCode} className="hover:bg-slate-50">
                            <td className="py-2 px-3 font-mono font-bold text-slate-700">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="line-through text-slate-500">{p.partCode}</span>
                                {!isRemappingThis ? (
                                  <button
                                    type="button"
                                    onClick={() => setRemapMissingTarget({ oldPartCode: p.partCode, newPartCodeInput: p.partCode })}
                                    className="px-2 py-0.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded text-[11px] font-sans font-bold cursor-pointer"
                                    title="Manually change/match Part # to match uploaded sheet"
                                  >
                                    Rename Part #
                                  </button>
                                ) : (
                                  <div className="flex items-center gap-1 font-sans">
                                    <input
                                      type="text"
                                      value={remapMissingTarget.newPartCodeInput}
                                      onChange={(e) => setRemapMissingTarget(r => ({ ...r, newPartCodeInput: e.target.value }))}
                                      className="w-32 px-2 py-0.5 bg-white border border-blue-400 rounded font-mono text-[11px] uppercase"
                                      placeholder="New Part #"
                                    />
                                    <button
                                      type="button"
                                      disabled={isRemappingMissingSku}
                                      onClick={handleConfirmRemapMissingSku}
                                      className="px-2 py-0.5 bg-blue-600 text-white rounded text-[11px] font-bold cursor-pointer"
                                    >
                                      {isRemappingMissingSku ? '...' : 'Save'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setRemapMissingTarget(null)}
                                      className="px-1.5 py-0.5 text-slate-500 text-[11px] cursor-pointer"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                )}
                              </div>
                            </td>
                            <td className="py-2 px-3 font-medium text-slate-800 truncate max-w-xs">{p.description}</td>
                            <td className="py-2 px-3 text-right font-mono text-slate-400">₹{formatExactCurrency(p.ndp)}</td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-slate-500">₹{formatExactCurrency(p.finalPriceWithTax)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setStep('mapping')} className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer flex items-center gap-1.5">
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to Mapping
                </button>
                <button type="button" onClick={() => setShowConfirmModal(true)} className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer">
                  <Check className="w-4 h-4" />
                  <span>Confirm & Save Catalog + Archive List</span>
                </button>
              </div>
            </div>
          )}

          {/* Confirm Dialog */}
          <ConfirmModal
            isOpen={showConfirmModal}
            title="Confirm Price List Import"
            message={`Commit uploaded price list for "${resolvedTargetBrand}" and archive a copy to Uploaded Lists DB?`}
            confirmText="Yes, Save & Archive"
            cancelText="Cancel"
            type="primary"
            onConfirm={() => {
              setShowConfirmModal(false);
              handleConfirmImport();
            }}
            onCancel={() => setShowConfirmModal(false)}
          >
            <div className="mt-2.5 p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5 font-mono text-[11px]">
              <div>• Brand: <strong>{resolvedTargetBrand}</strong></div>
              <div>• New items: <strong>{comparison?.totalNewCount || 0}</strong></div>
              <div>• Updating prices on: <strong>{Math.max(0, (comparison?.priceChangedProducts || []).filter(p => !keepOldPriceCodes.has(p.partCode)).length)}</strong> items</div>
              <div>• Keeping previous price on: <strong>{(comparison?.priceChangedProducts || []).filter(p => keepOldPriceCodes.has(p.partCode)).length}</strong> items</div>
              <div>• Saved copy: <strong>data/previous_lists_db.json</strong></div>
              <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between gap-2 font-sans">
                <label className="font-bold text-slate-700 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Effective From Date:</span>
                </label>
                <input
                  type="text"
                  placeholder="DD/MM/YYYY"
                  value={effectiveFromDate}
                  onChange={(e) => setEffectiveFromDate(prev => formatTypedDate(e.target.value, prev))}
                  className="w-32 bg-white border border-slate-300 rounded-lg px-2 py-1 font-mono font-bold text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>
          </ConfirmModal>

          {/* STEP 4: Success */}
          {step === 'success' && importResult && (
            <div className="py-8 text-center space-y-4">
              <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-3xl flex items-center justify-center mx-auto">
                <Check className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-extrabold text-slate-900">Price List Saved & Archived!</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Catalog updated ({importResult.totalItems.toLocaleString('en-IN')} parts).
                {importResult.keptOldCount > 0 && ` Preserved previous prices on ${importResult.keptOldCount} products.`}
                {' '}Uploaded list copy safely stored in your separate Uploaded Lists database.
              </p>
              <div className="pt-4">
                <button type="button" onClick={onClose} className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs rounded-xl cursor-pointer">
                  Go to Price Catalog
                </button>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
