import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Languages,
  Lock,
  Moon,
  Recycle,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Truck,
  User,
  Users,
} from 'lucide-react';
import { authService } from '../../services/auth';
import type { Language, UserRole } from '../../types';

interface UnifiedLoginPageProps {
  language: Language;
  darkMode: boolean;
  targetRole?: UserRole | null;
  accessDeniedMessage?: string | null;
  onLoginSuccess: (role: UserRole) => void;
  onToggleLanguage: () => void;
  onToggleDarkMode: () => void;
}

export const UnifiedLoginPage: React.FC<UnifiedLoginPageProps> = ({
  language,
  darkMode,
  targetRole,
  accessDeniedMessage,
  onLoginSuccess,
  onToggleLanguage,
  onToggleDarkMode,
}) => {
  const [selectedRole, setSelectedRole] = useState<UserRole | 'auto'>(targetRole || 'auto');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!username.trim() || !password.trim()) {
      setError(
        language === 'hi'
          ? 'कृपया उपयोगकर्ता नाम और पासवर्ड दोनों दर्ज करें।'
          : 'Please enter both username and password.'
      );
      return;
    }

    setLoading(true);

    // Simulate authenticating against the authService with brief UI feedback
    setTimeout(() => {
      const roleToEnforce = selectedRole === 'auto' ? undefined : selectedRole;
      const res = authService.login(username, password, roleToEnforce);
      setLoading(false);

      if (res.success && res.user) {
        onLoginSuccess(res.user.role);
      } else {
        setError(res.error || 'Authentication failed. Please check your credentials.');
      }
    }, 250);
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {/* Top Navbar */}
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2E7D32] text-white shadow-sm">
              <Recycle className="h-5 w-5" />
            </div>
            <div>
              <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                EcoLoop
              </span>
              <span className="hidden sm:inline-block ml-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Municipal Waste & Recycling Platform
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleLanguage}
              aria-label="Toggle language"
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-750"
            >
              <Languages className="h-4 w-4" />
              <span>{language === 'en' ? 'हिन्दी' : 'English'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label="Toggle dark mode"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-2xs hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-750"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Access Denied Sticky Toast (if redirected) */}
      {accessDeniedMessage && (
        <div className="flex items-center justify-center gap-2 bg-amber-500/15 border-b border-amber-300 dark:border-amber-800 px-4 py-2.5 text-xs font-bold text-amber-900 dark:text-amber-200 animate-fadeIn">
          <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>{accessDeniedMessage}</span>
        </div>
      )}

      {/* Main Login Form Area */}
      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
        <div className="w-full max-w-md">
          {/* Card Container */}
          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            {/* Top Color Banner */}
            <div className="bg-gradient-to-r from-emerald-850 via-[#2E7D32] to-teal-850 p-6 text-white text-center">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-white/15 backdrop-blur-md mb-3 ring-2 ring-white/20">
                <ShieldCheck className="h-6 w-6 text-emerald-200" />
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight">
                {language === 'hi' ? 'इकोलूप पोर्टल लॉगिन' : 'EcoLoop Portal Login'}
              </h1>
              <p className="mt-1 text-xs text-emerald-100/90 max-w-xs mx-auto">
                {language === 'hi'
                  ? 'अपने अधिकृत डैशबोर्ड में प्रवेश करने के लिए क्रेडेंशियल दर्ज करें।'
                  : 'Sign in to access your role-specific dashboard (Admin, Worker, or Resident).'}
              </p>
            </div>

            {/* Form Body */}
            <div className="p-6 sm:p-8">
              {/* Role Filter Tabs */}
              <div className="mb-6">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                  Select Role / Portal:
                </label>
                <div className="grid grid-cols-4 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole('auto');
                      setError(null);
                    }}
                    className={`py-2 rounded-lg transition-all text-center ${
                      selectedRole === 'auto'
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    Auto
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole('resident');
                      setError(null);
                    }}
                    className={`py-2 rounded-lg transition-all text-center flex items-center justify-center gap-1 ${
                      selectedRole === 'resident'
                        ? 'bg-[#2E7D32] text-white shadow-sm'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <span>Resident</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole('worker');
                      setError(null);
                    }}
                    className={`py-2 rounded-lg transition-all text-center flex items-center justify-center gap-1 ${
                      selectedRole === 'worker'
                        ? 'bg-amber-600 text-white shadow-sm'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <span>Worker</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole('admin');
                      setError(null);
                    }}
                    className={`py-2 rounded-lg transition-all text-center flex items-center justify-center gap-1 ${
                      selectedRole === 'admin'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <span>Admin</span>
                  </button>
                </div>
              </div>

              {/* Error Alert */}
              {error && (
                <div
                  role="alert"
                  className="mb-5 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 animate-fadeIn"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <div className="leading-relaxed font-medium">{error}</div>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Username Input */}
                <div>
                  <label
                    htmlFor="unified-username"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300"
                  >
                    {language === 'hi' ? 'उपयोगकर्ता नाम (Username)' : 'Username'}
                  </label>
                  <div className="relative mt-1.5">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                      <User className="h-4 w-4" />
                    </div>
                    <input
                      id="unified-username"
                      type="text"
                      autoComplete="username"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={language === 'hi' ? 'उपयोगकर्ता नाम दर्ज करें' : 'Enter your username'}
                      className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#2E7D32] focus:ring-2 focus:ring-[#2E7D32]/20 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500"
                    />
                  </div>
                </div>

                {/* Password Input with Show/Hide Toggle */}
                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="unified-password"
                      className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300"
                    >
                      {language === 'hi' ? 'पासवर्ड (Password)' : 'Password'}
                    </label>
                  </div>
                  <div className="relative mt-1.5">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                      <Lock className="h-4 w-4" />
                    </div>
                    <input
                      id="unified-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-11 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#2E7D32] focus:ring-2 focus:ring-[#2E7D32]/20 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Submit Action */}
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#2E7D32] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-all hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/40 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {loading ? (
                      <div className="flex items-center gap-2">
                        <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        <span>{language === 'hi' ? 'सत्यापन हो रहा है...' : 'Authenticating...'}</span>
                      </div>
                    ) : (
                      <>
                        <span>{language === 'hi' ? 'डैशबोर्ड में साइन इन करें' : 'Sign In to Dashboard'}</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </div>
              </form>

              {/* Roles Breakdown Info Pill */}
              <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 space-y-1 text-center">
                <p className="font-semibold text-slate-700 dark:text-slate-300">
                  Role-Based Secure Access
                </p>
                <p>
                  Residents access recycling rewards · Workers manage collection · Admins configure pilots
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
