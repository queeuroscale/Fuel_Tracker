import React, { useState, useEffect } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { AuditLog } from '../types';
import { 
  Search, Filter, History, Calendar, User, Info, Loader2, RefreshCw, 
  Tag, ShieldAlert, LogIn, LogOut, Trash2, Edit3, PlusCircle, Download
} from 'lucide-react';

interface AuditLogManagerProps {
  currentUser: { email: string; role: 'admin' | 'manager' | 'viewer'; fullName?: string; isBypass?: boolean } | null;
}

export default function AuditLogManager({ currentUser }: AuditLogManagerProps) {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('all');

  // Load audit logs
  const loadLogs = async () => {
    setLoading(true);
    try {
      const logsCol = collection(db, 'auditLogs');
      const snap = await getDocs(logsCol);
      const list = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as AuditLog));
      
      // Fail-safe client-side sorting by timestamp descending (latest logs first)
      list.sort((a, b) => {
        const timeA = a.timestamp?.seconds || (a.timestamp instanceof Date ? a.timestamp.getTime() / 1000 : 0);
        const timeB = b.timestamp?.seconds || (b.timestamp instanceof Date ? b.timestamp.getTime() / 1000 : 0);
        return timeB - timeA;
      });

      setLogs(list);
    } catch (err) {
      console.error("Failed to load audit logs:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  const formatTimestamp = (ts: any) => {
    if (!ts) return 'N/A';
    let date: Date;
    if (typeof ts.toDate === 'function') {
      date = ts.toDate();
    } else if (ts.seconds) {
      date = new Date(ts.seconds * 1000);
    } else {
      date = new Date(ts);
    }

    return date.toLocaleDateString('en-MY', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  };

  // Extract unique action values for the filter dropdown
  const actionOptions = Array.from(new Set(logs.map(l => l.action).filter(Boolean)));

  // Filter logs based on search query and action dropdown
  const filteredLogs = logs.filter(log => {
    const searchLower = search.toLowerCase().trim();
    const actionMatch = actionFilter === 'all' || log.action === actionFilter;
    
    const userEmail = (log.performedByEmail || log.userId || '').toLowerCase();
    const userName = (log.performedBy || '').toLowerCase();
    const details = (log.details || '').toLowerCase();
    const refNum = (log.referenceNumber || '').toLowerCase();
    const actionText = (log.action || '').toLowerCase();
    const moduleText = (log.module || '').toLowerCase();

    const searchMatch = !searchLower || 
      userEmail.includes(searchLower) ||
      userName.includes(searchLower) ||
      details.includes(searchLower) ||
      refNum.includes(searchLower) ||
      actionText.includes(searchLower) ||
      moduleText.includes(searchLower);

    return actionMatch && searchMatch;
  });

  const getActionBadge = (action: string) => {
    const act = action ? action.toLowerCase() : '';
    if (act.includes('delete')) {
      return (
        <span className="inline-flex items-center space-x-1.5 text-[10px] font-bold font-mono px-2.5 py-1 rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/20 dark:text-rose-400 border border-rose-100/30">
          <Trash2 className="w-3 h-3" />
          <span>{action}</span>
        </span>
      );
    }
    if (act.includes('login') || act.includes('password')) {
      return (
        <span className="inline-flex items-center space-x-1.5 text-[10px] font-bold font-mono px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/20 dark:text-emerald-400 border border-emerald-100/30">
          <LogIn className="w-3 h-3" />
          <span>{action}</span>
        </span>
      );
    }
    if (act.includes('logout')) {
      return (
        <span className="inline-flex items-center space-x-1.5 text-[10px] font-bold font-mono px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-200/30">
          <LogOut className="w-3 h-3" />
          <span>{action}</span>
        </span>
      );
    }
    if (act.includes('create') || act.includes('submit')) {
      return (
        <span className="inline-flex items-center space-x-1.5 text-[10px] font-bold font-mono px-2.5 py-1 rounded-full bg-blue-50 text-blue-600 dark:bg-blue-950/20 dark:text-blue-400 border border-blue-100/30">
          <PlusCircle className="w-3 h-3" />
          <span>{action}</span>
        </span>
      );
    }
    if (act.includes('update') || act.includes('edit')) {
      return (
        <span className="inline-flex items-center space-x-1.5 text-[10px] font-bold font-mono px-2.5 py-1 rounded-full bg-amber-50 text-amber-600 dark:bg-amber-950/20 dark:text-amber-400 border border-amber-100/30">
          <Edit3 className="w-3 h-3" />
          <span>{action}</span>
        </span>
      );
    }
    if (act.includes('export')) {
      return (
        <span className="inline-flex items-center space-x-1.5 text-[10px] font-bold font-mono px-2.5 py-1 rounded-full bg-purple-50 text-purple-600 dark:bg-purple-950/20 dark:text-purple-400 border border-purple-100/30">
          <Download className="w-3 h-3" />
          <span>{action}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center space-x-1.5 text-[10px] font-bold font-mono px-2.5 py-1 rounded-full bg-slate-50 text-slate-600 dark:bg-slate-850 dark:text-slate-300 border border-slate-200/30">
        <Tag className="w-3 h-3" />
        <span>{action || 'General'}</span>
      </span>
    );
  };

  return (
    <div className="space-y-6 select-none animate-fade-in" id="audit-logs-workspace">
      
      {/* Header and Sync controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold font-display tracking-tight text-slate-900 dark:text-white flex items-center space-x-2.5">
            <History className="w-6 h-6 text-purple-500 shrink-0" />
            <span>Security Audit Log Trail</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Permanent system-wide trace tracking resource deletions, credential updates, logins, and data management.
          </p>
        </div>

        <button
          onClick={loadLogs}
          disabled={loading}
          className="self-start sm:self-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-850 text-slate-700 dark:text-slate-200 px-3 py-2 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition-all shadow-sm active:scale-95 cursor-pointer"
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-500" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
          )}
          <span>Refresh Audit Logs</span>
        </button>
      </div>

      {/* Quick Alert on Accountability */}
      <div className="bg-purple-50/50 dark:bg-purple-950/10 border border-purple-100 dark:border-purple-900/40 rounded-2xl p-4 flex items-start space-x-3 text-purple-800 dark:text-purple-300">
        <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-purple-500" />
        <div className="text-xs leading-relaxed">
          <p className="font-bold">Compliance Directive & Immutability</p>
          <p className="mt-0.5 opacity-90">
            For audit traceability, deleted fuel submissions are permanently archived in these secure logs with full author attribution, original reference tags, and precise delete justification reasons.
          </p>
        </div>
      </div>

      {/* Filtering Actions Toolbar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-100 dark:border-slate-800 shadow-sm flex flex-col md:flex-row gap-4">
        
        {/* Search Input Box */}
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by action, user, record reference, or trace remarks..."
            className="w-full bg-slate-50 dark:bg-slate-850 border border-slate-100 dark:border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 dark:text-white"
          />
        </div>

        {/* Action Type Dropdown */}
        <div className="w-full md:w-64 flex items-center space-x-2 shrink-0">
          <Filter className="w-4 h-4 text-slate-400 shrink-0" />
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="w-full bg-slate-50 dark:bg-slate-850 border border-slate-100 dark:border-slate-800 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 dark:text-white"
          >
            <option value="all">📝 All Registered Actions</option>
            {actionOptions.map(opt => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Audit Trail List */}
      {loading ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-150 dark:border-slate-800 p-16 text-center">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-purple-500" />
          <p className="text-xs text-slate-400 mt-3 font-mono tracking-wider uppercase">Loading Audit Logs from Secure Vault...</p>
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-150 dark:border-slate-800 p-12 text-center text-slate-500">
          <Info className="w-8 h-8 mx-auto text-slate-350 dark:text-slate-600 mb-2" />
          <p className="text-sm font-semibold">No audit log records found</p>
          <p className="text-xs text-slate-400 mt-1">Try adjusting your filters or search query terms.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="text-[10px] text-slate-400 font-mono flex justify-between px-1">
            <span>SHOWING {filteredLogs.length} LOG TRACES</span>
            <span>SYSTEM ZONE: UTC</span>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-150 dark:border-slate-800 overflow-hidden shadow-sm">
            
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/75 dark:bg-slate-850/50 border-b border-slate-100 dark:border-slate-800 font-bold text-slate-600 dark:text-slate-300">
                    <th className="py-3 px-4 font-mono text-[10px] uppercase tracking-wider w-48">Date & Time</th>
                    <th className="py-3 px-4 font-mono text-[10px] uppercase tracking-wider w-44">Performed By</th>
                    <th className="py-3 px-4 font-mono text-[10px] uppercase tracking-wider w-40">Action</th>
                    <th className="py-3 px-4 font-mono text-[10px] uppercase tracking-wider w-36">Module</th>
                    <th className="py-3 px-4 font-mono text-[10px] uppercase tracking-wider w-36">Record Ref</th>
                    <th className="py-3 px-4 font-mono text-[10px] uppercase tracking-wider">Details / Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredLogs.map((log) => {
                    const performer = log.performedBy || log.userId || 'System';
                    const email = log.performedByEmail || (log.userId && log.userId.includes('@') ? log.userId : '');
                    
                    return (
                      <tr key={log.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-850/20 transition-colors">
                        <td className="py-3.5 px-4 font-mono text-slate-500 dark:text-slate-400 shrink-0 whitespace-nowrap">
                          <div className="flex items-center space-x-2">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            <span>{formatTimestamp(log.timestamp)}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-800 dark:text-slate-100 truncate max-w-[160px]" title={performer}>
                            {performer}
                          </div>
                          {email && (
                            <div className="text-[10px] font-mono text-slate-400 truncate max-w-[160px]" title={email}>
                              {email}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          {getActionBadge(log.action)}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 font-medium whitespace-nowrap">
                          {log.module || 'System Auth'}
                        </td>
                        <td className="py-3.5 px-4">
                          {log.referenceNumber ? (
                            <span className="bg-slate-100 dark:bg-slate-800 py-0.5 px-2 rounded-md font-bold text-[10px] font-mono text-slate-600 dark:text-slate-300">
                              {log.referenceNumber}
                            </span>
                          ) : (
                            <span className="text-slate-400 font-mono text-[10px]">-</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="text-slate-600 dark:text-slate-350 max-w-sm lg:max-w-md break-words font-medium leading-relaxed">
                            {log.details}
                          </div>
                          {log.deleteReason && (
                            <div className="mt-1.5 p-2 bg-rose-50/30 dark:bg-rose-950/10 border border-rose-150/30 dark:border-rose-900/40 rounded-xl text-[11px] text-rose-700 dark:text-rose-300">
                              <span className="font-bold">Reason:</span> {log.deleteReason}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards Grid Layout */}
            <div className="block md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {filteredLogs.map((log) => {
                const performer = log.performedBy || log.userId || 'System';
                const email = log.performedByEmail || (log.userId && log.userId.includes('@') ? log.userId : '');
                
                return (
                  <div key={log.id} className="p-4 space-y-3 hover:bg-slate-50/40 dark:hover:bg-slate-850/20">
                    
                    {/* Timestamp & Module Header */}
                    <div className="flex justify-between items-center text-[10px] text-slate-400 font-mono">
                      <div className="flex items-center space-x-1">
                        <Calendar className="w-3 h-3" />
                        <span>{formatTimestamp(log.timestamp)}</span>
                      </div>
                      <span className="uppercase bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded font-bold">
                        {log.module || 'System'}
                      </span>
                    </div>

                    {/* Performer Card */}
                    <div className="flex items-start space-x-2.5">
                      <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                        <User className="w-4 h-4" />
                      </div>
                      <div className="truncate">
                        <span className="block font-bold text-slate-800 dark:text-slate-100 text-xs truncate">{performer}</span>
                        {email && <span className="block text-[10px] font-mono text-slate-400 truncate">{email}</span>}
                      </div>
                    </div>

                    {/* Action & Ref */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {getActionBadge(log.action)}
                      {log.referenceNumber && (
                        <span className="bg-slate-100 dark:bg-slate-800 py-0.5 px-2 rounded-md font-bold text-[9px] font-mono text-slate-600 dark:text-slate-300">
                          {log.referenceNumber}
                        </span>
                      )}
                    </div>

                    {/* Details Remarks box */}
                    <div className="text-slate-600 dark:text-slate-350 text-xs leading-relaxed bg-slate-50/50 dark:bg-slate-850/30 p-2.5 rounded-xl border border-slate-100/50 dark:border-slate-850">
                      {log.details}
                      {log.deleteReason && (
                        <div className="mt-2 p-2 bg-rose-50/20 dark:bg-rose-950/10 border border-rose-150/20 dark:border-rose-900/40 rounded-xl text-[10px] text-rose-700 dark:text-rose-400">
                          <span className="font-bold">Reason:</span> {log.deleteReason}
                        </div>
                      )}
                    </div>

                  </div>
                );
              })}
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
