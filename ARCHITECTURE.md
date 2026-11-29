# AlgoForge Architecture

AlgoForge is a full-stack Data Structures and Algorithms (DSA) preparation studio. This document outlines the system architecture, security pipeline, asynchronous event-driven infrastructure, database design, and frontend architecture.

---

## 1. High-Level System Overview

```mermaid
%%{init: {'theme': 'dark', 'themeVariables': {'fontFamily': 'Inter, system-ui, sans-serif', 'fontSize': '13px', 'darkMode': true, 'background': '#0d1117', 'primaryColor': '#161b22', 'primaryBorderColor': '#30363d', 'primaryTextColor': '#e6edf3', 'lineColor': '#8b949e', 'edgeLabelBackground': '#0d1117'}}}%%
flowchart TD
    classDef client fill:#0c192c,stroke:#3b82f6,stroke-width:2px,color:#f0f6fc
    classDef gateway fill:#161b22,stroke:#60a5fa,stroke-width:1.5px,color:#e6edf3
    classDef worker fill:#0d2d2a,stroke:#14b8a6,stroke-width:1.5px,color:#ccfbf1
    classDef store fill:#1e1b4b,stroke:#818cf8,stroke-width:1.5px,color:#e0e7ff
    classDef external fill:#271a0c,stroke:#f59e0b,stroke-width:1.5px,color:#fef3c7

    subgraph ClientTier["1. Client Tier (Vercel / SPA)"]
        Client["React 19 + Vite 7 + TanStack Query 5 + Zustand"]:::client
    end

    subgraph Gateway["2. API & Real-Time Gateway (Express 5 / Node 20)"]
        API["REST API (/api/v1) + Auth / CSRF / Zod"]:::gateway
        SSE["Unified SSE Bus (/api/v1/events/stream)"]:::gateway
        WS["Study Rooms WS (/ws/rooms)"]:::gateway
    end

    subgraph Async["3. Distributed Workers & Resilience"]
        Queues["BullMQ (sync / mutation / export / maintenance / dlq)"]:::worker
        Worker["Worker Pool (server/src/worker.ts)"]:::worker
        HttpClient["ExternalHttpClient (Token Bucket + Circuit Breaker)"]:::worker
    end

    subgraph Data["4. Persistence & Cache"]
        DB[("PostgreSQL 16 + Prisma 7")]:::store
        Redis[("Redis 7 (Brotli + Lua Tags + Pub/Sub)")]:::store
    end

    subgraph External["5. Upstream Providers"]
        Ext["LeetCode / Codeforces / CodeChef / GFG / AtCoder / GitHub / Gemini"]:::external
    end

    style ClientTier fill:#0d1117,stroke:#30363d,color:#93c5fd
    style Gateway fill:#0d1117,stroke:#30363d,color:#93c5fd
    style Async fill:#0d1117,stroke:#30363d,color:#5eead4
    style Data fill:#0d1117,stroke:#30363d,color:#a5b4fc
    style External fill:#0d1117,stroke:#30363d,color:#fcd34d

    Client <-->|"HTTPS JSON + CSRF"| API
    Client <-->|"SSE (Last-Event-ID)"| SSE
    Client <-->|"WebSocket"| WS

    API <-->|"Prisma + pg.Pool"| DB
    API <-->|"Lua Tags + Locks"| Redis
    API -->|"Deterministic jobId"| Queues

    Queues -->|"Consume"| Worker
    Worker <-->|"Prisma Transactions"| DB
    Worker -->|"Publish Typed Events"| Redis
    Redis -->|"Pub/Sub"| SSE
    Redis -->|"Pub/Sub"| WS

    API --> HttpClient
    Worker --> HttpClient
    HttpClient <-->|"Rate-Limited + Retry"| Ext
```

### Real-Time Async Job & SSE Event Lifecycle

