import React, { useEffect, useState } from 'react';
import {
  Award,
  Bell,
  Camera,
  CheckCircle2,
  Gift,
  HelpCircle,
  Home,
  IndianRupee,
  Languages,
  Layers,
  LogOut,
  MessageSquare,
  Moon,
  Package,
  Recycle,
  Scale,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Trophy,
  Truck,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { TRANSLATIONS } from '../i18n';
import { store } from '../services/store';
import type { AuthUser, Language, PageId, UserRole } from '../types';

interface SidebarProps {
  user: AuthUser | null;
  activeRole: UserRole;
  activePage: PageId;
  activeSubTab?: string;
  language: Language;
  darkMode: boolean;
  mobileOpen: boolean;
  onSelectSubTab: (tab: string) => void;
  onSelectPage: (page: PageId) => void;
  onLogout: () => void;
  onToggleLanguage: () => void;
  onToggleDarkMode: () => void;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  user,
  activeRole,
  activePage,
  activeSubTab = 'overview',
  language,
  darkMode,
  mobileOpen,
  onSelectSubTab,
  onSelectPage,
  onLogout,
  onToggleLanguage,
  onToggleDarkMode,
  onCloseMobile,
}) => {
  const t = TRANSLATIONS[language];
  const [activeSecurityAlertsCount, setActiveSecurityAlertsCount] = useState<number>(() =>
    activeRole === 'admin' ? store.getSecurityAlerts().filter((a) => a.status !== 'resolved').length : 0
  );

  useEffect(() => {
    if (activeRole !== 'admin') {
      setActiveSecurityAlertsCount(0);
      return;
    }
    const updateCount = () => {
      setActiveSecurityAlertsCount(
        store.getSecurityAlerts().filter((a) => a.status !== 'resolved').length
      );
    };
    updateCount();
    return store.subscribe(updateCount);
  }, [activeRole]);

  // Role-specific navigation items
  const adminNavItems = [
    {
      id: 'overview',
      label: 'Pilot Overview & Kiosks',
      icon: <Layers className="h-4 w-4 shrink-0" />,
      page: 'admin' as PageId,
    },
    {
      id: 'payouts',
      label: 'Withdrawals & Ledger',
      icon: <Wallet className="h-4 w-4 shrink-0" />,
      page: 'admin' as PageId,
    },
    {
      id: 'complaints',
      label: 'Complaints & Tasks',
      icon: <MessageSquare className="h-4 w-4 shrink-0" />,
      page: 'admin' as PageId,
    },
    {
      id: 'residents',
      label: 'Manage Residents',
      icon: <Users className="h-4 w-4 shrink-0" />,
      page: 'admin' as PageId,
    },
    {
      id: 'workers',
      label: 'Manage Workers',
      icon: <Truck className="h-4 w-4 shrink-0" />,
      page: 'admin' as PageId,
    },
    {
      id: 'gamification',
      label: 'Points & Leaderboard Config',
      icon: <Trophy className="h-4 w-4 shrink-0" />,
      page: 'admin' as PageId,
    },
    {
      id: 'performance',
      label: 'Recycling Performance',
      icon: <Award className="h-4 w-4 shrink-0" />,
      page: 'admin' as PageId,
    },
    {
      id: 'security',
      label: 'Machine Security & Alerts',
      icon: <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />,
      page: 'admin' as PageId,
      badge: activeSecurityAlertsCount > 0 ? activeSecurityAlertsCount : undefined,
    },
    {
      id: 'settings',
      label: 'System Data & Controls',
      icon: <Settings className="h-4 w-4 shrink-0" />,
      page: 'admin' as PageId,
    },
    {
      id: 'ai-demo',
      label: 'AI Bag Check Demo',
      icon: <Camera className="h-4 w-4 shrink-0" />,
      page: 'ai-demo' as PageId,
    },
  ];

  const workerNavItems = [
    {
      id: 'tasks',
      label: 'Assigned Tasks & Issues',
      icon: <Package className="h-4 w-4 shrink-0" />,
      page: 'worker' as PageId,
    },
    {
      id: 'bags',
      label: 'Bag Verification Queue',
      icon: <Scale className="h-4 w-4 shrink-0" />,
      page: 'worker' as PageId,
    },
    {
      id: 'kiosks',
      label: 'Kiosk Servicing & Stock',
      icon: <Layers className="h-4 w-4 shrink-0" />,
      page: 'worker' as PageId,
    },
    {
      id: 'earnings',
      label: 'Stipend & Operations',
      icon: <IndianRupee className="h-4 w-4 shrink-0" />,
      page: 'worker' as PageId,
    },
    {
      id: 'profile',
      label: 'Worker ID Profile',
      icon: <User className="h-4 w-4 shrink-0" />,
      page: 'worker' as PageId,
    },
  ];

  const residentNavItems = [
    {
      id: 'overview',
      label: 'Wallet & Waste Insights',
      icon: <Wallet className="h-4 w-4 shrink-0" />,
      page: 'resident' as PageId,
    },
    {
      id: 'leaderboard',
      label: 'Leaderboard & Rewards',
      icon: <Trophy className="h-4 w-4 shrink-0" />,
      page: 'resident' as PageId,
    },
    {
      id: 'complaints',
      label: 'My Complaints & Issues',
      icon: <MessageSquare className="h-4 w-4 shrink-0" />,
      page: 'resident' as PageId,
    },
    {
      id: 'notifications',
      label: 'Notification Center',
      icon: <Bell className="h-4 w-4 shrink-0" />,
      page: 'resident' as PageId,
    },
    {
      id: 'profile',
      label: 'Profile & Settings',
      icon: <User className="h-4 w-4 shrink-0" />,
      page: 'resident' as PageId,
    },
    {
      id: 'ai-demo',
      label: 'AI Bag Check Demo',
      icon: <Camera className="h-4 w-4 shrink-0" />,
      page: 'ai-demo' as PageId,
    },
  ];

  const activeNavItems =
    activeRole === 'admin'
      ? adminNavItems
      : activeRole === 'worker'
      ? workerNavItems
      : residentNavItems;

  const roleBadgeMeta = {
    admin: {
      badge: 'Admin Control Center',
      color: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
      icon: <ShieldCheck className="h-3.5 w-3.5" />,
    },
    worker: {
      badge: 'Field Partner Workspace',
      color: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
      icon: <Truck className="h-3.5 w-3.5" />,
    },
    resident: {
      badge: 'Community Resident Portal',
      color: 'bg-green-50 text-[#2E7D32] border-green-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
      icon: <Home className="h-3.5 w-3.5" />,
    },
  }[activeRole];

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white px-4 py-5 text-slate-900 dark:bg-slate-900 dark:text-slate-100">
      <div className="space-y-5">
        {/* Brand Header */}
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-100 dark:border-emerald-900/40 p-1.5 shadow-xs">
              <img
                src="/assets/ecoloop-icon.png"
                alt="EcoLoop"
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <p className="font-display text-lg font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white">
                {t.brandName}
              </p>
              <p className="text-[11px] font-bold tracking-wider uppercase text-emerald-700 dark:text-emerald-400">
                BAG IT. BANK IT.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Role Badge Indicator */}
        <div className="px-1">
          <div
            className={`flex items-center gap-2 rounded-xl border p-2.5 text-xs font-bold ${roleBadgeMeta.color}`}
          >
            {roleBadgeMeta.icon}
            <span className="truncate">{roleBadgeMeta.badge}</span>
          </div>
        </div>

        {/* Primary Role-Specific Navigation Menu */}
        <nav aria-label="Main navigation" className="space-y-1">
          <div className="px-2 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Navigation Menu
          </div>
          {activeNavItems.map((item) => {
            const isAiDemoItem = item.id === 'ai-demo';
            const isActive = isAiDemoItem
              ? activePage === 'ai-demo'
              : activePage === item.page && (activeSubTab === item.id || (!activeSubTab && item.id === 'overview'));

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (isAiDemoItem) {
                    onSelectPage('ai-demo');
                  } else {
                    onSelectPage(item.page);
                    onSelectSubTab(item.id);
                  }
                  onCloseMobile();
                }}
                className={`group eco-nav-item relative flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2E7D32] ${
                  isActive
                    ? 'bg-[#2E7D32]/12 text-[#2E7D32] shadow-2xs dark:bg-[#2E7D32]/25 dark:text-emerald-300'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {isActive && (
                  <span
                    className="absolute left-1 top-2 bottom-2 w-1 rounded-full bg-[#2E7D32] dark:bg-emerald-400"
                    aria-hidden="true"
                  />
                )}
                <span className="transition-transform duration-200 group-hover:scale-110 group-hover:translate-x-0.5">
                  {item.icon}
                </span>
                <span className="flex-1 truncate">{item.label}</span>
                {'badge' in item && typeof item.badge === 'number' && (
                  <span className="rounded-full bg-rose-600 px-2 py-0.5 font-mono text-[10px] font-extrabold text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bag Color Guide */}
        <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
          <p className="mb-2 px-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
            {t.bagGuideTitle}
          </p>
          <div className="space-y-1.5 px-1 text-xs font-medium">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 shrink-0 rounded-xs bg-[#2E7D32]" aria-hidden="true" />
              <span className="text-slate-700 dark:text-slate-300">{t.greenBagShort}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 shrink-0 rounded-xs bg-[#1565C0]" aria-hidden="true" />
              <span className="text-slate-700 dark:text-slate-300">{t.blueBagShort}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Section: User Info, Logout & Preferences */}
      <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
        {/* User Card */}
        {user && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex items-center justify-between">
              <div className="truncate">
                <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                  {user.name}
                </p>
                <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {user.id} ({user.username})
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Logout Button */}
        <button
          type="button"
          onClick={onLogout}
          className="eco-btn flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70"
        >
          <LogOut className="h-4 w-4" />
          <span>Log Out of Session</span>
        </button>

        {/* Preferences: Language + Theme */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onToggleLanguage}
            className="eco-btn flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200"
          >
            <Languages className="h-3.5 w-3.5 text-[#1565C0] dark:text-blue-400" />
            <span>{language === 'en' ? 'हिन्दी' : 'EN'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleDarkMode}
            className="eco-btn flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200"
          >
            {darkMode ? (
              <Sun className="h-3.5 w-3.5 text-amber-400" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-slate-600" />
            )}
            <span>{darkMode ? 'Light' : 'Dark'}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar (Fixed left) */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 lg:block dark:border-slate-800">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="eco-modal-backdrop fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="eco-slide-in fixed inset-y-0 left-0 w-72 max-w-[85vw] shadow-2xl">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};
