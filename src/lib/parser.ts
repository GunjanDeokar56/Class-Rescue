import { DisruptionType, ParsedDisruption, ResourceAvailability, TimetableEntry } from '../types/domain';

function normalizeHour(hourStr: string, meridiem?: string): number {
  let hour = Number.parseInt(hourStr, 10);
  if (Number.isNaN(hour)) return 10;
  const m = meridiem?.toLowerCase();
  if (m === 'pm' && hour < 12) hour += 12;
  if (m === 'am' && hour === 12) hour = 0;
  // College morning/early-afternoon convention: 1, 2, 3, 4, 5 mean 13, 14, 15, 16, 17
  if (!m && hour >= 1 && hour <= 5) hour += 12;
  return hour;
}

function formatHour(hour: number): string {
  const clamped = Math.max(0, Math.min(23, Math.round(hour)));
  return `${String(clamped).padStart(2, '0')}:00`;
}

function normalizeRoomLabel(raw: string): string {
  const trimmed = raw.trim();
  const labMatch = trimmed.match(/^lab\s*(\d+)$/i);
  if (labMatch) return `Lab ${labMatch[1]}`;
  const roomMatch = trimmed.match(/^room\s*(\d+)$/i);
  if (roomMatch) return `Room ${roomMatch[1]}`;
  return trimmed;
}

export function extractKnownEntities(
  timetable: TimetableEntry[],
  resources: ResourceAvailability[]
): { teachers: string[]; rooms: string[]; labs: string[] } {
  const teachersSet = new Set<string>();
  const roomsSet = new Set<string>();
  const labsSet = new Set<string>();

  for (const entry of timetable) {
    teachersSet.add(entry.faculty);
    if (entry.isLab || /^lab\b/i.test(entry.room)) {
      labsSet.add(normalizeRoomLabel(entry.room));
    } else {
      roomsSet.add(entry.room.replace(/^Room\s+/i, ''));
    }
  }

  for (const res of resources) {
    if (res.kind === 'faculty') teachersSet.add(res.name);
    if (res.kind === 'lab') labsSet.add(normalizeRoomLabel(res.name));
    if (res.kind === 'classroom') roomsSet.add(res.name.replace(/^Room\s+/i, ''));
  }

  return {
    teachers: Array.from(teachersSet),
    rooms: Array.from(roomsSet),
    labs: Array.from(labsSet),
  };
}

export function parseTimeWindow(text: string): {
  start: string | null;
  end: string | null;
  isDefaultFullDay: boolean;
} {
  const lower = text.toLowerCase();

  // Explicit range: "from 12 to 1", "11-12", "11:00 to 13:00", "between 10 and 12"
  const rangeMatch = lower.match(
    /(?:from|between)?\s*(\d{1,2})(?::00)?\s*(am|pm)?\s*(?:to|-|–|and)\s*(\d{1,2})(?::00)?\s*(am|pm)?/i
  );
  if (rangeMatch && (rangeMatch[0].includes('to') || rangeMatch[0].includes('-') || rangeMatch[0].includes('–') || rangeMatch[0].includes('from') || rangeMatch[0].includes('between'))) {
    const startH = normalizeHour(rangeMatch[1], rangeMatch[2]);
    const endH = normalizeHour(rangeMatch[3], rangeMatch[4]);
    if (endH > startH) {
      return {
        start: formatHour(startH),
        end: formatHour(endH),
        isDefaultFullDay: false,
      };
    }
  }

  // "after 11", "post 11 AM", "from 12 onwards", "11 onwards", "starting 11"
  const afterMatch = lower.match(
    /(?:after|post|onwards\s+from|starting(?:\s+at)?|from)\s+(\d{1,2})(?::00)?\s*(am|pm)?/i
  );
  if (afterMatch) {
    const startH = normalizeHour(afterMatch[1], afterMatch[2]);
    return {
      start: formatHour(startH),
      end: '13:00',
      isDefaultFullDay: false,
    };
  }

  const onwardsMatch = lower.match(/(\d{1,2})(?::00)?\s*(am|pm)?\s+onwards/i);
  if (onwardsMatch) {
    const startH = normalizeHour(onwardsMatch[1], onwardsMatch[2]);
    return {
      start: formatHour(startH),
      end: '13:00',
      isDefaultFullDay: false,
    };
  }

  // "before 11", "until 11"
  const beforeMatch = lower.match(/(?:before|until|till)\s+(\d{1,2})(?::00)?\s*(am|pm)?/i);
  if (beforeMatch) {
    const endH = normalizeHour(beforeMatch[1], beforeMatch[2]);
    return {
      start: '10:00',
      end: formatHour(Math.max(11, endH)),
      isDefaultFullDay: false,
    };
  }

  // "afternoon"
  if (lower.includes('afternoon')) {
    return { start: '12:00', end: '13:00', isDefaultFullDay: false };
  }

  // "morning"
  if (lower.includes('morning')) {
    return { start: '10:00', end: '12:00', isDefaultFullDay: false };
  }

  // "today", "all day", "whole day", "full day", "entire day"
  if (
    lower.includes('today') ||
    lower.includes('all day') ||
    lower.includes('whole day') ||
    lower.includes('full day') ||
    lower.includes('entire day') ||
    lower.includes('down') ||
    lower.includes('not working')
  ) {
    return { start: '10:00', end: '13:00', isDefaultFullDay: true };
  }

  return { start: null, end: null, isDefaultFullDay: false };
}