```mermaid
%%{init: {'theme': 'dark', 'themeVariables': {'fontFamily': 'Inter, system-ui, sans-serif', 'fontSize': '13px', 'darkMode': true, 'background': '#0d1117', 'actorBkg': '#161b22', 'actorBorder': '#3b82f6', 'actorTextColor': '#f0f6fc', 'actorLineColor': '#30363d', 'signalColor': '#e6edf3', 'signalTextColor': '#e6edf3', 'labelBoxBkgColor': '#161b22', 'labelBoxBorderColor': '#30363d', 'labelTextColor': '#e6edf3', 'loopTextColor': '#5eead4', 'activationBkgColor': '#1f2937', 'activationBorderColor': '#60a5fa'}}}%%
sequenceDiagram
    autonumber
    actor User as Browser (React Query)
    participant API as Express 5 API
    participant Q as BullMQ + BackgroundJob
    participant W as Worker (platformSync / dataExport)
    participant R as Redis (Pub/Sub + 5m Replay)

    User->>API: POST /api/v1/integrations/sync
    API->>Q: Enqueue sync-queue (deterministic jobId)
    API-->>User: 202 Accepted { jobId }
    User->>R: EventSource GET /api/v1/events/stream
    loop Per-Platform Progress
        W->>R: Publish sync:progress + cache.invalidateTag()
        R-->>User: SSE frame (id, data)
    end
    W->>Q: Mark BackgroundJob COMPLETED
    W->>R: Publish sync:complete / export:ready
    R-->>User: SSE frame -> QueryClient.invalidateQueries()
```

---

## 2. Monorepo & Layered Backend Architecture

| Package / Layer | Responsibility | Technologies |
|---|---|---|
| **`packages/shared` (`@algoforge/shared`)** | Single source of truth for Zod v4 schemas, enums, SSE event types, and TypeScript interfaces. | TypeScript, Zod `^4.4.3` |
| **`server/src/routes`** | Versioned `/api/v1` endpoints, rate limiters, auth guards, and Zod param/query/body validation. | Express 5 Router |
| **`server/src/middleware`** | Logging, metrics, security headers, sanitization, auth projection, CSRF, validation, error handling. | Helmet, Pino, `csrf-csrf`, JWT |
| **`server/src/controllers`** | Thin HTTP adapters enforcing canonical `{ success: true, data }` / `{ success: false, error }` envelopes. | Express 5 |
| **`server/src/services`** | Pure domain logic (SM-2, AI coach/agent, analytics, study rooms, exports, platform adapters). | TypeScript |
| **`server/src/repositories`** | Data access layer using Prisma `.select` projections, `$transaction`, and SQL-native analytics. | Prisma ORM, `pg.Pool`, PostgreSQL |
| **`server/src/workers` & `ws`** | Isolated BullMQ queues, standalone worker entrypoint, and `/ws/rooms` real-time sprint server. | BullMQ, `ws`, Redis Pub/Sub |

---

## 3. Authentication, Security & Validation Pipeline

AlgoForge enforces stateless JWT access + rotating refresh tokens in `HttpOnly` cookies, bound to CSRF protection and strict input validation.

