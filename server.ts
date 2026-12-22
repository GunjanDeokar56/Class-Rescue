import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { createInitialState } from './src/lib/seed';
import { fallbackParseDisruption } from './src/lib/parser';
import {
  applyProposalToState,
  generateIcsCalendar,
  generateRescueProposal,
  isResourceInAvailabilityWindow,
  validateWholeTimetable,
} from './src/lib/scheduler';
import type {
  AppSettings,
  AppState,
  DashboardResponse,
  DisruptionType,
  ParsedDisruption,
  RescueProposal,
  TimetableEntry,
} from './src/types/domain';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), '.data');
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const GEMINI_MODEL = 'gemini-helium';

const hasGeminiKey = Boolean(
  process.env.GEMINI_API_KEY &&
    process.env.GEMINI_API_KEY.trim().length > 0 &&
    !process.env.GEMINI_API_KEY.includes('MY_GEMINI_API_KEY')
);

const ai = hasGeminiKey
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

function loadState(): AppState {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as AppState;
      if (parsed && Array.isArray(parsed.currentTimetable) && parsed.version >= 1) {
        return parsed;
      }
    }
  } catch (err) {
    console.error('Failed to read persisted state, initializing fresh seed:', err);
  }
  const initial = createInitialState();
  saveState(initial);
  return initial;
}

function saveState(state: AppState): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to persist state:', err);
  }
}

let state: AppState = loadState();
let lastAiStatus: { connected: boolean; mode: 'gemini' | 'fallback'; lastError?: string } = {
  connected: hasGeminiKey,
  mode: hasGeminiKey ? 'gemini' : 'fallback',
};

const DISRUPTION_TYPES: DisruptionType[] = [
  'teacher_unavailable',
  'room_unavailable',
  'lab_unavailable',
  'equipment_failure',
];

