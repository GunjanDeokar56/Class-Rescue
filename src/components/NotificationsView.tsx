import { useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  Send,
} from 'lucide-react';
import { api } from '../services/api';
import type { NotificationAudience, NotificationItem } from '../types/domain';
import { formatRelativeClock } from './StatusIndicator';

interface NotificationsViewProps {
  notifications: NotificationItem[];
  loading: boolean;
  onDispatchNotification: (id: string) => Promise<void>;
  onReportDisruption: () => void;
}

export function NotificationsView({
  notifications,
  loading,
  onDispatchNotification,
  onReportDisruption,
}: NotificationsViewProps) {
  const [audienceFilter, setAudienceFilter] = useState<'all' | NotificationAudience>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [dispatchingId, setDispatchingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (audienceFilter === 'all') return notifications;
    return notifications.filter((n) => n.audience === audienceFilter);
  }, [notifications, audienceFilter]);

  async function handleCopy(item: NotificationItem) {
    try {
      await navigator.clipboard.writeText(item.message);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  }

  async function handleQueue(item: NotificationItem) {
    setDispatchingId(item.id);
    try {
      await onDispatchNotification(item.id);
    } finally {
      setDispatchingId(null);
    }
  }

  return (
    <div className="space-y-6 animate-soft-enter">
      {/* Header + filter tabs */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-[#0F172A] dark:text-slate-100 tracking-tight">
            Student &amp; Faculty Notifications
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Automated, concise notices generated per affected class. Review and copy or queue for delivery through configured campus channels.
          </p>
        </div>

        <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start lg:self-auto" role="group" aria-label="Filter notifications by audience">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'students', label: 'Students' },
              { id: 'faculty', label: 'Faculty' },
              { id: 'coordinator', label: 'Escalations' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setAudienceFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                audienceFilter === tab.id
                  ? 'bg-white dark:bg-[#111827] text-[#0F172A] dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* University calendar export bar */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <Calendar className="w-5 h-5 text-[#254EDB] dark:text-blue-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
              University Calendar Feed (.ics)
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Download the updated timetable in standard iCalendar format for Google Calendar, Outlook 365, or campus ERP import.
            </p>
          </div>
        </div>
        <a
          href={api.getCalendarDownloadUrl()}
          download="classrescue-timetable.ics"
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#0F172A] dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5 text-[#254EDB] dark:text-blue-400" aria-hidden="true" />
          Download .ics Schedule
        </a>
      </section>

      {/* Notification list */}
      {loading && notifications.length === 0 ? (
        <div className="h-48 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl animate-pulse" />
      ) : filtered.length === 0 ? (
        <section className="bg-white dark:bg-[#111827] border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-12 text-center">
          <Bell className="w-8 h-8 text-slate-400 dark:text-slate-500 mx-auto mb-3" aria-hidden="true" />
          <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
            {notifications.length === 0
              ? 'No notices generated yet'
              : 'No notices in this category'}
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            Notices are automatically drafted whenever a rescue plan or escalation is applied.
          </p>
          {notifications.length === 0 && (
            <button
              type="button"
              onClick={onReportDisruption}
              className="mt-5 px-4 py-2 text-sm font-medium text-white bg-[#254EDB] hover:bg-[#1E40AF] dark:bg-[#3B66F5] dark:hover:bg-[#254EDB] rounded-lg cursor-pointer"
            >
              Open AI Rescue Center
            </button>
          )}
        </section>
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 capitalize">
                      {item.audience} · {item.recipientLabel} · {item.slotLabel}
                    </p>
                    <h3 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100 mt-0.5">
                      {item.className} {item.subject}
                    </h3>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                    {formatRelativeClock(item.createdAt)}
                  </span>
                </div>

                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700 text-sm text-[#0F172A] dark:text-slate-200 leading-relaxed">
                  {item.message}
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Preview channels: {item.channels.join(' · ')}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => void handleCopy(item)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                >
                  {copiedId === item.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-emerald-400" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                      Copy Notice
                    </>
                  )}
                </button>

                {item.status === 'queued' ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D] dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Queued (Preview Only)
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={dispatchingId === item.id}
                    onClick={() => void handleQueue(item)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#254EDB] hover:bg-[#1E40AF] dark:bg-[#3B66F5] dark:hover:bg-[#254EDB] rounded-lg cursor-pointer disabled:opacity-60"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    {dispatchingId === item.id ? 'Queuing...' : 'Queue Preview Dispatch'}
                  </button>
                )}
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
