import React, { useState } from 'react';
import { X, Building2, Phone, MapPin, Receipt, Check, AlertCircle, Landmark } from 'lucide-react';
import { updateBranchDetailsApi } from '../api';
import { backdropCloseProps } from '../utils/modalHelper';

export default function BranchModal({ isOpen, onClose, currentSettings, onSaved }) {
  if (!isOpen) return null;

  const [storeName, setStoreName] = useState(currentSettings?.storeName || 'Shrisaimotor');
  const [branchName, setBranchName] = useState(currentSettings?.branchName || 'Main Auto Spares Branch');
  const [branchPhone, setBranchPhone] = useState(currentSettings?.branchPhone || '');
  const [branchAddress, setBranchAddress] = useState(currentSettings?.branchAddress || '');
  const [branchGstin, setBranchGstin] = useState(currentSettings?.branchGstin || '');
  const [dealerCode, setDealerCode] = useState(currentSettings?.dealerCode || '16301');
  const [exideDealerName, setExideDealerName] = useState(currentSettings?.exideDealerName || 'SHREE SAI MOTORS');
  const [bankName, setBankName] = useState(currentSettings?.bankName || '');
  const [bankAccountName, setBankAccountName] = useState(currentSettings?.bankAccountName || '');
  const [bankAccountNumber, setBankAccountNumber] = useState(currentSettings?.bankAccountNumber || '');
  const [bankIfsc, setBankIfsc] = useState(currentSettings?.bankIfsc || '');
  const [bankBranch, setBankBranch] = useState(currentSettings?.bankBranch || '');
  const [bankUpiId, setBankUpiId] = useState(currentSettings?.bankUpiId || '');
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSave = async (e) => {
    e.preventDefault();
    if (!branchName.trim()) {
      setErrorMsg('Branch Name cannot be empty');
      return;
    }

    setSaving(true);
    setErrorMsg('');
    try {
      const res = await updateBranchDetailsApi({
        storeName: storeName.trim() || 'Shrisaimotor',
        branchName: branchName.trim(),
        branchPhone: branchPhone.trim(),
        branchAddress: branchAddress.trim(),
        branchGstin: branchGstin.trim().toUpperCase(),
        dealerCode: dealerCode.trim(),
        exideDealerName: exideDealerName.trim(),
        bankName: bankName.trim(),
        bankAccountName: bankAccountName.trim(),
        bankAccountNumber: bankAccountNumber.trim(),
        bankIfsc: bankIfsc.trim().toUpperCase(),
        bankBranch: bankBranch.trim(),
        bankUpiId: bankUpiId.trim()
      });

      if (res && res.success) {
        setSuccessMsg('Store & Branch details updated successfully!');
        if (onSaved) onSaved();
        setTimeout(() => {
          onClose();
        }, 1200);
      } else {
        throw new Error(res.error || 'Failed to save branch details');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Error saving branch details');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div {...backdropCloseProps(onClose)} className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 backdrop-blur-xs p-4 animate-pop">
      <div className="bg-white rounded-2xl shadow-2xl border border-zinc-200/80 w-full max-w-xl max-h-[92vh] overflow-hidden flex flex-col">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between bg-zinc-50/70">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-zinc-900 text-white flex items-center justify-center shadow-xs">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-zinc-900">
                Store & Branch Configuration
              </h3>
              <p className="text-xs text-zinc-500">
                Customize store name, branch identity, and print headers
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 rounded-lg transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="p-6 space-y-4 overflow-y-auto flex-1">
          
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-medium flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Store Name */}
          <div className="space-y-1">
            <label className="text-xs font-semibold text-zinc-700">Store / Company Name</label>
            <input
              type="text"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder="e.g. Shrisaimotor"
              className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 rounded-xl text-xs font-medium text-zinc-900 focus:outline-none transition"
              required
            />
          </div>

          {/* Branch Name */}
          <div className="space-y-1">
            <label className="text-xs font-semibold text-zinc-700">Branch Name</label>
            <input
              type="text"
              value={branchName}
              onChange={(e) => setBranchName(e.target.value)}
              placeholder="e.g. Main Spares & Service Branch, Counter 2"
              className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 rounded-xl text-xs font-medium text-zinc-900 focus:outline-none transition"
              required
            />
            <p className="text-[11px] text-zinc-400">
              Displays in header and on estimate slips given to customers.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Phone Number */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-zinc-700 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-zinc-400" />
                <span>Contact Phone</span>
              </label>
              <input
                type="text"
                value={branchPhone}
                onChange={(e) => setBranchPhone(e.target.value)}
                placeholder="e.g. +91 98765 43210"
                className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 rounded-xl text-xs font-medium text-zinc-900 focus:outline-none transition"
              />
            </div>

            {/* GSTIN */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-zinc-700 flex items-center gap-1.5">
                <Receipt className="w-3.5 h-3.5 text-zinc-400" />
                <span>GSTIN / Tax ID</span>
              </label>
              <input
                type="text"
                value={branchGstin}
                onChange={(e) => setBranchGstin(e.target.value)}
                placeholder="e.g. 24AAAAA0000A1Z5"
                className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 rounded-xl text-xs font-mono font-medium text-zinc-900 focus:outline-none transition"
              />
            </div>
          </div>

          {/* Address */}
          <div className="space-y-1">
            <label className="text-xs font-semibold text-zinc-700 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-zinc-400" />
              <span>Branch Address</span>
            </label>
            <input
              type="text"
              value={branchAddress}
              onChange={(e) => setBranchAddress(e.target.value)}
              placeholder="e.g. Near Bus Stand, Main Market, Highway Road"
              className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 rounded-xl text-xs font-medium text-zinc-900 focus:outline-none transition"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-zinc-700">Exide Dealer Code</label>
              <input
                type="text"
                value={dealerCode}
                onChange={(e) => setDealerCode(e.target.value)}
                placeholder="16301"
                className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-mono font-bold text-zinc-900"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-zinc-700">Exide Dealer Name (Claim Sheet)</label>
              <input
                type="text"
                value={exideDealerName}
                onChange={(e) => setExideDealerName(e.target.value)}
                placeholder="SHREE SAI MOTORS"
                className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold uppercase text-zinc-900"
              />
            </div>
          </div>

          {/* Bank Details Section */}
          <div className="pt-3 border-t border-zinc-100 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-zinc-900">
              <Landmark className="w-4 h-4 text-blue-600" />
              <span>Bank Details (Prints on Bills, Estimates &amp; Quotations)</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-zinc-700">Bank Name</label>
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="e.g. State Bank of India"
                  className="w-full px-3 py-1.5 bg-zinc-50 border border-zinc-200 focus:bg-white focus:border-zinc-900 rounded-xl text-xs font-medium text-zinc-900 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-zinc-700">Account Holder Name</label>
                <input
                  type="text"
                  value={bankAccountName}
                  onChange={(e) => setBankAccountName(e.target.value)}
                  placeholder="e.g. Shrisaimotor"
                  className="w-full px-3 py-1.5 bg-zinc-50 border border-zinc-200 focus:bg-white focus:border-zinc-900 rounded-xl text-xs font-medium text-zinc-900 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-zinc-700">Account Number</label>
                <input
                  type="text"
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                  placeholder="e.g. 30123456789"
                  className="w-full px-3 py-1.5 bg-zinc-50 border border-zinc-200 focus:bg-white focus:border-zinc-900 rounded-xl text-xs font-mono font-semibold text-zinc-900 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-zinc-700">IFSC Code</label>
                <input
                  type="text"
                  value={bankIfsc}
                  onChange={(e) => setBankIfsc(e.target.value)}
                  placeholder="e.g. SBIN0001234"
                  className="w-full px-3 py-1.5 bg-zinc-50 border border-zinc-200 focus:bg-white focus:border-zinc-900 rounded-xl text-xs font-mono font-semibold uppercase text-zinc-900 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-zinc-700">Bank Branch</label>
                <input
                  type="text"
                  value={bankBranch}
                  onChange={(e) => setBankBranch(e.target.value)}
                  placeholder="e.g. Main Market Branch"
                  className="w-full px-3 py-1.5 bg-zinc-50 border border-zinc-200 focus:bg-white focus:border-zinc-900 rounded-xl text-xs font-medium text-zinc-900 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-zinc-700">UPI ID (Optional)</label>
                <input
                  type="text"
                  value={bankUpiId}
                  onChange={(e) => setBankUpiId(e.target.value)}
                  placeholder="e.g. shrisaimotor@sbi"
                  className="w-full px-3 py-1.5 bg-zinc-50 border border-zinc-200 focus:bg-white focus:border-zinc-900 rounded-xl text-xs font-mono font-medium text-zinc-900 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="pt-3 border-t border-zinc-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 border border-zinc-200 hover:bg-zinc-50 text-zinc-700 text-xs font-semibold rounded-xl transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-xs"
            >
              {saving ? 'Saving...' : 'Save Branch Details'}
            </button>
          </div>

        </form>

      </div>
    </div>
  );
}
