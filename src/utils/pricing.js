/**
 * Shared Shrisaimotor Pricing Engine
 * Keeps frontend live previews 100% consistent with backend dataStore.cjs calculations.
 *
 * Simple 3 Pricing Formulas:
 *  1. NDP_INCL_GST : Purchase Cost (GST Included) + Profit %
 *  2. TIP_MARKUP   : Purchase Cost + GST + Profit %
 *  3. MRP_MARKUP   : MRP + Profit % (GST already included in MRP)
 *
 * Per-Item Fixed Overrides:
 *  - FIXED_PRICE   : Fixed Selling Price (₹)
 *  - FIXED_PROFIT  : Purchase Cost + Fixed Profit (₹)
 */

export const PRICING_MODES = [
  {
    id: 'TIP_MARKUP',
    label: 'Cost + GST + Profit %',
    shortLabel: 'Cost + %',
    description: 'Adds GST to cost (= MSP), then adds your profit %.'
  },
  {
    id: 'NDP_INCL_GST',
    label: 'Cost (GST Incl.) + Profit %',
    shortLabel: 'Cost (Incl. GST) + %',
    description: 'Cost already includes GST. Adds your profit % directly.'
  },
  {
    id: 'MRP_MARKUP',
    label: 'MRP + Profit %',
    shortLabel: 'MRP + %',
    description: 'Adds your profit % directly onto printed MRP.'
  },
  {
    id: 'MRP_MARKUP_RS',
    label: 'MRP + Fixed ₹',
    shortLabel: 'MRP + ₹',
    description: 'Adds a flat rupee amount directly onto printed MRP (e.g. Tyre MRP + ₹500).'
  }
];

export const DEFAULT_TAX_SLABS = ['0%', '5%', '12%', '18%', '28%'];

export const DEFAULT_PROFIT_BRACKETS = [
  { id: 'br_1', name: '10% Margin', mode: 'TIP_MARKUP', profitPercent: 10 },
  { id: 'br_2', name: '15% Margin', mode: 'TIP_MARKUP', profitPercent: 15 },
  { id: 'br_3', name: '20% Margin', mode: 'TIP_MARKUP', profitPercent: 20 },
  { id: 'br_4', name: '25% Margin', mode: 'TIP_MARKUP', profitPercent: 25 }
];

export function normalizePricingMode(mode) {
  if (!mode || mode === 'NDP_MARKUP' || mode === 'TARGET_MARGIN') return 'TIP_MARKUP';
  if (mode === 'MRP_DISCOUNT' || mode === 'MRP_DISCOUNT_RS') return 'MRP_MARKUP';
  return mode;
}

export function normalizeGstLabel(gst) {
  const num = parseGstRate(gst);
  return `${num}%`;
}

export function buildNormalizedAutoKey(brand, rawLabel) {
  const bPrefix = String(brand || 'ITEM')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 10) || 'ITEM';
  const tokens = String(rawLabel || '')
    .toUpperCase()
    .replace(/\b(\d+)\s+PR\b/g, '$1PR')
    .replace(/\bTR\s*[-–]?\s*(\d+)\b/g, 'TR$1')
    .replace(/\bE\s+TT\b/g, 'ETT')
    .replace(/\bE\s+TL\b/g, 'ETL')
    .replace(/[^A-Z0-9.X-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  // Deduplicate adjacent identical tokens (e.g. "12PR 12PR" typo in BKT PDF)
  const deduped = [];
  for (const t of tokens) {
    if (deduped[deduped.length - 1] !== t) deduped.push(t);
  }
  const core = deduped.join('-').replace(/-+/g, '-').slice(0, 36);
  return core ? `${bPrefix}-${core}` : bPrefix;
}

export function roundPrice(val, method = 'none') {
  const num = Number(val);
  if (isNaN(num)) return 0;
  switch (method) {
    case 'round_1':
      return Math.round(num);
    case 'round_5':
      return Math.round(num / 5) * 5;
    case 'round_10':
      return Math.round(num / 10) * 10;
    default:
      return Number(num.toFixed(2));
  }
}

export function formatExactCurrency(val) {
  if (val === null || val === undefined || isNaN(val)) return '0';
  const num = Number(val);
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: num % 1 !== 0 ? 2 : 0,
    maximumFractionDigits: 2
  });
}