### Express 5 Middleware Order (`server/src/app.ts`)
1. **`requestId` & `requestLogger` (Pino)** — Assigns trace IDs early and redacts `cookie`, `authorization`, `set-cookie`, `password`, `currentPassword`, `newPassword`, and `accessToken` (excludes `/health/live`).
2. **`metricsMiddleware`** — Records HTTP request counts and duration histograms for Prometheus exposition.
3. **`helmet()` & Multi-Origin CORS** — Security headers + allowlist (`CLIENT_URL`, `localhost:5173`, `127.0.0.1:5173`, `CORS_ORIGINS`).
4. **`compression()`** — Skips SSE streams (`text/event-stream`) to prevent frame buffering.
5. **`express.json()` & `cookieParser()`** — Parses payloads and `HttpOnly` cookies (malformed JSON `SyntaxError` maps to `400`).
6. **`sanitize()`** — Recursively strips `$` keys, `__proto__`, and null bytes across `body`, `params`, and Express 5 read-only `query`.
7. **`doubleCsrfProtection`** — Binds CSRF tokens to `req.cookies['token']` with a dedicated `CSRF_SECRET` (separate from `JWT_SECRET`).
8. **`HybridRedisStore` Rate Limiters** — Redis Lua-backed limiters with per-limiter `MemoryStore` fallback; `loginLimiter` keys on `ip + sha256(email)` and `publishLimiter`/`analyticsLimiter` key on `req.user.id`.
9. **Route-Level `protect` / `optionalAuth` & `validate`** — `protect` caches a sanitized `AuthUser` projection (`AUTH_USER_SELECT`, never `password`) under `user:${userId}:session`, handles `TokenExpiredError` before `JsonWebTokenError`, and `validate` safely stores parsed query data on `res.locals.validated` for Express 5 compatibility.
10. **Centralized `errorHandler` & Sentry** — `Sentry.setupExpressErrorHandler(app)` + mapped `ZodError` (`400`), `SyntaxError` (`400`), `P2002` (`409`), `P2003` (`400`), `P2023` (`400`), `P2025` (`404`), and `AppError`.

### Session Integrity & Authorization Guards
- **Transactional Token Family Rotation (`rotateToken`)**: Runs `findUnique` + `updateMany({ isRevoked: false })` inside `prisma.$transaction`. Reuse of a revoked token invalidates the entire token family.
- **Credential Hygiene**: Email lookups are trimmed/lowercased (`mode: 'insensitive'`); `updateEmail` requires `currentPassword`; `updatePassword` revokes all refresh tokens and session caches; `logout` revokes the active token family and clears session cache.
- **IDOR Prevention**: `reorderQuestions` verifies ownership of every ID in `orderedIds` and scopes the raw SQL `UPDATE` by `userId` and active `deletedAt IS NULL` parent records.

---

## 4. Caching, External HTTP Resilience & Observability

### Redis Caching (`server/src/utils/cache.ts`)
- **Brotli Compression**: Compresses cached JSON payloads with `zlib.brotliCompress`.
- **Atomic Lua Tag Invalidation**: `invalidateTag` executes `INVALIDATE_TAG_LUA` (`SMEMBERS` + `keyPrefix`-aware chunked `DEL` + `DEL tagKey`). `setWithTag` uses `SET_TAG_MAX_TTL_LUA` (`max(PTTL, ttlMs)`) so short-lived 300s analytics keys never truncate 24h AI Coach tags (`user:${userId}:ai`).
- **Stampede Protection**: `getOrSet` coalesces concurrent in-process misses via a `Map<string, Promise>`, coordinates distributed locks (`SET NX PX`), and supports stale-while-revalidate.
- **Granular Tags**: `user:${id}:session`, `user:${id}:topics`, `user:${id}:analytics`, `user:${id}:ai`, `user:${id}:review`, `user:${id}:integrations`, `user:${id}:profile`, `user:${id}:notifications`.

### External HTTP Resilience (`server/src/utils/httpClient.ts`)
- Shared `ExternalHttpClient` wraps all 6 platform adapters (LeetCode, Codeforces, CodeChef, GFG, AtCoder, GitHub), contest feeds, and Gemini calls with:
  - Per-host Redis token-bucket rate limiting.
  - Redis-backed circuit breakers (`CLOSED | OPEN | HALF_OPEN`).
  - Jittered exponential backoff honoring `Retry-After` headers and strict `AbortController` timeouts.

### Health & Metrics (`server/src/routes/health.routes.ts`)
- `GET /api/v1/health/live` — Instant liveness probe for Render/Docker and client cold-start pre-warming.
- `GET /api/v1/health/ready` — Verifies PostgreSQL (`SELECT 1`), Redis (`PING`), and `worker:heartbeat`.
- `GET /api/v1/health/metrics` — Token-guarded Prometheus text exposition (`http_requests_total`, `http_request_duration_ms`, `cache_hits_total`, `cache_misses_total`, `external_api_errors_total`, `jobs_processed_total`).

---

