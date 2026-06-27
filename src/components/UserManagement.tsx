import React, { useState, useEffect } from 'react';
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut } from 'firebase/auth';
import { collection, doc, getDocs, setDoc, updateDoc, Timestamp, addDoc } from 'firebase/firestore';
import { db } from '../firebase';
import firebaseConfig from '../../firebase-applet-config.json';
import { 
  Users, UserPlus, Shield, Edit2, Key, CheckCircle, XCircle, 
  Plus, Search, Mail, UserCheck, RefreshCw, Power, Loader2, AlertCircle, Check
} from 'lucide-react';
import { User } from '../types';

interface UserManagementProps {
  currentUser: { email: string; role: 'admin' | 'manager' | 'viewer' };
}

export default function UserManagement({ currentUser }: UserManagementProps) {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Modals / Form state
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);

  // Add Form state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'admin' | 'manager' | 'viewer'>('manager');
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active');
  const [tempPassword, setTempPassword] = useState('');

  // Edit Form state
  const [editFullName, setEditFullName] = useState('');
  const [editRole, setEditRole] = useState<'admin' | 'manager' | 'viewer'>('manager');
  const [editStatus, setEditStatus] = useState<'Active' | 'Inactive'>('Active');

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    setLoading(true);
    setError('');
    try {
      const querySnapshot = await getDocs(collection(db, 'users'));
      const usersList: User[] = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        usersList.push({
          id: doc.id,
          fullName: data.fullName || '',
          email: data.email || '',
          role: data.role || 'viewer',
          status: data.status || 'Active',
          createdBy: data.createdBy || '',
          createdAt: data.createdAt,
          updatedAt: data.updatedAt
        });
      });

      // If user 'que.euroscale@gmail.com' is not yet in the list, let's display them as an active admin
      const hasSuperAdmin = usersList.some(u => u.email.toLowerCase() === 'que.euroscale@gmail.com');
      if (!hasSuperAdmin) {
        usersList.push({
          id: 'superadmin_fallback',
          fullName: 'Ahmad (Owner)',
          email: 'que.euroscale@gmail.com',
          role: 'admin',
          status: 'Active',
          createdBy: 'System'
        });
      }

      setUsers(usersList);
    } catch (err: any) {
      console.error('Failed to load users:', err);
      setError('Could not retrieve user directory. Please ensure you have administrator privileges.');
    } finally {
      setLoading(false);
    }
  };

  // Helper to initialize secondary firebase auth
  const getSecondaryAuth = () => {
    const secondaryAppName = 'SecondaryAuthApp';
    let secondaryApp;
    if (getApps().some(app => app.name === secondaryAppName)) {
      secondaryApp = getApp(secondaryAppName);
    } else {
      secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
    }
    return getAuth(secondaryApp);
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName || !email || !tempPassword) {
      setError('Please fill in all required fields.');
      return;
    }

    setActionLoading('creating');
    setError('');
    setSuccess('');

    try {
      // 1. Create the user in Firebase Authentication using secondary app instance
      // This prevents the admin from being signed out
      const secAuth = getSecondaryAuth();
      const userCredential = await createUserWithEmailAndPassword(secAuth, email.trim(), tempPassword);
      const newUid = userCredential.user.uid;

      // Immediately sign out from the secondary instance to clean up
      await signOut(secAuth);

      // 2. Create user document in firestore
      const userDocRef = doc(db, 'users', newUid);
      const newUserData = {
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        role,
        status,
        createdBy: currentUser.email,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now()
      };

      await setDoc(userDocRef, newUserData);

      // 3. Write Audit Log
      await addDoc(collection(db, 'auditLogs'), {
        action: 'User Created',
        timestamp: Timestamp.now(),
        userId: currentUser.email,
        details: `Successfully registered new user: ${fullName} (${email}) with role: ${role.toUpperCase()}.`
      });

      setSuccess(`User "${fullName}" has been created successfully.`);
      setShowAddModal(false);
      
      // Reset form
      setFullName('');
      setEmail('');
      setRole('manager');
      setStatus('Active');
      setTempPassword('');

      loadUsers();
    } catch (err: any) {
      console.error('Failed to create user:', err);
      setError(err?.message || 'Error occurred while creating user. Ensure the email is not already registered.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;

    setActionLoading('updating');
    setError('');
    setSuccess('');

    try {
      const userDocRef = doc(db, 'users', selectedUser.id);
      
      const changes: string[] = [];
      if (selectedUser.fullName !== editFullName) changes.push(`Name to: "${editFullName}"`);
      if (selectedUser.role !== editRole) changes.push(`Role to: ${editRole.toUpperCase()}`);
      if (selectedUser.status !== editStatus) changes.push(`Status to: ${editStatus}`);

      await updateDoc(userDocRef, {
        fullName: editFullName.trim(),
        role: editRole,
        status: editStatus,
        updatedAt: Timestamp.now()
      });

      // Write Audit Log for changes
      if (changes.length > 0) {
        if (selectedUser.role !== editRole) {
          await addDoc(collection(db, 'auditLogs'), {
            action: 'Role Changed',
            timestamp: Timestamp.now(),
            userId: currentUser.email,
            details: `Changed role of user ${selectedUser.email} from ${selectedUser.role.toUpperCase()} to ${editRole.toUpperCase()}.`
          });
        }
        if (selectedUser.status !== editStatus) {
          await addDoc(collection(db, 'auditLogs'), {
            action: 'User Disabled',
            timestamp: Timestamp.now(),
            userId: currentUser.email,
            details: `Updated account status of user ${selectedUser.email} to ${editStatus}.`
          });
        }

        await addDoc(collection(db, 'auditLogs'), {
          action: 'User Updated',
          timestamp: Timestamp.now(),
          userId: currentUser.email,
          details: `Modified user ${selectedUser.email}: ${changes.join(', ')}.`
        });
      }

      setSuccess(`User profile for "${editFullName}" updated successfully.`);
      setShowEditModal(false);
      loadUsers();
    } catch (err: any) {
      console.error('Failed to update user:', err);
      setError(err?.message || 'Failed to update user information.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleToggleStatus = async (user: User) => {
    setActionLoading(`status-${user.id}`);
    setError('');
    setSuccess('');
    const newStatus = user.status === 'Active' ? 'Inactive' : 'Active';

    try {
      const userDocRef = doc(db, 'users', user.id);
      await updateDoc(userDocRef, {
        status: newStatus,
        updatedAt: Timestamp.now()
      });

      // Write Audit Log
      await addDoc(collection(db, 'auditLogs'), {
        action: 'User Disabled',
        timestamp: Timestamp.now(),
        userId: currentUser.email,
        details: `Toggled user status for ${user.email} to ${newStatus}.`
      });

      setSuccess(`User "${user.fullName}" is now ${newStatus}.`);
      loadUsers();
    } catch (err: any) {
      console.error('Failed to toggle status:', err);
      setError('Failed to update user status. Ensure you have administrator rights.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleResetPassword = async (user: User) => {
    setActionLoading(`reset-${user.id}`);
    setError('');
    setSuccess('');

    try {
      await sendPasswordResetEmail(getAuth(), user.email);

      // Write Audit Log
      await addDoc(collection(db, 'auditLogs'), {
        action: 'Password Reset',
        timestamp: Timestamp.now(),
        userId: currentUser.email,
        details: `Requested a security password reset link for user: ${user.email}.`
      });

      setSuccess(`A password reset link has been dispatched to ${user.email}.`);
    } catch (err: any) {
      console.error('Failed to reset password:', err);
      setError('Could not trigger password reset. Please verify the email is valid.');
    } finally {
      setActionLoading(null);
    }
  };

  const filteredUsers = users.filter(u => 
    u.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.role.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      
      {/* Directory Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold font-display text-slate-900 dark:text-white flex items-center space-x-2">
            <Users className="w-6 h-6 text-blue-600" />
            <span>Authorized User Directory</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Admin-only management panel to add, configure roles, reset passwords, or suspend corporate accounts.
          </p>
        </div>

        <button
          onClick={() => {
            setError('');
            setSuccess('');
            setShowAddModal(true);
          }}
          className="flex items-center justify-center space-x-2 bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 px-4 rounded-xl shadow-md shadow-blue-500/10 transition-all text-xs cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          <span>Add Approved Personnel</span>
        </button>
      </div>

      {/* Global Alerts feedback */}
      {error && (
        <div className="p-4 bg-rose-50 dark:bg-rose-950/30 border border-rose-100 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs rounded-xl flex items-start space-x-2">
          <AlertCircle className="w-4.5 h-4.5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900 text-emerald-600 dark:text-emerald-400 text-xs rounded-xl flex items-start space-x-2">
          <CheckCircle className="w-4.5 h-4.5 shrink-0 mt-0.5" />
          <span>{success}</span>
        </div>
      )}

      {/* Search & Actions Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center gap-3">
        <div className="relative w-full sm:max-w-xs">
          <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
            <Search className="w-4 h-4" />
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, email, or role..."
            className="w-full pl-9 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs dark:text-white"
          />
        </div>

        <button
          onClick={loadUsers}
          className="p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 cursor-pointer"
          title="Reload User List"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Main List Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-16 flex flex-col items-center justify-center space-y-3">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
            <span className="text-xs text-slate-400 font-mono">Loading user directory...</span>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-16 text-center text-slate-400">
            <Users className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-700 mb-3" />
            <p className="text-xs">No active or inactive matching users found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/50 text-slate-400 text-[10px] font-bold uppercase tracking-wider font-mono border-b border-slate-100 dark:border-slate-800">
                  <th className="py-4 px-6">Name</th>
                  <th className="py-4 px-6">Email Address</th>
                  <th className="py-4 px-6">Role</th>
                  <th className="py-4 px-6">Status</th>
                  <th className="py-4 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs text-slate-600 dark:text-slate-300">
                {filteredUsers.map((user) => (
                  <tr key={user.id} className="hover:bg-slate-50/55 dark:hover:bg-slate-800/10 transition-colors">
                    <td className="py-4 px-6 font-semibold text-slate-900 dark:text-white">
                      {user.fullName}
                    </td>
                    <td className="py-4 px-6 font-mono text-slate-500 dark:text-slate-400">
                      {user.email}
                    </td>
                    <td className="py-4 px-6">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider font-mono ${
                        user.role === 'admin' 
                          ? 'bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 border border-red-100 dark:border-red-900/30' 
                          : user.role === 'manager'
                          ? 'bg-amber-50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400 border border-amber-100 dark:border-amber-900/30'
                          : 'bg-blue-50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400 border border-blue-100 dark:border-blue-900/30'
                      }`}>
                        {user.role}
                      </span>
                    </td>
                    <td className="py-4 px-6">
                      <span className={`inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                        user.status === 'Active'
                          ? 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${user.status === 'Active' ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                        <span>{user.status}</span>
                      </span>
                    </td>
                    <td className="py-4 px-6 text-right space-x-1">
                      {user.email !== 'que.euroscale@gmail.com' ? (
                        <>
                          <button
                            onClick={() => {
                              setSelectedUser(user);
                              setEditFullName(user.fullName);
                              setEditRole(user.role);
                              setEditStatus(user.status);
                              setShowEditModal(true);
                            }}
                            className="p-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-all cursor-pointer"
                            title="Edit Profile"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => handleToggleStatus(user)}
                            disabled={actionLoading !== null}
                            className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                              user.status === 'Active'
                                ? 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400'
                                : 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400'
                            }`}
                            title={user.status === 'Active' ? 'Disable User' : 'Enable User'}
                          >
                            {actionLoading === `status-${user.id}` ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Power className="w-3.5 h-3.5" />
                            )}
                          </button>

                          <button
                            onClick={() => handleResetPassword(user)}
                            disabled={actionLoading !== null}
                            className="p-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-all cursor-pointer"
                            title="Reset Security Password"
                          >
                            {actionLoading === `reset-${user.id}` ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Key className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </>
                      ) : (
                        <span className="text-[10px] text-slate-400 italic">Super User</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* --- ADD USER MODAL --- */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 w-full max-w-md overflow-hidden shadow-2xl animate-scale-in">
            <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center">
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center space-x-2">
                <UserPlus className="w-5 h-5 text-blue-600" />
                <span>Add Approved Personnel</span>
              </h3>
              <button 
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 font-bold text-lg cursor-pointer"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleAddUser} className="p-6 space-y-4">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="John Doe"
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="john.doe@company.com"
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs dark:text-white font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Assigned Role
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as any)}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs dark:text-white"
                  >
                    <option value="admin">Administrator</option>
                    <option value="manager">Manager</option>
                    <option value="viewer">Viewer</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Account Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as any)}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs dark:text-white"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Suspended</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Temporary Password
                </label>
                <input
                  type="text"
                  required
                  value={tempPassword}
                  onChange={(e) => setTempPassword(e.target.value)}
                  placeholder="Requires min 6 characters"
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs dark:text-white font-mono"
                />
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex space-x-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-white font-semibold rounded-xl text-xs transition-all cursor-pointer"
                >
                  Discard
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === 'creating'}
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-xs flex items-center justify-center space-x-2 transition-all cursor-pointer"
                >
                  {actionLoading === 'creating' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <span>Create User</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- EDIT USER MODAL --- */}
      {showEditModal && selectedUser && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 w-full max-w-md overflow-hidden shadow-2xl animate-scale-in">
            <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center">
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center space-x-2">
                <Edit2 className="w-5 h-5 text-blue-600" />
                <span>Edit User Profile</span>
              </h3>
              <button 
                onClick={() => setShowEditModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 font-bold text-lg cursor-pointer"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleEditUser} className="p-6 space-y-4">
              <div className="text-xs bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border border-slate-100 dark:border-slate-700">
                <span className="text-slate-400 uppercase tracking-wide font-bold font-mono block text-[9px]">Target Account</span>
                <span className="font-mono text-slate-800 dark:text-slate-200 block mt-0.5">{selectedUser.email}</span>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  placeholder="John Doe"
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Assigned Role
                  </label>
                  <select
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as any)}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs dark:text-white"
                  >
                    <option value="admin">Administrator</option>
                    <option value="manager">Manager</option>
                    <option value="viewer">Viewer</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Account Status
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as any)}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs dark:text-white"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Suspended</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex space-x-3">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-white font-semibold rounded-xl text-xs transition-all cursor-pointer"
                >
                  Discard
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === 'updating'}
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-xs flex items-center justify-center space-x-2 transition-all cursor-pointer"
                >
                  {actionLoading === 'updating' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <span>Save Changes</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
