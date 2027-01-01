import React, { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import clsx from 'clsx';
import { Menu, X, RefreshCw, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import {
  autoBackupIfEnabled,
  installAutoBackupInterceptor,
  hasPendingDriveBackup,
  getStoredDriveUser,
  getAccessToken
} from '../lib/drive';
import OverdraftWarningBanner from './OverdraftWarningBanner';
import {
  fetchSchoolProfile,
  getCachedSchoolProfile,
  getInitials,
  SchoolProfile,
} from '../utils/schoolProfile';

export default function Layout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarHidden, setIsSidebarHidden] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('smartschool_sidebar_hidden') === 'true';
    }
    return false;
  });
  const [school, setSchool] = useState<SchoolProfile>(() => getCachedSchoolProfile());
  const location = useLocation();
  const [isCloudEnabled, setIsCloudEnabled] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('autoSyncEnabled') === 'true';
    }
    return false;
  });
  const [isSyncing, setIsSyncing] = useState(false);
  const [hasDriveToken, setHasDriveToken] = useState(false);
  const [hasPendingSync, setHasPendingSync] = useState(() => hasPendingDriveBackup());
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [storedDriveEmail, setStoredDriveEmail] = useState<string | null>(() => getStoredDriveUser()?.email || null);
  const [activeFy, setActiveFy] = useState<any>(null);

  const refreshSyncBadges = React.useCallback(async () => {
    if (typeof window === 'undefined') return;
    setIsCloudEnabled(localStorage.getItem('autoSyncEnabled') === 'true');
    setHasPendingSync(hasPendingDriveBackup());
    setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
    setStoredDriveEmail(getStoredDriveUser()?.email || null);
    const token = await getAccessToken();
    setHasDriveToken(Boolean(token));
  }, []);

  // Install write listener & listen for online/visibility changes so offline edits auto-backup when connected
  React.useEffect(() => {
    const removeWriteListener = installAutoBackupInterceptor(setIsSyncing);
    refreshSyncBadges();

    const handleOnline = () => {
      refreshSyncBadges();
      autoBackupIfEnabled(setIsSyncing, { force: true });
    };
    const handleOffline = () => {
      refreshSyncBadges();
    };
    const handleStateChange = () => {
      refreshSyncBadges();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshSyncBadges();
        autoBackupIfEnabled(setIsSyncing);
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('drive-sync-state-changed', handleStateChange);
    document.addEventListener('visibilitychange', handleVisibility);

    const timer = window.setInterval(() => {
      if (hasPendingDriveBackup()) {
        autoBackupIfEnabled(setIsSyncing);
      }
    }, 45000);

    return () => {
      removeWriteListener();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('drive-sync-state-changed', handleStateChange);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(timer);
    };
  }, [refreshSyncBadges]);

  // Close sidebar and check for auto backup on route change
  React.useEffect(() => {
    setIsSidebarOpen(false);
    refreshSyncBadges();
    autoBackupIfEnabled(setIsSyncing);
  }, [location.pathname, refreshSyncBadges]);

  React.useEffect(() => {
    fetch('/api/financial-years/active')
      .then(r => r.json())
      .then(data => {
        if (data && !data.error) {
          setActiveFy(data);
        }
      })
      .catch(err => console.warn('Could not load active FY:', err?.message || err));

    fetchSchoolProfile().then(setSchool);
    const onSchoolUpdate = (e: Event) => {
      const detail = (e as CustomEvent<SchoolProfile>).detail;
      if (detail) setSchool(detail);
    };
    window.addEventListener('school-profile-updated', onSchoolUpdate);
    return () => window.removeEventListener('school-profile-updated', onSchoolUpdate);
  }, []);

  const navGroups = [
    {
      title: 'Daily Operations',
      items: [
        { name: 'Dashboard', path: '/' },
        { name: 'Global Search', path: '/search' },
        { name: 'Daily Income & Exp.', path: '/reports/daily-income-expenses' },
        { name: 'Day Book', path: '/reports/daybook' },
        { name: 'Cash Book', path: '/reports/cashbook' },
      ],
    },
    {
      title: 'Accounts & Ledger',
      items: [
        { name: 'Voucher Entry', path: '/vouchers/new' },
        { name: 'Ledger', path: '/reports/ledger' },
      ],
    },
    {
      title: 'System & Finals',
      items: [
        { name: 'Trial Balance', path: '/reports/trial-balance' },
        { name: 'Receipts & Payments', path: '/reports/receipts-payments' },
        { name: 'Income & Exp. / B.S.', path: '/reports/final-accounts' },
        { name: 'Audit Log & Lock', path: '/audit-log' },
        { name: 'Settings', path: '/settings' },
      ],
    }
  ];

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#F2F1ED] font-sans text-[#141414]">
      {/* Mobile Sidebar Overlay */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 z-40 bg-black bg-opacity-50 md:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside 
        className={clsx(
          "fixed inset-y-0 left-0 z-50 flex flex-col border-[#141414] bg-[#EAE9E4] transition-all duration-200 md:relative shrink-0 overflow-hidden",
          isSidebarOpen ? "translate-x-0 w-64 border-r" : "-translate-x-full w-64 border-r",
          isSidebarHidden
            ? "md:w-0 md:border-r-0 md:opacity-0 md:pointer-events-none"
            : "md:translate-x-0 md:w-64 md:border-r md:opacity-100"
        )}
      >
        <div className="border-b border-[#141414] p-6 flex justify-between items-start min-w-[16rem]">
          <div>
            <h1 className="font-serif text-xl italic leading-tight text-[#141414]">SmartSchool Accounts<br/>Manager</h1>
            <p className="mt-1 text-[10px] uppercase tracking-widest opacity-60">Official Digital Ledger</p>
          </div>
          <button
            type="button"
            className="md:hidden p-1 hover:bg-[#DEDCD5] cursor-pointer"
            onClick={() => setIsSidebarOpen(false)}
            title="Close Sidebar"
          >
            <X className="w-5 h-5 text-[#141414]" />
          </button>
          <button
            type="button"
            className="hidden md:inline-flex p-1.5 border border-[#141414]/25 bg-white/60 hover:bg-white cursor-pointer"
            onClick={() => {
              setIsSidebarHidden(true);
              localStorage.setItem('smartschool_sidebar_hidden', 'true');
            }}
            title="Hide Sidebar"
          >
            <PanelLeftClose className="w-4 h-4 text-[#141414]" />
          </button>
        </div>
        
        <nav className="flex-1 overflow-y-auto py-4">
          {navGroups.map((group, idx) => (
            <div key={idx} className="mb-4">
              <p className="px-6 text-[10px] font-bold uppercase tracking-widest opacity-40 mb-2">{group.title}</p>
              {group.items.map((item) => (
                <NavLink
                  key={item.name}
                  to={item.path}
                  className={({ isActive }) =>
                    clsx(
                      'flex items-center px-6 py-2.5 transition-colors',
                      isActive
                        ? 'bg-[#141414] text-white'
                        : 'text-[#141414] hover:bg-[#DEDCD5]'
                    )
                  }
                >
                  <span className="text-sm font-medium">{item.name}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        
        <div className="border-t border-[#141414] p-4 bg-[#DEDCD5] space-y-2">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase opacity-60 text-[#141414]">
            <span>System Status</span>
            <span className="text-green-700">● Local SQLite Online</span>
          </div>
          {(isCloudEnabled || storedDriveEmail) && (
            <div className="flex items-center justify-between text-[10px] font-bold uppercase opacity-75 text-[#141414]">
              <span>Drive Sync</span>
              {isSyncing ? (
                <span className="text-blue-700 flex items-center gap-1">
                  <RefreshCw className="w-2.5 h-2.5 animate-spin" /> Syncing...
                </span>
              ) : !isOnline ? (
                <span className="text-amber-700">
                  ● Offline{hasPendingSync ? ' (Queued)' : ''}
                </span>
              ) : hasDriveToken ? (
                <span className="text-green-700">
                  ● {hasPendingSync ? 'Sync Pending' : 'Auto ON'}
                </span>
              ) : (
                <NavLink to="/settings" className="text-amber-800 underline hover:text-black">
                  ● Reconnect
                </NavLink>
              )}
            </div>
          )}
        </div>

        {/* Developer Attribution Card */}
        <div className="border-t border-[#141414] p-3.5 bg-[#D7D5CC]">
          <div className="text-[9px] font-bold uppercase tracking-wider text-gray-600 mb-0.5">Designed and Developed by :</div>
          <div className="font-serif font-bold text-sm text-[#141414] tracking-tight">Mr. Dalwinder Singh</div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0">
        <header className="flex shrink-0 items-center justify-between border-b border-[#141414] bg-white px-4 md:px-8 py-4 md:h-20 gap-4">
          <div className="flex items-center gap-3 w-full md:w-auto">
            <button
              type="button"
              className="md:hidden shrink-0 p-1.5 border border-[#141414]/30 hover:bg-[#EAE9E4] cursor-pointer"
              onClick={() => setIsSidebarOpen(true)}
              title="Open Menu"
            >
              <Menu className="w-5 h-5 text-[#141414]" />
            </button>
            <button
              type="button"
              className="hidden md:inline-flex items-center gap-1.5 shrink-0 px-2.5 py-1.5 border border-[#141414] bg-[#FAF9F5] hover:bg-[#EAE9E4] text-[10px] font-bold uppercase tracking-wider cursor-pointer"
              onClick={() => {
                const next = !isSidebarHidden;
                setIsSidebarHidden(next);
                localStorage.setItem('smartschool_sidebar_hidden', String(next));
              }}
              title={isSidebarHidden ? 'Show Sidebar' : 'Hide Sidebar'}
            >
              {isSidebarHidden ? (
                <>
                  <PanelLeftOpen className="w-4 h-4 text-[#141414]" />
                  <span>Menu</span>
                </>
              ) : (
                <PanelLeftClose className="w-4 h-4 text-[#141414]" />
              )}
            </button>
            <div className="flex flex-col flex-1 overflow-hidden">
              <span className="text-[10px] font-bold uppercase tracking-widest opacity-50 truncate">Institution Profile</span>
              <span className="font-serif text-sm md:text-lg italic uppercase truncate">{school.name || 'SmartSchool Accounts Manager'}</span>
              <span className="text-[9px] font-medium text-gray-500 truncate md:hidden">
                Dev: <span className="font-bold text-[#141414]">Mr. Dalwinder Singh</span>
              </span>
            </div>
          </div>

          {/* Header Developer Credit */}
          <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#141414] border-opacity-15 bg-[#FAF9F5] shadow-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Designed and Developed by :</span>
            <span className="font-serif font-bold text-xs text-[#141414]">Mr. Dalwinder Singh</span>
          </div>

          <div className="hidden md:flex items-center gap-6">
            <div className="text-right">
              <span className="block text-[10px] font-bold uppercase opacity-50">Financial Year</span>
              <span className="text-sm font-bold bg-[#EAE9E4] px-2 py-0.5 rounded border border-[#141414]">
                {activeFy ? activeFy.name : '...'}
              </span>
            </div>
            <div className="h-8 w-px bg-[#141414] opacity-20"></div>
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-full bg-[#141414] flex items-center justify-center text-white text-xs font-bold">
                {getInitials(school.accountant_name || 'Accountant')}
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase opacity-50">Role: Administrator</span>
                <span className="text-xs font-medium">{school.accountant_name || 'Accountant'}</span>
              </div>
            </div>
          </div>
        </header>
        
        {/* Persistent Overdraft / Negative Balance Warning Banner */}
        <OverdraftWarningBanner />

        <div className="flex-1 overflow-auto p-4 md:p-8 bg-[#F2F1ED] flex flex-col">
          <div className="flex-1">
            <Outlet />
          </div>

          {/* Persistent Footer across all tabs */}
          <footer className="mt-8 pt-4 pb-2 border-t border-[#141414] border-opacity-15 no-print flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-500 shrink-0">
            <div className="flex flex-wrap items-center gap-2 font-sans">
              <span className="font-medium text-gray-700">SmartSchool Accounts Manager</span>
              <span>•</span>
              <span className="text-[11px] text-gray-500">Official Financial Management</span>
              <span>•</span>
              <NavLink to="/privacy" className="text-[11px] font-medium text-blue-700 hover:underline">
                Privacy Policy
              </NavLink>
            </div>
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#141414] border-opacity-15 shadow-sm">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Designed and Developed by :</span>
              <span className="font-serif font-bold text-xs text-[#141414]">Mr. Dalwinder Singh</span>
            </div>
          </footer>
        </div>
      </main>
    </div>
  );
}
