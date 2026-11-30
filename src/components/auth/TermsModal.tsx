import React, { useEffect } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  Scale,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import type { Language } from '../../types';

interface TermsModalProps {
  isOpen: boolean;
  onClose: () => void;
  language?: Language;
}

export const TermsModal: React.FC<TermsModalProps> = ({
  isOpen,
  onClose,
  language = 'en',
}) => {
  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'unset';
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isHi = language === 'hi';

  return (
    <div className="eco-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Dialog Card */}
      <div className="eco-modal-panel relative flex max-h-[90vh] w-full max-w-3xl flex-col rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-6 py-4 dark:border-slate-800 dark:bg-slate-900/80 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#2E7D32]/10 text-[#2E7D32] dark:bg-emerald-500/15 dark:text-emerald-400">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>{isHi ? 'इकोलूप: नियम एवं शर्तें' : 'EcoLoop: Terms and Conditions'}</span>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  {isHi ? 'पायलट चरण' : 'Pilot Stage'}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <GraduationCap className="h-3.5 w-3.5" />
                <span>JK Lakshmipat University, Jaipur • Group 12</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Terms"
            className="rounded-full p-2 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Document Content */}
        <div className="flex-1 overflow-y-auto px-6 py-6 text-sm text-slate-700 dark:text-slate-300 space-y-6 leading-relaxed">
          {/* Note Banner */}
          <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200 flex items-start gap-3">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
            <div>
              <p className="font-semibold">
                {isHi
                  ? 'अकादमिक पायलट सूचना'
                  : 'Academic Prototype & Pilot Stage Disclaimer'}
              </p>
              <p className="mt-0.5 opacity-90">
                {isHi
                  ? 'इकोलूप जेके लक्ष्मीपत विश्वविद्यालय, जयपुर का एक छात्र पायलट प्रोजेक्ट है। यह एक अकादमिक प्रोटोटाइप है और वास्तविक वाणिज्यिक सेवा नहीं है।'
                  : 'EcoLoop is an academic prototype developed by Group 12 at JK Lakshmipat University, Jaipur under the guidance of Dr. Devisha Arunadevi Tiwari. It is not yet a commercial service.'}
              </p>
            </div>
          </div>

          {/* Section 1: About EcoLoop */}
          <section className="space-y-1.5">
            <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-xs text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                1
              </span>
              <span>1. About EcoLoop</span>
            </h3>
            <p className="pl-7 text-xs sm:text-sm">
              EcoLoop (&ldquo;we&rdquo;, &ldquo;us&rdquo;) is a student pilot project by <strong>Group 12</strong>, at <strong>JK Lakshmipat University, Jaipur</strong>, under the guidance of <strong>Dr. Devisha Arunadevi Tiwari</strong>. It is an academic prototype and not yet a commercial service.
            </p>
          </section>

          {/* Section 2: Eligibility and accounts */}
          <section className="space-y-1.5">
            <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-xs text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                2
              </span>
              <span>2. Eligibility and Accounts</span>
            </h3>
            <ul className="pl-7 list-disc space-y-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              <li>You must be 18 or older, or use EcoLoop with a parent or guardian&apos;s consent.</li>
              <li>Provide accurate information. Each person may hold one account.</li>
              <li>You are responsible for your login and for all activity under your account.</li>
            </ul>
          </section>

          {/* Section 3: How EcoLoop works */}
          <section className="space-y-1.5">
            <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-xs text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                3
              </span>
              <span>3. How EcoLoop Works</span>
            </h3>
            <ul className="pl-7 list-disc space-y-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              <li>Residents use <strong>green bags</strong> (biodegradable waste) and <strong>blue bags</strong> (non-biodegradable waste), each identified with a unique QR code.</li>
              <li>At the deposit kiosk, bags are weighed and checked for segregation purity using automated AI vision sensors.</li>
              <li>Rewards and environmental incentive credits are calculated based on verified weight and purity, as set out in section 4.</li>
            </ul>
          </section>

          {/* Section 4: Rewards and payments */}
          <section className="space-y-1.5">
            <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-xs text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                4
              </span>
              <span>4. Rewards and Payments</span>
            </h3>
            <ul className="pl-7 list-disc space-y-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              <li>Reward rates are shown in the app (₹3.00/kg for green biodegradable waste and ₹12.00/kg for blue dry recyclables) and may change with notice.</li>
              <li>A reward is earned only after a bag passes the purity check.</li>
              <li>Bags that fail the check or contain severe contamination may receive reduced or no reward.</li>
              <li>Payouts are made through UPI or an approved payment partner. EcoLoop does not hold your money.</li>
              <li>Bank, UPI, or network failures are outside our control. We will assist in resolving delayed payments.</li>
              <li>During the pilot, rewards may be limited or changed depending on available project funding.</li>
            </ul>
          </section>

          {/* Section 5: Prohibited conduct */}
          <section className="space-y-1.5">
            <h3 className="font-bold text-rose-700 dark:text-rose-400 flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-rose-100 text-xs text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                5
              </span>
              <span>5. Prohibited Conduct</span>
            </h3>
            <p className="pl-7 text-xs sm:text-sm">You must not:</p>
            <ul className="pl-7 list-disc space-y-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              <li>Add stones, sand, water, or other dense fillers to artificially increase weight</li>
              <li>Mix waste types deliberately or deposit hazardous waste (batteries, medical waste, chemicals, sharp objects)</li>
              <li>Reuse, copy, share, or sell bag QR codes</li>
              <li>Create fake or multiple accounts, or tamper with kiosks, scales, or the app</li>
              <li>Misuse referral or bonus offers</li>
            </ul>
            <p className="pl-7 text-xs text-rose-600 dark:text-rose-400 italic">
              Violations may lead to withheld rewards, account suspension, or immediate removal from the pilot.
            </p>
          </section>

          {/* Section 6: AI purity verification and disputes */}
          <section className="space-y-1.5">
            <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-xs text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                6
              </span>
              <span>6. AI Purity Verification and Disputes</span>
            </h3>
            <ul className="pl-7 list-disc space-y-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              <li>Purity checks use AI and may sometimes produce false positives or inaccuracies. A human supervisor can review any decision.</li>
              <li>If you believe a classification was incorrect, you may submit a dispute within <strong>7 days</strong> via the complaint/dispute section of the app.</li>
              <li>Our decision after manual supervisor review is final for the pilot.</li>
            </ul>
          </section>

          {/* Section 7: Waste workers and partners */}
          <section className="space-y-1.5">
            <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-xs text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                7
              </span>
              <span>7. Waste Workers and Partners</span>
            </h3>
            <p className="pl-7 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              Informal waste workers participate as community partners, not employees, unless explicitly specified by a separate agreement. Partner incentives depend on verified collections and route completions. Partners must follow hygiene, safety, and proper waste-handling protocols.
            </p>
          </section>

          {/* Section 8: Privacy and data */}
          <section className="space-y-1.5">
            <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-xs text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                8
              </span>
              <span>8. Privacy and Data</span>
            </h3>
            <ul className="pl-7 list-disc space-y-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              <li>We collect your name, phone number, UPI ID, location (society/flat), bag and weight logs, kiosk diagnostic images, and transaction history.</li>
              <li>Data is utilized solely to run the pilot, disburse reward earnings, prevent fraudulent exploitation, and support academic environmental research.</li>
              <li>We do not sell your personal data. Research findings will be strictly anonymized.</li>
              <li>You may request access, correction, or deletion of your records, subject to the <strong>Digital Personal Data Protection Act, 2023 (DPDP Act)</strong>.</li>
              <li>Kiosk cameras capture waste bag contents only for purity inspection, not facial images of people.</li>
            </ul>
          </section>

          {/* Section 9: Safety */}
          <section className="space-y-1.5">
            <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-xs text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                9
              </span>
              <span>9. Safety</span>
            </h3>
            <p className="pl-7 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              Handle all municipal waste hygienically. Wear protective gloves where needed. Ensure bags are securely tied and kiosk platforms remain clean. EcoLoop is not liable for injury resulting from misuse of kiosks or improper handling of hazardous materials.
            </p>
          </section>

          {/* Section 10: Pilot disclaimer and limitation of liability */}
          <section className="space-y-1.5">
            <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-xs text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                10
              </span>
              <span>10. Pilot Disclaimer & Limitation of Liability</span>
            </h3>
            <p className="pl-7 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              EcoLoop is provided &ldquo;as is&rdquo; as an academic pilot study. We do not guarantee uninterrupted uptime, 100% accuracy of the AI vision model, or any predetermined earnings. To the fullest extent permitted by Indian law, we are not liable for indirect losses, network outages, kiosk downtime, or classification discrepancies. Nothing in these terms limits your statutory legal rights.
            </p>
          </section>

          {/* Section 11: Suspension and ending participation */}
          <section className="space-y-1.5">
            <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-xs text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                11
              </span>
              <span>11. Suspension and Ending Participation</span>
            </h3>
            <p className="pl-7 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              Participants may discontinue usage at any time. We reserve the right to suspend or terminate accounts in instances of fraud, guideline breaches, or pilot conclusion. Any unspent verified bag credit or approved pending rewards will be settled accordingly.
            </p>
          </section>

          {/* Section 12: Changes */}
          <section className="space-y-1.5">
            <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-xs text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                12
              </span>
              <span>12. Changes</span>
            </h3>
            <p className="pl-7 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              These terms may be updated periodically. Continued use of the platform constitutes acceptance of updated terms. Substantial revisions will be communicated through in-app alerts or messages.
            </p>
          </section>

          {/* Section 13: Governing law and contact */}
          <section className="space-y-1.5 pb-2">
            <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-xs text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                13
              </span>
              <span>13. Governing Law and Contact</span>
            </h3>
            <p className="pl-7 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              These terms are governed by the laws of India, with disputes subject to the exclusive jurisdiction of the competent courts in <strong>Jaipur, Rajasthan</strong>.
            </p>
            <div className="pl-7 pt-2 text-xs text-slate-500 dark:text-slate-400">
              <p>Faculty Guide: <strong>Dr. Devisha Arunadevi Tiwari</strong></p>
              <p>Institution: <strong>JK Lakshmipat University, Jaipur</strong> (Group 12)</p>
            </div>
          </section>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-900/90">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {isHi ? 'अकादमिक उपयोग हेतु प्रारूप' : 'Academic Prototype Guidelines • 2026'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#2E7D32] px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-800 transition-colors focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/40"
          >
            {isHi ? 'समझ गए / बंद करें' : 'I Understand & Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
