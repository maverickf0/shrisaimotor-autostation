import React from 'react';

export const DEFAULT_QUOTE_FIELDS = {
  serial: true,
  partCode: true,
  description: true,
  gst: true,
  mrp: true,
  qty: true,
  unitRate: true,
  total: true,
  taxSummary: true,
  bankDetails: true,
  address: true,
  phone: true,
  validity: true
};

export const QUOTE_FIELD_LABELS = [
  { key: 'serial', label: '#' },
  { key: 'partCode', label: 'Part Code' },
  { key: 'description', label: 'Description' },
  { key: 'gst', label: 'GST %' },
  { key: 'mrp', label: 'Printed MRP' },
  { key: 'qty', label: 'Qty' },
  { key: 'unitRate', label: 'Unit Rate' },
  { key: 'total', label: 'Total (₹)' },
  { key: 'taxSummary', label: 'Tax Breakdown' },
  { key: 'bankDetails', label: 'Bank Details' },
  { key: 'phone', label: 'Phone' },
  { key: 'address', label: 'Address' },
  { key: 'validity', label: 'Validity' }
];

export const PRESET_BRAND_LOGOS = [
  { id: 'exide', label: 'EXIDE', sub: 'Batteries', accent: '#DC2626', iconType: 'battery' },
  { id: 'castrol', label: 'CASTROL', sub: 'Oils & Lubes', accent: '#15803D', iconType: 'oil' },
  { id: 'bkt', label: 'BKT', sub: 'Tractor Tyres', accent: '#1E3A8A', iconType: 'tyre' },
  { id: 'rotavator', label: 'ROTAVATOR', sub: 'Implements', accent: '#B45309', iconType: 'rotavator' },
  { id: 'tractor_spares', label: 'TRACTOR', sub: 'Genuine Spares', accent: '#374151', iconType: 'tractor' },
  { id: 'batteries', label: 'BATTERIES', sub: '2W / 4W / Inv', accent: '#B91C1C', iconType: 'battery' },
  { id: 'tyres', label: 'TYRES & TUBES', sub: 'All Sizes', accent: '#0F172A', iconType: 'tyre' },
  { id: 'oils', label: 'OILS & GREASE', sub: 'Lubricants', accent: '#047857', iconType: 'oil' }
];

export function PresetLogoSvg({ iconType, accent }) {
  if (iconType === 'battery') {
    return (
      <svg viewBox="0 0 28 24" className="w-6 h-5 shrink-0" fill="none">
        <rect x="2" y="5" width="24" height="17" rx="2.5" stroke={accent} strokeWidth="2" />
        <rect x="6" y="2" width="4" height="3" rx="0.8" fill={accent} />
        <rect x="18" y="2" width="4" height="3" rx="0.8" fill={accent} />
        <path d="M15 9l-3 4.5h3.5L13 18" stroke={accent} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (iconType === 'oil') {
    return (
      <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none">
        <path d="M12 2.5C12 2.5 5.5 10 5.5 14.5a6.5 6.5 0 0013 0C18.5 10 12 2.5 12 2.5z" stroke={accent} strokeWidth="2" />
        <path d="M9.5 15.5a2.5 2.5 0 002.5 2.5" stroke={accent} strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (iconType === 'tyre') {
    return (
      <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none">
        <circle cx="12" cy="12" r="9" stroke={accent} strokeWidth="2.5" />
        <circle cx="12" cy="12" r="4" stroke={accent} strokeWidth="1.8" />
        <path d="M12 3v5M12 16v5M3 12h5M16 12h5" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
  if (iconType === 'rotavator') {
    return (
      <svg viewBox="0 0 28 24" className="w-6 h-5 shrink-0" fill="none">
        <path d="M3 7h22M5 7v5M23 7v5" stroke={accent} strokeWidth="2" strokeLinecap="round" />
        <circle cx="9" cy="15" r="4.5" stroke={accent} strokeWidth="1.8" strokeDasharray="3 2" />
        <circle cx="19" cy="15" r="4.5" stroke={accent} strokeWidth="1.8" strokeDasharray="3 2" />
        <path d="M9 15h10" stroke={accent} strokeWidth="1.8" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 28 24" className="w-6 h-5 shrink-0" fill="none">
      <circle cx="8" cy="16" r="5" stroke={accent} strokeWidth="2" />
      <circle cx="21" cy="17.5" r="3.5" stroke={accent} strokeWidth="2" />
      <path d="M8 11h8l3 4h4v-3.5l-4-2.5V5h-8v6" stroke={accent} strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

export const compressImageToDataUrl = (file, maxHeight = 140) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('Unsupported image format'));
      img.onload = () => {
        const scale = img.height > maxHeight ? maxHeight / img.height : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const isTransparentType = file.type === 'image/png' || file.type === 'image/webp' || file.type === 'image/svg+xml';
        resolve(canvas.toDataURL(isTransparentType ? 'image/png' : 'image/jpeg', 0.88));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

export const readLocalJson = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

export const resolveQuoteCustomization = (settings = {}) => {
  const visibleFields = {
    ...DEFAULT_QUOTE_FIELDS,
    ...readLocalJson('ssm_quote_visible_fields_v1', {}),
    ...(settings?.quoteVisibleFields && typeof settings.quoteVisibleFields === 'object' ? settings.quoteVisibleFields : {})
  };
  const activePresetLogos = Array.isArray(settings?.quotePresetLogos)
    ? settings.quotePresetLogos
    : readLocalJson('ssm_quote_preset_logos_v1', []);
  const customLogos = Array.isArray(settings?.quoteCustomLogos)
    ? settings.quoteCustomLogos
    : readLocalJson('ssm_quote_custom_logos_v1', []);
  const logoPosition = settings?.quoteLogoPosition || (typeof localStorage !== 'undefined' ? localStorage.getItem('ssm_quote_logo_pos_v1') : null) || 'TOP';

  return { visibleFields, activePresetLogos, customLogos, logoPosition };
};
