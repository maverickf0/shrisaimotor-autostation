import React, { useState } from 'react';
import { ShieldCheck, UserCheck, Lock, ArrowRight, Cog, AlertCircle, Sparkles, X } from 'lucide-react';
import { verifyPinApi } from '../api';
import { backdropCloseProps } from '../utils/modalHelper';

export default function LoginModal({ isOpen, onClose, currentRole, onLoginSuccess, hasWorkerPin }) {
  if (!isOpen) return null;

  const [selectedRole, setSelectedRole] = useState(currentRole || 'WORKER');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    // If worker and no pin required, log in directly
    if (selectedRole === 'WORKER' && !hasWorkerPin) {
      onLoginSuccess('WORKER');
      onClose();
      return;
    }

    if (!pin) {
      setError('Please enter your 4-digit PIN');
      return;
    }

    setLoading(true);
    try {
      const res = await verifyPinApi(selectedRole, pin);
      if (res && res.authorized) {
        onLoginSuccess(selectedRole);
        onClose();
      } else {
        setError(selectedRole === 'OWNER' ? 'Incorrect Owner PIN (Default is 1234)' : 'Incorrect Worker PIN');
      }
    } catch (err) {
      setError(err.message || 'Verification failed');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickWorkerLogin = () => {
    if (!hasWorkerPin) {
      onLoginSuccess('WORKER');
      onClose();
    } else {
      setSelectedRole('WORKER');
    }
  };

  return (
    <div {...backdropCloseProps(() => { if (currentRole) onClose(); })} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 animate-pop">
      <div className="bg-white rounded-3xl shadow-elevated border border-slate-200/90 w-full max-w-lg overflow-hidden">
        
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-blue-950 px-8 py-6 text-white text-center relative border-b border-slate-800">
          {currentRole && (
            <button 
              onClick={onClose}
              className="absolute right-5 top-5 text-slate-400 hover:text-white p-1 rounded-xl hover:bg-white/10 transition"
            >
              <X className="w-5 h-5" />
            </button>
          )}
          <div className="w-14 h-14 bg-blue-600 text-white rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-md shadow-blue-600/30">
            <Cog className="w-7 h-7 animate-spin-slow" />
          </div>
          <h2 className="text-xl font-black">Choose Access Role</h2>
          <p className="text-xs text-slate-400 mt-1">
            Select your account profile to access Shrisaimotor
          </p>
        </div>

        {/* Modal Body */}
        <div className="p-8 space-y-6">
          
          {/* Role Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            
            {/* Owner Role Card */}
            <div
              onClick={() => { setSelectedRole('OWNER'); setError(''); setPin(''); }}
              className={`p-5 rounded-2xl border-2 cursor-pointer transition text-left flex flex-col justify-between ${
                selectedRole === 'OWNER'
                  ? 'border-blue-600 bg-blue-50/50 ring-4 ring-blue-500/10 shadow-sm'
                  : 'border-slate-200 hover:border-slate-300 bg-white'
              }`}
            >
              <div>
                <div className="w-10 h-10 bg-blue-100 text-blue-700 rounded-xl flex items-center justify-center mb-3">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h3 className="font-extrabold text-base text-slate-900">Owner Dashboard</h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Full control: Costs (NDP), profit margins, price edits, supplier PDF uploads & settings.
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-blue-600">
                <span>Requires PIN</span>
                <Lock className="w-3.5 h-3.5" />
              </div>
            </div>

            {/* Worker Role Card */}
            <div
              onClick={() => { setSelectedRole('WORKER'); setError(''); setPin(''); }}
              className={`p-5 rounded-2xl border-2 cursor-pointer transition text-left flex flex-col justify-between ${
                selectedRole === 'WORKER'
                  ? 'border-emerald-600 bg-emerald-50/50 ring-4 ring-emerald-500/10 shadow-sm'
                  : 'border-slate-200 hover:border-slate-300 bg-white'
              }`}
            >
              <div>
                <div className="w-10 h-10 bg-emerald-100 text-emerald-700 rounded-xl flex items-center justify-center mb-3">
                  <UserCheck className="w-5 h-5" />
                </div>
                <h3 className="font-extrabold text-base text-slate-900">Worker / Counter</h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Sales view only: Selling rates, MRP, product details & quote slips. Cost & profits hidden.
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-emerald-700">
                <span>{hasWorkerPin ? 'Requires Worker PIN' : 'Instant Counter Access'}</span>
                <Sparkles className="w-3.5 h-3.5" />
              </div>
            </div>

          </div>

          {/* Error notice */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-3.5 flex items-center gap-2.5 text-red-900 text-xs font-bold animate-pop">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Form / PIN Input */}
          <form onSubmit={handleSubmit} className="space-y-4">
            
            {(selectedRole === 'OWNER' || hasWorkerPin) ? (
              <div>
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-2">
                  Enter {selectedRole === 'OWNER' ? 'Owner PIN (Default: 1234)' : 'Worker PIN'}:
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-3 text-slate-400">
                    <Lock className="w-5 h-5" />
                  </span>
                  <input
                    type="password"
                    maxLength={8}
                    autoFocus
                    placeholder="••••"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    className="w-full pl-12 pr-4 py-3 bg-slate-50 border-2 border-slate-200 focus:border-blue-600 rounded-2xl text-xl font-bold font-mono tracking-widest text-slate-900 focus:outline-none focus:bg-white transition"
                  />
                </div>
                {selectedRole === 'OWNER' && (
                  <p className="text-[11px] text-slate-400 mt-1.5 italic">
                    * Default Owner PIN is <strong className="text-blue-600 font-mono">1234</strong> (you can change this inside Settings anytime).
                  </p>
                )}
              </div>
            ) : (
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-xs text-emerald-900">
                <strong>Instant Counter Staff Access:</strong> No PIN required for workers. Ready to look up prices and generate customer estimates.
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className={`w-full py-3.5 text-white font-extrabold rounded-2xl text-sm transition shadow-lg flex items-center justify-center gap-2 ${
                selectedRole === 'OWNER'
                  ? 'bg-blue-600 hover:bg-blue-700 shadow-blue-600/30'
                  : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/30'
              } disabled:opacity-50`}
            >
              <span>Continue to {selectedRole === 'OWNER' ? 'Owner Dashboard' : 'Counter View'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

          </form>

        </div>

      </div>
    </div>
  );
}