function normalizeParsedTime(val: unknown): string | null {
  if (typeof val !== 'string' || !val.trim()) return null;
  const match = val.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number.parseInt(match[1], 10);
  const m = Number.parseInt(match[2], 10);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

async function parseWithGeminiOrFallback(
  rawMessage: string,
  currentState: AppState
): Promise<ParsedDisruption> {
  const fallback = fallbackParseDisruption(
    rawMessage,
    currentState.currentTimetable,
    currentState.resources
  );

  if (!ai) {
    lastAiStatus = { connected: false, mode: 'fallback' };
    return fallback;
  }

  const facultyList = Array.from(
    new Set([
      ...currentState.currentTimetable.map((t) => t.faculty),
      ...currentState.resources.filter((r) => r.kind === 'faculty').map((r) => r.name),
    ])
  );
  const roomList = Array.from(
    new Set([
      ...currentState.currentTimetable.map((t) => t.room),
      ...currentState.resources
        .filter((r) => r.kind === 'classroom' || r.kind === 'lab')
        .map((r) => r.name),
    ])
  );

  const systemInstruction = [
    'You are ClassRescue NLP parser for a college timetable rescue system.',
    'Extract structured disruption metadata from the coordinator message.',
    'Known faculty names: ' + facultyList.join(', '),
    'Known rooms and labs: ' + roomList.join(', '),
    'Daily schedule window: 10:00 to 13:00 (10-11, 11-12, 12-1).',
    'Rules:',
    '- Use exact 24-hour HH:mm format for start_time and end_time (e.g., "after 11" -> start_time "11:00", end_time "13:00"; "12 to 1" -> "12:00" to "13:00"; "today"/"all day"/"down" -> "10:00" to "13:00"; "afternoon" -> "12:00" to "13:00").',
    '- Canonicalize room numbers without "Room " prefix (e.g., "302", "301") and labs as "Lab 2", "Lab 1".',
    '- Canonicalize faculty surnames without "sir" or "madam" (e.g., "Patil", "Kulkarni").',
    '- If the resource or time window is missing or ambiguous, set requires_clarification to true and ask a concise clarification_question. NEVER guess.',
    '- Do NOT invent teachers, rooms, or classes.',
  ].join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      input: rawMessage,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            disruption_type: {
              type: 'string',
              enum: ['teacher_unavailable', 'room_unavailable', 'lab_unavailable', 'equipment_failure'],
              nullable: true,
            },
            resource_name: { type: 'string', nullable: true },
            start_time: { type: 'string', nullable: true },
            end_time: { type: 'string', nullable: true },
            reason: { type: 'string' },
            confidence: { type: 'number' },
            requires_clarification: { type: 'boolean' },
            clarification_question: { type: 'string', nullable: true },
          },
          required: [
            'reason',
            'confidence',
            'requires_clarification',
          ],
        },
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      throw new Error('Empty model response');
    }
    const parsed = JSON.parse(jsonText) as Partial<ParsedDisruption>;
    const validType =
      parsed.disruption_type && DISRUPTION_TYPES.includes(parsed.disruption_type)
        ? parsed.disruption_type
        : fallback.disruption_type;

    const startTime = normalizeParsedTime(parsed.start_time) ?? fallback.start_time;
    const endTime = normalizeParsedTime(parsed.end_time) ?? fallback.end_time;
    const resourceName =
      typeof parsed.resource_name === 'string' && parsed.resource_name.trim()
        ? parsed.resource_name.trim()
        : fallback.resource_name;

    const requiresClarification =
      Boolean(parsed.requires_clarification) || !validType || !resourceName || !startTime || !endTime;

    lastAiStatus = { connected: true, mode: 'gemini' };
    return {
      rawMessage: rawMessage.trim(),
      disruption_type: validType,
      resource_name: resourceName,
      start_time: startTime,
      end_time: endTime,
      reason: typeof parsed.reason === 'string' && parsed.reason.trim() ? parsed.reason.trim() : fallback.reason,
      confidence: typeof parsed.confidence === 'number' ? Math.max(0, Math.min(1, parsed.confidence)) : fallback.confidence,
      requires_clarification: requiresClarification,
      clarification_question: requiresClarification
        ? parsed.clarification_question ?? fallback.clarification_question ?? 'Please specify the affected resource and time window.'
        : null,
      parser_mode: 'gemini',
      model_used: GEMINI_MODEL,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown Gemini API error';
    console.warn('Gemini parser fallback triggered:', msg);
    lastAiStatus = { connected: false, mode: 'fallback', lastError: msg };
    return {
      ...fallback,
      warnings: ['AI parsing service unavailable — switched to deterministic parser fallback.'],
    };
  }
}

