import type {
  AppSettings,
  ConstraintCheck,
  DashboardResponse,
  DisruptionRecord,
  DisruptionRestriction,
  NotificationItem,
  ParsedDisruption,
  RescueProposal,
  ResourceAvailability,
  ScheduleSnapshot,
  TimetableEntry,
} from '../types/domain';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

async function requestJson<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
    ...options,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string; message?: string };
      message = body.error || body.message || message;
    } catch {
      // keep default message
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}

export interface TimetablePayload {
  version: number;
  currentTimetable: TimetableEntry[];
  originalTimetable: TimetableEntry[];
  snapshots: ScheduleSnapshot[];
  restrictions: DisruptionRestriction[];
  validationChecks: ConstraintCheck[];
  lastUpdated: string;
}

export interface AnalyzePayload {
  parsed: ParsedDisruption;
  proposal: RescueProposal | null;
}

export interface ApplyPayload {
  record: DisruptionRecord;
  createdNotifications: NotificationItem[];
  stateVersion: number;
  currentTimetable: TimetableEntry[];
  dashboard: DashboardResponse;
}

export const api = {
  getDashboard: () => requestJson<DashboardResponse>('/api/dashboard'),

  getTimetable: () => requestJson<TimetablePayload>('/api/timetable'),

  updateTimetableEntry: (
    id: string,
    payload: Partial<Pick<TimetableEntry, 'faculty' | 'room' | 'subject' | 'isLab'>>
  ) =>
    requestJson<{
      entry: TimetableEntry;
      version: number;
      validationChecks: ConstraintCheck[];
      currentTimetable: TimetableEntry[];
    }>(`/api/timetable/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getResources: () =>
    requestJson<{
      resources: ResourceAvailability[];
      restrictions: DisruptionRestriction[];
    }>('/api/resources'),

  getDisruptions: () =>
    requestJson<{
      disruptions: DisruptionRecord[];
      snapshots: ScheduleSnapshot[];
      restrictions: DisruptionRestriction[];
    }>('/api/disruptions'),

  getNotifications: () =>
    requestJson<{ notifications: NotificationItem[] }>('/api/notifications'),

  dispatchNotification: (id: string) =>
    requestJson<{ notification: NotificationItem }>(
      `/api/notifications/${encodeURIComponent(id)}/dispatch`,
      { method: 'POST' }
    ),

  analyzeDisruption: (message: string) =>
    requestJson<AnalyzePayload>('/api/disruptions/analyze', {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),

  resolveDisruption: (parsed: ParsedDisruption) =>
    requestJson<{ proposal: RescueProposal }>('/api/disruptions/resolve', {
      method: 'POST',
      body: JSON.stringify({ parsed }),
    }),

  applyRescuePlan: (
    proposal: RescueProposal,
    overrides?: Record<string, { faculty: string; room: string }>
  ) =>
    requestJson<ApplyPayload>('/api/disruptions/apply', {
      method: 'POST',
      body: JSON.stringify({ proposal, overrides }),
    }),

  getSettings: () =>
    requestJson<{
      settings: AppSettings;
      systemHealth: { aiConnected: boolean; aiMode: 'gemini' | 'fallback'; modelName: string };
    }>('/api/settings'),

  updateSettings: (settings: Partial<AppSettings>) =>
    requestJson<{ settings: AppSettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),

  resetDemoState: () =>
    requestJson<{ ok: boolean; version: number; dashboard: DashboardResponse }>('/api/reset', {
      method: 'POST',
    }),

  getCalendarDownloadUrl: () => `${API_BASE}/api/calendar.ics`,
};
