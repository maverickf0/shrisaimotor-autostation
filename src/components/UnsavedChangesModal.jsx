import React from 'react';
import { AlertTriangle, Save, Trash2, ArrowLeft } from 'lucide-react';
import { backdropCloseProps } from '../utils/modalHelper';

/**
 * Reusable dirty-close confirmation dialog for full-screen editors.
 * Esc or clicking outside keeps editing (safest default).
 */
export default function UnsavedChangesModal({
  isOpen,
  title = 'Unsaved Changes',
  message = 'You have unsaved changes. What would you like to do before closing?',
  saveLabel = 'Save & Close',
  discardLabel = 'Discard',
  keepLabel = 'Keep Editing',
  saving = false,
  onSave,
  onDiscard,
  onKeepEditing
}) {
  if (!isOpen) return null;

  return (
    <div
      {...backdropCloseProps(onKeepEditing)}
      className="fixed inset-0 z-[95] flex items-center justify-center bg-zinc-950/65 p-4 animate-pop print:hidden"
    >
      <div className="bg-white border border-zinc-200 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden">
        <div className="px-6 pt-5 pb-4 flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-extrabold text-zinc-900 leading-tight">{title}</h3>
            <p className="text-xs text-zinc-600 mt-1 leading-relaxed">{message}</p>
          </div>
        </div>

        <div className="px-6 py-3.5 bg-zinc-50 border-t border-zinc-200/80 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={onDiscard}
            className="px-3.5 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 mr-auto"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{discardLabel}</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={onKeepEditing}
            className="px-3.5 py-2 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-100 text-zinc-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{keepLabel}</span>
          </button>

          {typeof onSave === 'function' && (
            <button
              type="button"
              disabled={saving}
              onClick={onSave}
              className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5 text-emerald-400" />
              <span>{saving ? 'Saving...' : saveLabel}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
