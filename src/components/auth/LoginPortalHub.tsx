import React from 'react';
import {
  ArrowRight,
  Languages,
  Moon,
  Recycle,
  ShieldCheck,
  Sparkles,
  Sun,
  Truck,
  Users,
} from 'lucide-react';
import type { Language, UserRole } from '../../types';

interface LoginPortalHubProps {
  language: Language;
  darkMode: boolean;
  onSelectRole: (role: UserRole) => void;
  onToggleLanguage: () => void;
  onToggleDarkMode: () => void;
}

export const LoginPortalHub: React.FC<LoginPortalHubProps> = ({
  language,
  darkMode,
  onSelectRole,
  onToggleLanguage,
  onToggleDarkMode,
}) => {
  const portals: {
    role: UserRole;
    titleEn: string;
    titleHi: string;
    descEn: string;
    descHi: string;
    icon: React.ReactNode;
    colorClasses: string;
    badgeTextEn: string;
    badgeTextHi: string;
    demoEn: string;
    demoHi: string;
  }[] = [
    {
      role: 'resident',
      titleEn: 'Community Resident Portal',
      titleHi: 'नागरिक पोर्टल',
      descEn:
        'Submit and track waste pickup complaints, monitor bag segregation purity, check UPI rewards, and view worker updates.',
      descHi:
        'कचरा पिकअप शिकायत दर्ज करें और ट्रैक करें, बैग शुद्धता देखें, UPI इनाम जांचें और कार्यकर्ता अपडेट प्राप्त करें।',
      icon: <Recycle className="h-7 w-7 text-[#2E7D32] dark:text-emerald-400" />,
      colorClasses:
        'border-green-200 hover:border-[#2E7D32] hover:shadow-green-500/10 dark:border-slate-800 dark:hover:border-emerald-600',
      badgeTextEn: 'Resident Access',
      badgeTextHi: 'निवासी प्रवेश',
      demoEn: 'user / password',
      demoHi: 'user / password',
    },
    {
      role: 'worker',
      titleEn: 'Field Partner & Worker Portal',
      titleHi: 'सफाई साथी पोर्टल',
      descEn:
        'View assigned doorstep pickups & complaints, update task status in real time, post progress notes, and upload photo proof.',
      descHi:
        'आवंटित डोरस्टेप पिकअप व शिकायतें देखें, कार्य स्थिति अपडेट करें, प्रगति नोट लिखें और फोटो प्रमाण अपलोड करें।',
      icon: <Truck className="h-7 w-7 text-amber-600 dark:text-amber-400" />,
      colorClasses:
        'border-amber-200 hover:border-amber-500 hover:shadow-amber-500/10 dark:border-slate-800 dark:hover:border-amber-600',
      badgeTextEn: 'Worker Access',
      badgeTextHi: 'कार्यकर्ता प्रवेश',
      demoEn: 'worker / password',
      demoHi: 'worker / password',
    },
    {
      role: 'admin',
      titleEn: 'Municipal Admin Portal',
      titleHi: 'नगर प्रशासन पोर्टल',
      descEn:
        'Complete overview of pilot statistics, manage residents & workers, assign complaints to field staff, and monitor live metrics.',
      descHi:
        'पायलट आंकड़ों का संपूर्ण दृश्य, नागरिक और कार्यकर्ता प्रबंधन, फील्ड स्टाफ को कार्य सौंपना और लाइव निगरानी।',
      icon: <ShieldCheck className="h-7 w-7 text-indigo-600 dark:text-indigo-400" />,
      colorClasses:
        'border-indigo-200 hover:border-indigo-500 hover:shadow-indigo-500/10 dark:border-slate-800 dark:hover:border-indigo-600',
      badgeTextEn: 'Admin Access',
      badgeTextHi: 'प्रशासन प्रवेश',
      demoEn: 'admin / password',
      demoHi: 'admin / password',
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {/* Top Header */}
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
            <button
              type="button"
              onClick={onToggleLanguage}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Languages className="h-4 w-4 text-[#1565C0] dark:text-blue-400" />
              <span>{language === 'en' ? 'हिन्दी' : 'English'}</span>
            </button>
            <button
              type="button"
              onClick={onToggleDarkMode}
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

      {/* Main Hub Body */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2E7D32]/30 bg-[#2E7D32]/10 px-3 py-1 text-xs font-bold text-[#2E7D32] dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            {language === 'hi' ? 'रोल आधारित लॉगिन प्रणाली' : 'Role-Based Access Portal'}
          </span>
          <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl dark:text-white">
            {language === 'hi' ? 'अपनी भूमिका चुनें और लॉगिन करें' : 'Choose Your Role to Log In'}
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-400">
            {language === 'hi'
              ? 'प्रशासन, सफाई कार्यकर्ता और नागरिकों के लिए अलग-अलग सुरक्षित डैशबोर्ड उपलब्ध हैं।'
              : 'EcoLoop provides three strictly segregated, secure dashboards for Municipal Admins, Field Workers, and Residents.'}
          </p>
        </div>

        {/* 3 Portal Cards */}
        <div className="mt-10 grid w-full grid-cols-1 gap-6 md:grid-cols-3">
          {portals.map((p) => (
            <div
              key={p.role}
              className={`flex flex-col justify-between rounded-2xl border bg-white p-7 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-xl dark:bg-slate-900 ${p.colorClasses}`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800">
                    {p.icon}
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {language === 'hi' ? p.badgeTextHi : p.badgeTextEn}
                  </span>
                </div>

                <h2 className="mt-5 font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {language === 'hi' ? p.titleHi : p.titleEn}
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {language === 'hi' ? p.descHi : p.descEn}
                </p>

                <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/60">
                  <div className="font-semibold text-slate-500 dark:text-slate-400">
                    Demo Credentials:
                  </div>
                  <div className="mt-1 font-mono text-xs font-bold text-slate-800 dark:text-slate-200">
                    {p.demoEn}
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => onSelectRole(p.role)}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                >
                  <span>{language === 'hi' ? 'लॉगिन पेज पर जाएं' : `Go to ${p.role.charAt(0).toUpperCase() + p.role.slice(1)} Login`}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
};
