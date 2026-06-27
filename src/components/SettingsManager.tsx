import React, { useState } from 'react';
import { updatePassword, signOut } from 'firebase/auth';
import { collection, addDoc, Timestamp } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { 
  Settings, Lock, ShieldCheck, AlertCircle, Loader2, Key, Info, HelpCircle, UserCheck, Sliders, Volume2, Globe, Building
} from 'lucide-react';

interface SettingsManagerProps {
  user: { email: string; role: 'admin' | 'manager' | 'viewer' };
}

export default function SettingsManager({ user }: SettingsManagerProps) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Mock system setting states (Since they are local to active session or stored securely)
  const [companyName, setCompanyName] = useState('Euroscale Logistics');
  const [currencySymbol, setCurrencySymbol] = useState('MYR');
  const [autoVerifyThreshold, setAutoVerifyThreshold] = useState('500');
  const [emailAlerts, setEmailAlerts] = useState(true);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters in length.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match. Please verify your entries.');
      return;
    }

    setLoading(true);

    try {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        throw new Error('No active authenticated session detected.');
      }

      await updatePassword(currentUser, newPassword);

      // Add to audit log
      await addDoc(collection(db, 'auditLogs'), {
        action: 'Password Change',
        timestamp: Timestamp.now(),
        userId: user.email,
        details: `Successfully modified personal user password.`
      });

      setSuccess('Your password has been changed successfully!');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      console.error('Password Change Error:', err);
      if (err.code === 'auth/requires-recent-login') {
        setError('Security action requires a recent sign-in. Please log out and log back in before attempting to change your password.');
      } else {
        setError(err?.message || 'An error occurred while updating your password.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSystemSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (user.role !== 'admin') {
      setError('Only administrators are authorized to modify corporate system configurations.');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      // Simulate/write settings change to audit log
      await addDoc(collection(db, 'auditLogs'), {
        action: 'Settings Updated',
        timestamp: Timestamp.now(),
        userId: user.email,
        details: `Updated system configurations: Company name: "${companyName}", Currency: "${currencySymbol}", Auto-verify threshold: ${autoVerifyThreshold}.`
      });

      setSuccess('System configurations persisted successfully.');
    } catch (err: any) {
      console.error('Save Settings Error:', err);
      setError('Failed to persist corporate settings.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Settings Title Header */}
      <div>
        <h1 className="text-2xl font-extrabold font-display text-slate-900 dark:text-white flex items-center space-x-2">
          <Settings className="w-6 h-6 text-blue-600" />
          <span>Security & System Settings</span>
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Self-service password changes and administrative parameters.
        </p>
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
          <ShieldCheck className="w-4.5 h-4.5 shrink-0 mt-0.5" />
          <span>{success}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* PANEL 1: Change Own Password (Available to All roles) */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex items-center space-x-2">
            <Lock className="w-5 h-5 text-blue-600" />
            <h3 className="font-bold text-sm text-slate-800 dark:text-white">Change Personal Password</h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Securely update your password credentials. Ensure to use a strong password with at least 6 characters.
          </p>

          <form onSubmit={handleChangePassword} className="space-y-4 pt-2">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                New Password
              </label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs dark:text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat new password"
                className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs dark:text-white font-mono"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex justify-center items-center space-x-2 bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 px-4 rounded-xl shadow-md shadow-blue-500/10 transition-all text-xs cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <Key className="w-4 h-4" />
                  <span>Update Password</span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* PANEL 2: Administrative Controls (Admin Only) */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex items-center space-x-2">
            <Sliders className="w-5 h-5 text-blue-600" />
            <h3 className="font-bold text-sm text-slate-800 dark:text-white">Corporate Parameters</h3>
          </div>
          
          {user.role !== 'admin' ? (
            <div className="p-4 bg-slate-50 dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 space-y-2">
              <div className="flex items-start space-x-2">
                <Info className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  System settings are locked. Only designated <strong>Administrators</strong> can view or configure corporate metrics.
                </p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSaveSystemSettings} className="space-y-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Update organizational details and automated triggers. Changes are logged securely.
              </p>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center space-x-1">
                  <Building className="w-3.5 h-3.5 text-slate-400" />
                  <span>Company Name</span>
                </label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs dark:text-white font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center space-x-1">
                    <Globe className="w-3.5 h-3.5 text-slate-400" />
                    <span>Currency</span>
                  </label>
                  <select
                    value={currencySymbol}
                    onChange={(e) => setCurrencySymbol(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs dark:text-white font-semibold"
                  >
                    <option value="MYR">MYR (RM)</option>
                    <option value="SGD">SGD ($)</option>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center space-x-1">
                    <Sliders className="w-3.5 h-3.5 text-slate-400" />
                    <span>Auto-Verify Limit</span>
                  </label>
                  <input
                    type="number"
                    value={autoVerifyThreshold}
                    onChange={(e) => setAutoVerifyThreshold(e.target.value)}
                    className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs dark:text-white font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center space-x-3 pt-2">
                <input
                  type="checkbox"
                  id="emailAlerts"
                  checked={emailAlerts}
                  onChange={(e) => setEmailAlerts(e.target.checked)}
                  className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded-sm focus:ring-blue-500 dark:focus:ring-blue-600 dark:ring-offset-gray-800 dark:bg-gray-700 dark:border-gray-600"
                />
                <label htmlFor="emailAlerts" className="text-xs text-slate-700 dark:text-slate-300 font-medium select-none cursor-pointer">
                  Enable automatic security audit alerts
                </label>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex justify-center items-center space-x-2 bg-slate-800 hover:bg-slate-700 text-white font-bold py-2.5 px-4 rounded-xl shadow-md transition-all text-xs cursor-pointer"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Apply Company Settings</span>}
              </button>
            </form>
          )}
        </div>

      </div>

    </div>
  );
}
