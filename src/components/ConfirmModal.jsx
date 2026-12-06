import React from 'react';
import { AlertTriangle, AlertCircle, HelpCircle, CheckCircle, X } from 'lucide-react';
import { backdropCloseProps } from '../utils/modalHelper';

export default function ConfirmModal({
  isOpen,
  title = 'Please Confirm',
  message = 'Are you sure you want to proceed with this action?',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  type = 'warning', // 'danger', 'warning', 'primary', 'success'
  onConfirm,
  onCancel,
  children
}) {
  if (!isOpen) return null;

  const typeConfig = {
    danger: {
      icon: AlertCircle,
      iconBg: 'bg-red-100 text-red-600',
      confirmBtn: 'bg-red-600 hover:bg-red-700 text-white',
      border: 'border-red-200'
    },
    warning: {
      icon: AlertTriangle,
      iconBg: 'bg-amber-100 text-amber-700',
      confirmBtn: 'bg-amber-600 hover:bg-amber-700 text-white',
      border: 'border-amber-200'
    },
    primary: {
      icon: HelpCircle,
      iconBg: 'bg-zinc-100 text-zinc-900',
      confirmBtn: 'bg-zinc-900 hover:bg-zinc-800 text-white',
      border: 'border-zinc-200'
    },
    success: {
      icon: CheckCircle,
      iconBg: 'bg-emerald-100 text-emerald-700',
      confirmBtn: 'bg-emerald-600 hover:bg-emerald-700 text-white',
      border: 'border-emerald-200'
    }
  }[type] || {
    icon: HelpCircle,
    iconBg: 'bg-zinc-100 text-zinc-900',
    confirmBtn: 'bg-zinc-900 hover:bg-zinc-800 text-white',
    border: 'border-zinc-200'
  };

  const Icon = typeConfig.icon;

  return (
    <div {...backdropCloseProps(onCancel)} className="fixed inset-0 z-[80] flex items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-4 animate-pop print:hidden">
      <div className={`bg-white rounded-3xl shadow-elevated border ${typeConfig.border} w-full max-w-md overflow-hidden flex flex-col p-6 space-y-4`}>
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${typeConfig.iconBg}`}>
              <Icon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-zinc-900">{title}</h3>
            </div>
          </div>
          <button
            onClick={onCancel}
            className="text-zinc-400 hover:text-zinc-700 p-1 rounded-xl hover:bg-zinc-100 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="text-xs text-zinc-600 leading-relaxed">
          {message}
          {children}
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-zinc-100">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-600 hover:bg-zinc-100 transition cursor-pointer"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer ${typeConfig.confirmBtn}`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
