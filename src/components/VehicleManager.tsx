import React, { useState, useEffect } from 'react';
import { collection, getDocs, doc, setDoc, deleteDoc, Timestamp, addDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Vehicle, Event, EventVehicleAssignment } from '../types';
import { 
  Plus, Search, Car, Edit2, Trash2, X, AlertCircle, Loader2, Compass, 
  Tag, Calendar, Hash, ArrowRight, Link2, Unlink, CheckCircle, Info
} from 'lucide-react';

interface VehicleManagerProps {
  userRole: 'admin' | 'manager';
}

export default function VehicleManager({ userRole }: VehicleManagerProps) {
  // Database States
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [assignments, setAssignments] = useState<EventVehicleAssignment[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter States
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [selectedEventId, setSelectedEventId] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<'list' | 'dashboard'>('list');

  // Master Vehicle Modal States
  const [isVehicleModalOpen, setIsVehicleModalOpen] = useState(false);
  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const [vehicleName, setVehicleName] = useState('');
  const [plateNumber, setPlateNumber] = useState('');
  const [vehicleType, setVehicleType] = useState<'car' | 'van' | 'pickup' | 'lorry' | 'motorcycle'>('car');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');
  const [convoyNumber, setConvoyNumber] = useState<string>('');
  const [operationalRole, setOperationalRole] = useState<string>('Car');
  const [convoyGroup, setConvoyGroup] = useState<string>('');
  const [convoyPosition, setConvoyPosition] = useState<string>('');

  // Event Assignment Modal States
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [assignVehicleId, setAssignVehicleId] = useState('');
  const [assignConvoyNumber, setAssignConvoyNumber] = useState('');
  const [assignOperationalRole, setAssignOperationalRole] = useState<string>('Car');
  const [assignConvoyGroup, setAssignConvoyGroup] = useState<string>('');
  const [assignConvoyPosition, setAssignConvoyPosition] = useState<string>('');
  const [editingAssignmentId, setEditingAssignmentId] = useState<string | null>(null);

  // Common UI States
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Load all master collections
  const loadAllData = async () => {
    setLoading(true);
    try {
      const vehiclesCol = collection(db, 'vehicles');
      const eventsCol = collection(db, 'events');
      const assignmentsCol = collection(db, 'eventVehicleAssignments');

      const [vehiclesSnap, eventsSnap, assignmentsSnap] = await Promise.all([
        getDocs(vehiclesCol),
        getDocs(eventsCol),
        getDocs(assignmentsCol)
      ]);

      const vehiclesList = vehiclesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Vehicle));
      const eventsList = eventsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Event));
      const assignmentsList = assignmentsSnap.docs.map(d => ({ id: d.id, ...d.data() } as EventVehicleAssignment));

      setVehicles(vehiclesList);
      setEvents(eventsList);
      setAssignments(assignmentsList);
    } catch (err) {
      console.error("Failed to load vehicle/assignment data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, []);

  // --- Master Vehicle Modal handlers ---
  const openAddVehicleModal = () => {
    setEditingVehicleId(null);
    setVehicleName('');
    setPlateNumber('');
    setVehicleType('car');
    setStatus('active');
    setConvoyNumber('');
    setOperationalRole('Car');
    setConvoyGroup('Convoy 1');
    setConvoyPosition('');
    setFormError('');
    setIsVehicleModalOpen(true);
  };

  const openEditVehicleModal = (vh: Vehicle) => {
    setEditingVehicleId(vh.id);
    setVehicleName(vh.vehicleName);
    setPlateNumber(vh.plateNumber);
    setVehicleType(vh.vehicleType);
    setStatus(vh.status);
    setConvoyNumber(vh.convoyNumber !== null && vh.convoyNumber !== undefined ? vh.convoyNumber.toString() : '');
    setOperationalRole(vh.operationalRole || 'Car');
    setConvoyGroup(vh.convoyGroup || '');
    setConvoyPosition(vh.convoyPosition || '');
    setFormError('');
    setIsVehicleModalOpen(true);
  };

  const handleVehicleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!vehicleName.trim()) return setFormError('Vehicle Name is required.');
    if (!plateNumber.trim()) return setFormError('Plate Number is required.');

    const isConvoyRole = ['Lead', 'Car', 'Sweep'].includes(operationalRole);
    if (isConvoyRole && !convoyGroup) {
      return setFormError('Convoy Group is required for Convoy vehicles (Lead, Car, Sweep).');
    }

    // Auto-derive convoyNumber for backward compatibility
    let parsedConvoy: number | null = null;
    if (isConvoyRole && convoyGroup) {
      const numMatch = convoyGroup.match(/\d+/);
      parsedConvoy = numMatch ? parseInt(numMatch[0], 10) : null;
    }

    setSubmitting(true);
    try {
      const id = editingVehicleId || plateNumber.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
      
      const vehicleData = {
        vehicleName: vehicleName.trim(),
        plateNumber: plateNumber.trim().toUpperCase(),
        vehicleType,
        status,
        convoyNumber: parsedConvoy,
        operationalRole: operationalRole,
        convoyGroup: isConvoyRole ? convoyGroup : null,
        convoyPosition: isConvoyRole ? convoyPosition.trim() : null,
        createdAt: Timestamp.now()
      };

      await setDoc(doc(db, 'vehicles', id), vehicleData);

      // Audit Log
      await addDoc(collection(db, 'auditLogs'), {
        action: editingVehicleId ? 'Vehicle Updated' : 'Vehicle Created',
        timestamp: Timestamp.now(),
        userId: userRole === 'admin' ? 'demo-admin' : 'demo-manager',
        details: `Vehicle "${vehicleName}" (${vehicleData.plateNumber}) with operational role "${operationalRole}" and group "${isConvoyRole ? convoyGroup : 'N/A'}" was ${editingVehicleId ? 'updated' : 'created'}.`
      });

      setIsVehicleModalOpen(false);
      loadAllData();
    } catch (err: any) {
      console.error(err);
      setFormError(err?.message || 'Error saving vehicle.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVehicleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Are you sure you want to delete vehicle: "${name}"?`)) return;

    try {
      await deleteDoc(doc(db, 'vehicles', id));

      await addDoc(collection(db, 'auditLogs'), {
        action: 'Vehicle Deleted',
        timestamp: Timestamp.now(),
        userId: 'admin',
        details: `Vehicle "${name}" was deleted.`
      });

      // Cleanup event assignments for this deleted vehicle
      const associatedAssignments = assignments.filter(asg => asg.vehicleId === id);
      for (const asg of associatedAssignments) {
        await deleteDoc(doc(db, 'eventVehicleAssignments', asg.id));
      }

      loadAllData();
    } catch (err) {
      console.error(err);
      alert('Error deleting vehicle.');
    }
  };

  // --- Event Assignment Modal handlers ---
  const openAssignModal = () => {
    setEditingAssignmentId(null);
    setAssignVehicleId('');
    setAssignOperationalRole('Car');
    setAssignConvoyGroup('Convoy 1');
    setAssignConvoyPosition('');
    setFormError('');
    setIsAssignModalOpen(true);
  };

  const openEditAssignmentModal = (asg: EventVehicleAssignment) => {
    setEditingAssignmentId(asg.id);
    setAssignVehicleId(asg.vehicleId);
    setAssignOperationalRole(asg.operationalRole || 'Car');
    setAssignConvoyGroup(asg.convoyGroup || '');
    setAssignConvoyPosition(asg.convoyPosition || '');
    setFormError('');
    setIsAssignModalOpen(true);
  };

  const handleAssignVehicleChange = (vhId: string) => {
    setAssignVehicleId(vhId);
    const selectedVh = vehicles.find(v => v.id === vhId);
    if (selectedVh) {
      setAssignOperationalRole(selectedVh.operationalRole || 'Car');
      setAssignConvoyGroup(selectedVh.convoyGroup || 'Convoy 1');
      setAssignConvoyPosition(selectedVh.convoyPosition || '');
    }
  };

  const handleAssignmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!assignVehicleId) return setFormError('Please select a Vehicle.');

    const isConvoyRole = ['Lead', 'Car', 'Sweep'].includes(assignOperationalRole);
    if (isConvoyRole && !assignConvoyGroup) {
      return setFormError('Convoy Group is required for Convoy vehicles (Lead, Car, Sweep).');
    }

    // Uniqueness validation within active event for convoy positions
    if (isConvoyRole && assignConvoyGroup && assignConvoyPosition.trim()) {
      const isDuplicate = assignments.some(asg => 
        asg.eventId === selectedEventId && 
        asg.convoyGroup === assignConvoyGroup &&
        asg.convoyPosition?.toLowerCase().trim() === assignConvoyPosition.toLowerCase().trim() && 
        asg.id !== editingAssignmentId
      );
      if (isDuplicate) {
        return setFormError(`Position "${assignConvoyPosition}" in "${assignConvoyGroup}" is already assigned to a vehicle for this event.`);
      }
    }

    // Derive convoyNumber for backward-compatibility
    let parsedConvoy: number | null = null;
    if (isConvoyRole && assignConvoyGroup) {
      const numMatch = assignConvoyGroup.match(/\d+/);
      parsedConvoy = numMatch ? parseInt(numMatch[0], 10) : null;
    }

    setSubmitting(true);
    try {
      const assignmentId = editingAssignmentId || `${selectedEventId}_${assignVehicleId}`;
      const assignmentData = {
        id: assignmentId,
        eventId: selectedEventId,
        vehicleId: assignVehicleId,
        convoyNumber: parsedConvoy,
        convoyGroup: isConvoyRole ? assignConvoyGroup : null,
        convoyPosition: isConvoyRole ? assignConvoyPosition.trim() : null,
        operationalRole: assignOperationalRole,
        assignedAt: Timestamp.now()
      };

      await setDoc(doc(db, 'eventVehicleAssignments', assignmentId), assignmentData);

      const targetVehicle = vehicles.find(v => v.id === assignVehicleId);
      const targetEvent = events.find(ev => ev.id === selectedEventId);

      // Audit Log
      await addDoc(collection(db, 'auditLogs'), {
        action: editingAssignmentId ? 'Event Assignment Updated' : 'Event Assignment Created',
        timestamp: Timestamp.now(),
        userId: userRole === 'admin' ? 'demo-admin' : 'demo-manager',
        details: `Assigned vehicle "${targetVehicle?.vehicleName}" to event "${targetEvent?.eventName}" as "${assignOperationalRole}" (${isConvoyRole ? assignConvoyGroup + ', ' + assignConvoyPosition : 'Special Vehicle'}).`
      });

      setIsAssignModalOpen(false);
      loadAllData();
    } catch (err: any) {
      console.error(err);
      setFormError(err?.message || 'Error saving assignment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnassign = async (assignmentId: string, vehicleName: string) => {
    if (!window.confirm(`Are you sure you want to remove vehicle "${vehicleName}" from this event assignment?`)) return;

    try {
      await deleteDoc(doc(db, 'eventVehicleAssignments', assignmentId));

      await addDoc(collection(db, 'auditLogs'), {
        action: 'Event Assignment Removed',
        timestamp: Timestamp.now(),
        userId: 'admin',
        details: `Removed vehicle "${vehicleName}" assignment.`
      });

      loadAllData();
    } catch (err) {
      console.error(err);
      alert('Error unassigning vehicle.');
    }
  };

  // --- Filtering & Formatting Data for Table ---
  // Create list of vehicles to show based on selectedEventId
  const getDisplayVehicles = () => {
    if (selectedEventId === 'all') {
      // Return all master vehicles with their master convoy numbers
      return vehicles;
    }

    // Specific event context: Return only vehicles assigned to this event
    const eventAssignments = assignments.filter(asg => asg.eventId === selectedEventId);
    return eventAssignments.map(asg => {
      const vh = vehicles.find(v => v.id === asg.vehicleId);
      if (!vh) return null;
      return {
        ...vh,
        // Override master values with event assignment values
        convoyNumber: asg.convoyNumber,
        operationalRole: asg.operationalRole,
        convoyGroup: asg.convoyGroup,
        convoyPosition: asg.convoyPosition,
        assignmentId: asg.id
      };
    }).filter((v): v is any => v !== null);
  };

  const getGroupedDashboardData = () => {
    const convoyGroups: { [key: string]: any[] } = {};
    const specialVehicles: any[] = [];

    displayList.forEach(vh => {
      const isConvoy = ['Lead', 'Car', 'Sweep'].includes(vh.operationalRole || '');
      if (isConvoy && vh.convoyGroup) {
        if (!convoyGroups[vh.convoyGroup]) {
          convoyGroups[vh.convoyGroup] = [];
        }
        convoyGroups[vh.convoyGroup].push(vh);
      } else {
        specialVehicles.push(vh);
      }
    });

    // Sort items within convoy groups by convoyPosition or name
    Object.keys(convoyGroups).forEach(group => {
      convoyGroups[group].sort((a, b) => {
        const posA = a.convoyPosition || '';
        const posB = b.convoyPosition || '';
        return posA.localeCompare(posB);
      });
    });

    return { convoyGroups, specialVehicles };
  };

  const displayList = getDisplayVehicles();

  // Search and Filter on displayList
  const filteredList = displayList.filter(v => {
    const searchLower = search.toLowerCase().trim();
    if (searchLower) {
      const matchesName = v.vehicleName.toLowerCase().includes(searchLower);
      const matchesPlate = v.plateNumber.toLowerCase().includes(searchLower);
      const matchesConvoyNumber = v.convoyNumber?.toString() === searchLower || `convoy ${v.convoyNumber}`.toLowerCase().includes(searchLower);
      const matchesConvoyGroup = v.convoyGroup?.toLowerCase().includes(searchLower) || false;
      const matchesConvoyPos = v.convoyPosition?.toLowerCase().includes(searchLower) || false;
      const matchesRole = v.operationalRole?.toLowerCase().includes(searchLower) || false;
      if (!matchesName && !matchesPlate && !matchesConvoyNumber && !matchesConvoyGroup && !matchesConvoyPos && !matchesRole) {
        return false;
      }
    }

    if (typeFilter !== 'all' && v.vehicleType !== typeFilter) {
      return false;
    }

    return true;
  });

  // Sort: Convoy vehicles first (by Convoy Group, then by Position/Name), Special Operational vehicles last
  const sortedList = [...filteredList].sort((a, b) => {
    const isConvoyA = ['Lead', 'Car', 'Sweep'].includes(a.operationalRole || '');
    const isConvoyB = ['Lead', 'Car', 'Sweep'].includes(b.operationalRole || '');

    if (isConvoyA && !isConvoyB) return -1;
    if (!isConvoyA && isConvoyB) return 1;

    if (isConvoyA && isConvoyB) {
      // Sort by Convoy Group (Convoy 1, Convoy 2, etc.)
      const groupA = a.convoyGroup || '';
      const groupB = b.convoyGroup || '';
      if (groupA !== groupB) {
        return groupA.localeCompare(groupB);
      }
      // Sort by position / name
      const posA = a.convoyPosition || '';
      const posB = b.convoyPosition || '';
      if (posA !== posB) {
        return posA.localeCompare(posB);
      }
    } else {
      // Both are special operational roles
      const roleA = a.operationalRole || '';
      const roleB = b.operationalRole || '';
      if (roleA !== roleB) {
        return roleA.localeCompare(roleB);
      }
    }

    return a.vehicleName.localeCompare(b.vehicleName);
  });

  // Candidate vehicles that can be assigned to the selected event (not already assigned & active)
  const getEligibleAssignees = () => {
    if (selectedEventId === 'all') return [];
    const currentlyAssignedIds = assignments
      .filter(asg => asg.eventId === selectedEventId)
      .map(asg => asg.vehicleId);
    
    return vehicles.filter(v => v.status === 'active' && !currentlyAssignedIds.includes(v.id));
  };

  const activeEventName = events.find(e => e.id === selectedEventId)?.eventName || '';

  return (
    <div className="space-y-6">
      
      {/* Title & Top Action Bar */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold font-display dark:text-white flex items-center space-x-2">
            <Car className="w-5 h-5 text-blue-600" />
            <span>Vehicle Fleet & Convoy Management</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {selectedEventId === 'all' 
              ? 'Manage master vehicle assets, statuses, and default convoy codes.' 
              : `Assign vehicles and unique convoy numbers specifically for: ${activeEventName}`
            }
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 shrink-0">
          {/* Quick Add Master Vehicle */}
          {userRole === 'admin' && (
            <button
              onClick={openAddVehicleModal}
              className="bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-800 font-bold text-xs py-2.5 px-4 rounded-xl shadow-xs flex items-center space-x-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-slate-500" />
              <span>Register Fleet Asset</span>
            </button>
          )}

          {/* Contextual Assign Button */}
          {selectedEventId !== 'all' && (userRole === 'admin' || userRole === 'manager') && (
            <button
              onClick={openAssignModal}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs py-2.5 px-4 rounded-xl shadow-md shadow-blue-500/10 flex items-center space-x-1.5 cursor-pointer"
            >
              <Link2 className="w-4 h-4" />
              <span>Assign Vehicle to Event</span>
            </button>
          )}
        </div>
      </div>

      {/* Info Notice about Assignments */}
      {selectedEventId !== 'all' && (
        <div className="bg-blue-50/50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900 rounded-xl p-3.5 text-xs text-blue-800 dark:text-blue-300 flex items-start space-x-2.5">
          <Info className="w-4.5 h-4.5 text-blue-500 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Event Convoy Context:</span> Showing only vehicles assigned to <strong className="font-semibold text-slate-900 dark:text-white">{activeEventName}</strong>. Changing the convoy numbers here preserves the master fleet defaults while customizing identifying numbers unique to this event.
          </div>
        </div>
      )}

      {/* Filtering & Context Select Section */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm flex flex-col md:flex-row gap-4">
        {/* Event Context Selector */}
        <div className="md:w-1/3 space-y-1.5">
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Operational View (Event Filter)
          </label>
          <select
            value={selectedEventId}
            onChange={(e) => { setSelectedEventId(e.target.value); setSearch(''); }}
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white cursor-pointer"
          >
            <option value="all">🌐 All Fleet Vehicles (Master Listing)</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                📅 {ev.eventName} [{ev.status.toUpperCase()}]
              </option>
            ))}
          </select>
        </div>

        {/* Text Search */}
        <div className="flex-1 space-y-1.5">
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Search
          </label>
          <div className="relative">
            <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by vehicle name, plate number, or convoy..."
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-10 pr-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
            />
          </div>
        </div>

        {/* Type Filter */}
        <div className="md:w-1/4 space-y-1.5">
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Vehicle Type Filter
          </label>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white cursor-pointer"
          >
            <option value="all">All Vehicle Types</option>
            <option value="car">Car</option>
            <option value="van">Van</option>
            <option value="pickup">Pickup</option>
            <option value="lorry">Lorry</option>
            <option value="motorcycle">Motorcycle</option>
          </select>
        </div>
      </div>

      {/* Tab Switcher for Event View */}
      {selectedEventId !== 'all' && (
        <div className="flex border-b border-slate-200 dark:border-slate-800 space-x-6">
          <button
            onClick={() => setActiveTab('list')}
            className={`pb-3 text-xs font-bold transition-all relative cursor-pointer ${
              activeTab === 'list' 
                ? 'text-blue-600 dark:text-blue-400 font-extrabold border-b-2 border-blue-600 dark:border-blue-400' 
                : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
            }`}
          >
            📋 Assignments List
          </button>
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`pb-3 text-xs font-bold transition-all relative cursor-pointer ${
              activeTab === 'dashboard' 
                ? 'text-blue-600 dark:text-blue-400 font-extrabold border-b-2 border-blue-600 dark:border-blue-400' 
                : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
            }`}
          >
            🗺️ Convoy Grouping Board
          </button>
        </div>
      )}

      {/* Main Table Listing */}
      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          <p className="text-xs text-slate-400">Syncing telemetry data...</p>
        </div>
      ) : selectedEventId !== 'all' && activeTab === 'dashboard' ? (
        <div className="space-y-6">
          {/* Dashboard Summary Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-150 dark:border-slate-800 p-4 rounded-xl">
              <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">Total Fleet Assets</span>
              <span className="text-xl font-bold text-slate-800 dark:text-white mt-1 block">{displayList.length}</span>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-150 dark:border-slate-800 p-4 rounded-xl">
              <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">Convoy Groups</span>
              <span className="text-xl font-bold text-slate-800 dark:text-white mt-1 block">
                {new Set(displayList.filter(v => v.convoyGroup).map(v => v.convoyGroup)).size}
              </span>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-150 dark:border-slate-800 p-4 rounded-xl">
              <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">Special Operations</span>
              <span className="text-xl font-bold text-slate-800 dark:text-white mt-1 block">
                {displayList.filter(v => !['Lead', 'Car', 'Sweep'].includes(v.operationalRole || '')).length}
              </span>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-150 dark:border-slate-800 p-4 rounded-xl">
              <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">Active Assignments</span>
              <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 block">
                {displayList.filter(v => v.status === 'active').length}
              </span>
            </div>
          </div>

          {/* Grouped Cards Board */}
          {displayList.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-16 text-center shadow-sm">
              <Car className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">No vehicles assigned to this event yet</p>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                Use the "Assign Vehicle to Event" button above to add vehicles to your convoy structure.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {/* Convoy Groups */}
              {Object.entries(getGroupedDashboardData().convoyGroups).sort(([nameA], [nameB]) => nameA.localeCompare(nameB)).map(([groupName, vehiclesInGroup]) => (
                <div key={groupName} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden flex flex-col">
                  <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
                    <span className="font-bold text-slate-800 dark:text-white flex items-center space-x-1.5 text-xs uppercase tracking-wide font-mono">
                      <Compass className="w-4 h-4 text-blue-500" />
                      <span>{groupName}</span>
                    </span>
                    <span className="text-[10px] bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-extrabold px-2 py-0.5 rounded-full font-mono">
                      {vehiclesInGroup.length} Assets
                    </span>
                  </div>
                  <div className="p-4 flex-1 space-y-3">
                    {vehiclesInGroup.map((vh) => {
                      // Decide role label color
                      let roleBadgeColor = 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
                      if (vh.operationalRole === 'Lead') roleBadgeColor = 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-100 dark:border-amber-900/40';
                      if (vh.operationalRole === 'Car') roleBadgeColor = 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-100 dark:border-blue-900/40';
                      if (vh.operationalRole === 'Sweep') roleBadgeColor = 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-100 dark:border-rose-900/40';

                      return (
                        <div key={vh.id} className="flex items-center justify-between p-3 bg-slate-50/50 dark:bg-slate-800/20 border border-slate-100 dark:border-slate-800 rounded-xl">
                          <div className="space-y-0.5">
                            <div className="font-bold text-xs text-slate-800 dark:text-slate-100 flex items-center space-x-1.5">
                              <span>{vh.vehicleName}</span>
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono tracking-wider uppercase">{vh.plateNumber}</div>
                          </div>
                          <div className="flex flex-col items-end space-y-1">
                            <span className={`text-[9px] font-extrabold px-2 py-0.5 rounded-lg uppercase tracking-wider ${roleBadgeColor} font-mono`}>
                              {vh.convoyPosition || vh.operationalRole}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}

              {/* Special Operations / Other Vehicles */}
              {getGroupedDashboardData().specialVehicles.length > 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden flex flex-col md:col-span-2 lg:col-span-3">
                  <div className="px-4 py-3 bg-purple-50/50 dark:bg-purple-950/20 border-b border-purple-100 dark:border-purple-900/60 flex justify-between items-center">
                    <span className="font-bold text-purple-800 dark:text-purple-300 flex items-center space-x-1.5 text-xs uppercase tracking-wide font-mono">
                      <Tag className="w-4 h-4 text-purple-500" />
                      <span>Special Operations & Support Vehicles</span>
                    </span>
                    <span className="text-[10px] bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 font-extrabold px-2 py-0.5 rounded-full font-mono">
                      {getGroupedDashboardData().specialVehicles.length} Assets
                    </span>
                  </div>
                  <div className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    {getGroupedDashboardData().specialVehicles.map((vh) => (
                      <div key={vh.id} className="flex items-center justify-between p-3 bg-slate-50/50 dark:bg-slate-800/20 border border-slate-100 dark:border-slate-800 rounded-xl">
                        <div className="space-y-0.5">
                          <div className="font-bold text-xs text-slate-800 dark:text-slate-100">
                            {vh.vehicleName}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono tracking-wider uppercase">{vh.plateNumber}</div>
                        </div>
                        <span className="text-[10px] bg-purple-100/50 text-purple-700 dark:bg-purple-950 dark:text-purple-300 font-extrabold px-2 py-0.5 rounded-lg border border-purple-100/50 dark:border-purple-900/40 uppercase tracking-wide font-mono">
                          {vh.operationalRole || 'Support'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : sortedList.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-16 text-center shadow-sm">
          <Car className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">No matching vehicles found</p>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            {selectedEventId === 'all' 
              ? 'No vehicles are currently registered. Click "Register Fleet Asset" to add some!' 
              : 'No vehicles are assigned to this corporate event yet. Use the button above to assign vehicles and set convoy codes.'
            }
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-150 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">
                  <th className="py-4 px-5">Convoy / Role</th>
                  <th className="py-4 px-5">Vehicle Name</th>
                  <th className="py-4 px-5">Plate Number</th>
                  <th className="py-4 px-5">Vehicle Type</th>
                  <th className="py-4 px-5">Status</th>
                  <th className="py-4 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {sortedList.map((vh) => {
                  const isActive = vh.status === 'active';
                  const isConvoyRole = ['Lead', 'Car', 'Sweep'].includes(vh.operationalRole || '');

                  return (
                     <tr 
                      key={vh.id} 
                      className="hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-all"
                    >
                      {/* Convoy / Role Column */}
                      <td className="py-4 px-5 font-mono">
                        {vh.operationalRole ? (
                          <div className="flex flex-col space-y-1">
                            {isConvoyRole ? (
                              <>
                                <span className="inline-flex items-center space-x-1 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-bold px-2.5 py-1 rounded-lg border border-blue-100 dark:border-blue-900/60 text-[11px] w-max">
                                  <span>{vh.convoyGroup || 'No Convoy'}</span>
                                </span>
                                {vh.convoyPosition && (
                                  <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                    {vh.convoyPosition} ({vh.operationalRole})
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="inline-flex items-center bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 font-bold px-2.5 py-1 rounded-lg border border-purple-100 dark:border-purple-900/60 text-[11px] w-max">
                                <span>{vh.operationalRole}</span>
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-600 font-medium italic">Unassigned</span>
                        )}
                      </td>

                      {/* Vehicle Name Column */}
                      <td className="py-4 px-5">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {vh.vehicleName}
                        </div>
                        {selectedEventId === 'all' && vh.convoyGroup && (
                          <span className="text-[9px] text-slate-400 block font-mono mt-0.5">Master Fleet Default</span>
                        )}
                      </td>

                      {/* Plate Number Column */}
                      <td className="py-4 px-5">
                        <span className="font-mono bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-1 rounded-md font-bold tracking-wider uppercase border border-slate-200 dark:border-slate-700/60">
                          {vh.plateNumber}
                        </span>
                      </td>

                      {/* Vehicle Type Column */}
                      <td className="py-4 px-5">
                        <span className="font-mono text-slate-500 dark:text-slate-400 capitalize">
                          {vh.vehicleType}
                        </span>
                      </td>

                      {/* Status Column */}
                      <td className="py-4 px-5">
                        <span className={`inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider font-mono ${
                          isActive 
                            ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400' 
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                        }`}>
                          {vh.status}
                        </span>
                      </td>

                      {/* Actions Column */}
                      <td className="py-4 px-5 text-right space-x-2">
                        {selectedEventId === 'all' ? (
                          // Master List Actions
                          userRole === 'admin' && (
                            <>
                              <button 
                                onClick={() => openEditVehicleModal(vh)}
                                className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-all inline-block cursor-pointer"
                                title="Edit Master Vehicle"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button 
                                onClick={() => handleVehicleDelete(vh.id, vh.vehicleName)}
                                className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-all inline-block cursor-pointer"
                                title="Delete Master Vehicle"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )
                        ) : (
                          // Event Assignments List Actions
                          (userRole === 'admin' || userRole === 'manager') && (
                            <>
                              <button 
                                onClick={() => {
                                  // Find assignment document details to edit
                                  const assignmentObj = assignments.find(asg => asg.eventId === selectedEventId && asg.vehicleId === vh.id);
                                  if (assignmentObj) openEditAssignmentModal(assignmentObj);
                                }}
                                className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-all inline-block cursor-pointer"
                                title="Edit Event Convoy Code"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button 
                                onClick={() => {
                                  if (vh.assignmentId) handleUnassign(vh.assignmentId, vh.vehicleName);
                                }}
                                className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-all inline-block cursor-pointer"
                                title="Unassign vehicle from event"
                              >
                                <Unlink className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Slide-over / Modal for Register/Edit MASTER VEHICLE */}
      {isVehicleModalOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
          <div onClick={() => setIsVehicleModalOpen(false)} className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity"></div>
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col justify-between transform transition-transform duration-300">
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-800/20">
              <h3 className="font-bold font-display text-slate-900 dark:text-white">
                {editingVehicleId ? 'Edit Fleet Asset' : 'Register Fleet Asset'}
              </h3>
              <button onClick={() => setIsVehicleModalOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form Body */}
            <form onSubmit={handleVehicleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
              {formError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-100 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs rounded-xl flex items-center space-x-1.5 font-medium">
                  <AlertCircle className="w-4.5 h-4.5 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Vehicle Name */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Vehicle Name</label>
                <input
                  type="text"
                  required
                  value={vehicleName}
                  onChange={(e) => setVehicleName(e.target.value)}
                  placeholder="e.g. Toyota Hilux Double Cab"
                  className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
                />
              </div>

              {/* Plate Number */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Plate Number</label>
                <input
                  type="text"
                  required
                  value={plateNumber}
                  onChange={(e) => setPlateNumber(e.target.value)}
                  placeholder="e.g. VAB1234"
                  className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white uppercase font-mono"
                />
              </div>

              {/* Vehicle Operational Role */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Vehicle Operational Role</label>
                <select
                  value={operationalRole}
                  onChange={(e) => setOperationalRole(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white cursor-pointer font-medium"
                >
                  <optgroup label="Convoy Roles">
                    <option value="Lead">Lead</option>
                    <option value="Car">Car</option>
                    <option value="Sweep">Sweep</option>
                  </optgroup>
                  <optgroup label="Special Operational Roles">
                    <option value="Forward Car">Forward Car</option>
                    <option value="Packup Car">Packup Car</option>
                    <option value="Hospi Car">Hospi Car</option>
                  </optgroup>
                  <optgroup label="Other">
                    <option value="Standby Vehicle">Standby Vehicle</option>
                    <option value="Spare Vehicle">Spare Vehicle</option>
                  </optgroup>
                </select>
              </div>

              {/* Convoy Group & Position (Conditional) */}
              {['Lead', 'Car', 'Sweep'].includes(operationalRole) && (
                <div className="grid grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Convoy Group</label>
                    <select
                      value={convoyGroup}
                      onChange={(e) => setConvoyGroup(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white cursor-pointer font-medium"
                    >
                      <option value="">-- Choose Convoy --</option>
                      <option value="Convoy 1">Convoy 1</option>
                      <option value="Convoy 2">Convoy 2</option>
                      <option value="Convoy 3">Convoy 3</option>
                      <option value="Convoy 4">Convoy 4</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Convoy Position</label>
                    <input
                      type="text"
                      value={convoyPosition}
                      onChange={(e) => setConvoyPosition(e.target.value)}
                      placeholder="e.g. Lead 1, Car 2"
                      className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white font-mono"
                    />
                  </div>
                </div>
              )}

              {/* Vehicle Type */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Vehicle Type</label>
                <select
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value as any)}
                  className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white cursor-pointer"
                >
                  <option value="car">Car</option>
                  <option value="van">Van</option>
                  <option value="pickup">Pickup</option>
                  <option value="lorry">Lorry</option>
                  <option value="motorcycle">Motorcycle</option>
                </select>
              </div>

              {/* Fleet Status */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Fleet Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as any)}
                  className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white cursor-pointer"
                >
                  <option value="active">Active (On Duty)</option>
                  <option value="inactive">Inactive (Maintenance)</option>
                </select>
              </div>
            </form>

            {/* Actions Footer */}
            <div className="px-5 py-4 border-t border-slate-100 dark:border-slate-800 flex justify-end space-x-2.5 bg-slate-50 dark:bg-slate-800/10 shrink-0">
              <button
                type="button"
                onClick={() => setIsVehicleModalOpen(false)}
                className="bg-white dark:bg-slate-800 dark:text-white border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 font-semibold text-xs py-2 px-4 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleVehicleSubmit}
                disabled={submitting}
                className="bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold text-xs py-2 px-4 rounded-xl flex items-center space-x-1.5 shadow-xs cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <span>Save Vehicle</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Slide-over / Modal for EVENT VEHICLE ASSIGNMENTS */}
      {isAssignModalOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
          <div onClick={() => setIsAssignModalOpen(false)} className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity"></div>
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col justify-between transform transition-transform duration-300">
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-800/20">
              <h3 className="font-bold font-display text-slate-900 dark:text-white flex items-center space-x-1.5">
                <Link2 className="w-4.5 h-4.5 text-blue-500" />
                <span>{editingAssignmentId ? 'Edit Event Convoy Code' : 'Assign Vehicle to Event'}</span>
              </h3>
              <button onClick={() => setIsAssignModalOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form Body */}
            <form onSubmit={handleAssignmentSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
              {formError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-100 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs rounded-xl flex items-center space-x-1.5 font-medium">
                  <AlertCircle className="w-4.5 h-4.5 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Event Name ReadOnly */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wide">Corporate Event</label>
                <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-300">
                  📅 {activeEventName}
                </div>
              </div>

              {/* Vehicle Select */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Select Vehicle Asset</label>
                {editingAssignmentId ? (
                  // ReadOnly vehicle if editing
                  <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-300">
                    🚗 {vehicles.find(v => v.id === assignVehicleId)?.vehicleName} ({vehicles.find(v => v.id === assignVehicleId)?.plateNumber})
                  </div>
                ) : (
                  <select
                    value={assignVehicleId}
                    onChange={(e) => handleAssignVehicleChange(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white cursor-pointer"
                  >
                    <option value="">-- Choose Eligible Vehicle --</option>
                    {getEligibleAssignees().map((v) => (
                      <option key={v.id} value={v.id}>
                        🚗 {v.vehicleName} ({v.plateNumber})
                      </option>
                    ))}
                  </select>
                )}
                {!editingAssignmentId && getEligibleAssignees().length === 0 && (
                  <p className="text-[10px] text-amber-500 font-medium">All active master vehicles are already assigned to this event.</p>
                )}
              </div>

              {/* Vehicle Operational Role */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Operational Role</label>
                <select
                  value={assignOperationalRole}
                  onChange={(e) => setAssignOperationalRole(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white cursor-pointer font-medium"
                >
                  <optgroup label="Convoy Roles">
                    <option value="Lead">Lead</option>
                    <option value="Car">Car</option>
                    <option value="Sweep">Sweep</option>
                  </optgroup>
                  <optgroup label="Special Operational Roles">
                    <option value="Forward Car">Forward Car</option>
                    <option value="Packup Car">Packup Car</option>
                    <option value="Hospi Car">Hospi Car</option>
                  </optgroup>
                  <optgroup label="Other">
                    <option value="Standby Vehicle">Standby Vehicle</option>
                    <option value="Spare Vehicle">Spare Vehicle</option>
                  </optgroup>
                </select>
              </div>

              {/* Convoy Group & Position (Conditional) */}
              {['Lead', 'Car', 'Sweep'].includes(assignOperationalRole) && (
                <div className="grid grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Convoy Group</label>
                    <select
                      value={assignConvoyGroup}
                      onChange={(e) => setAssignConvoyGroup(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white cursor-pointer font-medium"
                    >
                      <option value="">-- Choose Convoy --</option>
                      <option value="Convoy 1">Convoy 1</option>
                      <option value="Convoy 2">Convoy 2</option>
                      <option value="Convoy 3">Convoy 3</option>
                      <option value="Convoy 4">Convoy 4</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Convoy Position</label>
                    <input
                      type="text"
                      value={assignConvoyPosition}
                      onChange={(e) => setAssignConvoyPosition(e.target.value)}
                      placeholder="e.g. Lead 1, Car 2"
                      className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white font-mono"
                    />
                  </div>
                </div>
              )}
            </form>

            {/* Actions Footer */}
            <div className="px-5 py-4 border-t border-slate-100 dark:border-slate-800 flex justify-end space-x-2.5 bg-slate-50 dark:bg-slate-800/10 shrink-0">
              <button
                type="button"
                onClick={() => setIsAssignModalOpen(false)}
                className="bg-white dark:bg-slate-800 dark:text-white border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 font-semibold text-xs py-2 px-4 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleAssignmentSubmit}
                disabled={submitting || (!editingAssignmentId && getEligibleAssignees().length === 0)}
                className="bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold text-xs py-2 px-4 rounded-xl flex items-center space-x-1.5 shadow-xs cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <span>{editingAssignmentId ? 'Update Convoy Code' : 'Assign Vehicle'}</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
