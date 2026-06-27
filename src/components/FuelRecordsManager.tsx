import React, { useState, useEffect } from 'react';
import { collection, getDocs, doc, updateDoc, deleteDoc, Timestamp, addDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { FuelRecord, Event, Vehicle } from '../types';
import { Search, Eye, Edit, Trash2, CheckCircle, XCircle, Clock, AlertCircle, FileText, X, Filter, Loader2, ArrowRight, User, Phone, DollarSign, Fuel, Calendar, AlignLeft } from 'lucide-react';
import ReceiptViewerModal from './ReceiptViewerModal';

interface FuelRecordsManagerProps {
  userRole: 'admin' | 'manager';
  currentUser?: { email: string; role: 'admin' | 'manager' | 'viewer'; fullName?: string; isBypass?: boolean } | null;
}

export default function FuelRecordsManager({ userRole, currentUser }: FuelRecordsManagerProps) {
  const [records, setRecords] = useState<FuelRecord[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter values
  const [search, setSearch] = useState('');
  const [eventFilter, setEventFilter] = useState('all');
  const [vehicleFilter, setVehicleFilter] = useState('all');

  // Modal / Details state
  const [selectedRecord, setSelectedRecord] = useState<FuelRecord | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [showReceiptViewer, setShowReceiptViewer] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editRemarks, setEditRemarks] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Delete Dialog state
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleteRecordId, setDeleteRecordId] = useState<string | null>(null);
  const [deleteRecordRef, setDeleteRecordRef] = useState<string | null>(null);
  const [selectedDeleteReason, setSelectedDeleteReason] = useState('');
  const [customDeleteReason, setCustomDeleteReason] = useState('');

  // Load fuel records, events, and vehicles
  const loadData = async () => {
    setLoading(true);
    try {
      const recordsCol = collection(db, 'fuelRecords');
      const eventsCol = collection(db, 'events');
      const vehiclesCol = collection(db, 'vehicles');

      const [recordsSnap, eventsSnap, vehiclesSnap] = await Promise.all([
        getDocs(recordsCol),
        getDocs(eventsCol),
        getDocs(vehiclesCol)
      ]);

      setRecords(recordsSnap.docs.map(d => ({ id: d.id, ...d.data() } as FuelRecord)));
      setEvents(eventsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Event)));
      setVehicles(vehiclesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Vehicle)));
    } catch (err) {
      console.error("Failed to load records:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const getRecordDate = (rec: FuelRecord) => {
    if (rec.submissionDate && typeof rec.submissionDate.toDate === 'function') {
      return rec.submissionDate.toDate();
    }
    if (rec.submissionDate && rec.submissionDate.seconds) {
      return new Date(rec.submissionDate.seconds * 1000);
    }
    return new Date(rec.submissionDate);
  };

  // Approval handler
  // Edit saving
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecord) return;

    setSubmitting(true);
    try {
      const docRef = doc(db, 'fuelRecords', selectedRecord.id);
      const updateData = {
        remarks: editRemarks,
        amountPaid: parseFloat(editAmount),
        updatedAt: Timestamp.now()
      };

      const path = `fuelRecords/${selectedRecord.id}`;
      try {
        await updateDoc(docRef, updateData);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }

      await addDoc(collection(db, 'auditLogs'), {
        action: 'Record Updated',
        timestamp: Timestamp.now(),
        userId: 'admin',
        details: `Fuel record ${selectedRecord.referenceNumber} details edited by ${userRole}.`
      });

      setIsEditOpen(false);
      setSelectedRecord(null);
      loadData();
    } catch (err) {
      console.error(err);
      alert('Error updating details.');
    } finally {
      setSubmitting(false);
    }
  };

  const initiateDelete = (id: string, refNo: string) => {
    setDeleteRecordId(id);
    setDeleteRecordRef(refNo);
    setSelectedDeleteReason('');
    setCustomDeleteReason('');
    setIsDeleteModalOpen(true);
  };

  const confirmDelete = async () => {
    if (!deleteRecordId) return;

    setSubmitting(true);
    try {
      const rec = records.find(r => r.id === deleteRecordId);
      const eventName = rec?.eventName || 'N/A';
      const vehicleName = rec?.vehicleName || 'N/A';
      const submittedBy = rec?.submittedBy || 'N/A';

      const finalReason = selectedDeleteReason === 'Other' ? customDeleteReason.trim() : selectedDeleteReason;

      const path = `fuelRecords/${deleteRecordId}`;
      try {
        await deleteDoc(doc(db, 'fuelRecords', deleteRecordId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }

      const adminName = currentUser?.fullName || 'Super Admin';
      const adminEmail = currentUser?.email || 'que.euroscale@gmail.com';

      await addDoc(collection(db, 'auditLogs'), {
        action: 'Delete Fuel Record',
        module: 'Fuel Submissions',
        recordId: deleteRecordId,
        referenceNumber: deleteRecordRef || '',
        performedBy: adminName,
        performedByEmail: adminEmail,
        deleteReason: finalReason || null,
        timestamp: Timestamp.now(),
        userId: adminEmail,
        details: `Deleted record ${deleteRecordRef || ''} (Event: ${eventName}, Vehicle: ${vehicleName}, Submitted By: ${submittedBy}) by ${adminName} (${adminEmail}). Reason: ${finalReason || 'No reason specified'}`
      });

      setSelectedRecord(null);
      setIsDetailOpen(false);
      setIsDeleteModalOpen(false);
      setDeleteRecordId(null);
      setDeleteRecordRef(null);
      loadData();
    } catch (err) {
      console.error(err);
      alert('Error deleting record.');
    } finally {
      setSubmitting(false);
    }
  };

  // FILTER LOGIC
  const filteredRecords = records.filter(rec => {
    const searchLower = search.toLowerCase().trim();
    const matchesSearch = !searchLower ||
                          rec.referenceNumber.toLowerCase().includes(searchLower) || 
                          rec.submittedBy.toLowerCase().includes(searchLower) || 
                          (rec.remarks && rec.remarks.toLowerCase().includes(searchLower)) ||
                          (rec.vehicleName && rec.vehicleName.toLowerCase().includes(searchLower)) ||
                          (rec.convoyNumber !== undefined && rec.convoyNumber !== null && rec.convoyNumber.toString() === searchLower) ||
                          (rec.convoyNumber !== undefined && rec.convoyNumber !== null && `convoy ${rec.convoyNumber}`.toLowerCase().includes(searchLower)) ||
                          (rec.convoyGroup && rec.convoyGroup.toLowerCase().includes(searchLower)) ||
                          (rec.convoyPosition && rec.convoyPosition.toLowerCase().includes(searchLower)) ||
                          (rec.operationalRole && rec.operationalRole.toLowerCase().includes(searchLower));
    
    const matchesEvent = eventFilter === 'all' || rec.eventId === eventFilter;
    const matchesVehicle = vehicleFilter === 'all' || rec.vehicleId === vehicleFilter;

    return matchesSearch && matchesEvent && matchesVehicle;
  }).sort((a, b) => getRecordDate(b).getTime() - getRecordDate(a).getTime());

  const openDetails = (rec: FuelRecord) => {
    setSelectedRecord(rec);
    setIsDetailOpen(true);
  };

  const openEdit = (rec: FuelRecord) => {
    setSelectedRecord(rec);
    setEditRemarks(rec.remarks || '');
    setEditAmount(rec.amountPaid.toString());
    setIsEditOpen(true);
  };

  const formatRM = (val: number) => {
    return new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR' }).format(val);
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold font-display dark:text-white">Fuel Submissions & Approvals</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">Review driver/freelancer fuel submissions, verify receipts, and action pending approvals.</p>
      </div>

      {/* Filters card */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        
        {/* Row 1: Search */}
        <div className="relative">
          <Search className="absolute left-3.5 top-3 w-4.5 h-4.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Reference Number, Submitter name, or Remarks..."
            className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl pl-10 pr-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
          />
        </div>

        {/* Row 2: Selects Dropdowns */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          
          {/* Event Select */}
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Filter Event</span>
            <select
              value={eventFilter}
              onChange={(e) => setEventFilter(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white font-medium"
            >
              <option value="all">All Events</option>
              {events.map(ev => (
                <option key={ev.id} value={ev.id}>{ev.eventName}</option>
              ))}
            </select>
          </div>

          {/* Vehicle Select */}
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Filter Vehicle</span>
            <select
              value={vehicleFilter}
              onChange={(e) => setVehicleFilter(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white font-medium"
            >
              <option value="all">All Vehicles</option>
              {vehicles.map(vh => (
                <option key={vh.id} value={vh.id}>{vh.vehicleName} ({vh.plateNumber})</option>
              ))}
            </select>
          </div>

        </div>

      </div>

      {/* Main Records List / Table */}
      {loading ? (
        <div className="py-24 flex justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center text-xs text-slate-400">
          No fuel submissions found matching your filters.
        </div>
      ) : (
        <>
          {/* Desktop Table View */}
          <div className="hidden lg:block bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/50 dark:bg-slate-800/30 border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono">
                  <th className="py-3.5 px-4">Reference Number</th>
                  <th className="py-3.5 px-4">Submission Date</th>
                  <th className="py-3.5 px-4">Event</th>
                  <th className="py-3.5 px-4">Convoy Group</th>
                  <th className="py-3.5 px-4">Vehicle</th>
                  <th className="py-3.5 px-4">Submitted By</th>
                  <th className="py-3.5 px-4">Phone Number</th>
                  <th className="py-3.5 px-4 text-right">Amount Paid</th>
                  <th className="py-3.5 px-4">Fuel Type</th>
                  <th className="py-3.5 px-4 text-center">Receipt</th>
                  <th className="py-3.5 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-slate-800 text-xs">
                {filteredRecords.map(rec => {
                  const date = getRecordDate(rec);
                  const convoyGroupText = rec.convoyGroup || (rec.convoyNumber !== undefined && rec.convoyNumber !== null ? `Convoy ${rec.convoyNumber}` : 'N/A');
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/30 dark:hover:bg-slate-800/10">
                      <td className="py-4 px-4 font-bold font-mono tracking-wider">{rec.referenceNumber}</td>
                      <td className="py-4 px-4 text-slate-400 dark:text-slate-500 font-mono">
                        {date.toLocaleDateString()}
                      </td>
                      <td className="py-4 px-4 font-medium text-slate-700 dark:text-slate-300">
                        {rec.eventName}
                      </td>
                      <td className="py-4 px-4 text-slate-500 dark:text-slate-400 font-medium">
                        {convoyGroupText}
                      </td>
                      <td className="py-4 px-4 text-slate-600 dark:text-slate-400">
                        {rec.vehicleName}
                      </td>
                      <td className="py-4 px-4 font-semibold text-slate-800 dark:text-slate-200">
                        {rec.submittedBy}
                      </td>
                      <td className="py-4 px-4 text-slate-400 dark:text-slate-500 font-mono">
                        {rec.phoneNumber}
                      </td>
                      <td className="py-4 px-4 text-right font-semibold font-display text-slate-900 dark:text-white">
                        {formatRM(rec.amountPaid)}
                      </td>
                      <td className="py-4 px-4 text-slate-500 dark:text-slate-400 font-medium">
                        {rec.fuelType || 'N/A'}
                        {rec.litres ? ` (${rec.litres}L)` : ''}
                      </td>
                      <td className="py-4 px-4 text-center">
                        <button
                          onClick={() => {
                            setSelectedRecord(rec);
                            setShowReceiptViewer(true);
                          }}
                          className="text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 font-semibold text-xs inline-flex items-center space-x-1 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                      </td>
                      <td className="py-4 px-4">
                        <div className="flex justify-center items-center space-x-1.5">
                          <button
                            onClick={() => openDetails(rec)}
                            className="bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 p-1.5 rounded-lg text-slate-600 dark:text-slate-300 transition-all cursor-pointer"
                            title="View Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          
                          {userRole === 'admin' && (
                            <button
                              onClick={() => openEdit(rec)}
                              className="bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 p-1.5 rounded-lg text-slate-600 dark:text-slate-300 transition-all cursor-pointer"
                              title="Edit Details"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                          )}

                          {userRole === 'admin' && (
                            <button
                              onClick={() => initiateDelete(rec.id, rec.referenceNumber)}
                              className="bg-slate-50 hover:bg-rose-100 dark:bg-slate-800 dark:hover:bg-rose-950 p-1.5 rounded-lg text-slate-600 dark:text-rose-400 transition-all cursor-pointer"
                              title="Delete Record"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Grid/List View & Fallback for smaller screens */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:hidden">
            {filteredRecords.map(rec => {
              const date = getRecordDate(rec);
              return (
                <div 
                  key={rec.id} 
                  className="bg-white dark:bg-slate-900 p-4.5 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm space-y-4 flex flex-col justify-between"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="font-bold font-mono text-sm text-slate-800 dark:text-white block tracking-wide">{rec.referenceNumber}</span>
                      <span className="text-[10px] text-slate-400 font-mono">{date.toLocaleDateString()} • {date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  </div>

                  <div className="space-y-1 text-xs">
                    <p className="text-slate-600 dark:text-slate-400"><strong className="text-slate-800 dark:text-slate-200">{rec.submittedBy}</strong> ({rec.phoneNumber})</p>
                    <p className="text-slate-500 dark:text-slate-400 truncate"><span className="font-semibold text-slate-600 dark:text-slate-400">Event:</span> {rec.eventName}</p>
                    <p className="text-slate-500 dark:text-slate-400 truncate">
                      <span className="font-semibold text-slate-600 dark:text-slate-400">Vehicle:</span>{' '}
                      {rec.operationalRole ? (
                        <span className="font-bold text-blue-600 dark:text-blue-400 font-mono mr-1">
                          {['Lead', 'Car', 'Sweep'].includes(rec.operationalRole) 
                            ? `[${rec.convoyGroup || 'No Convoy'} - ${rec.convoyPosition || rec.operationalRole}] ` 
                            : `[${rec.operationalRole}] `
                          }
                        </span>
                      ) : rec.convoyNumber !== undefined && rec.convoyNumber !== null ? (
                        <span className="font-bold text-blue-600 dark:text-blue-400 font-mono mr-1">[Convoy {rec.convoyNumber}] </span>
                      ) : null}
                      {rec.vehicleName}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-600 dark:text-slate-400">Fuel Type:</span> {rec.fuelType || 'N/A'}{rec.litres ? ` (${rec.litres}L)` : ''}
                    </p>
                  </div>

                  <div className="flex justify-between items-center pt-3 border-t border-slate-50 dark:border-slate-800">
                    <span className="font-bold text-base font-display text-slate-900 dark:text-white">{formatRM(rec.amountPaid)}</span>
                    
                    <div className="flex space-x-2">
                      <button
                        onClick={() => {
                          setSelectedRecord(rec);
                          setShowReceiptViewer(true);
                        }}
                        className="bg-slate-50 hover:bg-slate-100 dark:bg-slate-850 p-2 rounded-xl text-slate-600 dark:text-slate-300 text-xs font-semibold flex items-center space-x-1 border border-slate-100 dark:border-slate-800 cursor-pointer"
                      >
                        <FileText className="w-4 h-4" />
                        <span>Receipt</span>
                      </button>
                      <button
                        onClick={() => openDetails(rec)}
                        className="bg-slate-50 hover:bg-slate-100 dark:bg-slate-850 p-2 rounded-xl text-slate-600 dark:text-slate-300 text-xs font-semibold flex items-center space-x-1 border border-slate-100 dark:border-slate-800 cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                        <span>View</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Review & Details Slide-Over */}
      {isDetailOpen && selectedRecord && (
        <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
          {/* Backdrop */}
          <div 
            onClick={() => setIsDetailOpen(false)}
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity"
          ></div>

          {/* Sliding panel */}
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col justify-between transform transition-transform duration-300">
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-850">
              <div>
                <span className="text-[10px] font-bold font-mono text-slate-400 dark:text-slate-500 block uppercase tracking-wider">Submission Review</span>
                <h3 className="font-bold font-display text-slate-900 dark:text-white text-lg leading-none mt-1">
                  {selectedRecord.referenceNumber}
                </h3>
              </div>
              <button 
                onClick={() => setIsDetailOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable details container */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              
              {/* Receipt Preview */}
              <div className="space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono">Verified Receipt</span>
                {selectedRecord.receiptUrl.endsWith('pdf') || selectedRecord.receiptUrl.startsWith('data:application/pdf') ? (
                  <div className="p-8 border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 rounded-2xl flex flex-col items-center justify-center space-y-2">
                    <FileText className="w-12 h-12 text-rose-500" />
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Uploaded PDF Document</span>
                    <div className="flex space-x-3 mt-1">
                      <a 
                        href={selectedRecord.receiptUrl} 
                        download={`${selectedRecord.referenceNumber}-receipt.pdf`}
                        className="text-xs text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                      >
                        Download PDF
                      </a>
                    </div>
                  </div>
                ) : (
                  <div className="relative group w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/30 flex items-center justify-center max-h-64 cursor-zoom-in">
                    <img 
                      src={selectedRecord.receiptUrl} 
                      alt="Fuel Receipt" 
                      className="w-full h-full object-contain max-h-64 rounded-2xl transition-all duration-300 group-hover:scale-105" 
                    />
                    <button
                      onClick={() => setShowReceiptViewer(true)}
                      className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-xs font-semibold transition-all"
                    >
                      <Eye className="w-4 h-4 mr-1" />
                      <span>View Full Screen</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Grid Specifications */}
              <div className="bg-slate-50 dark:bg-slate-850 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-4">
                
                <div className="flex items-start space-x-2.5">
                  <User className="w-4.5 h-4.5 text-blue-500 mt-0.5" />
                  <div>
                    <span className="block text-[9px] text-slate-400 dark:text-slate-500 font-mono font-bold uppercase tracking-wider">Submitted By</span>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">{selectedRecord.submittedBy}</span>
                    <span className="block text-[10px] text-slate-400 font-mono mt-0.5">{selectedRecord.phoneNumber}</span>
                  </div>
                </div>

                <div className="flex items-start space-x-2.5">
                  <DollarSign className="w-4.5 h-4.5 text-emerald-500 mt-0.5" />
                  <div>
                    <span className="block text-[9px] text-slate-400 dark:text-slate-500 font-mono font-bold uppercase tracking-wider">Amount Paid</span>
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-200">{formatRM(selectedRecord.amountPaid)}</span>
                  </div>
                </div>

                <div className="flex items-start space-x-2.5">
                  <Calendar className="w-4.5 h-4.5 text-indigo-500 mt-0.5" />
                  <div>
                    <span className="block text-[9px] text-slate-400 dark:text-slate-500 font-mono font-bold uppercase tracking-wider">Assigned Event</span>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-tight block">{selectedRecord.eventName}</span>
                  </div>
                </div>

                <div className="flex items-start space-x-2.5">
                  <Calendar className="w-4.5 h-4.5 text-amber-500 mt-0.5" />
                  <div>
                    <span className="block text-[9px] text-slate-400 dark:text-slate-500 font-mono font-bold uppercase tracking-wider">Assigned Vehicle</span>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-tight block">
                      {selectedRecord.operationalRole ? (
                        <span className="font-bold text-blue-600 dark:text-blue-400 font-mono mr-1">
                          {['Lead', 'Car', 'Sweep'].includes(selectedRecord.operationalRole) 
                            ? `[${selectedRecord.convoyGroup || 'No Convoy'} - ${selectedRecord.convoyPosition || selectedRecord.operationalRole}]` 
                            : `[${selectedRecord.operationalRole}]`
                          }
                        </span>
                      ) : selectedRecord.convoyNumber !== undefined && selectedRecord.convoyNumber !== null ? (
                        <span className="font-bold text-blue-600 dark:text-blue-400 font-mono mr-1">[Convoy {selectedRecord.convoyNumber}] </span>
                      ) : null}
                      {selectedRecord.vehicleName}
                    </span>
                  </div>
                </div>

                <div className="flex items-start space-x-2.5">
                  <Fuel className="w-4.5 h-4.5 text-purple-500 mt-0.5" />
                  <div>
                    <span className="block text-[9px] text-slate-400 dark:text-slate-500 font-mono font-bold uppercase tracking-wider">Fuel Details</span>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                      {selectedRecord.fuelType || 'N/A'}
                    </span>
                    {selectedRecord.litres && (
                      <span className="text-[10px] text-slate-500 font-mono">{selectedRecord.litres} Litres</span>
                    )}
                  </div>
                </div>

                <div className="flex items-start space-x-2.5">
                  <Clock className="w-4.5 h-4.5 text-slate-500 mt-0.5" />
                  <div>
                    <span className="block text-[9px] text-slate-400 dark:text-slate-500 font-mono font-bold uppercase tracking-wider">Submitted On</span>
                    <span className="text-xs font-semibold text-slate-850 dark:text-slate-200 mt-1 block">
                      {getRecordDate(selectedRecord).toLocaleDateString()} {getRecordDate(selectedRecord).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>

              </div>

              {/* Remarks Box */}
              {selectedRecord.remarks && (
                <div className="space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono">Remarks / Comments</span>
                  <div className="p-3 bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 rounded-xl leading-relaxed italic">
                    "{selectedRecord.remarks}"
                  </div>
                </div>
              )}

            </div>

            {/* Actions Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex flex-col space-y-2 shrink-0">
              
              <div className="flex items-center justify-between space-x-3">
                <button
                  onClick={() => setIsDetailOpen(false)}
                  className="bg-white border border-slate-200 dark:bg-slate-800 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 font-semibold text-xs py-2 px-4 rounded-xl cursor-pointer"
                >
                  Close
                </button>
                
                <div className="flex space-x-2">
                  {userRole === 'admin' && (
                    <button
                      onClick={() => {
                        setIsDetailOpen(false);
                        openEdit(selectedRecord);
                      }}
                      className="bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs py-2 px-4 rounded-xl cursor-pointer shadow-sm"
                    >
                      Edit Details
                    </button>
                  )}

                  {userRole === 'admin' && (
                    <button
                      onClick={() => initiateDelete(selectedRecord.id, selectedRecord.referenceNumber)}
                      className="bg-rose-50 text-rose-600 hover:bg-rose-100 dark:bg-rose-950/20 dark:text-rose-400 font-semibold text-xs py-2 px-4 rounded-xl cursor-pointer"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* Edit Dialog (Admins) */}
      {isEditOpen && selectedRecord && (
        <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
          <div 
            onClick={() => setIsEditOpen(false)}
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity"
          ></div>

          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col justify-between transform transition-transform duration-300">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-850">
              <h3 className="font-bold font-display text-slate-900 dark:text-white">
                Edit Record: {selectedRecord.referenceNumber}
              </h3>
              <button 
                onClick={() => setIsEditOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Edit Amount */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Amount Paid (RM)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white font-bold"
                />
              </div>

              {/* Remarks */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Remarks / Review Comments</label>
                <textarea
                  value={editRemarks}
                  onChange={(e) => setEditRemarks(e.target.value)}
                  rows={4}
                  className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
                ></textarea>
              </div>
            </form>

            <div className="px-5 py-4 border-t border-slate-100 dark:border-slate-800 flex justify-end space-x-2.5 bg-slate-50 shrink-0">
              <button
                type="button"
                onClick={() => setIsEditOpen(false)}
                className="bg-white border border-slate-200 hover:bg-slate-50 font-semibold text-xs py-2 px-4 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveEdit}
                disabled={submitting}
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs py-2 px-4 rounded-xl cursor-pointer"
              >
                {submitting ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showReceiptViewer && selectedRecord && (
        <ReceiptViewerModal 
          receiptUrl={selectedRecord.receiptUrl} 
          referenceNumber={selectedRecord.referenceNumber} 
          onClose={() => setShowReceiptViewer(false)} 
        />
      )}

      {/* Delete Confirmation Modal (Admins) */}
      {isDeleteModalOpen && deleteRecordId && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 w-full max-w-sm overflow-hidden shadow-2xl animate-scale-in">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center space-x-2">
                <Trash2 className="w-4 h-4 text-rose-500" />
                <span>Delete Fuel Record</span>
              </h3>
              <button 
                onClick={() => setIsDeleteModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 font-bold text-base cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed space-y-2">
                <p className="font-semibold text-slate-900 dark:text-white">Are you sure you want to delete this fuel record?</p>
                <p>This action will delete record <span className="font-bold font-mono text-rose-500">{deleteRecordRef}</span> completely from the active list. This action cannot be undone.</p>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5 font-mono">
                  Reason for deletion (Optional)
                </label>
                <select
                  value={selectedDeleteReason}
                  onChange={(e) => setSelectedDeleteReason(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-850 px-3.5 py-2.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">-- Select a reason (optional) --</option>
                  <option value="Duplicate submission">Duplicate submission</option>
                  <option value="Wrong event selected">Wrong event selected</option>
                  <option value="Wrong vehicle selected">Wrong vehicle selected</option>
                  <option value="Incorrect amount">Incorrect amount</option>
                  <option value="Test record">Test record</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              {selectedDeleteReason === 'Other' && (
                <div className="animate-fade-in">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5 font-mono">
                    Specify Custom Reason
                  </label>
                  <input
                    type="text"
                    required
                    value={customDeleteReason}
                    onChange={(e) => setCustomDeleteReason(e.target.value)}
                    placeholder="Enter custom delete reason"
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs dark:text-white"
                  />
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex space-x-2">
                <button
                  type="button"
                  onClick={() => setIsDeleteModalOpen(false)}
                  className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-white font-semibold rounded-xl text-xs transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmDelete}
                  disabled={submitting}
                  className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-xl text-xs flex items-center justify-center space-x-1.5 transition-all cursor-pointer"
                >
                  {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <span>Delete</span>}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
