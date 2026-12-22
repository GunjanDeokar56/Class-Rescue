import { AlertTriangle, CheckCircle2, Clock, Edit3, XCircle } from 'lucide-react';
import type { DisruptionRecord, EntryStatus } from '../types/domain';

export function EntryStatusLabel({ status }: { status: EntryStatus }) {
  switch (status) {
    case 'rescued':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D] dark:text-emerald-400 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Rescued
        </span>
      );
    case 'unresolved':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B91C1C] dark:text-red-400 whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Unresolved
        </span>
      );
    case 'modified':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B45309] dark:text-amber-400 whitespace-nowrap">
          <Edit3 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Modified
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
          Scheduled
        </span>
      );
  }
}

export function DisruptionStatusLabel({ status }: { status: DisruptionRecord['status'] }) {
  switch (status) {
    case 'resolved':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D] dark:text-emerald-400 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Resolved
        </span>
      );
    case 'partial':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B45309] dark:text-amber-400 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Partial
        </span>
      );
    case 'unresolved':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B91C1C] dark:text-red-400 whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Unresolved
        </span>
      );
    case 'no_impact':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          No Impact
        </span>
      );
  }
}

export function formatDisruptionType(type: string): string {
  switch (type) {
    case 'teacher_unavailable':
      return 'Faculty Unavailable';
    case 'room_unavailable':
      return 'Room Unavailable';
    case 'lab_unavailable':
      return 'Lab Unavailable';
    case 'equipment_failure':
      return 'Equipment Failure';
    default:
      return type;
  }
}

export function formatRelativeClock(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}
