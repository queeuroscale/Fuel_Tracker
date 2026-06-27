import React, { useState, useEffect } from 'react';
import { collection, getDocs, addDoc, doc, setDoc, Timestamp } from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { db, storage, handleFirestoreError, OperationType } from '../firebase';
import { generateReferenceNumber } from '../utils';
import { Event, Vehicle } from '../types';
import { 
  Upload, CheckCircle2, ChevronRight, FileText, Image as ImageIcon, Fuel, 
  DollarSign, User, Phone, Clipboard, ArrowRight, Loader2, Landmark, HelpCircle, 
  MapPin, Car, Layers, MessageSquare, ShieldAlert, Eye
} from 'lucide-react';
import ReceiptViewerModal from './ReceiptViewerModal';

interface PublicSubmitProps {
  isDark: boolean;
  onNavigateToDashboard: () => void;
}

export default function PublicSubmit({ isDark, onNavigateToDashboard }: PublicSubmitProps) {
  // Navigation tab for form type
  const [formType, setFormType] = useState<'fuel' | 'expense'>('fuel');

  // Loaded Options
  const [events, setEvents] = useState<Event[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Common Form Fields
  const [eventId, setEventId] = useState('');
  const [submittedBy, setSubmittedBy] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [amountPaid, setAmountPaid] = useState('');
  const [receiptBase64, setReceiptBase64] = useState<string>('');
  const [receiptFileName, setReceiptFileName] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [remarks, setRemarks] = useState('');

  // Fuel Form Fields
  const [vehicleId, setVehicleId] = useState('');
  const [fuelType, setFuelType] = useState<'RON95' | 'RON97' | 'Diesel' | ''>('');
  const [litres, setLitres] = useState('');

  // Expense Form Fields
  const [expenseType, setExpenseType] = useState<'Fuel' | 'Toll' | 'Parking' | 'Accommodation' | 'Cash Advance' | 'Miscellaneous' | ''>('');

  // Drag and drop state
  const [dragActive, setDragActive] = useState(false);

  // Success state
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [generatedRef, setGeneratedRef] = useState('');

  // Form Error
  const [formError, setFormError] = useState('');

  // Show full-screen receipt preview modal
  const [showReceiptViewer, setShowReceiptViewer] = useState(false);

  // Fetch active events, vehicles & assignments
  useEffect(() => {
    async function loadFormOptions() {
      try {
        const eventsCol = collection(db, 'events');
        const vehiclesCol = collection(db, 'vehicles');
        const assignmentsCol = collection(db, 'eventVehicleAssignments');

        const [eventsSnap, vehiclesSnap, assignmentsSnap] = await Promise.all([
          getDocs(eventsCol),
          getDocs(vehiclesCol),
          getDocs(assignmentsCol)
        ]);

        const eventsList = eventsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Event))
          .filter(e => e.status === 'active' || e.status === 'upcoming');

        const vehiclesList = vehiclesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Vehicle))
          .filter(v => v.status === 'active');

        const assignmentsList = assignmentsSnap.docs.map(d => d.data());

        setEvents(eventsList);
        setVehicles(vehiclesList);
        setAssignments(assignmentsList);
      } catch (err) {
        console.error("Error loading dropdown data:", err);
      } finally {
        setLoading(false);
      }
    }
    loadFormOptions();
  }, []);

  const formatVehicleSelectorName = (
    v: Vehicle,
    group?: string | null,
    pos?: string | null,
    role?: string | null
  ) => {
    const finalRole = role || v.operationalRole;
    const finalGroup = group || v.convoyGroup;
    const finalPos = pos || v.convoyPosition;

    if (finalRole) {
      const isConvoy = ['Lead', 'Car', 'Sweep'].includes(finalRole);
      if (isConvoy && finalGroup) {
        return `[${finalGroup}] ${finalPos || finalRole} - ${v.vehicleName} - ${v.plateNumber}`;
      }
      return `[${finalRole}] ${v.vehicleName} - ${v.plateNumber}`;
    }

    const fallbackConvoy = v.convoyNumber;
    return fallbackConvoy ? `[Convoy ${fallbackConvoy}] ${v.vehicleName} - ${v.plateNumber}` : `${v.vehicleName} - ${v.plateNumber}`;
  };

  // Filter vehicles depending on the selected event
  const getEventVehicles = () => {
    const activeVehicles = vehicles.filter(v => v.status === 'active');

    if (!eventId) {
      // If no event is selected, map using master convoy number
      return activeVehicles.map(v => ({
        ...v,
        displayName: formatVehicleSelectorName(v),
        sortKey: v.convoyNumber !== null && v.convoyNumber !== undefined ? v.convoyNumber : 9999
      })).sort((a, b) => a.sortKey - b.sortKey || a.vehicleName.localeCompare(b.vehicleName));
    }

    // Check if there are assignments for the selected event
    const eventAssignments = assignments.filter(asg => asg.eventId === eventId);

    if (eventAssignments.length > 0) {
      // Only return assigned vehicles with their event-specific convoy details
      return eventAssignments.map(asg => {
        const v = activeVehicles.find(vh => vh.id === asg.vehicleId);
        if (!v) return null;
        return {
          ...v,
          convoyNumber: asg.convoyNumber,
          displayName: formatVehicleSelectorName(v, asg.convoyGroup, asg.convoyPosition, asg.operationalRole),
          sortKey: asg.convoyNumber || 9999
        };
      }).filter((v): v is any => v !== null)
        .sort((a, b) => a.sortKey - b.sortKey || a.vehicleName.localeCompare(b.vehicleName));
    } else {
      // If no assignments exist for this event, fall back to listing all active vehicles
      return activeVehicles.map(v => ({
        ...v,
        displayName: formatVehicleSelectorName(v),
        sortKey: v.convoyNumber !== null && v.convoyNumber !== undefined ? v.convoyNumber : 9999
      })).sort((a, b) => a.sortKey - b.sortKey || a.vehicleName.localeCompare(b.vehicleName));
    }
  };

  // File Upload Handling
  const handleFileChange = (file: File) => {
    if (!file) return;

    // Validate type: JPG, JPEG, PNG, PDF
    const validTypes = ['image/jpeg', 'image/png', 'application/pdf', 'image/jpg'];
    const fileExt = file.name.split('.').pop()?.toLowerCase();
    const validExtensions = ['jpg', 'jpeg', 'png', 'pdf'];
    if (!validTypes.includes(file.type) && (!fileExt || !validExtensions.includes(fileExt))) {
      setFormError('Invalid file type. Please upload JPG, JPEG, PNG, or PDF.');
      return;
    }

    // Validate size: max 5MB (5 * 1024 * 1024 bytes)
    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      setFormError('File size is too large. Maximum size allowed is 5MB.');
      return;
    }

    setReceiptFile(file);

    // Convert to base64 for local preview
    const reader = new FileReader();
    reader.onload = (e) => {
      const base64Str = e.target?.result as string;
      setReceiptBase64(base64Str);
      setReceiptFileName(file.name);
      setFormError('');
    };
    reader.readAsDataURL(file);
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileChange(e.dataTransfer.files[0]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    // Field Validations
    if (!eventId) return setFormError('Please select an Event');
    if (!submittedBy.trim()) return setFormError('Please enter your name');
    if (!amountPaid || parseFloat(amountPaid) <= 0) return setFormError('Please enter a valid amount');
    if (!receiptBase64) return setFormError('Receipt upload is required');

    // Tab specific validations
    if (formType === 'fuel' && !vehicleId) {
      return setFormError('Please select a Vehicle');
    }
    if (formType === 'expense' && !expenseType) {
      return setFormError('Please select an Expense Category');
    }

    setSubmitting(true);
    setIsUploading(true);
    setUploadProgress(0);

    try {
      let finalReceiptUrl = receiptBase64;

      // Perform direct upload to Firebase Storage if the File object is available
      if (receiptFile) {
        const fileExtension = receiptFile.name.split('.').pop() || 'jpg';
        const uniqueFileName = `${Date.now()}_${Math.random().toString(36).substring(2, 11)}.${fileExtension}`;
        const pathRef = `receipts/${formType === 'fuel' ? 'fuel' : 'expenses'}/${uniqueFileName}`;
        const storageRef = ref(storage, pathRef);
        
        const uploadTask = uploadBytesResumable(storageRef, receiptFile);
        
        finalReceiptUrl = await new Promise<string>((resolve, reject) => {
          uploadTask.on(
            'state_changed',
            (snapshot) => {
              const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
              setUploadProgress(Math.round(progress));
            },
            (error) => {
              console.error("Storage upload error:", error);
              reject(error);
            },
            async () => {
              try {
                const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);
                resolve(downloadUrl);
              } catch (urlErr) {
                reject(urlErr);
              }
            }
          );
        });
      }

      const selectedEvent = events.find(ev => ev.id === eventId);
      
      if (formType === 'fuel') {
        const selectedVehicle = vehicles.find(vh => vh.id === vehicleId);
        const refNo = generateReferenceNumber();

        // Resolve convoy number for this vehicle in this event
        const eventAssignment = assignments.find(asg => asg.eventId === eventId && asg.vehicleId === vehicleId);
        const resolvedConvoyNumber = eventAssignment ? eventAssignment.convoyNumber : (selectedVehicle?.convoyNumber || null);
        const resolvedConvoyGroup = eventAssignment ? eventAssignment.convoyGroup : (selectedVehicle?.convoyGroup || null);
        const resolvedConvoyPosition = eventAssignment ? eventAssignment.convoyPosition : (selectedVehicle?.convoyPosition || null);
        const resolvedOperationalRole = eventAssignment ? eventAssignment.operationalRole : (selectedVehicle?.operationalRole || null);

        const now = Timestamp.now();
        const fuelRecordData = {
          referenceNumber: refNo,
          submissionDate: now,
          eventId,
          eventName: selectedEvent ? selectedEvent.eventName : 'Unknown Event',
          vehicleId,
          vehicleName: selectedVehicle ? `${selectedVehicle.vehicleName} (${selectedVehicle.plateNumber})` : 'Unknown Vehicle',
          convoyNumber: resolvedConvoyNumber,
          convoyGroup: resolvedConvoyGroup,
          convoyPosition: resolvedConvoyPosition,
          operationalRole: resolvedOperationalRole,
          submittedBy: submittedBy.trim(),
          phoneNumber: phoneNumber.trim(),
          amountPaid: parseFloat(amountPaid),
          receiptUrl: finalReceiptUrl, // Stored as download URL in Firestore
          fuelType: fuelType || '',
          litres: litres ? parseFloat(litres) : null,
          remarks: remarks.trim() || '',
          submittedAt: now,
          createdAt: now,
          updatedAt: now
        };

        const path = 'fuelRecords';
        try {
          await setDoc(doc(db, path, refNo), fuelRecordData);
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, path);
        }

        // Add audit log for public submission
        try {
          await addDoc(collection(db, 'auditLogs'), {
            action: 'Fuel Record Submitted',
            timestamp: Timestamp.now(),
            userId: 'public-crew',
            details: `Fuel record ${refNo} was submitted by ${submittedBy} for ${fuelRecordData.eventName}.`
          });
        } catch (logErr) {
          console.error("Audit log creation error:", logErr);
        }

        setGeneratedRef(refNo);
      } else {
        // Form Type: General Expense
        const refNo = `EXP-${new Date().getFullYear()}${Math.floor(10000 + Math.random() * 90000)}`;

        const expenseData = {
          referenceNumber: refNo,
          submissionDate: Timestamp.now(),
          eventId,
          eventName: selectedEvent ? selectedEvent.eventName : 'Unknown Event',
          expenseType: expenseType,
          submittedBy: submittedBy.trim(),
          phoneNumber: phoneNumber.trim(),
          amount: parseFloat(amountPaid),
          receiptUrl: finalReceiptUrl, // Stored as download URL in Firestore
          remarks: remarks.trim() || '',
          status: 'pending' as const
        };

        const path = 'expenses';
        try {
          await setDoc(doc(db, path, refNo), expenseData);
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, path);
        }

        // Add audit log for public submission
        try {
          await addDoc(collection(db, 'auditLogs'), {
            action: 'Expense Submitted',
            timestamp: Timestamp.now(),
            userId: 'public-crew',
            details: `Expense submission ${refNo} (${expenseType}) was recorded by ${submittedBy} for ${expenseData.eventName}.`
          });
        } catch (logErr) {
          console.error("Audit log creation error:", logErr);
        }

        setGeneratedRef(refNo);
      }

      setSubmitSuccess(true);
    } catch (err: any) {
      console.error(err);
      setFormError(err?.message || 'Failed to submit fuel record. Please try again.');
    } finally {
      setSubmitting(false);
      setIsUploading(false);
    }
  };

  const resetForm = () => {
    setEventId('');
    setVehicleId('');
    setSubmittedBy('');
    setPhoneNumber('');
    setAmountPaid('');
    setReceiptBase64('');
    setReceiptFileName('');
    setReceiptFile(null);
    setUploadProgress(0);
    setIsUploading(false);
    setFuelType('');
    setLitres('');
    setRemarks('');
    setExpenseType('');
    setSubmitSuccess(false);
    setGeneratedRef('');
    setFormError('');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F1F5F9] dark:bg-slate-950">
        <div className="flex flex-col items-center space-y-4">
          <Loader2 className="w-10 h-10 animate-spin text-blue-600" />
          <p className="text-slate-600 dark:text-slate-300 font-medium">Loading submission system...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F1F5F9] dark:bg-slate-950 transition-colors duration-300 py-6 px-4 flex flex-col items-center">
      
      {/* Mobile-First Floating Navbar / Banner */}
      <header className="w-full max-w-lg mb-6 flex justify-between items-center bg-white dark:bg-slate-900 px-4 py-3 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold font-display text-sm shadow-md">
            FT
          </div>
          <span className="font-bold text-slate-800 dark:text-white tracking-tight font-display text-sm">
            FuelTrack <span className="text-blue-600">Event</span>
          </span>
        </div>
        <button
          onClick={onNavigateToDashboard}
          className="text-[11px] bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold py-1.5 px-3 rounded-lg transition-all cursor-pointer"
        >
          Go to Admin &rarr;
        </button>
      </header>

      {/* Main card */}
      <main className="w-full max-w-lg">
        {!submitSuccess ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden transition-all duration-300">
            {/* Header section with brand accent */}
            <div className="p-6 bg-gradient-to-r from-blue-600 to-indigo-600 text-white relative">
              <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full blur-2xl -mr-8 -mt-8"></div>
              <h1 className="text-xl font-bold font-display mb-1">
                {formType === 'fuel' ? 'Submit Fuel Record' : 'Submit Event Expense'}
              </h1>
              <p className="text-blue-100 text-xs">
                {formType === 'fuel' 
                  ? 'Submit fuel receipt for company tracking and reporting.' 
                  : 'Submit event-related expense receipts for company tracking and reporting.'}
              </p>
            </div>

            {/* Segmented Form Type Selector */}
            <div className="px-6 pt-5">
              <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => { setFormType('fuel'); setFormError(''); }}
                  className={`w-1/2 py-2.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center space-x-1.5 ${
                    formType === 'fuel'
                      ? 'bg-white dark:bg-slate-700 text-slate-950 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  <Fuel className="w-3.5 h-3.5" />
                  <span>Fuel Record</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setFormType('expense'); setFormError(''); }}
                  className={`w-1/2 py-2.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center space-x-1.5 ${
                    formType === 'expense'
                      ? 'bg-white dark:bg-slate-700 text-slate-950 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Event Expense</span>
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4" onDragEnter={handleDrag}>
              {formError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 text-xs rounded-xl border border-rose-100 dark:border-rose-900 font-semibold flex items-center space-x-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 text-rose-500" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Event Select */}
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wide">
                  Corporate Event <span className="text-rose-500">*</span>
                </label>
                <select
                  value={eventId}
                  onChange={(e) => setEventId(e.target.value)}
                  className="w-full h-12 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-base md:text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white text-slate-800 cursor-pointer"
                >
                  <option value="">-- Choose Corporate Event --</option>
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      📅 {ev.eventName} [{ev.status.toUpperCase()}]
                    </option>
                  ))}
                </select>
                {events.length === 0 && (
                  <p className="text-[10px] text-slate-400">No active events found. Ask administrative managers to register events.</p>
                )}
              </div>

              {/* Conditional Field: Vehicle Selector for Fuel / Expense Type for General */}
              {formType === 'fuel' ? (
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wide">
                    Assigned Fleet Vehicle <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={vehicleId}
                    onChange={(e) => setVehicleId(e.target.value)}
                    className="w-full h-12 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-base md:text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white text-slate-800 cursor-pointer"
                  >
                    <option value="">-- Choose fleet vehicle --</option>
                    {getEventVehicles().map((vh: any) => (
                      <option key={vh.id} value={vh.id}>
                        🚗 {vh.displayName}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wide">
                    Expense Category <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={expenseType}
                    onChange={(e) => setExpenseType(e.target.value as any)}
                    className="w-full h-12 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-base md:text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white text-slate-800 cursor-pointer"
                  >
                    <option value="">-- Choose Category --</option>
                    <option value="Fuel">⛽ Fuel</option>
                    <option value="Toll">🛣️ Toll Charge</option>
                    <option value="Parking">🅿️ Parking Fee</option>
                    <option value="Accommodation">🏨 Accommodation / Lodging</option>
                    <option value="Cash Advance">💵 Cash Advance Request</option>
                    <option value="Miscellaneous">📦 Miscellaneous Costs</option>
                  </select>
                </div>
              )}

              {/* Submitter Name */}
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wide">
                  Submitted By <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-3.5 w-4.5 h-4.5 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={submittedBy}
                    onChange={(e) => setSubmittedBy(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full h-12 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-11 pr-3.5 py-2 text-base md:text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white text-slate-800"
                  />
                </div>
              </div>

              {/* Phone Number */}
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wide">
                  Phone Number <span className="text-slate-400 dark:text-slate-500 font-normal">(Optional)</span>
                </label>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-3.5 w-4.5 h-4.5 text-slate-400" />
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="Enter phone number (optional)"
                    className="w-full h-12 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-11 pr-3.5 py-2 text-base md:text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white text-slate-800"
                  />
                </div>
              </div>

              {/* Amount Paid / Claim amount */}
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wide">
                  Amount Paid (RM) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-3.5 text-sm font-bold text-slate-500 dark:text-slate-400">RM</span>
                  <input
                    type="number"
                    step="0.01"
                    required
                    min="0.01"
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(e.target.value)}
                    placeholder="0.00"
                    className="w-full h-12 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-11 pr-3.5 py-2 text-base md:text-xs font-bold focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white text-slate-800 font-mono"
                  />
                </div>
              </div>

              {/* Optional Fuel Details: Only in Fuel mode */}
              {formType === 'fuel' && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Fuel Type</label>
                    <select
                      value={fuelType}
                      onChange={(e) => setFuelType(e.target.value as any)}
                      className="w-full h-12 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-base md:text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white text-slate-800"
                    >
                      <option value="">Select Type</option>
                      <option value="RON95">RON95</option>
                      <option value="RON97">RON97</option>
                      <option value="Diesel">Diesel</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Litres</label>
                    <input
                      type="number"
                      step="0.01"
                      value={litres}
                      onChange={(e) => setLitres(e.target.value)}
                      placeholder="0.00"
                      className="w-full h-12 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-base md:text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white text-slate-800 font-mono"
                    />
                  </div>
                </div>
              )}

              {/* Remarks */}
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wide">Remarks / Description</label>
                <div className="relative">
                  <MessageSquare className="absolute left-3.5 top-3.5 w-4.5 h-4.5 text-slate-400" />
                  <textarea
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder={formType === 'fuel' ? 'Filled up full tank before equipment delivery to Sepang grounds.' : 'Crew hotel rooms booked for Penang Food Festival. Attached booking confirmation.'}
                    rows={2}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-11 pr-3.5 py-2.5 text-base md:text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white text-slate-800"
                  />
                </div>
              </div>

              {/* Receipt File Upload */}
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wide">
                  Receipt Upload <span className="text-rose-500">*</span>
                </label>
                
                <div
                  onDragEnter={handleDrag}
                  onDragOver={handleDrag}
                  onDragLeave={handleDrag}
                  onDrop={handleDrop}
                  className={`border-2 border-dashed rounded-2xl p-5 text-center transition-all ${
                    dragActive 
                      ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/20' 
                      : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
                  }`}
                >
                  {receiptBase64 ? (
                    <div className="flex flex-col items-center space-y-3">
                      {receiptFileName.endsWith('.pdf') ? (
                        <div className="flex items-center space-x-2 p-2.5 bg-rose-50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900 rounded-xl">
                          <FileText className="w-8 h-8 text-rose-500" />
                          <div className="text-left">
                            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block max-w-[200px] truncate">{receiptFileName}</span>
                            <span className="text-[10px] text-slate-400 uppercase font-mono">PDF Document</span>
                          </div>
                        </div>
                      ) : (
                        <div className="relative group w-24 h-24 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 flex items-center justify-center">
                          <img src={receiptBase64} alt="Receipt Preview" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => setShowReceiptViewer(true)}
                            className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-xs font-semibold transition-all"
                          >
                            <Eye className="w-4 h-4 mr-1" />
                            <span>Preview</span>
                          </button>
                        </div>
                      )}
                      
                      <div className="flex space-x-3">
                        {!receiptFileName.endsWith('.pdf') && (
                          <button
                            type="button"
                            onClick={() => setShowReceiptViewer(true)}
                            className="text-[11px] text-blue-600 hover:underline font-bold flex items-center space-x-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View Full Screen</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => { setReceiptBase64(''); setReceiptFileName(''); setReceiptFile(null); }}
                          className="text-[11px] text-rose-500 hover:underline font-bold"
                        >
                          Remove file
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center space-y-3">
                      <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800/50 flex items-center justify-center text-slate-500 dark:text-slate-400">
                        <Upload className="w-5 h-5" />
                      </div>
                      
                      <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                        Capture or select receipt file
                      </p>

                      {/* Double Mobile Buttons */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-sm pt-1">
                        <label className="flex items-center justify-center space-x-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold py-3 px-4 rounded-xl cursor-pointer shadow-sm active:scale-95 transition-all h-11">
                          <ImageIcon className="w-4.5 h-4.5" />
                          <span>Take Photo (Camera)</span>
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            className="hidden"
                            onChange={(e) => e.target.files && handleFileChange(e.target.files[0])}
                          />
                        </label>

                        <label className="flex items-center justify-center space-x-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold py-3 px-4 rounded-xl cursor-pointer shadow-sm active:scale-95 transition-all h-11">
                          <Upload className="w-4.5 h-4.5" />
                          <span>Choose Existing</span>
                          <input
                            type="file"
                            accept=".jpg,.jpeg,.png,.pdf"
                            className="hidden"
                            onChange={(e) => e.target.files && handleFileChange(e.target.files[0])}
                          />
                        </label>
                      </div>
                      
                      <p className="text-[10px] text-slate-400 dark:text-slate-500">Accepts JPG, PNG, PDF (Max 5MB)</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Upload Progress Bar */}
              {isUploading && (
                <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 mt-2 overflow-hidden relative">
                  <div 
                    className="bg-blue-600 h-2 rounded-full transition-all duration-300" 
                    style={{ width: `${uploadProgress}%` }}
                  />
                  <span className="text-[9px] text-slate-500 font-mono mt-1 block text-right">Uploading Receipt: {uploadProgress}%</span>
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold py-3.5 px-4 rounded-xl shadow-md shadow-blue-500/10 flex items-center justify-center space-x-2 transition-all cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>{isUploading ? `Uploading Receipt (${uploadProgress}%)...` : "Submitting Record..."}</span>
                  </>
                ) : (
                  <>
                    <span>Submit Receipt</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        ) : (
          /* Submission Success State */
          <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-xl border border-slate-100 dark:border-slate-800 p-8 text-center transition-all duration-300 transform scale-100">
            <div className="w-16 h-16 bg-emerald-50 dark:bg-emerald-950/40 rounded-full flex items-center justify-center text-emerald-500 mx-auto mb-4 border border-emerald-100 dark:border-emerald-900">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <h2 className="text-2xl font-bold font-display text-slate-800 dark:text-white mb-2">Fuel Record Submitted Successfully</h2>
            <p className="text-slate-600 dark:text-slate-400 text-xs max-w-sm mx-auto mb-6">
              Your receipt has been recorded successfully. Administrative personnel will verify the submission for company tracking and reporting.
            </p>

            {/* Reference Badge */}
            <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 rounded-2xl p-4 max-w-xs mx-auto mb-8">
              <span className="block text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
                Reference Number
              </span>
              <span className="text-lg font-bold font-mono text-slate-800 dark:text-white tracking-wider">
                {generatedRef}
              </span>
            </div>

            <div className="space-y-2 max-w-xs mx-auto">
              <button
                onClick={resetForm}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 px-4 rounded-xl transition-all cursor-pointer"
              >
                Submit Another Receipt
              </button>
              <button
                onClick={onNavigateToDashboard}
                className="w-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium py-2.5 px-4 rounded-xl transition-all cursor-pointer"
              >
                Access Admin Panel
              </button>
            </div>
          </div>
        )}
      </main>

      <footer className="mt-8 text-center text-[10px] text-slate-400 dark:text-slate-600 font-mono">
        FUELTRACK SYSTEM v2.1.0 • PHASE 3 EXPENSES INTEGRATED
      </footer>

      {showReceiptViewer && receiptBase64 && (
        <ReceiptViewerModal 
          receiptUrl={receiptBase64} 
          referenceNumber={receiptFileName || "Public Submitted Receipt"} 
          onClose={() => setShowReceiptViewer(false)} 
        />
      )}
    </div>
  );
}
