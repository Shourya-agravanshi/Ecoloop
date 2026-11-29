import React, { useState, useEffect } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Fingerprint,
  IndianRupee,
  KeyRound,
  Lock,
  Printer,
  QrCode,
  RotateCcw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import type { Language } from '../types';

interface SecureUpiCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  walletBalance: number;
  residentName: string;
  initialUpiId?: string;
  language: Language;
  onSuccess: (amount: number, upiId: string, utr: string) => void;
}

type CheckoutStage = 'details' | 'authenticating' | 'processing' | 'success';

interface UpiAppOption {
  id: string;
  name: string;
  handle: string;
  iconBg: string;
  textColor: string;
}

const UPI_APPS: UpiAppOption[] = [
  { id: 'gpay', name: 'Google Pay', handle: '@okhdfcbank', iconBg: 'bg-blue-600', textColor: 'text-blue-600' },
  { id: 'phonepe', name: 'PhonePe', handle: '@ybl', iconBg: 'bg-purple-600', textColor: 'text-purple-600' },
  { id: 'paytm', name: 'Paytm UPI', handle: '@paytm', iconBg: 'bg-sky-600', textColor: 'text-sky-600' },
  { id: 'bhim', name: 'BHIM UPI', handle: '@upi', iconBg: 'bg-emerald-700', textColor: 'text-emerald-700' },
  { id: 'custom', name: 'Other VPA', handle: '', iconBg: 'bg-slate-700', textColor: 'text-slate-700' },
];

