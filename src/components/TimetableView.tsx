import { useMemo, useState } from 'react';
import {
  Calendar,
  Download,
  Edit3,
  Grid,
  History,
  List,
  Search,
  X,
} from 'lucide-react';
import { displayRoomLabel, formatFreeWindows } from '../lib/scheduler';
import { DAY_SLOTS } from '../lib/seed';
import { api } from '../services/api';
import type {
  ConstraintCheck,
  DisruptionRestriction,
  ResourceAvailability,
  TimetableEntry,
} from '../types/domain';
import { EntryStatusLabel } from './StatusIndicator';

interface TimetableViewProps {
  currentTimetable: TimetableEntry[];
  originalTimetable: TimetableEntry[];
  resources: ResourceAvailability[];
  restrictions: DisruptionRestriction[];
  validationChecks: ConstraintCheck[];
  version: number;
  loading: boolean;
  onUpdateEntry: (
    id: string,
    payload: Partial<Pick<TimetableEntry, 'faculty' | 'room' | 'subject' | 'isLab'>>
  ) => Promise<void>;
}

export function TimetableView({
  currentTimetable,
  originalTimetable,
  resources,
  restrictions,
  validationChecks,
  version,
  loading,
  onUpdateEntry,
}: TimetableViewProps) {
  const [viewMode, setViewMode] = useState<'table' | 'matrix'>('table');
  const [scheduleEdition, setScheduleEdition] = useState<'current' | 'original'>('current');
  const [searchQuery, setSearchQuery] = useState('');
  const [facultyFilter, setFacultyFilter] = useState('all');
  const [classFilter, setClassFilter] = useState('all');
  const [timeFilter, setTimeFilter] = useState('all');
  const [editingEntry, setEditingEntry] = useState<TimetableEntry | null>(null);
  const [editFaculty, setEditFaculty] = useState('');
  const [editRoom, setEditRoom] = useState('');
  const [editSubject, setEditSubject] = useState('');
  const [editIsLab, setEditIsLab] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const sourceEntries =
    scheduleEdition === 'current' ? currentTimetable : originalTimetable;

  const facultyOptions = useMemo(
    () => Array.from(new Set(sourceEntries.map((e) => e.faculty))).sort(),
    [sourceEntries]
  );
  const classOptions = useMemo(
    () => Array.from(new Set(sourceEntries.map((e) => e.className))).sort(),
    [sourceEntries]
  );
  const timeOptions = useMemo(
    () => Array.from(new Set(sourceEntries.map((e) => e.slotLabel))),
    [sourceEntries]
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sourceEntries.filter((entry) => {
      if (facultyFilter !== 'all' && entry.faculty !== facultyFilter) return false;
      if (classFilter !== 'all' && entry.className !== classFilter) return false;
      if (timeFilter !== 'all' && entry.slotLabel !== timeFilter) return false;
      if (!q) return true;
      return (
        entry.subject.toLowerCase().includes(q) ||
        entry.faculty.toLowerCase().includes(q) ||
        entry.className.toLowerCase().includes(q) ||
        displayRoomLabel(entry.room).toLowerCase().includes(q) ||
        entry.slotLabel.toLowerCase().includes(q)
      );
    });
  }, [sourceEntries, searchQuery, facultyFilter, classFilter, timeFilter]);

  const modifiedCount = currentTimetable.filter(
    (e) => e.status === 'rescued' || e.status === 'modified'
  ).length;
  const unresolvedCount = currentTimetable.filter((e) => e.status === 'unresolved').length;

  function openEditModal(entry: TimetableEntry) {
    setEditingEntry(entry);
    setEditFaculty(entry.faculty);
    setEditRoom(entry.room);
    setEditSubject(entry.subject);
    setEditIsLab(entry.isLab);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingEntry || !editFaculty.trim() || !editRoom.trim() || !editSubject.trim()) {
      return;
    }
    setSavingEdit(true);
    try {
      await onUpdateEntry(editingEntry.id, {
        faculty: editFaculty.trim(),
        room: editRoom.trim(),
        subject: editSubject.trim(),
        isLab: editIsLab,
      });
      setEditingEntry(null);
    } finally {
      setSavingEdit(false);
    }
  }

  const allConstraintsOk = validationChecks.every((c) => c.passed);

  return (
    <div className="space-y-6 animate-soft-enter">
      {/* Toolbar Header */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col gap-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-[#0F172A] dark:text-slate-100 tracking-tight">
              Today&apos;s Timetable
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5 tabular-nums">
              {scheduleEdition === 'current'
                ? `Active Schedule v${version} · ${modifiedCount} updated · ${unresolvedCount} unresolved`
                : 'Original baseline schedule (v1) before any rescues'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Edition switcher */}
            <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg" role="group" aria-label="Schedule version toggle">
              <button
                type="button"
                onClick={() => setScheduleEdition('current')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scheduleEdition === 'current'
                    ? 'bg-white dark:bg-[#111827] text-[#0F172A] dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100'
                }`}
              >
                Updated (v{version})
              </button>
              <button
                type="button"
                onClick={() => setScheduleEdition('original')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scheduleEdition === 'original'
                    ? 'bg-white dark:bg-[#111827] text-[#0F172A] dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100'
                }`}
              >
                <History className="w-3.5 h-3.5" aria-hidden="true" />
                Original (v1)
              </button>
            </div>

            {/* Table vs Matrix */}
            <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg" role="group" aria-label="Display mode toggle">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-label="Table view"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-[#111827] text-[#0F172A] dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100'
                }`}
              >
                <List className="w-3.5 h-3.5" aria-hidden="true" />
                Table
              </button>
              <button
                type="button"
                onClick={() => setViewMode('matrix')}
                aria-label="Visual grid view"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'matrix'
                    ? 'bg-white dark:bg-[#111827] text-[#0F172A] dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100'
                }`}
              >
                <Grid className="w-3.5 h-3.5" aria-hidden="true" />
                Visual Grid
              </button>
            </div>

            <a
              href={api.getCalendarDownloadUrl()}
              download="classrescue-timetable.ics"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F172A] dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-[#254EDB] dark:text-blue-400" aria-hidden="true" />
              Export .ics
            </a>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="tt-search" className="sr-only">
              Search timetable
            </label>
            <input
              id="tt-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search subject, faculty, room..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-[#0F172A] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#254EDB]/20 focus:border-[#254EDB]"
            />
          </div>

          <div>
            <label htmlFor="tt-faculty-filter" className="sr-only">
              Filter by faculty
            </label>
            <select
              id="tt-faculty-filter"
              value={facultyFilter}
              onChange={(e) => setFacultyFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-[#0F172A] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#254EDB]/20 focus:border-[#254EDB]"
            >
              <option value="all">All Faculty</option>
              {facultyOptions.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tt-class-filter" className="sr-only">
              Filter by class
            </label>
            <select
              id="tt-class-filter"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-[#0F172A] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#254EDB]/20 focus:border-[#254EDB]"
            >
              <option value="all">All Classes</option>
              {classOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tt-time-filter" className="sr-only">
              Filter by time slot
            </label>
            <select
              id="tt-time-filter"
              value={timeFilter}
              onChange={(e) => setTimeFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-[#0F172A] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#254EDB]/20 focus:border-[#254EDB]"
            >
              <option value="all">All Time Slots</option>
              {timeOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Main Timetable Display */}
      {loading && currentTimetable.length === 0 ? (
        <div className="h-64 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl animate-pulse" />
      ) : viewMode === 'table' ? (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-xs font-medium text-slate-600 dark:text-slate-400">
                  <th className="py-3.5 px-6 whitespace-nowrap">Time</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Class</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Subject</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Faculty</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Room</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3.5 px-6 whitespace-nowrap text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {filteredEntries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 px-6 text-center text-slate-500 dark:text-slate-400">
                      No sessions match the selected filters.
                    </td>
                  </tr>
                ) : (
                  filteredEntries.map((entry) => {
                    const rowTone =
                      scheduleEdition === 'current' && entry.status === 'rescued'
                        ? 'bg-[#F0FDF4]/60 dark:bg-emerald-950/30'
                        : scheduleEdition === 'current' && entry.status === 'unresolved'
                          ? 'bg-[#FEF2F2]/60 dark:bg-red-950/30'
                          : scheduleEdition === 'current' && entry.status === 'modified'
                            ? 'bg-[#FFFBEB]/60 dark:bg-amber-950/30'
                            : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40';

                    return (
                      <tr key={entry.id} className={`transition-colors ${rowTone}`}>
                        <td className="py-4 px-6 font-mono tabular-nums font-medium text-[#0F172A] dark:text-slate-100 whitespace-nowrap">
                          {entry.slotLabel}
                        </td>
                        <td className="py-4 px-4 font-semibold text-[#0F172A] dark:text-slate-100 whitespace-nowrap">
                          {entry.className}
                        </td>
                        <td className="py-4 px-4 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          <span>{entry.subject}</span>
                          {!entry.subject.toLowerCase().includes('lab') && (
                            <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                              {entry.isLab ? 'Laboratory' : 'Lecture'}
                            </span>
                          )}
                        </td>
                        <td className="py-4 px-4 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          <span className="font-medium">{entry.faculty}</span>
                          {scheduleEdition === 'current' &&
                            entry.originalFaculty &&
                            entry.originalFaculty !== entry.faculty && (
                              <span className="block text-xs text-[#15803D] dark:text-emerald-400">
                                Changed from {entry.originalFaculty}
                              </span>
                            )}
                        </td>
                        <td className="py-4 px-4 font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          <span>{displayRoomLabel(entry.room)}</span>
                          {scheduleEdition === 'current' &&
                            entry.originalRoom &&
                            entry.originalRoom !== entry.room && (
                              <span className="block text-xs text-[#15803D] dark:text-emerald-400 font-sans">
                                Changed from {displayRoomLabel(entry.originalRoom)}
                              </span>
                            )}
                        </td>
                        <td className="py-4 px-4 whitespace-nowrap">
                          <EntryStatusLabel status={entry.status} />
                          {scheduleEdition === 'current' && entry.changeNote && (
                            <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-[220px] truncate" title={entry.changeNote}>
                              {entry.changeNote}
                            </span>
                          )}
                        </td>
                        <td className="py-4 px-6 whitespace-nowrap text-right">
                          {scheduleEdition === 'current' ? (
                            <button
                              type="button"
                              onClick={() => openEditModal(entry)}
                              aria-label={`Edit ${entry.className} ${entry.subject}`}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-[#254EDB] dark:hover:text-blue-400 transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                              Edit
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400 dark:text-slate-500">Read-only baseline</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        /* Visual Grid Matrix Mode */
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60">
                  <th className="py-3.5 px-6 text-xs font-medium text-slate-600 dark:text-slate-400 w-32">
                    Class / Slot
                  </th>
                  {DAY_SLOTS.map((slot) => (
                    <th key={slot.label} className="py-3.5 px-4 text-xs font-medium text-slate-600 dark:text-slate-400 border-l border-slate-200 dark:border-slate-800">
                      <span className="font-mono tabular-nums text-[#0F172A] dark:text-slate-100 text-sm font-semibold">
                        {slot.label}
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400 font-normal">
                        {slot.display}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {Array.from(new Set(sourceEntries.map((e) => e.className)))
                  .sort()
                  .map((cls) => (
                    <tr key={cls}>
                      <td className="py-5 px-6 font-semibold text-sm text-[#0F172A] dark:text-slate-100 bg-slate-50/40 dark:bg-slate-900/40 align-top">
                        {cls}
                      </td>
                      {DAY_SLOTS.map((slot) => {
                        const match = sourceEntries.find(
                          (e) => e.className === cls && e.slotLabel === slot.label
                        );
                        return (
                          <td
                            key={slot.label}
                            className="p-3 border-l border-slate-200 dark:border-slate-800 align-top w-1/3"
                          >
                            {match ? (
                              <div
                                className={`p-3.5 rounded-lg border h-full flex flex-col justify-between gap-2 ${
                                  scheduleEdition === 'current' && match.status === 'rescued'
                                    ? 'bg-[#F0FDF4] dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900'
                                    : scheduleEdition === 'current' && match.status === 'unresolved'
                                      ? 'bg-[#FEF2F2] dark:bg-red-950/40 border-red-200 dark:border-red-900'
                                      : scheduleEdition === 'current' && match.status === 'modified'
                                        ? 'bg-[#FFFBEB] dark:bg-amber-950/40 border-amber-200 dark:border-amber-900'
                                        : 'bg-white dark:bg-slate-900/60 border-slate-200 dark:border-slate-700'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <p className="font-semibold text-sm text-[#0F172A] dark:text-slate-100">
                                      {match.subject}
                                    </p>
                                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                                      {match.faculty} · {displayRoomLabel(match.room)}
                                    </p>
                                  </div>
                                  {scheduleEdition === 'current' && (
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(match)}
                                      aria-label={`Edit ${match.className} ${match.subject}`}
                                      className="p-1 text-slate-400 hover:text-[#254EDB] dark:hover:text-blue-400 cursor-pointer"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                  )}
                                </div>
                                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                                  <EntryStatusLabel status={match.status} />
                                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {match.isLab ? 'Lab' : 'Lecture'}
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <div className="h-24 rounded-lg border border-dashed border-slate-200 dark:border-slate-700 flex items-center justify-center text-xs text-slate-400 dark:text-slate-500">
                                Free Period
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Resource Availability & Global Integrity Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <section className="xl:col-span-2 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
                Verified Resource Availability
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Replacements are strictly selected from these declared free windows. Labs never fall back to ordinary classrooms.
              </p>
            </div>
            <Calendar className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" aria-hidden="true" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-xs font-medium text-slate-600 dark:text-slate-400">
                  <th className="py-3 px-6 whitespace-nowrap">Resource</th>
                  <th className="py-3 px-4 whitespace-nowrap">Type</th>
                  <th className="py-3 px-4 whitespace-nowrap">Free Period</th>
                  <th className="py-3 px-6 whitespace-nowrap">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {resources.map((res) => {
                  const activeRestr = restrictions.find(
                    (r) => r.resourceName.toLowerCase() === res.name.toLowerCase()
                  );
                  return (
                    <tr key={res.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-6 font-medium text-[#0F172A] dark:text-slate-100 whitespace-nowrap">
                        {res.name}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400 capitalize whitespace-nowrap">
                        {res.kind}
                        {res.capacity ? ` (${res.capacity} seats)` : ''}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {formatFreeWindows(res)}
                      </td>
                      <td className="py-3 px-6 text-xs text-slate-600 dark:text-slate-400">
                        {res.notes}
                        {activeRestr && (
                          <span className="block text-[#B91C1C] dark:text-red-400 font-medium mt-0.5">
                            Restricted {activeRestr.startTime}–{activeRestr.endTime}: {activeRestr.reason}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">Schedule Integrity</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
            {allConstraintsOk
              ? 'All 5 global timetable constraints pass on the active schedule.'
              : 'One or more constraints require coordinator attention.'}
          </p>
          <ul className="space-y-3 text-sm">
            {validationChecks.map((check) => (
              <li
                key={check.id}
                className="pb-3 border-b border-slate-100 dark:border-slate-800 last:border-0 last:pb-0"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[#0F172A] dark:text-slate-100">{check.label}</span>
                  <span
                    className={`text-xs font-medium ${
                      check.passed
                        ? 'text-[#15803D] dark:text-emerald-400'
                        : 'text-[#B91C1C] dark:text-red-400'
                    }`}
                  >
                    {check.passed ? 'Passed' : 'Conflict'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{check.detail}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Edit Timetable Entry Modal */}
      {editingEntry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-entry-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-4"
        >
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md shadow-xl overflow-hidden animate-soft-enter">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 id="edit-entry-title" className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
                  Edit Timetable Entry
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {editingEntry.className} · {editingEntry.slotLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                aria-label="Close modal"
                className="p-1.5 text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="p-6 space-y-4">
              <div>
                <label htmlFor="edit-subject" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Subject
                </label>
                <input
                  id="edit-subject"
                  type="text"
                  required
                  value={editSubject}
                  onChange={(e) => setEditSubject(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#0F172A] dark:text-slate-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#254EDB]/20 focus:border-[#254EDB]"
                />
              </div>
              <div>
                <label htmlFor="edit-faculty" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Assigned Faculty
                </label>
                <input
                  id="edit-faculty"
                  type="text"
                  required
                  value={editFaculty}
                  onChange={(e) => setEditFaculty(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#0F172A] dark:text-slate-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#254EDB]/20 focus:border-[#254EDB]"
                />
              </div>
              <div>
                <label htmlFor="edit-room" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Room / Laboratory
                </label>
                <input
                  id="edit-room"
                  type="text"
                  required
                  value={editRoom}
                  onChange={(e) => setEditRoom(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#0F172A] dark:text-slate-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#254EDB]/20 focus:border-[#254EDB]"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editIsLab}
                  onChange={(e) => setEditIsLab(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600 text-[#254EDB] focus:ring-[#254EDB]"
                />
                Requires a computer laboratory
              </label>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingEntry(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#254EDB] hover:bg-[#1E40AF] dark:bg-[#3B66F5] dark:hover:bg-[#254EDB] rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
