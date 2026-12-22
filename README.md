# ClassRescue — Smart Timetable Rescue System

**When schedules break, we bring them back.**  
Built for **AIgnite 2026 Hackathon** by ACES, Department of Computer Engineering, JSPM's RSCOE, Pune.

ClassRescue is a college timetable operations dashboard that detects natural-language disruptions, identifies impacted sessions, computes valid replacement faculty or rooms using a **deterministic scheduling & constraint validation engine**, supports sequential multi-disruption recovery, updates schedules safely only after coordinator approval, exports standard `.ics` university calendar feeds, and generates concise student and lecturer notices.

---

## Architecture

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Recharts
- **Backend API (`server.ts`):** Express server providing the full REST API contract with persistent JSON storage (`.data/state.json`) and Vite dev middleware
- **AI Natural-Language Parser:** Server-side `@google/genai` Interactions API (`gemini-helium`) using structured JSON schema output — paired with a deterministic fallback parser when the API is unavailable
- **Deterministic Engine (`src/lib/scheduler.ts`):** Pure TypeScript module (zero AI involvement in conflict validation) verifying all 5 hard constraints:
  1. Teacher Conflict
  2. Class Conflict
  3. Room Conflict
  4. Lab Requirement (labs can never be assigned to ordinary classrooms)
  5. Resource Availability (only declared free windows are eligible)
- **Swappable API Layer (`src/services/api.ts`):** Configure `VITE_API_BASE_URL` to connect directly to a Python FastAPI + SQLAlchemy backend without rewriting the frontend.

---

## REST API Contract (FastAPI Compatible)

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service health and AI parser mode |
| `GET` | `/api/dashboard` | KPI stats, timetable preview, capacity chart data |
| `GET` | `/api/timetable` | Current schedule, baseline v1, snapshots, constraint checks |
| `PUT` | `/api/timetable/:id` | Manual timetable edit with immediate re-validation |
| `GET` | `/api/resources` | Verified faculty, classroom, and lab availability |
| `GET` | `/api/disruptions` | Sequential disruption history and snapshots |
| `POST` | `/api/disruptions/analyze` | Parse natural-language message & generate proposal |
| `POST` | `/api/disruptions/resolve` | Re-run deterministic solver for structured input |
| `POST` | `/api/disruptions/apply` | Approve proposal, bump schedule version, draft notices |
| `GET` | `/api/notifications` | Student, lecturer, and escalation notices |
| `POST` | `/api/notifications/:id/dispatch` | Queue a notice in preview delivery log |
| `GET` | `/api/calendar.ics` | Download RFC 5545 iCalendar feed for Google/Outlook/ERP |
| `POST` | `/api/reset` | Reset state back to initial published timetable (v1) |

---

## Environment Setup

Copy `.env.example` to `.env`:

```env
GEMINI_API_KEY="your-gemini-api-key"
APP_URL="http://localhost:3000"
```

Install & run:

```bash
npm install
npm run dev
```

Run deterministic scheduler unit tests:

```bash
npx --yes tsx --test src/lib/scheduler.test.ts
```

---

## Hackathon Demonstration Scenarios

1. **Demo 1 — Faculty Leave:**
   Enter `"Patil sir is on leave after 11."` → Detects `SY-B DSA (11–12)`, assigns `Deshmukh` (free 11–1, lower daily load than Joshi), preserves `Room 302`, passes all 5 checks, updates timetable to `v2`, and generates student + lecturer notices.
2. **Demo 2 — Sequential Lab Failure (Honest No-Solution Handling):**
   Enter `"Lab 2 PCs are down today."` → Evaluates against updated `v2` schedule (preserving `Deshmukh`), identifies `SY-A DBMS Lab (11–12)`, rejects `Lab 1` (free 12–1 only) and `Room 303` (classroom only), notes `Kulkarni` is only free 12–1, and honestly reports no valid replacement exists instead of inventing one.
3. **Demo 3 — Room Maintenance:**
   Enter `"Room 302 is unavailable from 12 to 1."` → Shifts `SY-B Maths` to `Room 303` while preserving `Joshi`.
4. **Demo 4 — Zero Impact Restriction:**
   Enter `"Kulkarni sir is unavailable from 12 onwards."` → Reports zero affected classes and records the restriction for future disruptions.
