# AlgoForge ⚡

A full-stack Data Structures and Algorithms (DSA) preparation studio built for serious interview prep—combining hierarchical problem sheets, true SM-2 spaced repetition, multi-platform telemetry, Socratic AI coaching, and live peer sprint rooms.

> **Architecture Deep-Dive:** Read [ARCHITECTURE.md](./ARCHITECTURE.md) for the layered backend design, security pipeline, BullMQ queues, Redis Lua caching, SSE event bus, and frontend design system.

---

## 🎯 Key Features

### Precision Workspace & Hierarchical Sheets (`/app/sheet`)
- **Flattened Virtualized Workbench:** Powered by `@tanstack/react-virtual` bound to a single scroll container, with drag-and-drop reordering (`@dnd-kit`), optimistic UI updates, and `Compact` / `Comfortable` density modes.
- **Rich Problem Metadata:** Track difficulty (`Basic`, `Easy`, `Medium`, `Hard`), platforms (LeetCode, Codeforces, GFG, AtCoder, CodeChef, CodeStudio, HackerRank, InterviewBit, Coding Ninjas), Big-O time/space complexity, algorithmic patterns, and company tags.
- **Global Command Palette (`Ctrl+K` / `⌘K`):** Jump across routes, launch problems directly in Practice Studio, or scroll to exact virtualized sheet rows.
- **Progress Reset & Trash Recovery:** Reset progress transactionally or soft-delete items with 30-day recovery, `Restore All`, and `Empty Trash`.

### Deep Practice Studio & True SM-2 Spaced Repetition (`/app/practice`, `/app/review`)
- **2-Pane Practice Studio:** Queue stepper (with `?pattern=` drill filtering), stopwatch & 25-minute Pomodoro timer, tabbed Markdown notes (`Approach`, `Edge Cases`, `Complexity`), attempt history timeline, and an embedded code scratchpad.
- **True SM-2 Scheduling:** Tracks `easeFactor`, `intervalDays`, `repetitions`, `lapses`, solve duration, hint penalties, and root-cause mistake tags (`CONCEPT_GAP`, `EDGE_CASE`, `IMPLEMENTATION_BUG`, `TLE`), paired with a 14-day workload forecast.
- **Keyboard-First Review Mode:** Press `Space` to reveal notes/takeaways and `1–5` to rate recall with live next-interval previews.

### AI Sheet Copilot, Study Coach & Stateful Socratic Tutor
- **Natural Language Sheet Agent (`/sheets/agent`):** Generate or refine curricula from company targets or job descriptions via Google Gemini with Zod schema validation and automatic heuristic fallback, previewed as an interactive action diff (`workspace`, `sheet`, or `replace`).
- **Stateful Socratic Hint Drawer:** Multi-turn `HintSession` that reads your live scratchpad code, avoids leaking full solutions, and integrates hint usage into SM-2 scheduling.
- **Adaptive Study Paths & Coach:** Multi-week `StudyPath` roadmaps with missed-day rebalancing, 24h cached daily coaching (`user:${id}:ai`), and a 1h refresh cooldown guard.
- **CSV / JSON Importer with Dedup Preview:** RFC 4180 parser with platform auto-detection (including Codeforces) and dry-run duplicate resolution (`skip | merge | replace`).

### Multi-Platform Telemetry, Real-Time SSE & Analytics (`/app/dashboard`, `/app/integrations`)
- **Decoupled Metric Architecture:** Sheet progress stays isolated to `/app/sheet`. Dashboard and Public Profile "Total Solved" aggregate strictly from linked coding platforms (LeetCode, Codeforces, CodeChef, GFG, AtCoder, GitHub).
- **Unified SSE Event Bus (`/api/v1/events/stream`):** BullMQ workers stream live job progress, platform sync updates, export readiness, and in-app notifications over Redis Pub/Sub with 5-minute `Last-Event-ID` replay.
- **SQL-Native Analytics:** PostgreSQL-aggregated activity heatmaps, ISO-week velocity charts, pattern-level weak-spot diagnostics, Interview Readiness score, and separate Solve vs. Revision streaks.
- **Resilient External Clients:** Per-host Redis token buckets, circuit breakers, and `Retry-After` jittered backoff.

### Contests, Study Groups, Live Sprint Rooms & Public Portfolios
- **Contest Tracker (`/app/contests`):** Live/upcoming spotlight, ratings strip, `.ics` calendar export, and opt-in contest reminders.
- **Study Groups & Live Rooms (`/app/groups`, `/app/rooms/:roomId`):** Difficulty-weighted multi-platform leaderboards (`7d`/`30d`/`All`, `Combined`/`Local`), weekly challenges, group activity feeds, and real-time WebSocket (`/ws/rooms`) timed mock sprint rooms.
- **Public Marketplace & Portfolios (`/discover`, `/u/:username`):** Public sheet discovery with selective topic cloning, shareable developer profiles with rating sparklines and pinned sheets, and embeddable GitHub README SVG badges (`GET /api/v1/users/:username/card.svg`).
- **Multi-Format Exports:** Async DB-backed exports in JSON, CSV, Markdown, and Anki formats.

---

## 🛠 Tech Stack

| Frontend | Backend | Infrastructure & Quality |
|---|---|---|
| React 19 + Vite 7 | Node.js 20 + Express 5 | PostgreSQL 16 (Prisma ORM + Raw SQL) |
| React Router 7 + TanStack Query 5 | TypeScript (Strict) + `@algoforge/shared` (Zod v4) | Redis 7 (Lua Tag Cache, Pub/Sub, Streams, Locks) |
| Zustand (`useUIStore`) | BullMQ (4 Queues + DLQ) + Standalone `worker.ts` | WebSockets (`ws` `/ws/rooms`) + Unified SSE |
| Tailwind CSS v4 (Precision Editorial Tokens) | Google Gemini (`@google/genai`) + Heuristic Fallback | Docker Compose + Multi-Stage Builds |
| `@tanstack/react-virtual` + `@dnd-kit` | JWT `HttpOnly` Rotation + CSRF + Rate Limiting | Vitest + Supertest + RTL + Playwright + GitHub Actions |

