import React, { useState, useRef, useEffect } from 'react';
import { MapPin, ChevronDown, Plus, X } from 'lucide-react';

/**
 * Dual-mode Location combobox: lets the user freely type any location
 * OR pick from a customizable dropdown list (with optional 1-click Save to List).
 */
export default function LocationField({
  value = '',
  onChange,
  options = [],
  onAddCustomLocation,
  placeholder = 'Type or select rack / location (e.g. Rack A-1)',
  inputClassName = 'w-full pl-8 pr-14 py-2 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none text-xs'
}) {
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const [addingCustom, setAddingCustom] = useState(false);
  const [customDraft, setCustomDraft] = useState('');
  const [savingCustom, setSavingCustom] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    const onDocDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, []);

  const cleanVal = String(value || '');
  const trimmed = cleanVal.trim();
  const normalizedOpts = Array.from(
    new Set((Array.isArray(options) ? options : []).map(v => String(v || '').trim()).filter(Boolean))
  );
  const matches = trimmed
    ? normalizedOpts.filter(opt => opt.toLowerCase().includes(trimmed.toLowerCase()))
    : normalizedOpts;
  const exactExists = trimmed && normalizedOpts.some(opt => opt.toLowerCase() === trimmed.toLowerCase());

  const handleSaveCustom = async (customText = trimmed) => {
    const val = String(customText || '').trim();
    if (!val) return;
    setSavingCustom(true);
    try {
      if (onAddCustomLocation) {
        await onAddCustomLocation(val);
      }
      if (onChange) onChange(val);
      setAddingCustom(false);
      setCustomDraft('');
      setOpen(false);
    } finally {
      setSavingCustom(false);
    }
  };

  return (
    <div ref={wrapRef} className="relative space-y-1.5">
      <div className="relative">
        <MapPin className="w-3.5 h-3.5 text-rose-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={cleanVal}
          onFocus={() => {
            setOpen(true);
            setHighlightIdx(-1);
          }}
          onChange={(e) => {
            if (onChange) onChange(e.target.value);
            setOpen(true);
            setHighlightIdx(-1);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              if (!open) setOpen(true);
              if (matches.length > 0) {
                setHighlightIdx(prev => (prev < matches.length - 1 ? prev + 1 : 0));
              }
              return;
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              if (!open) setOpen(true);
              if (matches.length > 0) {
                setHighlightIdx(prev => (prev > 0 ? prev - 1 : matches.length - 1));
              }
              return;
            }
            if (e.key === 'Enter' && open) {
              e.preventDefault();
              e.stopPropagation();
              if (highlightIdx >= 0 && matches[highlightIdx]) {
                if (onChange) onChange(matches[highlightIdx]);
              }
              setOpen(false);
              setHighlightIdx(-1);
              return;
            }
            if (e.key === 'Escape' && open) {
              e.preventDefault();
              e.stopPropagation();
              setOpen(false);
              setHighlightIdx(-1);
            }
          }}
          placeholder={placeholder}
          className={inputClassName}
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
          {cleanVal && (
            <button
              type="button"
              onClick={() => { if (onChange) onChange(''); }}
              className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              title="Clear location"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen(o => !o)}
            className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
            title="Show saved locations"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>

        {open && (
          <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl z-40 max-h-56 overflow-y-auto divide-y divide-slate-100 text-xs">
            {trimmed && !exactExists && onAddCustomLocation && (
              <button
                type="button"
                disabled={savingCustom}
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSaveCustom(trimmed);
                }}
                className="w-full px-3 py-2 text-left bg-blue-50/70 hover:bg-blue-100 text-blue-800 font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>{savingCustom ? 'Saving...' : `Save "${trimmed}" to Locations List`}</span>
              </button>
            )}
            {matches.map((opt, idx) => (
              <button
                key={opt}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  if (onChange) onChange(opt);
                  setAddingCustom(false);
                  setOpen(false);
                  setHighlightIdx(-1);
                }}
                className={`w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center justify-between cursor-pointer ${
                  highlightIdx === idx
                    ? 'bg-blue-100 font-bold text-blue-950'
                    : opt.toLowerCase() === trimmed.toLowerCase()
                    ? 'bg-slate-100 font-bold text-slate-900'
                    : 'text-slate-700 font-medium'
                }`}
              >
                <span>{opt}</span>
                {opt.toLowerCase() === trimmed.toLowerCase() && (
                  <span className="text-[10px] text-emerald-700 font-bold">Selected</span>
                )}
              </button>
            ))}
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                setAddingCustom(true);
                setCustomDraft('');
                setOpen(false);
              }}
              className="w-full px-3 py-2 text-left bg-slate-50 hover:bg-blue-50 text-blue-700 font-bold flex items-center gap-1.5 cursor-pointer sticky bottom-0 border-t border-slate-200"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>+ Add Custom Location...</span>
            </button>
          </div>
        )}
      </div>

      {addingCustom && (
        <div className="flex items-center gap-1.5 animate-pop">
          <input
            type="text"
            autoFocus
            value={customDraft}
            onChange={(e) => setCustomDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                handleSaveCustom(customDraft);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setAddingCustom(false);
              }
            }}
            placeholder="e.g. Rack C-2, Upper Shelf"
            className="flex-1 min-w-0 px-2.5 py-1.5 bg-white border border-blue-400 rounded-xl text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
          />
          <button
            type="button"
            disabled={savingCustom || !customDraft.trim()}
            onClick={() => handleSaveCustom(customDraft)}
            className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-40 text-white rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Plus className="w-3 h-3" />
            <span>{savingCustom ? 'Saving...' : 'Save'}</span>
          </button>
          <button
            type="button"
            onClick={() => setAddingCustom(false)}
            className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
            title="Cancel"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
