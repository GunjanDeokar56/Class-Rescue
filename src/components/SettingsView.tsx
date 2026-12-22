import { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Download,
  LogOut,
  Moon,
  RotateCcw,
  Save,
  Sun,
} from 'lucide-react';
import { api } from '../services/api';
import type { AppSettings, NotificationChannel } from '../types/domain';
import { useAuth } from './AuthContext';

const ALL_CHANNELS: NotificationChannel[] = ['Portal', 'Email', 'SMS', 'WhatsApp'];

interface SettingsViewProps {
  settings: AppSettings | null;
  aiMode: 'gemini' | 'fallback';
  modelName: string;
  onSaveSettings: (updates: Partial<AppSettings>) => Promise<void>;
  onResetDemo: () => Promise<void>;
}

export function SettingsView({
  settings,
  aiMode,
  modelName,
  onSaveSettings,
  onResetDemo,
}: SettingsViewProps) {
  const { user, signingIn, authError, theme, setTheme, signInWithGoogle, signOutUser } = useAuth();
  const [form, setForm] = useState<AppSettings | null>(settings);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  if (!form) {
    return <div className="h-64 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl animate-pulse" />;
  }

  function toggleChannel(channel: NotificationChannel) {
    if (!form) return;
    const exists = form.defaultChannels.includes(channel);
    const next = exists
      ? form.defaultChannels.filter((c) => c !== channel)
      : [...form.defaultChannels, channel];
    setForm({ ...form, defaultChannels: next.length ? next : ['Portal'] });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveSettings(form);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2400);
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    setResetting(true);
    try {
      await onResetDemo();
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="space-y-6 animate-soft-enter max-w-4xl">
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <h2 className="text-xl font-semibold text-[#0F172A] dark:text-slate-100 tracking-tight">
          System Settings &amp; Integrations
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          Manage your Google account, appearance theme, department metadata, automated alerts, and university calendar synchronization.
        </p>
      </section>

      {/* Google Account */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
              Google Account
            </h3>
            {user ? (
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Signed in as <span className="font-medium text-[#0F172A] dark:text-slate-100">{user.displayName || user.email}</span> · {user.email}
              </p>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sign in with your Google account to sync your theme preference across devices.
              </p>
            )}
          </div>

          {user ? (
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Sign out
            </button>
          ) : (
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void signInWithGoogle()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#0F172A] dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              {signingIn ? 'Signing in...' : 'Sign in with Google'}
            </button>
          )}
        </div>
        {authError && (
          <p role="alert" className="text-xs text-[#B91C1C] dark:text-red-400">
            {authError}
          </p>
        )}
      </section>

      {/* Appearance Theme */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
            Appearance
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Switch between crisp light theme and low-glare dark mode.
          </p>
        </div>
        <div
          className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start sm:self-auto"
          role="group"
          aria-label="Theme selection"
        >
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              theme === 'light'
                ? 'bg-white dark:bg-[#111827] text-[#0F172A] dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100'
            }`}
          >
            <Sun className="w-3.5 h-3.5" aria-hidden="true" />
            Light
          </button>
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              theme === 'dark'
                ? 'bg-white dark:bg-[#111827] text-[#0F172A] dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100'
            }`}
          >
            <Moon className="w-3.5 h-3.5" aria-hidden="true" />
            Dark
          </button>
        </div>
      </section>

      {/* AI Service Status */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100 mb-3">
          Natural-Language Parser Status
        </h3>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm">
          <div>
            <p className="font-medium text-[#0F172A] dark:text-slate-100">
              {aiMode === 'gemini'
                ? `Connected to ${modelName} (Server-side)`
                : 'Deterministic Fallback Parser Active'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Natural-language understanding is modular and paired with a deterministic constraint validator that never lets AI directly modify schedule records.
            </p>
          </div>
          <span
            className={`text-xs font-semibold whitespace-nowrap ${
              aiMode === 'gemini'
                ? 'text-[#15803D] dark:text-emerald-400'
                : 'text-[#B45309] dark:text-amber-400'
            }`}
          >
            {aiMode === 'gemini' ? 'AI Connected' : 'Fallback Mode'}
          </span>
        </div>
      </section>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Institution profile */}
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">Department Profile</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-inst" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Institution Name
              </label>
              <input
                id="set-inst"
                type="text"
                value={form.institutionName}
                onChange={(e) => setForm({ ...form, institutionName: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#0F172A] dark:text-slate-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#254EDB]/20 focus:border-[#254EDB]"
              />
            </div>
            <div>
              <label htmlFor="set-dept" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Department
              </label>
              <input
                id="set-dept"
                type="text"
                value={form.departmentName}
                onChange={(e) => setForm({ ...form, departmentName: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#0F172A] dark:text-slate-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#254EDB]/20 focus:border-[#254EDB]"
              />
            </div>
            <div>
              <label htmlFor="set-coord" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Coordinator Name
              </label>
              <input
                id="set-coord"
                type="text"
                value={form.coordinatorName}
                onChange={(e) => setForm({ ...form, coordinatorName: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#0F172A] dark:text-slate-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#254EDB]/20 focus:border-[#254EDB]"
              />
            </div>
            <div>
              <label htmlFor="set-term" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Academic Term
              </label>
              <input
                id="set-term"
                type="text"
                value={form.academicTerm}
                onChange={(e) => setForm({ ...form, academicTerm: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#0F172A] dark:text-slate-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#254EDB]/20 focus:border-[#254EDB]"
              />
            </div>
          </div>
        </section>

        {/* Automated notifications */}
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
            Automated Notification Preferences
          </h3>
          <div className="space-y-3 text-sm">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.autoGenerateStudentNotices}
                onChange={(e) =>
                  setForm({ ...form, autoGenerateStudentNotices: e.target.checked })
                }
                className="mt-1 rounded border-slate-300 dark:border-slate-600 text-[#254EDB] focus:ring-[#254EDB]"
              />
              <span>
                <span className="font-medium text-[#0F172A] dark:text-slate-100 block">
                  Auto-draft student notices
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Generate one concise notice per rescued class mentioning subject, slot, room, and new faculty.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.autoGenerateFacultyNotices}
                onChange={(e) =>
                  setForm({ ...form, autoGenerateFacultyNotices: e.target.checked })
                }
                className="mt-1 rounded border-slate-300 dark:border-slate-600 text-[#254EDB] focus:ring-[#254EDB]"
              />
              <span>
                <span className="font-medium text-[#0F172A] dark:text-slate-100 block">
                  Auto-draft lecturer substitution alerts
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Notify replacement faculty or relocated lecturers immediately after coordinator approval.
                </span>
              </span>
            </label>
          </div>

          <div className="pt-2">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Default preview delivery channels
            </p>
            <div className="flex flex-wrap gap-2">
              {ALL_CHANNELS.map((ch) => {
                const active = form.defaultChannels.includes(ch);
                return (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => toggleChannel(ch)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#EFF6FF] dark:bg-blue-950/40 border-[#254EDB] dark:border-blue-500 text-[#254EDB] dark:text-blue-400'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    {ch}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* University Calendar Integration */}
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-2.5">
              <Calendar className="w-5 h-5 text-[#254EDB] dark:text-blue-400 mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
                  University Calendar Integration
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Export RFC 5545 `.ics` schedules directly or configure live ERP / calendar subscription feeds.
                </p>
              </div>
            </div>
            <a
              href={api.getCalendarDownloadUrl()}
              download="classrescue-timetable.ics"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#254EDB] dark:text-blue-400 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Download .ics
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-cal-prov" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Target Calendar System
              </label>
              <select
                id="set-cal-prov"
                value={form.calendarProvider}
                onChange={(e) =>
                  setForm({
                    ...form,
                    calendarProvider: e.target.value as AppSettings['calendarProvider'],
                  })
                }
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#0F172A] dark:text-slate-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#254EDB]/20 focus:border-[#254EDB]"
              >
                <option value="Google Calendar">Google Calendar</option>
                <option value="Outlook 365">Outlook 365</option>
                <option value="Campus ERP (iCal)">Campus ERP (iCal)</option>
              </select>
            </div>
            <div>
              <label htmlFor="set-cal-url" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Subscription Feed Endpoint
              </label>
              <input
                id="set-cal-url"
                type="text"
                readOnly
                value="/api/calendar.ics"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-600 dark:text-slate-400"
              />
            </div>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => void handleReset()}
            disabled={resetting}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#B91C1C] dark:text-red-400 bg-white dark:bg-slate-800 border border-red-200 dark:border-red-900 rounded-lg hover:bg-[#FEF2F2] dark:hover:bg-red-950/40 cursor-pointer disabled:opacity-60"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            {resetting ? 'Resetting...' : 'Reset Demo Schedule'}
          </button>

          <div className="flex items-center gap-3">
            {savedNotice && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D] dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                Settings saved
              </span>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#254EDB] hover:bg-[#1E40AF] dark:bg-[#3B66F5] dark:hover:bg-[#254EDB] rounded-lg cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
