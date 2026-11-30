import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Languages,
  Lock,
  Moon,
  Recycle,
  ShieldAlert,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import { authService, MAX_LOGIN_ATTEMPTS } from '../../services/auth';
import type { Language, UserRole } from '../../types';
import { TermsModal } from './TermsModal';

interface UnifiedLoginPageProps {
  language: Language;
  darkMode: boolean;
  accessDeniedMessage?: string | null;
  onLoginSuccess: (role: UserRole) => void;
  onToggleLanguage: () => void;
  onToggleDarkMode: () => void;
}

export const UnifiedLoginPage: React.FC<UnifiedLoginPageProps> = ({
  language,
  darkMode,
  accessDeniedMessage,
  onLoginSuccess,
  onToggleLanguage,
  onToggleDarkMode,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showTerms, setShowTerms] = useState(false);

  // Rate Limiting State (Max 5 tries in 10 minutes)
  const [rateLimit, setRateLimit] = useState(authService.getRateLimitStatus());

  // Countdown timer for locked state
  useEffect(() => {
    const timer = setInterval(() => {
      const status = authService.getRateLimitStatus();
      setRateLimit(status);
      if (!status.isLocked && error?.includes('Too many failed login attempts')) {
        setError(null);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [error]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // If currently locked out, prevent submission
    const currentLimit = authService.getRateLimitStatus();
    if (currentLimit.isLocked) {
      const minutes = Math.floor(currentLimit.remainingSeconds / 60);
      const seconds = currentLimit.remainingSeconds % 60;
      const timeStr = minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
      setError(
        language === 'hi'
          ? `10 मिनट में अधिकतम 5 बार लॉगिन प्रयास की सीमा पार हो गई है। कृपया ${timeStr} बाद पुनः प्रयास करें।`
          : `Too many failed login attempts (maximum 5 tries allowed in 10 minutes). Please wait ${timeStr} before trying again.`
      );
      setRateLimit(currentLimit);
      return;
    }

    if (!username.trim() || !password.trim()) {
      setError(
        language === 'hi'
          ? 'कृपया उपयोगकर्ता नाम और पासवर्ड दोनों दर्ज करें।'
          : 'Please enter both username and password.'
      );
      return;
    }

    setLoading(true);

    try {
      const res = await authService.login(username, password);
      setRateLimit(authService.getRateLimitStatus());

      if (res.success && res.user) {
        onLoginSuccess(res.user.role);
      } else {
        setError(res.error || 'Authentication failed. Please check your credentials.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {/* Top Navbar */}
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-100 dark:border-emerald-900/40 p-1.5 shadow-xs">
              <img
                src="/assets/ecoloop-icon.png"
                alt="EcoLoop"
                className="h-full w-full object-contain"
              />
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
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Languages className="h-4 w-4" />
              <span>{language === 'en' ? 'हिन्दी' : 'English'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label="Toggle dark mode"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-2xs hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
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
            {/* Top Color Banner with Official Logo */}
            <div className="bg-gradient-to-r from-emerald-950 via-[#1e4620] to-teal-950 p-6 text-white text-center flex flex-col items-center">
              <div className="inline-flex items-center justify-center rounded-2xl bg-white p-2.5 shadow-md mb-3 ring-2 ring-white/30 max-w-[240px]">
                <img
                  src="/assets/ecoloop-logo-cropped.png"
                  alt="EcoLoop - Bag It. Bank It."
                  className="h-10 w-auto object-contain"
                />
              </div>
              <h1 className="text-xl font-extrabold tracking-tight mt-1">
                {language === 'hi' ? 'इकोलूप पोर्टल लॉगिन' : 'EcoLoop Portal Login'}
              </h1>
              <p className="mt-1 text-xs text-emerald-100/90 max-w-xs mx-auto">
                {language === 'hi'
                  ? 'अपने अधिकृत डैशबोर्ड में प्रवेश करने के लिए क्रेडेंशियल दर्ज करें।'
                  : 'Enter your credentials to access your dashboard automatically.'}
              </p>
            </div>

            {/* Form Body */}
            <div className="p-6 sm:p-8">
              {/* Error Alert / Rate Limit Lockout Banner */}
              {rateLimit.isLocked ? (
                <div
                  role="alert"
                  className="mb-5 rounded-2xl border-2 border-rose-300 bg-rose-50/90 p-4 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200 shadow-sm animate-pulse-subtle"
                >
                  <div className="flex items-start gap-3">
                    <div className="rounded-xl bg-rose-600 p-2 text-white shrink-0 mt-0.5">
                      <Lock className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-sm text-rose-950 dark:text-rose-100">
                        {language === 'hi' ? 'लॉगिन अस्थायी रूप से अवरुद्ध' : 'Login Temporarily Locked'}
                      </h4>
                      <p className="mt-1 leading-relaxed text-rose-800 dark:text-rose-300">
                        {language === 'hi'
                          ? 'सुरक्षा कारणों से, 10 मिनट में 5 से अधिक बार गलत प्रयास के बाद लॉगिन रोक दिया गया है।'
                          : 'For platform security, login attempts are strictly capped at 5 tries per 10 minutes.'}
                      </p>
                      <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-rose-200/80 px-2.5 py-1 font-mono font-bold text-rose-900 dark:bg-rose-900/80 dark:text-rose-100">
                        <Clock className="h-3.5 w-3.5" />
                        <span>
                          {language === 'hi' ? 'पुनः प्रयास करें:' : 'Retry available in:'}{' '}
                          {Math.floor(rateLimit.remainingSeconds / 60)}m {rateLimit.remainingSeconds % 60}s
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : error ? (
                <div
                  role="alert"
                  className="mb-5 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 animate-fadeIn"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <div className="leading-relaxed font-medium">{error}</div>
                </div>
              ) : rateLimit.attemptsLeft < MAX_LOGIN_ATTEMPTS ? (
                <div className="mb-4 flex items-center justify-between rounded-xl bg-amber-50/80 px-3 py-2 text-[11px] font-semibold text-amber-900 border border-amber-200 dark:bg-amber-950/30 dark:border-amber-900/40 dark:text-amber-300">
                  <span className="flex items-center gap-1.5">
                    <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                    <span>
                      {language === 'hi' ? 'सुरक्षा सीमा सक्रिय:' : 'Rate Limit Protection:'}
                    </span>
                  </span>
                  <span className="font-mono font-bold">
                    {rateLimit.attemptsLeft} of {MAX_LOGIN_ATTEMPTS} attempts left (10 min window)
                  </span>
                </div>
              ) : null}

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
                    disabled={loading || rateLimit.isLocked}
                    className="group eco-btn flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#2E7D32] px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/40 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {loading ? (
                      <div className="flex items-center gap-2">
                        <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        <span>{language === 'hi' ? 'सत्यापन हो रहा है...' : 'Authenticating...'}</span>
                      </div>
                    ) : rateLimit.isLocked ? (
                      <div className="flex items-center gap-2">
                        <Lock className="h-4 w-4" />
                        <span>
                          {language === 'hi' ? 'प्रयास सीमा समाप्त (प्रतीक्षा करें)' : 'Locked: Limit Exceeded (Wait)'}
                        </span>
                      </div>
                    ) : (
                      <>
                        <span>{language === 'hi' ? 'डैशबोर्ड में साइन इन करें' : 'Sign In to Dashboard'}</span>
                        <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                      </>
                    )}
                  </button>
                </div>
              </form>

              {/* Secure Access Footer Info */}
              <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 space-y-1 text-center">
                <p className="font-semibold text-slate-700 dark:text-slate-300">
                  Role-Based Secure Access
                </p>
                <p>
                  Automatic routing to Resident, Worker, or Municipal Admin Dashboard upon authentication.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setShowTerms(true)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2E7D32] hover:underline dark:text-emerald-400 cursor-pointer"
                  >
                    <FileText className="h-3 w-3" />
                    <span>{language === 'hi' ? 'नियम एवं शर्तें पढ़ें' : 'Read Terms & Conditions'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Floating Terms & Conditions Button at Right Bottom Corner */}
      <div className="fixed bottom-4 right-4 z-40">
        <button
          type="button"
          onClick={() => setShowTerms(true)}
          className="group flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-md backdrop-blur-md transition-all hover:border-emerald-600/40 hover:bg-slate-50 hover:text-emerald-800 hover:shadow-lg dark:border-slate-800 dark:bg-slate-900/95 dark:text-slate-300 dark:hover:border-emerald-500/40 dark:hover:bg-slate-800 dark:hover:text-emerald-400 cursor-pointer"
          title={language === 'hi' ? 'नियम एवं शर्तें देखें' : 'View Terms & Conditions'}
        >
          <FileText className="h-3.5 w-3.5 text-[#2E7D32] group-hover:scale-110 transition-transform dark:text-emerald-400" />
          <span>{language === 'hi' ? 'नियम व शर्तें' : 'Terms & Conditions'}</span>
        </button>
      </div>

      {/* Terms and Conditions Modal */}
      <TermsModal
        isOpen={showTerms}
        onClose={() => setShowTerms(false)}
        language={language}
      />
    </div>
  );
};
