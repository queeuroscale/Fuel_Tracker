import React, { useState, useEffect } from 'react';
import { collection, getDocs, doc, setDoc, deleteDoc, Timestamp, addDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Event } from '../types';
import { Plus, Search, Calendar, MapPin, Edit2, Trash2, X, AlertCircle, Sparkles, Loader2, Filter } from 'lucide-react';

interface EventManagerProps {
  userRole: 'admin' | 'manager';
}

export default function EventManager({ userRole }: EventManagerProps) {
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Form states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Form inputs
  const [eventName, setEventName] = useState('');
  const [clientName, setClientName] = useState('');
  const [location, setLocation] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [status, setStatus] = useState<'upcoming' | 'active' | 'completed' | 'cancelled'>('upcoming');

  const loadEvents = async () => {
    setLoading(true);
    try {
      const col = collection(db, 'events');
      const snap = await getDocs(col);
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as Event));
      setEvents(list);
    } catch (err) {
      console.error("Failed to load events:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEvents();
  }, []);

  const openAddModal = () => {
    setEditingEventId(null);
    setEventName('');
    setClientName('');
    setLocation('');
    setStartDate('');
    setEndDate('');
    setStatus('upcoming');
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (ev: Event) => {
    setEditingEventId(ev.id);
    setEventName(ev.eventName);
    setClientName(ev.clientName);
    setLocation(ev.location);
    setStartDate(ev.startDate);
    setEndDate(ev.endDate);
    setStatus(ev.status);
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!eventName.trim()) return setFormError('Event Name is required.');
    if (!clientName.trim()) return setFormError('Client Name is required.');
    if (!location.trim()) return setFormError('Location is required.');
    if (!startDate) return setFormError('Start date is required.');
    if (!endDate) return setFormError('End date is required.');
    if (new Date(startDate) > new Date(endDate)) {
      return setFormError('Start date cannot be after the end date.');
    }

    setSubmitting(true);
    try {
      // Generate standard ID
      const id = editingEventId || eventName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const eventData = {
        eventName: eventName.trim(),
        clientName: clientName.trim(),
        location: location.trim(),
        startDate,
        endDate,
        status
      };

      const path = 'events';
      try {
        await setDoc(doc(db, path, id), eventData);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }

      // Audit Log
      await addDoc(collection(db, 'auditLogs'), {
        action: editingEventId ? 'Event Updated' : 'Event Created',
        timestamp: Timestamp.now(),
        userId: userRole === 'admin' ? 'demo-admin' : 'demo-manager',
        details: `Event "${eventName}" was ${editingEventId ? 'updated' : 'created'}.`
      });

      setIsModalOpen(false);
      loadEvents();
    } catch (err: any) {
      console.error(err);
      setFormError(err?.message || 'Error saving event.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Are you sure you want to delete the event: "${name}"?`)) return;

    try {
      const path = `events/${id}`;
      try {
        await deleteDoc(doc(db, 'events', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }

      await addDoc(collection(db, 'auditLogs'), {
        action: 'Event Deleted',
        timestamp: Timestamp.now(),
        userId: 'admin',
        details: `Event "${name}" was deleted.`
      });

      loadEvents();
    } catch (err) {
      console.error(err);
      alert('Error deleting event: Unauthorized or connection lost.');
    }
  };

  const filteredEvents = events.filter(e => {
    const matchesSearch = e.eventName.toLowerCase().includes(search.toLowerCase()) || 
                          e.clientName.toLowerCase().includes(search.toLowerCase()) || 
                          e.location.toLowerCase().includes(search.toLowerCase());
    const matchesFilter = statusFilter === 'all' || e.status === statusFilter;
    return matchesSearch && matchesFilter;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center space-y-3 sm:space-y-0">
        <div>
          <h2 className="text-xl font-bold font-display dark:text-white">Event Management</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Add, configure, and manage event operations for fuel assignments.</p>
        </div>
        
        {userRole === 'admin' && (
          <button
            onClick={openAddModal}
            className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs py-2 px-4 rounded-xl shadow-md shadow-blue-500/10 flex items-center space-x-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create New Event</span>
          </button>
        )}
      </div>

      {/* Filter and Search rail */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-3 w-4.5 h-4.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search events, clients, locations..."
            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl pl-10 pr-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
          />
        </div>

        <div className="flex space-x-2 shrink-0">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white font-medium"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="upcoming">Upcoming</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {/* Grid List */}
      {loading ? (
        <div className="py-24 flex justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center text-xs text-slate-400">
          No events found matching your search. Create one to begin.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredEvents.map(ev => {
            const isCompleted = ev.status === 'completed';
            const isCancelled = ev.status === 'cancelled';
            const isActive = ev.status === 'active';
            const isUpcoming = ev.status === 'upcoming';

            return (
              <div 
                key={ev.id} 
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col justify-between hover:shadow-md transition-all duration-200"
              >
                <div className="p-5 space-y-4">
                  {/* Title and Status */}
                  <div className="flex justify-between items-start space-x-2">
                    <h3 className="font-bold font-display text-sm text-slate-800 dark:text-white leading-tight">{ev.eventName}</h3>
                    
                    {/* Status Badges */}
                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider shrink-0 font-mono ${
                      isActive ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400' :
                      isUpcoming ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400' :
                      isCompleted ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400' :
                      'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400'
                    }`}>
                      {ev.status}
                    </span>
                  </div>

                  {/* Client & Metadata */}
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center text-slate-500 dark:text-slate-400 space-x-2">
                      <Sparkles className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                      <span>Client: <strong className="text-slate-700 dark:text-slate-300">{ev.clientName}</strong></span>
                    </div>

                    <div className="flex items-start text-slate-500 dark:text-slate-400 space-x-2">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span className="line-clamp-1">{ev.location}</span>
                    </div>

                    <div className="flex items-center text-slate-500 dark:text-slate-400 space-x-2">
                      <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{ev.startDate} to {ev.endDate}</span>
                    </div>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="px-5 py-3 border-t border-slate-50 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 flex justify-between items-center text-xs">
                  <span className="text-[10px] text-slate-400 font-mono">ID: {ev.id}</span>
                  
                  {userRole === 'admin' && (
                    <div className="flex space-x-2.5">
                      <button 
                        onClick={() => openEditModal(ev)}
                        className="text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 cursor-pointer p-1"
                        title="Edit Event"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button 
                        onClick={() => handleDelete(ev.id, ev.eventName)}
                        className="text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 cursor-pointer p-1"
                        title="Delete Event"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Slide-over Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
          {/* Backdrop */}
          <div 
            onClick={() => setIsModalOpen(false)}
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity"
          ></div>

          {/* Modal content */}
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col justify-between transform transition-transform duration-300">
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-800/20">
              <h3 className="font-bold font-display text-slate-900 dark:text-white">
                {editingEventId ? 'Edit Event Details' : 'Create Corporate Event'}
              </h3>
              <button 
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
              {formError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-100 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs rounded-xl flex items-center space-x-1.5">
                  <AlertCircle className="w-4.5 h-4.5 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Event Name */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Event Name</label>
                <input
                  type="text"
                  required
                  value={eventName}
                  onChange={(e) => setEventName(e.target.value)}
                  placeholder="e.g. Kuala Lumpur Grand Prix 2026"
                  className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
                />
              </div>

              {/* Client Name */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Client Name</label>
                <input
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="e.g. Malaysia Tourism Corp"
                  className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
                />
              </div>

              {/* Location */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Venue Location</label>
                <input
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Sepang International Circuit, Selangor"
                  className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
                />
              </div>

              {/* Start Date */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Start Date</label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
                />
              </div>

              {/* End Date */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">End Date</label>
                <input
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
                />
              </div>

              {/* Status Select */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as any)}
                  className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
                >
                  <option value="upcoming">Upcoming</option>
                  <option value="active">Active</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </form>

            {/* Footer Buttons */}
            <div className="px-5 py-4 border-t border-slate-100 dark:border-slate-800 flex justify-end space-x-2.5 bg-slate-50 dark:bg-slate-800/10 shrink-0">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="bg-white dark:bg-slate-800 dark:text-white border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 font-semibold text-xs py-2 px-4 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSubmit}
                disabled={submitting}
                className="bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold text-xs py-2 px-4 rounded-xl flex items-center space-x-1.5 shadow-sm shadow-blue-500/10 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <span>Save Event</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
