import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  CalendarDays,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from './components/AuthContext';
import { HistoryView } from './components/HistoryView';
import { ClassRescueLogo } from './components/Logo';
import { NotificationsView } from './components/NotificationsView';
import { OverviewView } from './components/OverviewView';
import { RescueCenterView } from './components/RescueCenterView';
import { SettingsView } from './components/SettingsView';
import { TimetableView } from './components/TimetableView';
import { api } from './services/api';
import type {
  AppSettings,
  ConstraintCheck,
  DashboardResponse,
  DisruptionRecord,
  DisruptionRestriction,
  NotificationItem,
  RescueProposal,
  ResourceAvailability,
  ScheduleSnapshot,
  TimetableEntry,
} from './types/domain';

type NavTab =
  | 'overview'
  | 'timetable'
  | 'rescue'
  | 'history'
  | 'notifications'
  | 'settings';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'timetable', label: "Today's Timetable", icon: CalendarDays },
  { id: 'rescue', label: 'AI Rescue Center', icon: Sparkles },
  { id: 'history', label: 'Disruption History', icon: History },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function getInitials(name?: string | null): string {
  if (!name) return 'CR';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function App() {
  const {
    user,
    signingIn,
    authError,
    theme,
    toggleTheme,
    signInWithGoogle,
    signOutUser,
    clearAuthError,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; kind: 'success' | 'error' } | null>(null);

  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [currentTimetable, setCurrentTimetable] = useState<TimetableEntry[]>([]);
  const [originalTimetable, setOriginalTimetable] = useState<TimetableEntry[]>([]);
  const [resources, setResources] = useState<ResourceAvailability[]>([]);
  const [restrictions, setRestrictions] = useState<DisruptionRestriction[]>([]);
  const [validationChecks, setValidationChecks] = useState<ConstraintCheck[]>([]);
  const [disruptions, setDisruptions] = useState<DisruptionRecord[]>([]);
  const [snapshots, setSnapshots] = useState<ScheduleSnapshot[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [version, setVersion] = useState(1);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.photoURL]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    }
    if (profileMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [profileMenuOpen]);

  const showToast = useCallback((message: string, kind: 'success' | 'error' = 'success') => {
    setToast({ message, kind });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3200);
  }, []);

  useEffect(() => {
    if (authError) {
      showToast(authError, 'error');
      clearAuthError();
    }
  }, [authError, clearAuthError, showToast]);

  const refreshAll = useCallback(async () => {
    try {
      setLoadError(null);
      const [dash, tt, resData, disData, ntfData, setData] = await Promise.all([
        api.getDashboard(),
        api.getTimetable(),
        api.getResources(),
        api.getDisruptions(),
        api.getNotifications(),
        api.getSettings(),
      ]);
      setDashboard(dash);
      setCurrentTimetable(tt.currentTimetable);
      setOriginalTimetable(tt.originalTimetable);
      setVersion(tt.version);
      setValidationChecks(tt.validationChecks);
      setResources(resData.resources);
      setRestrictions(resData.restrictions);
      setDisruptions(disData.disruptions);
      setSnapshots(disData.snapshots);
      setNotifications(ntfData.notifications);
      setSettings(setData.settings);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to reach ClassRescue API.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const handleSelectTab = (tab: NavTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
  };

  const handleUpdateEntry = async (
    id: string,
    payload: Partial<Pick<TimetableEntry, 'faculty' | 'room' | 'subject' | 'isLab'>>
  ) => {
    try {
      await api.updateTimetableEntry(id, payload);
      await refreshAll();
      showToast('Timetable entry updated and re-validated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update entry.', 'error');
      throw err;
    }
  };

  const handleAnalyzeDisruption = async (message: string) => {
    return api.analyzeDisruption(message);
  };

  const handleApplyProposal = async (
    proposal: RescueProposal,
    overrides?: Record<string, { faculty: string; room: string }>
  ) => {
    const result = await api.applyRescuePlan(proposal, overrides);
    await refreshAll();
    showToast(
      result.record.status === 'resolved'
        ? `Rescue plan applied — timetable updated to v${result.stateVersion}.`
        : result.record.status === 'unresolved'
          ? 'Unresolved disruption logged for manual escalation.'
          : `Schedule updated to v${result.stateVersion}.`
    );
    return {
      createdNotifications: result.createdNotifications,
      stateVersion: result.stateVersion,
    };
  };

  const handleDispatchNotification = async (id: string) => {
    try {
      await api.dispatchNotification(id);
      await refreshAll();
      showToast('Notice queued in preview delivery log.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to queue notice.', 'error');
    }
  };

  const handleSaveSettings = async (updates: Partial<AppSettings>) => {
    try {
      const res = await api.updateSettings(updates);
      setSettings(res.settings);
      showToast('Settings saved.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
      throw err;
    }
  };

  const handleResetDemo = async () => {
    try {
      await api.resetDemoState();
      await refreshAll();
      showToast('Schedule reset to initial published version (v1).');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to reset demo data.', 'error');
    }
  };

  const todayFormatted = new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date());

  const draftNoticeCount = notifications.filter((n) => n.status === 'draft').length;
  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Overview';

  return (
    <div className="min-h-screen flex bg-[#F6F7F9] dark:bg-[#0B1120] text-[#0F172A] dark:text-slate-100 transition-colors duration-200">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-[248px] shrink-0 bg-white dark:bg-[#111827] border-r border-slate-200 dark:border-slate-800 sticky top-0 h-screen transition-colors duration-200">
        <div className="px-5 h-16 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
          <ClassRescueLogo className="w-8 h-8 shrink-0" />
          <span className="font-display font-bold text-lg tracking-tight text-[#0F172A] dark:text-slate-100 whitespace-nowrap">
            ClassRescue
          </span>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#EFF6FF] dark:bg-blue-950/50 text-[#254EDB] dark:text-blue-400'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-[#0F172A] dark:hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {item.label}
                </span>
                {item.id === 'notifications' && draftNoticeCount > 0 && (
                  <span className="text-xs font-mono tabular-nums font-semibold text-[#254EDB] dark:text-blue-400">
                    {draftNoticeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-0.5">
          <p className="font-medium text-[#0F172A] dark:text-slate-200">
            {settings?.departmentName ?? 'Dept. of Computer Engineering'}
          </p>
          <p>JSPM&apos;s RSCOE, Pune · AIgnite 2026</p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50 dark:bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[80vw] bg-white dark:bg-[#111827] h-full border-r border-slate-200 dark:border-slate-800 flex flex-col z-10">
            <div className="px-5 h-16 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ClassRescueLogo className="w-7 h-7" />
                <span className="font-display font-bold text-base text-[#0F172A] dark:text-slate-100">
                  ClassRescue
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100 rounded-lg"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <nav aria-label="Mobile navigation" className="p-3 space-y-1 flex-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectTab(item.id)}
                    className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-lg whitespace-nowrap ${
                      isActive
                        ? 'bg-[#EFF6FF] dark:bg-blue-950/50 text-[#254EDB] dark:text-blue-400'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-[#0F172A] dark:hover:text-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      {item.label}
                    </span>
                    {item.id === 'notifications' && draftNoticeCount > 0 && (
                      <span className="text-xs font-mono tabular-nums font-semibold text-[#254EDB] dark:text-blue-400">
                        {draftNoticeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-[#111827]/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 lg:px-8 flex items-center justify-between gap-4 transition-colors duration-200">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-slate-100 rounded-lg"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <h1 className="text-base font-semibold text-[#0F172A] dark:text-slate-100 truncate whitespace-nowrap">
              {activeNavLabel}
            </h1>
            <span className="hidden md:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
              /
            </span>
            <span className="hidden md:inline text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
              {todayFormatted}
            </span>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Dark Mode Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            {/* Notifications Button */}
            <button
              type="button"
              onClick={() => handleSelectTab('notifications')}
              aria-label={`Open notifications (${draftNoticeCount} drafts)`}
              className="relative p-2 text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
              {draftNoticeCount > 0 && (
                <span className="sr-only">{draftNoticeCount} draft notifications</span>
              )}
              {draftNoticeCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full bg-[#254EDB] dark:bg-[#3B66F5] text-white text-[10px] font-mono tabular-nums font-semibold">
                  {draftNoticeCount}
                </span>
              )}
            </button>

            {/* Google Sign-In or Signed-In Profile Menu */}
            <div className="pl-2.5 border-l border-slate-200 dark:border-slate-800 relative" ref={profileMenuRef}>
              {user ? (
                <>
                  <button
                    type="button"
                    onClick={() => setProfileMenuOpen((v) => !v)}
                    aria-expanded={profileMenuOpen}
                    aria-label="Open Google account menu"
                    className="flex items-center gap-2.5 cursor-pointer rounded-lg py-1 px-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    {user.photoURL && !avatarFailed ? (
                      <img
                        src={user.photoURL}
                        alt={user.displayName ?? 'Signed-in user'}
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarFailed(true)}
                        className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-[#EFF6FF] dark:bg-blue-950/60 text-[#254EDB] dark:text-blue-400 flex items-center justify-center text-xs font-semibold shrink-0">
                        {getInitials(user.displayName || user.email)}
                      </div>
                    )}
                    <span className="hidden sm:block text-left leading-tight">
                      <span className="block text-xs font-semibold text-[#0F172A] dark:text-slate-100 whitespace-nowrap max-w-[140px] truncate">
                        {user.displayName || user.email?.split('@')[0]}
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap max-w-[140px] truncate">
                        {user.email}
                      </span>
                    </span>
                  </button>

                  {profileMenuOpen && (
                    <div className="absolute right-0 mt-2 w-60 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg py-2 z-50 animate-soft-enter">
                      <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800">
                        <p className="text-xs font-semibold text-[#0F172A] dark:text-slate-100 truncate">
                          {user.displayName || 'Coordinator'}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {user.email}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSelectTab('settings')}
                        className="w-full px-4 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                      >
                        <Settings className="w-3.5 h-3.5" aria-hidden="true" />
                        Settings
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          void signOutUser();
                        }}
                        className="w-full px-4 py-2 text-left text-xs font-medium text-[#B91C1C] dark:text-red-400 hover:bg-[#FEF2F2] dark:hover:bg-red-950/40 flex items-center gap-2 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                        Sign out
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => void signInWithGoogle()}
                  className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-[#0F172A] dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  </svg>
                  <span className="hidden sm:inline">
                    {signingIn ? 'Signing in...' : 'Sign in with Google'}
                  </span>
                  <span className="sm:hidden">{signingIn ? '...' : 'Sign in'}</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 p-4 lg:p-8 max-w-[1280px] w-full mx-auto">
          {loadError && (
            <div
              role="alert"
              className="mb-6 p-4 bg-[#FEF2F2] dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl flex items-center justify-between gap-4 text-sm text-[#B91C1C] dark:text-red-400"
            >
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => void refreshAll()}
                className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-red-200 dark:border-red-800 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/60 cursor-pointer whitespace-nowrap"
              >
                Retry
              </button>
            </div>
          )}

          {activeTab === 'overview' && (
            <OverviewView
              dashboard={dashboard}
              loading={loading}
              onReportDisruption={() => handleSelectTab('rescue')}
              onOpenTimetable={() => handleSelectTab('timetable')}
              onOpenHistory={() => handleSelectTab('history')}
            />
          )}

          {activeTab === 'timetable' && (
            <TimetableView
              currentTimetable={currentTimetable}
              originalTimetable={originalTimetable}
              resources={resources}
              restrictions={restrictions}
              validationChecks={validationChecks}
              version={version}
              loading={loading}
              onUpdateEntry={handleUpdateEntry}
            />
          )}

          {activeTab === 'rescue' && (
            <RescueCenterView
              currentVersion={version}
              aiMode={dashboard?.systemHealth.aiMode ?? 'fallback'}
              onAnalyze={handleAnalyzeDisruption}
              onApply={handleApplyProposal}
              onOpenTimetable={() => handleSelectTab('timetable')}
              onOpenNotifications={() => handleSelectTab('notifications')}
            />
          )}

          {activeTab === 'history' && (
            <HistoryView
              disruptions={disruptions}
              snapshots={snapshots}
              loading={loading}
              onReportDisruption={() => handleSelectTab('rescue')}
              onResetDemo={handleResetDemo}
            />
          )}

          {activeTab === 'notifications' && (
            <NotificationsView
              notifications={notifications}
              loading={loading}
              onDispatchNotification={handleDispatchNotification}
              onReportDisruption={() => handleSelectTab('rescue')}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              aiMode={dashboard?.systemHealth.aiMode ?? 'fallback'}
              modelName={dashboard?.systemHealth.modelName ?? 'gemini-helium'}
              onSaveSettings={handleSaveSettings}
              onResetDemo={handleResetDemo}
            />
          )}
        </main>
      </div>

      {/* Transient feedback toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg shadow-lg border text-sm font-medium animate-soft-enter ${
            toast.kind === 'error'
              ? 'bg-[#FEF2F2] dark:bg-red-950 text-[#B91C1C] dark:text-red-300 border-red-200 dark:border-red-900'
              : 'bg-[#0F172A] dark:bg-slate-100 text-white dark:text-[#0F172A] border-slate-800 dark:border-slate-200'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