## 5. Asynchronous Workers, Unified SSE & WebSockets

```
server/src/
├── worker.ts                   ← Standalone BullMQ worker entrypoint (ENABLE_INLINE_WORKER toggle in dev)
├── ws/rooms.ts                 ← Authenticated WebSocket server (/ws/rooms) for Study Rooms
└── workers/
    ├── queues.ts               ← syncQueue, mutationQueue, exportQueue, maintenanceQueue, dlqQueue
    ├── index.ts                ← 4-queue worker pool, DLQ routing, 30s heartbeat, repeatable crons
    └── processors/
        ├── platformSync.ts     ← Multi-platform sync + RatingHistory + SSE progress/completion
        ├── sheetClone.ts       ← Batched createMany + post-commit cloneCount increment
        ├── dataExport.ts       ← DB-backed DataExport generation (JSON, CSV, Markdown, Anki)
        ├── contestRefresh.ts   ← Periodic contest feed refresh
        ├── contestReminder.ts  ← Opt-in 24h/1h contest notification dispatcher
        ├── syncScheduler.ts    ← Automated 6h background sync for active users
        ├── trashPurge.ts       ← Daily purge of items soft-deleted > 30 days
        └── tokenCleanup.ts     ← Daily cleanup of expired/revoked refresh tokens
```

- **Job Ledger (`BackgroundJob`)**: Enqueued jobs record deterministic `jobId`s (`sync:${userId}:${platform}`, `clone:${userId}:${sheetId}`, `export:${userId}`), progress updates, failure diagnostics, and retry support (`GET /api/v1/jobs`, `POST /api/v1/jobs/:id/retry`). Failure notifications fire only on the final retry attempt.
- **Unified SSE Event Bus (`GET /api/v1/events/stream`)**: Backed by Redis Pub/Sub (`user:${userId}:events`) with a 5-minute replay buffer honoring `Last-Event-ID`. Workers and notifications publish `sync:progress`, `sync:complete`, `clone:complete`, `export:ready`, `notification:new`, and `job:update` events—eliminating 60s notification polling and blocking sync HTTP connections.

---

## 6. Database Engineering & Data Model (PostgreSQL + Prisma)

- **Denormalized Ownership & Partial Indexes**: `Question.userId` FK eliminates multi-hop `Topic`/`SubTopic` joins on review queues, stats, and analytics. Migration `20261129133000_overhaul_baseline_and_features` adds partial composite indexes (`WHERE "deletedAt" IS NULL`) and configures `pg.Pool` with `statement_timeout: 10000`.
- **SQL-Native Analytics (`analytics.repository.ts`)**: `DATE_TRUNC('day', ...)` heatmaps, ISO-week (`IYYY-Www`) velocity aggregations, pattern diagnostics, readiness scoring, and SQL `ORDER BY RANDOM()` exploration run directly in PostgreSQL.
- **True SM-2 & Deep Practice Columns**: `Question` stores `easeFactor`, `intervalDays`, `repetitions`, `lapses`, `lastConfidence`, `timeComplexity`, `spaceComplexity`, and `patternTags`; `QuestionAttempt` stores `durationSeconds`, `hintsUsed`, `mistakeType`, `timeComplexity`, `spaceComplexity`, `codeSnapshot`, `language`, and `isRevision`.
- **Extended Domain Tables**: `BackgroundJob`, `ContestReminder`, `StudyPath`, `HintSession`, `StudyRoom`, `StudyRoomParticipant`, `GroupChallenge`, `GroupActivity`, `RatingHistory`, and `DataExport`.

