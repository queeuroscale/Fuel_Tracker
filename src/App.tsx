import React, { useState, useEffect } from 'react';
import { onAuthStateChanged, signOut, updatePassword, User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc, query, collection, where, getDocs, addDoc, Timestamp } from 'firebase/firestore';
import { auth, db } from './firebase';
import PublicSubmit from './components/PublicSubmit';
import LoginPage from './components/LoginPage';
import AdminDashboard from './components/AdminDashboard';
import EventManager from './components/EventManager';
import VehicleManager from './components/VehicleManager';
import FuelRecordsManager from './components/FuelRecordsManager';
import ReportsManager from './components/ReportsManager';
import ExpenseManager from './components/ExpenseManager';
import UserManagement from './components/UserManagement';
import SettingsManager from './components/SettingsManager';
import { 
  LayoutDashboard, Calendar, Car, ClipboardList, Sun, Moon, LogOut, 
  ShieldAlert, Sparkles, Navigation, FileText, Users, Settings, Key, 
  AlertCircle, CheckCircle, Loader2, X, Menu, ChevronLeft, ChevronRight,
  History
} from 'lucide-react';
import AuditLogManager from './components/AuditLogManager';

export default function App() {
  // Theme state
  const [isDark, setIsDark] = useState(() => {
    return document.documentElement.classList.contains('dark') || 
           localStorage.getItem('theme') === 'dark';
  });

  // Routing State: 'submit-fuel' vs 'admin'
  const [route, setRoute] = useState<'submit-fuel' | 'admin'>(() => {
    return window.location.pathname === '/submit-fuel' ? 'submit-fuel' : 'admin';
  });

  // Admin section sub-tab
  const [activeTab, setActiveTab] = useState('dashboard');

  // Mobile navigation drawers and collapsible sidebars
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  // Monitor screen size to handle default sidebar state on tablet
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768 && window.innerWidth <= 1024) {
        setIsSidebarCollapsed(true);
      } else if (window.innerWidth > 1024) {
        setIsSidebarCollapsed(false);
      }
    };
    handleResize(); // Initial check
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Auth User state: role supporting 'admin' | 'manager' | 'viewer'
  const [user, setUser] = useState<{ email: string; role: 'admin' | 'manager' | 'viewer'; fullName?: string; isBypass?: boolean } | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Self-service password change modal state
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passLoading, setPassLoading] = useState(false);
  const [passError, setPassError] = useState('');
  const [passSuccess, setPassSuccess] = useState('');

  // Sync dark theme
  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [isDark]);

  // Render Sidebar Contents helper for DRY implementation
  const renderSidebarContents = (isCollapsed: boolean, isMobile: boolean) => {
    return (
      <div className="flex flex-col h-full justify-between select-none">
        <div>
          {/* Sidebar Branding Header */}
          <div className={`p-4 flex items-center justify-between border-b border-slate-850/80 ${isCollapsed && !isMobile ? 'justify-center' : ''}`}>
            {(!isCollapsed || isMobile) ? (
              <div className="flex items-center space-x-2 animate-fade-in">
                <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold font-display text-sm shadow-md shadow-blue-500/10">
                  FT
                </div>
                <span className="font-bold text-white font-display tracking-tight text-sm">
                  FuelTrack <span className="text-blue-500">Event</span>
                </span>
              </div>
            ) : (
              <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center text-white font-bold font-display text-base shadow-md shadow-blue-500/10" title="FuelTrack Event">
                FT
              </div>
            )}

            {(!isCollapsed || isMobile) ? (
              <button
                onClick={() => setIsDark(!isDark)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-amber-500 transition-all cursor-pointer"
                title="Toggle Theme"
              >
                {isDark ? <Sun className="w-4.5 h-4.5 text-amber-500" /> : <Moon className="w-4.5 h-4.5 text-slate-400" />}
              </button>
            ) : null}
          </div>

          {/* User Metadata Profile Card */}
          <div className={`p-3 mx-3.5 my-4 bg-slate-800/40 rounded-xl border border-slate-850/70 space-y-2 ${isCollapsed && !isMobile ? 'mx-2 px-1 text-center flex flex-col items-center' : ''}`}>
            <div className={`flex items-center space-x-2.5 ${isCollapsed && !isMobile ? 'flex-col space-x-0 space-y-1.5' : ''}`}>
              <div className="w-8 h-8 rounded-full bg-slate-700 text-white flex items-center justify-center font-bold text-xs uppercase font-mono border border-slate-600/80 shrink-0">
                {user?.role.substring(0, 2)}
              </div>
              {(!isCollapsed || isMobile) ? (
                <div className="truncate text-xs">
                  <span className="font-bold text-white truncate block max-w-[130px]" title={user?.email}>{user?.email}</span>
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold font-mono block mt-0.5">{user?.role} role</span>
                </div>
              ) : (
                <span className="text-[9px] text-slate-400 uppercase font-bold font-mono tracking-tighter">{user?.role}</span>
              )}
            </div>

            {(!isCollapsed || isMobile) && user && !user.isBypass && (
              <button
                onClick={() => {
                  setPassError('');
                  setPassSuccess('');
                  setShowPasswordModal(true);
                  if (isMobile) setIsMobileMenuOpen(false);
                }}
                className="w-full text-left text-[10px] text-blue-400 hover:text-blue-300 font-semibold hover:underline pt-1.5 border-t border-slate-800/70 flex items-center space-x-1 cursor-pointer"
              >
                <Key className="w-3 h-3" />
                <span>Change Password</span>
              </button>
            )}
          </div>

          {/* Navigation Menu Rails dynamically based on defined permissions */}
          <nav className="px-3 space-y-1">
            {/* 1. Dashboard Overview - All roles */}
            <button
              onClick={() => {
                setActiveTab('dashboard');
                if (isMobile) setIsMobileMenuOpen(false);
              }}
              className={`w-full flex items-center rounded-xl text-xs font-semibold tracking-wide transition-all ${
                isCollapsed && !isMobile ? 'justify-center p-2.5' : 'space-x-3 px-3.5 py-2.5'
              } ${
                activeTab === 'dashboard'
                  ? 'bg-slate-850 text-slate-50 shadow-md shadow-black/20 font-bold border-l-2 border-blue-500'
                  : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
              }`}
              title={isCollapsed ? "Dashboard Overview" : ""}
            >
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              {(!isCollapsed || isMobile) && <span>Dashboard Overview</span>}
            </button>

            {/* 2. Fuel Submissions - Admin, Manager */}
            {user && (user.role === 'admin' || user.role === 'manager') && (
              <button
                onClick={() => {
                  setActiveTab('fuel');
                  if (isMobile) setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center rounded-xl text-xs font-semibold tracking-wide transition-all ${
                  isCollapsed && !isMobile ? 'justify-center p-2.5' : 'space-x-3 px-3.5 py-2.5'
                } ${
                  activeTab === 'fuel'
                    ? 'bg-slate-850 text-slate-50 shadow-md shadow-black/20 font-bold border-l-2 border-blue-500'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
                title={isCollapsed ? "Fuel Submissions" : ""}
              >
                <ClipboardList className="w-4 h-4 shrink-0 text-sky-400" />
                {(!isCollapsed || isMobile) && <span>Fuel Submissions</span>}
              </button>
            )}

            {/* 3. Corporate Events - Admin, Manager */}
            {user && (user.role === 'admin' || user.role === 'manager') && (
              <button
                onClick={() => {
                  setActiveTab('events');
                  if (isMobile) setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center rounded-xl text-xs font-semibold tracking-wide transition-all ${
                  isCollapsed && !isMobile ? 'justify-center p-2.5' : 'space-x-3 px-3.5 py-2.5'
                } ${
                  activeTab === 'events'
                    ? 'bg-slate-850 text-slate-50 shadow-md shadow-black/20 font-bold border-l-2 border-blue-500'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
                title={isCollapsed ? "Corporate Events" : ""}
              >
                <Calendar className="w-4 h-4 shrink-0 text-amber-400" />
                {(!isCollapsed || isMobile) && <span>Corporate Events</span>}
              </button>
            )}

            {/* 4. Vehicle Fleet - Admin, Manager */}
            {user && (user.role === 'admin' || user.role === 'manager') && (
              <button
                onClick={() => {
                  setActiveTab('vehicles');
                  if (isMobile) setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center rounded-xl text-xs font-semibold tracking-wide transition-all ${
                  isCollapsed && !isMobile ? 'justify-center p-2.5' : 'space-x-3 px-3.5 py-2.5'
                } ${
                  activeTab === 'vehicles'
                    ? 'bg-slate-850 text-slate-50 shadow-md shadow-black/20 font-bold border-l-2 border-blue-500'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
                title={isCollapsed ? "Vehicle Fleet" : ""}
              >
                <Car className="w-4 h-4 shrink-0 text-emerald-400" />
                {(!isCollapsed || isMobile) && <span>Vehicle Fleet</span>}
              </button>
            )}

            {/* 5. Event Expenses - Admin, Manager */}
            {user && (user.role === 'admin' || user.role === 'manager') && (
              <button
                onClick={() => {
                  setActiveTab('expenses');
                  if (isMobile) setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center rounded-xl text-xs font-semibold tracking-wide transition-all ${
                  isCollapsed && !isMobile ? 'justify-center p-2.5' : 'space-x-3 px-3.5 py-2.5'
                } ${
                  activeTab === 'expenses'
                    ? 'bg-slate-850 text-slate-50 shadow-md shadow-black/20 font-bold border-l-2 border-blue-500'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
                title={isCollapsed ? "Event Expenses" : ""}
              >
                <ClipboardList className="w-4 h-4 shrink-0 text-indigo-400" />
                {(!isCollapsed || isMobile) && <span>Event Expenses</span>}
              </button>
            )}

            {/* 6. Finance & Reports - All roles */}
            <button
              onClick={() => {
                setActiveTab('reports');
                if (isMobile) setIsMobileMenuOpen(false);
              }}
              className={`w-full flex items-center rounded-xl text-xs font-semibold tracking-wide transition-all ${
                isCollapsed && !isMobile ? 'justify-center p-2.5' : 'space-x-3 px-3.5 py-2.5'
              } ${
                activeTab === 'reports'
                  ? 'bg-slate-850 text-slate-50 shadow-md shadow-black/20 font-bold border-l-2 border-blue-500'
                  : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
              }`}
              title={isCollapsed ? "Finance & Reports" : ""}
            >
              <FileText className="w-4 h-4 shrink-0 text-rose-400" />
              {(!isCollapsed || isMobile) && <span>Finance & Reports</span>}
            </button>

            {/* 7. User Directory - Admin only */}
            {user && user.role === 'admin' && (
              <button
                onClick={() => {
                  setActiveTab('users');
                  if (isMobile) setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center rounded-xl text-xs font-semibold tracking-wide transition-all ${
                  isCollapsed && !isMobile ? 'justify-center p-2.5' : 'space-x-3 px-3.5 py-2.5'
                } ${
                  activeTab === 'users'
                    ? 'bg-slate-850 text-slate-50 shadow-md shadow-black/20 font-bold border-l-2 border-blue-500'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
                title={isCollapsed ? "User Management" : ""}
              >
                <Users className="w-4 h-4 shrink-0 text-teal-400" />
                {(!isCollapsed || isMobile) && <span>User Management</span>}
              </button>
            )}

            {/* 7b. Audit Log - Admin only */}
            {user && user.role === 'admin' && (
              <button
                onClick={() => {
                  setActiveTab('audit');
                  if (isMobile) setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center rounded-xl text-xs font-semibold tracking-wide transition-all ${
                  isCollapsed && !isMobile ? 'justify-center p-2.5' : 'space-x-3 px-3.5 py-2.5'
                } ${
                  activeTab === 'audit'
                    ? 'bg-slate-850 text-slate-50 shadow-md shadow-black/20 font-bold border-l-2 border-blue-500'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
                title={isCollapsed ? "Audit Log" : ""}
              >
                <History className="w-4 h-4 shrink-0 text-purple-400" />
                {(!isCollapsed || isMobile) && <span>Audit Log</span>}
              </button>
            )}

            {/* 8. System Settings - Admin only */}
            {user && user.role === 'admin' && (
              <button
                onClick={() => {
                  setActiveTab('settings');
                  if (isMobile) setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center rounded-xl text-xs font-semibold tracking-wide transition-all ${
                  isCollapsed && !isMobile ? 'justify-center p-2.5' : 'space-x-3 px-3.5 py-2.5'
                } ${
                  activeTab === 'settings'
                    ? 'bg-slate-850 text-slate-50 shadow-md shadow-black/20 font-bold border-l-2 border-blue-500'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
                title={isCollapsed ? "System Settings" : ""}
              >
                <Settings className="w-4 h-4 shrink-0 text-slate-400" />
                {(!isCollapsed || isMobile) && <span>System Settings</span>}
              </button>
            )}
          </nav>
        </div>

        {/* Sidebar Footer utilities */}
        <div className="p-3 border-t border-slate-850 space-y-1.5">
          <button
            onClick={() => {
              navigateTo('submit-fuel');
              if (isMobile) setIsMobileMenuOpen(false);
            }}
            className={`w-full flex items-center text-xs font-medium text-slate-400 hover:bg-slate-800 hover:text-white rounded-xl transition-all cursor-pointer ${
              isCollapsed && !isMobile ? 'justify-center py-2.5' : 'justify-between px-3 py-2'
            }`}
            title="Public Form"
          >
            <div className="flex items-center space-x-2">
              <Navigation className="w-4 h-4 text-blue-400 shrink-0" />
              {(!isCollapsed || isMobile) && <span>Public Form</span>}
            </div>
            {(!isCollapsed || isMobile) && (
              <span className="text-[9px] bg-blue-950 text-blue-400 px-1.5 py-0.5 rounded-md font-bold uppercase border border-blue-900/50">Form</span>
            )}
          </button>

          <button
            onClick={handleLogout}
            className={`w-full flex items-center text-xs font-semibold text-rose-400 hover:bg-rose-950/30 hover:text-rose-300 rounded-xl transition-all cursor-pointer ${
              isCollapsed && !isMobile ? 'justify-center p-2.5' : 'space-x-3 px-3.5 py-2.5'
            }`}
            title="Log Out Session"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {(!isCollapsed || isMobile) && <span>Log Out Session</span>}
          </button>
        </div>
      </div>
    );
  };

  // Synchronize browser history and URL routes
  useEffect(() => {
    const handlePopState = () => {
      setRoute(window.location.pathname === '/submit-fuel' ? 'submit-fuel' : 'admin');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Listen to Auth changes with strict Firestore Active status checks
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser: FirebaseUser | null) => {
      setAuthLoading(true);
      if (firebaseUser) {
        const email = firebaseUser.email || '';
        
        try {
          // Attempt to retrieve user info from Firestore Users collection
          let userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
          let userData = userDoc.exists() ? userDoc.data() : null;

          if (!userData) {
            // Fallback query by email address (in case document ID isn't the UID)
            const q = query(collection(db, 'users'), where('email', '==', email.toLowerCase().trim()));
            const qSnap = await getDocs(q);
            if (!qSnap.empty) {
              userData = qSnap.docs[0].data();
            }
          }

          const isSuperAdmin = email.toLowerCase() === 'que.euroscale@gmail.com';

          // Block unregistered or inactive accounts
          if (!userData && !isSuperAdmin) {
            console.warn("Account has not been pre-registered in user directory.");
            await signOut(auth);
            setUser(null);
          } else if (userData && userData.status !== 'Active') {
            console.warn("Account status is inactive/suspended.");
            await signOut(auth);
            setUser(null);
          } else {
            // Assign role
            const role = userData?.role || (isSuperAdmin ? 'admin' : 'viewer');
            const fullName = userData?.fullName || (isSuperAdmin ? 'Super Admin' : 'Staff Viewer');
            setUser({ email, role, fullName });
          }
        } catch (err) {
          console.error("Failed to query user registration state during auth-listener:", err);
          setUser(null);
        }
      } else {
        // Only clear if not in bypass state
        setUser(current => current?.isBypass ? current : null);
      }
      setAuthLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Track session login audit log securely once per user email session
  useEffect(() => {
    if (user) {
      const sessionKey = `fueltrack_logged_in_${user.email}`;
      const hasLoggedThisSession = sessionStorage.getItem(sessionKey);
      if (!hasLoggedThisSession) {
        sessionStorage.setItem(sessionKey, 'true');
        const writeLoginAudit = async () => {
          try {
            await addDoc(collection(db, 'auditLogs'), {
              action: 'Login',
              timestamp: Timestamp.now(),
              userId: user.email,
              details: `Session initiated. Successfully authenticated under the ${user.role.toUpperCase()} security clearance group.`
            });
          } catch (err) {
            console.error("Failed to write login audit log:", err);
          }
        };
        writeLoginAudit();
      }

      // Reset to default tab if current tab is restricted for role
      const isTabRestricted = (tab: string) => {
        if (user.role === 'viewer') {
          return tab !== 'dashboard' && tab !== 'reports';
        }
        if (user.role === 'manager') {
          return tab === 'users' || tab === 'settings' || tab === 'audit';
        }
        return false;
      };

      if (isTabRestricted(activeTab)) {
        setActiveTab('dashboard');
      }
    }
  }, [user, activeTab]);

  // Set Routing path
  const navigateTo = (newRoute: 'submit-fuel' | 'admin') => {
    const path = newRoute === 'submit-fuel' ? '/submit-fuel' : '/';
    window.history.pushState({}, '', path);
    setRoute(newRoute);
  };

  // Demo Sandbox Bypass logins supporting Viewer as well
  const handleBypassLogin = (role: 'admin' | 'manager' | 'viewer') => {
    setUser({
      email: role === 'admin' 
        ? 'demo.admin@fueltrack.com' 
        : role === 'manager' 
        ? 'demo.manager@fueltrack.com' 
        : 'demo.viewer@fueltrack.com',
      role,
      fullName: role === 'admin' ? 'Demo Admin' : role === 'manager' ? 'Demo Manager' : 'Demo Viewer',
      isBypass: true
    });
  };

  const handleLogout = async () => {
    if (user?.isBypass) {
      setUser(null);
    } else {
      await signOut(auth);
    }
  };

  const handleSelfPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError('');
    setPassSuccess('');

    if (newPassword.length < 6) {
      setPassError('Password must be at least 6 characters in length.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPassError('Passwords do not match.');
      return;
    }

    setPassLoading(true);

    try {
      if (auth.currentUser) {
        await updatePassword(auth.currentUser, newPassword);
        
        // Log Audit Action
        await addDoc(collection(db, 'auditLogs'), {
          action: 'Password Change',
          timestamp: Timestamp.now(),
          userId: user?.email || 'Self Service',
          details: `User password successfully changed via profile self-service panel.`
        });

        setPassSuccess('Your password has been changed successfully!');
        setNewPassword('');
        setConfirmPassword('');
        setTimeout(() => {
          setShowPasswordModal(false);
          setPassSuccess('');
        }, 1500);
      } else {
        throw new Error("Active session not found. Please log out and sign in again.");
      }
    } catch (err: any) {
      console.error("Self service password reset failed:", err);
      if (err.code === 'auth/requires-recent-login') {
        setPassError('Security trigger: Please log out and log back in before updating your password.');
      } else {
        setPassError(err?.message || 'Failed to update credentials.');
      }
    } finally {
      setPassLoading(false);
    }
  };

  // Render Public page directly
  if (route === 'submit-fuel') {
    return (
      <PublicSubmit 
        isDark={isDark} 
        onNavigateToDashboard={() => navigateTo('admin')} 
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F1F5F9] dark:bg-slate-950 text-slate-800 dark:text-slate-100 transition-colors duration-300">
      
      {/* If not logged in inside Admin route, show login screen */}
      {!user ? (
        <div className="relative">
          {/* Quick float bar to jump to Public Submission Form */}
          <div className="absolute top-4 right-4 z-10 animate-fade-in">
            <button
              onClick={() => navigateTo('submit-fuel')}
              className="text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white py-2.5 px-4 rounded-xl shadow-md shadow-blue-500/10 cursor-pointer"
            >
              Public Form &rarr;
            </button>
          </div>
          {authLoading ? (
            <div className="min-h-screen flex flex-col items-center justify-center space-y-4">
              <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
              <span className="text-xs text-slate-400 font-mono tracking-widest uppercase">Verifying Authorization...</span>
            </div>
          ) : (
            <LoginPage onBypassLogin={handleBypassLogin} />
          )}
        </div>
      ) : (
        /* Authenticated Admin & Management Dashboard Layout */
        <div className="flex flex-col md:flex-row min-h-screen relative">
          
          {/* Mobile Sticky Navbar Header */}
          <header className="flex md:hidden h-16 bg-slate-900 border-b border-slate-800 text-slate-200 px-4 items-center justify-between sticky top-0 z-30 select-none w-full">
            <div className="flex items-center space-x-3">
              <button
                onClick={() => setIsMobileMenuOpen(true)}
                className="p-1.5 rounded-lg hover:bg-slate-850 text-slate-400 active:scale-95 transition-all"
                title="Open Navigation"
              >
                <Menu className="w-6 h-6" />
              </button>
              <div className="flex items-center space-x-1.5">
                <div className="w-7 h-7 rounded-md bg-blue-600 flex items-center justify-center text-white font-bold text-xs">
                  FT
                </div>
                <span className="font-bold text-white tracking-tight text-xs font-display">
                  FuelTrack <span className="text-blue-500">Event</span>
                </span>
              </div>
            </div>

            <div className="flex items-center space-x-1">
              <button
                onClick={() => setIsDark(!isDark)}
                className="p-2 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-amber-500 transition-all cursor-pointer"
                title="Toggle Mode"
              >
                {isDark ? <Sun className="w-4.5 h-4.5 text-amber-500" /> : <Moon className="w-4.5 h-4.5 text-slate-400" />}
              </button>
            </div>
          </header>

          {/* Collapsible Overlay Backdrop for Mobile Drawer */}
          {isMobileMenuOpen && (
            <div 
              className="fixed inset-0 bg-black/60 z-40 md:hidden backdrop-blur-sm transition-opacity duration-350"
              onClick={() => setIsMobileMenuOpen(false)}
            />
          )}

          {/* Slide-out Mobile Drawer Navigation */}
          <aside className={`fixed inset-y-0 left-0 w-64 bg-slate-900 text-slate-300 border-r border-slate-800 flex flex-col justify-between z-50 md:hidden transition-transform duration-300 ease-out transform ${
            isMobileMenuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
          }`}>
            <div className="absolute top-4 right-4">
              <button
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-800 hover:text-white transition-all cursor-pointer"
                title="Close Navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderSidebarContents(false, true)}
          </aside>
          
          {/* Permanent / Collapsible Left Navigation Sidebar (Tablet & Desktop) */}
          <aside className={`hidden md:flex flex-col justify-between shrink-0 bg-slate-900 text-slate-300 border-r border-slate-800 transition-all duration-300 ease-in-out relative ${
            isSidebarCollapsed ? 'w-20' : 'w-64'
          }`}>
            {/* Sidebar toggle button positioned on boundary */}
            <button
              onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
              className="absolute top-5 -right-3 bg-slate-800 border border-slate-700 text-slate-400 hover:text-white w-6 h-6 rounded-full flex items-center justify-center shadow-md hover:bg-slate-700 active:scale-95 transition-all z-20"
              title={isSidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              {isSidebarCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
            </button>

            {renderSidebarContents(isSidebarCollapsed, false)}
          </aside>

          {/* Main Dashboard Panel Workspace */}
          <main className="flex-1 p-4 md:p-6 lg:p-8 overflow-y-auto max-w-7xl mx-auto w-full">
            {/* Top mini header bar for tab indicator info */}
            <div className="flex justify-between items-center mb-6">
              <div className="flex items-center space-x-2">
                <span className="text-[10px] font-bold tracking-wider uppercase font-mono text-slate-400">ADMIN workspace</span>
                <span className="text-slate-300 dark:text-slate-850">/</span>
                <span className="text-[10px] font-bold tracking-wider uppercase font-mono text-blue-600 dark:text-blue-400">{activeTab}</span>
              </div>
              
              {user.isBypass && (
                <div className="flex items-center space-x-1.5 bg-amber-50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900 text-amber-600 dark:text-amber-400 py-1 px-2.5 rounded-lg text-[10px] font-semibold uppercase tracking-wider">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Sandbox Demo Mode</span>
                </div>
              )}
            </div>

            {/* Render selected workspace tabs */}
            {activeTab === 'dashboard' && (
              <AdminDashboard 
                userRole={user.role} 
                onNavigateToTab={(tab) => {
                  // Fallback route checks in case they click link cards in the dashboard
                  if (user.role === 'viewer' && tab !== 'reports' && tab !== 'dashboard') return;
                  setActiveTab(tab);
                }} 
              />
            )}
            
            {activeTab === 'fuel' && (user.role === 'admin' || user.role === 'manager') && (
              <FuelRecordsManager userRole={user.role} currentUser={user} />
            )}

            {activeTab === 'events' && (user.role === 'admin' || user.role === 'manager') && (
              <EventManager userRole={user.role} />
            )}

            {activeTab === 'vehicles' && (user.role === 'admin' || user.role === 'manager') && (
              <VehicleManager userRole={user.role} />
            )}

            {activeTab === 'expenses' && (user.role === 'admin' || user.role === 'manager') && (
              <ExpenseManager user={user} />
            )}

            {activeTab === 'reports' && (
              <ReportsManager user={user} />
            )}

            {activeTab === 'users' && user.role === 'admin' && (
              <UserManagement currentUser={user} />
            )}

            {activeTab === 'audit' && user.role === 'admin' && (
              <AuditLogManager currentUser={user} />
            )}

            {activeTab === 'settings' && user.role === 'admin' && (
              <SettingsManager user={user} />
            )}
          </main>

        </div>
      )}

      {/* --- SELF SERVICE PASSWORD CHANGE MODAL --- */}
      {showPasswordModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 w-full max-w-sm overflow-hidden shadow-2xl animate-scale-in">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center space-x-2">
                <Key className="w-4 h-4 text-blue-500" />
                <span>Change Account Password</span>
              </h3>
              <button 
                onClick={() => setShowPasswordModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 font-bold text-base cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSelfPasswordChange} className="p-5 space-y-4">
              {passError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-100 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs rounded-xl flex items-start space-x-2">
                  <AlertCircle className="w-4.5 h-4.5 shrink-0 mt-0.5" />
                  <span>{passError}</span>
                </div>
              )}

              {passSuccess && (
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900 text-emerald-600 dark:text-emerald-400 text-xs rounded-xl flex items-start space-x-2">
                  <CheckCircle className="w-4.5 h-4.5 shrink-0 mt-0.5" />
                  <span>{passSuccess}</span>
                </div>
              )}

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  New Password
                </label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs dark:text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Confirm Password
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat new password"
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs dark:text-white font-mono"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex space-x-2">
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-white font-semibold rounded-xl text-xs transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={passLoading}
                  className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-xs flex items-center justify-center space-x-1.5 transition-all cursor-pointer"
                >
                  {passLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <span>Update</span>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
