import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Languages,
  LogOut,
  Menu,
  Moon,
  Recycle,
  ShieldAlert,
  Sun,
  X,
} from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { AiPurityDemo } from './components/AiPurityDemo';
import { LoginPortalHub } from './components/auth/LoginPortalHub';
import { RoleLoginPage } from './components/auth/RoleLoginPage';
import { ResidentDashboard } from './components/ResidentDashboard';
import { Sidebar } from './components/Sidebar';
import { WorkerDashboard } from './components/WorkerDashboard';
import { TRANSLATIONS } from './i18n';
import { authService } from './services/auth';
import type { AuthUser, Language, PageId, UserRole } from './types';

export default function App() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(authService.getCurrentUser());
  const [activeRole, setActiveRole] = useState<UserRole>(currentUser?.role || 'resident');
  const [activePage, setActivePage] = useState<PageId>((currentUser?.role as PageId) || 'resident');
  const [activeSubTab, setActiveSubTab] = useState<string>('overview');

  // Login view states
  const [activeLoginRole, setActiveLoginRole] = useState<UserRole | null>(null);

  // General App preferences
  const [language, setLanguage] = useState<Language>('en');
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [mobileOpen, setMobileOpen] = useState<boolean>(false);

  // Security & Route Protection Alert
  const [accessDeniedMessage, setAccessDeniedMessage] = useState<string | null>(null);

  // Dark mode effect
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  // Subscribe to auth service state changes
  useEffect(() => {
    const unsubscribe = authService.subscribe((user) => {
      setCurrentUser(user);
      if (user) {
        setActiveRole(user.role);
        setActivePage(user.role as PageId);
        setActiveLoginRole(null);
      }
    });
    return unsubscribe;
  }, []);

  // URL Routing & Protection Logic
  const handleRouteChange = () => {
    const hash = window.location.hash.toLowerCase();
    const path = window.location.pathname.toLowerCase();
    const route = hash ? hash.replace(/^#\/?/, '') : path.replace(/^\//, '');

    const user = authService.getCurrentUser();

    // Check login routes
    if (route === 'login/admin' || route === 'login-admin') {
      if (user && user.role === 'admin') {
        window.location.hash = '#/admin';
        return;
      }
      setActiveLoginRole('admin');
      return;
    }

    if (route === 'login/worker' || route === 'login-worker') {
      if (user && user.role === 'worker') {
        window.location.hash = '#/worker';
        return;
      }
      setActiveLoginRole('worker');
      return;
    }

    if (route === 'login/resident' || route === 'login/user' || route === 'login-resident') {
      if (user && user.role === 'resident') {
        window.location.hash = '#/resident';
        return;
      }
      setActiveLoginRole('resident');
      return;
    }

    if (route === 'login' || route === '') {
      if (user) {
        window.location.hash = `#/${user.role}`;
        return;
      }
      setActiveLoginRole(null);
      return;
    }

    // Protected Dashboard Routes
    if (route === 'admin') {
      if (!user) {
        setAccessDeniedMessage('Unauthorized: Please log in with municipal admin credentials.');
        window.location.replace('#/login/admin');
        setActiveLoginRole('admin');
        return;
      }
      if (user.role !== 'admin') {
        setAccessDeniedMessage(
          `Access Denied: As a ${user.role}, you do not have permission to access the Admin Dashboard.`
        );
        window.location.replace(`#/${user.role}`);
        return;
      }
      setActiveRole('admin');
      setActivePage('admin');
      setActiveLoginRole(null);
      return;
    }

    if (route === 'worker') {
      if (!user) {
        setAccessDeniedMessage('Unauthorized: Please log in with field worker credentials.');
        window.location.replace('#/login/worker');
        setActiveLoginRole('worker');
        return;
      }
      if (user.role !== 'worker') {
        setAccessDeniedMessage(
          `Access Denied: As a ${user.role}, you do not have permission to access the Worker Dashboard.`
        );
        window.location.replace(`#/${user.role}`);
        return;
      }
      setActiveRole('worker');
      setActivePage('worker');
      setActiveLoginRole(null);
      return;
    }

    if (route === 'resident') {
      if (!user) {
        setAccessDeniedMessage('Unauthorized: Please log in with resident credentials.');
        window.location.replace('#/login/resident');
        setActiveLoginRole('resident');
        return;
      }
      if (user.role !== 'resident') {
        setAccessDeniedMessage(
          `Access Denied: As a ${user.role}, you do not have permission to access the Resident Dashboard.`
        );
        window.location.replace(`#/${user.role}`);
        return;
      }
      setActiveRole('resident');
      setActivePage('resident');
      setActiveLoginRole(null);
      return;
    }

    if (route === 'ai-demo') {
      if (!user) {
        window.location.replace('#/login/resident');
        setActiveLoginRole('resident');
        return;
      }
      setActivePage('ai-demo');
      return;
    }
  };

  useEffect(() => {
    // Initial route parse
    handleRouteChange();

    const onHashChange = () => {
      handleRouteChange();
    };

    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('popstate', onHashChange);

    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('popstate', onHashChange);
    };
  }, []);

  const handleLoginSuccess = (role: UserRole) => {
    setActiveRole(role);
    setActivePage(role as PageId);
    setActiveSubTab(role === 'worker' ? 'tasks' : 'overview');
    setActiveLoginRole(null);
    setAccessDeniedMessage(null);
    window.location.hash = `#/${role}`;
  };

  const handleLogout = () => {
    const prevRole = currentUser?.role || activeRole || 'resident';
    authService.logout();
    setCurrentUser(null);
    setActiveLoginRole(prevRole);
    setActiveSubTab('overview');
    // Prevent back navigation to protected pages by replacing state
    window.location.replace(`#/login/${prevRole}`);
  };

  const navigateToRoleLogin = (role: UserRole) => {
    setActiveLoginRole(role);
    window.location.hash = `#/login/${role}`;
  };

  const handleSelectPage = (page: PageId) => {
    setActivePage(page);
    if (page === 'ai-demo') {
      window.location.hash = '#/ai-demo';
    } else {
      window.location.hash = `#/${page}`;
    }
  };

  const handleSelectSubTab = (tab: string) => {
    setActiveSubTab(tab);
  };

  const t = TRANSLATIONS[language];

  // -------------------------------------------------------------
  // VIEW 1: Unauthenticated Views (Role Login or Portal Hub)
  // -------------------------------------------------------------
  if (!currentUser) {
    if (activeLoginRole) {
      return (
        <RoleLoginPage
          role={activeLoginRole}
          language={language}
          darkMode={darkMode}
          onLoginSuccess={handleLoginSuccess}
          onNavigateRoleLogin={navigateToRoleLogin}
          onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'hi' : 'en'))}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
        />
      );
    }

    return (
      <LoginPortalHub
        language={language}
        darkMode={darkMode}
        onSelectRole={navigateToRoleLogin}
        onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'hi' : 'en'))}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
      />
    );
  }

  // -------------------------------------------------------------
  // VIEW 2: Authenticated Role Dashboard
  // -------------------------------------------------------------
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {/* Route Access Denial Notification */}
      {accessDeniedMessage && (
        <div className="sticky top-0 z-50 flex items-center justify-between bg-rose-600 px-4 py-3 text-xs font-bold text-white shadow-lg">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 text-white" />
            <span>{accessDeniedMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setAccessDeniedMessage(null)}
            className="rounded-md p-1 hover:bg-rose-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="flex min-h-screen">
        {/* Dedicated Role Sidebar */}
        <Sidebar
          user={currentUser}
          activeRole={currentUser.role}
          activePage={activePage}
          activeSubTab={activeSubTab}
          language={language}
          darkMode={darkMode}
          mobileOpen={mobileOpen}
          onSelectSubTab={handleSelectSubTab}
          onSelectPage={handleSelectPage}
          onLogout={handleLogout}
          onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'hi' : 'en'))}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onCloseMobile={() => setMobileOpen(false)}
        />

        {/* Main Viewport */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Compact Mobile Header */}
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs lg:hidden dark:border-slate-800 dark:bg-slate-900/95">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open menu"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#2E7D32] text-white">
                  <Recycle className="h-4 w-4" />
                </div>
                <span className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {t.brandName}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setLanguage((l) => (l === 'en' ? 'hi' : 'en'))}
                aria-label="Toggle language"
                className="flex h-10 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-bold text-[#1565C0] dark:border-slate-700 dark:text-blue-300"
              >
                <Languages className="h-4 w-4" />
                <span>{language === 'en' ? 'हिन्दी' : 'EN'}</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Log out"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </header>

          {/* Page Content Viewport */}
          <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            {/* STRICT ROLE ENFORCEMENT ON RENDERING */}
            {currentUser.role === 'admin' && activePage === 'admin' && (
              <AdminDashboard
                language={language}
                darkMode={darkMode}
                activeSubTab={activeSubTab as any}
                onSubTabChange={(tab) => setActiveSubTab(tab)}
              />
            )}

            {currentUser.role === 'worker' && activePage === 'worker' && (
              <WorkerDashboard
                language={language}
                darkMode={darkMode}
                activeSubTab={activeSubTab as any}
                onSubTabChange={(tab) => setActiveSubTab(tab)}
              />
            )}

            {currentUser.role === 'resident' && activePage === 'resident' && (
              <ResidentDashboard
                language={language}
                darkMode={darkMode}
                onGoToAiDemo={() => handleSelectPage('ai-demo')}
                activeSubTab={activeSubTab as any}
                onSubTabChange={(tab) => setActiveSubTab(tab)}
              />
            )}

            {activePage === 'ai-demo' && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => {
                    setActivePage(currentUser.role as PageId);
                    window.location.hash = `#/${currentUser.role}`;
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2E7D32] hover:underline dark:text-emerald-400"
                >
                  ← Back to {currentUser.role.charAt(0).toUpperCase() + currentUser.role.slice(1)} Dashboard
                </button>
                <AiPurityDemo language={language} />
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
