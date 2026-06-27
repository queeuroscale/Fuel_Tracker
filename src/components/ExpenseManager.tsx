import React, { useState, useEffect } from 'react';
import { collection, getDocs, doc, setDoc, updateDoc, addDoc, Timestamp, writeBatch } from 'firebase/firestore';
import ReceiptViewerModal from './ReceiptViewerModal';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Event, Expense, ExpenseApproval, ExpenseCategory } from '../types';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  PieChart, Pie, Cell, Legend, LineChart, Line 
} from 'recharts';
import { 
  FileSpreadsheet, FileText, Calendar, Clipboard, DollarSign, Filter, Search, 
  ChevronDown, CheckCircle2, AlertCircle, User, Users, Percent, HelpCircle, 
  TrendingUp, RefreshCw, Loader2, X, Check, XCircle, ArrowRight, Eye, Upload, 
  Lock, Landmark, Briefcase, Car, MapPin, Receipt, Phone, AlignLeft, Edit3, Save
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

interface ExpenseManagerProps {
  user: {
    email: string;
    role: 'admin' | 'manager';
  };
}

const EXPENSE_CATEGORIES = [
  { id: 'cat-fuel', name: 'Fuel', description: 'Petrol, Diesel, and other fuel costs' },
  { id: 'cat-toll', name: 'Toll', description: 'Highway toll charges and SmartTAG top-ups' },
  { id: 'cat-parking', name: 'Parking', description: 'Venue parking fees and valet charges' },
  { id: 'cat-accommodation', name: 'Accommodation', description: 'Hotel stays and crew lodging expenses' },
  { id: 'cat-advance', name: 'Cash Advance', description: 'Funds provided to runners/crew before operations' },
  { id: 'cat-misc', name: 'Miscellaneous', description: 'Other ad-hoc event related expenses' }
];

const MOCK_EXPENSES = [
  {
    referenceNumber: "EXP-20261001",
    submissionDate: new Date(Date.now() - 3600000 * 24 * 5), // 5 days ago
    eventId: "demo-kl-tech",
    eventName: "Kuala Lumpur Tech Summit 2026",
    expenseType: "Accommodation",
    submittedBy: "Alex Wong",
    phoneNumber: "+60173334455",
    amount: 1250.00,
    receiptUrl: "https://images.unsplash.com/photo-1566073771259-6a8506099945?q=80&w=600&auto=format&fit=crop",
    remarks: "Hotel bookings for 5 sound crew members at KLCC Traders Hotel.",
    status: "approved",
    approvedBy: "demo.admin@fueltrack.com",
    approvalDate: new Date(Date.now() - 3600000 * 24 * 4)
  },
  {
    referenceNumber: "EXP-20261002",
    submissionDate: new Date(Date.now() - 3600000 * 24 * 3), // 3 days ago
    eventId: "demo-kl-tech",
    eventName: "Kuala Lumpur Tech Summit 2026",
    expenseType: "Toll",
    submittedBy: "Ahmad Ridzuan",
    phoneNumber: "+60123456789",
    amount: 45.00,
    receiptUrl: "https://images.unsplash.com/photo-1554415707-6e8cfc93fe23?q=80&w=600&auto=format&fit=crop",
    remarks: "SmartTAG toll reload for stage equipment transport truck.",
    status: "approved",
    approvedBy: "demo.admin@fueltrack.com",
    approvalDate: new Date(Date.now() - 3600000 * 24 * 2)
  },
  {
    referenceNumber: "EXP-20261003",
    submissionDate: new Date(Date.now() - 3600000 * 24 * 2), // 2 days ago
    eventId: "demo-food-fest",
    eventName: "Penang Food & Culture Festival",
    expenseType: "Parking",
    submittedBy: "Devi Naidu",
    phoneNumber: "+60198887766",
    amount: 25.00,
    receiptUrl: "https://images.unsplash.com/photo-1506521788701-1e13a4e83000?q=80&w=600&auto=format&fit=crop",
    remarks: "VIP parking tickets at Georgetown event center.",
    status: "submitted",
  },
  {
    referenceNumber: "EXP-20261004",
    submissionDate: new Date(Date.now() - 3600000 * 24 * 1), // 1 day ago
    eventId: "demo-kl-tech",
    eventName: "Kuala Lumpur Tech Summit 2026",
    expenseType: "Cash Advance",
    submittedBy: "Muhammad Firdaus",
    phoneNumber: "+60134449900",
    amount: 500.00,
    receiptUrl: "https://images.unsplash.com/photo-1559526324-4b87b5e36e44?q=80&w=600&auto=format&fit=crop",
    remarks: "Emergency runner advance for replacing blown active DI boxes.",
    status: "pending",
  },
  {
    referenceNumber: "EXP-20261005",
    submissionDate: new Date(Date.now() - 3600000 * 12), // 12 hours ago
    eventId: "demo-food-fest",
    eventName: "Penang Food & Culture Festival",
    expenseType: "Miscellaneous",
    submittedBy: "Ahmad Ridzuan",
    phoneNumber: "+60123456789",
    amount: 180.00,
    receiptUrl: "https://images.unsplash.com/photo-1530026405186-ed1ea0ac7a63?q=80&w=600&auto=format&fit=crop",
    remarks: "Bought heavy duty gaffer tape, cable ties, and power extension strips.",
    status: "submitted",
  },
  {
    referenceNumber: "EXP-20261006",
    submissionDate: new Date(Date.now() - 3600000 * 6), // 6 hours ago
    eventId: "demo-borneo-jazz",
    eventName: "Borneo Jazz Festival 2026",
    expenseType: "Fuel",
    submittedBy: "Alex Wong",
    phoneNumber: "+60173334455",
    amount: 155.50,
    receiptUrl: "https://images.unsplash.com/photo-1554415707-6e8cfc93fe23?q=80&w=600&auto=format&fit=crop",
    remarks: "Generator fuel fill up at Sarawak festival grounds.",
    status: "approved",
    approvedBy: "demo.manager@fueltrack.com",
    approvalDate: new Date(Date.now() - 3600000 * 4)
  }
];

export default function ExpenseManager({ user }: ExpenseManagerProps) {
  // Navigation
  const [activeSubTab, setActiveSubTab] = useState<'dashboard' | 'approvals' | 'profitability' | 'reports'>('dashboard');

  // Firebase state
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [globalFilterEventId, setGlobalFilterEventId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Approval Modal/Actions state
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [isApprovalModalOpen, setIsApprovalModalOpen] = useState(false);
  const [approvalAction, setApprovalAction] = useState<'approved' | 'rejected'>('approved');
  const [approvalRemarks, setApprovalRemarks] = useState('');
  const [submittingApproval, setSubmittingApproval] = useState(false);

  // Budget Edit state
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [editBudgetValue, setEditBudgetValue] = useState<string>('');
  const [savingBudget, setSavingBudget] = useState(false);

  // Reports state
  const [selectedReportType, setSelectedReportType] = useState<'summary' | 'category' | 'event' | 'staff'>('summary');

  // Image Viewer Modal state
  const [zoomReceiptUrl, setZoomReceiptUrl] = useState<string | null>(null);

  const loadData = async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);

    try {
      // 1. Fetch expenses
      const expCol = collection(db, 'expenses');
      const expSnap = await getDocs(expCol);
      let expensesList = expSnap.docs.map(docSnap => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          ...data,
          submissionDate: data.submissionDate?.toDate() || new Date()
        } as Expense;
      });

      // Seed if empty
      if (expensesList.length === 0) {
        console.log("Seeding initial mock expenses...");
        const batch = writeBatch(db);
        MOCK_EXPENSES.forEach((mock) => {
          const docRef = doc(collection(db, 'expenses'));
          batch.set(docRef, {
            ...mock,
            id: docRef.id,
            submissionDate: Timestamp.fromDate(mock.submissionDate),
            approvalDate: mock.approvalDate ? Timestamp.fromDate(mock.approvalDate) : null
          });
        });
        await batch.commit();

        // Re-fetch
        const freshSnap = await getDocs(expCol);
        expensesList = freshSnap.docs.map(docSnap => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            ...data,
            submissionDate: data.submissionDate?.toDate() || new Date()
          } as Expense;
        });
      }

      // 2. Fetch categories & seed if empty
      const catCol = collection(db, 'expenseCategories');
      const catSnap = await getDocs(catCol);
      if (catSnap.empty) {
        const batch = writeBatch(db);
        EXPENSE_CATEGORIES.forEach((cat) => {
          const docRef = doc(db, 'expenseCategories', cat.id);
          batch.set(docRef, cat);
        });
        await batch.commit();
      }

      // 3. Fetch events
      const eventsCol = collection(db, 'events');
      const eventsSnap = await getDocs(eventsCol);
      const eventsList = eventsSnap.docs.map(d => ({
        id: d.id,
        ...d.data()
      } as Event));

      // Sort expenses by date descending
      expensesList.sort((a, b) => b.submissionDate.getTime() - a.submissionDate.getTime());

      setExpenses(expensesList);
      setEvents(eventsList);
    } catch (err) {
      console.error("Failed to load expenses data:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Format RM Currency
  const formatRM = (val: number) => {
    return new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR' }).format(val);
  };

  // Safe helper to grab event budget (fallbacks gracefully to RM 10,000 if not specified or 0)
  const getEventBudget = (evt: Event) => {
    const b = (evt as any).budget;
    return (b !== undefined && b !== null && b > 0) ? b : 10000;
  };

  // --- SUBMISSIONS FILTERED ---
  const filteredExpenses = expenses.filter(exp => {
    const matchesEvent = globalFilterEventId === 'all' || exp.eventId === globalFilterEventId;
    const matchesStatus = statusFilter === 'all' || exp.status === statusFilter;
    const matchesCategory = categoryFilter === 'all' || exp.expenseType === categoryFilter;
    const matchesSearch = searchQuery === '' || 
      exp.submittedBy.toLowerCase().includes(searchQuery.toLowerCase()) ||
      exp.referenceNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (exp.remarks && exp.remarks.toLowerCase().includes(searchQuery.toLowerCase()));

    return matchesEvent && matchesStatus && matchesCategory && matchesSearch;
  });

  // --- CHART 1 & GRID CALCULATIONS: CATEGORY AGGREGATIONS ---
  const expenseByCategory = {
    'Fuel': 0,
    'Toll': 0,
    'Parking': 0,
    'Accommodation': 0,
    'Cash Advance': 0,
    'Miscellaneous': 0
  };

  let totalApprovedAmount = 0;
  let totalPendingAmount = 0;

  expenses.forEach(exp => {
    // Only filter if general event is specified
    if (globalFilterEventId !== 'all' && exp.eventId !== globalFilterEventId) return;

    if (exp.status === 'approved') {
      expenseByCategory[exp.expenseType] += exp.amount;
      totalApprovedAmount += exp.amount;
    } else if (exp.status === 'submitted' || exp.status === 'pending') {
      totalPendingAmount += exp.amount;
    }
  });

  const categoryPieData = Object.keys(expenseByCategory).map(key => ({
    name: key,
    value: parseFloat(expenseByCategory[key as keyof typeof expenseByCategory].toFixed(2))
  })).filter(item => item.value > 0);

  // Colors for Category Pie Chart
  const CATEGORY_COLORS: { [key: string]: string } = {
    'Fuel': '#3B82F6',         // blue
    'Toll': '#0D9488',         // teal
    'Parking': '#F59E0B',      // amber
    'Accommodation': '#8B5CF6',// violet
    'Cash Advance': '#10B981',  // emerald
    'Miscellaneous': '#F43F5E' // rose
  };

  // --- CHART 2: COST BY EVENT ---
  const costByEventMap: { [key: string]: number } = {};
  expenses.forEach(exp => {
    if (exp.status === 'approved') {
      costByEventMap[exp.eventName] = (costByEventMap[exp.eventName] || 0) + exp.amount;
    }
  });
  const costByEventChartData = Object.keys(costByEventMap).map(key => ({
    name: key.length > 20 ? key.substring(0, 18) + '...' : key,
    amount: parseFloat(costByEventMap[key].toFixed(2))
  })).sort((a, b) => b.amount - a.amount).slice(0, 5); // top 5

  // --- CHART 3: MONTHLY SPENDING TREND ---
  const monthlyMap: { [key: string]: number } = {};
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  
  // Last 6 months slots
  const today = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const label = `${monthNames[d.getMonth()]} ${d.getFullYear() % 100}`;
    monthlyMap[label] = 0;
  }

  expenses.forEach(exp => {
    if (exp.status === 'approved') {
      const d = exp.submissionDate;
      const label = `${monthNames[d.getMonth()]} ${d.getFullYear() % 100}`;
      if (monthlyMap[label] !== undefined) {
        monthlyMap[label] += exp.amount;
      }
    }
  });

  const monthlyTrendData = Object.keys(monthlyMap).map(key => ({
    name: key,
    amount: parseFloat(monthlyMap[key].toFixed(2))
  }));


  // --- APPROVAL HANDLER ---
  const openApprovalModal = (exp: Expense, action: 'approved' | 'rejected') => {
    setSelectedExpense(exp);
    setApprovalAction(action);
    setApprovalRemarks('');
    setIsApprovalModalOpen(true);
  };

  const handleProcessApproval = async () => {
    if (!selectedExpense) return;
    setSubmittingApproval(true);

    try {
      const expenseRef = doc(db, 'expenses', selectedExpense.id);
      
      // Update Expense record
      await updateDoc(expenseRef, {
        status: approvalAction,
        approvedBy: user.email,
        approvalDate: Timestamp.now(),
        rejectionReason: approvalAction === 'rejected' ? approvalRemarks.trim() : ''
      });

      // Write transaction logging to expenseApprovals collection
      const approvalDocRef = doc(collection(db, 'expenseApprovals'));
      await setDoc(approvalDocRef, {
        id: approvalDocRef.id,
        expenseId: selectedExpense.id,
        action: approvalAction,
        approverEmail: user.email,
        timestamp: Timestamp.now(),
        remarks: approvalRemarks.trim() || `Expense ${approvalAction} successfully.`
      } as ExpenseApproval);

      // Write to global audit logs
      await addDoc(collection(db, 'auditLogs'), {
        action: approvalAction === 'approved' ? 'Expense Verified' : 'Expense Rejected',
        timestamp: Timestamp.now(),
        userId: user.email,
        details: `Expense submission ${selectedExpense.referenceNumber} (${formatRM(selectedExpense.amount)}) submitted by ${selectedExpense.submittedBy} was ${approvalAction === 'approved' ? 'verified' : 'rejected'} by ${user.email}. Remarks: "${approvalRemarks.trim()}"`
      });

      // Refresh data
      await loadData(true);
      setIsApprovalModalOpen(false);
      setSelectedExpense(null);
    } catch (err) {
      console.error("Failed to process expense authorization:", err);
      alert("Database error: Could not record authorization state.");
    } finally {
      setSubmittingApproval(false);
    }
  };

  // --- BUDGET EDITS HANDLER ---
  const handleEditBudgetClick = (evt: Event) => {
    setEditingEventId(evt.id);
    setEditBudgetValue(getEventBudget(evt).toString());
  };

  const handleSaveBudget = async (evtId: string) => {
    const parsedBudget = parseFloat(editBudgetValue);
    if (isNaN(parsedBudget) || parsedBudget <= 0) {
      alert("Please enter a valid numeric budget amount.");
      return;
    }

    setSavingBudget(true);
    try {
      const eventRef = doc(db, 'events', evtId);
      await updateDoc(eventRef, {
        budget: parsedBudget
      });

      // Write to global audit logs
      await addDoc(collection(db, 'auditLogs'), {
        action: 'Budget Updated',
        timestamp: Timestamp.now(),
        userId: user.email,
        details: `Budget for event updated to ${formatRM(parsedBudget)} by ${user.email}.`
      });

      await loadData(true);
      setEditingEventId(null);
    } catch (err) {
      console.error("Failed to save event budget:", err);
      alert("Database error: Could not update corporate budget.");
    } finally {
      setSavingBudget(false);
    }
  };


  // --- GENERATE REPORTS & GRAPHS ---

  // Report 1: Expense Summary Report
  const getSummaryReportData = () => {
    return filteredExpenses.map((exp, idx) => ({
      no: idx + 1,
      ref: exp.referenceNumber,
      date: exp.submissionDate.toLocaleDateString('en-SG', { year: 'numeric', month: 'short', day: '2-digit' }),
      event: exp.eventName,
      type: exp.expenseType,
      staff: exp.submittedBy,
      phone: exp.phoneNumber,
      amount: exp.amount,
      status: exp.status.toUpperCase()
    }));
  };

  // Report 2: Expense Category Report
  const getCategoryReportData = () => {
    const catsMap: { [key: string]: { count: number; total: number; approved: number } } = {
      'Fuel': { count: 0, total: 0, approved: 0 },
      'Toll': { count: 0, total: 0, approved: 0 },
      'Parking': { count: 0, total: 0, approved: 0 },
      'Accommodation': { count: 0, total: 0, approved: 0 },
      'Cash Advance': { count: 0, total: 0, approved: 0 },
      'Miscellaneous': { count: 0, total: 0, approved: 0 }
    };

    filteredExpenses.forEach(exp => {
      catsMap[exp.expenseType].count += 1;
      catsMap[exp.expenseType].total += exp.amount;
      if (exp.status === 'approved') {
        catsMap[exp.expenseType].approved += exp.amount;
      }
    });

    return Object.keys(catsMap).map((cat, idx) => ({
      no: idx + 1,
      category: cat,
      claimsCount: catsMap[cat].count,
      totalClaimed: catsMap[cat].total,
      approvedAmount: catsMap[cat].approved,
      averageClaim: catsMap[cat].count > 0 ? (catsMap[cat].total / catsMap[cat].count) : 0
    }));
  };

  // Report 3: Event Cost Report (Event Profitability)
  const getEventCostReportData = () => {
    return events.map((evt, idx) => {
      const budget = getEventBudget(evt);
      const approvedExp = expenses
        .filter(exp => exp.eventId === evt.id && exp.status === 'approved')
        .reduce((sum, r) => sum + r.amount, 0);

      return {
        no: idx + 1,
        eventName: evt.eventName,
        client: evt.clientName,
        budget: budget,
        totalExpenses: approvedExp,
        remainingBudget: budget - approvedExp,
        utilizationPercent: budget > 0 ? ((approvedExp / budget) * 100) : 0
      };
    });
  };

  // Report 4: Staff Claim Report
  const getStaffClaimReportData = () => {
    const staffMap: { [key: string]: { totalClaims: number; approvedAmount: number; pendingCount: number; rejectedCount: number } } = {};
    
    expenses.forEach(exp => {
      const name = exp.submittedBy;
      if (!staffMap[name]) {
        staffMap[name] = { totalClaims: 0, approvedAmount: 0, pendingCount: 0, rejectedCount: 0 };
      }
      staffMap[name].totalClaims += 1;
      if (exp.status === 'approved') {
        staffMap[name].approvedAmount += exp.amount;
      } else if (exp.status === 'submitted' || exp.status === 'pending') {
        staffMap[name].pendingCount += 1;
      } else if (exp.status === 'rejected') {
        staffMap[name].rejectedCount += 1;
      }
    });

    return Object.keys(staffMap).map((name, idx) => ({
      no: idx + 1,
      staffName: name,
      totalClaims: staffMap[name].totalClaims,
      approvedAmount: staffMap[name].approvedAmount,
      pendingClaims: staffMap[name].pendingCount,
      rejectedClaims: staffMap[name].rejectedCount
    }));
  };

  // Export to Excel Engine
  const handleExportExcel = () => {
    let excelRows: any[] = [];
    let sheetName = 'Expense Report';
    let cols: any[] = [];

    const dateStr = new Date().toISOString().split('T')[0];

    if (selectedReportType === 'summary') {
      excelRows = getSummaryReportData().map(row => ({
        "No.": row.no,
        "Reference No.": row.ref,
        "Date": row.date,
        "Event Name": row.event,
        "Expense Category": row.type,
        "Submitted By": row.staff,
        "Phone Number": row.phone,
        "Amount (RM)": row.amount,
        "Status": row.status
      }));
      sheetName = 'Expense Summary';
      cols = [{ wch: 5 }, { wch: 15 }, { wch: 12 }, { wch: 30 }, { wch: 18 }, { wch: 20 }, { wch: 15 }, { wch: 15 }, { wch: 12 }];
    } else if (selectedReportType === 'category') {
      excelRows = getCategoryReportData().map(row => ({
        "No.": row.no,
        "Expense Category": row.category,
        "Total Submissions Recorded": row.claimsCount,
        "Total Amount Submitted (RM)": row.totalClaimed,
        "Total Amount Verified (RM)": row.approvedAmount,
        "Average Submission Amount (RM)": row.averageClaim
      }));
      sheetName = 'Category Distribution';
      cols = [{ wch: 5 }, { wch: 20 }, { wch: 22 }, { wch: 25 }, { wch: 25 }, { wch: 25 }];
    } else if (selectedReportType === 'event') {
      excelRows = getEventCostReportData().map(row => ({
        "No.": row.no,
        "Event Name": row.eventName,
        "Client": row.client,
        "Budget Limit (RM)": row.budget,
        "Total Verified Expenses (RM)": row.totalExpenses,
        "Remaining Balance (RM)": row.remainingBudget,
        "Utilization Ratio (%)": row.utilizationPercent.toFixed(2) + '%'
      }));
      sheetName = 'Event Cost Center';
      cols = [{ wch: 5 }, { wch: 30 }, { wch: 20 }, { wch: 18 }, { wch: 25 }, { wch: 22 }, { wch: 20 }];
    } else if (selectedReportType === 'staff') {
      excelRows = getStaffClaimReportData().map(row => ({
        "No.": row.no,
        "Staff Member": row.staffName,
        "Total Submissions": row.totalClaims,
        "Verified Amount (RM)": row.approvedAmount,
        "Awaiting Decisions": row.pendingClaims,
        "Rejected Submissions": row.rejectedClaims
      }));
      sheetName = 'Staff Submissions Ledger';
      cols = [{ wch: 5 }, { wch: 25 }, { wch: 15 }, { wch: 20 }, { wch: 20 }, { wch: 15 }];
    }

    const worksheet = XLSX.utils.json_to_sheet(excelRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
    worksheet['!cols'] = cols;

    XLSX.writeFile(workbook, `FuelTrack_Expense_${selectedReportType}_Report_${dateStr}.xlsx`);
    
    // Log Audit Log
    addDoc(collection(db, 'auditLogs'), {
      action: 'Export Excel Report',
      timestamp: Timestamp.now(),
      userId: user.email,
      details: `Generated and downloaded XLSX spreadsheet representing: ${selectedReportType.toUpperCase()} reports.`
    });
  };

  // Export to PDF Engine
  const handleExportPDF = () => {
    const doc = new jsPDF('l', 'mm', 'a4'); // Landscape format for tables
    const dateStr = new Date().toLocaleDateString('en-SG', { year: 'numeric', month: 'short', day: '2-digit' });

    // Design styles matching our branding
    doc.setFont("Helvetica", "bold");
    doc.setFontSize(22);
    doc.setTextColor(15, 23, 42); // slate-900
    doc.text("FUELTRACK EVENT", 14, 20);

    doc.setFont("Helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139); // slate-500
    doc.text(`FINANCIAL DIVISION • CORE LEDGERS • GENERATED: ${dateStr}`, 14, 25);
    doc.text(`Authorized Personnel: ${user.email} (${user.role.toUpperCase()})`, 14, 30);

    // Dynamic document titles
    let title = "Expense Summary Report";
    let headers: string[] = [];
    let rows: any[] = [];

    if (selectedReportType === 'summary') {
      title = "Expense Summary Audit Ledger";
      headers = ["No.", "Ref No.", "Date", "Event Name", "Category", "Staff Member", "Contact", "Amount", "Status"];
      rows = getSummaryReportData().map(row => [
        row.no, row.ref, row.date, row.event, row.type, row.staff, row.phone, formatRM(row.amount), row.status
      ]);
    } else if (selectedReportType === 'category') {
      title = "Expense Category Financial Analysis";
      headers = ["No.", "Category", "Submissions Recorded", "Total Amount Submitted", "Total Amount Verified", "Average Ticket"];
      rows = getCategoryReportData().map(row => [
        row.no, row.category, row.claimsCount, formatRM(row.totalClaimed), formatRM(row.approvedAmount), formatRM(row.averageClaim)
      ]);
    } else if (selectedReportType === 'event') {
      title = "Event Cost Profitability Center";
      headers = ["No.", "Event Name", "Client Corporation", "Assigned Budget", "Verified Expenses", "Remaining Funds", "Utilization Ratio"];
      rows = getEventCostReportData().map(row => [
        row.no, row.eventName, row.client, formatRM(row.budget), formatRM(row.totalExpenses), formatRM(row.remainingBudget), `${row.utilizationPercent.toFixed(1)}%`
      ]);
    } else if (selectedReportType === 'staff') {
      title = "Staff Expense & Submission Records";
      headers = ["No.", "Staff Member Name", "Total Submissions", "Verified Amount", "Pending Reviews", "Rejected Submissions"];
      rows = getStaffClaimReportData().map(row => [
        row.no, row.staffName, row.totalClaims, formatRM(row.approvedAmount), row.pendingClaims, row.rejectedClaims
      ]);
    }

    doc.setFontSize(14);
    doc.setFont("Helvetica", "bold");
    doc.setTextColor(37, 99, 235); // blue-600
    doc.text(title, 14, 40);

    // Generate Table
    autoTable(doc, {
      startY: 45,
      head: [headers],
      body: rows,
      theme: 'striped',
      headStyles: { fillColor: [15, 23, 42], fontSize: 9, fontStyle: 'bold' },
      bodyStyles: { fontSize: 8.5 },
      columnStyles: {
        // align numeric columns to right
        7: { halign: 'right' }, 
        6: { halign: 'center' }
      },
      didDrawPage: (data) => {
        // Footer signature
        doc.setFontSize(8);
        doc.setFont("Helvetica", "normal");
        doc.setTextColor(148, 163, 184); // slate-400
        doc.text("CONFIDENTIAL • FOR INTERNAL AUDITING ONLY", 14, doc.internal.pageSize.height - 10);
        doc.text(`Page ${data.pageNumber}`, doc.internal.pageSize.width - 25, doc.internal.pageSize.height - 10);
      }
    });

    const pdfName = `FuelTrack_Expense_${selectedReportType}_Report_${new Date().toISOString().split('T')[0]}.pdf`;
    doc.save(pdfName);

    // Audit Log logging
    addDoc(collection(db, 'auditLogs'), {
      action: 'Export PDF Report',
      timestamp: Timestamp.now(),
      userId: user.email,
      details: `Generated and downloaded formatted PDF report representing: ${selectedReportType.toUpperCase()} submissions.`
    });
  };

  // Loading state
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 bg-slate-50 dark:bg-slate-950 rounded-2xl min-h-[60vh]">
        <Loader2 className="w-10 h-10 animate-spin text-blue-500 mb-4" />
        <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">Loading Event Expenses System...</p>
      </div>
    );
  }

  return (
    <div id="expense-manager-container" className="space-y-6">
      
      {/* Tab Navigation header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200/60 dark:border-slate-800 shadow-sm gap-4">
        <div className="flex items-center space-x-2">
          <div className="bg-blue-50 dark:bg-blue-950/40 p-2 rounded-xl text-blue-600 dark:text-blue-400">
            <Briefcase className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold font-display dark:text-white">Event Expense Management</h1>
            <p className="text-[10px] text-slate-400">Control event cost centers, approve crew vouchers, track real-time profitability budgets.</p>
          </div>
        </div>

        {/* Action controls */}
        <div className="flex items-center space-x-2 w-full sm:w-auto justify-end">
          {/* Subtab selection */}
          <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            <button
              onClick={() => setActiveSubTab('dashboard')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeSubTab === 'dashboard'
                  ? 'bg-white dark:bg-slate-700 text-slate-950 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Overview
            </button>
            <button
              onClick={() => setActiveSubTab('approvals')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all relative ${
                activeSubTab === 'approvals'
                  ? 'bg-white dark:bg-slate-700 text-slate-950 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Vouchers
              {expenses.filter(e => e.status === 'submitted' || e.status === 'pending').length > 0 && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-500 rounded-full animate-ping" />
              )}
            </button>
            <button
              onClick={() => setActiveSubTab('profitability')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeSubTab === 'profitability'
                  ? 'bg-white dark:bg-slate-700 text-slate-950 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Budgets
            </button>
            <button
              onClick={() => setActiveSubTab('reports')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeSubTab === 'reports'
                  ? 'bg-white dark:bg-slate-700 text-slate-950 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Reports
            </button>
          </div>

          <button
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-all text-slate-600 dark:text-slate-300 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Global Event Filter for Dashboard */}
      {activeSubTab === 'dashboard' && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-800 shadow-sm">
          <div className="flex items-center space-x-3 w-full sm:w-auto">
            <span className="text-xs font-bold text-slate-400 dark:text-slate-500 font-mono uppercase tracking-wider">Current Focus:</span>
            <div className="relative w-full sm:w-72">
              <select
                value={globalFilterEventId}
                onChange={(e) => setGlobalFilterEventId(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs font-semibold outline-none focus:border-blue-500 appearance-none text-slate-800 dark:text-slate-100 cursor-pointer"
              >
                <option value="all">🌐 All Corporate Events</option>
                {events.map(ev => (
                  <option key={ev.id} value={ev.id}>📅 {ev.eventName}</option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
            </div>
          </div>

          <div className="text-[11px] text-slate-500 font-mono">
            * Calculations reflect only <span className="text-emerald-500 font-semibold">Approved</span> vouchers. Pending/Submitted amounts are highlighted separately.
          </div>
        </div>
      )}


      {/* ==================== SUB-TAB 1: OVERVIEW DASHBOARD ==================== */}
      {activeSubTab === 'dashboard' && (
        <div className="space-y-6">
          {/* Cost Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
            {/* 1. Fuel Card */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[9px] font-bold uppercase text-blue-600 dark:text-blue-400 font-mono tracking-wider">Fuel Cost</span>
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: CATEGORY_COLORS['Fuel'] }} />
                </div>
                <h3 className="text-sm font-bold dark:text-white font-mono truncate">{formatRM(expenseByCategory['Fuel'])}</h3>
              </div>
              <p className="text-[9px] text-slate-400 mt-2">Petrol / Diesel records</p>
            </div>

            {/* 2. Toll Card */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[9px] font-bold uppercase text-teal-600 dark:text-teal-400 font-mono tracking-wider">Toll Fees</span>
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: CATEGORY_COLORS['Toll'] }} />
                </div>
                <h3 className="text-sm font-bold dark:text-white font-mono truncate">{formatRM(expenseByCategory['Toll'])}</h3>
              </div>
              <p className="text-[9px] text-slate-400 mt-2">SmartTAG & touch-n-go</p>
            </div>

            {/* 3. Parking Card */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[9px] font-bold uppercase text-amber-600 dark:text-amber-400 font-mono tracking-wider">Parking</span>
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: CATEGORY_COLORS['Parking'] }} />
                </div>
                <h3 className="text-sm font-bold dark:text-white font-mono truncate">{formatRM(expenseByCategory['Parking'])}</h3>
              </div>
              <p className="text-[9px] text-slate-400 mt-2">Venue park charges</p>
            </div>

            {/* 4. Lodging Card */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[9px] font-bold uppercase text-purple-600 dark:text-purple-400 font-mono tracking-wider">Accommodation</span>
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: CATEGORY_COLORS['Accommodation'] }} />
                </div>
                <h3 className="text-sm font-bold dark:text-white font-mono truncate">{formatRM(expenseByCategory['Accommodation'])}</h3>
              </div>
              <p className="text-[9px] text-slate-400 mt-2">Hotel stays & rooms</p>
            </div>

            {/* 5. Cash Advance Card */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[9px] font-bold uppercase text-emerald-600 dark:text-emerald-400 font-mono tracking-wider">Cash Advance</span>
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: CATEGORY_COLORS['Cash Advance'] }} />
                </div>
                <h3 className="text-sm font-bold dark:text-white font-mono truncate">{formatRM(expenseByCategory['Cash Advance'])}</h3>
              </div>
              <p className="text-[9px] text-slate-400 mt-2">Runner prepay funds</p>
            </div>

            {/* 6. Misc Card */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[9px] font-bold uppercase text-rose-600 dark:text-rose-400 font-mono tracking-wider">Miscellaneous</span>
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: CATEGORY_COLORS['Miscellaneous'] }} />
                </div>
                <h3 className="text-sm font-bold dark:text-white font-mono truncate">{formatRM(expenseByCategory['Miscellaneous'])}</h3>
              </div>
              <p className="text-[9px] text-slate-400 mt-2">Ad-hoc materials</p>
            </div>

            {/* 7. Total Event Cost */}
            <div className="bg-slate-900 dark:bg-slate-800 p-4 rounded-xl shadow-md border border-slate-800 dark:border-slate-700 flex flex-col justify-between col-span-2 md:col-span-1">
              <div>
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[9px] font-bold uppercase text-blue-400 font-mono tracking-wider">Total Approved</span>
                  <TrendingUp className="w-3.5 h-3.5 text-blue-400" />
                </div>
                <h3 className="text-sm font-bold text-white font-mono truncate">{formatRM(totalApprovedAmount)}</h3>
              </div>
              <div className="mt-2 flex flex-col">
                <span className="text-[8px] text-slate-400 truncate">Pending submissions queue:</span>
                <span className="text-[9px] font-semibold text-amber-400 font-mono">{formatRM(totalPendingAmount)}</span>
              </div>
            </div>
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Chart 1: Category Breakdown Pie */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex flex-col justify-between">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono mb-4">Expense Breakdown</h3>
                <div className="h-56 relative flex items-center justify-center">
                  {categoryPieData.length === 0 ? (
                    <div className="text-xs text-slate-400">No approved expense data recorded for current selection.</div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={categoryPieData}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={80}
                          paddingAngle={3}
                          dataKey="value"
                        >
                          {categoryPieData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={CATEGORY_COLORS[entry.name] || '#CBD5E1'} />
                          ))}
                        </Pie>
                        <Tooltip 
                          contentStyle={{ borderRadius: '12px', fontSize: '11px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.05)' }} 
                          formatter={(value) => [`RM ${value}`, '']}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              {/* Legends list */}
              {categoryPieData.length > 0 && (
                <div className="grid grid-cols-3 gap-1.5 mt-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                  {categoryPieData.map((item) => (
                    <div key={item.name} className="flex items-center space-x-1.5 truncate">
                      <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: CATEGORY_COLORS[item.name] }} />
                      <div className="flex flex-col truncate">
                        <span className="text-[9px] font-bold text-slate-700 dark:text-slate-200 truncate">{item.name}</span>
                        <span className="text-[8px] font-mono text-slate-400">{formatRM(item.value)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Chart 2: Cost By Event Bar */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/60 dark:border-slate-800 shadow-sm">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono mb-4">Cost By Corporate Event</h3>
              <div className="h-64">
                {costByEventChartData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">No events registered with expense logs.</div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={costByEventChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" className="dark:hidden" vertical={false} />
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" className="hidden dark:block" vertical={false} />
                      <XAxis dataKey="name" fontSize={9} tickLine={false} axisLine={false} />
                      <YAxis fontSize={9} tickLine={false} axisLine={false} />
                      <Tooltip 
                        contentStyle={{ borderRadius: '12px', fontSize: '11px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.05)' }} 
                        formatter={(val) => [`RM ${val}`, 'Total Approved']}
                      />
                      <Bar dataKey="amount" fill="#3B82F6" radius={[4, 4, 0, 0]} maxBarSize={30} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Chart 3: Monthly Spending Line */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/60 dark:border-slate-800 shadow-sm">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono mb-4">Monthly Cost Trend (Approved Volume)</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={monthlyTrendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" className="dark:hidden" vertical={false} />
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" className="hidden dark:block" vertical={false} />
                    <XAxis dataKey="name" fontSize={9} tickLine={false} axisLine={false} />
                    <YAxis fontSize={9} tickLine={false} axisLine={false} />
                    <Tooltip 
                      contentStyle={{ borderRadius: '12px', fontSize: '11px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.05)' }} 
                      formatter={(val) => [`RM ${val}`, 'Spending Amount']}
                    />
                    <Line type="monotone" dataKey="amount" stroke="#10B981" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}


      {/* ==================== SUB-TAB 2: VOUCHER APPROVAL WORKFLOW ==================== */}
      {activeSubTab === 'approvals' && (
        <div className="space-y-6">
          {/* Filtering row */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex flex-col md:flex-row justify-between items-center gap-4">
            <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
              {/* Event Filter */}
              <div className="relative">
                <select
                  value={globalFilterEventId}
                  onChange={(e) => setGlobalFilterEventId(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-3 pr-8 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none cursor-pointer appearance-none"
                >
                  <option value="all">🌐 All Events</option>
                  {events.map(ev => (
                    <option key={ev.id} value={ev.id}>{ev.eventName}</option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
              </div>

              {/* Status Filter */}
              <div className="relative">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-3 pr-8 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none cursor-pointer appearance-none"
                >
                  <option value="all">📝 All Statuses</option>
                  <option value="submitted">📥 Submitted</option>
                  <option value="pending">⏳ Pending</option>
                  <option value="approved">✅ Approved</option>
                  <option value="rejected">❌ Rejected</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
              </div>

              {/* Category Filter */}
              <div className="relative">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-3 pr-8 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none cursor-pointer appearance-none"
                >
                  <option value="all">📂 All Categories</option>
                  <option value="Fuel">Fuel</option>
                  <option value="Toll">Toll</option>
                  <option value="Parking">Parking</option>
                  <option value="Accommodation">Accommodation</option>
                  <option value="Cash Advance">Cash Advance</option>
                  <option value="Miscellaneous">Miscellaneous</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
              </div>
            </div>

            {/* Search */}
            <div className="relative w-full md:w-64 shrink-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                placeholder="Search staff, reference..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-8 pr-4 py-2 text-xs outline-none focus:border-blue-500 text-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Records list table */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/60 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/30">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Expense Vouchers Log ({filteredExpenses.length} found)</span>
              <span className="text-[10px] text-slate-400 font-mono">Real-time Expense Synchronization</span>
            </div>

            <div className="overflow-x-auto">
              {filteredExpenses.length === 0 ? (
                <div className="text-center py-12 text-xs text-slate-400">No expense vouchers matching the selected search query/filters were found.</div>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] uppercase text-slate-400 tracking-wider font-mono">
                      <th className="py-3 px-4">Ref Number</th>
                      <th className="py-3 px-4">Submission Date</th>
                      <th className="py-3 px-4">Event</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Staff Member</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-4 text-center">Receipt</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50 dark:divide-slate-800/60 text-xs">
                    {filteredExpenses.map((exp) => (
                      <tr key={exp.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-all">
                        <td className="py-3.5 px-4 font-bold font-mono tracking-wide dark:text-white truncate max-w-[120px]">
                          {exp.referenceNumber}
                        </td>
                        <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {exp.submissionDate.toLocaleDateString('en-SG', { year: 'numeric', month: 'short', day: '2-digit' })}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-slate-700 dark:text-slate-300 max-w-[160px] truncate">
                          {exp.eventName}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span 
                            className="px-2 py-0.5 rounded-full text-[9px] font-bold"
                            style={{ 
                              backgroundColor: `${CATEGORY_COLORS[exp.expenseType]}15`, 
                              color: CATEGORY_COLORS[exp.expenseType] 
                            }}
                          >
                            {exp.expenseType}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          <div className="flex flex-col">
                            <span>{exp.submittedBy}</span>
                            <span className="text-[9px] font-mono text-slate-400">{exp.phoneNumber}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono font-bold text-right dark:text-white whitespace-nowrap">
                          {formatRM(exp.amount)}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          {exp.receiptUrl ? (
                            <button
                              onClick={() => setZoomReceiptUrl(exp.receiptUrl)}
                              className="inline-flex items-center space-x-1 text-[10px] text-blue-500 hover:underline font-semibold cursor-pointer"
                            >
                              <Receipt className="w-3.5 h-3.5 shrink-0" />
                              <span>View</span>
                            </button>
                          ) : (
                            <span className="text-slate-400 italic">None</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold inline-block ${
                            exp.status === 'approved' 
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600'
                              : exp.status === 'rejected'
                              ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-500'
                              : exp.status === 'pending'
                              ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-600'
                              : 'bg-blue-50 dark:bg-blue-950/40 text-blue-600'
                          }`}>
                            {exp.status.toUpperCase()}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center space-x-1">
                            {exp.status !== 'approved' && (
                              <button
                                onClick={() => openApprovalModal(exp, 'approved')}
                                className="p-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 hover:bg-emerald-100 dark:hover:bg-emerald-900/30 cursor-pointer"
                                title="Approve expense"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {exp.status !== 'rejected' && (
                              <button
                                onClick={() => openApprovalModal(exp, 'rejected')}
                                className="p-1 rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-900/30 cursor-pointer"
                                title="Reject expense"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {exp.status === 'approved' && (
                              <span className="text-[10px] text-slate-400 italic font-mono">Approved</span>
                            )}
                            {exp.status === 'rejected' && (
                              <span className="text-[10px] text-slate-400 italic font-mono">Rejected</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}


      {/* ==================== SUB-TAB 3: EVENT PROFITABILITY VIEW ==================== */}
      {activeSubTab === 'profitability' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/60 dark:border-slate-800 shadow-sm">
            <div className="mb-4">
              <h2 className="text-sm font-bold font-display uppercase tracking-wider text-slate-500 dark:text-slate-400">Corporate Budgets & Event Cost Limits</h2>
              <p className="text-[11px] text-slate-400 mt-0.5">Control operational caps. Set strict budgets for corporate events and view remaining balances in real-time.</p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] uppercase text-slate-400 tracking-wider font-mono">
                    <th className="py-3 px-4">Event Name</th>
                    <th className="py-3 px-4">Client</th>
                    <th className="py-3 px-4 text-right">Event Budget</th>
                    <th className="py-3 px-4 text-right">Total approved expenses</th>
                    <th className="py-3 px-4 text-right">Remaining Budget</th>
                    <th className="py-3 px-4 text-center">Budget Utilization %</th>
                    <th className="py-3 px-4 text-right">Settings</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {events.map((evt) => {
                    const budget = getEventBudget(evt);
                    const totalApprovedExp = expenses
                      .filter(exp => exp.eventId === evt.id && exp.status === 'approved')
                      .reduce((sum, r) => sum + r.amount, 0);
                    
                    const remainingBudget = budget - totalApprovedExp;
                    const utilization = budget > 0 ? (totalApprovedExp / budget) * 100 : 0;

                    // Colored utilization badge/indicator
                    let uColor = 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/20';
                    let barColor = 'bg-emerald-500';
                    if (utilization >= 100) {
                      uColor = 'text-rose-500 bg-rose-50 dark:bg-rose-950/20 font-bold';
                      barColor = 'bg-rose-500 animate-pulse';
                    } else if (utilization >= 90) {
                      uColor = 'text-orange-500 bg-orange-50 dark:bg-orange-950/20 font-semibold';
                      barColor = 'bg-orange-500';
                    } else if (utilization >= 70) {
                      uColor = 'text-amber-500 bg-amber-50 dark:bg-amber-950/20';
                      barColor = 'bg-amber-500';
                    }

                    const isEditing = editingEventId === evt.id;

                    return (
                      <tr key={evt.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/10">
                        <td className="py-4 px-4 font-bold text-slate-800 dark:text-slate-100">
                          {evt.eventName}
                        </td>
                        <td className="py-4 px-4 text-slate-500 dark:text-slate-400">
                          {evt.clientName}
                        </td>
                        <td className="py-4 px-4 text-right">
                          {isEditing ? (
                            <div className="flex items-center justify-end space-x-1">
                              <span className="text-[10px] text-slate-400 font-mono">RM</span>
                              <input
                                type="number"
                                value={editBudgetValue}
                                onChange={(e) => setEditBudgetValue(e.target.value)}
                                className="w-24 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 text-right text-xs outline-none font-bold"
                                disabled={savingBudget}
                                autoFocus
                              />
                            </div>
                          ) : (
                            <span className="font-bold font-mono dark:text-white">{formatRM(budget)}</span>
                          )}
                        </td>
                        <td className="py-4 px-4 text-right font-bold font-mono text-slate-600 dark:text-slate-300">
                          {formatRM(totalApprovedExp)}
                        </td>
                        <td className={`py-4 px-4 text-right font-bold font-mono ${remainingBudget < 0 ? 'text-rose-500' : 'text-slate-800 dark:text-slate-100'}`}>
                          {formatRM(remainingBudget)}
                        </td>
                        <td className="py-4 px-4">
                          <div className="flex flex-col items-center space-y-1 max-w-[140px] mx-auto">
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-semibold ${uColor}`}>
                              {utilization.toFixed(1)}%
                            </span>
                            <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                              <div className={`h-full ${barColor}`} style={{ width: `${Math.min(utilization, 100)}%` }} />
                            </div>
                          </div>
                        </td>
                        <td className="py-4 px-4 text-right whitespace-nowrap">
                          {isEditing ? (
                            <div className="flex items-center justify-end space-x-1.5">
                              <button
                                onClick={() => handleSaveBudget(evt.id)}
                                disabled={savingBudget}
                                className="px-2 py-1 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-lg text-[10px] font-bold flex items-center space-x-1 cursor-pointer"
                              >
                                {savingBudget ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <>
                                    <Save className="w-3 h-3" />
                                    <span>Save</span>
                                  </>
                                )}
                              </button>
                              <button
                                onClick={() => setEditingEventId(null)}
                                className="px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 rounded-lg text-[10px] font-semibold cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => handleEditBudgetClick(evt)}
                              className="px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-700 text-[10px] font-bold text-blue-500 rounded-xl transition-all flex items-center space-x-1.5 cursor-pointer ml-auto"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Edit budget</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}


      {/* ==================== SUB-TAB 4: REPORTS GENERATION ENGINE ==================== */}
      {activeSubTab === 'reports' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/60 dark:border-slate-800 shadow-sm">
            {/* Reports selection panel */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-slate-100 dark:border-slate-800 pb-5 mb-5 gap-4">
              <div className="flex items-center space-x-3">
                <div className="bg-emerald-50 dark:bg-emerald-950/30 p-2.5 rounded-xl text-emerald-500">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold font-display uppercase tracking-wider dark:text-white">Corporate Financial Report Compiler</h2>
                  <p className="text-[11px] text-slate-400 mt-0.5">Choose report templates, preview live balance totals, export standard corporate Excel spreadsheets and legal PDFs.</p>
                </div>
              </div>

              {/* Template picker and exports */}
              <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                <div className="relative">
                  <select
                    value={selectedReportType}
                    onChange={(e) => setSelectedReportType(e.target.value as any)}
                    className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-3 pr-8 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 outline-none cursor-pointer appearance-none"
                  >
                    <option value="summary">📊 Template: Expense Summary Report</option>
                    <option value="category">📁 Template: Expense Category Report</option>
                    <option value="event">🏢 Template: Event Cost Report</option>
                    <option value="staff">👥 Template: Staff Submission Report</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
                </div>

                <button
                  onClick={handleExportExcel}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center space-x-1.5 shadow-sm shadow-emerald-500/10 cursor-pointer transition-all"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Export Excel</span>
                </button>

                <button
                  onClick={handleExportPDF}
                  className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center space-x-1.5 shadow-sm shadow-blue-500/10 cursor-pointer transition-all"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Export PDF</span>
                </button>
              </div>
            </div>

            {/* Live Preview Block */}
            <div className="space-y-4">
              <div className="flex justify-between items-center bg-slate-50 dark:bg-slate-800/40 px-4 py-2.5 rounded-xl border border-slate-100 dark:border-slate-800/80">
                <span className="text-xs font-bold uppercase font-mono tracking-wider text-slate-500">Live compilation preview</span>
                <span className="text-[10px] text-slate-400 italic">Pre-formatted corporate standards</span>
              </div>

              {/* DYNAMIC TEMPLATE TABLES */}
              
              {/* Template 1: Summary Report */}
              {selectedReportType === 'summary' && (
                <div className="overflow-x-auto border border-slate-100 dark:border-slate-800 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800 text-[10px] font-mono uppercase text-slate-400 border-b border-slate-100 dark:border-slate-800">
                        <th className="py-3 px-4">No.</th>
                        <th className="py-3 px-4">Ref No.</th>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Event</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4">Staff Member</th>
                        <th className="py-3 px-4 text-right">Amount (RM)</th>
                        <th className="py-3 px-4 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {getSummaryReportData().slice(0, 15).map(row => (
                        <tr key={row.no} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/10">
                          <td className="py-2.5 px-4 text-slate-400 font-mono">{row.no}</td>
                          <td className="py-2.5 px-4 font-bold font-mono text-slate-700 dark:text-slate-300">{row.ref}</td>
                          <td className="py-2.5 px-4 text-slate-500">{row.date}</td>
                          <td className="py-2.5 px-4 font-semibold max-w-[150px] truncate">{row.event}</td>
                          <td className="py-2.5 px-4 font-bold text-slate-600 dark:text-slate-400">{row.type}</td>
                          <td className="py-2.5 px-4">{row.staff}</td>
                          <td className="py-2.5 px-4 text-right font-bold font-mono">{formatRM(row.amount)}</td>
                          <td className="py-2.5 px-4 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${
                              row.status === 'APPROVED' ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/20' : 'bg-amber-50 text-amber-600 dark:bg-amber-950/20'
                            }`}>{row.status}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Template 2: Category Distribution Report */}
              {selectedReportType === 'category' && (
                <div className="overflow-x-auto border border-slate-100 dark:border-slate-800 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800 text-[10px] font-mono uppercase text-slate-400 border-b border-slate-100 dark:border-slate-800">
                        <th className="py-3 px-4">No.</th>
                        <th className="py-3 px-4">Expense Category</th>
                        <th className="py-3 px-4 text-center">Submissions Recorded</th>
                        <th className="py-3 px-4 text-right">Total Amount Submitted</th>
                        <th className="py-3 px-4 text-right">Total Amount Verified</th>
                        <th className="py-3 px-4 text-right">Average Submission Ticket</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {getCategoryReportData().map(row => (
                        <tr key={row.no} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/10">
                          <td className="py-3 px-4 text-slate-400 font-mono">{row.no}</td>
                          <td className="py-3 px-4 font-bold text-slate-800 dark:text-slate-200">{row.category}</td>
                          <td className="py-3 px-4 text-center font-mono">{row.claimsCount}</td>
                          <td className="py-3 px-4 text-right font-bold font-mono text-slate-500">{formatRM(row.totalClaimed)}</td>
                          <td className="py-3 px-4 text-right font-bold font-mono text-emerald-600">{formatRM(row.approvedAmount)}</td>
                          <td className="py-3 px-4 text-right font-semibold font-mono text-blue-500">{formatRM(row.averageClaim)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Template 3: Event Cost Profitability Report */}
              {selectedReportType === 'event' && (
                <div className="overflow-x-auto border border-slate-100 dark:border-slate-800 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800 text-[10px] font-mono uppercase text-slate-400 border-b border-slate-100 dark:border-slate-800">
                        <th className="py-3 px-4">No.</th>
                        <th className="py-3 px-4">Corporate Event</th>
                        <th className="py-3 px-4">Client</th>
                        <th className="py-3 px-4 text-right">Assigned Budget Limit</th>
                        <th className="py-3 px-4 text-right">Approved Expenses Total</th>
                        <th className="py-3 px-4 text-right">Remaining Balance</th>
                        <th className="py-3 px-4 text-center">Utilization Ratio</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {getEventCostReportData().map(row => (
                        <tr key={row.no} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/10">
                          <td className="py-3 px-4 text-slate-400 font-mono">{row.no}</td>
                          <td className="py-3 px-4 font-bold text-slate-800 dark:text-slate-100">{row.eventName}</td>
                          <td className="py-3 px-4 text-slate-500">{row.client}</td>
                          <td className="py-3 px-4 text-right font-bold font-mono">{formatRM(row.budget)}</td>
                          <td className="py-3 px-4 text-right font-bold font-mono text-slate-600 dark:text-slate-400">{formatRM(row.totalExpenses)}</td>
                          <td className={`py-3 px-4 text-right font-bold font-mono ${row.remainingBudget < 0 ? 'text-rose-500' : 'text-slate-800 dark:text-white'}`}>{formatRM(row.remainingBudget)}</td>
                          <td className="py-3 px-4 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${row.utilizationPercent >= 100 ? 'bg-rose-50 text-rose-500' : 'bg-emerald-50 text-emerald-600'}`}>
                              {row.utilizationPercent.toFixed(1)}%
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Template 4: Staff Submission Report */}
              {selectedReportType === 'staff' && (
                <div className="overflow-x-auto border border-slate-100 dark:border-slate-800 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800 text-[10px] font-mono uppercase text-slate-400 border-b border-slate-100 dark:border-slate-800">
                        <th className="py-3 px-4">No.</th>
                        <th className="py-3 px-4">Staff Member Name</th>
                        <th className="py-3 px-4 text-center">Total Submissions</th>
                        <th className="py-3 px-4 text-right">Verified Amount</th>
                        <th className="py-3 px-4 text-center">Awaiting Verification</th>
                        <th className="py-3 px-4 text-center">Rejected Submissions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {getStaffClaimReportData().map(row => (
                        <tr key={row.no} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/10">
                          <td className="py-3 px-4 text-slate-400 font-mono">{row.no}</td>
                          <td className="py-3 px-4 font-bold text-slate-800 dark:text-slate-100">{row.staffName}</td>
                          <td className="py-3 px-4 text-center font-mono">{row.totalClaims}</td>
                          <td className="py-3 px-4 text-right font-bold font-mono text-emerald-600">{formatRM(row.approvedAmount)}</td>
                          <td className="py-3 px-4 text-center font-semibold text-amber-500 font-mono">{row.pendingClaims}</td>
                          <td className="py-3 px-4 text-center text-rose-500 font-mono">{row.rejectedClaims}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

            </div>
          </div>
        </div>
      )}


      {/* ==================== MODAL: VOUCHER AUTHORIZATION ==================== */}
      {isApprovalModalOpen && selectedExpense && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full shadow-2xl overflow-hidden transform scale-100 transition-all">
            
            {/* Header */}
            <div className={`p-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center ${
              approvalAction === 'approved' ? 'bg-emerald-50/50 dark:bg-emerald-950/20' : 'bg-rose-50/50 dark:bg-rose-950/20'
            }`}>
              <div className="flex items-center space-x-2">
                {approvalAction === 'approved' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-rose-500" />
                )}
                <span className="font-bold text-sm text-slate-800 dark:text-white">
                  Confirm Submission {approvalAction === 'approved' ? 'Verification' : 'Rejection'}
                </span>
              </div>
              <button 
                onClick={() => setIsApprovalModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Info Body */}
            <div className="p-5 space-y-4 text-xs text-slate-600 dark:text-slate-300">
              <div className="bg-slate-50 dark:bg-slate-800/40 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-400">Reference No:</span>
                  <span className="font-mono font-bold text-slate-950 dark:text-white">{selectedExpense.referenceNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Category / Purpose:</span>
                  <span className="font-semibold text-slate-950 dark:text-white">{selectedExpense.expenseType}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Submitted By:</span>
                  <span className="font-semibold text-slate-950 dark:text-white">{selectedExpense.submittedBy}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Voucher Amount:</span>
                  <span className="font-mono font-bold text-emerald-600 text-sm">{formatRM(selectedExpense.amount)}</span>
                </div>
              </div>

              {/* Input for comments */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {approvalAction === 'approved' ? 'Approval notes / audit logs' : 'rejection reason (required)'}
                </label>
                <textarea
                  value={approvalRemarks}
                  onChange={(e) => setApprovalRemarks(e.target.value)}
                  placeholder={approvalAction === 'approved' ? 'Add any approving notes or authorization records...' : 'State the reason for rejecting this submission (required)...'}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 outline-none text-xs focus:border-blue-500 min-h-[80px]"
                  required={approvalAction === 'rejected'}
                />
              </div>
            </div>

            {/* Footer Buttons */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex justify-end space-x-2">
              <button
                onClick={() => setIsApprovalModalOpen(false)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold rounded-xl"
              >
                Cancel
              </button>
              <button
                onClick={handleProcessApproval}
                disabled={submittingApproval || (approvalAction === 'rejected' && !approvalRemarks.trim())}
                className={`px-4 py-2 text-white font-semibold rounded-xl flex items-center space-x-1.5 cursor-pointer disabled:opacity-50 ${
                  approvalAction === 'approved' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {submittingApproval ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    {approvalAction === 'approved' ? <Check className="w-4 h-4" /> : <X className="w-4 h-4" />}
                    <span>Confirm {approvalAction === 'approved' ? 'Approval' : 'Rejection'}</span>
                  </>
                )}
              </button>
            </div>

          </div>
        </div>
      )}


      {/* ==================== ZOOM RECEIPT MODAL ==================== */}
      {zoomReceiptUrl && (
        <ReceiptViewerModal
          receiptUrl={zoomReceiptUrl}
          referenceNumber="Corporate Receipt Voucher"
          onClose={() => setZoomReceiptUrl(null)}
        />
      )}

    </div>
  );
}
