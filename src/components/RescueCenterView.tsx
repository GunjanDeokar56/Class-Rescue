import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCopy,
  HelpCircle,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { displayRoomLabel } from '../lib/scheduler';
import type {
  NotificationItem,
  ParsedDisruption,
  RescueProposal,
} from '../types/domain';
import { formatDisruptionType } from './StatusIndicator';

const EXAMPLE_PROMPTS = [
  'Patil sir is on leave after 11.',
  'Lab 2 PCs are down today.',
  'Room 302 is unavailable from 12 to 1.',
  'Kulkarni sir is unavailable from 12 onwards.',
];

interface RescueCenterViewProps {
  currentVersion: number;
  aiMode: 'gemini' | 'fallback';
  onAnalyze: (message: string) => Promise<{
    parsed: ParsedDisruption;
    proposal: RescueProposal | null;
  }>;
  onApply: (
    proposal: RescueProposal,
    overrides?: Record<string, { faculty: string; room: string }>
  ) => Promise<{
    createdNotifications: NotificationItem[];
    stateVersion: number;
  }>;
  onOpenTimetable: () => void;
  onOpenNotifications: () => void;
}

export function RescueCenterView({
  currentVersion,
  aiMode,
  onAnalyze,
  onApply,
  onOpenTimetable,
  onOpenNotifications,
}: RescueCenterViewProps) {
  const [inputMessage, setInputMessage] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedDisruption | null>(null);
  const [proposal, setProposal] = useState<RescueProposal | null>(null);
  const [overrides, setOverrides] = useState<Record<string, { faculty: string; room: string }>>({});
  const [appliedNotifications, setAppliedNotifications] = useState<NotificationItem[] | null>(null);
  const [appliedVersion, setAppliedVersion] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function handleRunAnalysis(messageOverride?: string) {
    const query = (messageOverride ?? inputMessage).trim();
    if (!query) {
      setError('Please describe the disruption before running analysis.');
      return;
    }
    if (messageOverride) setInputMessage(messageOverride);
    setError(null);
    setAppliedNotifications(null);
    setAppliedVersion(null);
    setOverrides({});
    setAnalyzing(true);
    try {
      const result = await onAnalyze(query);
      setParsed(result.parsed);
      setProposal(result.proposal);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze disruption.');
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleApplyPlan() {
    if (!proposal) return;
    setApplying(true);
    setError(null);
    try {
      const result = await onApply(proposal, overrides);
      setAppliedNotifications(result.createdNotifications);
      setAppliedVersion(result.stateVersion);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply rescue plan.');
    } finally {
      setApplying(false);
    }
  }

  function handleResetComposer() {
    setInputMessage('');
    setParsed(null);
    setProposal(null);
    setOverrides({});
    setAppliedNotifications(null);
    setAppliedVersion(null);
    setError(null);
  }

  async function handleCopyNotice(item: NotificationItem) {
    try {
      await navigator.clipboard.writeText(item.message);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  }

  return (
    <div className="space-y-6 animate-soft-enter">
      {/* Main prompt surface */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 md:p-8">
        <div className="max-w-3xl">
          <p className="text-xs font-medium text-[#254EDB] dark:text-blue-400 mb-2">
            Active schedule v{currentVersion} · {aiMode === 'gemini' ? 'AI Parser Connected' : 'Deterministic Parser Ready'}
          </p>
          <h2 className="text-2xl md:text-3xl font-semibold text-[#0F172A] dark:text-slate-100 tracking-tight">
            What went wrong today?
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">
            Describe the disruption in everyday language. ClassRescue extracts the issue, validates every scheduling constraint deterministically, and prepares a safe rescue plan before modifying the schedule.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleRunAnalysis();
          }}
          className="mt-6 space-y-4"
        >
          <div>
            <label htmlFor="disruption-input" className="sr-only">
              Describe timetable disruption
            </label>
            <textarea
              id="disruption-input"
              rows={3}
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              placeholder='Example: "Patil sir is on leave after 11." or "Lab 2 PCs are down today."'
              className="w-full px-4 py-3.5 text-base bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-[#0F172A] dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-[#254EDB]/20 focus:border-[#254EDB] resize-y transition-colors"
            />
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500 dark:text-slate-400 mr-0.5">Try scenario:</span>
              {EXAMPLE_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void handleRunAnalysis(prompt)}
                  disabled={analyzing}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              {(parsed || inputMessage) && (
                <button
                  type="button"
                  onClick={handleResetComposer}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  Clear
                </button>
              )}
              <button
                type="submit"
                disabled={analyzing}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#254EDB] hover:bg-[#1E40AF] dark:bg-[#3B66F5] dark:hover:bg-[#254EDB] text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#254EDB] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#111827]"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    Analyzing...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    Analyze Disruption
                  </>
                )}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 text-sm text-[#B91C1C] dark:text-red-400 bg-[#FEF2F2] dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg"
            >
              <XCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </form>
      </section>

      {/* Processing Skeleton */}
      {analyzing && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-8 flex flex-col items-center justify-center text-center gap-3 animate-soft-enter">
          <Loader2 className="w-7 h-7 text-[#254EDB] dark:text-blue-400 animate-spin" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
              Extracting disruption &amp; checking scheduling constraints
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Evaluating teacher, class, room, lab, and availability windows against schedule v{currentVersion}.
            </p>
          </div>
        </section>
      )}

      {/* Clarification Required State */}
      {!analyzing && parsed && parsed.requires_clarification && (
        <section className="bg-[#FFFBEB] dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl p-6 animate-soft-enter">
          <div className="flex items-start gap-3">
            <HelpCircle className="w-5 h-5 text-[#B45309] dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-2">
              <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
                Clarification Needed Before Rescheduling
              </h3>
              <p className="text-sm text-amber-950 dark:text-amber-200">
                {parsed.clarification_question ||
                  'Please specify which faculty member, classroom, or lab is unavailable and during which hours.'}
              </p>
              <p className="text-xs text-amber-800 dark:text-amber-300/80">
                ClassRescue never guesses missing resources or time windows. Refine your message above and click Analyze Disruption again.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Extracted Disruption + Proposal */}
      {!analyzing && parsed && !parsed.requires_clarification && proposal && (
        <div className="space-y-6 animate-soft-enter">
          {/* Structured understanding */}
          <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
                  1. Disruption Detected
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Parsed via {parsed.parser_mode === 'gemini' ? `Gemini (${parsed.model_used})` : 'Deterministic fallback parser'} · Confidence {Math.round(parsed.confidence * 100)}%
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                Evaluated against v{proposal.baseVersion}
              </span>
            </div>

            {parsed.warnings && parsed.warnings.length > 0 && (
              <p className="mt-3 text-xs text-[#B45309] dark:text-amber-300 bg-[#FFFBEB] dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg px-3 py-2">
                {parsed.warnings.join(' ')}
              </p>
            )}

            <dl className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-4 text-sm">
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Disruption Type</dt>
                <dd className="font-medium text-[#0F172A] dark:text-slate-100 mt-0.5">
                  {parsed.disruption_type ? formatDisruptionType(parsed.disruption_type) : 'Unknown'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Affected Resource</dt>
                <dd className="font-medium text-[#0F172A] dark:text-slate-100 mt-0.5">
                  {parsed.resource_name}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Time Window</dt>
                <dd className="font-mono tabular-nums font-medium text-[#0F172A] dark:text-slate-100 mt-0.5">
                  {parsed.start_time}–{parsed.end_time}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Reason</dt>
                <dd className="font-medium text-[#0F172A] dark:text-slate-100 mt-0.5">{parsed.reason}</dd>
              </div>
            </dl>

            {/* Sequential disruption continuity */}
            {proposal.preservedEarlierChanges.length > 0 && (
              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs font-medium text-[#15803D] dark:text-emerald-400 mb-1.5">
                  Sequential Rescue Continuity — Earlier Valid Changes Preserved
                </p>
                <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                  {proposal.preservedEarlierChanges.map((item) => (
                    <li key={item.entryId}>
                      <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                        {item.className} {item.subject} ({item.slotLabel})
                      </span>
                      : {item.summary}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Solution summary banner */}
          <section
            className={`rounded-xl border p-6 ${
              proposal.affectedClasses.length === 0
                ? 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800'
                : proposal.unresolvedCount === 0
                  ? 'bg-[#F0FDF4] dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900'
                  : 'bg-[#FEF2F2] dark:bg-red-950/30 border-red-200 dark:border-red-900'
            }`}
          >
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="flex items-start gap-3">
                {proposal.affectedClasses.length === 0 ? (
                  <CheckCircle2 className="w-5 h-5 text-slate-600 dark:text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                ) : proposal.unresolvedCount === 0 ? (
                  <ShieldCheck className="w-5 h-5 text-[#15803D] dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-[#B91C1C] dark:text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div>
                  <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
                    {proposal.affectedClasses.length === 0
                      ? 'No Active Classes Impacted'
                      : proposal.unresolvedCount === 0
                        ? 'Valid Rescue Plan Ready for Approval'
                        : 'No Valid Replacement Found'}
                  </h3>
                  <p className="text-sm text-slate-700 dark:text-slate-300 mt-1">{proposal.summary}</p>
                </div>
              </div>

              {!appliedVersion && (
                <button
                  type="button"
                  onClick={() => void handleApplyPlan()}
                  disabled={applying}
                  className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
                    proposal.unresolvedCount === 0
                      ? 'bg-[#254EDB] hover:bg-[#1E40AF] dark:bg-[#3B66F5] dark:hover:bg-[#254EDB] text-white'
                      : 'bg-[#B91C1C] hover:bg-[#991B1B] text-white'
                  }`}
                >
                  {applying ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      Applying...
                    </>
                  ) : proposal.affectedClasses.length === 0 ? (
                    'Record Restriction'
                  ) : proposal.unresolvedCount === 0 ? (
                    'Apply Rescue Plan'
                  ) : (
                    'Log Unresolved Disruption'
                  )}
                </button>
              )}
            </div>
          </section>

          {/* Affected classes + constraint verification */}
          {proposal.affectedClasses.length > 0 && (
            <section className="space-y-4">
              {proposal.affectedClasses.map((res) => {
                const chosen = overrides[res.entryId];
                const activeFaculty = chosen?.faculty ?? res.proposedFaculty;
                const activeRoom = chosen?.room ?? res.proposedRoom;

                return (
                  <article
                    key={res.entryId}
                    className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
                  >
                    <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-slate-50/50 dark:bg-slate-900/50">
                      <div>
                        <h4 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
                          2. Affected Class: {res.originalEntry.className} {res.originalEntry.subject}
                        </h4>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 tabular-nums">
                          {res.originalEntry.slotLabel} · Originally {res.originalEntry.faculty} in{' '}
                          {displayRoomLabel(res.originalEntry.room)} ·{' '}
                          {res.originalEntry.isLab ? 'Laboratory Session' : 'Lecture Session'}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold whitespace-nowrap ${
                          res.status === 'resolved'
                            ? 'text-[#15803D] dark:text-emerald-400'
                            : 'text-[#B91C1C] dark:text-red-400'
                        }`}
                      >
                        {res.status === 'resolved' ? 'Verified Rescue Available' : 'Cannot Be Rescued'}
                      </span>
                    </div>

                    <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {/* Proposed replacement or honest failure breakdown */}
                      <div className="space-y-4">
                        <h5 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                          {res.status === 'resolved'
                            ? 'Proposed Replacement'
                            : 'Why No Solution Exists'}
                        </h5>

                        {res.status === 'resolved' ? (
                          <div className="space-y-4">
                            <div className="p-4 rounded-lg bg-[#F0FDF4] dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
                              <div className="flex flex-wrap items-center gap-3 text-sm">
                                <span className="text-slate-600 dark:text-slate-400 line-through">
                                  {res.originalEntry.faculty} · {displayRoomLabel(res.originalEntry.room)}
                                </span>
                                <ArrowRight className="w-4 h-4 text-[#15803D] dark:text-emerald-400" aria-hidden="true" />
                                <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                                  {activeFaculty} · {activeRoom ? displayRoomLabel(activeRoom) : ''}
                                </span>
                              </div>
                              <p className="text-xs text-slate-700 dark:text-slate-300 mt-2 leading-relaxed">
                                {res.selectionReason}
                              </p>
                            </div>

                            {res.alternatives.length > 0 && (
                              <div>
                                <p className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
                                  Alternative valid option (optional override):
                                </p>
                                <div className="space-y-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = { ...overrides };
                                      delete next[res.entryId];
                                      setOverrides(next);
                                    }}
                                    className={`w-full text-left px-3.5 py-2.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                                      !chosen
                                        ? 'border-[#254EDB] dark:border-blue-500 bg-[#EFF6FF] dark:bg-blue-950/40 text-[#0F172A] dark:text-slate-100'
                                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                                    }`}
                                  >
                                    <span className="font-semibold">
                                      Recommended: {res.proposedFaculty} ·{' '}
                                      {res.proposedRoom ? displayRoomLabel(res.proposedRoom) : ''}
                                    </span>
                                  </button>
                                  {res.alternatives.map((alt) => {
                                    const selected =
                                      chosen?.faculty === alt.faculty && chosen?.room === alt.room;
                                    return (
                                      <button
                                        key={`${alt.faculty}-${alt.room}`}
                                        type="button"
                                        onClick={() =>
                                          setOverrides({
                                            ...overrides,
                                            [res.entryId]: {
                                              faculty: alt.faculty,
                                              room: alt.room,
                                            },
                                          })
                                        }
                                        className={`w-full text-left px-3.5 py-2.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                                          selected
                                            ? 'border-[#254EDB] dark:border-blue-500 bg-[#EFF6FF] dark:bg-blue-950/40 text-[#0F172A] dark:text-slate-100'
                                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                                        }`}
                                      >
                                        <span className="font-semibold">
                                          {alt.faculty} · {displayRoomLabel(alt.room)}
                                        </span>
                                        <span className="block text-slate-500 dark:text-slate-400 mt-0.5">
                                          {alt.reason}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="p-4 rounded-lg bg-[#FEF2F2] dark:bg-red-950/30 border border-red-200 dark:border-red-900 space-y-2.5">
                            <p className="text-sm font-medium text-[#991B1B] dark:text-red-300">
                              {res.selectionReason}
                            </p>
                            <ul className="space-y-1.5 text-xs text-red-900 dark:text-red-200/90 list-disc pl-4">
                              {res.failureReasons.map((reason, idx) => (
                                <li key={idx}>{reason}</li>
                              ))}
                            </ul>
                            <p className="text-xs text-slate-600 dark:text-slate-400 pt-2 border-t border-red-200/70 dark:border-red-900/70">
                              ClassRescue does not fabricate teachers or assign ordinary classrooms to laboratory sessions. Reschedule to a free lab slot (e.g. Lab 1 at 12–1) manually or notify the HOD.
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Deterministic 5-Constraint Checklist */}
                      <div>
                        <h5 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100 mb-3">
                          Deterministic Constraint Validation
                        </h5>
                        <ul className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                          {res.checks.map((check) => (
                            <li
                              key={check.id}
                              className="px-4 py-3 flex items-start justify-between gap-3 bg-white dark:bg-slate-900/50"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                                  {check.label}
                                </p>
                                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{check.detail}</p>
                              </div>
                              <span
                                className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 whitespace-nowrap ${
                                  check.passed
                                    ? 'text-[#15803D] dark:text-emerald-400'
                                    : 'text-[#B91C1C] dark:text-red-400'
                                }`}
                              >
                                {check.passed ? (
                                  <>
                                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    Passed
                                  </>
                                ) : (
                                  <>
                                    <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                    Failed
                                  </>
                                )}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          )}

          {/* Post-apply confirmation + generated notices */}
          {appliedVersion && appliedNotifications && (
            <section className="bg-white dark:bg-[#111827] border border-emerald-200 dark:border-emerald-900 rounded-xl p-6 space-y-4 animate-soft-enter">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-[#15803D] dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  <div>
                    <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
                      Schedule Updated to v{appliedVersion}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Previous timetable snapshot preserved in Disruption History. Ready-to-share notices generated below.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenTimetable}
                    className="px-3.5 py-2 text-xs font-medium text-[#0F172A] dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
                  >
                    View Updated Timetable
                  </button>
                  <button
                    type="button"
                    onClick={onOpenNotifications}
                    className="px-3.5 py-2 text-xs font-medium text-white bg-[#254EDB] hover:bg-[#1E40AF] dark:bg-[#3B66F5] dark:hover:bg-[#254EDB] rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    All Notifications
                  </button>
                </div>
              </div>

              {appliedNotifications.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {appliedNotifications.map((item) => (
                    <div
                      key={item.id}
                      className="p-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                          <span className="font-semibold text-[#0F172A] dark:text-slate-100 capitalize">
                            {item.audience} · {item.recipientLabel}
                          </span>
                          <span>{item.slotLabel}</span>
                        </div>
                        <p className="text-sm text-[#0F172A] dark:text-slate-200 leading-relaxed">{item.message}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyNotice(item)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#254EDB] dark:text-blue-400 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer self-start"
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
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
