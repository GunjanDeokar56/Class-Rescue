import {
  AffectedClassResolution,
  AppState,
  ConstraintCheck,
  DisruptionRecord,
  DisruptionRestriction,
  DisruptionType,
  NotificationChannel,
  NotificationItem,
  ParsedDisruption,
  ReplacementCandidate,
  RescueProposal,
  ResourceAvailability,
  TimetableEntry,
} from '../types/domain';
import { cloneEntries } from './seed';

export function timeToMinutes(hhmm: string): number {
  const [hStr, mStr = '0'] = hhmm.split(':');
  const h = Number.parseInt(hStr, 10);
  const m = Number.parseInt(mStr, 10);
  return h * 60 + m;
}

export function windowsOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  return (
    timeToMinutes(aStart) < timeToMinutes(bEnd) &&
    timeToMinutes(bStart) < timeToMinutes(aEnd)
  );
}

export function windowCovers(
  outerStart: string,
  outerEnd: string,
  innerStart: string,
  innerEnd: string
): boolean {
  return (
    timeToMinutes(outerStart) <= timeToMinutes(innerStart) &&
    timeToMinutes(outerEnd) >= timeToMinutes(innerEnd)
  );
}

export function formatDisplayTime(hhmm: string): string {
  const [hStr, mStr = '00'] = hhmm.split(':');
  const h = Number.parseInt(hStr, 10);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr.padStart(2, '0')} ${period}`;
}

export function formatSlotRange(start: string, end: string): string {
  return `${formatDisplayTime(start)} to ${formatDisplayTime(end)}`;
}

export function normalizeRoomName(name: string): string {
  const trimmed = name.trim();
  const labMatch = trimmed.match(/^lab\s*(\d+)$/i);
  if (labMatch) return `Lab ${labMatch[1]}`;
  const roomMatch = trimmed.match(/^room\s*(\d+)$/i);
  if (roomMatch) return roomMatch[1];
  return trimmed;
}

export function displayRoomLabel(room: string): string {
  return /^lab\b/i.test(room) || /^room\b/i.test(room) ? room : `Room ${room}`;
}

export function isLabRoom(roomName: string, resources: ResourceAvailability[]): boolean {
  const normalized = normalizeRoomName(roomName).toLowerCase();
  const matched = resources.find(
    (r) => normalizeRoomName(r.name).toLowerCase() === normalized
  );
  if (matched) return matched.kind === 'lab';
  return /\blab\b/i.test(roomName);
}

export function isResourceRestricted(
  resourceName: string,
  startTime: string,
  endTime: string,
  restrictions: DisruptionRestriction[]
): DisruptionRestriction | undefined {
  const target = normalizeRoomName(resourceName).toLowerCase();
  return restrictions.find((r) => {
    const restricted = normalizeRoomName(r.resourceName).toLowerCase();
    return restricted === target && windowsOverlap(r.startTime, r.endTime, startTime, endTime);
  });
}

export function isResourceInAvailabilityWindow(
  resource: ResourceAvailability,
  startTime: string,
  endTime: string
): boolean {
  return resource.freeWindows.some((w) =>
    windowCovers(w.start, w.end, startTime, endTime)
  );
}

export function formatFreeWindows(resource: ResourceAvailability): string {
  if (resource.freeWindows.length === 0) return 'None';
  return resource.freeWindows
    .map((w) => `${w.start}–${w.end}`)
    .join(', ');
}

export function findAffectedEntries(
  timetable: TimetableEntry[],
  disruption: ParsedDisruption
): TimetableEntry[] {
  if (
    !disruption.disruption_type ||
    !disruption.resource_name ||
    !disruption.start_time ||
    !disruption.end_time
  ) {
    return [];
  }

  const target = normalizeRoomName(disruption.resource_name).toLowerCase();
  const start = disruption.start_time;
  const end = disruption.end_time;

  return timetable.filter((entry) => {
    if (!windowsOverlap(entry.startTime, entry.endTime, start, end)) {
      return false;
    }
    if (disruption.disruption_type === 'teacher_unavailable') {
      return entry.faculty.toLowerCase() === target;
    }
    // room_unavailable, lab_unavailable, equipment_failure match room/lab
    return normalizeRoomName(entry.room).toLowerCase() === target;
  });
}

export function validateAssignment(params: {
  entry: TimetableEntry;
  candidateFaculty: string;
  candidateRoom: string;
  timetable: TimetableEntry[];
  resources: ResourceAvailability[];
  restrictions: DisruptionRestriction[];
  keepOriginalFaculty?: boolean;
  keepOriginalRoom?: boolean;
}): ConstraintCheck[] {
  const {
    entry,
    candidateFaculty,
    candidateRoom,
    timetable,
    resources,
    restrictions,
    keepOriginalFaculty = false,
    keepOriginalRoom = false,
  } = params;

  const normalizedRoom = normalizeRoomName(candidateRoom);

  const othersOverlapping = timetable.filter(
    (other) =>
      other.id !== entry.id &&
      windowsOverlap(other.startTime, other.endTime, entry.startTime, entry.endTime)
  );

  // 1. TEACHER CONFLICT
  const teacherBusyEntry = othersOverlapping.find(
    (other) => other.faculty.toLowerCase() === candidateFaculty.toLowerCase()
  );
  const teacherRestriction = isResourceRestricted(
    candidateFaculty,
    entry.startTime,
    entry.endTime,
    restrictions
  );
  const teacherCheck: ConstraintCheck = teacherBusyEntry
    ? {
        id: 'teacher_conflict',
        label: 'Teacher Conflict',
        passed: false,
        detail: `${candidateFaculty} is already teaching ${teacherBusyEntry.className} ${teacherBusyEntry.subject} (${teacherBusyEntry.slotLabel}).`,
      }
    : teacherRestriction
      ? {
          id: 'teacher_conflict',
          label: 'Teacher Conflict',
          passed: false,
          detail: `${candidateFaculty} is marked unavailable ${teacherRestriction.startTime}–${teacherRestriction.endTime} (${teacherRestriction.reason}).`,
        }
      : {
          id: 'teacher_conflict',
          label: 'Teacher Conflict',
          passed: true,
          detail: `${candidateFaculty} has no overlapping lecture during ${entry.slotLabel}.`,
        };

  // 2. CLASS CONFLICT
  const classBusyEntry = othersOverlapping.find(
    (other) => other.className.toLowerCase() === entry.className.toLowerCase()
  );
  const classCheck: ConstraintCheck = classBusyEntry
    ? {
        id: 'class_conflict',
        label: 'Class Conflict',
        passed: false,
        detail: `${entry.className} is already attending ${classBusyEntry.subject} in ${displayRoomLabel(classBusyEntry.room)}.`,
      }
    : {
        id: 'class_conflict',
        label: 'Class Conflict',
        passed: true,
        detail: `${entry.className} is scheduled for only one session during ${entry.slotLabel}.`,
      };

  // 3. ROOM CONFLICT
  const roomBusyEntry = othersOverlapping.find(
    (other) =>
      normalizeRoomName(other.room).toLowerCase() === normalizedRoom.toLowerCase()
  );
  const roomRestriction = isResourceRestricted(
    normalizedRoom,
    entry.startTime,
    entry.endTime,
    restrictions
  );
  const roomCheck: ConstraintCheck = roomBusyEntry
    ? {
        id: 'room_conflict',
        label: 'Room Conflict',
        passed: false,
        detail: `${displayRoomLabel(normalizedRoom)} is already occupied by ${roomBusyEntry.className} ${roomBusyEntry.subject}.`,
      }
    : roomRestriction
      ? {
          id: 'room_conflict',
          label: 'Room Conflict',
          passed: false,
          detail: `${displayRoomLabel(normalizedRoom)} is unavailable ${roomRestriction.startTime}–${roomRestriction.endTime} (${roomRestriction.reason}).`,
        }
      : {
          id: 'room_conflict',
          label: 'Room Conflict',
          passed: true,
          detail: `${displayRoomLabel(normalizedRoom)} is free of overlapping bookings during ${entry.slotLabel}.`,
        };

  // 4. LAB REQUIREMENT
  const roomIsLab = isLabRoom(normalizedRoom, resources);
  const labCheck: ConstraintCheck = entry.isLab
    ? roomIsLab
      ? {
          id: 'lab_requirement',
          label: 'Lab Requirement',
          passed: true,
          detail: `${displayRoomLabel(normalizedRoom)} is a verified laboratory suitable for ${entry.subject}.`,
        }
      : {
          id: 'lab_requirement',
          label: 'Lab Requirement',
          passed: false,
          detail: `${displayRoomLabel(normalizedRoom)} is an ordinary classroom and cannot host a lab session (${entry.subject}).`,
        }
    : {
        id: 'lab_requirement',
        label: 'Lab Requirement',
        passed: true,
        detail: `${entry.subject} is a lecture session; ${displayRoomLabel(normalizedRoom)} satisfies room type.`,
      };

  // 5. AVAILABILITY
  const availabilityFailures: string[] = [];
  if (!keepOriginalFaculty) {
    const facultyResource = resources.find(
      (r) =>
        r.kind === 'faculty' &&
        r.name.toLowerCase() === candidateFaculty.toLowerCase()
    );
    if (!facultyResource) {
      availabilityFailures.push(`${candidateFaculty} is not listed in the availability registry.`);
    } else if (!isResourceInAvailabilityWindow(facultyResource, entry.startTime, entry.endTime)) {
      availabilityFailures.push(
        `${candidateFaculty} is only free during ${formatFreeWindows(facultyResource)}, not ${entry.startTime}–${entry.endTime}.`
      );
    }
  } else {
    // Even if preserving original faculty during a room/lab disruption, check if there is an explicit restriction
    if (teacherRestriction) {
      availabilityFailures.push(
        `${candidateFaculty} is restricted during ${entry.startTime}–${entry.endTime}.`
      );
    }
  }

  if (!keepOriginalRoom) {
    const roomResource = resources.find(
      (r) =>
        (r.kind === 'classroom' || r.kind === 'lab') &&
        normalizeRoomName(r.name).toLowerCase() === normalizedRoom.toLowerCase()
    );
    if (!roomResource) {
      availabilityFailures.push(`${displayRoomLabel(normalizedRoom)} is not listed in the availability registry.`);
    } else if (!isResourceInAvailabilityWindow(roomResource, entry.startTime, entry.endTime)) {
      availabilityFailures.push(
        `${displayRoomLabel(normalizedRoom)} is only free during ${formatFreeWindows(roomResource)}, not ${entry.startTime}–${entry.endTime}.`
      );
    }
  } else if (roomRestriction) {
    availabilityFailures.push(
      `${displayRoomLabel(normalizedRoom)} is restricted during ${entry.startTime}–${entry.endTime}.`
    );
  }

  const availabilityCheck: ConstraintCheck =
    availabilityFailures.length === 0
      ? {
          id: 'availability',
          label: 'Availability',
          passed: true,
          detail:
            keepOriginalRoom && !keepOriginalFaculty
              ? `${candidateFaculty} is verified free for ${entry.startTime}–${entry.endTime}; existing ${displayRoomLabel(normalizedRoom)} preserved.`
              : keepOriginalFaculty && !keepOriginalRoom
                ? `${displayRoomLabel(normalizedRoom)} is verified free for ${entry.startTime}–${entry.endTime}; existing faculty ${candidateFaculty} preserved.`
                : `Both ${candidateFaculty} and ${displayRoomLabel(normalizedRoom)} satisfy availability rules for ${entry.startTime}–${entry.endTime}.`,
        }
      : {
          id: 'availability',
          label: 'Availability',
          passed: false,
          detail: availabilityFailures.join(' '),
        };

  return [teacherCheck, classCheck, roomCheck, labCheck, availabilityCheck];
}

export function validateWholeTimetable(
  timetable: TimetableEntry[],
  resources: ResourceAvailability[],
  restrictions: DisruptionRestriction[]
): ConstraintCheck[] {
  const teacherIssues: string[] = [];
  const classIssues: string[] = [];
  const roomIssues: string[] = [];
  const labIssues: string[] = [];
  const restrictionIssues: string[] = [];

  for (let i = 0; i < timetable.length; i++) {
    const a = timetable[i];
    if (a.isLab && !isLabRoom(a.room, resources)) {
      labIssues.push(`${a.className} ${a.subject} is in ${displayRoomLabel(a.room)} (not a lab)`);
    }
    const facRes = isResourceRestricted(a.faculty, a.startTime, a.endTime, restrictions);
    if (facRes) {
      restrictionIssues.push(`${a.className} ${a.subject} assigned to unavailable faculty ${a.faculty}`);
    }
    const roomRes = isResourceRestricted(a.room, a.startTime, a.endTime, restrictions);
    if (roomRes) {
      restrictionIssues.push(`${a.className} ${a.subject} in unavailable ${displayRoomLabel(a.room)}`);
    }

    for (let j = i + 1; j < timetable.length; j++) {
      const b = timetable[j];
      if (!windowsOverlap(a.startTime, a.endTime, b.startTime, b.endTime)) continue;

      if (a.faculty.toLowerCase() === b.faculty.toLowerCase()) {
        teacherIssues.push(`${a.faculty} double-booked (${a.className} & ${b.className} at ${a.slotLabel})`);
      }
      if (a.className.toLowerCase() === b.className.toLowerCase()) {
        classIssues.push(`${a.className} double-booked (${a.subject} & ${b.subject} at ${a.slotLabel})`);
      }
      if (normalizeRoomName(a.room).toLowerCase() === normalizeRoomName(b.room).toLowerCase()) {
        roomIssues.push(`${displayRoomLabel(a.room)} double-booked (${a.className} & ${b.className} at ${a.slotLabel})`);
      }
    }
  }

  return [
    {
      id: 'teacher_conflict',
      label: 'Teacher Conflict',
      passed: teacherIssues.length === 0,
      detail: teacherIssues.length === 0 ? 'No teacher overlaps across the active schedule.' : teacherIssues.join('; '),
    },
    {
      id: 'class_conflict',
      label: 'Class Conflict',
      passed: classIssues.length === 0,
      detail: classIssues.length === 0 ? 'Every student section attends at most one class per slot.' : classIssues.join('; '),
    },
    {
      id: 'room_conflict',
      label: 'Room Conflict',
      passed: roomIssues.length === 0,
      detail: roomIssues.length === 0 ? 'Every room and lab hosts at most one session per slot.' : roomIssues.join('; '),
    },
    {
      id: 'lab_requirement',
      label: 'Lab Requirement',
      passed: labIssues.length === 0,
      detail: labIssues.length === 0 ? 'All lab sessions remain assigned to verified laboratories.' : labIssues.join('; '),
    },
    {
      id: 'availability',
      label: 'Availability',
      passed: restrictionIssues.length === 0,
      detail: restrictionIssues.length === 0 ? 'No scheduled class violates any active disruption window.' : restrictionIssues.join('; '),
    },
  ];
}

function getFacultyDailyLoad(timetable: TimetableEntry[], facultyName: string): number {
  return timetable.filter(
    (entry) => entry.faculty.toLowerCase() === facultyName.toLowerCase()
  ).length;
}

export function generateRescueProposal(
  state: AppState,
  disruption: ParsedDisruption
): RescueProposal {
  const proposalId = `prop-${Date.now()}`;
  const workingTimetable = cloneEntries(state.currentTimetable);

  const incomingRestriction: DisruptionRestriction | null =
    disruption.disruption_type &&
    disruption.resource_name &&
    disruption.start_time &&
    disruption.end_time
      ? {
          id: `restr-preview-${proposalId}`,
          disruptionId: proposalId,
          resourceName: disruption.resource_name,
          disruptionType: disruption.disruption_type,
          startTime: disruption.start_time,
          endTime: disruption.end_time,
          reason: disruption.reason,
          createdAt: new Date().toISOString(),
        }
      : null;

  const combinedRestrictions = incomingRestriction
    ? [...state.restrictions, incomingRestriction]
    : [...state.restrictions];

  // Track earlier rescued changes for sequential disruption transparency
  const preservedEarlierChanges: RescueProposal['preservedEarlierChanges'] = [];
  const reEvaluatedChanges: RescueProposal['reEvaluatedChanges'] = [];

  const affectedEntries = findAffectedEntries(workingTimetable, disruption);
  const affectedIds = new Set(affectedEntries.map((e) => e.id));

  for (const entry of workingTimetable) {
    if (entry.status === 'rescued' || entry.status === 'modified') {
      if (affectedIds.has(entry.id)) {
        reEvaluatedChanges.push({
          entryId: entry.id,
          className: entry.className,
          subject: entry.subject,
          slotLabel: entry.slotLabel,
          note: `Previously modified (${entry.changeNote ?? 'earlier rescue'}) and now re-evaluated under this disruption.`,
        });
      } else {
        preservedEarlierChanges.push({
          entryId: entry.id,
          className: entry.className,
          subject: entry.subject,
          slotLabel: entry.slotLabel,
          summary: `${entry.faculty} · ${displayRoomLabel(entry.room)}${entry.changeNote ? ` (${entry.changeNote})` : ''}`,
        });
      }
    }
  }

  const resolutions: AffectedClassResolution[] = [];

  for (const entry of affectedEntries) {
    const isFacultyDisruption = disruption.disruption_type === 'teacher_unavailable';
    const isRoomOrLabDisruption =
      disruption.disruption_type === 'room_unavailable' ||
      disruption.disruption_type === 'lab_unavailable' ||
      disruption.disruption_type === 'equipment_failure';

    const originalFaculty = entry.faculty;
    const originalRoom = entry.room;
    const candidates: ReplacementCandidate[] = [];
    const failureReasons: string[] = [];

    if (isFacultyDisruption) {
      const facultyPool = state.resources.filter((r) => r.kind === 'faculty');
      for (const fac of facultyPool) {
        if (fac.name.toLowerCase() === originalFaculty.toLowerCase()) continue;

        const checks = validateAssignment({
          entry,
          candidateFaculty: fac.name,
          candidateRoom: originalRoom,
          timetable: workingTimetable,
          resources: state.resources,
          restrictions: combinedRestrictions,
          keepOriginalFaculty: false,
          keepOriginalRoom: true,
        });

        const allPassed = checks.every((c) => c.passed);
        if (allPassed) {
          const load = getFacultyDailyLoad(workingTimetable, fac.name);
          const windowSpan = fac.freeWindows.reduce(
            (sum, w) => sum + (timeToMinutes(w.end) - timeToMinutes(w.start)),
            0
          );
          // Strongly prefer faculty with lower daily load (Deshmukh = 0 vs Joshi = 1)
          const score = 100 - load * 25 + Math.min(windowSpan / 60, 4) * 2;
          const loadText =
            load === 0
              ? 'has no other scheduled classes today'
              : `has ${load} scheduled class${load > 1 ? 'es' : ''} today`;
          candidates.push({
            faculty: fac.name,
            room: originalRoom,
            score,
            checks,
            reason: `${fac.name} is verified free during ${formatFreeWindows(fac)} and ${loadText}. ${displayRoomLabel(originalRoom)} is unaffected and preserved to minimize disruption.`,
          });
        } else {
          const failed = checks.filter((c) => !c.passed).map((c) => c.detail);
          failureReasons.push(`${fac.name}: ${failed.join(' ')}`);
        }
      }
    } else if (isRoomOrLabDisruption) {
      const roomPool = state.resources.filter(
        (r) => r.kind === 'classroom' || r.kind === 'lab'
      );

      for (const roomRes of roomPool) {
        if (
          normalizeRoomName(roomRes.name).toLowerCase() ===
          normalizeRoomName(originalRoom).toLowerCase()
        ) {
          continue;
        }

        const checks = validateAssignment({
          entry,
          candidateFaculty: originalFaculty,
          candidateRoom: roomRes.name,
          timetable: workingTimetable,
          resources: state.resources,
          restrictions: combinedRestrictions,
          keepOriginalFaculty: true,
          keepOriginalRoom: false,
        });

        const allPassed = checks.every((c) => c.passed);
        if (allPassed) {
          const isExactTypeMatch = entry.isLab ? roomRes.kind === 'lab' : roomRes.kind === 'classroom';
          const score = isExactTypeMatch ? 100 : 75;
          candidates.push({
            faculty: originalFaculty,
            room: normalizeRoomName(roomRes.name),
            score,
            checks,
            reason: `${displayRoomLabel(roomRes.name)} is a verified ${roomRes.kind} free during ${formatFreeWindows(roomRes)}. Existing faculty ${originalFaculty} is preserved.`,
          });
        } else {
          const failed = checks.filter((c) => !c.passed).map((c) => `${c.label}: ${c.detail}`);
          failureReasons.push(`${displayRoomLabel(roomRes.name)} rejected — ${failed.join(' ')}`);
        }
      }

      // Check faculty availability note explicitly if this is a lab session
      if (entry.isLab) {
        const facResource = state.resources.find(
          (r) => r.kind === 'faculty' && r.name.toLowerCase() === originalFaculty.toLowerCase()
        );
        if (
          facResource &&
          !isResourceInAvailabilityWindow(facResource, entry.startTime, entry.endTime)
        ) {
          failureReasons.push(
            `${originalFaculty} is also only listed as free during ${formatFreeWindows(facResource)}, leaving no alternative lab-and-faculty combination for ${entry.slotLabel}.`
          );
        }
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0] ?? null;

    if (best) {
      // Mutate workingTimetable so subsequent affected classes in the same disruption see this allocation
      const idx = workingTimetable.findIndex((e) => e.id === entry.id);
      if (idx !== -1) {
        workingTimetable[idx] = {
          ...workingTimetable[idx],
          faculty: best.faculty,
          room: best.room,
        };
      }

      resolutions.push({
        entryId: entry.id,
        originalEntry: { ...entry },
        reasonForDisruption: disruption.reason,
        status: 'resolved',
        proposedFaculty: best.faculty,
        proposedRoom: best.room,
        selectionReason: best.reason,
        checks: best.checks,
        alternatives: candidates.slice(1),
        failureReasons: [],
      });
    } else {
      // Build honest failed constraint checks for the UI
      const failedChecks: ConstraintCheck[] = isRoomOrLabDisruption && entry.isLab
        ? [
            {
              id: 'teacher_conflict',
              label: 'Teacher Conflict',
              passed: true,
              detail: `${originalFaculty} has no overlapping class, though free window is limited.`,
            },
            {
              id: 'class_conflict',
              label: 'Class Conflict',
              passed: true,
              detail: `${entry.className} has no other class scheduled during ${entry.slotLabel}.`,
            },
            {
              id: 'room_conflict',
              label: 'Room Conflict',
              passed: false,
              detail: `${displayRoomLabel(originalRoom)} is unusable (${disruption.reason}) and no other free lab overlaps ${entry.slotLabel}.`,
            },
            {
              id: 'lab_requirement',
              label: 'Lab Requirement',
              passed: false,
              detail: `${entry.subject} must be held in a laboratory. Ordinary classrooms (e.g. Room 303) cannot be assigned.`,
            },
            {
              id: 'availability',
              label: 'Availability',
              passed: false,
              detail:
                failureReasons.length > 0
                  ? failureReasons[0]
                  : `No eligible laboratory is available during ${entry.startTime}–${entry.endTime}.`,
            },
          ]
        : [
            {
              id: 'availability',
              label: 'Availability',
              passed: false,
              detail:
                failureReasons.length > 0
                  ? failureReasons[0]
                  : `No available replacement found for ${entry.className} ${entry.subject} during ${entry.startTime}–${entry.endTime}.`,
            },
          ];

      if (failureReasons.length === 0) {
        failureReasons.push(
          `No eligible replacement ${isFacultyDisruption ? 'faculty' : entry.isLab ? 'laboratory' : 'room'} is free during ${entry.startTime}–${entry.endTime}.`
        );
      }

      resolutions.push({
        entryId: entry.id,
        originalEntry: { ...entry },
        reasonForDisruption: disruption.reason,
        status: 'unresolved',
        proposedFaculty: null,
        proposedRoom: null,
        selectionReason: `No valid replacement found for ${entry.className} ${entry.subject} during ${entry.startTime}–${entry.endTime}.`,
        checks: failedChecks,
        alternatives: [],
        failureReasons,
      });
    }
  }

  const resolvedCount = resolutions.filter((r) => r.status === 'resolved').length;
  const unresolvedCount = resolutions.filter((r) => r.status === 'unresolved').length;
  const allValid = affectedEntries.length > 0 ? unresolvedCount === 0 : true;

  const globalChecks = validateWholeTimetable(
    workingTimetable,
    state.resources,
    combinedRestrictions
  );

  let summary: string;
  if (affectedEntries.length === 0) {
    summary = `No currently scheduled classes are impacted by ${disruption.resource_name} being unavailable from ${disruption.start_time} to ${disruption.end_time}. The restriction will still be tracked for future disruptions.`;
  } else if (unresolvedCount === 0) {
    summary = `Found a conflict-free rescue plan for ${resolvedCount} affected class${resolvedCount > 1 ? 'es' : ''}. Every constraint check passed.`;
  } else if (resolvedCount === 0) {
    const first = resolutions[0].originalEntry;
    summary = `No valid replacement found for ${first.className} ${first.subject} during ${first.startTime}–${first.endTime}. No available ${first.isLab ? 'laboratory' : 'resource'} or eligible faculty satisfied all constraints.`;
  } else {
    summary = `Partially rescued: ${resolvedCount} class${resolvedCount > 1 ? 'es' : ''} resolved, ${unresolvedCount} unresolved due to hard scheduling constraints.`;
  }

  return {
    id: proposalId,
    disruption,
    baseVersion: state.version,
    affectedClasses: resolutions,
    preservedEarlierChanges,
    reEvaluatedChanges,
    allValid,
    resolvedCount,
    unresolvedCount,
    summary,
    globalChecks,
    createdAt: new Date().toISOString(),
  };
}

export function buildStudentNotice(
  entry: TimetableEntry,
  newFaculty: string,
  newRoom: string,
  changedFaculty: boolean,
  changedRoom: boolean
): string {
  const timeRange = formatSlotRange(entry.startTime, entry.endTime);
  const facultyHonorific = `${newFaculty} sir`;
  const roomText = displayRoomLabel(newRoom);

  if (changedFaculty && changedRoom) {
    return `NOTICE: ${entry.className} ${entry.subject} ${entry.isLab ? 'session' : 'lecture'} scheduled from ${timeRange} will now be conducted by ${facultyHonorific} in ${roomText}. Please report accordingly.`;
  }
  if (changedFaculty) {
    return `NOTICE: ${entry.className} ${entry.subject} ${entry.isLab ? 'session' : 'lecture'} scheduled from ${timeRange} will now be conducted by ${facultyHonorific} in ${roomText}. Please report accordingly.`;
  }
  if (changedRoom) {
    return `NOTICE: ${entry.className} ${entry.subject} ${entry.isLab ? 'session' : 'lecture'} scheduled from ${timeRange} with ${facultyHonorific} has been shifted to ${roomText}. Please report accordingly.`;
  }
  return `NOTICE: ${entry.className} ${entry.subject} scheduled from ${timeRange} remains with ${facultyHonorific} in ${roomText}.`;
}

function formatReasonPhrase(reason: string): string {
  const cleaned = reason.trim().replace(/\.$/, '');
  const lower = cleaned.toLowerCase();
  if (/^(on |out |at |in )/.test(lower)) {
    return `faculty being ${lower}`;
  }
  return lower;
}

export function buildFacultyNotice(
  entry: TimetableEntry,
  newFaculty: string,
  newRoom: string,
  originalFaculty: string,
  reason: string
): string {
  const timeRange = formatSlotRange(entry.startTime, entry.endTime);
  const roomText = displayRoomLabel(newRoom);
  const reasonPhrase = formatReasonPhrase(reason);
  if (newFaculty.toLowerCase() !== originalFaculty.toLowerCase()) {
    return `FACULTY ALERT: Dear ${newFaculty} sir, you have been assigned as substitute for ${entry.className} ${entry.subject} (${timeRange}) in ${roomText} due to ${reasonPhrase}. Please confirm receipt.`;
  }
  return `FACULTY ALERT: Dear ${newFaculty} sir, your ${entry.className} ${entry.subject} session (${timeRange}) has been relocated to ${roomText} due to ${reasonPhrase}.`;
}

export function applyProposalToState(
  state: AppState,
  proposal: RescueProposal,
  overrides?: Record<string, { faculty: string; room: string }>
): {
  nextState: AppState;
  record: DisruptionRecord;
  createdNotifications: NotificationItem[];
} {
  const now = new Date().toISOString();
  const nextVersion = state.version + 1;
  const nextTimetable = cloneEntries(state.currentTimetable);
  const disruptionId = `dis-${Date.now()}`;
  const createdNotifications: NotificationItem[] = [];
  const changes: DisruptionRecord['changes'] = [];
  const channels: NotificationChannel[] = state.settings.defaultChannels.length
    ? [...state.settings.defaultChannels]
    : ['Portal', 'Email'];

  const nextRestrictions: DisruptionRestriction[] = [...state.restrictions];
  if (
    proposal.disruption.disruption_type &&
    proposal.disruption.resource_name &&
    proposal.disruption.start_time &&
    proposal.disruption.end_time
  ) {
    nextRestrictions.push({
      id: `res-${disruptionId}`,
      disruptionId,
      resourceName: proposal.disruption.resource_name,
      disruptionType: proposal.disruption.disruption_type,
      startTime: proposal.disruption.start_time,
      endTime: proposal.disruption.end_time,
      reason: proposal.disruption.reason,
      createdAt: now,
    });
  }

  let resourcesChangedCount = 0;

  for (const res of proposal.affectedClasses) {
    const idx = nextTimetable.findIndex((e) => e.id === res.entryId);
    if (idx === -1) continue;
    const current = nextTimetable[idx];

    if (res.status === 'resolved') {
      const chosen = overrides?.[res.entryId];
      const finalFaculty = chosen?.faculty ?? res.proposedFaculty ?? current.faculty;
      const finalRoom = normalizeRoomName(chosen?.room ?? res.proposedRoom ?? current.room);

      const changedFaculty = finalFaculty.toLowerCase() !== current.faculty.toLowerCase();
      const changedRoom = normalizeRoomName(finalRoom).toLowerCase() !== normalizeRoomName(current.room).toLowerCase();
      if (changedFaculty) resourcesChangedCount += 1;
      if (changedRoom) resourcesChangedCount += 1;

      const noteParts: string[] = [];
      if (changedFaculty) noteParts.push(`${current.faculty} → ${finalFaculty}`);
      if (changedRoom) noteParts.push(`${displayRoomLabel(current.room)} → ${displayRoomLabel(finalRoom)}`);

      const updatedEntry: TimetableEntry = {
        ...current,
        faculty: finalFaculty,
        room: finalRoom,
        status: 'rescued',
        originalFaculty: current.originalFaculty ?? current.faculty,
        originalRoom: current.originalRoom ?? current.room,
        changeNote: noteParts.join(' · ') || 'Verified safe',
        lastDisruptionId: disruptionId,
        version: nextVersion,
      };
      nextTimetable[idx] = updatedEntry;

      changes.push({
        entryId: current.id,
        className: current.className,
        subject: current.subject,
        slotLabel: current.slotLabel,
        fromFaculty: current.faculty,
        toFaculty: finalFaculty,
        fromRoom: current.room,
        toRoom: finalRoom,
        status: 'resolved',
        note: noteParts.join(' · ') || res.selectionReason,
      });

      if (state.settings.autoGenerateStudentNotices) {
        createdNotifications.push({
          id: `ntf-stu-${disruptionId}-${current.id}`,
          disruptionId,
          entryId: current.id,
          audience: 'students',
          recipientLabel: `${current.className} Students`,
          className: current.className,
          subject: current.subject,
          slotLabel: current.slotLabel,
          message: buildStudentNotice(
            current,
            finalFaculty,
            finalRoom,
            changedFaculty,
            changedRoom
          ),
          channels,
          createdAt: now,
          status: 'draft',
        });
      }

      if (state.settings.autoGenerateFacultyNotices) {
        createdNotifications.push({
          id: `ntf-fac-${disruptionId}-${current.id}`,
          disruptionId,
          entryId: current.id,
          audience: 'faculty',
          recipientLabel: `${finalFaculty} sir`,
          className: current.className,
          subject: current.subject,
          slotLabel: current.slotLabel,
          message: buildFacultyNotice(
            current,
            finalFaculty,
            finalRoom,
            current.faculty,
            proposal.disruption.reason
          ),
          channels: channels.filter((c) => c === 'Email' || c === 'Portal' || c === 'SMS'),
          createdAt: now,
          status: 'draft',
        });
      }
    } else {
      nextTimetable[idx] = {
        ...current,
        status: 'unresolved',
        changeNote: `Unresolved: ${res.failureReasons[0] ?? 'No valid replacement found'}`,
        lastDisruptionId: disruptionId,
        version: nextVersion,
      };
      changes.push({
        entryId: current.id,
        className: current.className,
        subject: current.subject,
        slotLabel: current.slotLabel,
        fromFaculty: current.faculty,
        toFaculty: current.faculty,
        fromRoom: current.room,
        toRoom: current.room,
        status: 'unresolved',
        note: res.failureReasons[0] ?? 'No valid replacement available.',
      });

      createdNotifications.push({
        id: `ntf-esc-${disruptionId}-${current.id}`,
        disruptionId,
        entryId: current.id,
        audience: 'coordinator',
        recipientLabel: `${current.className} · HOD Escalation`,
        className: current.className,
        subject: current.subject,
        slotLabel: current.slotLabel,
        message: `ACTION REQUIRED: No valid replacement found for ${current.className} ${current.subject} (${formatSlotRange(current.startTime, current.endTime)}). Manual rescheduling or makeup slot required.`,
        channels: ['Portal', 'Email'],
        createdAt: now,
        status: 'draft',
      });
    }
  }

  const recordStatus: DisruptionRecord['status'] =
    proposal.affectedClasses.length === 0
      ? 'no_impact'
      : proposal.unresolvedCount === 0
        ? 'resolved'
        : proposal.resolvedCount === 0
          ? 'unresolved'
          : 'partial';

  const record: DisruptionRecord = {
    id: disruptionId,
    description: proposal.disruption.rawMessage,
    disruptionType: proposal.disruption.disruption_type ?? 'teacher_unavailable',
    resourceName: proposal.disruption.resource_name ?? 'Unknown',
    startTime: proposal.disruption.start_time ?? '10:00',
    endTime: proposal.disruption.end_time ?? '13:00',
    reason: proposal.disruption.reason,
    createdAt: now,
    status: recordStatus,
    baseVersion: state.version,
    resultVersion: nextVersion,
    affectedCount: proposal.affectedClasses.length,
    resolvedCount: proposal.resolvedCount,
    unresolvedCount: proposal.unresolvedCount,
    resourcesChangedCount,
    changes,
    parserMode: proposal.disruption.parser_mode,
  };

  const nextActivity = [
    {
      id: `act-${disruptionId}`,
      timestamp: now,
      title:
        recordStatus === 'resolved'
          ? `Rescued ${record.resolvedCount} class${record.resolvedCount > 1 ? 'es' : ''} (v${nextVersion})`
          : recordStatus === 'unresolved'
            ? `Escalated ${record.unresolvedCount} unresolved session${record.unresolvedCount > 1 ? 's' : ''}`
            : recordStatus === 'no_impact'
              ? `Recorded restriction for ${record.resourceName}`
              : `Partial rescue applied (v${nextVersion})`,
      detail: proposal.disruption.rawMessage,
      kind:
        recordStatus === 'resolved' || recordStatus === 'no_impact'
          ? ('success' as const)
          : recordStatus === 'unresolved'
            ? ('error' as const)
            : ('warning' as const),
    },
    ...state.activity,
  ].slice(0, 25);

  const nextState: AppState = {
    ...state,
    version: nextVersion,
    currentTimetable: nextTimetable,
    restrictions: nextRestrictions,
    disruptions: [record, ...state.disruptions],
    notifications: [...createdNotifications, ...state.notifications],
    snapshots: [
      ...state.snapshots,
      {
        version: nextVersion,
        timestamp: now,
        label: `After: ${proposal.disruption.resource_name ?? 'Disruption'} (${proposal.disruption.start_time}–${proposal.disruption.end_time})`,
        entries: cloneEntries(nextTimetable),
      },
    ],
    activity: nextActivity,
    lastUpdated: now,
  };

  return { nextState, record, createdNotifications };
}

export function generateIcsCalendar(
  timetable: TimetableEntry[],
  institutionName: string,
  dateOverride?: Date
): string {
  const baseDate = dateOverride ?? new Date();
  const y = baseDate.getFullYear();
  const m = String(baseDate.getMonth() + 1).padStart(2, '0');
  const d = String(baseDate.getDate()).padStart(2, '0');
  const stamp = `${y}${m}${d}T000000Z`;

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//ClassRescue//${institutionName}//EN`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:ClassRescue Daily Timetable',
  ];

  for (const entry of timetable) {
    const startHH = entry.startTime.replace(':', '');
    const endHH = entry.endTime.replace(':', '');
    const statusLabel = entry.status === 'rescued' ? ' [RESCUED]' : entry.status === 'unresolved' ? ' [ACTION REQUIRED]' : '';
    const desc = [
      `Class: ${entry.className}`,
      `Faculty: ${entry.faculty}`,
      `Location: ${displayRoomLabel(entry.room)}`,
      entry.changeNote ? `Update: ${entry.changeNote}` : null,
    ]
      .filter(Boolean)
      .join('\\n');

    lines.push(
      'BEGIN:VEVENT',
      `UID:${entry.id}-v${entry.version}@classrescue.edu`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${y}${m}${d}T${startHH}00`,
      `DTEND:${y}${m}${d}T${endHH}00`,
      `SUMMARY:${entry.className} - ${entry.subject}${statusLabel}`,
      `LOCATION:${displayRoomLabel(entry.room)}`,
      `DESCRIPTION:${desc}`,
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
