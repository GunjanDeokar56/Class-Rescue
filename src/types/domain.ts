export type DisruptionType =
  | 'teacher_unavailable'
  | 'room_unavailable'
  | 'lab_unavailable'
  | 'equipment_failure';

export type ResourceKind = 'faculty' | 'classroom' | 'lab';

export type EntryStatus = 'scheduled' | 'rescued' | 'unresolved' | 'modified';

export interface TimeWindow {
  start: string; // HH:mm 24-hour format, e.g. "10:00"
  end: string;   // HH:mm 24-hour format, e.g. "11:00"
}

export interface TimetableEntry {
  id: string;
  startTime: string; // "10:00"
  endTime: string;   // "11:00"
  slotLabel: string; // "10–11"
  className: string; // "SY-A"
  subject: string;   // "DSA"
  faculty: string;   // "Patil"
  room: string;      // "301" | "Lab 2"
  isLab: boolean;
  status: EntryStatus;
  originalFaculty?: string;
  originalRoom?: string;
  changeNote?: string;
  lastDisruptionId?: string;
  version: number;
}

export interface ResourceAvailability {
  id: string;
  name: string;
  kind: ResourceKind;
  freeWindows: TimeWindow[];
  department?: string;
  capacity?: number;
  notes?: string;
}

export interface ParsedDisruption {
  rawMessage: string;
  disruption_type: DisruptionType | null;
  resource_name: string | null;
  start_time: string | null; // "11:00"
  end_time: string | null;   // "13:00"
  reason: string;
  confidence: number;
  requires_clarification: boolean;
  clarification_question: string | null;
  parser_mode: 'gemini' | 'fallback';
  model_used?: string;
  warnings?: string[];
}

export type ConstraintId =
  | 'teacher_conflict'
  | 'class_conflict'
  | 'room_conflict'
  | 'lab_requirement'
  | 'availability';

export interface ConstraintCheck {
  id: ConstraintId;
  label: string;
  passed: boolean;
  detail: string;
}

export interface ReplacementCandidate {
  faculty: string;
  room: string;
  reason: string;
  score: number;
  checks: ConstraintCheck[];
}

export interface AffectedClassResolution {
  entryId: string;
  originalEntry: TimetableEntry;
  reasonForDisruption: string;
  status: 'resolved' | 'unresolved';
  proposedFaculty: string | null;
  proposedRoom: string | null;
  selectionReason: string;
  checks: ConstraintCheck[];
  alternatives: ReplacementCandidate[];
  failureReasons: string[];
}

export interface RescueProposal {
  id: string;
  disruption: ParsedDisruption;
  baseVersion: number;
  affectedClasses: AffectedClassResolution[];
  preservedEarlierChanges: Array<{
    entryId: string;
    className: string;
    subject: string;
    slotLabel: string;
    summary: string;
  }>;
  reEvaluatedChanges: Array<{
    entryId: string;
    className: string;
    subject: string;
    slotLabel: string;
    note: string;
  }>;
  allValid: boolean;
  resolvedCount: number;
  unresolvedCount: number;
  summary: string;
  globalChecks: ConstraintCheck[];
  createdAt: string;
}

export type NotificationAudience = 'students' | 'faculty' | 'coordinator';

export type NotificationChannel = 'Portal' | 'Email' | 'SMS' | 'WhatsApp';

export interface NotificationItem {
  id: string;
  disruptionId: string;
  entryId: string;
  audience: NotificationAudience;
  recipientLabel: string;
  className: string;
  subject: string;
  slotLabel: string;
  message: string;
  channels: NotificationChannel[];
  createdAt: string;
  status: 'draft' | 'queued';
}

export interface DisruptionRestriction {
  id: string;
  disruptionId: string;
  resourceName: string;
  disruptionType: DisruptionType;
  startTime: string;
  endTime: string;
  reason: string;
  createdAt: string;
}

export interface DisruptionRecord {
  id: string;
  description: string;
  disruptionType: DisruptionType;
  resourceName: string;
  startTime: string;
  endTime: string;
  reason: string;
  createdAt: string;
  status: 'resolved' | 'partial' | 'unresolved' | 'no_impact';
  baseVersion: number;
  resultVersion: number;
  affectedCount: number;
  resolvedCount: number;
  unresolvedCount: number;
  resourcesChangedCount: number;
  changes: Array<{
    entryId: string;
    className: string;
    subject: string;
    slotLabel: string;
    fromFaculty: string;
    toFaculty: string;
    fromRoom: string;
    toRoom: string;
    status: 'resolved' | 'unresolved';
    note: string;
  }>;
  parserMode: 'gemini' | 'fallback';
}

export interface ScheduleSnapshot {
  version: number;
  timestamp: string;
  label: string;
  entries: TimetableEntry[];
}

export interface ActivityEvent {
  id: string;
  timestamp: string;
  title: string;
  detail: string;
  kind: 'info' | 'success' | 'warning' | 'error';
}

export interface AppSettings {
  institutionName: string;
  departmentName: string;
  coordinatorName: string;
  coordinatorEmail: string;
  academicTerm: string;
  autoGenerateFacultyNotices: boolean;
  autoGenerateStudentNotices: boolean;
  defaultChannels: NotificationChannel[];
  calendarFeedEnabled: boolean;
  calendarProvider: 'Google Calendar' | 'Outlook 365' | 'Campus ERP (iCal)';
  calendarSyncMode: 'manual_ics' | 'feed_subscription';
}

export interface AppState {
  version: number;
  originalTimetable: TimetableEntry[];
  currentTimetable: TimetableEntry[];
  resources: ResourceAvailability[];
  restrictions: DisruptionRestriction[];
  disruptions: DisruptionRecord[];
  notifications: NotificationItem[];
  snapshots: ScheduleSnapshot[];
  activity: ActivityEvent[];
  settings: AppSettings;
  lastUpdated: string;
}

export interface DashboardResponse {
  stats: {
    totalClassesToday: number;
    activeDisruptions: number;
    classesRescued: number;
    pendingResolutions: number;
  };
  timetablePreview: TimetableEntry[];
  recentDisruptions: DisruptionRecord[];
  recentActivity: ActivityEvent[];
  slotUtilization: Array<{
    slot: string;
    scheduled: number;
    rescued: number;
    unresolved: number;
    availableFaculty: number;
    availableRooms: number;
  }>;
  systemHealth: {
    status: 'operational' | 'degraded';
    aiConnected: boolean;
    aiMode: 'gemini' | 'fallback';
    modelName: string;
    storageBackend: string;
  };
  version: number;
  lastUpdated: string;
}
