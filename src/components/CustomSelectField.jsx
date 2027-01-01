import React, { useState, useRef, useEffect, useLayoutEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Plus, X } from 'lucide-react';
import { advanceFormFocus, retreatFormFocus } from '../utils/modalHelper';

/**
 * Keyboard-first custom dropdown with optional inline "+ Add Custom..." persistence.
 * Uses a body portal (fixed positioning) so menus never clip inside tables or
 * overflow-hidden modals, and avoids native <select>.showPicker() gesture failures.
 *
 * Keyboard behavior:
 * - Enter / Space / ArrowDown / ArrowUp (closed): opens dropdown immediately
 * - Type characters (closed or open): live type-ahead filter
 * - ArrowDown / ArrowUp (open): moves highlight
 * - Enter (open): selects highlighted option and advances to next form field
 * - Escape (open): closes only the dropdown, keeping focus on trigger
 * - Backspace (closed): steps back to previous form field
 */
export default function CustomSelectField({
  value = '',
  onChange,
  options = [],
  placeholder = '-- Select --',
  showPlaceholder = true,
  allowCustom = true,
  customOptionLabel = '+ Add Custom...',
  customInputPlaceholder = 'Type custom value...',
  onAddCustomOption,
  selectClassName = 'w-full px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl font-semibold text-zinc-900 focus:bg-white focus:border-zinc-900 focus:outline-none',
  addButtonLabel = 'Save',
  compact = false,
  advanceOnSelect = true,
  onAfterSelect,
  onFocus,
  triggerDataAttrs = {}
}) {
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [searchText, setSearchText] = useState('');
  const [menuStyle, setMenuStyle] = useState(null);
  const [addingCustom, setAddingCustom] = useState(false);
  const [customDraft, setCustomDraft] = useState('');
  const [savingCustom, setSavingCustom] = useState(false);

  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const searchResetTimerRef = useRef(null);
  const canAddCustom = allowCustom && typeof onAddCustomOption === 'function';

  const normalizedOptions = useMemo(
    () =>
      Array.from(
        new Set(
          (Array.isArray(options) ? options : [])
            .map((v) => String(v ?? '').trim())
            .filter(Boolean)
        )
      ),
    [options]
  );

  const trimmedVal = String(value ?? '').trim();
  const displayOptions = useMemo(() => {
    if (
      trimmedVal &&
      trimmedVal !== '__CUSTOM__' &&
      !normalizedOptions.some((o) => o.toLowerCase() === trimmedVal.toLowerCase())
    ) {
      return [trimmedVal, ...normalizedOptions];
    }
    return normalizedOptions;
  }, [normalizedOptions, trimmedVal]);

  const allItems = useMemo(() => {
    const items = [];
    if (showPlaceholder) {
      items.push({ value: '', label: placeholder, isPlaceholder: true });
    }
    displayOptions.forEach((opt) => {
      items.push({ value: opt, label: opt, isPlaceholder: false });
    });
    if (canAddCustom) {
      items.push({ value: '__CUSTOM__', label: customOptionLabel, isCustomAction: true });
    }
    return items;
  }, [showPlaceholder, placeholder, displayOptions, canAddCustom, customOptionLabel]);

  const visibleItems = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return allItems;
    const filtered = allItems.filter((item) => {
      if (item.isCustomAction) return true;
      if (item.isPlaceholder) return false;
      return item.label.toLowerCase().includes(q);
    });
    return filtered.length > 0 ? filtered : allItems;
  }, [allItems, searchText]);

  const displayLabel = addingCustom
    ? customOptionLabel
    : trimmedVal || (showPlaceholder ? placeholder : (displayOptions[0] || placeholder));

  const isPlaceholderShown = !addingCustom && !trimmedVal && showPlaceholder;

  const updateMenuPosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const viewportH = window.innerHeight || document.documentElement.clientHeight || 800;
    const viewportW = window.innerWidth || document.documentElement.clientWidth || 1200;
    const estMaxH = Math.min(260, Math.max(120, allItems.length * 34 + 16));
    const spaceBelow = viewportH - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < Math.min(180, estMaxH) && spaceAbove > spaceBelow;
    const minWidth = compact ? Math.max(rect.width, 96) : Math.max(rect.width, 190);
    const maxWidth = Math.min(Math.max(minWidth, 320), viewportW - 16);
    let left = rect.left;
    if (left + minWidth > viewportW - 8) {
      left = Math.max(8, rect.right - minWidth);
    }

    setMenuStyle({
      position: 'fixed',
      left,
      minWidth,
      maxWidth,
      maxHeight: Math.max(110, Math.min(260, openUpward ? spaceAbove : spaceBelow)),
      top: openUpward ? undefined : rect.bottom + 4,
      bottom: openUpward ? viewportH - rect.top + 4 : undefined,
      zIndex: 90
    });
  };

  const openMenu = (seedSearch = '') => {
    if (addingCustom) return;
    setSearchText(seedSearch);
    const q = seedSearch.trim().toLowerCase();
    let initialIdx = 0;
    if (q) {
      const hit = allItems.findIndex(
        (it) => !it.isPlaceholder && !it.isCustomAction && it.label.toLowerCase().includes(q)
      );
      if (hit >= 0) initialIdx = 0; // visibleItems filters to matches first
    } else {
      const curIdx = allItems.findIndex((it) => it.value === trimmedVal);
      if (curIdx >= 0) initialIdx = curIdx;
    }
    setHighlightIdx(initialIdx);
    setOpen(true);
  };

  const closeMenu = () => {
    setOpen(false);
    setSearchText('');
    if (searchResetTimerRef.current) {
      clearTimeout(searchResetTimerRef.current);
      searchResetTimerRef.current = null;
    }
  };

  const scheduleSearchReset = () => {
    if (searchResetTimerRef.current) clearTimeout(searchResetTimerRef.current);
    searchResetTimerRef.current = setTimeout(() => {
      setSearchText('');
      searchResetTimerRef.current = null;
    }, 900);
  };

  useLayoutEffect(() => {
    if (!open) return;
    updateMenuPosition();
  }, [open, visibleItems.length]);

  useEffect(() => {
    if (!open) return;
    const onOutsideMouseDown = (e) => {
      if (triggerRef.current?.contains(e.target)) return;
      if (menuRef.current?.contains(e.target)) return;
      closeMenu();
    };
    const onScrollOrResize = () => {
      if (!triggerRef.current || !document.body.contains(triggerRef.current)) {
        closeMenu();
        return;
      }
      updateMenuPosition();
    };
    document.addEventListener('mousedown', onOutsideMouseDown);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', onOutsideMouseDown);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [open, allItems.length]);

  useEffect(() => {
    if (!open) return;
    const optEl = menuRef.current?.querySelector(`[data-ssm-opt-idx="${highlightIdx}"]`);
    if (optEl && typeof optEl.scrollIntoView === 'function') {
      optEl.scrollIntoView({ block: 'nearest' });
    }
  }, [open, highlightIdx, visibleItems.length]);

  useEffect(() => {
    return () => {
      if (searchResetTimerRef.current) clearTimeout(searchResetTimerRef.current);
    };
  }, []);

  const commitSelection = (item, fromKeyboard = false) => {
    closeMenu();
    if (!item) return;

    if (item.value === '__CUSTOM__') {
      setAddingCustom(true);
      setCustomDraft('');
      return;
    }

    setAddingCustom(false);
    if (onChange) onChange(item.value);

    if (fromKeyboard && advanceOnSelect) {
      setTimeout(() => {
        if (typeof onAfterSelect === 'function') {
          const handled = onAfterSelect(item.value, triggerRef.current);
          if (handled) return;
        }
        if (triggerRef.current && document.body.contains(triggerRef.current)) {
          advanceFormFocus(triggerRef.current);
        }
      }, 0);
    } else if (triggerRef.current && document.body.contains(triggerRef.current)) {
      triggerRef.current.focus();
    }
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
      setTimeout(() => {
        if (triggerRef.current && document.body.contains(triggerRef.current)) {
          triggerRef.current.focus();
          if (advanceOnSelect) advanceFormFocus(triggerRef.current);
        }
      }, 10);
    } finally {
      setSavingCustom(false);
    }
  };

  const handleTriggerKeyDown = (e) => {
    if (e.ctrlKey && e.key === 'Enter') {
      closeMenu();
      return;
    }

    if (e.key === 'Tab') {
      closeMenu();
      return;
    }

    if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        e.stopPropagation();
        closeMenu();
      }
      return;
    }

    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        openMenu('');
        return;
      }
      if (e.key === 'Backspace' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (retreatFormFocus(triggerRef.current)) {
          e.preventDefault();
          e.stopPropagation();
        }
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        openMenu(e.key);
        scheduleSearchReset();
      }
      return;
    }

    // Menu IS open
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      setHighlightIdx((idx) => (idx < visibleItems.length - 1 ? idx + 1 : 0));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      setHighlightIdx((idx) => (idx > 0 ? idx - 1 : visibleItems.length - 1));
      return;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      e.stopPropagation();
      setHighlightIdx(0);
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      e.stopPropagation();
      setHighlightIdx(Math.max(0, visibleItems.length - 1));
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      e.stopPropagation();
      commitSelection(visibleItems[highlightIdx] || visibleItems[0], true);
      return;
    }
    if (e.key === 'Backspace' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      e.stopPropagation();
      if (searchText.length > 0) {
        setSearchText((s) => s.slice(0, -1));
        setHighlightIdx(0);
        scheduleSearchReset();
      } else {
        closeMenu();
      }
      return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      e.stopPropagation();
      setSearchText((s) => s + e.key);
      setHighlightIdx(0);
      scheduleSearchReset();
    }
  };

  const menuPortal =
    open && menuStyle && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            role="listbox"
            style={menuStyle}
            onMouseDown={(e) => e.preventDefault()}
            className="bg-white border border-zinc-300 rounded-xl shadow-2xl py-1 overflow-y-auto text-xs"
          >
            {searchText.trim() && (
              <div className="px-2.5 py-1 mb-0.5 border-b border-zinc-100 flex items-center justify-between gap-2 text-[10px] font-bold text-blue-700 bg-blue-50/70">
                <span>Filter: &quot;{searchText}&quot;</span>
                <button
                  type="button"
                  onClick={() => { setSearchText(''); setHighlightIdx(0); }}
                  className="text-zinc-500 hover:text-zinc-900 cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}
            {visibleItems.map((item, idx) => {
              const isSelected = !item.isCustomAction && item.value === trimmedVal;
              const isHighlighted = idx === highlightIdx;
              return (
                <button
                  key={`${item.value || '__EMPTY__'}_${idx}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  data-ssm-opt-idx={idx}
                  onMouseEnter={() => setHighlightIdx(idx)}
                  onClick={() => commitSelection(item, false)}
                  className={`w-full text-left flex items-center justify-between gap-2 px-2.5 py-1.5 cursor-pointer transition-colors ${
                    item.isCustomAction
                      ? isHighlighted
                        ? 'bg-blue-600 text-white font-bold border-t border-zinc-100 mt-0.5'
                        : 'text-blue-700 font-bold border-t border-zinc-100 mt-0.5 hover:bg-blue-50'
                      : isHighlighted
                        ? 'bg-zinc-900 text-white font-bold'
                        : isSelected
                          ? 'bg-zinc-100 text-zinc-950 font-bold'
                          : item.isPlaceholder
                            ? 'text-zinc-400 font-semibold'
                            : 'text-zinc-800 font-semibold hover:bg-zinc-50'
                  }`}
                >
                  <span className="truncate">{item.label}</span>
                  {isSelected && !item.isCustomAction && (
                    <Check className={`w-3.5 h-3.5 shrink-0 ${isHighlighted ? 'text-emerald-300' : 'text-emerald-600'}`} />
                  )}
                </button>
              );
            })}
          </div>,
          document.body
        )
      : null;

  return (
    <div className={compact ? 'w-full' : 'space-y-1.5'}>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        data-ssm-select-trigger="1"
        {...triggerDataAttrs}
        onFocus={(e) => {
          if (onFocus) onFocus(e);
        }}
        onBlur={(e) => {
          // Close cleanly when focus leaves trigger (and isn't inside menu portal)
          if (open && !menuRef.current?.contains(e.relatedTarget)) {
            closeMenu();
          }
        }}
        onClick={() => {
          if (addingCustom) return;
          if (open) {
            closeMenu();
          } else {
            openMenu('');
          }
          triggerRef.current?.focus();
        }}
        onKeyDown={handleTriggerKeyDown}
        className={`${selectClassName} flex items-center justify-between gap-1.5 text-left cursor-pointer ${
          open ? 'ring-2 ring-zinc-900/15 border-zinc-900 bg-white' : ''
        }`}
      >
        <span className={`truncate ${isPlaceholderShown ? 'text-zinc-400 font-semibold' : ''}`}>
          {displayLabel}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-zinc-500 transition-transform ${open ? 'rotate-180 text-zinc-900' : ''}`}
          aria-hidden="true"
        />
      </button>

      {menuPortal}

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
                e.stopPropagation();
                setAddingCustom(false);
                setTimeout(() => triggerRef.current?.focus(), 0);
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
            onClick={() => {
              setAddingCustom(false);
              setTimeout(() => triggerRef.current?.focus(), 0);
            }}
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
