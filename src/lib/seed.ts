import { AppSettings, AppState, ResourceAvailability, TimetableEntry } from '../types/domain';

export const DAY_SLOTS = [
  { start: '10:00', end: '11:00', label: '10–11', display: '10:00 AM – 11:00 AM' },
  { start: '11:00', end: '12:00', label: '11–12', display: '11:00 AM – 12:00 PM' },
  { start: '12:00', end: '13:00', label: '12–1', display: '12:00 PM – 1:00 PM' },
] as const;

export const INITIAL_TIMETABLE: TimetableEntry[] = [
  {
    id: 'tt-sya-dsa-10',
    startTime: '10:00',
    endTime: '11:00',
    slotLabel: '10–11',
    className: 'SY-A',
    subject: 'DSA',
    faculty: 'Patil',
    room: '301',
    isLab: false,
    status: 'scheduled',
    version: 1,
  },
  {
    id: 'tt-sya-dbmslab-11',
    startTime: '11:00',
    endTime: '12:00',
    slotLabel: '11–12',
    className: 'SY-A',
    subject: 'DBMS Lab',
    faculty: 'Kulkarni',
    room: 'Lab 2',
    isLab: true,
    status: 'scheduled',
    version: 1,
  },
  {
    id: 'tt-syb-dsa-11',
    startTime: '11:00',
    endTime: '12:00',
    slotLabel: '11–12',
    className: 'SY-B',
    subject: 'DSA',
    faculty: 'Patil',
    room: '302',
    isLab: false,
    status: 'scheduled',
    version: 1,
  },
  {
    id: 'tt-syb-maths-12',
    startTime: '12:00',
    endTime: '13:00',
    slotLabel: '12–1',
    className: 'SY-B',
    subject: 'Maths',
    faculty: 'Joshi',
    room: '302',
    isLab: false,
    status: 'scheduled',
    version: 1,
  },
];

export const INITIAL_RESOURCES: ResourceAvailability[] = [
  {
    id: 'res-joshi',
    name: 'Joshi',
    kind: 'faculty',
    freeWindows: [{ start: '10:00', end: '12:00' }],
    department: 'Computer Engineering',
    notes: 'Available 10–12; teaches SY-B Maths from 12–1',
  },
  {
    id: 'res-deshmukh',
    name: 'Deshmukh',
    kind: 'faculty',
    freeWindows: [{ start: '11:00', end: '13:00' }],
    department: 'Computer Engineering',
    notes: 'No scheduled lectures today; free 11–1',
  },
  {
    id: 'res-kulkarni',
    name: 'Kulkarni',
    kind: 'faculty',
    freeWindows: [{ start: '12:00', end: '13:00' }],
    department: 'Computer Engineering',
    notes: 'Assigned SY-A DBMS Lab 11–12; free 12–1',
  },
  {
    id: 'res-room-303',
    name: 'Room 303',
    kind: 'classroom',
    freeWindows: [{ start: '10:00', end: '13:00' }],
    department: 'Main Academic Block',
    capacity: 60,
    notes: 'Standard lecture hall (not a computer lab)',
  },
  {
    id: 'res-lab-1',
    name: 'Lab 1',
    kind: 'lab',
    freeWindows: [{ start: '12:00', end: '13:00' }],
    department: 'Computing Wing',
    capacity: 30,
    notes: 'Equipped DBMS / Systems Lab; free 12–1 only',
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  institutionName: "JSPM's Rajarshi Shahu College of Engineering, Pune",
  departmentName: 'Department of Computer Engineering',
  coordinatorName: 'Dr. Meera Gokhale',
  coordinatorEmail: 'timetable.comp@rscoe.edu.in',
  academicTerm: 'Semester IV · Academic Year 2026–27',
  autoGenerateFacultyNotices: true,
  autoGenerateStudentNotices: true,
  defaultChannels: ['Portal', 'Email', 'WhatsApp'],
  calendarFeedEnabled: true,
  calendarProvider: 'Google Calendar',
  calendarSyncMode: 'manual_ics',
};

export function cloneEntries(entries: TimetableEntry[]): TimetableEntry[] {
  return entries.map((entry) => ({ ...entry }));
}

export function createInitialState(): AppState {
  const now = new Date().toISOString();
  const baseEntries = cloneEntries(INITIAL_TIMETABLE);
  return {
    version: 1,
    originalTimetable: cloneEntries(INITIAL_TIMETABLE),
    currentTimetable: baseEntries,
    resources: INITIAL_RESOURCES.map((r) => ({
      ...r,
      freeWindows: r.freeWindows.map((w) => ({ ...w })),
    })),
    restrictions: [],
    disruptions: [],
    notifications: [],
    snapshots: [
      {
        version: 1,
        timestamp: now,
        label: 'Initial Published Schedule',
        entries: cloneEntries(INITIAL_TIMETABLE),
      },
    ],
    activity: [
      {
        id: 'act-init',
        timestamp: now,
        title: 'Daily schedule published',
        detail: 'Loaded 4 active sessions and 5 verified resource availability windows.',
        kind: 'info',
      },
    ],
    settings: { ...DEFAULT_SETTINGS, defaultChannels: [...DEFAULT_SETTINGS.defaultChannels] },
    lastUpdated: now,
  };
}
