import React, { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';

/**
 * Reusable styled <select> dropdown with an inline "+ Add Custom..." option
 * that persists newly added values via onAddCustomOption(newValue).
 */
export default function CustomSelectField({
  value = '',
  onChange,
  options = [],
  placeholder = '-- Select --',
  customOptionLabel = '+ Add Custom...',
  customInputPlaceholder = 'Type custom value...',
  onAddCustomOption,
  selectClassName = 'w-full px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl font-semibold text-zinc-900 focus:bg-white focus:border-zinc-900 focus:outline-none',
  addButtonLabel = 'Save'
}) {
  const [addingCustom, setAddingCustom] = useState(false);
  const [customDraft, setCustomDraft] = useState('');
  const [savingCustom, setSavingCustom] = useState(false);

  const normalizedOptions = Array.from(
    new Set(
      (Array.isArray(options) ? options : [])
        .map(v => String(v || '').trim())
        .filter(Boolean)
    )
  );

  // Include current record value in selectable list if it isn't in saved defaults yet
  const trimmedVal = String(value || '').trim();
  const displayOptions =
    trimmedVal &&
    trimmedVal !== '__CUSTOM__' &&
    !normalizedOptions.some(o => o.toLowerCase() === trimmedVal.toLowerCase())
      ? [trimmedVal, ...normalizedOptions]
      : normalizedOptions;

  const handleSelectChange = (e) => {
    const next = e.target.value;
    if (next === '__CUSTOM__') {
      setAddingCustom(true);
      setCustomDraft('');
      return;
    }
    setAddingCustom(false);
    if (onChange) onChange(next);
  };

  const handleConfirmCustom = async () => {
    const clean = customDraft.trim();
    if (!clean) return;
    setSavingCustom(true);
    try {
      if (onAddCustomOption) {
        await onAddCustomOption(clean);
      }
      if (onChange) onChange(clean);
      setAddingCustom(false);
      setCustomDraft('');
    } finally {
      setSavingCustom(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <select
        value={addingCustom ? '__CUSTOM__' : trimmedVal}
        onChange={handleSelectChange}
        className={selectClassName}
      >
        <option value="">{placeholder}</option>
        {displayOptions.map(opt => (
          <option key={opt} value={opt}>{opt}</option>
        ))}
        <option value="__CUSTOM__">{customOptionLabel}</option>
      </select>

      {addingCustom && (
        <div className="flex items-center gap-1.5 animate-pop">
          <input
            type="text"
            autoFocus
            value={customDraft}
            onChange={(e) => {
              setCustomDraft(e.target.value);
              if (onChange) onChange(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                handleConfirmCustom();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setAddingCustom(false);
              }
            }}
            placeholder={customInputPlaceholder}
            className="flex-1 min-w-0 px-2.5 py-1 bg-white border border-blue-400 rounded-lg text-xs font-semibold text-zinc-900 focus:border-blue-600 focus:outline-none"
          />
          <button
            type="button"
            disabled={savingCustom || !customDraft.trim()}
            onClick={handleConfirmCustom}
            className="px-2.5 py-1 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-40 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
            title="Save to reusable dropdown list"
          >
            {savingCustom ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
            <span>{addButtonLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => setAddingCustom(false)}
            className="p-1 text-zinc-400 hover:text-zinc-700 rounded-lg cursor-pointer"
            title="Cancel"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
