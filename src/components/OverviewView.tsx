import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { displayRoomLabel } from '../lib/scheduler';
import type { DashboardResponse } from '../types/domain';
import { useAuth } from './AuthContext';
import {
  DisruptionStatusLabel,
  EntryStatusLabel,
  formatDisruptionType,
  formatRelativeClock,
} from './StatusIndicator';

interface OverviewViewProps {
  dashboard: DashboardResponse | null;
  loading: boolean;
  onReportDisruption: () => void;
  onOpenTimetable: () => void;
  onOpenHistory: () => void;
}

export function OverviewView({
  dashboard,
  loading,
  onReportDisruption,
  onOpenTimetable,
  onOpenHistory,
}: OverviewViewProps) {
  const { theme } = useAuth();
  const isDark = theme === 'dark';

  if (loading && !dashboard) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-20 bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800" />
          ))}
        </div>
        <div className="h-72 bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800" />
      </div>
    );
  }

  if (!dashboard) return null;

  const { stats, timetablePreview, recentDisruptions, recentActivity, slotUtilization, systemHealth } =
    dashboard;

  const statCards = [
    {
      label: 'Total Classes Today',
      value: stats.totalClassesToday,
      detail: `Schedule v${dashboard.version} · 10:00–13:00`,
      tone: 'text-[#0F172A] dark:text-slate-100',
      icon: CalendarDays,
      iconColor: 'text-[#254EDB] dark:text-blue-400',
    },
    {
      label: 'Active Disruptions',
      value: stats.activeDisruptions,
      detail: stats.activeDisruptions === 0 ? 'All sessions on original plan' : 'Logged this session',
      tone: stats.activeDisruptions > 0 ? 'text-[#B45309] dark:text-amber-400' : 'text-[#0F172A] dark:text-slate-100',
      icon: AlertCircle,
      iconColor: stats.activeDisruptions > 0 ? 'text-[#B45309] dark:text-amber-400' : 'text-slate-400 dark:text-slate-500',
    },
    {
      label: 'Classes Rescued',
      value: stats.classesRescued,
      detail: stats.classesRescued > 0 ? 'Constraint-verified replacements' : 'No rescues applied yet',
      tone: stats.classesRescued > 0 ? 'text-[#15803D] dark:text-emerald-400' : 'text-[#0F172A] dark:text-slate-100',
      icon: CheckCircle2,
      iconColor: stats.classesRescued > 0 ? 'text-[#15803D] dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500',
    },
    {
      label: 'Pending Resolutions',
      value: stats.pendingResolutions,
      detail: stats.pendingResolutions > 0 ? 'Requires manual intervention' : 'Zero unresolved conflicts',
      tone: stats.pendingResolutions > 0 ? 'text-[#B91C1C] dark:text-red-400' : 'text-[#0F172A] dark:text-slate-100',
      icon: ShieldAlert,
      iconColor: stats.pendingResolutions > 0 ? 'text-[#B91C1C] dark:text-red-400' : 'text-slate-400 dark:text-slate-500',
    },
  ];

  return (
    <div className="space-y-5 animate-soft-enter">
      {/* Header action strip */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl px-6 py-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-[#0F172A] dark:text-slate-100 tracking-tight">
            Department Operations Overview
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            When schedules break, we bring them back. Monitor today&apos;s lectures, validate substitutions, and keep students informed.
          </p>
        </div>
        <button
          type="button"
          onClick={onReportDisruption}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#254EDB] hover:bg-[#1E40AF] dark:bg-[#3B66F5] dark:hover:bg-[#254EDB] text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#254EDB] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#111827]"
        >
          <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
          Report New Disruption
        </button>
      </section>

      {/* KPI Strip */}
      <section
        aria-label="Daily timetable metrics"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-600 dark:text-slate-400">{card.label}</span>
                <Icon className={`w-4 h-4 shrink-0 ${card.iconColor}`} aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <div className={`text-3xl font-semibold font-mono tabular-nums tracking-tight ${card.tone}`}>
                  {card.value}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{card.detail}</p>
              </div>
            </div>
          );
        })}
      </section>

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-stretch">
        {/* Timetable preview */}
        <section className="xl:col-span-2 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">Today&apos;s Timetable</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Active schedule v{dashboard.version} · Updated {formatRelativeClock(dashboard.lastUpdated)}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenTimetable}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#254EDB] dark:text-blue-400 hover:text-[#1E40AF] dark:hover:text-blue-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Full Schedule
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-xs font-medium text-slate-600 dark:text-slate-400">
                  <th className="py-3 px-6 whitespace-nowrap">Time</th>
                  <th className="py-3 px-4 whitespace-nowrap">Class</th>
                  <th className="py-3 px-4 whitespace-nowrap">Subject</th>
                  <th className="py-3 px-4 whitespace-nowrap">Faculty</th>
                  <th className="py-3 px-4 whitespace-nowrap">Room</th>
                  <th className="py-3 px-6 whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {timetablePreview.map((entry) => {
                  const rowBg =
                    entry.status === 'rescued'
                      ? 'bg-[#F0FDF4]/60 dark:bg-emerald-950/30'
                      : entry.status === 'unresolved'
                        ? 'bg-[#FEF2F2]/60 dark:bg-red-950/30'
                        : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40';
                  return (
                    <tr key={entry.id} className={`transition-colors ${rowBg}`}>
                      <td className="py-3.5 px-6 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {entry.slotLabel}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-[#0F172A] dark:text-slate-100 whitespace-nowrap">
                        {entry.className}
                      </td>
                      <td className="py-3.5 px-4 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {entry.subject}
                        {entry.isLab && !entry.subject.toLowerCase().includes('lab') && (
                          <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">Lab</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        <span>{entry.faculty}</span>
                        {entry.originalFaculty && entry.originalFaculty !== entry.faculty && (
                          <span className="block text-xs text-[#15803D] dark:text-emerald-400">
                            was {entry.originalFaculty}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        <span>{displayRoomLabel(entry.room)}</span>
                        {entry.originalRoom && entry.originalRoom !== entry.room && (
                          <span className="block text-xs text-[#15803D] dark:text-emerald-400 font-sans">
                            was {displayRoomLabel(entry.originalRoom)}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-6 whitespace-nowrap">
                        <EntryStatusLabel status={entry.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* System Health & Activity */}
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col gap-5">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">System Health</h3>
            <div className="mt-3 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-400 whitespace-nowrap">Scheduler</span>
                <span
                  className={`font-medium whitespace-nowrap ${
                    systemHealth.status === 'operational'
                      ? 'text-[#15803D] dark:text-emerald-400'
                      : 'text-[#B45309] dark:text-amber-400'
                  }`}
                >
                  {systemHealth.status === 'operational' ? 'Operational' : 'Review needed'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-400 whitespace-nowrap">Parser Mode</span>
                <span className="font-medium text-[#0F172A] dark:text-slate-100 text-right whitespace-nowrap">
                  {systemHealth.aiMode === 'gemini' ? 'AI Connected' : 'Fallback Active'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-600 dark:text-slate-400 whitespace-nowrap">Validation</span>
                <span className="font-medium text-[#0F172A] dark:text-slate-100 whitespace-nowrap">5 rule checks</span>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex-1 flex flex-col">
            <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100 mb-3">Recent Activity</h3>
            <ul className="space-y-3 text-sm flex-1">
              {recentActivity.slice(0, 4).map((item) => (
                <li key={item.id} className="pb-3 border-b border-slate-100 dark:border-slate-800 last:border-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-medium text-[#0F172A] dark:text-slate-100">{item.title}</span>
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {formatRelativeClock(item.timestamp)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">{item.detail}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      {/* Bottom 2-column grid: Recharts Slot Coverage + Recent Disruptions */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col">
          <div className="mb-4">
            <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">Slot Load vs. Available Capacity</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Scheduled, rescued, and available backup faculty per time slot
            </p>
          </div>
          <div className="h-56 w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={slotUtilization} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1E293B' : '#E2E8F0'} vertical={false} />
                <XAxis
                  dataKey="slot"
                  tick={{ fill: isDark ? '#94A3B8' : '#475569', fontSize: 12 }}
                  axisLine={{ stroke: isDark ? '#334155' : '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: isDark ? '#94A3B8' : '#475569', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                    border: `1px solid ${isDark ? '#334155' : '#E2E8F0'}`,
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: isDark ? '#F1F5F9' : '#0F172A',
                  }}
                />
                <Bar dataKey="scheduled" name="Scheduled" fill={isDark ? '#3B66F5' : '#254EDB'} radius={[4, 4, 0, 0]} />
                <Bar dataKey="rescued" name="Rescued" fill={isDark ? '#22C55E' : '#16A34A'} radius={[4, 4, 0, 0]} />
                <Bar dataKey="unresolved" name="Unresolved" fill={isDark ? '#EF4444' : '#DC2626'} radius={[4, 4, 0, 0]} />
                <Bar dataKey="availableFaculty" name="Free Faculty Pool" fill={isDark ? '#475569' : '#CBD5E1'} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">Recent Disruptions</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Latest reported incidents and resolution statuses
              </p>
            </div>
            {recentDisruptions.length > 0 && (
              <button
                type="button"
                onClick={onOpenHistory}
                className="text-sm font-medium text-[#254EDB] dark:text-blue-400 hover:text-[#1E40AF] dark:hover:text-blue-300 whitespace-nowrap shrink-0 cursor-pointer"
              >
                View History
              </button>
            )}
          </div>

          {recentDisruptions.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50/50 dark:bg-slate-900/40">
              <CheckCircle2 className="w-7 h-7 text-slate-400 dark:text-slate-500 mb-2" aria-hidden="true" />
              <p className="text-sm font-medium text-[#0F172A] dark:text-slate-100">No disruptions reported today</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
                Use the AI Rescue Center to report faculty leave, lab outages, or room maintenance in plain English.
              </p>
              <button
                type="button"
                onClick={onReportDisruption}
                className="mt-4 px-4 py-2 text-xs font-medium text-[#254EDB] dark:text-blue-400 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                Open AI Rescue Center
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 flex-1">
              {recentDisruptions.map((dis) => (
                <li key={dis.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0F172A] dark:text-slate-100 truncate">
                      {dis.description}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {formatDisruptionType(dis.disruptionType)} · {dis.startTime}–{dis.endTime} · v{dis.baseVersion} → v{dis.resultVersion}
                    </p>
                  </div>
                  <DisruptionStatusLabel status={dis.status} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