export function parseGstRate(gst) {
  return parseFloat(String(gst || '0').replace('%', '')) || 0;
}

export function resolveBrandRule(settings, brandName) {
  const rules = settings?.brandRules || {};
  if (!brandName) return null;
  if (rules[brandName]) return rules[brandName];
  const lower = String(brandName).trim().toLowerCase();
  const key = Object.keys(rules).find(k => k.toLowerCase() === lower);
  return key ? rules[key] : null;
}

export function calculateItemPricingClient(item, settings = {}, localOverride = undefined) {
  const ndp = Number(item.ndp) || 0;
  const mrp = Number(item.mrp) || 0;
  const gstRate = parseGstRate(item.gst);
  const rounding = settings?.rounding || 'none';

  const overrideToUse = localOverride !== undefined ? localOverride : item.pricingOverride;

  const brandRule = resolveBrandRule(settings, item.brand || 'MG India');
  let mode = normalizePricingMode(brandRule?.mode || settings?.calculationMode || 'TIP_MARKUP');
  let percent = brandRule ? (Number(brandRule.profitPercent) || 0) : Number(settings?.defaultProfitPercent ?? 15);
  let fixedAmount = null;
  let isOverride = false;
  let bracketName = null;
  let ruleSource = brandRule ? 'BRAND' : 'DEFAULT';

  if (overrideToUse && overrideToUse.mode) {
    mode = overrideToUse.mode === 'GLOBAL' ? mode : normalizePricingMode(overrideToUse.mode);
    if (overrideToUse.mode !== 'GLOBAL') {
      isOverride = true;
      percent = Number(overrideToUse.value) || 0;
      bracketName = overrideToUse.bracketName || null;
      ruleSource = 'PRODUCT';
      if (mode === 'FIXED_PRICE' || mode === 'FIXED_PROFIT' || mode === 'MRP_MARKUP_RS') {
        fixedAmount = Number(overrideToUse.value) || 0;
      }
    }
  } else if (!brandRule && settings?.slabRules && settings.slabRules.length > 0) {
    const matchingSlab = settings.slabRules.find(s => s.enabled && ndp >= s.minNdp && ndp <= s.maxNdp);
    if (matchingSlab) {
      mode = normalizePricingMode(matchingSlab.mode);
      percent = Number(matchingSlab.profitPercent) || 0;
    }
  }

  const ndpIncludesGst = mode === 'NDP_INCL_GST' || Boolean(item.ndpIncludesGst);
  const purchaseCostInclGst = ndpIncludesGst
    ? Number(ndp.toFixed(2))
    : Number((ndp * (1 + gstRate / 100)).toFixed(2));

  let rawFinal = 0;

  switch (mode) {
    case 'NDP_INCL_GST':
      rawFinal = ndp * (1 + percent / 100);
      break;

    case 'MRP_MARKUP':
      rawFinal = mrp > 0
        ? mrp * (1 + percent / 100)
        : purchaseCostInclGst * (1 + percent / 100);
      break;

    case 'MRP_MARKUP_RS': {
      const addRs = fixedAmount !== null ? fixedAmount : percent;
      rawFinal = mrp > 0
        ? mrp + addRs
        : purchaseCostInclGst + addRs;
      break;
    }

    case 'FIXED_PRICE':
      rawFinal = fixedAmount !== null
        ? fixedAmount
        : (mrp > 0 ? mrp : purchaseCostInclGst * (1 + percent / 100));
      break;

    case 'FIXED_PROFIT':
      rawFinal = purchaseCostInclGst + (fixedAmount !== null ? fixedAmount : 0);
      break;

    case 'TIP_MARKUP':
    default:
      rawFinal = purchaseCostInclGst * (1 + percent / 100);
      break;
  }

  const finalPriceWithTax = roundPrice(rawFinal, rounding);
  const sellingPriceExclTax = gstRate > 0
    ? Number((finalPriceWithTax / (1 + gstRate / 100)).toFixed(2))
    : finalPriceWithTax;
  const taxAmount = Number((finalPriceWithTax - sellingPriceExclTax).toFixed(2));

  const hasCost = purchaseCostInclGst > 0;
  const profitAmount = hasCost ? Number((finalPriceWithTax - purchaseCostInclGst).toFixed(2)) : null;
  const profitPercentOnCost = hasCost && profitAmount !== null ? Number(((profitAmount / purchaseCostInclGst) * 100).toFixed(2)) : 0;
  const profitPercentOnMRP = mrp > 0 ? Number((((finalPriceWithTax - mrp) / mrp) * 100).toFixed(2)) : 0;
  const marginWarning = hasCost && finalPriceWithTax < purchaseCostInclGst;
  const usedFallbackFromZeroMrp = (mode === 'MRP_MARKUP' || mode === 'MRP_MARKUP_RS') && mrp <= 0;

  let label = `Cost +${percent}%`;
  let stage2Text = `MSP ₹${formatExactCurrency(purchaseCostInclGst)} + ${percent}%`;
  if (mode === 'NDP_INCL_GST') {
    label = `Cost (Incl. GST) +${percent}%`;
    stage2Text = `Cost ₹${formatExactCurrency(ndp)} + ${percent}%`;
  } else if (mode === 'MRP_MARKUP') {
    label = `MRP +${percent}%`;
    stage2Text = mrp > 0 ? `MRP ₹${formatExactCurrency(mrp)} + ${percent}%` : `MSP ₹${formatExactCurrency(purchaseCostInclGst)} + ${percent}%`;
  } else if (mode === 'MRP_MARKUP_RS') {
    const addRs = fixedAmount !== null ? fixedAmount : percent;
    label = `MRP +₹${formatExactCurrency(addRs)}`;
    stage2Text = mrp > 0 ? `MRP ₹${formatExactCurrency(mrp)} + ₹${formatExactCurrency(addRs)}` : `MSP ₹${formatExactCurrency(purchaseCostInclGst)} + ₹${formatExactCurrency(addRs)}`;
  } else if (mode === 'FIXED_PRICE') {
    label = `Fixed ₹${fixedAmount}`;
    stage2Text = `Fixed Price ₹${formatExactCurrency(fixedAmount)}`;
  } else if (mode === 'FIXED_PROFIT') {
    label = `Cost +₹${fixedAmount}`;
    stage2Text = `MSP ₹${formatExactCurrency(purchaseCostInclGst)} + ₹${formatExactCurrency(fixedAmount)}`;
  }
  if (bracketName) label = `${bracketName}`;

  const stage1Text = !hasCost
    ? 'Cost not entered yet (optional for Fixed ₹ / MRP rules)'
    : ndpIncludesGst
      ? `₹${formatExactCurrency(ndp)} (GST ${gstRate}% already included) → MSP ₹${formatExactCurrency(purchaseCostInclGst)}`
      : `₹${formatExactCurrency(ndp)} + ${gstRate}% GST → MSP ₹${formatExactCurrency(purchaseCostInclGst)}`;

  return {
    ...item,
    tip: purchaseCostInclGst,
    msp: purchaseCostInclGst,
    hasCost,
    usedFallbackFromZeroMrp,
    ndpIncludesGst,
    marginWarning,
    formulaSteps: {
      stage1: stage1Text,
      stage2: `${stage2Text} → Sell ₹${formatExactCurrency(finalPriceWithTax)}`
    },
    pricingRule: {
      mode,
      percent,
      fixedAmount,
      isOverride,
      ruleSource,
      bracketName,
      label
    },
    sellingPriceExclTax,
    taxAmount,
    finalPriceWithTax,
    profitAmount,
    profitPercentOnCost,
    profitPercentOnMRP
  };
}
