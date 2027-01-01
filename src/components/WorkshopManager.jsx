import React, { useState, useEffect } from 'react';
import { 
  Wrench, Plus, Search, Printer, X, RefreshCw, FileText, Edit3
} from 'lucide-react';
import { fetchJobCardsApi, createJobCardApi, updateJobCardApi, updateGlobalSettings } from '../api';
import CustomSelectField from './CustomSelectField';
import { previewOrPrint, exportAsPdf } from '../utils/printHelper';
import { backdropCloseProps } from '../utils/modalHelper';

const DEFAULT_WORKSHOP_MODELS = [
  'Mahindra 575 DI',
  'Mahindra Arjun 555 DI',
  'Swaraj 744 FE',
  'Swaraj 855 FE',
  'John Deere 5310',
  'Sonalika DI 750 III',
  'Eicher 380',
  'Farmtrac 60',
  'New Holland 3630',
  'Mahindra Bolero Pickup',
  'Tata Ace Gold',
  'Maruti Swift / Dzire'
];

export default function WorkshopManager({ allProducts = {}, branchDetails = {}, settings = {}, onSettingsUpdated, quickCreateNonce = 0 }) {
  const vehicleModelOptions = Array.isArray(settings?.vehicleModels) && settings.vehicleModels.length > 0
    ? settings.vehicleModels
    : DEFAULT_WORKSHOP_MODELS;

  const handleSaveCustomWorkshopModel = async (newValue) => {
    const clean = String(newValue || '').trim();
    if (!clean) return;
    if (vehicleModelOptions.some(m => m.toLowerCase() === clean.toLowerCase())) return;
    await updateGlobalSettings({
      ...settings,
      vehicleModels: [...vehicleModelOptions, clean]
    });
    if (onSettingsUpdated) await onSettingsUpdated();
  };
  const [jobCards, setJobCards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showNewModal, setShowNewModal] = useState(false);
  const [editingJobNumber, setEditingJobNumber] = useState(null);
  const [activePrintJob, setActivePrintJob] = useState(null);

  // Form State
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [odometerKm, setOdometerKm] = useState('');
  const [mechanicName, setMechanicName] = useState('Senior Mechanic');
  const [serviceType, setServiceType] = useState('GENERAL_SERVICE');
  const [complaintDescription, setComplaintDescription] = useState('');
  const [laborCharges, setLaborCharges] = useState('');
  const [partsUsed, setPartsUsed] = useState([]);

  useEffect(() => {
    loadJobCards();
  }, []);

  useEffect(() => {
    if (!quickCreateNonce) return;
    if (!showNewModal) {
      resetForm();
      setShowNewModal(true);
    }
  }, [quickCreateNonce]);

  const loadJobCards = async () => {
    setLoading(true);
    try {
      const res = await fetchJobCardsApi();
      if (res && res.success) {
        setJobCards(res.jobCards || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateJob = async (e) => {
    e.preventDefault();
    if (!vehicleNumber.trim()) {
      alert('Vehicle Number is required');
      return;
    }

    try {
      const payload = {
        customerName,
        customerPhone,
        vehicleNumber: vehicleNumber.trim().toUpperCase(),
        vehicleModel,
        odometerKm: Number(odometerKm) || 0,
        mechanicName,
        serviceType,
        complaintDescription,
        laborCharges: Number(laborCharges) || 0,
        partsUsed
      };

      const res = editingJobNumber
        ? await updateJobCardApi(editingJobNumber, payload)
        : await createJobCardApi(payload);

      if (res && res.success) {
        setShowNewModal(false);
        resetForm();
        await loadJobCards();
        setActivePrintJob(res.jobCard);
      }
    } catch (err) {
      alert(`Error ${editingJobNumber ? 'updating' : 'creating'} job card: ` + err.message);
    }
  };

  const openEditJobModal = (job) => {
    setEditingJobNumber(job.jobNumber);
    setCustomerName(job.customerName || '');
    setCustomerPhone(job.customerPhone || '');
    setVehicleNumber(job.vehicleNumber || '');
    setVehicleModel(job.vehicleModel || '');
    setOdometerKm(job.odometerKm ? String(job.odometerKm) : '');
    setMechanicName(job.mechanicName || 'Senior Mechanic');
    setServiceType(job.serviceType || 'GENERAL_SERVICE');
    setComplaintDescription(job.complaintDescription || '');
    setLaborCharges(job.laborCharges ? String(job.laborCharges) : '');
    setPartsUsed(Array.isArray(job.partsUsed) ? job.partsUsed : []);
    setShowNewModal(true);
  };

  const resetForm = () => {
    setEditingJobNumber(null);
    setCustomerName('');
    setCustomerPhone('');
    setVehicleNumber('');
    setVehicleModel('');
    setOdometerKm('');
    setMechanicName('Senior Mechanic');
    setServiceType('GENERAL_SERVICE');
    setComplaintDescription('');
    setLaborCharges('');
    setPartsUsed([]);
  };

  const handleStatusChange = async (jobNumber, newStatus) => {
    try {
      await updateJobCardApi(jobNumber, { status: newStatus });
      await loadJobCards();
    } catch (err) {
      alert('Error updating status: ' + err.message);
    }
  };

  const filteredJobs = jobCards.filter(j => {
    if (statusFilter !== 'ALL' && j.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      j.jobNumber.toLowerCase().includes(q) ||
      j.vehicleNumber.toLowerCase().includes(q) ||
      (j.customerName && j.customerName.toLowerCase().includes(q)) ||
      (j.mechanicName && j.mechanicName.toLowerCase().includes(q))
    );
  });

  return (
    <div className="flex-1 flex flex-col min-h-0 print:block print:pb-0">
      <div className="flex-1 flex flex-col gap-3 min-h-0 print:hidden">
      
      {/* Module Header Bar (fixed above table scroll — never hides table header!) */}
      <div className="shrink-0 bg-white border border-zinc-200/90 rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 print:static print:shadow-none">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-zinc-900 text-white flex items-center justify-center shadow-xs">
            <Wrench className="w-5 h-5 text-sky-400" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-zinc-900">
              Workshop Service & Job Cards
            </h2>
            <p className="text-xs text-zinc-500">
              Manage vehicle repair orders, track mechanic labor, and bill replacement parts
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <button
            onClick={loadJobCards}
            className="p-2 border border-zinc-200 hover:bg-zinc-50 text-zinc-600 rounded-xl transition cursor-pointer"
            title="Refresh Job Cards"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <button
            onClick={() => { resetForm(); setShowNewModal(true); }}
            className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white font-medium text-xs rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Service Job Card</span>
          </button>
        </div>
      </div>

      {/* Search & Status Filters */}
      <div className="shrink-0 bg-white border border-zinc-200/80 rounded-2xl p-3.5 sm:p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        <div className="relative w-full sm:w-96">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-zinc-400" />
          <input
            type="text"
            placeholder="Search by Job #, Vehicle Number, Customer, or Mechanic..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl font-medium text-zinc-900 focus:outline-none focus:border-zinc-900"
          />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {['ALL', 'OPEN', 'IN_PROGRESS', 'COMPLETED', 'BILLED'].map(st => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1 rounded-lg font-semibold transition cursor-pointer ${
                statusFilter === st
                  ? 'bg-zinc-900 text-white shadow-xs'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
              }`}
            >
              {st === 'ALL' ? 'All Jobs' : st.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Job Cards Table */}
      <div className="flex-1 flex flex-col min-h-0 bg-white border border-zinc-200/80 rounded-2xl overflow-hidden shadow-xs">
        <div className="flex-1 min-h-0 overflow-auto print:overflow-visible print:max-h-none">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-zinc-50 shadow-[0_1px_0_0_#e4e4e7] print:static print:shadow-none">
              <tr className="bg-zinc-50 border-b border-zinc-200/80 text-zinc-500 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">Job #</th>
                <th className="py-3 px-4">Vehicle & Model</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Service Type</th>
                <th className="py-3 px-4">Mechanic</th>
                <th className="py-3 px-4 text-right">Labor (₹)</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filteredJobs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-zinc-400">
                    <Wrench className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    <p className="text-sm font-semibold text-zinc-700">No Service Job Cards Found</p>
                    <p className="text-xs text-zinc-400 mt-0.5">Click "New Service Job Card" above to book a vehicle into the workshop.</p>
                  </td>
                </tr>
              ) : (
                filteredJobs.map(job => (
                  <tr
                    key={job.jobNumber}
                    onDoubleClick={() => openEditJobModal(job)}
                    title="Double-click row to edit Job Card"
                    className="hover:bg-zinc-50/70 transition cursor-pointer"
                  >
                    <td className="py-3 px-4 whitespace-nowrap font-mono font-bold text-zinc-900">
                      {job.jobNumber}
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-bold text-zinc-900 font-mono">{job.vehicleNumber}</div>
                      <div className="text-[11px] text-zinc-500">{job.vehicleModel} {job.odometerKm > 0 ? `• ${job.odometerKm} km` : ''}</div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-semibold text-zinc-900">{job.customerName || 'Walk-in Customer'}</div>
                      {job.customerPhone && <div className="text-[11px] text-zinc-400 font-mono">📞 {job.customerPhone}</div>}
                    </td>

                    <td className="py-3 px-4">
                      <span className="font-semibold text-zinc-700">
                        {job.serviceType.replace('_', ' ')}
                      </span>
                    </td>

                    <td className="py-3 px-4 font-medium text-zinc-600">
                      {job.mechanicName}
                    </td>

                    <td className="py-3 px-4 text-right font-mono font-bold text-zinc-900">
                      ₹{job.laborCharges?.toFixed(2)}
                    </td>

                    <td className="py-3 px-4 text-center" onDoubleClick={(e) => e.stopPropagation()}>
                      <select
                        value={job.status}
                        onChange={(e) => handleStatusChange(job.jobNumber, e.target.value)}
                        className={`text-[11px] font-bold px-2 py-0.5 rounded border cursor-pointer focus:outline-none ${
                          job.status === 'COMPLETED' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' :
                          job.status === 'IN_PROGRESS' ? 'bg-sky-50 text-sky-800 border-sky-200' :
                          job.status === 'BILLED' ? 'bg-zinc-900 text-white border-zinc-900' :
                          'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        <option value="OPEN">OPEN</option>
                        <option value="IN_PROGRESS">IN PROGRESS</option>
                        <option value="COMPLETED">COMPLETED</option>
                        <option value="BILLED">BILLED</option>
                      </select>
                    </td>

                    <td className="py-3 px-4 text-center" onDoubleClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditJobModal(job)}
                          className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                          title="Edit Job Card"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setActivePrintJob(job)}
                          className="p-1.5 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg transition cursor-pointer"
                          title="Print Job Card"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Job Card Modal */}
      {showNewModal && (
        <div {...backdropCloseProps(() => setShowNewModal(false))} className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/45 p-4 animate-pop">
          <div className="bg-white rounded-2xl shadow-2xl border border-zinc-200 w-full max-w-lg overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between bg-zinc-50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-zinc-900 text-white flex items-center justify-center">
                  <Wrench className="w-4 h-4 text-sky-400" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">
                    {editingJobNumber ? `Edit Job Card: ${editingJobNumber}` : 'New Workshop Job Card'}
                  </h3>
                  <p className="text-[11px] text-zinc-500">Book vehicle repair and assign mechanic</p>
                </div>
              </div>
              <button onClick={() => setShowNewModal(false)} className="text-zinc-400 hover:text-zinc-700 p-1 rounded">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateJob} className="p-6 space-y-4 text-xs">
              
              {/* Vehicle Info */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-zinc-900 block">Vehicle Reg Number *</label>
                  <input
                    type="text"
                    placeholder="e.g. MH 12 AB 1234"
                    value={vehicleNumber}
                    onChange={(e) => setVehicleNumber(e.target.value)}
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-mono font-bold uppercase focus:bg-white focus:border-zinc-900"
                    required
                    autoFocus
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-zinc-700 block">Vehicle Model / Make</label>
                  <CustomSelectField
                    value={vehicleModel}
                    onChange={setVehicleModel}
                    options={vehicleModelOptions}
                    placeholder="-- Select Vehicle Model --"
                    customOptionLabel="+ Add Custom Vehicle Model..."
                    customInputPlaceholder="e.g. Bolero Maxi Truck, Swaraj 744"
                    onAddCustomOption={handleSaveCustomWorkshopModel}
                    selectClassName="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-semibold text-zinc-900 focus:bg-white focus:border-zinc-900 focus:outline-none"
                  />
                </div>
              </div>

              {/* Customer Info */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-zinc-700 block">Customer Name</label>
                  <input
                    type="text"
                    placeholder="Customer Name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-zinc-700 block">Customer Phone</label>
                  <input
                    type="text"
                    placeholder="Phone Number"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="w-full px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl"
                  />
                </div>
              </div>

              {/* Service Type and Mechanic */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-zinc-700 block">Service Type</label>
                  <select
                    value={serviceType}
                    onChange={(e) => setServiceType(e.target.value)}
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-medium"
                  >
                    <option value="GENERAL_SERVICE">General Service & Oil Change</option>
                    <option value="BRAKE_SERVICE">Brake & Clutch Overhaul</option>
                    <option value="ENGINE_REPAIR">Engine Mechanical Work</option>
                    <option value="ELECTRICAL_BATTERY">Electrical & Battery System</option>
                    <option value="HYDRAULIC_TRACTOR">Tractor Hydraulic / Lift Service</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-zinc-700 block">Assigned Mechanic</label>
                  <input
                    type="text"
                    placeholder="e.g. Ramesh Ustad"
                    value={mechanicName}
                    onChange={(e) => setMechanicName(e.target.value)}
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-medium"
                  />
                </div>
              </div>

              {/* Complaint Description */}
              <div className="space-y-1">
                <label className="font-semibold text-zinc-700 block">Customer Complaint / Work Requested</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Engine oil replacement, clutch hard, brake pad noise"
                  value={complaintDescription}
                  onChange={(e) => setComplaintDescription(e.target.value)}
                  className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl"
                />
              </div>

              {/* Odometer and Labor Charge */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-zinc-700 block">Odometer Reading (Km/Hrs)</label>
                  <input
                    type="number"
                    placeholder="e.g. 45200"
                    value={odometerKm}
                    onChange={(e) => setOdometerKm(e.target.value)}
                    className="w-full px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-zinc-700 block">Estimated Labor Charges (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="e.g. 800.00"
                    value={laborCharges}
                    onChange={(e) => setLaborCharges(e.target.value)}
                    className="w-full px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl font-mono font-bold"
                  />
                </div>
              </div>

              {/* Actions */}
              <div className="pt-3 border-t border-zinc-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 border border-zinc-200 rounded-xl text-zinc-700 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-zinc-900 hover:bg-zinc-800 text-white font-bold rounded-xl shadow-xs"
                >
                  {editingJobNumber ? 'Update Job Card' : 'Open Job Card'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}
      </div>

      {/* Printable Job Sheet Preview */}
      {activePrintJob && (
        <div {...backdropCloseProps(() => setActivePrintJob(null))} className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 animate-pop print-modal-root">
          <div className="bg-white rounded-2xl shadow-2xl border border-zinc-200 w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh] print-modal-card">
            <div className="no-print px-6 py-3 border-b border-zinc-100 flex items-center justify-between bg-zinc-50">
              <span className="font-bold text-zinc-900 text-xs">
                Workshop Job Card: {activePrintJob.jobNumber}
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => exportAsPdf(`JobCard_${activePrintJob.jobNumber}.pdf`)}
                  className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" /> Save PDF
                </button>
                <button
                  onClick={() => previewOrPrint(`Job_Card_${activePrintJob.jobNumber}`)}
                  className="px-3 py-1.5 bg-zinc-900 text-white text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Print Preview
                </button>
                <button
                  onClick={() => setActivePrintJob(null)}
                  className="text-zinc-400 hover:text-zinc-700 p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-8 overflow-y-auto space-y-5 text-xs printable-slip print-modal-body">
              <div className="border-b-2 border-zinc-900 pb-3 flex justify-between items-start">
                <div>
                  <h1 className="text-xl font-black text-zinc-900 uppercase">
                    {branchDetails?.storeName || 'SHRISAIMOTOR'} WORKSHOP
                  </h1>
                  <p className="font-semibold text-zinc-700">
                    {branchDetails?.branchName || 'Main Auto Spares Branch'}
                  </p>
                  {branchDetails?.phone && <p className="text-zinc-500">Ph: {branchDetails.phone}</p>}
                </div>
                <div className="text-right">
                  <div className="text-base font-black font-mono text-zinc-900">{activePrintJob.jobNumber}</div>
                  <div className="text-zinc-500 font-mono mt-0.5">
                    {new Date(activePrintJob.createdAt).toLocaleDateString('en-IN')}
                  </div>
                  <span className="inline-block mt-1 px-2 py-0.5 rounded border border-zinc-200 text-[11px] font-bold uppercase">
                    Status: {activePrintJob.status}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 bg-zinc-50 border border-zinc-200 rounded-xl p-4">
                <div>
                  <span className="text-[11px] text-zinc-400 uppercase font-bold block">Vehicle Details</span>
                  <div className="font-mono font-bold text-sm text-zinc-900">{activePrintJob.vehicleNumber}</div>
                  <div className="text-zinc-600">{activePrintJob.vehicleModel}</div>
                  {activePrintJob.odometerKm > 0 && <div className="text-zinc-500 font-mono">Odo: {activePrintJob.odometerKm} km</div>}
                </div>
                <div>
                  <span className="text-[11px] text-zinc-400 uppercase font-bold block">Customer & Service</span>
                  <div className="font-bold text-zinc-900">{activePrintJob.customerName || 'Walk-in'}</div>
                  {activePrintJob.customerPhone && <div className="text-zinc-500 font-mono">📞 {activePrintJob.customerPhone}</div>}
                  <div className="text-zinc-700 font-semibold mt-1">Mechanic: {activePrintJob.mechanicName}</div>
                </div>
              </div>

              {activePrintJob.complaintDescription && (
                <div className="border border-zinc-200 rounded-xl p-3">
                  <span className="text-[11px] text-zinc-400 uppercase font-bold block mb-1">Customer Complaint / Work Order</span>
                  <p className="text-zinc-800 leading-relaxed">{activePrintJob.complaintDescription}</p>
                </div>
              )}

              <div className="border-t border-zinc-200 pt-3 flex justify-between items-center font-mono">
                <span className="text-zinc-500">Labor / Service Charges:</span>
                <span className="font-bold text-base text-zinc-950">₹{(Number(activePrintJob.laborCharges) || 0).toFixed(2)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
