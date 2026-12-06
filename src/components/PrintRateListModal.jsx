import React, { useState } from 'react';
import { Printer, FileSpreadsheet, FileText, X } from 'lucide-react';
import * as XLSX from 'xlsx';
import { formatExactCurrency } from '../utils/pricing';
import { previewOrPrint, exportAsPdf } from '../utils/printHelper';
import { backdropCloseProps } from '../utils/modalHelper';

export default function PrintRateListModal({ 
  isOpen, 
  onClose, 
  title = 'Spare Parts Selling Rate List', 
  items = [], 
  role = 'OWNER',
  branchDetails = {}
}) {
  if (!isOpen) return null;

  const isOwner = role === 'OWNER';
  const [showMrp, setShowMrp] = useState(true);
  const [showGstBreakdown, setShowGstBreakdown] = useState(true);
  const [showCostInternal, setShowCostInternal] = useState(false); // Owner only

  const handlePrint = () => {
    previewOrPrint(title);
  };

  const handleSavePdf = () => {
    const cleanTitle = title.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 30) || 'Rate_List';
    exportAsPdf(`${cleanTitle}_${Date.now()}.pdf`);
  };

  const handleExportSubsetExcel = () => {
    const rows = items.map((p, idx) => {
      const rowData = {
        'S.No': idx + 1,
        'Part Code': p.partCode,
        'Old SKUs': Array.isArray(p.previousPartCodes) ? p.previousPartCodes.join(', ') : '',
        'Brand': p.brand || 'MG India',
        'Description': p.description,
        'HSN Code': p.hsn,
        'GST Rate': p.gst,
      };

      if (isOwner && showCostInternal) {
        rowData['Cost NDP (₹)'] = p.ndp;
      }

      if (showMrp) {
        rowData['Supplier MRP (₹)'] = p.mrp;
      }

      if (showGstBreakdown) {
        rowData['Rate Excl. GST (₹)'] = p.sellingPriceExclTax;
        rowData['GST Amount (₹)'] = p.taxAmount;
      }

      rowData['Customer Rate Incl. GST (₹)'] = p.finalPriceWithTax;

      if (isOwner && showCostInternal) {
        rowData['Net Profit (₹)'] = p.profitAmount;
        rowData['Profit %'] = p.profitPercentOnCost + '%';
      }

      return rowData;
    });

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    const cleanTitle = title.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 25);
    XLSX.utils.book_append_sheet(workbook, worksheet, cleanTitle || 'Rate_List');
    
    // Auto column widths
    worksheet['!cols'] = [
      { wch: 6 },
      { wch: 16 },
      { wch: 38 },
      { wch: 12 },
      { wch: 10 },
      { wch: 14 },
      { wch: 18 },
      { wch: 22 }
    ];

    XLSX.writeFile(workbook, `${cleanTitle}_${Date.now()}.xlsx`);
  };

  return (
    <div {...backdropCloseProps(onClose)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-4 animate-pop print-modal-root">
      <div className="bg-white rounded-3xl shadow-elevated border border-slate-200/90 w-full max-w-5xl overflow-hidden flex flex-col max-h-[92vh] print-modal-card">
        
        {/* Modal Top Bar (Hidden on print) */}
        <div className="no-print bg-gradient-to-r from-slate-950 via-slate-900 to-blue-950 px-8 py-5 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <Printer className="w-5 h-5 text-blue-400" />
              <h2 className="text-lg font-black text-white">{title}</h2>
              <span className="text-xs bg-blue-500/20 text-blue-300 font-mono px-2 py-0.5 rounded-full border border-blue-400/30">
                {items.length} Parts
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Ready to print on standard A4 paper or export to Excel sheet
            </p>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
            <button
              onClick={handleExportSubsetExcel}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition shadow-sm cursor-pointer"
              title="Export this subset directly to Excel"
            >
              <FileSpreadsheet className="w-4 h-4" /> Export Excel
            </button>
            <button
              onClick={handleSavePdf}
              className="px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition shadow-sm cursor-pointer"
              title="Save formatted rate sheet directly as PDF"
            >
              <FileText className="w-4 h-4" /> Save PDF
            </button>
            <button
              onClick={handlePrint}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-xl text-xs flex items-center gap-2 transition shadow-md shadow-blue-600/30 cursor-pointer"
            >
              <Printer className="w-4 h-4" /> Print Preview (A4)
            </button>
            <button 
              onClick={onClose}
              className="text-slate-400 hover:text-white p-2 rounded-xl hover:bg-white/10 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Print Configuration Controls (Hidden on print) */}
        <div className="no-print bg-slate-50 border-b border-slate-200 px-8 py-3 flex flex-wrap items-center gap-4 text-xs font-bold text-slate-700">
          <span className="text-slate-400 uppercase text-[10px] tracking-wider">Print Columns:</span>
          
          <label className="flex items-center gap-2 cursor-pointer">
            <input 
              type="checkbox" 
              checked={showMrp} 
              onChange={() => setShowMrp(!showMrp)}
              className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500 cursor-pointer" 
            />
            <span>Include MRP</span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer">
            <input 
              type="checkbox" 
              checked={showGstBreakdown} 
              onChange={() => setShowGstBreakdown(!showGstBreakdown)}
              className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500 cursor-pointer" 
            />
            <span>Include Rate Excl. GST</span>
          </label>

          {isOwner && (
            <label className="flex items-center gap-2 cursor-pointer text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200">
              <input 
                type="checkbox" 
                checked={showCostInternal} 
                onChange={() => setShowCostInternal(!showCostInternal)}
                className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500 cursor-pointer" 
              />
              <span>Include Purchase Cost & Margin (Internal Owner Sheet)</span>
            </label>
          )}

          <span className="ml-auto text-slate-400 font-normal">
            * Margins and dealer costs are automatically hidden on customer rate sheets.
          </span>
        </div>

        {/* Printable Document Preview Area */}
        <div className="p-8 overflow-y-auto bg-slate-100 flex-1 print-modal-body">
          
          {items.length === 0 ? (
            <div className="text-center py-20 bg-white rounded-3xl border border-slate-200">
              <Printer className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <h3 className="text-base font-bold text-slate-700">No Items to Print</h3>
              <p className="text-xs text-slate-400 mt-1">
                Select items from the catalog or mark products as Regularly Sold first.
              </p>
            </div>
          ) : (
            <div className="bg-white border border-slate-200/90 rounded-2xl p-8 shadow-sm printable-ratelist max-w-4xl mx-auto space-y-6">
              
              {/* Printable Header Letterhead */}
              <div className="border-b-2 border-slate-900 pb-4 flex items-start justify-between">
                <div>
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight uppercase">
                    {branchDetails?.storeName || 'SHRISAIMOTOR'}
                  </h1>
                  <p className="text-xs font-semibold text-slate-700 mt-0.5">
                    {branchDetails?.branchName || 'Main Auto Spares Branch'}
                    {branchDetails?.address ? ` • ${branchDetails.address}` : ''}
                    {branchDetails?.phone ? ` • Ph: ${branchDetails.phone}` : ''}
                  </p>
                  {branchDetails?.gstin && (
                    <p className="text-[11px] font-mono text-slate-500">
                      GSTIN: {branchDetails.gstin}
                    </p>
                  )}
                  <div className="text-xs font-bold text-slate-600 mt-1 flex items-center gap-2">
                    <span>{title}</span>
                    <span>•</span>
                    <span className="font-mono">{items.length} Products</span>
                  </div>
                </div>

                <div className="text-right text-xs text-slate-500 font-mono">
                  <span className="font-bold text-slate-800 block text-sm">
                    Date: {new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </span>
                  <span>Time: {new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
              </div>

              {/* Printable Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b-2 border-slate-800 text-slate-900 font-bold uppercase text-[11px]">
                      <th className="py-2.5 px-2 w-10 text-center">#</th>
                      <th className="py-2.5 px-2">Part Number</th>
                      <th className="py-2.5 px-2">Description</th>
                      <th className="py-2.5 px-2 text-center">GST %</th>
                      {isOwner && showCostInternal && <th className="py-2.5 px-2 text-right">Cost (NDP)</th>}
                      {showMrp && <th className="py-2.5 px-2 text-right">MRP (₹)</th>}
                      {showGstBreakdown && <th className="py-2.5 px-2 text-right">Selling Excl.</th>}
                      <th className="py-2.5 px-2 text-right font-black text-slate-900 text-xs">
                        Customer Rate (Incl. GST)
                      </th>
                      {isOwner && showCostInternal && <th className="py-2.5 px-2 text-right">Profit (₹)</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-mono">
                    {items.map((it, idx) => (
                      <tr key={it.partCode} className="hover:bg-slate-50">
                        <td className="py-2.5 px-2 text-center text-slate-400 font-normal">{idx + 1}</td>
                        <td className="py-2.5 px-2 font-bold text-slate-900">
                          {it.partCode}
                          {it.previousPartCodes?.length > 0 && (
                            <span className="block text-[9px] text-amber-700 font-normal">
                              Old: {it.previousPartCodes.join(', ')}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-2 font-sans font-semibold text-slate-800 max-w-xs">{it.description}</td>
                        <td className="py-2.5 px-2 text-center font-sans font-bold text-slate-600">{it.gst}</td>
                        {isOwner && showCostInternal && (
                          <td className="py-2.5 px-2 text-right text-slate-600">₹{formatExactCurrency(it.ndp)}</td>
                        )}
                        {showMrp && (
                          <td className="py-2.5 px-2 text-right text-slate-600">₹{formatExactCurrency(it.mrp)}</td>
                        )}
                        {showGstBreakdown && (
                          <td className="py-2.5 px-2 text-right text-slate-700">₹{formatExactCurrency(it.sellingPriceExclTax)}</td>
                        )}
                        <td className="py-2.5 px-2 text-right font-black text-slate-900 text-sm">
                          ₹{formatExactCurrency(it.finalPriceWithTax)}
                        </td>
                        {isOwner && showCostInternal && (
                          <td className="py-2.5 px-2 text-right font-bold text-emerald-700">₹{formatExactCurrency(it.profitAmount)}</td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Printable Footer */}
              <div className="border-t border-slate-300 pt-3 text-[10px] text-slate-400 flex items-center justify-between">
                <span>* Rates are subject to market change. Computer-generated price schedule via Shrisaimotor.</span>
                <span className="font-mono">Page 1 of 1</span>
              </div>

            </div>
          )}

        </div>

      </div>
    </div>
  );
}
