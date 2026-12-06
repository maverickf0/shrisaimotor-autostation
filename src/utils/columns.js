export const DEFAULT_VISIBLE_COLUMNS = [
  'partCode',
  'description',
  'mrp',
  'sellingPrice',
  'purchaseCost',
  'profit'
];

export const BUILT_IN_COLUMNS = [
  { id: 'partCode', label: 'Part Number / SKU', align: 'left', ownerOnly: false },
  { id: 'description', label: 'Description & Tags', align: 'left', ownerOnly: false },
  { id: 'category', label: 'Category', align: 'left', ownerOnly: false },
  { id: 'location', label: 'Location', align: 'left', ownerOnly: false },
  { id: 'warranty', label: 'Warranty', align: 'center', ownerOnly: false },
  { id: 'brand', label: 'Brand', align: 'left', ownerOnly: false },
  { id: 'oldSku', label: 'Old SKU', align: 'left', ownerOnly: false },
  { id: 'hsn', label: 'HSN Code', align: 'left', ownerOnly: false },
  { id: 'gst', label: 'GST %', align: 'center', ownerOnly: false },
  { id: 'mrp', label: 'MRP', align: 'right', ownerOnly: false },
  { id: 'sellingPrice', label: 'Customer Rate', align: 'right', ownerOnly: false },
  { id: 'ndp', label: 'NDP (₹)', align: 'right', ownerOnly: true },
  { id: 'tip', label: 'TIP Incl. GST (₹)', align: 'right', ownerOnly: true },
  { id: 'purchaseCost', label: 'Purchase Cost', align: 'right', ownerOnly: true },
  { id: 'profit', label: 'Your Profit', align: 'right', ownerOnly: true }
];

export function getAllColumnDefinitions(settings = {}) {
  const customCols = Array.isArray(settings?.customColumns)
    ? settings.customColumns.map(c => ({
        id: c.id,
        label: c.label || c.id,
        align: 'left',
        ownerOnly: false,
        isCustom: true
      }))
    : [];
  return [...BUILT_IN_COLUMNS, ...customCols];
}

export function getRawColumnOrderForBrand(settings = {}, selectedBrand = 'ALL') {
  const defaultOrder = Array.isArray(settings?.defaultColumns) && settings.defaultColumns.length > 0
    ? settings.defaultColumns
    : DEFAULT_VISIBLE_COLUMNS;

  if (selectedBrand && selectedBrand !== 'ALL') {
    const brandMap = settings?.brandColumns || {};
    const exact = brandMap[selectedBrand];
    if (Array.isArray(exact) && exact.length > 0) return exact;
    const lower = selectedBrand.trim().toLowerCase();
    const matchedKey = Object.keys(brandMap).find(k => k.toLowerCase() === lower);
    if (matchedKey && Array.isArray(brandMap[matchedKey]) && brandMap[matchedKey].length > 0) {
      return brandMap[matchedKey];
    }
  }
  return defaultOrder;
}

export function resolveVisibleColumns(settings = {}, selectedBrand = 'ALL', isOwner = true) {
  const allDefs = getAllColumnDefinitions(settings);
  const defMap = new Map(allDefs.map(d => [d.id, d]));
  const ids = getRawColumnOrderForBrand(settings, selectedBrand);

  return ids
    .map(id => defMap.get(id))
    .filter(col => Boolean(col) && (isOwner || !col.ownerOnly));
}

export function parseWarrantyDisplay(rawVal) {
  const raw = String(rawVal || '').trim();
  if (!raw) return null;
  const comboMatch = raw.match(/(\d+)\s*[GMF]?\s*\+\s*(\d+)\s*P?/i);
  if (comboMatch) {
    return {
      raw,
      sublabel: `${comboMatch[1]}m Total • ${comboMatch[2]}m Pro-rata`
    };
  }
  const singleMatch = raw.match(/^(\d+)\s*(?:m|mo|mos|months?|g|f)?$/i);
  if (singleMatch) {
    return {
      raw,
      sublabel: `${singleMatch[1]} Months`
    };
  }
  return { raw, sublabel: '' };
}
