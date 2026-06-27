import React, { useState } from 'react';
import { signInWithEmailAndPassword, sendPasswordResetEmail, signInWithPopup, GoogleAuthProvider, signOut } from 'firebase/auth';
import { query, collection, where, getDocs } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { ShieldCheck, LogIn, Key, Loader2, AlertCircle, Info, Mail, Lock, Sparkles } from 'lucide-react';

interface LoginPageProps {
  onBypassLogin: (role: 'admin' | 'manager' | 'viewer') => void;
}

export default function LoginPage({ onBypassLogin }: LoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showForgot, setShowForgot] = useState(false);

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Please fill in both email and password.');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      // 1. Sign in with Firebase Authentication
      const userCredential = await signInWithEmailAndPassword(auth, email.trim(), password);
      const user = userCredential.user;

      // 2. Query the users collection to verify email and check active status
      const q = query(collection(db, 'users'), where('email', '==', email.trim().toLowerCase()));
      const querySnapshot = await getDocs(q);

      const isSuperAdmin = email.trim().toLowerCase() === 'que.euroscale@gmail.com';

      if (querySnapshot.empty && !isSuperAdmin) {
        await signOut(auth);
        throw new Error('Your account has not been authorized. Please contact your administrator.');
      }

      if (!querySnapshot.empty) {
        const userData = querySnapshot.docs[0].data();
        if (userData.status !== 'Active') {
          await signOut(auth);
          throw new Error('Your account has not been authorized. Please contact your administrator.');
        }
      }
      
      setSuccess('Login successful! Redirecting...');
    } catch (err: any) {
      console.error("Email Login Error:", err);
      // Map common Firebase auth errors to the requested access denied message or invalid credentials
      if (err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
        setError('Your account has not been authorized. Please contact your administrator.');
      } else {
        setError(err?.message || 'Your account has not been authorized. Please contact your administrator.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      setError('Please enter your email address first.');
      return;
    }

    setResetLoading(true);
    setError('');
    setSuccess('');

    try {
      await sendPasswordResetEmail(auth, email.trim());
      setSuccess('A password reset link has been sent to your email address.');
      setShowForgot(false);
    } catch (err: any) {
      console.error("Password Reset Error:", err);
      setError(err?.message || 'Failed to send password reset email. Please ensure the email is correct.');
    } finally {
      setResetLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const provider = new GoogleAuthProvider();
      const userCredential = await signInWithPopup(auth, provider);
      const user = userCredential.user;
      const userEmail = user.email || '';

      const q = query(collection(db, 'users'), where('email', '==', userEmail.toLowerCase()));
      const querySnapshot = await getDocs(q);

      const isSuperAdmin = userEmail.toLowerCase() === 'que.euroscale@gmail.com';

      if (querySnapshot.empty && !isSuperAdmin) {
        await signOut(auth);
        throw new Error('Your account has not been authorized. Please contact your administrator.');
      }

      if (!querySnapshot.empty) {
        const userData = querySnapshot.docs[0].data();
        if (userData.status !== 'Active') {
          await signOut(auth);
          throw new Error('Your account has not been authorized. Please contact your administrator.');
        }
      }

      setSuccess('Google sign-in successful!');
    } catch (err: any) {
      console.error("Google Auth Error:", err);
      if (err?.code === 'auth/popup-blocked') {
        setError('Login popup was blocked by your browser. Please allow popups or use Email Login.');
      } else {
        setError(err?.message || 'Your account has not been authorized. Please contact your administrator.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 transition-colors duration-300">
      <div className="sm:mx-auto sm:w-full sm:max-w-md animate-fade-in">
        {/* Core Brand Logo */}
        <div className="flex justify-center">
          <div className="w-12 h-12 rounded-2xl bg-blue-600 flex items-center justify-center text-white font-bold font-display text-xl shadow-lg shadow-blue-500/20">
            FT
          </div>
        </div>
        
        <h2 className="mt-6 text-center text-3xl font-extrabold font-display text-slate-900 dark:text-white">
          FuelTrack Event
        </h2>
        <p className="mt-2 text-center text-xs text-slate-500 dark:text-slate-400 font-mono">
          ADMINISTRATIVE PORTAL LOGIN
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white dark:bg-slate-900 py-8 px-6 shadow-xl rounded-3xl border border-slate-100 dark:border-slate-800 space-y-6">
          
          {error && (
            <div className="p-3.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-100 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs rounded-xl flex items-start space-x-2">
              <AlertCircle className="w-4.5 h-4.5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900 text-emerald-600 dark:text-emerald-400 text-xs rounded-xl flex items-start space-x-2">
              <ShieldCheck className="w-4.5 h-4.5 shrink-0 mt-0.5" />
              <span>{success}</span>
            </div>
          )}

          {!showForgot ? (
            <form onSubmit={handleEmailLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                    <Mail className="w-4 h-4" />
                  </span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm dark:text-white"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowForgot(true)}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-500 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                    <Lock className="w-4 h-4" />
                  </span>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm dark:text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex justify-center items-center space-x-2 bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 px-4 rounded-xl shadow-md shadow-blue-500/10 transition-all text-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>Sign In</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div className="space-y-2">
                <h3 className="font-semibold text-sm text-slate-800 dark:text-white">Reset Password</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Enter your registered email address and we'll send you a link to reset your password.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                    <Mail className="w-4 h-4" />
                  </span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm dark:text-white"
                  />
                </div>
              </div>

              <div className="flex space-x-3">
                <button
                  type="button"
                  onClick={() => setShowForgot(false)}
                  className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-white font-semibold rounded-xl text-xs transition-all cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={resetLoading}
                  className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-xs flex items-center justify-center space-x-1 transition-all cursor-pointer"
                >
                  {resetLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Send Reset Link</span>}
                </button>
              </div>
            </form>
          )}

          {/* Social Sign In Option */}
          <div className="relative flex items-center justify-center">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-100 dark:border-slate-800"></div>
            </div>
            <span className="relative bg-white dark:bg-slate-900 px-3 text-[10px] uppercase tracking-wider font-semibold text-slate-400 dark:text-slate-500 font-mono">
              Or Authentication Partner
            </span>
          </div>

          <button
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full flex justify-center items-center space-x-3 bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-white font-semibold py-2.5 px-4 border border-slate-200 dark:border-slate-700 rounded-xl shadow-sm transition-all text-xs cursor-pointer"
          >
            <svg className="w-4.5 h-4.5" viewBox="0 0 24 24">
              <path
                fill="#EA4335"
                d="M12.24 10.285V14.4h6.887c-.275 1.565-1.88 4.604-6.887 4.604-4.33 0-7.859-3.578-7.859-8s3.53-8 7.859-8c2.46 0 4.105 1.025 5.047 1.926l3.227-3.11C18.281 1.05 15.52.004 12.24.004 5.616.004.24 5.38.24 12s5.376 11.996 12 11.996c6.917 0 11.512-4.86 11.512-11.712 0-.79-.086-1.39-.19-1.998H12.24z"
              />
            </svg>
            <span>Sign in with Google Workspace</span>
          </button>

          {/* Beautiful Separator */}
          <div className="relative flex items-center justify-center">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-100 dark:border-slate-800"></div>
            </div>
            <span className="relative bg-white dark:bg-slate-900 px-3 text-[10px] uppercase tracking-wider font-semibold text-slate-400 dark:text-slate-500 font-mono">
              Demo Sandbox Bypass
            </span>
          </div>

          {/* Dev Bypass Section */}
          <div className="bg-slate-50 dark:bg-slate-800/40 rounded-2xl p-4 border border-slate-100 dark:border-slate-800 space-y-3.5">
            <div className="flex items-start space-x-2">
              <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Are you reviewing or testing? Use the bypass buttons below to sign in instantly with a pre-configured role.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                onClick={() => onBypassLogin('admin')}
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-1 rounded-xl text-[11px] flex flex-col items-center justify-center space-y-1 transition-all shadow-sm shadow-blue-500/10 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Admin</span>
              </button>
              
              <button
                onClick={() => onBypassLogin('manager')}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2 px-1 rounded-xl text-[11px] flex flex-col items-center justify-center space-y-1 transition-all shadow-sm shadow-emerald-500/10 cursor-pointer"
              >
                <Key className="w-3.5 h-3.5" />
                <span>Manager</span>
              </button>

              <button
                onClick={() => onBypassLogin('viewer')}
                className="bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white font-semibold py-2 px-1 rounded-xl text-[11px] flex flex-col items-center justify-center space-y-1 transition-all cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Viewer</span>
              </button>
            </div>
          </div>

        </div>
      </div>

      <div className="mt-8 text-center">
        <span className="text-xs text-slate-400 dark:text-slate-600">
          Authorized Role: Ahmad / que.euroscale@gmail.com
        </span>
      </div>
    </div>
  );
}
