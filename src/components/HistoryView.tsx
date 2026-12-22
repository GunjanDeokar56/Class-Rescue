import { useState } from 'react';
import { ChevronDown, ChevronUp, History, RotateCcw } from 'lucide-react';
import { displayRoomLabel } from '../lib/scheduler';
import type { DisruptionRecord, ScheduleSnapshot } from '../types/domain';
import {
  DisruptionStatusLabel,
  formatDisruptionType,
  formatRelativeClock,
} from './StatusIndicator';

interface HistoryViewProps {
  disruptions: DisruptionRecord[];
  snapshots: ScheduleSnapshot[];
  loading: boolean;
  onReportDisruption: () => void;
  onResetDemo: () => Promise<void>;
}

export function HistoryView({
  disruptions,
  snapshots,
  loading,
  onReportDisruption,
  onResetDemo,
}: HistoryViewProps) {
  const [expandedId, setExpandedId] = useState<string | null>(disruptions[0]?.id ?? null);
  const [selectedSnapshotVersion, setSelectedSnapshotVersion] = useState<number>(
    snapshots[snapshots.length - 1]?.version ?? 1
  );
  const [resetting, setResetting] = useState(false);

  const selectedSnapshot =
    snapshots.find((s) => s.version === selectedSnapshotVersion) ??
    snapshots[snapshots.length - 1];

  async function handleReset() {
    setResetting(true);
    try {
      await onResetDemo();
      setExpandedId(null);
      setSelectedSnapshotVersion(1);
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="space-y-6 animate-soft-enter">
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-[#0F172A] dark:text-slate-100 tracking-tight">
            Disruption History &amp; Versions
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5 tabular-nums">
            {disruptions.length} disruption{disruptions.length === 1 ? '' : 's'} logged ·{' '}
            {snapshots.length} schedule version{snapshots.length === 1 ? '' : 's'} recorded
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleReset()}
          disabled={resetting}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          {resetting ? 'Resetting...' : 'Reset Demo Data'}
        </button>
      </section>

      {loading && disruptions.length === 0 ? (
        <div className="h-48 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl animate-pulse" />
      ) : disruptions.length === 0 ? (
        <section className="bg-white dark:bg-[#111827] border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-12 text-center">
          <History className="w-8 h-8 text-slate-400 dark:text-slate-500 mx-auto mb-3" aria-hidden="true" />
          <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">No disruption history yet</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            Once you analyze and apply a rescue plan in the AI Rescue Center, every change and timetable version will appear here for auditing.
          </p>
          <button
            type="button"
            onClick={onReportDisruption}
            className="mt-5 px-4 py-2 text-sm font-medium text-white bg-[#254EDB] hover:bg-[#1E40AF] dark:bg-[#3B66F5] dark:hover:bg-[#254EDB] rounded-lg cursor-pointer"
          >
            Report First Disruption
          </button>
        </section>
      ) : (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
          {disruptions.map((record) => {
            const isOpen = expandedId === record.id;
            return (
              <div key={record.id}>
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : record.id)}
                  aria-expanded={isOpen}
                  className="w-full px-6 py-4 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors flex flex-col md:flex-row md:items-center md:justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-[#0F172A] dark:text-slate-100">
                        {record.description}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatDisruptionType(record.disruptionType)} · {record.resourceName} ({record.startTime}–{record.endTime}) · {record.affectedCount} affected · {record.resourcesChangedCount} resource{record.resourcesChangedCount === 1 ? '' : 's'} changed · v{record.baseVersion} → v{record.resultVersion} · {formatRelativeClock(record.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <DisruptionStatusLabel status={record.status} />
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-slate-400" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" aria-hidden="true" />
                    )}
                  </div>
                </button>

                {isOpen && (
                  <div className="px-6 pb-5 pt-1 bg-slate-50/50 dark:bg-slate-900/40 border-t border-slate-100 dark:border-slate-800">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                      <div>
                        <span className="block text-slate-500 dark:text-slate-500">Reason</span>
                        <span className="font-medium text-[#0F172A] dark:text-slate-100">{record.reason}</span>
                      </div>
                      <div>
                        <span className="block text-slate-500 dark:text-slate-500">Parser Engine</span>
                        <span className="font-medium text-[#0F172A] dark:text-slate-100 capitalize">
                          {record.parserMode}
                        </span>
                      </div>
                      <div>
                        <span className="block text-slate-500 dark:text-slate-500">Resolution Outcome</span>
                        <span className="font-medium text-[#0F172A] dark:text-slate-100 tabular-nums">
                          {record.resolvedCount} rescued / {record.unresolvedCount} unresolved
                        </span>
                      </div>
                    </div>

                    {record.changes.length > 0 && (
                      <div className="mt-2 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden bg-white dark:bg-[#111827]">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 font-medium">
                              <th className="py-2.5 px-4">Class &amp; Subject</th>
                              <th className="py-2.5 px-4">Slot</th>
                              <th className="py-2.5 px-4">Change Summary</th>
                              <th className="py-2.5 px-4">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {record.changes.map((chg) => (
                              <tr key={chg.entryId}>
                                <td className="py-2.5 px-4 font-medium text-[#0F172A] dark:text-slate-100">
                                  {chg.className} {chg.subject}
                                </td>
                                <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                                  {chg.slotLabel}
                                </td>
                                <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                                  {chg.status === 'resolved'
                                    ? `${chg.fromFaculty} (${displayRoomLabel(chg.fromRoom)}) → ${chg.toFaculty} (${displayRoomLabel(chg.toRoom)})`
                                    : chg.note}
                                </td>
                                <td
                                  className={`py-2.5 px-4 font-medium ${
                                    chg.status === 'resolved'
                                      ? 'text-[#15803D] dark:text-emerald-400'
                                      : 'text-[#B91C1C] dark:text-red-400'
                                  }`}
                                >
                                  {chg.status === 'resolved' ? 'Rescued' : 'Unresolved'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* Schedule Version Snapshot Inspector */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
              Schedule Version Snapshots
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Inspect exact timetable states before and after every sequential disruption.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Snapshot versions">
            {snapshots.map((snap) => (
              <button
                key={snap.version}
                type="button"
                onClick={() => setSelectedSnapshotVersion(snap.version)}
                className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-colors cursor-pointer ${
                  selectedSnapshot?.version === snap.version
                    ? 'bg-[#254EDB] dark:bg-[#3B66F5] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                v{snap.version}
              </button>
            ))}
          </div>
        </div>

        {selectedSnapshot && (
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span className="font-medium text-[#0F172A] dark:text-slate-100">{selectedSnapshot.label}</span>
              <span className="font-mono tabular-nums">
                {formatRelativeClock(selectedSnapshot.timestamp)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4">Time</th>
                    <th className="py-2.5 px-4">Class</th>
                    <th className="py-2.5 px-4">Subject</th>
                    <th className="py-2.5 px-4">Faculty</th>
                    <th className="py-2.5 px-4">Room</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                  {selectedSnapshot.entries.map((e) => (
                    <tr key={e.id}>
                      <td className="py-2.5 px-4 font-mono tabular-nums">{e.slotLabel}</td>
                      <td className="py-2.5 px-4 font-medium text-[#0F172A] dark:text-slate-100">{e.className}</td>
                      <td className="py-2.5 px-4">{e.subject}</td>
                      <td className="py-2.5 px-4">{e.faculty}</td>
                      <td className="py-2.5 px-4 font-mono">{displayRoomLabel(e.room)}</td>
                      <td className="py-2.5 px-4 capitalize text-slate-600 dark:text-slate-400">{e.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
