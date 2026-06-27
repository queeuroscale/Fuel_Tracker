import React, { useState, useEffect } from 'react';
import { collection, getDocs, addDoc, Timestamp } from 'firebase/firestore';
import ReceiptViewerModal from './ReceiptViewerModal';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Event, Vehicle, FuelRecord } from '../types';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  LineChart, Line, PieChart, Pie, Cell, Legend 
} from 'recharts';
import { 
  Printer, Download, FileSpreadsheet, FileText, Calendar, Car, Clipboard, 
  DollarSign, Filter, Search, ChevronDown, CheckSquare, Square, Eye, 
  RefreshCw, Loader2, X, Check, AlertCircle, User, Users, Percent, HelpCircle
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import JSZip from 'jszip';

interface ReportsManagerProps {
  user: {
    email: string;
    role: 'admin' | 'manager' | 'viewer';
  };
}

type ReportType = 'event' | 'vehicle' | 'staff' | 'monthly';

export default function ReportsManager({ user }: ReportsManagerProps) {
  const [records, setRecords] = useState<FuelRecord[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters State
  const [filterEvent, setFilterEvent] = useState<string>('all');
  const [filterVehicle, setFilterVehicle] = useState<string>('all');
  const [filterSubmittedBy, setFilterSubmittedBy] = useState<string>('');
  const [filterStartDate, setFilterStartDate] = useState<string>('');
  const [filterEndDate, setFilterEndDate] = useState<string>('');
  const [filterMonth, setFilterMonth] = useState<string>('all');
  const [filterYear, setFilterYear] = useState<string>('all');

  // Report Type
  const [selectedReportType, setSelectedReportType] = useState<ReportType>('event');

  // Receipt Selection / ZIP state
  const [selectedRecordIds, setSelectedRecordIds] = useState<string[]>([]);
  const [receiptZipLoading, setReceiptZipLoading] = useState(false);
  const [receiptZipProgress, setReceiptZipProgress] = useState('');
  
  // Single Receipt Modal Preview
  const [previewReceiptUrl, setPreviewReceiptUrl] = useState<string | null>(null);
  const [previewRefNumber, setPreviewRefNumber] = useState<string>('');

  // Print Preview state
  const [isPrinting, setIsPrinting] = useState(false);

  // Load data
  const loadData = async () => {
    setLoading(true);
    try {
      const [recordsSnap, eventsSnap, vehiclesSnap] = await Promise.all([
        getDocs(collection(db, 'fuelRecords')),
        getDocs(collection(db, 'events')),
        getDocs(collection(db, 'vehicles'))
      ]);

      setRecords(recordsSnap.docs.map(d => ({ id: d.id, ...d.data() } as FuelRecord)));
      setEvents(eventsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Event)));
      setVehicles(vehiclesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Vehicle)));
    } catch (err) {
      console.error("Error loading reports data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Helper: Convert firestore timestamp/object to Date
  const getRecordDate = (rec: FuelRecord) => {
    if (!rec.submissionDate) return new Date();
    if (typeof rec.submissionDate.toDate === 'function') {
      return rec.submissionDate.toDate();
    }
    if (rec.submissionDate.seconds) {
      return new Date(rec.submissionDate.seconds * 1000);
    }
    return new Date(rec.submissionDate);
  };

  // Log audit action helper
  const logAuditAction = async (action: string, details: string) => {
    try {
      await addDoc(collection(db, 'auditLogs'), {
        action,
        timestamp: Timestamp.now(),
        userId: user.email,
        details
      });
    } catch (err) {
      console.error("Error writing audit log:", err);
    }
  };

  // Get distinct staff names for filter dropdowns if desired, or simple text search
  const distinctStaff = Array.from(new Set(records.map(r => r.submittedBy).filter(Boolean)));

  // Available Years
  const availableYears = Array.from(new Set(records.map(r => {
    const d = getRecordDate(r);
    return d.getFullYear().toString();
  }))).sort();

  // --- APPLY FILTERS ---
  const filteredRecords = records.filter(rec => {
    const date = getRecordDate(rec);
    
    // Event Filter
    if (filterEvent !== 'all' && rec.eventId !== filterEvent) return false;
    
    // Vehicle Filter
    if (filterVehicle !== 'all' && rec.vehicleId !== filterVehicle) return false;
    
    // Submitted By Filter (Case-insensitive partial match)
    if (filterSubmittedBy.trim() !== '') {
      const matchName = rec.submittedBy.toLowerCase().includes(filterSubmittedBy.toLowerCase());
      const matchPhone = rec.phoneNumber && rec.phoneNumber.includes(filterSubmittedBy);
      if (!matchName && !matchPhone) return false;
    }

    // Date Range Filters
    if (filterStartDate) {
      const start = new Date(filterStartDate);
      start.setHours(0,0,0,0);
      if (date < start) return false;
    }
    if (filterEndDate) {
      const end = new Date(filterEndDate);
      end.setHours(23,59,59,999);
      if (date > end) return false;
    }

    // Month Filter (0-indexed comparison, filterMonth is '1'-'12')
    if (filterMonth !== 'all') {
      const targetMonth = parseInt(filterMonth) - 1;
      if (date.getMonth() !== targetMonth) return false;
    }

    // Year Filter
    if (filterYear !== 'all') {
      if (date.getFullYear().toString() !== filterYear) return false;
    }

    return true;
  });

  // Sort filtered records chronologically (most recent first)
  const sortedFilteredRecords = [...filteredRecords].sort((a, b) => {
    return getRecordDate(b).getTime() - getRecordDate(a).getTime();
  });

  // --- SELECTION UTILITIES ---
  const handleToggleSelectAll = () => {
    if (selectedRecordIds.length === sortedFilteredRecords.length) {
      setSelectedRecordIds([]);
    } else {
      setSelectedRecordIds(sortedFilteredRecords.map(r => r.id));
    }
  };

  const handleToggleSelectRecord = (id: string) => {
    if (selectedRecordIds.includes(id)) {
      setSelectedRecordIds(selectedRecordIds.filter(item => item !== id));
    } else {
      setSelectedRecordIds([...selectedRecordIds, id]);
    }
  };

  // --- REPORT AGGREGATIONS ---

  // 1. Event Fuel Report data aggregation
  const eventReportsMap: { [eventId: string]: { eventName: string; startDate: string; endDate: string; totalCost: number; recordsCount: number; records: FuelRecord[] } } = {};
  filteredRecords.forEach(rec => {
    const eId = rec.eventId || 'unassigned';
    if (!eventReportsMap[eId]) {
      const evObj = events.find(e => e.id === rec.eventId);
      eventReportsMap[eId] = {
        eventName: rec.eventName || 'Unassigned / Global',
        startDate: evObj?.startDate || 'N/A',
        endDate: evObj?.endDate || 'N/A',
        totalCost: 0,
        recordsCount: 0,
        records: []
      };
    }
    eventReportsMap[eId].totalCost += rec.amountPaid;
    eventReportsMap[eId].recordsCount += 1;
    eventReportsMap[eId].records.push(rec);
  });

  const eventReportsList = Object.keys(eventReportsMap).map(id => ({
    id,
    ...eventReportsMap[id]
  })).sort((a, b) => b.totalCost - a.totalCost);

  // 2. Vehicle Fuel Report data aggregation
  const vehicleReportsMap: { [vehicleId: string]: { vehicleName: string; plateNumber: string; totalCost: number; recordsCount: number; records: FuelRecord[] } } = {};
  filteredRecords.forEach(rec => {
    const vId = rec.vehicleId || 'unassigned';
    if (!vehicleReportsMap[vId]) {
      const vhObj = vehicles.find(v => v.id === rec.vehicleId);
      vehicleReportsMap[vId] = {
        vehicleName: rec.vehicleName || 'Unassigned / Other',
        plateNumber: vhObj?.plateNumber || 'N/A',
        totalCost: 0,
        recordsCount: 0,
        records: []
      };
    }
    vehicleReportsMap[vId].totalCost += rec.amountPaid;
    vehicleReportsMap[vId].recordsCount += 1;
    vehicleReportsMap[vId].records.push(rec);
  });

  const vehicleReportsList = Object.keys(vehicleReportsMap).map(id => ({
    id,
    ...vehicleReportsMap[id]
  })).sort((a, b) => b.totalCost - a.totalCost);

  // 3. Staff Submission Report data aggregation
  const staffReportsMap: { [name: string]: { submittedBy: string; phoneNumber: string; totalClaims: number; totalAmount: number; records: FuelRecord[] } } = {};
  filteredRecords.forEach(rec => {
    const name = rec.submittedBy || 'Anonymous';
    if (!staffReportsMap[name]) {
      staffReportsMap[name] = {
        submittedBy: name,
        phoneNumber: rec.phoneNumber || 'N/A',
        totalClaims: 0,
        totalAmount: 0,
        records: []
      };
    }
    staffReportsMap[name].totalClaims += 1;
    staffReportsMap[name].totalAmount += rec.amountPaid;
    staffReportsMap[name].records.push(rec);
  });

  const staffReportsList = Object.values(staffReportsMap).sort((a, b) => b.totalAmount - a.totalAmount);

  // 4. Monthly Fuel Report data aggregation
  const totalMonthlyCost = filteredRecords.reduce((sum, r) => sum + r.amountPaid, 0);

  // Daily spending trend chart data for Monthly report
  const dailySpendingMap: { [dateString: string]: number } = {};
  filteredRecords.forEach(rec => {
    const d = getRecordDate(rec);
    const dateStr = d.toLocaleDateString('en-SG', { day: '2-digit', month: 'short' });
    dailySpendingMap[dateStr] = (dailySpendingMap[dateStr] || 0) + rec.amountPaid;
  });

  const dailyTrendData = Object.keys(dailySpendingMap).map(dateStr => ({
    date: dateStr,
    amount: parseFloat(dailySpendingMap[dateStr].toFixed(2))
  })).sort((a, b) => {
    // Sort chronologically within selection if needed, simplified here
    return 1;
  });

  // Event breakdown inside Monthly report
  const eventBreakdownData = Object.keys(eventReportsMap).map(eId => ({
    name: eventReportsMap[eId].eventName.length > 22 ? eventReportsMap[eId].eventName.substring(0, 22) + '...' : eventReportsMap[eId].eventName,
    value: parseFloat(eventReportsMap[eId].totalCost.toFixed(2))
  })).sort((a, b) => b.value - a.value);

  // Vehicle breakdown inside Monthly report
  const vehicleBreakdownData = Object.keys(vehicleReportsMap).map(vId => ({
    name: vehicleReportsMap[vId].vehicleName.length > 20 ? vehicleReportsMap[vId].vehicleName.substring(0, 20) + '...' : vehicleReportsMap[vId].vehicleName,
    value: parseFloat(vehicleReportsMap[vId].totalCost.toFixed(2))
  })).sort((a, b) => b.value - a.value);

  const COLORS = ['#2563EB', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4', '#14B8A6', '#F43F5E', '#10B981'];

  // Currency helper
  const formatRM = (val: number) => {
    return new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR' }).format(val);
  };

  const getVehicleNameOnly = (fullName: string) => {
    if (!fullName) return 'N/A';
    const parts = fullName.split('(');
    return parts[0].trim();
  };

  const getVehiclePlateOnly = (fullName: string) => {
    if (!fullName) return 'N/A';
    const parts = fullName.split('(');
    if (parts.length > 1) {
      return parts[1].replace(')', '').trim();
    }
    return 'N/A';
  };

  // --- EXCEL EXPORT FUNCTION ---
  const handleExportExcel = async () => {
    if (user.role === 'viewer') {
      alert("Viewer accounts are restricted from exporting sensitive corporate data.");
      return;
    }

    if (filteredRecords.length === 0) {
      alert("No data available to export.");
      return;
    }

    try {
      const excelRows = filteredRecords.map((rec, idx) => {
        const rawVehicle = rec.vehicleName || '';
        const cleanName = getVehicleNameOnly(rawVehicle);
        const cleanPlate = getVehiclePlateOnly(rawVehicle);

        const convoyGroup = rec.convoyGroup || (rec.convoyNumber !== undefined && rec.convoyNumber !== null ? `Convoy ${rec.convoyNumber}` : 'N/A');
        const convoyPosition = rec.convoyPosition || (rec.convoyNumber !== undefined && rec.convoyNumber !== null ? `Position ${rec.convoyNumber}` : 'N/A');
        const operationalRole = rec.operationalRole || 'N/A';

        return {
          "No.": idx + 1,
          "Reference Number": rec.referenceNumber || 'N/A',
          "Date": getRecordDate(rec).toLocaleDateString('en-SG', { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
          "Event": rec.eventName || 'N/A',
          "Convoy Group": convoyGroup,
          "Convoy Position": convoyPosition,
          "Operational Role": operationalRole,
          "Vehicle": cleanName,
          "Plate Number": cleanPlate,
          "Submitted By": rec.submittedBy || 'N/A',
          "Phone Number": rec.phoneNumber || 'N/A',
          "Amount Paid (RM)": rec.amountPaid,
          "Fuel Type": rec.fuelType || 'N/A',
          "Litres": rec.litres || 0,
          "Remarks": rec.remarks || ''
        };
      });

      const worksheet = XLSX.utils.json_to_sheet(excelRows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Fuel Spending Records');

      // Set column widths
      worksheet['!cols'] = [
        { wch: 5 },   // No
        { wch: 16 },  // Reference Number
        { wch: 22 },  // Date
        { wch: 25 },  // Event
        { wch: 15 },  // Convoy Group
        { wch: 15 },  // Convoy Position
        { wch: 18 },  // Operational Role
        { wch: 20 },  // Vehicle
        { wch: 15 },  // Plate Number
        { wch: 20 },  // Submitted By
        { wch: 15 },  // Phone Number
        { wch: 16 },  // Amount Paid
        { wch: 12 },  // Fuel Type
        { wch: 10 },  // Litres
        { wch: 30 }   // Remarks
      ];

      const dateStr = new Date().toISOString().split('T')[0];
      XLSX.writeFile(workbook, `FuelTrack_Event_Report_${dateStr}.xlsx`);

      // Log Audit Log
      await logAuditAction('Export Excel', `Exported ${filteredRecords.length} fuel records to Excel spreadsheet.`);
    } catch (err) {
      console.error("Error exporting to Excel:", err);
      alert("Failed to export to Excel: " + err);
    }
  };

  // --- PDF EXPORT FUNCTION ---
  const handleExportPDF = async () => {
    if (user.role === 'viewer') {
      alert("Viewer accounts are restricted from exporting sensitive corporate data.");
      return;
    }

    if (filteredRecords.length === 0) {
      alert("No data available to export.");
      return;
    }

    try {
      const doc = new jsPDF('p', 'mm', 'a4');
      const dateStr = new Date().toLocaleDateString('en-SG', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });

      // Draw elegant branding header
      doc.setFillColor(15, 23, 42); // slate-900
      doc.rect(0, 0, 210, 40, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(22);
      doc.text("FUELTRACK EVENT", 15, 20);
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(10);
      doc.text("Advanced Fuel Spending & Logistics Finance Report", 15, 28);

      // Metadata right-aligned in header
      doc.setFontSize(9);
      doc.text(`Generated Date: ${dateStr}`, 130, 18);
      doc.text(`Generated By: ${user.email}`, 130, 24);
      doc.text(`Total Records: ${filteredRecords.length} items`, 130, 30);

      // Filters summary Section
      doc.setFillColor(241, 245, 249); // slate-100
      doc.rect(15, 48, 180, 22, 'F');
      doc.setTextColor(51, 65, 85); // slate-700
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(9);
      doc.text("FILTERS APPLIED:", 20, 54);
      doc.setFont('Helvetica', 'normal');
      
      let filterText = `Event: ${filterEvent === 'all' ? 'All Corporate Events' : events.find(e => e.id === filterEvent)?.eventName || 'Selected Event'}`;
      filterText += ` | Vehicle: ${filterVehicle === 'all' ? 'All Vehicles' : vehicles.find(v => v.id === filterVehicle)?.vehicleName || 'Selected Vehicle'}`;
      doc.text(filterText, 20, 59);

      let filterTextSub = `Submitted By: ${filterSubmittedBy || 'All Staff'} | Month: ${filterMonth === 'all' ? 'All' : filterMonth} | Year: ${filterYear === 'all' ? 'All' : filterYear}`;
      doc.text(filterTextSub, 20, 64);

      // Summary Cost Section
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.text("FINANCIAL SUMMARY", 15, 80);

      const totalCost = filteredRecords.reduce((sum, r) => sum + r.amountPaid, 0);

      autoTable(doc, {
        startY: 84,
        head: [['Metric', 'Value']],
        body: [
          ['Total Submissions Generated', `${filteredRecords.length} items`],
          ['Grand Total Fuel Spending', formatRM(totalCost)]
        ],
        theme: 'striped',
        headStyles: { fillColor: [71, 85, 105], textColor: [255, 255, 255] },
        styles: { fontSize: 9 }
      });

      // Detailed Table section
      const finalY = (doc as any).lastAutoTable.finalY + 12;
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.text("DETAILED SUBMISSIONS JOURNAL", 15, finalY);

      const tableRows = sortedFilteredRecords.map((rec) => {
        const rawVehicle = rec.vehicleName || '';
        const cleanName = getVehicleNameOnly(rawVehicle);
        const cleanPlate = getVehiclePlateOnly(rawVehicle);
        
        const convoyText = rec.operationalRole 
          ? (['Lead', 'Car', 'Sweep'].includes(rec.operationalRole) 
              ? `${rec.convoyGroup || 'Convoy'} - ${rec.convoyPosition || rec.operationalRole}` 
              : rec.operationalRole)
          : (rec.convoyNumber !== undefined && rec.convoyNumber !== null ? `Convoy ${rec.convoyNumber}` : 'N/A');

        return [
          rec.referenceNumber,
          getRecordDate(rec).toLocaleDateString('en-SG', { month: 'short', day: '2-digit' }),
          rec.eventName ? (rec.eventName.length > 18 ? rec.eventName.substring(0, 18) + '...' : rec.eventName) : 'N/A',
          convoyText,
          cleanName,
          cleanPlate,
          rec.submittedBy,
          rec.amountPaid.toFixed(2)
        ];
      });

      autoTable(doc, {
        startY: finalY + 4,
        head: [['Ref No', 'Date', 'Event Name', 'Convoy/Role', 'Vehicle', 'Plate No', 'Staff', 'Amt (RM)']],
        body: tableRows,
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
        styles: { fontSize: 7.5 },
        columnStyles: {
          7: { halign: 'right' }
        }
      });

      doc.save(`FuelTrack_Finance_Report_${new Date().toISOString().split('T')[0]}.pdf`);

      // Log Audit Log
      await logAuditAction('Export PDF', `Exported advanced PDF financial report showing ${filteredRecords.length} records.`);
    } catch (err) {
      console.error("Error exporting PDF:", err);
      alert("Failed to export PDF: " + err);
    }
  };

  // --- PRINT TRIGGER ---
  const handlePrint = async () => {
    setIsPrinting(true);
    await logAuditAction('Print Report', `Triggered print engine for the currently selected report.`);
  };

  // Trigger real print once layout flips
  useEffect(() => {
    if (isPrinting) {
      const timer = setTimeout(() => {
        window.print();
        setIsPrinting(false);
      }, 700);
      return () => clearTimeout(timer);
    }
  }, [isPrinting]);

  // --- SINGLE RECEIPT DOWNLOAD ---
  const handleDownloadReceipt = (record: FuelRecord) => {
    if (!record.receiptUrl) {
      alert("No receipt attachment exists for this record.");
      return;
    }
    const a = document.createElement('a');
    a.href = record.receiptUrl;
    a.download = `${record.referenceNumber}_receipt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // --- MULTIPLE RECEIPTS ZIP DOWNLOAD ---
  const handleDownloadReceiptsZip = async (specificEventId?: string) => {
    const targetEventId = specificEventId || filterEvent;
    
    // Determine which records to zip
    let recordsToZip: FuelRecord[] = [];
    if (specificEventId) {
      recordsToZip = records.filter(r => r.eventId === specificEventId && r.receiptUrl);
    } else if (selectedRecordIds.length > 0) {
      recordsToZip = records.filter(r => selectedRecordIds.includes(r.id) && r.receiptUrl);
    } else {
      recordsToZip = filteredRecords.filter(r => r.receiptUrl);
    }

    if (recordsToZip.length === 0) {
      alert("No records with receipt attachments found for download.");
      return;
    }

    setReceiptZipLoading(true);
    setReceiptZipProgress('Initializing ZIP packager...');

    try {
      const zip = new JSZip();
      let completedCount = 0;

      for (const rec of recordsToZip) {
        const filename = `${rec.referenceNumber}_${rec.submittedBy.replace(/[^a-z0-9]/gi, '_')}`;
        
        setReceiptZipProgress(`Downloading and packaging receipt ${completedCount + 1} of ${recordsToZip.length}...`);

        if (rec.receiptUrl.startsWith('data:')) {
          // Parse base64
          try {
            const parts = rec.receiptUrl.split(',');
            const metadata = parts[0];
            const base64Data = parts[1];
            let ext = 'png';
            if (metadata.includes('pdf')) ext = 'pdf';
            else if (metadata.includes('jpeg') || metadata.includes('jpg')) ext = 'jpg';
            else if (metadata.includes('gif')) ext = 'gif';
            
            zip.file(`${filename}.${ext}`, base64Data, { base64: true });
          } catch (e) {
            console.error("Failed to parse base64 receipt:", e);
          }
        } else if (rec.receiptUrl.startsWith('http')) {
          // Fetch remote URL
          try {
            const response = await fetch(rec.receiptUrl);
            const blob = await response.blob();
            let ext = 'jpg';
            if (blob.type.includes('pdf')) ext = 'pdf';
            else if (blob.type.includes('png')) ext = 'png';
            else if (blob.type.includes('gif')) ext = 'gif';
            
            zip.file(`${filename}.${ext}`, blob);
          } catch (err) {
            console.error("CORS limit or network issue fetching receipt. Fallback to txt file link.", err);
            zip.file(`${filename}_receipt_link.txt`, `Direct Receipt URL: ${rec.receiptUrl}\n\nCould not fetch file contents locally inside zip due to security limits.`);
          }
        }
        completedCount++;
      }

      setReceiptZipProgress('Generating ZIP file archive...');
      const content = await zip.generateAsync({ type: 'blob' });
      
      const url = URL.createObjectURL(content);
      const a = document.createElement('a');
      a.href = url;
      
      const eventNameClean = targetEventId !== 'all' 
        ? (events.find(e => e.id === targetEventId)?.eventName || 'Selected_Event')
        : 'Filtered_Receipts';
      
      a.download = `FuelTrack_Receipts_${eventNameClean.replace(/[^a-z0-9]/gi, '_')}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      // Audit Log
      await logAuditAction('Download Receipts ZIP', `Downloaded receipts ZIP archive containing ${recordsToZip.length} receipt attachments.`);
      
      setReceiptZipProgress('Download complete!');
      setTimeout(() => {
        setReceiptZipLoading(false);
        setReceiptZipProgress('');
      }, 1500);

    } catch (err) {
      console.error("Error creating ZIP:", err);
      alert("ZIP export failed: " + err);
      setReceiptZipLoading(false);
      setReceiptZipProgress('');
    }
  };

  // Total sums
  const sumAmountFiltered = filteredRecords.reduce((sum, r) => sum + r.amountPaid, 0);

  // Print layout screen
  if (isPrinting) {
    return (
      <div className="bg-white text-black p-10 min-h-screen" id="print-area">
        <div className="border-b-4 border-slate-900 pb-5 mb-6 flex justify-between items-start">
          <div>
            <h1 className="text-3xl font-extrabold font-display uppercase tracking-tight text-slate-950">FuelTrack Event Logistics</h1>
            <p className="text-xs font-mono mt-1 text-slate-500">OFFICIAL FINANCE & FUEL REIMBURSEMENT REPORT</p>
          </div>
          <div className="text-right text-xs">
            <p className="font-bold">Date Generated: {new Date().toLocaleDateString('en-SG')}</p>
            <p>Generated By: {user.email}</p>
          </div>
        </div>

        <div className="bg-slate-50 p-4 border border-slate-200 mb-6 text-xs">
          <p className="font-bold uppercase tracking-wider mb-2">Filters Applied to Journal:</p>
          <div className="grid grid-cols-2 gap-2 text-slate-700">
            <p><strong>Corporate Event:</strong> {filterEvent === 'all' ? 'All Events' : events.find(e => e.id === filterEvent)?.eventName}</p>
            <p><strong>Vehicle Asset:</strong> {filterVehicle === 'all' ? 'All Vehicles' : vehicles.find(v => v.id === filterVehicle)?.vehicleName}</p>
            <p><strong>Staff Submitter:</strong> {filterSubmittedBy || 'All Staff'}</p>
            <p><strong>Period:</strong> {filterMonth !== 'all' ? `Month: ${filterMonth}` : ''} {filterYear !== 'all' ? `Year: ${filterYear}` : ''}</p>
          </div>
        </div>

        <h2 className="text-lg font-bold uppercase mb-3">Submissions Summary</h2>
        <table className="w-full text-xs text-left border-collapse border border-slate-300 mb-8">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-300 p-2 font-bold">Logistical Metric</th>
              <th className="border border-slate-300 p-2 font-bold text-right">Aggregate Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-slate-300 p-2">Total Fuel Submissions Recorded</td>
              <td className="border border-slate-300 p-2 text-right">{filteredRecords.length} submissions</td>
            </tr>
            <tr className="bg-slate-50">
              <td className="border border-slate-300 p-2 font-bold">Grand Total spending across selected filters</td>
              <td className="border border-slate-300 p-2 text-right font-bold text-slate-900">{formatRM(sumAmountFiltered)}</td>
            </tr>
          </tbody>
        </table>

        <h2 className="text-lg font-bold uppercase mb-3">Fuel Submissions Journal</h2>
        <table className="w-full text-[11px] text-left border-collapse border border-slate-300">
          <thead>
            <tr className="bg-slate-200">
              <th className="border border-slate-300 p-2">Ref Number</th>
              <th className="border border-slate-300 p-2">Date</th>
              <th className="border border-slate-300 p-2">Staff</th>
              <th className="border border-slate-300 p-2">Vehicle</th>
              <th className="border border-slate-300 p-2">Corporate Event</th>
              <th className="border border-slate-300 p-2 text-right">Amount (RM)</th>
            </tr>
          </thead>
          <tbody>
            {sortedFilteredRecords.map((rec, idx) => (
              <tr key={rec.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                <td className="border border-slate-300 p-2 font-mono">{rec.referenceNumber}</td>
                <td className="border border-slate-300 p-2">{getRecordDate(rec).toLocaleDateString('en-SG')}</td>
                <td className="border border-slate-300 p-2">{rec.submittedBy}</td>
                <td className="border border-slate-300 p-2">{rec.vehicleName}</td>
                <td className="border border-slate-300 p-2">{rec.eventName}</td>
                <td className="border border-slate-300 p-2 text-right font-semibold">{rec.amountPaid.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-16 text-center text-xs text-slate-400 border-t border-slate-200 pt-6">
          <p>Page 1 of 1 — Verified Administrative Ledger document generated by FuelTrack Event.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center space-y-4 sm:space-y-0">
        <div>
          <h2 className="text-2xl font-bold font-display text-slate-900 dark:text-white tracking-tight">Financial & Fuel Analytics</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Generate, print, and export sophisticated audit ledgers, fuel spending break-downs, and receipts.</p>
        </div>
        
        {/* Core Quick Buttons */}
        <div className="flex flex-wrap gap-2">
          <button
            id="btn-export-excel"
            onClick={handleExportExcel}
            className="bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-semibold py-2 px-3.5 rounded-xl text-xs flex items-center space-x-1.5 shadow-sm cursor-pointer transition-all"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
            <span>Export Excel</span>
          </button>

          <button
            id="btn-export-pdf"
            onClick={handleExportPDF}
            className="bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-semibold py-2 px-3.5 rounded-xl text-xs flex items-center space-x-1.5 shadow-sm cursor-pointer transition-all"
          >
            <FileText className="w-4 h-4 text-red-500" />
            <span>Export PDF</span>
          </button>

          <button
            id="btn-print-report"
            onClick={handlePrint}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-4 rounded-xl text-xs flex items-center space-x-1.5 shadow-md shadow-blue-500/10 cursor-pointer transition-all"
          >
            <Printer className="w-4 h-4" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {/* FILTER CONTROL CARD */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex items-center space-x-2 text-slate-700 dark:text-slate-300 pb-1 border-b border-slate-100 dark:border-slate-800">
          <Filter className="w-4.5 h-4.5 text-blue-500" />
          <span className="font-bold text-xs uppercase tracking-wider font-mono">Advanced Ledgers Filtering Panel</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          
          {/* Filter: Event */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono mb-1.5">Corporate Event</label>
            <select
              value={filterEvent}
              onChange={(e) => setFilterEvent(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-850 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="all">All Events</option>
              {events.map(ev => (
                <option key={ev.id} value={ev.id}>{ev.eventName}</option>
              ))}
            </select>
          </div>

          {/* Filter: Vehicle */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono mb-1.5">Vehicle Fleet Asset</label>
            <select
              value={filterVehicle}
              onChange={(e) => setFilterVehicle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-850 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="all">All Vehicles</option>
              {vehicles.map(v => (
                <option key={v.id} value={v.id}>{v.vehicleName} ({v.plateNumber})</option>
              ))}
            </select>
          </div>

          {/* Filter: Submitted By */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono mb-1.5">Submitted By (Staff)</label>
            <div className="relative">
              <input
                type="text"
                placeholder="Search staff name or phone..."
                value={filterSubmittedBy}
                onChange={(e) => setFilterSubmittedBy(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-850 pl-8 pr-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
            </div>
          </div>

          {/* Filter: Date Range Start */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono mb-1.5">Start Date</label>
            <input
              type="date"
              value={filterStartDate}
              onChange={(e) => setFilterStartDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-850 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          {/* Filter: Date Range End */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono mb-1.5">End Date</label>
            <input
              type="date"
              value={filterEndDate}
              onChange={(e) => setFilterEndDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-850 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          {/* Filter: Month */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono mb-1.5">Calendar Month</label>
            <select
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-850 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="all">All Months</option>
              <option value="1">January</option>
              <option value="2">February</option>
              <option value="3">March</option>
              <option value="4">April</option>
              <option value="5">May</option>
              <option value="6">June</option>
              <option value="7">July</option>
              <option value="8">August</option>
              <option value="9">September</option>
              <option value="10">October</option>
              <option value="11">November</option>
              <option value="12">December</option>
            </select>
          </div>

          {/* Filter: Year */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono mb-1.5">Calendar Year</label>
            <select
              value={filterYear}
              onChange={(e) => setFilterYear(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-850 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="all">All Years</option>
              {availableYears.map(yr => (
                <option key={yr} value={yr}>{yr}</option>
              ))}
              {availableYears.length === 0 && <option value="2026">2026</option>}
            </select>
          </div>

        </div>

        {/* Filters helper / quick controls */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pt-2 border-t border-slate-150 dark:border-slate-800 gap-3">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Selected filters yield <strong className="text-slate-700 dark:text-white font-semibold font-mono">{filteredRecords.length} records</strong> totalling <strong className="text-blue-600 dark:text-blue-400 font-semibold font-mono">{formatRM(sumAmountFiltered)}</strong>.
          </p>
          <button
            onClick={() => {
              setFilterEvent('all');
              setFilterVehicle('all');
              setFilterSubmittedBy('');
              setFilterStartDate('');
              setFilterEndDate('');
              setFilterMonth('all');
              setFilterYear('all');
            }}
            className="text-[10px] text-blue-600 dark:text-blue-400 font-bold uppercase tracking-wider hover:underline"
          >
            Clear All Active Filters
          </button>
        </div>
      </div>

      {/* ZIP RECEIPT DOWNLOAD EXTRA ACCORDION / UTILITY */}
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-slate-900/30 dark:to-blue-950/20 border border-blue-100 dark:border-blue-900/50 rounded-xl p-4.5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="space-y-1">
          <h4 className="text-xs font-bold font-display uppercase tracking-wider text-slate-800 dark:text-slate-200">Receipts Packager & Exporter</h4>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-xl">
            Select a Corporate Event below to bundle all its uploaded receipt images and PDF documents instantly into a self-contained ZIP archive.
          </p>
        </div>
        
        <div className="flex items-center gap-2 w-full md:w-auto">
          <select
            id="zip-event-select"
            value={filterEvent === 'all' ? (events[0]?.id || '') : filterEvent}
            onChange={(e) => setFilterEvent(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-850 px-3 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none max-w-xs"
          >
            {events.map(ev => (
              <option key={ev.id} value={ev.id}>{ev.eventName}</option>
            ))}
          </select>
          
          <button
            onClick={() => handleDownloadReceiptsZip()}
            disabled={receiptZipLoading}
            className="bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white font-semibold py-1.5 px-4 rounded-xl text-xs flex items-center space-x-1.5 shadow-sm shrink-0 cursor-pointer transition-all"
          >
            {receiptZipLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Processing...</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>Download Receipts ZIP</span>
              </>
            )}
          </button>
        </div>
      </div>

      {receiptZipProgress && (
        <div className="p-3 bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs rounded-xl flex items-center space-x-2.5 animate-pulse font-mono">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>{receiptZipProgress}</span>
        </div>
      )}

      {/* REPORT TYPE NAVIGATION TABS */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 overflow-x-auto gap-2">
        <button
          onClick={() => setSelectedReportType('event')}
          className={`pb-3 text-xs font-semibold uppercase tracking-wider transition-all border-b-2 px-3 whitespace-nowrap cursor-pointer ${
            selectedReportType === 'event'
              ? 'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400 font-bold'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          Event Fuel Report
        </button>
        <button
          onClick={() => setSelectedReportType('vehicle')}
          className={`pb-3 text-xs font-semibold uppercase tracking-wider transition-all border-b-2 px-3 whitespace-nowrap cursor-pointer ${
            selectedReportType === 'vehicle'
              ? 'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400 font-bold'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          Vehicle Fuel Report
        </button>
        <button
          onClick={() => setSelectedReportType('staff')}
          className={`pb-3 text-xs font-semibold uppercase tracking-wider transition-all border-b-2 px-3 whitespace-nowrap cursor-pointer ${
            selectedReportType === 'staff'
              ? 'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400 font-bold'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          Staff Submission Report
        </button>
        <button
          onClick={() => setSelectedReportType('monthly')}
          className={`pb-3 text-xs font-semibold uppercase tracking-wider transition-all border-b-2 px-3 whitespace-nowrap cursor-pointer ${
            selectedReportType === 'monthly'
              ? 'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400 font-bold'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          Monthly Fuel Report
        </button>
      </div>

      {/* REPORT VIEWS DYNAMIC RENDER */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 space-y-4">
          <Loader2 className="w-10 h-10 animate-spin text-blue-600" />
          <p className="text-xs text-slate-400">Assembling financial models...</p>
        </div>
      ) : (
        <>
          {/* 1. EVENT REPORT TAB */}
          {selectedReportType === 'event' && (
            <div className="space-y-6">
              
              {eventReportsList.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center text-xs text-slate-400">
                  No active events mapping to current filter configuration.
                </div>
              ) : (
                eventReportsList.map(evRep => (
                  <div key={evRep.id} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
                    {/* Header Summary Cards style */}
                    <div className="p-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850/40 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                      <div>
                        <span className="text-[9px] font-bold tracking-wider font-mono uppercase bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 px-2 py-0.5 rounded-md">Corporate Event</span>
                        <h3 className="text-base font-bold text-slate-800 dark:text-white mt-1.5 font-display">{evRep.eventName}</h3>
                        <p className="text-[10px] text-slate-400 mt-1">Period: <strong className="font-semibold text-slate-600 dark:text-slate-300">{evRep.startDate}</strong> to <strong className="font-semibold text-slate-600 dark:text-slate-300">{evRep.endDate}</strong></p>
                      </div>

                      <div className="flex space-x-6 shrink-0">
                        <div className="text-right">
                          <span className="block text-[10px] text-slate-400 font-mono uppercase font-bold tracking-wider">Total fuel cost</span>
                          <span className="text-base font-extrabold text-slate-800 dark:text-white font-display">{formatRM(evRep.totalCost)}</span>
                        </div>
                        <div className="text-right border-l border-slate-200 dark:border-slate-800 pl-6">
                          <span className="block text-[10px] text-slate-400 font-mono uppercase font-bold tracking-wider">Total Records</span>
                          <span className="text-base font-extrabold text-slate-800 dark:text-white font-display">{evRep.recordsCount} submissions</span>
                        </div>
                      </div>
                    </div>

                    {/* Fuel Submissions Journal detailed table for the event */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50/30 dark:bg-slate-850/10 border-b border-slate-150 dark:border-slate-800 text-[9px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono">
                            <th className="py-2.5 px-4">Ref No</th>
                            <th className="py-2.5 px-4">Date</th>
                            <th className="py-2.5 px-4">Vehicle</th>
                            <th className="py-2.5 px-4">Submitted By</th>
                            <th className="py-2.5 px-4">Fuel Type</th>
                            <th className="py-2.5 px-4 text-right">Amount</th>
                            <th className="py-2.5 px-4 text-right">Receipt Attachment</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
                          {evRep.records.map(rec => (
                            <tr key={rec.id} className="hover:bg-slate-50/30 dark:hover:bg-slate-850/10 transition-all">
                              <td className="py-2.5 px-4 font-mono text-[10px] font-semibold">{rec.referenceNumber}</td>
                              <td className="py-2.5 px-4 text-slate-500">{getRecordDate(rec).toLocaleDateString('en-SG')}</td>
                              <td className="py-2.5 px-4 font-medium">{rec.vehicleName}</td>
                              <td className="py-2.5 px-4">{rec.submittedBy}</td>
                              <td className="py-2.5 px-4"><span className="bg-slate-100 dark:bg-slate-800 py-0.5 px-1.5 rounded-md font-bold text-[9px] font-mono text-slate-600 dark:text-slate-400">{rec.fuelType || 'RON95'}</span></td>
                              <td className="py-2.5 px-4 text-right font-semibold font-mono text-slate-800 dark:text-slate-200">{formatRM(rec.amountPaid)}</td>
                              <td className="py-2.5 px-4 text-right">
                                <div className="flex justify-end items-center space-x-1">
                                  <button
                                    onClick={() => {
                                      setPreviewReceiptUrl(rec.receiptUrl);
                                      setPreviewRefNumber(rec.referenceNumber);
                                    }}
                                    className="p-1 text-slate-400 hover:text-blue-500 rounded-md transition-all cursor-pointer"
                                    title="View Receipt"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleDownloadReceipt(rec)}
                                    className="p-1 text-slate-400 hover:text-emerald-500 rounded-md transition-all cursor-pointer"
                                    title="Download Receipt"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 2. VEHICLE REPORT TAB */}
          {selectedReportType === 'vehicle' && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-slate-150 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850/30">
                <h3 className="text-xs font-bold font-display uppercase tracking-wider text-slate-500 dark:text-slate-400">Vehicle Spending Journals</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/30 dark:bg-slate-850/10 border-b border-slate-150 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono">
                      <th className="py-3 px-5">Vehicle Name</th>
                      <th className="py-3 px-5">Plate Number</th>
                      <th className="py-3 px-5 text-right">Total Submissions (Count)</th>
                      <th className="py-3 px-5 text-right">Total Fuel Cost</th>
                      <th className="py-3 px-5 text-right">Receipt Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
                    {vehicleReportsList.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400">No vehicles matching active filter criteria.</td>
                      </tr>
                    ) : (
                      vehicleReportsList.map(vhRep => (
                        <tr key={vhRep.id} className="hover:bg-slate-50/20 dark:hover:bg-slate-850/10">
                          <td className="py-3 px-5 font-semibold text-slate-700 dark:text-slate-200 flex items-center space-x-2.5">
                            <Car className="w-4 h-4 text-blue-500" />
                            <span>{vhRep.vehicleName}</span>
                          </td>
                          <td className="py-3 px-5 font-mono text-slate-500 font-semibold">{vhRep.plateNumber}</td>
                          <td className="py-3 px-5 text-right text-slate-500">{vhRep.recordsCount} submissions</td>
                          <td className="py-3 px-5 text-right font-bold text-slate-900 dark:text-white font-mono">{formatRM(vhRep.totalCost)}</td>
                          <td className="py-3 px-5 text-right">
                            <button
                              onClick={() => {
                                // package all receipts of this vehicle as ZIP
                                const matchingIds = vhRep.records.map(r => r.id);
                                setSelectedRecordIds(matchingIds);
                                handleDownloadReceiptsZip();
                              }}
                              className="text-xs text-blue-500 dark:text-blue-400 hover:underline font-semibold"
                            >
                              Download {vhRep.records.filter(r => r.receiptUrl).length} Receipts (.ZIP)
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. STAFF SUBMISSION REPORT TAB */}
          {selectedReportType === 'staff' && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-slate-150 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850/30">
                <h3 className="text-xs font-bold font-display uppercase tracking-wider text-slate-500 dark:text-slate-400">Staff Submission Accounts</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/30 dark:bg-slate-850/10 border-b border-slate-150 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono">
                      <th className="py-3 px-5">Submitted By</th>
                      <th className="py-3 px-5">Contact Details</th>
                      <th className="py-3 px-5 text-right">Total Submissions (Count)</th>
                      <th className="py-3 px-5 text-right">Total Fuel Cost Amount</th>
                      <th className="py-3 px-5 text-right">Receipt Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
                    {staffReportsList.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400">No staff submissions found within filter parameters.</td>
                      </tr>
                    ) : (
                      staffReportsList.map((stRep, index) => (
                        <tr key={index} className="hover:bg-slate-50/20 dark:hover:bg-slate-850/10">
                          <td className="py-3 px-5 font-semibold text-slate-700 dark:text-slate-200 flex items-center space-x-2.5">
                            <User className="w-4 h-4 text-emerald-500" />
                            <span>{stRep.submittedBy}</span>
                          </td>
                          <td className="py-3 px-5 font-mono text-slate-500">{stRep.phoneNumber || 'N/A'}</td>
                          <td className="py-3 px-5 text-right text-slate-500">{stRep.totalClaims} submissions</td>
                          <td className="py-3 px-5 text-right font-bold text-slate-900 dark:text-white font-mono">{formatRM(stRep.totalAmount)}</td>
                          <td className="py-3 px-5 text-right">
                            <button
                              onClick={() => {
                                const matchingIds = stRep.records.map(r => r.id);
                                setSelectedRecordIds(matchingIds);
                                handleDownloadReceiptsZip();
                              }}
                              className="text-xs text-blue-500 dark:text-blue-400 hover:underline font-semibold"
                            >
                              Zip {stRep.records.filter(r => r.receiptUrl).length} Receipts (.ZIP)
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. MONTHLY FUEL REPORT TAB */}
          {selectedReportType === 'monthly' && (
            <div className="space-y-6">
              
              {/* Grand Total display card */}
              <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div className="flex items-center space-x-4">
                  <div className="bg-blue-100 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 p-3.5 rounded-xl">
                    <DollarSign className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono">Monthly Fuel Cost Aggregate</h4>
                    <p className="text-3xl font-black font-display text-slate-900 dark:text-white mt-1 leading-none">{formatRM(totalMonthlyCost)}</p>
                    <p className="text-[10px] text-slate-400 mt-2 font-mono uppercase tracking-wider font-semibold">Active filtered ledger subset</p>
                  </div>
                </div>

                {/* Secondary counts */}
                <div className="grid grid-cols-2 gap-4 border-t md:border-t-0 md:border-l border-slate-100 dark:border-slate-850 pt-4 md:pt-0 md:pl-8 w-full md:w-auto">
                  <div>
                    <span className="block text-[9px] font-bold font-mono text-slate-400 uppercase tracking-wider">Submissions Checked</span>
                    <span className="text-lg font-bold font-display text-slate-800 dark:text-slate-100">{filteredRecords.length} submissions</span>
                  </div>
                  <div>
                    <span className="block text-[9px] font-bold font-mono text-slate-400 uppercase tracking-wider">Average Spending</span>
                    <span className="text-lg font-bold font-display text-emerald-600">
                      {filteredRecords.length > 0 ? formatRM(totalMonthlyCost / filteredRecords.length) : 'RM 0.00'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Graphical charts grid */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* 1. Daily Spending Trend (LineChart) */}
                <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm lg:col-span-2 flex flex-col justify-between">
                  <div className="mb-4">
                    <h3 className="text-xs font-bold font-display uppercase tracking-wider text-slate-500 dark:text-slate-400">Daily spending trend (RM)</h3>
                    <p className="text-[10px] text-slate-400 mt-1">Tracks chronological spending distributions of filtered records</p>
                  </div>
                  <div className="h-60 w-full">
                    {filteredRecords.length === 0 ? (
                      <div className="w-full h-full flex items-center justify-center text-xs text-slate-400 font-mono">No data points.</div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={dailyTrendData}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                          <XAxis dataKey="date" stroke="#94A3B8" fontSize={9} fontStyle="bold" />
                          <YAxis stroke="#94A3B8" fontSize={9} />
                          <Tooltip formatter={(value) => [`RM ${parseFloat(value as any).toFixed(2)}`, 'Spending']} />
                          <Line type="monotone" dataKey="amount" stroke="#2563EB" strokeWidth={2.5} activeDot={{ r: 8 }} dot={{ r: 4 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                {/* 2. Event Breakdown spending */}
                <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
                  <div className="mb-4">
                    <h3 className="text-xs font-bold font-display uppercase tracking-wider text-slate-500 dark:text-slate-400">Event distribution</h3>
                    <p className="text-[10px] text-slate-400 mt-1">Expense ratio breakdown mapped per event</p>
                  </div>
                  <div className="h-44 relative flex items-center justify-center">
                    {eventBreakdownData.length === 0 ? (
                      <div className="text-xs text-slate-400 font-mono">No data.</div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={eventBreakdownData}
                            cx="50%"
                            cy="50%"
                            innerRadius={45}
                            outerRadius={65}
                            paddingAngle={3}
                            dataKey="value"
                          >
                            {eventBreakdownData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip formatter={(value) => [`RM ${value}`, 'Total Cost']} />
                        </PieChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                  <div className="mt-4 space-y-1.5 max-h-24 overflow-y-auto pr-1">
                    {eventBreakdownData.map((eb, index) => (
                      <div key={index} className="flex justify-between items-center text-[10px]">
                        <div className="flex items-center space-x-1.5 truncate max-w-[150px]">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: COLORS[index % COLORS.length] }}></span>
                          <span className="truncate text-slate-600 dark:text-slate-300 font-semibold">{eb.name}</span>
                        </div>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-100">{formatRM(eb.value)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 3. Vehicle Breakdown spending */}
                <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
                  <div className="mb-4">
                    <h3 className="text-xs font-bold font-display uppercase tracking-wider text-slate-500 dark:text-slate-400">Vehicle cost ratio</h3>
                    <p className="text-[10px] text-slate-400 mt-1">Distribution allocation of total fleet fuel budgets</p>
                  </div>
                  <div className="h-44 relative flex items-center justify-center">
                    {vehicleBreakdownData.length === 0 ? (
                      <div className="text-xs text-slate-400 font-mono">No data.</div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={vehicleBreakdownData}
                            cx="50%"
                            cy="50%"
                            innerRadius={45}
                            outerRadius={65}
                            paddingAngle={3}
                            dataKey="value"
                          >
                            {vehicleBreakdownData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip formatter={(value) => [`RM ${value}`, 'Spending']} />
                        </PieChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                  <div className="mt-4 space-y-1.5 max-h-24 overflow-y-auto pr-1">
                    {vehicleBreakdownData.map((vb, index) => (
                      <div key={index} className="flex justify-between items-center text-[10px]">
                        <div className="flex items-center space-x-1.5 truncate max-w-[150px]">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: COLORS[index % COLORS.length] }}></span>
                          <span className="truncate text-slate-600 dark:text-slate-300 font-semibold">{vb.name}</span>
                        </div>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-100">{formatRM(vb.value)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 4. Dynamic Bar comparison */}
                <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm lg:col-span-2 flex flex-col justify-between">
                  <div className="mb-4">
                    <h3 className="text-xs font-bold font-display uppercase tracking-wider text-slate-500 dark:text-slate-400">Event Spending comparison (RM)</h3>
                    <p className="text-[10px] text-slate-400 mt-1">Cross comparison of top 5 events based on fuel logistics expense</p>
                  </div>
                  <div className="h-60 w-full">
                    {eventBreakdownData.length === 0 ? (
                      <div className="w-full h-full flex items-center justify-center text-xs text-slate-400 font-mono">No events records.</div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={eventBreakdownData.slice(0, 5)}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                          <XAxis dataKey="name" stroke="#94A3B8" fontSize={9} fontStyle="bold" />
                          <YAxis stroke="#94A3B8" fontSize={9} />
                          <Tooltip formatter={(value) => [`RM ${value}`, 'Total RM']} />
                          <Bar dataKey="value" fill="#4F46E5" radius={[6, 6, 0, 0]}>
                            {eventBreakdownData.slice(0, 5).map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

              </div>
            </div>
          )}
        </>
      )}

      {/* SINGLE RECEIPT PREVIEW MODAL */}
      {previewReceiptUrl && (
        <ReceiptViewerModal
          receiptUrl={previewReceiptUrl}
          referenceNumber={previewRefNumber || "Receipt Attachment"}
          onClose={() => setPreviewReceiptUrl(null)}
        />
      )}

    </div>
  );
}