function buildDashboardResponse(currentState: AppState): DashboardResponse {
  const rescuedCount = currentState.currentTimetable.filter(
    (e) => e.status === 'rescued' || e.status === 'modified'
  ).length;
  const unresolvedCount = currentState.currentTimetable.filter(
    (e) => e.status === 'unresolved'
  ).length;
  const activeDisruptions = currentState.disruptions.length;

  const slots = [
    { start: '10:00', end: '11:00', label: '10–11' },
    { start: '11:00', end: '12:00', label: '11–12' },
    { start: '12:00', end: '13:00', label: '12–1' },
  ];

  const slotUtilization = slots.map((s) => {
    const entries = currentState.currentTimetable.filter(
      (e) => e.startTime === s.start && e.endTime === s.end
    );
    const availableFaculty = currentState.resources.filter(
      (r) => r.kind === 'faculty' && isResourceInAvailabilityWindow(r, s.start, s.end)
    ).length;
    const availableRooms = currentState.resources.filter(
      (r) =>
        (r.kind === 'classroom' || r.kind === 'lab') &&
        isResourceInAvailabilityWindow(r, s.start, s.end)
    ).length;

    return {
      slot: s.label,
      scheduled: entries.filter((e) => e.status === 'scheduled').length,
      rescued: entries.filter((e) => e.status === 'rescued' || e.status === 'modified').length,
      unresolved: entries.filter((e) => e.status === 'unresolved').length,
      availableFaculty,
      availableRooms,
    };
  });

  return {
    stats: {
      totalClassesToday: currentState.currentTimetable.length,
      activeDisruptions,
      classesRescued: rescuedCount,
      pendingResolutions: unresolvedCount,
    },
    timetablePreview: currentState.currentTimetable,
    recentDisruptions: currentState.disruptions.slice(0, 5),
    recentActivity: currentState.activity.slice(0, 8),
    slotUtilization,
    systemHealth: {
      status: unresolvedCount > 0 ? 'degraded' : 'operational',
      aiConnected: lastAiStatus.connected,
      aiMode: lastAiStatus.mode,
      modelName: GEMINI_MODEL,
      storageBackend: 'Persistent JSON Store (FastAPI-compatible schema)',
    },
    version: currentState.version,
    lastUpdated: currentState.lastUpdated,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // REST API Endpoints (FastAPI Contract)
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      aiConnected: lastAiStatus.connected,
      aiMode: lastAiStatus.mode,
      modelName: GEMINI_MODEL,
      version: state.version,
      lastUpdated: state.lastUpdated,
    });
  });

  app.get('/api/dashboard', (_req, res) => {
    res.json(buildDashboardResponse(state));
  });

  app.get('/api/timetable', (_req, res) => {
    const checks = validateWholeTimetable(
      state.currentTimetable,
      state.resources,
      state.restrictions
    );
    res.json({
      version: state.version,
      currentTimetable: state.currentTimetable,
      originalTimetable: state.originalTimetable,
      snapshots: state.snapshots,
      restrictions: state.restrictions,
      validationChecks: checks,
      lastUpdated: state.lastUpdated,
    });
  });

  app.put('/api/timetable/:id', (req, res) => {
    const id = req.params.id;
    const idx = state.currentTimetable.findIndex((e) => e.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Timetable entry not found' });
      return;
    }

    const { faculty, room, subject, isLab } = req.body as Partial<TimetableEntry>;
    const current = state.currentTimetable[idx];
    const nextFaculty = typeof faculty === 'string' && faculty.trim() ? faculty.trim() : current.faculty;
    const nextRoom = typeof room === 'string' && room.trim() ? room.trim() : current.room;
    const nextSubject = typeof subject === 'string' && subject.trim() ? subject.trim() : current.subject;
    const nextIsLab = typeof isLab === 'boolean' ? isLab : current.isLab;

    const noteParts: string[] = [];
    if (nextFaculty !== current.faculty) noteParts.push(`${current.faculty} → ${nextFaculty}`);
    if (nextRoom !== current.room) noteParts.push(`${current.room} → ${nextRoom}`);

    const now = new Date().toISOString();
    const nextVersion = state.version + 1;
    const updated: TimetableEntry = {
      ...current,
      faculty: nextFaculty,
      room: nextRoom,
      subject: nextSubject,
      isLab: nextIsLab,
      status: 'modified',
      originalFaculty: current.originalFaculty ?? current.faculty,
      originalRoom: current.originalRoom ?? current.room,
      changeNote: noteParts.length ? `Manual edit: ${noteParts.join(' · ')}` : current.changeNote ?? 'Manual edit',
      version: nextVersion,
    };

    const nextTimetable = [...state.currentTimetable];
    nextTimetable[idx] = updated;

    const checks = validateWholeTimetable(nextTimetable, state.resources, state.restrictions);

    state = {
      ...state,
      version: nextVersion,
      currentTimetable: nextTimetable,
      snapshots: [
        ...state.snapshots,
        {
          version: nextVersion,
          timestamp: now,
          label: `Manual edit: ${updated.className} ${updated.subject}`,
          entries: nextTimetable.map((e) => ({ ...e })),
        },
      ],
      activity: [
        {
          id: `act-edit-${Date.now()}`,
          timestamp: now,
          title: `Updated ${updated.className} ${updated.subject} (v${nextVersion})`,
          detail: updated.changeNote ?? 'Coordinator edited timetable entry.',
          kind: checks.every((c) => c.passed) ? ('info' as const) : ('warning' as const),
        },
        ...state.activity,
      ].slice(0, 25),
      lastUpdated: now,
    };
    saveState(state);

    res.json({
      entry: updated,
      version: state.version,
      validationChecks: checks,
      currentTimetable: state.currentTimetable,
    });
  });

  app.get('/api/resources', (_req, res) => {
    res.json({
      resources: state.resources,
      restrictions: state.restrictions,
    });
  });

  app.get('/api/disruptions', (_req, res) => {
    res.json({
      disruptions: state.disruptions,
      snapshots: state.snapshots,
      restrictions: state.restrictions,
    });
  });

  app.get('/api/notifications', (_req, res) => {
    res.json({
      notifications: state.notifications,
    });
  });

  app.post('/api/notifications/:id/dispatch', (req, res) => {
    const id = req.params.id;
    const idx = state.notifications.findIndex((n) => n.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Notification not found' });
      return;
    }
    const nextNotifications = [...state.notifications];
    nextNotifications[idx] = { ...nextNotifications[idx], status: 'queued' };
    state = { ...state, notifications: nextNotifications, lastUpdated: new Date().toISOString() };
    saveState(state);
    res.json({ notification: nextNotifications[idx] });
  });

  app.post('/api/disruptions/analyze', async (req, res) => {
    const { message } = req.body as { message?: string };
    if (!message || typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Please describe the disruption before analyzing.' });
      return;
    }

    const parsed = await parseWithGeminiOrFallback(message.trim(), state);
    if (parsed.requires_clarification) {
      res.json({ parsed, proposal: null });
      return;
    }

    const proposal = generateRescueProposal(state, parsed);
    res.json({ parsed, proposal });
  });

  app.post('/api/disruptions/resolve', (req, res) => {
    const { parsed } = req.body as { parsed?: ParsedDisruption };
    if (!parsed || !parsed.disruption_type || !parsed.resource_name || !parsed.start_time || !parsed.end_time) {
      res.status(400).json({ error: 'Structured disruption details are required.' });
      return;
    }
    const proposal = generateRescueProposal(state, parsed);
    res.json({ proposal });
  });

  app.post('/api/disruptions/apply', (req, res) => {
    const { proposal, overrides } = req.body as {
      proposal?: RescueProposal;
      overrides?: Record<string, { faculty: string; room: string }>;
    };

    if (!proposal || !proposal.disruption) {
      res.status(400).json({ error: 'A valid rescue proposal is required.' });
      return;
    }

    // Re-run deterministic proposal validation server-side against latest state before applying
    const verifiedProposal = generateRescueProposal(state, proposal.disruption);
    const { nextState, record, createdNotifications } = applyProposalToState(
      state,
      verifiedProposal,
      overrides
    );
    state = nextState;
    saveState(state);

    res.json({
      record,
      createdNotifications,
      stateVersion: state.version,
      currentTimetable: state.currentTimetable,
      dashboard: buildDashboardResponse(state),
    });
  });

  app.get('/api/settings', (_req, res) => {
    res.json({
      settings: state.settings,
      systemHealth: {
        aiConnected: lastAiStatus.connected,
        aiMode: lastAiStatus.mode,
        modelName: GEMINI_MODEL,
      },
    });
  });

  app.put('/api/settings', (req, res) => {
    const updates = req.body as Partial<AppSettings>;
    state = {
      ...state,
      settings: {
        ...state.settings,
        ...updates,
      },
      lastUpdated: new Date().toISOString(),
    };
    saveState(state);
    res.json({ settings: state.settings });
  });

  app.get('/api/calendar.ics', (_req, res) => {
    const ics = generateIcsCalendar(state.currentTimetable, state.settings.institutionName);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="classrescue-timetable.ics"');
    res.send(ics);
  });

  app.post('/api/reset', (_req, res) => {
    state = createInitialState();
    saveState(state);
    res.json({
      ok: true,
      version: state.version,
      dashboard: buildDashboardResponse(state),
    });
  });

  // Dev Vite Middleware or Production Static Dist
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ClassRescue server listening on http://localhost:${PORT} (AI mode: ${lastAiStatus.mode})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ClassRescue server:', err);
  process.exit(1);
});
