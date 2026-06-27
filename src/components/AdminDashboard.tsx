import React, { useState, useEffect } from 'react';
import { collection, getDocs, query, orderBy, limit, Timestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { Event, Vehicle, FuelRecord, Expense } from '../types';
import { seedDatabase } from '../utils';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { 
  Calendar, Car, Clipboard, DollarSign, ArrowUpRight, CheckCircle, Clock, 
  AlertTriangle, Database, Zap, RefreshCw, XCircle, Hash, Fuel, Layers, 
  Search, RotateCcw, Filter, User 
} from 'lucide-react';

interface AdminDashboardProps {
  userRole: 'admin' | 'manager' | 'viewer';
  onNavigateToTab: (tab: string) => void;
}

export default function AdminDashboard({ userRole, onNavigateToTab }: AdminDashboardProps) {
  const [records, setRecords] = useState<FuelRecord[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [seedSuccess, setSeedSuccess] = useState(false);

  // --- FILTER STATES ---
  const [selectedEvent, setSelectedEvent] = useState('all');
  const [selectedVehicle, setSelectedVehicle] = useState('all');
  const [selectedConvoy, setSelectedConvoy] = useState('all');
  const [selectedSubmitter, setSelectedSubmitter] = useState('all');
  const [searchSubmitter, setSearchSubmitter] = useState('');
  const [isSubmitterDropdownOpen, setIsSubmitterDropdownOpen] = useState(false);
  const [dateRangeOption, setDateRangeOption] = useState('This Month');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const recordsCol = collection(db, 'fuelRecords');
      const expensesCol = collection(db, 'expenses');
      const eventsCol = collection(db, 'events');
      const vehiclesCol = collection(db, 'vehicles');

      const [recordsSnap, expensesSnap, eventsSnap, vehiclesSnap] = await Promise.all([
        getDocs(recordsCol),
        getDocs(expensesCol),
        getDocs(eventsCol),
        getDocs(vehiclesCol)
      ]);

      const recordsList = recordsSnap.docs.map(d => ({ id: d.id, ...d.data() } as FuelRecord));
      const expensesList = expensesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Expense));
      const eventsList = eventsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Event));
      const vehiclesList = vehiclesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Vehicle));

      setRecords(recordsList);
      setExpenses(expensesList);
      setEvents(eventsList);
      setVehicles(vehiclesList);
    } catch (err) {
      console.error("Error loading dashboard data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSeed = async () => {
    setSeeding(true);
    const success = await seedDatabase();
    setSeeding(false);
    if (success) {
      setSeedSuccess(true);
      setTimeout(() => setSeedSuccess(false), 3000);
      loadData();
    }
  };

  // Convert firestore timestamp or object to JS Date
  const getRecordDate = (rec: FuelRecord) => {
    if (!rec.submissionDate) return new Date(0);
    if (typeof rec.submissionDate.toDate === 'function') {
      return rec.submissionDate.toDate();
    }
    if (rec.submissionDate.seconds) {
      return new Date(rec.submissionDate.seconds * 1000);
    }
    return new Date(rec.submissionDate);
  };

  // Helper function to resolve dynamic date ranges based on local clock
  const getStartAndEndDate = (option: string, customStart?: string, customEnd?: string) => {
    const now = new Date();
    let start = new Date();
    let end = new Date();
    
    // Clean hours for safe day boundary comparison
    now.setHours(23, 59, 59, 999);
    
    switch (option) {
      case 'Today':
        start.setHours(0, 0, 0, 0);
        end.setHours(23, 59, 59, 999);
        break;
      case 'Yesterday':
        start.setDate(now.getDate() - 1);
        start.setHours(0, 0, 0, 0);
        end.setDate(now.getDate() - 1);
        end.setHours(23, 59, 59, 999);
        break;
      case 'Last 7 Days':
        start.setDate(now.getDate() - 6);
        start.setHours(0, 0, 0, 0);
        end.setHours(23, 59, 59, 999);
        break;
      case 'Last 30 Days':
        start.setDate(now.getDate() - 29);
        start.setHours(0, 0, 0, 0);
        end.setHours(23, 59, 59, 999);
        break;
      case 'This Month':
        start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
        end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
        break;
      case 'Last Month':
        start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
        end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
        break;
      case 'This Year':
        start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
        end = new Date(now.getFullYear(), 12, 0, 23, 59, 59, 999);
        break;
      case 'Custom Range':
        if (customStart) {
          start = new Date(customStart);
          start.setHours(0, 0, 0, 0);
        } else {
          start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
        }
        if (customEnd) {
          end = new Date(customEnd);
          end.setHours(23, 59, 59, 999);
        } else {
          end = new Date();
          end.setHours(23, 59, 59, 999);
        }
        break;
      default:
        // default to "This Month"
        start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
        end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    }
    return { start, end };
  };

  // --- DYNAMIC OPTION EXTRACTIONS FOR FILTER DROPDOWNS ---
  const uniqueEvents = Array.from(new Set<string>([
    ...events.map(e => e.eventName),
    ...records.map(r => r.eventName)
  ].filter(Boolean))).sort();

  const uniqueVehicles = Array.from(new Set<string>([
    ...vehicles.map(v => `${v.vehicleName} (${v.plateNumber})`),
    ...records.map(r => r.vehicleName)
  ].filter(Boolean))).sort();

  const uniqueConvoys: string[] = Array.from(new Set<string>(
    records.map(r => r.convoyNumber !== undefined && r.convoyNumber !== null ? String(r.convoyNumber) : '').filter(Boolean)
  )).sort((a: string, b: string) => parseInt(a) - parseInt(b));

  const uniqueSubmitters: string[] = Array.from(new Set<string>(
    records.map(r => r.submittedBy).filter(Boolean)
  )).sort();

  const filteredSubmittersList = uniqueSubmitters.filter((s: string) => 
    s.toLowerCase().includes(searchSubmitter.toLowerCase())
  );

  // --- FILTER CRITERIA TRIGGER ---
  const filteredRecords = records.filter(rec => {
    // 1. Event filter
    if (selectedEvent !== 'all' && rec.eventName !== selectedEvent) {
      return false;
    }
    
    // 2. Vehicle filter
    if (selectedVehicle !== 'all' && rec.vehicleName !== selectedVehicle) {
      return false;
    }

    // 3. Convoy filter
    if (selectedConvoy !== 'all') {
      const convStr = rec.convoyNumber !== undefined && rec.convoyNumber !== null ? String(rec.convoyNumber) : '';
      if (convStr !== selectedConvoy) {
        return false;
      }
    }

    // 4. Submitter filter
    if (selectedSubmitter !== 'all' && rec.submittedBy !== selectedSubmitter) {
      return false;
    }

    // 5. Date filter
    const recDate = getRecordDate(rec);
    const { start, end } = getStartAndEndDate(dateRangeOption, customStartDate, customEndDate);
    if (recDate < start || recDate > end) {
      return false;
    }

    return true;
  });

  // --- RESET ALL FILTERS ACTION ---
  const handleResetFilters = () => {
    setSelectedEvent('all');
    setSelectedVehicle('all');
    setSelectedConvoy('all');
    setSelectedSubmitter('all');
    setSearchSubmitter('');
    setDateRangeOption('This Month');
    setCustomStartDate('');
    setCustomEndDate('');
  };

  // --- STATS CALCULATIONS ---
  const stats = {
    totalFuelRecords: filteredRecords.length,
    totalFuelExpenses: filteredRecords.reduce((sum, r) => sum + r.amountPaid, 0),
    totalEvents: new Set(filteredRecords.map(r => r.eventName).filter(Boolean)).size,
    totalVehicles: new Set(filteredRecords.map(r => r.vehicleName).filter(Boolean)).size,
    averageFuelCost: filteredRecords.length > 0 
      ? filteredRecords.reduce((sum, r) => sum + r.amountPaid, 0) / filteredRecords.length 
      : 0,
  };

  // --- CHART 1: MONTHLY FUEL SPENDING ---
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const monthlyDataMap: { [key: string]: number } = {};
  
  // Pre-populate with past 6 months to ensure a neat baseline flow
  const baseDate = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth() - i, 1);
    const label = `${monthNames[d.getMonth()]} ${d.getFullYear() % 100}`;
    monthlyDataMap[label] = 0;
  }

  // Populate actual expenditures from current filtered records
  filteredRecords.forEach(r => {
    const d = getRecordDate(r);
    const label = `${monthNames[d.getMonth()]} ${d.getFullYear() % 100}`;
    monthlyDataMap[label] = (monthlyDataMap[label] || 0) + r.amountPaid;
  });

  const monthlySpendingChartData = Object.keys(monthlyDataMap).map(key => ({
    name: key,
    amount: parseFloat(monthlyDataMap[key].toFixed(2))
  })).sort((a, b) => {
    const partsA = a.name.split(' ');
    const partsB = b.name.split(' ');
    const idxA = monthNames.indexOf(partsA[0]);
    const idxB = monthNames.indexOf(partsB[0]);
    const yrA = parseInt(partsA[1]);
    const yrB = parseInt(partsB[1]);
    return (yrA * 12 + idxA) - (yrB * 12 + idxB);
  });

  // --- CHART 2: FUEL SPENDING BY EVENT ---
  const eventSpendingMap: { [key: string]: number } = {};
  filteredRecords.forEach(r => {
    const evName = r.eventName || 'Other';
    eventSpendingMap[evName] = (eventSpendingMap[evName] || 0) + r.amountPaid;
  });

  const COLORS = ['#2563EB', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4'];

  const eventChartData = Object.keys(eventSpendingMap).map(key => ({
    name: key.length > 20 ? key.substring(0, 20) + '...' : key,
    value: parseFloat(eventSpendingMap[key].toFixed(2))
  })).sort((a, b) => b.value - a.value).slice(0, 5); // top 5

  // --- CHART 3: FUEL SPENDING BY VEHICLE ---
  const vehicleSpendingMap: { [key: string]: number } = {};
  filteredRecords.forEach(r => {
    const vhName = r.vehicleName || 'Other';
    vehicleSpendingMap[vhName] = (vehicleSpendingMap[vhName] || 0) + r.amountPaid;
  });

  const vehicleChartData = Object.keys(vehicleSpendingMap).map(key => ({
    name: key.length > 18 ? key.substring(0, 18) + '...' : key,
    value: parseFloat(vehicleSpendingMap[key].toFixed(2))
  })).sort((a, b) => b.value - a.value).slice(0, 5); // top 5

  // --- CHART 4: FUEL SPENDING BY CONVOY GROUP ---
  const convoySpendingMap: { [key: string]: number } = {};
  filteredRecords.forEach(r => {
    const convoyName = r.convoyNumber !== undefined && r.convoyNumber !== null ? `Convoy ${r.convoyNumber}` : 'No Convoy';
    convoySpendingMap[convoyName] = (convoySpendingMap[convoyName] || 0) + r.amountPaid;
  });

  const convoyChartData = Object.keys(convoySpendingMap).map(key => ({
    name: key,
    amount: parseFloat(convoySpendingMap[key].toFixed(2))
  })).sort((a, b) => b.amount - a.amount);

  // --- RECENT 10 RECORDS FOR FILTERED VIEW ---
  const tableRecords = [...filteredRecords]
    .sort((a, b) => getRecordDate(b).getTime() - getRecordDate(a).getTime())
    .slice(0, 10);

  const formatRM = (val: number) => {
    return new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR' }).format(val);
  };

  const formatTableDate = (date: Date) => {
    if (date.getTime() === 0) return 'N/A';
    return date.toLocaleDateString('en-MY', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  const isDatabaseEmpty = events.length === 0 && vehicles.length === 0;

  return (
    <div className="space-y-6">
      
      {/* Alert Seeder for empty state */}
      {isDatabaseEmpty && !loading && (
        <div className="bg-gradient-to-r from-amber-500 to-orange-600 rounded-2xl p-5 text-white flex flex-col sm:flex-row justify-between items-start sm:items-center space-y-3 sm:space-y-0 shadow-lg shadow-amber-500/10 animate-fade-in">
          <div className="flex items-start space-x-3">
            <div className="bg-white/15 p-2 rounded-xl mt-0.5">
              <Database className="w-5 h-5 text-white animate-pulse" />
            </div>
            <div>
              <h3 className="font-bold font-display text-base">Empty Database Detected</h3>
              <p className="text-xs text-amber-100 max-w-md">Get started instantly by seeding high-quality demo events, vehicles, and historical records into Firestore.</p>
            </div>
          </div>
          <button
            onClick={handleSeed}
            disabled={seeding}
            className="bg-white hover:bg-slate-50 text-slate-900 font-bold text-xs py-2 px-4 rounded-xl shadow-sm transition-all flex items-center space-x-1.5 shrink-0 cursor-pointer"
          >
            {seeding ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Seeding...</span>
              </>
            ) : (
              <>
                <Zap className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                <span>Seed Database</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Dynamic Filters Panel */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center space-x-2">
            <Filter className="w-4 h-4 text-purple-500" />
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300 font-mono">Interactive Filters</h3>
          </div>
          <button
            onClick={handleResetFilters}
            className="text-xs font-semibold text-rose-500 hover:text-rose-600 transition-colors flex items-center space-x-1 hover:underline cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Filters</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          {/* 1. Event Dropdown */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5 font-mono">
              Event
            </label>
            <select
              value={selectedEvent}
              onChange={(e) => setSelectedEvent(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850 px-3.5 py-2.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer font-medium"
            >
              <option value="all">All Events</option>
              {uniqueEvents.map(ev => (
                <option key={ev} value={ev}>{ev}</option>
              ))}
            </select>
          </div>

          {/* 2. Vehicle Dropdown */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5 font-mono">
              Vehicle
            </label>
            <select
              value={selectedVehicle}
              onChange={(e) => setSelectedVehicle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850 px-3.5 py-2.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer font-medium"
            >
              <option value="all">All Vehicles</option>
              {uniqueVehicles.map(v => (
                <option key={v} value={v}>{v}</option>
              ))}
            </select>
          </div>

          {/* 3. Convoy Dropdown */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5 font-mono">
              Convoy Group
            </label>
            <select
              value={selectedConvoy}
              onChange={(e) => setSelectedConvoy(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850 px-3.5 py-2.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer font-medium"
            >
              <option value="all">All Convoys</option>
              {uniqueConvoys.map(conv => (
                <option key={conv} value={conv}>Convoy {conv}</option>
              ))}
            </select>
          </div>

          {/* 4. Submitted By Searchable Dropdown */}
          <div className="relative">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5 font-mono">
              Submitted By
            </label>
            <button
              type="button"
              onClick={() => setIsSubmitterDropdownOpen(!isSubmitterDropdownOpen)}
              className="w-full flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850 px-3.5 py-2.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer font-medium"
            >
              <span className="truncate">{selectedSubmitter === 'all' ? 'All Submitters' : selectedSubmitter}</span>
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>
            {isSubmitterDropdownOpen && (
              <>
                <div 
                  className="fixed inset-0 z-20 cursor-default" 
                  onClick={() => setIsSubmitterDropdownOpen(false)}
                />
                <div className="absolute z-30 mt-1 w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-2 space-y-2 animate-scale-in">
                  <input
                    type="text"
                    placeholder="Search submitters..."
                    value={searchSubmitter}
                    onChange={(e) => setSearchSubmitter(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-lg text-xs dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                    autoFocus
                  />
                  <div className="max-h-40 overflow-y-auto divide-y divide-slate-50 dark:divide-slate-800 font-medium">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSubmitter('all');
                        setIsSubmitterDropdownOpen(false);
                      }}
                      className="w-full text-left px-2.5 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-850 text-xs text-slate-700 dark:text-slate-300 rounded-md"
                    >
                      All Submitters
                    </button>
                    {filteredSubmittersList.length === 0 ? (
                      <div className="text-[10px] text-slate-400 p-2 text-center">No submitters match search</div>
                    ) : (
                      filteredSubmittersList.map(s => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => {
                            setSelectedSubmitter(s);
                            setIsSubmitterDropdownOpen(false);
                          }}
                          className="w-full text-left px-2.5 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-850 text-xs text-slate-700 dark:text-slate-300 rounded-md truncate"
                        >
                          {s}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* 5. Date Range Dropdown */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5 font-mono">
              Date Range
            </label>
            <select
              value={dateRangeOption}
              onChange={(e) => setDateRangeOption(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850 px-3.5 py-2.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer font-medium"
            >
              <option value="Today">Today</option>
              <option value="Yesterday">Yesterday</option>
              <option value="Last 7 Days">Last 7 Days</option>
              <option value="Last 30 Days">Last 30 Days</option>
              <option value="This Month">This Month</option>
              <option value="Last Month">Last Month</option>
              <option value="This Year">This Year</option>
              <option value="Custom Range">Custom Range</option>
            </select>
          </div>
        </div>

        {/* Custom Range date inputs */}
        {dateRangeOption === 'Custom Range' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-850 border border-slate-150 dark:border-slate-800 max-w-md animate-fade-in">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5 font-mono">
                Start Date
              </label>
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-850 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5 font-mono">
                End Date
              </label>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-850 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              />
            </div>
          </div>
        )}
      </div>

      {/* Stats Summary Cards (Exactly 5 cards requested) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Card 1: Total Fuel Expenses */}
        <div className="bg-white dark:bg-slate-900 p-4.5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 font-mono">Total Fuel Expenses</span>
            <span className="bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 p-1.5 rounded-lg shrink-0"><DollarSign className="w-4 h-4" /></span>
          </div>
          <div className="mt-4">
            <h4 className="text-lg font-bold font-display dark:text-white truncate">{formatRM(stats.totalFuelExpenses)}</h4>
            <p className="text-[10px] text-slate-400 mt-1">Sum of filtered spending</p>
          </div>
        </div>

        {/* Card 2: Total Fuel Records */}
        <div className="bg-white dark:bg-slate-900 p-4.5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 font-mono">Total Fuel Records</span>
            <span className="bg-blue-50 dark:bg-blue-950/40 text-blue-600 p-1.5 rounded-lg shrink-0"><Clipboard className="w-4 h-4" /></span>
          </div>
          <div className="mt-4">
            <h4 className="text-lg font-bold font-display dark:text-white truncate">{stats.totalFuelRecords}</h4>
            <p className="text-[10px] text-slate-400 mt-1">Submitted records</p>
          </div>
        </div>

        {/* Card 3: Total Events */}
        <div className="bg-white dark:bg-slate-900 p-4.5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400 font-mono">Total Events</span>
            <span className="bg-purple-50 dark:bg-purple-950/40 text-purple-600 p-1.5 rounded-lg shrink-0"><Calendar className="w-4 h-4" /></span>
          </div>
          <div className="mt-4">
            <h4 className="text-lg font-bold font-display dark:text-white truncate">{stats.totalEvents}</h4>
            <p className="text-[10px] text-slate-400 mt-1">Unique active events</p>
          </div>
        </div>

        {/* Card 4: Total Vehicles */}
        <div className="bg-white dark:bg-slate-900 p-4.5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 font-mono">Total Vehicles</span>
            <span className="bg-amber-50 dark:bg-amber-950/40 text-amber-600 p-1.5 rounded-lg shrink-0"><Car className="w-4 h-4" /></span>
          </div>
          <div className="mt-4">
            <h4 className="text-lg font-bold font-display dark:text-white truncate">{stats.totalVehicles}</h4>
            <p className="text-[10px] text-slate-400 mt-1">Unique active vehicles</p>
          </div>
        </div>

        {/* Card 5: Average Fuel Cost per Submission */}
        <div className="bg-white dark:bg-slate-900 p-4.5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 font-mono">Average Fuel Cost</span>
            <span className="bg-rose-50 dark:bg-rose-950/40 text-rose-600 p-1.5 rounded-lg shrink-0"><Fuel className="w-4 h-4" /></span>
          </div>
          <div className="mt-4">
            <h4 className="text-lg font-bold font-display dark:text-white truncate">{formatRM(stats.averageFuelCost)}</h4>
            <p className="text-[10px] text-slate-400 mt-1">Avg cost per transaction</p>
          </div>
        </div>
      </div>

      {/* Charts Grid Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Chart 1: Monthly spending bar chart */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm lg:col-span-2">
          <h3 className="text-sm font-bold font-display uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-4">Monthly Fuel Spending (RM)</h3>
          <div className="h-64">
            {stats.totalFuelRecords === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">No fuel expenses to visualize.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlySpendingChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" className="dark:hidden" />
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#1E293B" className="hidden dark:block" />
                  <XAxis dataKey="name" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis fontSize={10} tickLine={false} axisLine={false} />
                  <Tooltip 
                    contentStyle={{ borderRadius: '12px', fontSize: '11px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.05)' }} 
                    formatter={(val) => [`RM ${val}`, 'Spending']}
                  />
                  <Bar dataKey="amount" fill="#3B82F6" radius={[4, 4, 0, 0]} barSize={28} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Chart 2: Spending by event pie chart */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold font-display uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-4">Fuel Spending by Event</h3>
            <div className="h-44 relative flex items-center justify-center">
              {eventChartData.length === 0 ? (
                <div className="text-xs text-slate-400">No event expenses to visualize.</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={eventChartData}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={75}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {eventChartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val) => [`RM ${val}`, '']} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
          
          {/* Legend */}
          <div className="mt-4 space-y-1.5 max-h-24 overflow-y-auto pr-1">
            {eventChartData.map((item, idx) => (
              <div key={item.name} className="flex justify-between items-center text-xs">
                <div className="flex items-center space-x-2 truncate">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: COLORS[idx % COLORS.length] }}></span>
                  <span className="text-slate-600 dark:text-slate-400 truncate max-w-[120px]">{item.name}</span>
                </div>
                <span className="font-semibold text-slate-800 dark:text-slate-200">{formatRM(item.value)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Charts Grid Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Chart 3: Spending by vehicle pie chart */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold font-display uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-4">Fuel Spending by Vehicle</h3>
            <div className="h-44 relative flex items-center justify-center">
              {vehicleChartData.length === 0 ? (
                <div className="text-xs text-slate-400">No vehicle expenses to visualize.</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={vehicleChartData}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={75}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {vehicleChartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[(index + 2) % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val) => [`RM ${val}`, '']} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
          
          {/* Legend */}
          <div className="mt-4 space-y-1.5 max-h-24 overflow-y-auto pr-1">
            {vehicleChartData.map((item, idx) => (
              <div key={item.name} className="flex justify-between items-center text-xs">
                <div className="flex items-center space-x-2 truncate">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: COLORS[(idx + 2) % COLORS.length] }}></span>
                  <span className="text-slate-600 dark:text-slate-400 truncate max-w-[120px]">{item.name}</span>
                </div>
                <span className="font-semibold text-slate-800 dark:text-slate-200">{formatRM(item.value)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Chart 4: Fuel spending by Convoy Group */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm lg:col-span-2 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold font-display uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-4 flex items-center space-x-1.5">
              <Hash className="w-4 h-4 text-purple-500" />
              <span>Fuel Spending by Convoy Group</span>
            </h3>
            
            <div className="h-64">
              {convoyChartData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">No convoy fuel records to visualize.</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={convoyChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" className="dark:hidden" />
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#1E293B" className="hidden dark:block" />
                    <XAxis dataKey="name" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis fontSize={10} tickLine={false} axisLine={false} />
                    <Tooltip 
                      contentStyle={{ borderRadius: '12px', fontSize: '11px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.05)' }} 
                      formatter={(val) => [`RM ${val}`, 'Spending']}
                    />
                    <Bar dataKey="amount" fill="#8B5CF6" radius={[4, 4, 0, 0]} barSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Fuel Records (Responsive, structured Table) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
          <div>
            <h3 className="text-sm font-bold font-display uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center space-x-1.5">
              <Clipboard className="w-4 h-4 text-blue-500" />
              <span>Recent Fuel Records</span>
            </h3>
            <p className="text-[10px] text-slate-400 mt-0.5">Showing the latest 10 submissions matching current filters</p>
          </div>
          <button
            onClick={() => onNavigateToTab('fuel')}
            className="self-start sm:self-center text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center space-x-0.5"
          >
            <span>View all records</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {tableRecords.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-400">
            No fuel records found matching the current filter options.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/75 dark:bg-slate-850/50 border-b border-slate-150 dark:border-slate-800 font-bold text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 px-5 font-mono text-[10px] uppercase tracking-wider">Date</th>
                  <th className="py-3.5 px-5 font-mono text-[10px] uppercase tracking-wider">Event</th>
                  <th className="py-3.5 px-5 font-mono text-[10px] uppercase tracking-wider">Convoy Group</th>
                  <th className="py-3.5 px-5 font-mono text-[10px] uppercase tracking-wider">Vehicle</th>
                  <th className="py-3.5 px-5 font-mono text-[10px] uppercase tracking-wider">Submitted By</th>
                  <th className="py-3.5 px-5 font-mono text-[10px] uppercase tracking-wider text-right">Amount Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {tableRecords.map((rec) => {
                  const date = getRecordDate(rec);
                  const convoyText = rec.convoyNumber !== undefined && rec.convoyNumber !== null ? `Convoy ${rec.convoyNumber}` : 'N/A';
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-850/20 transition-colors">
                      <td className="py-3.5 px-5 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatTableDate(date)}
                      </td>
                      <td className="py-3.5 px-5 font-semibold text-slate-800 dark:text-slate-200">
                        {rec.eventName || 'N/A'}
                      </td>
                      <td className="py-3.5 px-5">
                        {rec.convoyNumber !== undefined && rec.convoyNumber !== null ? (
                          <span className="bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 py-0.5 px-2 rounded-md font-bold text-[10px] font-mono">
                            {convoyText}
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500 font-mono">-</span>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-slate-600 dark:text-slate-400 font-medium whitespace-nowrap">
                        {rec.vehicleName || 'N/A'}
                      </td>
                      <td className="py-3.5 px-5 text-slate-600 dark:text-slate-400">
                        {rec.submittedBy || 'N/A'}
                      </td>
                      <td className="py-3.5 px-5 text-right font-bold text-slate-800 dark:text-slate-100 font-mono whitespace-nowrap">
                        {formatRM(rec.amountPaid)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </div>
  );
}
