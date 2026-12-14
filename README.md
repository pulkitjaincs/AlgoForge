# AlgoForge

A full-stack Data Structures and Algorithms (DSA) interview preparation workspace built with TypeScript, Express 5, PostgreSQL, Redis, BullMQ, and React.

> **Architecture & Trade-Offs:** Read [ARCHITECTURE.md](./ARCHITECTURE.md) for backend engineering decisions, database indexing, async job processing, idempotency, and security boundaries.

---

## Core Capabilities

### Hierarchical Sheets & Practice Workspace (`/app/sheet`, `/app/practice`)
- **Virtualized Sheet View:** Flattened `Topic -> SubTopic -> Question` list rendered with `@tanstack/react-virtual` and optimistic React Query mutations.
- **Global Command Palette (`Ctrl+K` / `⌘K`):** Jump across routes or scroll directly to any question in the virtualized sheet.
- **Deep Practice Studio:** Stopwatch & Pomodoro timer, structured Markdown notes (`Approach`, `Edge Cases`, `Complexity`), Big-O complexity fields, mistake classification (`CONCEPT_GAP`, `EDGE_CASE`, `IMPLEMENTATION_BUG`, `TLE`), and attempt history.
- **30-Day Soft-Delete Trash:** Recover deleted topics/questions or purge them permanently.

### SM-2 Spaced Repetition (`/app/review`)
- **Adaptive Scheduling:** Tracks `easeFactor`, `intervalDays`, `repetitions`, `lapses`, solve duration, and hint penalties per problem.
- **14-Day Review Forecast:** Projects upcoming daily review workload from `nextReviewAt`.
- **Keyboard-Driven Recall:** Press `Space` to reveal notes and `1–5` to submit recall quality.

### Async Platform Sync, SSE & SQL Analytics (`/app/dashboard`, `/app/integrations`)
- **Platform Sync:** Integrates LeetCode (GraphQL), Codeforces (official JSON API), AtCoder, and GitHub via bounded-retry HTTP calls and a 2-queue BullMQ worker (`sync-queue`, `jobs-queue`).
- **Unified SSE Stream (`/api/v1/events/stream`):** Streams job progress, sync completion, export readiness, and in-app notifications over Redis Pub/Sub with a 5-minute `Last-Event-ID` replay buffer.
- **SQL-Native Analytics:** PostgreSQL aggregations (`DATE_TRUNC`, ISO-week `IYYY-Www`) for activity heatmaps, weekly velocity, pattern diagnostics, and separate Solve vs. Revision streaks.
- **Decoupled Metrics:** Sheet progress stays isolated to `/app/sheet`; Dashboard and Public Profile "Total Solved" compute strictly from linked coding platforms.

### Community Sheets, Contests & Study Groups
- **Public Marketplace (`/discover`) & Portfolios (`/u/:username`):** Publish sheets, selectively clone topics into your workspace, and share public profiles with rating sparklines and SVG badges.
- **Contest Tracker (`/app/contests`):** Aggregated upcoming/live contests with `.ics` export and reminders.
- **Study Groups (`/app/groups`):** Weighted leaderboards (`7d`/`30d`/`All`), weekly challenges, and group activity feeds.
- **AI Assistance (Optional):** Google Gemini integration (`fetch` + Zod validation with deterministic fallback) for sheet planning, daily study coaching, and Socratic hints (`CODE_LEAK_REGEX` guard).
- **Exports & Imports:** Async JSON, CSV, Markdown, and Anki exports plus RFC 4180 CSV/JSON import with duplicate dry-run resolution.

---

## Tech Stack

| Frontend | Backend | Data & Quality |
|---|---|---|
| React 19 + Vite 7 | Node.js 20+ + Express 5 | PostgreSQL 16 (Prisma 7 + `pg.Pool` + Raw SQL) |
| React Router 7 + TanStack Query 5 | Strict TypeScript + `@algoforge/shared` (Zod v4) | Redis 7 (`ioredis` JSON tag cache, Pub/Sub, BullMQ) |
| Zustand + Tailwind CSS v4 | BullMQ (2 Queues: `sync-queue`, `jobs-queue`) | Docker Compose + Multi-Stage Builds |
| `@tanstack/react-virtual` + Recharts | `HttpOnly` JWT Rotation + CSRF + Idempotency | Vitest + Supertest + Test DB/Redis Integration + Playwright |

---

## Quick Start (Docker)

```bash
git clone https://github.com/pulkitjaincs/AlgoForge.git
cd AlgoForge
cp server/.env.example server/.env
pnpm run docker:up
```

- Frontend (Nginx + `/api` proxy): `http://localhost:5173`
- Backend API: `http://localhost:3001`
- PostgreSQL (`5432`) and Redis (`6379`) start with healthchecks in `docker-compose.yml`.

