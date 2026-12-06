export const DEFAULT_PRODUCT_CATEGORIES = [
  'Spare Parts',
  'Batteries',
  'Tyres & Tubes',
  'Tractor Implements',
  'Lubricants & Oils',
  'Accessories'
];

export const DEFAULT_BRAND_CATEGORIES = {
  Exide: 'Batteries',
  Amaron: 'Batteries',
  'SF Sonic': 'Batteries',
  Luminous: 'Batteries',
  Livguard: 'Batteries',
  MRF: 'Tyres & Tubes',
  BKT: 'Tyres & Tubes',
  Apollo: 'Tyres & Tubes',
  CEAT: 'Tyres & Tubes',
  JK: 'Tyres & Tubes',
  'Tractor Implements': 'Tractor Implements',
  'MG India': 'Spare Parts',
  Bosch: 'Spare Parts',
  Mahindra: 'Spare Parts',
  Bajaj: 'Spare Parts'
};

export const DEFAULT_STOCK_LOCATIONS = [
  'Rack A-1',
  'Rack A-2',
  'Rack B-1',
  'Counter Shelf',
  'Godown'
];

/**
 * Returns deduplicated list of product categories configured in settings + mapped brands.
 */
export function getProductCategoriesList(settings = {}) {
  const base = Array.isArray(settings?.productCategories) && settings.productCategories.length > 0
    ? settings.productCategories
    : DEFAULT_PRODUCT_CATEGORIES;
  const fromBrandMap = Object.values(settings?.brandCategories || {});
  return Array.from(new Set([...base, ...fromBrandMap].map(s => String(s || '').trim()).filter(Boolean)));
}

/**
 * Resolves the Category assigned to a Brand (settings override -> default map -> keyword fallback -> Spare Parts).
 */
export function resolveBrandCategory(brandName, settings = {}) {
  const brand = String(brandName || 'MG India').trim();
  const map = { ...DEFAULT_BRAND_CATEGORIES, ...(settings?.brandCategories || {}) };
  if (map[brand]) return map[brand];
  const lower = brand.toLowerCase();
  const matchedKey = Object.keys(map).find(k => k.toLowerCase() === lower);
  if (matchedKey) return map[matchedKey];

  if (/exide|amaron|sonic|luminous|livguard|batter/i.test(brand)) return 'Batteries';
  if (/mrf|bkt|apollo|ceat|jk tyre|tyre|tube/i.test(brand)) return 'Tyres & Tubes';
  if (/implement|rotavator|cultivator|plough/i.test(brand)) return 'Tractor Implements';
  if (/castrol|servo|oil|lubricant|grease/i.test(brand)) return 'Lubricants & Oils';
  return 'Spare Parts';
}

/**
 * Resolves the Category of a specific product (explicit item.category -> brand category -> keyword fallback).
 */
export function resolveProductCategory(item = {}, settings = {}) {
  const explicit = String(item?.category || '').trim();
  if (explicit) return explicit;
  return resolveBrandCategory(item?.brand || 'MG India', settings);
}

/**
 * Returns deduplicated customizable stock locations list from settings + catalog items.
 */
export function getStockLocationsList(settings = {}, products = {}) {
  const base = Array.isArray(settings?.stockLocations) && settings.stockLocations.length > 0
    ? settings.stockLocations
    : DEFAULT_STOCK_LOCATIONS;
  const fromItems = Object.values(products || {}).map(p => String(p?.location || '').trim()).filter(Boolean);
  return Array.from(new Set([...base, ...fromItems])).sort((a, b) => a.localeCompare(b));
}