### Core Curriculum, SM-2 & AI Learning
```mermaid
%%{init: {'theme': 'dark', 'themeVariables': {'fontFamily': 'Inter, system-ui, sans-serif', 'fontSize': '12px', 'darkMode': true, 'background': '#0d1117', 'primaryColor': '#161b22', 'primaryBorderColor': '#3b82f6', 'primaryTextColor': '#e6edf3', 'lineColor': '#8b949e', 'attributeBackgroundColorOdd': '#0d1117', 'attributeBackgroundColorEven': '#161b22'}}}%%
erDiagram
    User ||--o{ Topic : owns
    User ||--o{ Question : owns
    Topic ||--o{ SubTopic : contains
    Topic ||--o{ Question : contains
    SubTopic ||--o{ Question : contains
    Question ||--o{ QuestionAttempt : logs
    User ||--o{ QuestionAttempt : makes
    Question ||--o{ QuestionTag : tagged
    Tag ||--o{ QuestionTag : labels
    User ||--o{ StudyPath : follows
    User ||--o{ HintSession : opens

    User {
        string id PK
        string email UK
        string username UK
        string timezone
        int solveStreak
        int revisionStreak
    }
    Topic {
        string id PK
        string userId FK
        string title
        int order
        datetime deletedAt
    }
    SubTopic {
        string id PK
        string topicId FK
        string title
        int order
        datetime deletedAt
    }
    Question {
        string id PK
        string userId FK
        string topicId FK
        string subTopicId FK
        string difficulty
        float easeFactor
        int intervalDays
        int repetitions
        datetime nextReviewAt
    }
    QuestionAttempt {
        string id PK
        string questionId FK
        string userId FK
        int confidence
        int hintsUsed
        string mistakeType
        boolean isRevision
    }
    Tag {
        string id PK
        string name UK
        string category
    }
    StudyPath {
        string id PK
        string userId FK
        string targetRole
        json milestones
        string status
    }
    HintSession {
        string id PK
        string userId FK
        string questionId FK
        int maxLevelReached
        json messages
    }
```

### Social, Integrations & Async Telemetry
```mermaid
%%{init: {'theme': 'dark', 'themeVariables': {'fontFamily': 'Inter, system-ui, sans-serif', 'fontSize': '12px', 'darkMode': true, 'background': '#0d1117', 'primaryColor': '#161b22', 'primaryBorderColor': '#14b8a6', 'primaryTextColor': '#e6edf3', 'lineColor': '#8b949e', 'attributeBackgroundColorOdd': '#0d1117', 'attributeBackgroundColorEven': '#161b22'}}}%%
erDiagram
    User ||--o{ RefreshToken : authenticates
    User ||--o{ Sheet : publishes
    User ||--o{ GroupMember : joins
    Group ||--o{ GroupMember : has
    Group ||--o{ GroupChallenge : runs
    Group ||--o{ GroupActivity : logs
    Group ||--o{ StudyRoom : hosts
    StudyRoom ||--o{ StudyRoomParticipant : tracks
    User ||--o{ PlatformIntegration : links
    PlatformIntegration ||--o{ RatingHistory : records
    User ||--o{ Notification : receives
    User ||--o{ BackgroundJob : enqueues
    User ||--o{ ContestReminder : sets
    User ||--o{ DataExport : downloads

    RefreshToken {
        string id PK
        string userId FK
        string family
        boolean isRevoked
        datetime expiresAt
    }
    Sheet {
        string id PK
        string authorId FK
        string title
        boolean isPublic
        int cloneCount
    }
    Group {
        string id PK
        string name
        string inviteCode UK
    }
    StudyRoom {
        string id PK
        string groupId FK
        string inviteCode UK
        string status
        datetime endsAt
    }
    PlatformIntegration {
        string id PK
        string userId FK
        string platform
        int solvedCount
        int rating
        string syncStatus
    }
    RatingHistory {
        string id PK
        string integrationId FK
        string contestName
        int rating
        datetime recordedAt
    }
    BackgroundJob {
        string id PK
        string userId FK
        string queue
        string status
        int progress
    }
    DataExport {
        string id PK
        string userId FK
        string format
        string status
        datetime expiresAt
    }
```

---

## 7. Intelligence, Learning & Social Systems