---

## Local Development

**Prerequisites:** Node.js 20+, `pnpm@9.1.0`, PostgreSQL 16+, Redis 7+.

```bash
# 1. Install workspace dependencies
pnpm install

# 2. Build shared contracts and generate Prisma Client
pnpm --filter @algoforge/shared run build
pnpm --filter algoforge-server exec prisma generate

# 3. Configure server/.env and apply migrations
pnpm --filter algoforge-server exec prisma migrate deploy

# 4. Start API (with inline worker in dev) + Vite frontend
pnpm run dev
```

*(Optional)* Run the worker as a separate process by setting `ENABLE_INLINE_WORKER=false` and running `pnpm --filter algoforge-server run worker:dev`.

---

## Available Scripts

| Command | Description |
|---|---|
| `pnpm run dev` | Starts Express backend and Vite frontend in parallel. |
| `pnpm run build` | Builds `@algoforge/shared`, `algoforge-server`, and `client` via Turborepo. |
| `pnpm run lint` | Runs ESLint across all workspace packages. |
| `pnpm run test` | Runs server and client Vitest unit suites. |
| `pnpm --filter algoforge-server run test:integration` | Runs integration tests against live PostgreSQL + Redis (`DATABASE_URL` & `REDIS_URL`). |
| `pnpm --filter algoforge-server run benchmark` | Seeds sample data into PostgreSQL + Redis, runs `EXPLAIN (ANALYZE, BUFFERS)`, and measures cold DB vs. Redis hit latency. |
| `pnpm exec playwright test` | Runs Playwright E2E specs against live services. |

---

## API Overview (`/api/v1`)

All responses use `{ "success": true, "data": ... }` or `{ "success": false, "error": "..." }`.

| Domain | Endpoints |
|---|---|
| **Auth & CSRF** | `GET /csrf-token`, `POST /auth/{register,login,logout,refresh}`, `GET /auth/me` |
| **Users & Profiles** | `PATCH /users/me/{profile,email,password,preferences}`, `GET /users/check-username`, `GET /users/:username/profile`, `GET /users/:username/card.svg` |
| **Topics & SubTopics** | `GET/POST /topics`, `PUT /topics/reorder`, `POST /topics/reset-progress`, `GET /topics/stats`, `PUT/DELETE /topics/:topicId`, `POST /topics/:topicId/subtopics`, `PUT/DELETE /subtopics/:subTopicId`, `PUT /topics/:topicId/subtopics/reorder` |
| **Questions** | `POST /topics/:topicId[/subtopics/:subTopicId]/questions`, `GET/PUT/DELETE /questions/:questionId`, `PATCH /questions/:questionId/{solved,star}`, `PUT /questions/:questionId/notes`, `PUT /questions/reorder`, `GET/POST /questions/:questionId/attempts` |
| **Practice & Review** | `GET /practice/daily`, `GET /review/{queue,stats,forecast}` |
| **Analytics** | `GET /analytics/{summary,heatmap,topic-mastery,weak-areas,velocity,diagnostics,readiness,streaks}` |
| **AI & Sheet Agent** | `GET /ai/coach`, `POST /ai/hint`, `POST /ai/paths/generate`, `GET /ai/paths/active`, `POST /ai/paths/:id/rebalance`, `POST /sheets/agent/{plan,apply}` |
| **Sheets & Import** | `GET /sheets`, `GET /sheets/my-sheets`, `GET /sheets/:id`, `POST /sheets/publish`, `POST /sheets/:id/clone`, `DELETE /sheets/:id`, `POST /sheets/import/preview` |
| **Integrations** | `GET/POST /integrations`, `DELETE /integrations/:platform`, `POST /integrations/sync`, `GET /integrations/sync/stream`, `GET /integrations/heatmap` |
| **Events & Jobs** | `GET /events/stream` (SSE), `GET /jobs`, `POST /jobs/:id/retry` |
| **Contests & Groups** | `GET /contests`, `GET /contests/{ratings,reminders}`, `POST/DELETE /contests/:contestId/remind`, `GET/POST /groups`, `POST /groups/join`, `GET /groups/:id`, `DELETE /groups/:id/leave`, `GET /groups/:id/{leaderboard,feed}`, `POST /groups/:id/challenges` |
| **Export & Trash** | `POST /export`, `GET /export/{download,:id/download}`, `GET /trash`, `PATCH /trash/:id/restore`, `DELETE /trash/:id`, `POST /trash/{empty,restore-all}` |
| **Health** | `GET /health`, `GET /health/live`, `GET /health/ready` |

---

## License

MIT License — Created by Pulkit Jain.