function inferReason(text: string, type: DisruptionType): string {
  const lower = text.toLowerCase();
  if (/pc|computer|system|workstation/.test(lower) && /down|not working|broken|issue|crash|outage/.test(lower)) {
    return 'Lab computers unavailable';
  }
  if (/projector|power|ac|electricity|network|wifi|internet/.test(lower)) {
    return 'Equipment or facility failure';
  }
  if (/leave|absent|sick|unavailable|won't be available|out of office|emergency/.test(lower)) {
    return type === 'teacher_unavailable' ? 'Faculty on leave / unavailable' : 'Resource unavailable';
  }
  if (/maintenance|repair|renovation|cleaning|booked|exam/.test(lower)) {
    return 'Room under maintenance or reserved';
  }
  switch (type) {
    case 'teacher_unavailable':
      return 'Faculty unavailable';
    case 'lab_unavailable':
      return 'Laboratory unavailable';
    case 'equipment_failure':
      return 'Equipment failure';
    case 'room_unavailable':
      return 'Classroom unavailable';
  }
}

export function fallbackParseDisruption(
  rawMessage: string,
  timetable: TimetableEntry[],
  resources: ResourceAvailability[]
): ParsedDisruption {
  const text = rawMessage.trim();
  const lower = text.toLowerCase();

  if (!text || text.length < 4) {
    return {
      rawMessage: text,
      disruption_type: null,
      resource_name: null,
      start_time: null,
      end_time: null,
      reason: 'Insufficient details',
      confidence: 0,
      requires_clarification: true,
      clarification_question:
        'Please tell me which faculty member, room, or lab is affected and during which hours.',
      parser_mode: 'fallback',
    };
  }

  const { teachers, rooms, labs } = extractKnownEntities(timetable, resources);

  // Match explicit lab reference first (e.g. "Lab 2", "Lab 1", "Lab 3")
  let matchedLab: string | null = null;
  for (const lab of labs) {
    const pattern = new RegExp(`\\b${lab.replace(/\s+/g, '\\s*')}\\b`, 'i');
    if (pattern.test(text)) {
      matchedLab = lab;
      break;
    }
  }
  if (!matchedLab) {
    const genericLab = text.match(/\blab\s*(\d+)\b/i);
    if (genericLab) matchedLab = `Lab ${genericLab[1]}`;
  }

  // Match explicit room reference (e.g. "Room 302", "302", "301")
  let matchedRoom: string | null = null;
  for (const room of rooms) {
    const pattern = new RegExp(`\\b(?:room\\s*)?${room}\\b`, 'i');
    if (pattern.test(text)) {
      matchedRoom = room;
      break;
    }
  }
  if (!matchedRoom) {
    const genericRoom = text.match(/\broom\s*(\d{3})\b/i);
    if (genericRoom) matchedRoom = genericRoom[1];
  }

  // Match teacher name (case-insensitive)
  let matchedTeacher: string | null = null;
  for (const teacher of teachers) {
    const pattern = new RegExp(`\\b${teacher}\\b`, 'i');
    if (pattern.test(text)) {
      matchedTeacher = teacher;
      break;
    }
  }

  const hasEquipmentKeyword = /\b(pc|pcs|computer|computers|system|systems|projector|power|ac|internet|wifi|network|hardware|workstation|server)\b/i.test(lower);
  const timeInfo = parseTimeWindow(text);

  // Ambiguous detection
  if (!matchedLab && !matchedRoom && !matchedTeacher) {
    const looksLikeGeneralDisruption = /someone|teacher|sir|madam|faculty|room|lab|class|problem|issue|cancelled|cancel|absent|leave/.test(lower);
    return {
      rawMessage: text,
      disruption_type: null,
      resource_name: null,
      start_time: timeInfo.start,
      end_time: timeInfo.end,
      reason: 'Could not identify affected resource',
      confidence: 0.25,
      requires_clarification: true,
      clarification_question: looksLikeGeneralDisruption
        ? 'Which specific faculty member, classroom (e.g. Room 302), or lab (e.g. Lab 2) is affected, and for what time window?'
        : 'Please specify the faculty name, room number, or lab affected and the time period (e.g. "Patil sir is on leave after 11").',
      parser_mode: 'fallback',
    };
  }

  // Determine disruption type & canonical resource name
  let disruptionType: DisruptionType;
  let resourceName: string;

  if (matchedLab) {
    disruptionType = hasEquipmentKeyword ? 'equipment_failure' : 'lab_unavailable';
    resourceName = matchedLab;
  } else if (matchedTeacher) {
    disruptionType = 'teacher_unavailable';
    resourceName = matchedTeacher;
  } else {
    disruptionType = hasEquipmentKeyword ? 'equipment_failure' : 'room_unavailable';
    resourceName = matchedRoom!;
  }

  // Check if time window is missing for teacher/room disruption
  if (!timeInfo.start || !timeInfo.end) {
    const label = disruptionType === 'teacher_unavailable' ? `${resourceName}` : resourceName.startsWith('Lab') ? resourceName : `Room ${resourceName}`;
    return {
      rawMessage: text,
      disruption_type: disruptionType,
      resource_name: resourceName,
      start_time: null,
      end_time: null,
      reason: inferReason(text, disruptionType),
      confidence: 0.62,
      requires_clarification: true,
      clarification_question: `During which hours is ${label} unavailable? (e.g. 10–11, 11–12, after 11, or all day)`,
      parser_mode: 'fallback',
    };
  }

  return {
    rawMessage: text,
    disruption_type: disruptionType,
    resource_name: resourceName,
    start_time: timeInfo.start,
    end_time: timeInfo.end,
    reason: inferReason(text, disruptionType),
    confidence: timeInfo.isDefaultFullDay ? 0.91 : 0.95,
    requires_clarification: false,
    clarification_question: null,
    parser_mode: 'fallback',
  };
}