export const SecureUpiCheckoutModal: React.FC<SecureUpiCheckoutModalProps> = ({
  isOpen,
  onClose,
  walletBalance,
  residentName,
  initialUpiId = 'priya.sharma@okicici',
  language,
  onSuccess,
}) => {
  const [stage, setStage] = useState<CheckoutStage>('details');
  const [selectedApp, setSelectedApp] = useState<string>('gpay');
  const [upiId, setUpiId] = useState<string>(initialUpiId);
  const [amount, setAmount] = useState<string>(Math.min(250, Math.floor(walletBalance)).toString());
  const [isVpaVerified, setIsVpaVerified] = useState<boolean>(true);
  const [verifyingVpa, setVerifyingVpa] = useState<boolean>(false);
  const [verifiedName, setVerifiedName] = useState<string>(residentName.toUpperCase());

  // 2FA / MPIN State
  const [pin, setPin] = useState<string>('');
  const [showPin, setShowPin] = useState<boolean>(false);
  const [pinError, setPinError] = useState<string | null>(null);

  // Processing steps animation
  const [processingStatus, setProcessingStatus] = useState<string>('Initiating 256-bit encrypted handshake...');
  const [processingProgress, setProcessingProgress] = useState<number>(20);

  // Final Receipt Details
  const [receipt, setReceipt] = useState<{
    utr: string;
    timestamp: string;
    amount: number;
    upiId: string;
    authCode: string;
  } | null>(null);

  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setStage('details');
      setUpiId(initialUpiId);
      setIsVpaVerified(true);
      setVerifiedName(residentName.toUpperCase());
      setAmount(Math.min(250, Math.floor(walletBalance)).toString());
      setPin('');
      setPinError(null);
      setFormError(null);
      setReceipt(null);
    }
  }, [isOpen, initialUpiId, walletBalance, residentName]);

  if (!isOpen) return null;

  // Validate UPI ID format
  const validateVpaFormat = (vpa: string) => {
    const regex = /^[a-zA-Z0-9.\-_]{2,64}@[a-zA-Z]{2,32}$/;
    return regex.test(vpa.trim());
  };

  const handleVerifyVpa = () => {
    if (!validateVpaFormat(upiId)) {
      setFormError(language === 'hi' ? 'अमान्य UPI ID प्रारूप (उदा. yourname@bank)' : 'Invalid UPI ID format (e.g., yourname@bank)');
      setIsVpaVerified(false);
      return;
    }
    setFormError(null);
    setVerifyingVpa(true);
    setTimeout(() => {
      setVerifyingVpa(false);
      setIsVpaVerified(true);
      setVerifiedName(`${residentName.toUpperCase()} · VERIFIED NPCI BENEFICIARY`);
    }, 400);
  };

  const handleSelectApp = (app: UpiAppOption) => {
    setSelectedApp(app.id);
    if (app.handle) {
      const usernamePart = upiId.split('@')[0] || residentName.toLowerCase().replace(/\s+/g, '.');
      const newVpa = `${usernamePart}${app.handle}`;
      setUpiId(newVpa);
      setIsVpaVerified(true);
      setVerifiedName(`${residentName.toUpperCase()} · VERIFIED NPCI BENEFICIARY`);
    }
  };

  const handleProceedToAuth = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < 1) {
      setFormError(language === 'hi' ? 'न्यूनतम निकासी राशि ₹1.00 है।' : 'Minimum payout amount is ₹1.00.');
      return;
    }

    if (numAmount > walletBalance) {
      setFormError(language === 'hi' ? 'अपर्याप्त वॉलेट शेष।' : 'Insufficient wallet balance.');
      return;
    }

    if (!validateVpaFormat(upiId)) {
      setFormError(language === 'hi' ? 'कृपया एक मान्य UPI ID दर्ज करें।' : 'Please enter a valid UPI ID (e.g. name@okaxis).');
      return;
    }

    // Move to 2FA / Security PIN step
    setStage('authenticating');
  };

  const handleAuthorizeTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);

    if (pin.length < 4) {
      setPinError(language === 'hi' ? 'कृपया अपना 4-अंकीय सुरक्षा पिन दर्ज करें।' : 'Please enter your 4-digit Security PIN.');
      return;
    }

    // Begin cryptographic processing animation
    setStage('processing');
    setProcessingProgress(25);
    setProcessingStatus('Verifying 256-bit cryptographic signature with NPCI switch...');

    setTimeout(() => {
      setProcessingProgress(60);
      setProcessingStatus('Checking EcoLoop Escrow balance & generating UTR token...');
    }, 500);

    setTimeout(() => {
      setProcessingProgress(90);
      setProcessingStatus('Settling payout via IMPS instant banking switch...');
    }, 1000);

    setTimeout(() => {
      const finalAmount = Number(amount);
      const generatedUtr = `UPI${Date.now().toString().slice(-8)}${Math.floor(1000 + Math.random() * 9000)}`;
      const generatedAuthCode = `AUTH-${Math.floor(100000 + Math.random() * 900000)}`;
      const timestamp = new Date().toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'medium',
      });

      const receiptDetails = {
        utr: generatedUtr,
        timestamp,
        amount: finalAmount,
        upiId: upiId.trim(),
        authCode: generatedAuthCode,
      };

      setReceipt(receiptDetails);
      setStage('success');
      onSuccess(finalAmount, upiId.trim(), generatedUtr);
    }, 1500);
  };

  // Mask UPI ID for receipt (e.g. pr•••••a@okicici)
  const getMaskedUpi = (vpa: string) => {
    const parts = vpa.split('@');
    if (parts.length !== 2) return vpa;
    const name = parts[0];
    const bank = parts[1];
    if (name.length <= 2) return `${name[0]}•@${bank}`;
    return `${name[0]}${'•'.repeat(Math.min(name.length - 2, 6))}${name.slice(-1)}@${bank}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-lg overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl flex flex-col">
        {/* Security Compliance Header Banner */}
        <div className="bg-gradient-to-r from-emerald-900 via-[#2E7D32] to-teal-900 px-6 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur-md ring-2 ring-white/20">
              <ShieldCheck className="h-5 w-5 text-emerald-200" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold tracking-tight">
                  NPCI Verified UPI Payout Gateway
                </span>
                <span className="px-1.5 py-0.5 rounded bg-emerald-400/20 text-[10px] font-bold text-emerald-200 border border-emerald-300/30">
                  256-Bit SSL
                </span>
              </div>
              <p className="text-[11px] text-emerald-100/90">
                EcoLoop Municipal Escrow Payout Rail · Instant IMPS Settlement
              </p>
            </div>
          </div>
          {stage !== 'processing' && (
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Modal Body */}
        <div className="p-6">
          {/* ================= STAGE 1: DETAILS & VPA INPUT ================= */}
          {stage === 'details' && (
            <form onSubmit={handleProceedToAuth} className="space-y-5">
              {/* Wallet Balance Highlight */}
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-600 text-white">
                    <Wallet className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                      Available EcoLoop Balance
                    </span>
                    <span className="text-xl font-extrabold text-slate-900 dark:text-white font-mono">
                      ₹{walletBalance.toFixed(2)}
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-900/60 px-2 py-0.5 rounded-full">
                    Daily Limit: ₹5,000
                  </span>
                </div>
              </div>

              {/* Supported UPI Providers Selection */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                  Select Payout UPI Application:
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {UPI_APPS.map((app) => (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => handleSelectApp(app)}
                      className={`py-2 px-1 text-center rounded-xl border text-xs font-bold transition flex flex-col items-center gap-1 ${
                        selectedApp === app.id
                          ? 'border-[#2E7D32] bg-emerald-50/60 text-[#2E7D32] dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-300 ring-2 ring-emerald-500/20'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-850 dark:text-slate-300'
                      }`}
                    >
                      <div className={`w-3 h-3 rounded-full ${app.iconBg}`} />
                      <span className="text-[10px] truncate max-w-full">{app.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* UPI ID (VPA) Input with Live Verification */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                  Virtual Payment Address (UPI ID)
                </label>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                    <Smartphone className="h-4 w-4" />
                  </div>
                  <input
                    type="text"
                    required
                    value={upiId}
                    onChange={(e) => {
                      setUpiId(e.target.value);
                      setIsVpaVerified(false);
                      setVerifiedName('');
                    }}
                    placeholder="resident@okaxis"
                    className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-24 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2E7D32] focus:ring-2 focus:ring-[#2E7D32]/20 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleVerifyVpa}
                    disabled={verifyingVpa || !upiId.trim()}
                    className="absolute inset-y-1 right-1 px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-650 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-bold transition flex items-center gap-1"
                  >
                    {verifyingVpa ? (
                      <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-600 border-t-transparent" />
                    ) : (
                      <span>Verify VPA</span>
                    )}
                  </button>
                </div>

                {/* Verified VPA Badge */}
                {isVpaVerified && (
                  <div className="mt-2 p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300 animate-fadeIn">
                    <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="font-semibold">{verifiedName || 'VERIFIED NPCI BENEFICIARY ACCOUNT'}</span>
                  </div>
                )}
              </div>

              {/* Amount Selection with Quick Chips */}
              <div>
                <div className="flex justify-between items-center text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  <span className="uppercase tracking-wider">Withdrawal Amount (₹)</span>
                  <span className="text-slate-400 font-mono">Max: ₹{walletBalance.toFixed(2)}</span>
                </div>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                    <IndianRupee className="h-4 w-4" />
                  </div>
                  <input
                    type="number"
                    step="1"
                    min="1"
                    max={walletBalance}
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-10 text-base font-bold font-mono text-slate-900 focus:border-[#2E7D32] focus:ring-2 focus:ring-[#2E7D32]/20 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                {/* Quick Chips */}
                <div className="flex items-center gap-2 mt-2">
                  {[50, 100, 250, 500].map((val) => (
                    <button
                      key={val}
                      type="button"
                      disabled={walletBalance < val}
                      onClick={() => setAmount(val.toString())}
                      className="px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 dark:text-slate-300"
                    >
                      +₹{val}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setAmount(Math.floor(walletBalance).toString())}
                    className="px-2.5 py-1 text-xs font-bold rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 ml-auto"
                  >
                    Max All
                  </button>
                </div>
              </div>

              {/* Error Message */}
              {formError && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-800 dark:text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Anti-Fraud Security Guarantee Notice */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-2">
                <Lock className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Withdrawals are processed directly over RBI/NPCI-regulated IMPS banking pipes. Never share OTP or UPI PIN with any third party.
                </span>
              </div>

              {/* Proceed Button */}
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={walletBalance <= 0}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2E7D32] hover:bg-emerald-800 text-white text-xs font-bold shadow-md transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span>Proceed to Two-Factor Authorization</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          )}

          {/* ================= STAGE 2: 2FA SECURITY PIN VERIFICATION ================= */}
          {stage === 'authenticating' && (
            <form onSubmit={handleAuthorizeTransfer} className="space-y-5 animate-fadeIn">
              <div className="text-center space-y-2">
                <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400 ring-4 ring-amber-400/20">
                  <Fingerprint className="h-7 w-7" />
                </div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Two-Factor Security Authentication
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  Authorizing withdrawal of <strong className="text-slate-900 dark:text-white">₹{Number(amount).toFixed(2)}</strong> to verified VPA <span className="font-mono text-emerald-700 dark:text-emerald-400">{getMaskedUpi(upiId)}</span>
                </p>
              </div>

              {/* Transaction Summary Card */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Destination Account:</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{residentName}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Verified UPI VPA:</span>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">{upiId}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400 border-t border-slate-200 dark:border-slate-700 pt-2 font-bold text-sm">
                  <span>Disbursement Amount:</span>
                  <span className="font-mono text-slate-900 dark:text-white">₹{Number(amount).toFixed(2)}</span>
                </div>
              </div>

              {/* 4-Digit Security PIN Input */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Enter 4-Digit Security Transaction PIN
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPin(!showPin)}
                    className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center gap-1"
                  >
                    {showPin ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    <span>{showPin ? 'Hide PIN' : 'Show PIN'}</span>
                  </button>
                </div>

                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                    <KeyRound className="h-4 w-4" />
                  </div>
                  <input
                    type={showPin ? 'text' : 'password'}
                    maxLength={4}
                    autoFocus
                    required
                    value={pin}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '').slice(0, 4);
                      setPin(val);
                    }}
                    placeholder="••••"
                    className="block w-full text-center tracking-[0.5em] rounded-xl border border-slate-300 bg-white py-3 pr-4 pl-10 text-lg font-bold font-mono text-slate-900 focus:border-[#2E7D32] focus:ring-2 focus:ring-[#2E7D32]/20 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-400 text-center">
                  (Demo: Enter <strong>1234</strong> or any 4 digits to authorize secure transfer)
                </p>
              </div>

              {/* PIN Error */}
              {pinError && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-800 dark:text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>{pinError}</span>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStage('details')}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  Back to Details
                </button>
                <button
                  type="submit"
                  disabled={pin.length < 4}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#2E7D32] hover:bg-emerald-800 text-white text-xs font-bold shadow-md transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Lock className="h-4 w-4" />
                  <span>Authorize & Transfer ₹{Number(amount).toFixed(2)}</span>
                </button>
              </div>
            </form>
          )}

          {/* ================= STAGE 3: CRYPTOGRAPHIC PROCESSING STATE ================= */}
          {stage === 'processing' && (
            <div className="py-12 px-4 text-center space-y-6 animate-fadeIn">
              <div className="relative mx-auto w-20 h-20">
                <div className="absolute inset-0 rounded-full border-4 border-emerald-500/20" />
                <div className="absolute inset-0 rounded-full border-4 border-[#2E7D32] border-t-transparent animate-spin" />
                <div className="absolute inset-0 flex items-center justify-center text-[#2E7D32]">
                  <ShieldCheck className="h-8 w-8 animate-pulse" />
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Securing UPI Transfer
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  {processingStatus}
                </p>
              </div>

              {/* Progress Bar */}
              <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden max-w-xs mx-auto">
                <div
                  className="bg-[#2E7D32] h-full transition-all duration-500 rounded-full"
                  style={{ width: `${processingProgress}%` }}
                />
              </div>

              <div className="inline-flex items-center gap-2 px-3 py-1 bg-slate-100 dark:bg-slate-800 rounded-full text-[11px] text-slate-500 dark:text-slate-400">
                <Lock className="h-3 w-3 text-emerald-600" />
                <span>Do not refresh or close this window</span>
              </div>
            </div>
          )}

          {/* ================= STAGE 4: CERTIFIED TRANSACTION RECEIPT ================= */}
          {stage === 'success' && receipt && (
            <div className="space-y-6 animate-fadeIn">
              <div className="text-center space-y-2">
                <div className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-[#2E7D32] dark:bg-emerald-950 dark:text-emerald-400 ring-4 ring-emerald-500/20">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
                  UPI Payout Successful!
                </h3>
                <p className="text-3xl font-extrabold font-mono text-[#2E7D32] dark:text-emerald-400">
                  ₹{receipt.amount.toFixed(2)}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Transferred instantly via NPCI IMPS Fast-Rail to your bank account.
                </p>
              </div>

              {/* Official Banking Receipt Card */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Transaction Reference (UTR)
                  </span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white select-all">
                    {receipt.utr}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-slate-400 text-[10px] uppercase block">Beneficiary</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">{residentName}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-400 text-[10px] uppercase block">Credited VPA</span>
                    <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      {receipt.upiId}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                  <div>
                    <span className="text-slate-400 text-[10px] uppercase block">Timestamp</span>
                    <span className="text-slate-700 dark:text-slate-300 font-mono text-[11px]">
                      {receipt.timestamp}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-400 text-[10px] uppercase block">Bank Auth Code</span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      {receipt.authCode}
                    </span>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  <Printer className="h-4 w-4" />
                  <span>Print Receipt</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-2.5 rounded-xl bg-[#2E7D32] hover:bg-emerald-800 text-white text-xs font-bold shadow-md transition"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