---

## 🚀 Quick Start (Docker)

```bash
git clone https://github.com/pulkitjaincs/AlgoForge.git
cd AlgoForge
cp server/.env.example server/.env
pnpm run docker:up
```
- Frontend (Nginx + `/api` & `/ws` proxy): `http://localhost:5173`
- Backend API: `http://localhost:3001`
- Postgres (`5432`) and Redis (`6379`) start automatically with healthchecks in `docker-compose.yml`.

---

## 💻 Manual Setup (Local Development)

**Prerequisites:** Node.js 20+, `pnpm@9.1.0`, PostgreSQL 16+, Redis 7+.

```bash
# 1. Install workspace dependencies
pnpm install

# 2. Build shared contracts and generate Prisma Client
pnpm --filter @algoforge/shared run build
pnpm --filter algoforge-server exec prisma generate

# 3. Configure server/.env (DATABASE_URL, REDIS_URL, JWT_SECRET, CSRF_SECRET, etc.) and migrate
pnpm --filter algoforge-server exec prisma migrate deploy

# 4. Start API + inline worker + Vite dev server
pnpm run dev
```

*(Optional)* Run the background worker as a separate process by setting `ENABLE_INLINE_WORKER=false` and running `pnpm --filter algoforge-server run worker:dev`.

---

## 📜 Available Scripts

| Command | Description |
|---|---|
| `pnpm run dev` | Starts Express backend and Vite frontend in parallel. |
| `pnpm run build` | Builds `@algoforge/shared`, `algoforge-server`, and `client` via Turborepo. |
| `pnpm run lint` | Runs ESLint across all workspace packages. |
| `pnpm run test` | Runs server and client Vitest suites. |
| `pnpm run test:coverage` | Runs all Vitest suites with V8 coverage reports. |
| `pnpm exec playwright test` | Runs end-to-end Playwright specs against live services. |
| `pnpm run docker:up` / `docker:down` | Starts or stops the full Docker Compose stack. |

---

## 🗺️ API Overview (`/api/v1`)

All responses use canonical envelopes: `{ "success": true, "data": ... }` and `{ "success": false, "error": "..." }`.

| Domain | Endpoints |
|---|---|
| **Auth & CSRF** | `GET /csrf-token`, `POST /auth/{register,login,logout,refresh}`, `GET /auth/me` |
| **Users & Profiles** | `PATCH /users/me/{profile,email,password,preferences}`, `GET /users/check-username`, `GET /users/:username/profile`, `GET /users/:username/card.svg` |
| **Topics & SubTopics** | `GET/POST /topics`, `PUT /topics/reorder`, `POST /topics/reset-progress`, `GET /topics/stats`, `PUT/DELETE /topics/:topicId`, `POST /topics/:topicId/subtopics`, `PUT/DELETE /subtopics/:subTopicId`, `PUT /topics/:topicId/subtopics/reorder` |
| **Questions** | `POST /topics/:topicId[/subtopics/:subTopicId]/questions`, `GET/PUT/DELETE /questions/:questionId`, `PATCH /questions/:questionId/{solved,star}`, `PUT /questions/:questionId/notes`, `PUT /questions/reorder`, `GET/POST /questions/:questionId/attempts` |
| **Practice & Review** | `GET /practice/daily`, `GET /review/queue`, `GET /review/stats`, `GET /review/forecast` |
| **Analytics** | `GET /analytics/{summary,heatmap,topic-mastery,weak-areas,velocity,diagnostics,readiness,streaks}` |
| **AI & Sheet Agent** | `GET /ai/coach`, `POST /ai/hint`, `POST /ai/paths/generate`, `GET /ai/paths/active`, `POST /ai/paths/:id/rebalance`, `POST /sheets/agent/{plan,apply}` |
| **Sheets & Import** | `GET /sheets`, `GET /sheets/my-sheets`, `GET /sheets/:id`, `POST /sheets/publish`, `POST /sheets/:id/clone`, `DELETE /sheets/:id`, `POST /sheets/import/preview` |
| **Integrations** | `GET/POST /integrations`, `DELETE /integrations/:platform`, `POST /integrations/sync`, `GET /integrations/sync/stream`, `GET /integrations/heatmap` |
| **Events & Jobs** | `GET /events/stream` (SSE), `GET /jobs`, `POST /jobs/:id/retry` |
| **Contests** | `GET /contests`, `GET /contests/ratings`, `GET /contests/reminders`, `POST/DELETE /contests/:contestId/remind` |
| **Groups & Rooms** | `GET/POST /groups`, `POST /groups/join`, `GET /groups/:id`, `DELETE /groups/:id/leave`, `GET /groups/:id/leaderboard`, `GET /groups/:id/feed`, `POST /groups/:id/challenges`, `POST /rooms`, `POST /rooms/{join,:code/join}`, `GET /rooms/:id`, `POST /rooms/:id/{start,solve}`, `WS /ws/rooms` |
| **Notifications, Export, Trash** | `GET /notifications`, `POST /notifications/{read,read-all}`, `POST /export`, `GET /export/{download,:id/download}`, `GET /trash`, `PATCH /trash/:id/restore`, `DELETE /trash/:id`, `POST /trash/{empty,restore-all}` |
| **Health & Metrics** | `GET /health`, `GET /health/live`, `GET /health/ready`, `GET /health/metrics` |

---

## 📝 License

MIT License — Created by Pulkit Jain.
