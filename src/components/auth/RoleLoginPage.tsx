import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Languages,
  Lock,
  Moon,
  Recycle,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  Truck,
  User,
} from 'lucide-react';
import { authService } from '../../services/auth';
import type { Language, UserRole } from '../../types';

interface RoleLoginPageProps {
  role: UserRole;
  language: Language;
  darkMode: boolean;
  onLoginSuccess: (role: UserRole) => void;
  onNavigateRoleLogin: (role: UserRole) => void;
  onToggleLanguage: () => void;
  onToggleDarkMode: () => void;
}

export const RoleLoginPage: React.FC<RoleLoginPageProps> = ({
  role,
  language,
  darkMode,
  onLoginSuccess,
  onNavigateRoleLogin,
  onToggleLanguage,
  onToggleDarkMode,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [justAutofilled, setJustAutofilled] = useState(false);

  const roleMeta = {
    admin: {
      titleEn: 'Municipal Admin Portal',
      titleHi: 'नगर प्रशासन पोर्टल',
      subEn: 'Authorized access for city ward administrators, supervisors, and municipal audit teams.',
      subHi: 'वार्ड प्रशासकों, पर्यवेक्षकों और नगर पालिका टीमों के लिए सुरक्षित प्रवेश।',
      icon: <ShieldCheck className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />,
      badgeBg: 'bg-indigo-50 border-indigo-200 text-indigo-700 dark:bg-indigo-950/60 dark:border-indigo-800 dark:text-indigo-300',
      headerBg: 'from-slate-900 to-indigo-950 text-white',
      accentBtn: 'bg-indigo-600 hover:bg-indigo-700 text-white focus-visible:outline-indigo-600',
      demoUser: 'admin',
      demoPass: 'password',
      demoLabel: 'Admin Credentials: admin / password',
    },
    worker: {
      titleEn: 'Field Partner & Worker Portal',
      titleHi: 'सफाई साथी व कार्यकर्ता पोर्टल',
      subEn: 'Dedicated workspace for doorstep collection partners, kiosk operators, and material handlers.',
      subHi: 'घर-घर कचरा संग्रह साथियों, कियोस्क ऑपरेटरों और फील्ड टीम के लिए विशेष कार्यक्षेत्र।',
      icon: <Truck className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />,
      badgeBg: 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-300',
      headerBg: 'from-slate-900 to-emerald-950 text-white',
      accentBtn: 'bg-[#2E7D32] hover:bg-emerald-800 text-white focus-visible:outline-[#2E7D32]',
      demoUser: 'worker',
      demoPass: 'password',
      demoLabel: 'Worker Credentials: worker / password',
    },
    resident: {
      titleEn: 'Community Resident Portal',
      titleHi: 'सामुदायिक नागरिक पोर्टल',
      subEn: 'Access your household waste rewards, track complaints, view purity scores, and claim UPI payouts.',
      subHi: 'अपने घर का कचरा इनाम देखें, शिकायतें ट्रैक करें, शुद्धता स्कोर जांचें और UPI भुगतान पाएं।',
      icon: <Recycle className="h-6 w-6 text-[#2E7D32] dark:text-emerald-400" />,
      badgeBg: 'bg-green-50 border-green-200 text-[#2E7D32] dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-300',
      headerBg: 'from-slate-900 to-emerald-950 text-white',
      accentBtn: 'bg-[#2E7D32] hover:bg-emerald-800 text-white focus-visible:outline-[#2E7D32]',
      demoUser: 'user',
      demoPass: 'password',
      demoLabel: 'Resident Credentials: user / password',
    },
  }[role];

  const handleAutofillDemo = () => {
    setUsername(roleMeta.demoUser);
    setPassword(roleMeta.demoPass);
    setError(null);
    setJustAutofilled(true);
    setTimeout(() => setJustAutofilled(false), 2000);
  };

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

    // Simulate authenticating against the authService with small feedback latency
    setTimeout(() => {
      const res = authService.login(username, password, role);
      setLoading(false);

      if (res.success && res.user) {
        onLoginSuccess(res.user.role);
      } else {
        setError(res.error || 'Authentication failed. Please check your credentials.');
      }
    }, 250);
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Top Navigation Bar */}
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
              <span className="hidden text-xs font-semibold text-slate-500 sm:inline sm:ml-2 dark:text-slate-400">
                Bag It, Bank It
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Language Toggle */}
            <button
              type="button"
              onClick={onToggleLanguage}
              aria-label="Toggle language"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Languages className="h-4 w-4 text-[#1565C0] dark:text-blue-400" />
              <span>{language === 'en' ? 'हिन्दी' : 'English'}</span>
            </button>

            {/* Dark Mode Toggle */}
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label="Toggle dark mode"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {darkMode ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-slate-600" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6 lg:px-8">
        <div className="w-full max-w-md">
          {/* Card Container */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            {/* Top Card Header */}
            <div className={`p-6 sm:p-7 ${roleMeta.badgeBg} border-b`}>
              <div className="flex items-center justify-between">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white shadow-sm dark:bg-slate-900">
                  {roleMeta.icon}
                </div>
                <span className="rounded-full border border-current px-3 py-1 text-xs font-bold uppercase tracking-wider">
                  {role} Login
                </span>
              </div>
              <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {language === 'hi' ? roleMeta.titleHi : roleMeta.titleEn}
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {language === 'hi' ? roleMeta.subHi : roleMeta.subEn}
              </p>
            </div>

            {/* Form Body */}
            <div className="p-6 sm:p-7">
              {/* Error Alert */}
              {error && (
                <div
                  role="alert"
                  className="mb-5 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <div className="leading-relaxed font-medium">{error}</div>
                </div>
              )}

              {/* Demo Quick Fill Helper */}
              <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold">
                    <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    <span>Demo Credentials</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAutofillDemo}
                    className="inline-flex items-center gap-1 rounded-md bg-amber-200/80 px-2.5 py-1 text-xs font-bold text-amber-900 transition-colors hover:bg-amber-300 dark:bg-amber-800/60 dark:text-amber-100 dark:hover:bg-amber-700"
                  >
                    {justAutofilled ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Filled!</span>
                      </>
                    ) : (
                      <span>Autofill</span>
                    )}
                  </button>
                </div>
                <div className="mt-1.5 font-mono text-[11px] text-amber-800 dark:text-amber-300">
                  User: <span className="font-bold underline">{roleMeta.demoUser}</span> · Pass:{' '}
                  <span className="font-bold underline">{roleMeta.demoPass}</span>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Username Input */}
                <div>
                  <label
                    htmlFor={`username-${role}`}
                    className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300"
                  >
                    {language === 'hi' ? 'उपयोगकर्ता नाम (Username)' : 'Username'}
                  </label>
                  <div className="relative mt-1.5">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                      <User className="h-4 w-4" />
                    </div>
                    <input
                      id={`username-${role}`}
                      type="text"
                      autoComplete="username"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={roleMeta.demoUser}
                      className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#2E7D32] focus:ring-2 focus:ring-[#2E7D32]/20 focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500"
                    />
                  </div>
                </div>

                {/* Password Input with Show/Hide Toggle */}
                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor={`password-${role}`}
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
                      id={`password-${role}`}
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-11 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#2E7D32] focus:ring-2 focus:ring-[#2E7D32]/20 focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={loading}
                  className={`mt-2 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold shadow-md transition-all ${
                    roleMeta.accentBtn
                  } ${loading ? 'opacity-70 cursor-not-allowed' : ''}`}
                >
                  {loading ? (
                    <div className="flex items-center gap-2">
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      <span>
                        {language === 'hi' ? 'सत्यापित हो रहा है...' : 'Authenticating...'}
                      </span>
                    </div>
                  ) : (
                    <>
                      <span>{language === 'hi' ? 'लॉग इन करें' : `Log In to ${role.charAt(0).toUpperCase() + role.slice(1)} Dashboard`}</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>

              {/* Portal Switcher Footnote */}
              <div className="mt-6 border-t border-slate-200 pt-5 text-center dark:border-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {language === 'hi'
                    ? 'अन्य भूमिका के लिए पोर्टल बदलें:'
                    : 'Switch to a different portal:'}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 text-xs">
                  {role !== 'resident' && (
                    <button
                      type="button"
                      onClick={() => onNavigateRoleLogin('resident')}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      Resident Login
                    </button>
                  )}
                  {role !== 'worker' && (
                    <button
                      type="button"
                      onClick={() => onNavigateRoleLogin('worker')}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      Worker Login
                    </button>
                  )}
                  {role !== 'admin' && (
                    <button
                      type="button"
                      onClick={() => onNavigateRoleLogin('admin')}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      Admin Login
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Security Notice */}
          <div className="mt-6 flex items-center justify-center gap-2 text-center text-xs text-slate-500 dark:text-slate-400">
            <KeyRound className="h-3.5 w-3.5 text-slate-400" />
            <span>Role-Based Protected Session · 256-bit Token Validation</span>
          </div>
        </div>
      </main>
    </div>
  );
};