- **AI Sheet Copilot (`/api/v1/sheets/agent/{plan,apply}`)**: Generates structured `SheetActionDiff` plans via Google Gemini with Zod output validation, deterministic heuristic fallback, `publishSheet` size/empty guards, and atomic `workspace` / `sheet` / `replace` commits.
- **AI Study Coach & Stateful Socratic Copilot (`/api/v1/ai/*`)**: 24h cached tactical coach (`user:${userId}:ai` tag) + 1h cooldown; multi-turn `HintSession` Socratic drawer reading live scratchpad `userCode`, checking all fields/code fences against `CODE_LEAK_REGEX`, and penalizing SM-2 ease on `hintsUsed`; adaptive `StudyPath` generation & rebalancing.
- **Solved Metrics Isolation**: `/app/sheet` tracks personal sheet progress (`useTopicStats`). Dashboard `HeroStatsBar` and `/u/:username` "Total Solved" calculate strictly from linked competitive platforms (`integrations`).
- **Social & Competitive Loops**: Weighted multi-platform group leaderboards (`?window=7d|30d|all&source=combined|local`), group challenges & activity feeds, real-time `/ws/rooms` mock sprint arenas, public `/discover` marketplace with selective topic cloning, and `/u/:username` portfolios with embeddable `card.svg` badges.

---

## 8. Frontend Architecture (`client/`)

- **Design System ("Precision Editorial Terminal")**:
  - Tailwind v4 with `@custom-variant dark (&:where(.dark, .dark *));`, zero-FOUC `<head>` theme script, semantic `--bg-canvas` / `--bg-surface` / `--bg-elevated` / `--bg-overlay` surfaces, 1px `--border-subtle` hairlines, Cobalt `#3b82f6` primary + AI-exclusive Teal `#14b8a6`, semantic difficulty badges (`Basic`, `Easy`, `Medium`, `Hard`), `Inter` + `JetBrains Mono` with `tabular-nums`, and `Compact`/`Comfortable` density modes.
- **Single-Scroll Shell & Virtualization**:
  - `AppLayout` owns the single `<main ref={mainScrollRef}>` scroll container (exposed via `useAppShell`) and Zen Focus Mode (`F`), 3-group sidebar, mobile `More` drawer, `JobStatusPopover`, and `ServerWakingBanner` (>2.5s cold-start indicator).
  - `SheetPage` flattens `[TopicRow, SubTopicRow, QuestionRow]` into a single `@tanstack/react-virtual` list bound to `mainScrollRef`, enabling `CommandPalette` (`Ctrl+K`) cross-route `scrollToIndex` jumps.
- **Resilient Networking & Optimistic State**:
  - `apiClient` (`client/src/api/client.ts`) implements a 15s timeout, single-flight `refreshPromise` 401 mutex, single-flight `csrfPromise` lock + 403 retry, GET 502/503/504 backoff, and deduplicated error extraction.
  - `useEventStream` updates React Query caches live over SSE. Sheet mutations snapshot/update `['topics', *]` via `setQueriesData`, `ReviewPage` drives cards from head of unrated `queue[0]` (zero queue-skipping), and `utils/date.ts` performs UTC-safe calendar/streak math.

---

## 9. Testing, Containerization & CI/CD

- **Server (`vitest` + `supertest`)**: 21 test suites (118 tests) covering auth/CSRF, IDOR, atomic Lua cache tags, SM-2 scheduling, analytics, workers, and contracts using `vitest-mock-extended`.
- **Client (`vitest` + `@testing-library/react`)**: 4 suites (12 tests) covering `apiClient` refresh/CSRF locks, UTC-safe dates, sheet unsolve/cache hooks, and `ReviewPage` queue progression.
- **E2E (`@playwright/test`)**: Strict unguarded browser specs in `e2e/` run in CI against healthchecked PostgreSQL 16 and Redis 7 service containers.
- **Docker & CI**: Multi-stage `pnpm@9.1.0` workspace Dockerfiles (`docker-compose.yml` with PG16, Redis 7, API, and Nginx SPA + SSE/WS proxy) and GitHub Actions enforcing typecheck, Turbo lint/build, coverage tests, `prisma migrate deploy`, and Playwright E2E.
